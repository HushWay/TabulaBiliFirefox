const ext = globalThis.browser ?? globalThis.chrome;
const Core = globalThis.TabulaBiliCore;

let stateCache = null;
let stateLoadPromise = null;
let stateEpoch = 0;
const tabRequestCounters = new Map();

async function loadStateFromStorage() {
  const epoch = stateEpoch;
  const stored = await ext.storage.local.get([
    Core.STORAGE_KEYS.MODE,
    Core.STORAGE_KEYS.LEGACY_ENABLED,
    Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT
  ]);

  if (epoch !== stateEpoch) {
    return loadStateFromStorage();
  }

  const resolved = Core.resolveModeFromStorage(stored);
  if (resolved.shouldPersist) {
    try {
      await ext.storage.local.set({ [Core.STORAGE_KEYS.MODE]: resolved.mode });
    } catch (error) {
      console.warn('[TabulaBili-Plus] Mode migration could not be saved; applying loaded policy.', error);
    }
  }

  const virtualFingerprint =
    typeof stored[Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT] === 'string'
      ? stored[Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT].trim()
      : '';

  const nextState = {
    mode: resolved.mode,
    virtualFingerprint
  };

  if (epoch === stateEpoch) {
    stateCache = nextState;
    return stateCache;
  }

  return loadStateFromStorage();
}

function ensureStateLoaded() {
  if (stateCache) {
    return Promise.resolve(stateCache);
  }

  if (!stateLoadPromise) {
    stateLoadPromise = loadStateFromStorage().finally(() => {
      stateLoadPromise = null;
    });
  }

  return stateLoadPromise;
}

function applyFeedHeaderPolicy(details, state) {
  let mixedRequestIndex = 1;
  if (state.mode === Core.MODES.MIXED) {
    const tabKey = typeof details.tabId === 'number' ? details.tabId : -1;
    mixedRequestIndex = (tabRequestCounters.get(tabKey) ?? 0) + 1;
    tabRequestCounters.set(tabKey, mixedRequestIndex);
  }

  const nextHeaders = Core.rewriteRequestHeaders(details.requestHeaders, {
    mode: state.mode,
    virtualFingerprint: state.virtualFingerprint,
    mixedRequestIndex
  });

  if (nextHeaders === null) {
    return {};
  }

  return { requestHeaders: nextHeaders };
}

async function fetchFreshVirtualFingerprint() {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(Core.SPI_ENDPOINT, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`SPI HTTP ${response.status}`);
    }

    const payload = await response.json();
    const parsed = Core.buildSpiFingerprint(payload);
    if (!parsed) {
      throw new Error('Invalid SPI payload');
    }

    return parsed;
  } finally {
    clearTimeout(timerId);
  }
}

async function handleResetFingerprint() {
  try {
    const parsed = await fetchFreshVirtualFingerprint();
    await ext.storage.local.set({
      [Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT]: parsed.cookieHeader
    });

    if (stateCache) {
      stateCache = {
        ...stateCache,
        virtualFingerprint: parsed.cookieHeader
      };
    }

    return { ok: true, method: 'virtual' };
  } catch (error) {
    console.warn('[TabulaBili-Plus] Virtual fingerprint fetch failed; falling back.', error);
    try {
      await ext.storage.local.remove(Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT);
    } catch (removeError) {
      try {
        await ext.storage.local.set({ [Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT]: '' });
      } catch {
        console.warn('[TabulaBili-Plus] Old virtual fingerprint could not be cleared.', removeError);
        return { ok: false, fallbackCookieClear: false, error: 'Fingerprint storage unavailable' };
      }
    }
    if (stateCache) {
      stateCache = {
        ...stateCache,
        virtualFingerprint: ''
      };
    }
    return {
      ok: false,
      fallbackCookieClear: true,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

ext.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') {
    return;
  }

  if (changes[Core.STORAGE_KEYS.MODE]) {
    stateEpoch += 1;
    const nextMode =
      Core.normalizeMode(changes[Core.STORAGE_KEYS.MODE].newValue) ??
      Core.DEFAULT_NEW_INSTALL_MODE;
    if (stateCache) {
      stateCache = { ...stateCache, mode: nextMode };
    }
    tabRequestCounters.clear();
  }

  if (changes[Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT]) {
    stateEpoch += 1;
    const nextFingerprint =
      typeof changes[Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT].newValue === 'string'
        ? changes[Core.STORAGE_KEYS.VIRTUAL_FINGERPRINT].newValue.trim()
        : '';
    if (stateCache) {
      stateCache = { ...stateCache, virtualFingerprint: nextFingerprint };
    }
  }
});

ext.tabs.onRemoved.addListener((tabId) => {
  tabRequestCounters.delete(tabId);
});

ext.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    tabRequestCounters.delete(tabId);
  }
});

ext.runtime.onMessage.addListener((message) => {
  if (message?.type === Core.MESSAGES.RESET_FINGERPRINT) {
    return handleResetFingerprint();
  }

  return undefined;
});

ext.runtime.onInstalled.addListener(() => {
  stateCache = null;
  ensureStateLoaded().catch((error) => {
    console.error('[TabulaBili-Plus] Failed to initialize state on install.', error);
  });
});

ext.runtime.onStartup?.addListener(() => {
  stateCache = null;
  ensureStateLoaded().catch((error) => {
    console.error('[TabulaBili-Plus] Failed to initialize state on startup.', error);
  });
});

ext.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (!Core.FEED_REQUEST_PATTERN.test(details.url) ||
        (details.originUrl && !Core.isBilibiliHomeUrl(details.originUrl))) {
      return {};
    }

    if (stateCache) {
      return applyFeedHeaderPolicy(details, stateCache);
    }

    return ensureStateLoaded()
      .then((state) => applyFeedHeaderPolicy(details, state))
      .catch((error) => {
        console.error('[TabulaBili-Plus] Failed to apply header policy.', error);
        return {};
      });
  },
  {
    urls: ['*://api.bilibili.com/x/web-interface/*'],
    types: ['xmlhttprequest']
  },
  ['blocking', 'requestHeaders']
);

ensureStateLoaded().catch((error) => {
  console.error('[TabulaBili-Plus] Failed to initialize state.', error);
});
