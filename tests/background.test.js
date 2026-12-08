const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CORE_SRC = fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8');
const BG_SRC = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');

function createHarness(initialStorage = {}, fetchImpl = null) {
  const store = { ...initialStorage };
  const listeners = {
    storageChanged: [],
    tabsRemoved: [],
    tabsUpdated: [],
    runtimeMessage: [],
    runtimeInstalled: [],
    runtimeStartup: [],
    beforeSendHeaders: []
  };

  let deferInitialStorage = null;

  const browser = {
    storage: {
      local: {
        async get(keys) {
          if (deferInitialStorage) {
            await deferInitialStorage.promise;
          }
          const keyList = Array.isArray(keys) ? keys : [keys];
          const result = {};
          for (const key of keyList) {
            if (Object.prototype.hasOwnProperty.call(store, key)) {
              result[key] = store[key];
            }
          }
          return result;
        },
        async set(values) {
          const changes = {};
          for (const [key, nextVal] of Object.entries(values)) {
            changes[key] = { oldValue: store[key], newValue: nextVal };
            store[key] = nextVal;
          }
          for (const fn of listeners.storageChanged) {
            fn(changes, 'local');
          }
        },
        async remove(keys) {
          const keyList = Array.isArray(keys) ? keys : [keys];
          const changes = {};
          for (const key of keyList) {
            changes[key] = { oldValue: store[key], newValue: undefined };
            delete store[key];
          }
          for (const fn of listeners.storageChanged) {
            fn(changes, 'local');
          }
        }
      },
      onChanged: {
        addListener(fn) {
          listeners.storageChanged.push(fn);
        }
      }
    },
    tabs: {
      onRemoved: {
        addListener(fn) {
          listeners.tabsRemoved.push(fn);
        }
      },
      onUpdated: {
        addListener(fn) {
          listeners.tabsUpdated.push(fn);
        }
      }
    },
    runtime: {
      onMessage: {
        addListener(fn) {
          listeners.runtimeMessage.push(fn);
        }
      },
      onInstalled: {
        addListener(fn) {
          listeners.runtimeInstalled.push(fn);
        }
      },
      onStartup: {
        addListener(fn) {
          listeners.runtimeStartup.push(fn);
        }
      }
    },
    webRequest: {
      onBeforeSendHeaders: {
        addListener(fn) {
          listeners.beforeSendHeaders.push(fn);
        }
      }
    }
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    URL,
    Promise,
    Map,
    browser,
    fetch: fetchImpl || (async () => {
      throw new Error('Unexpected fetch');
    })
  };
  sandbox.globalThis = sandbox;

  return {
    store,
    listeners,
    pauseStorageReads() {
      let resolve;
      const promise = new Promise((r) => {
        resolve = r;
      });
      deferInitialStorage = { promise, resolve };
      return () => {
        const done = deferInitialStorage;
        deferInitialStorage = null;
        done?.resolve();
      };
    },
    boot() {
      const ctx = vm.createContext(sandbox);
      vm.runInContext(CORE_SRC, ctx, { filename: 'core.js' });
      vm.runInContext(BG_SRC, ctx, { filename: 'background.js' });
      return ctx;
    }
  };
}

const RCMD_URL = 'https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fresh_idx=1';
const SAMPLE_HEADERS = [
  { name: 'Accept', value: '*/*' },
  { name: 'Cookie', value: 'SESSDATA=login_secret; buvid3=REAL_B3; buvid4=REAL_B4==' }
];

test('cold-start event page awaits storage before deciding header policy (no v1.1.5 race)', async () => {
  const harness = createHarness({ isTabulaBiliEnabled: false });
  const resumeStorage = harness.pauseStorageReads();
  harness.boot();

  const onBeforeSend = harness.listeners.beforeSendHeaders[0];
  const pendingResult = onBeforeSend({
    url: RCMD_URL,
    tabId: 10,
    requestHeaders: SAMPLE_HEADERS
  });

  assert.equal(typeof pendingResult.then, 'function');
  resumeStorage();

  const decision = await pendingResult;
  assert.deepEqual(structuredClone(decision), {});
  assert.equal(harness.store.bili_mode, 'native');
});

test('mixed mode isolates per-tab counters and resets on tab reload', async () => {
  const harness = createHarness({ bili_mode: 'mixed' });
  harness.boot();
  await new Promise((r) => setTimeout(r, 10));

  const onBeforeSend = harness.listeners.beforeSendHeaders[0];
  const onUpdated = harness.listeners.tabsUpdated[0];

  // Tab 1 request #1 -> generalized (buvid only)
  const t1r1 = await onBeforeSend({ url: RCMD_URL, tabId: 1, requestHeaders: SAMPLE_HEADERS });
  assert.equal(
    t1r1.requestHeaders.find((h) => h.name === 'Cookie').value,
    'buvid3=REAL_B3; buvid4=REAL_B4=='
  );

  // Tab 2 request #1 -> also generalized (independent counter)
  const t2r1 = await onBeforeSend({ url: RCMD_URL, tabId: 2, requestHeaders: SAMPLE_HEADERS });
  assert.equal(
    t2r1.requestHeaders.find((h) => h.name === 'Cookie').value,
    'buvid3=REAL_B3; buvid4=REAL_B4=='
  );

  // Tab 1 request #2 -> native pass-through
  const t1r2 = await onBeforeSend({ url: RCMD_URL, tabId: 1, requestHeaders: SAMPLE_HEADERS });
  assert.deepEqual(structuredClone(t1r2), {});

  // Tab 1 reloads -> counter resets so next request is #1 (generalized) again
  onUpdated(1, { status: 'loading' });
  const t1AfterReload = await onBeforeSend({
    url: RCMD_URL,
    tabId: 1,
    requestHeaders: SAMPLE_HEADERS
  });
  assert.equal(
    t1AfterReload.requestHeaders.find((h) => h.name === 'Cookie').value,
    'buvid3=REAL_B3; buvid4=REAL_B4=='
  );
});

test('virtual fingerprint reset fetches SPI anonymously and injects into explore requests', async () => {
  let seenFetchOptions = null;
  const harness = createHarness({ bili_mode: 'explore' }, async (url, options) => {
    seenFetchOptions = { url, options };
    return {
      ok: true,
      async json() {
        return { code: 0, data: { b_3: 'FRESH_B3', b_4: 'FRESH_B4==' } };
      }
    };
  });
  harness.boot();
  await new Promise((r) => setTimeout(r, 10));

  const onMessage = harness.listeners.runtimeMessage[0];
  const resetResp = await onMessage({ type: 'TABULABILI_RESET_FINGERPRINT' });

  assert.deepEqual(structuredClone(resetResp), { ok: true, method: 'virtual' });
  assert.equal(seenFetchOptions.url, 'https://api.bilibili.com/x/frontend/finger/spi');
  assert.equal(seenFetchOptions.options.credentials, 'omit');
  assert.equal(harness.store.bili_virtual_fingerprint, 'buvid3=FRESH_B3; buvid4=FRESH_B4==');

  const onBeforeSend = harness.listeners.beforeSendHeaders[0];
  const reqDecision = await onBeforeSend({
    url: RCMD_URL,
    tabId: 5,
    requestHeaders: SAMPLE_HEADERS
  });
  assert.equal(
    reqDecision.requestHeaders.find((h) => h.name === 'Cookie').value,
    'buvid3=FRESH_B3; buvid4=FRESH_B4=='
  );
});

test('virtual fingerprint reset signals cookie fallback cleanly on SPI failure', async () => {
  const harness = createHarness(
    { bili_mode: 'explore', bili_virtual_fingerprint: 'buvid3=OLD' },
    async () => {
      throw new Error('Network down');
    }
  );
  harness.boot();
  await new Promise((r) => setTimeout(r, 10));

  const onMessage = harness.listeners.runtimeMessage[0];
  const resetResp = await onMessage({ type: 'TABULABILI_RESET_FINGERPRINT' });

  assert.equal(resetResp.ok, false);
  assert.equal(resetResp.fallbackCookieClear, true);
  assert.equal(harness.store.bili_virtual_fingerprint, undefined);
});
