const ext = globalThis.browser ?? globalThis.chrome;
const ENABLED_KEY = 'isTabulaBiliEnabled';
const FEED_REQUEST_PATTERN = /\/x\/web-interface\/(?:wbi\/)?index\/top\/.*rcmd/i;

let isEnabled = true;

async function loadEnabledState() {
  const stored = await ext.storage.local.get(ENABLED_KEY);
  if (typeof stored[ENABLED_KEY] === 'boolean') {
    isEnabled = stored[ENABLED_KEY];
    return;
  }

  isEnabled = true;
  await ext.storage.local.set({ [ENABLED_KEY]: true });
}

function removeCookieHeader(requestHeaders = []) {
  return requestHeaders.filter((header) => header.name.toLowerCase() !== 'cookie');
}

ext.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[ENABLED_KEY]) {
    return;
  }

  isEnabled = Boolean(changes[ENABLED_KEY].newValue);
});

ext.runtime.onInstalled.addListener(() => {
  loadEnabledState().catch((error) => {
    console.error('[TabulaBili-Plus] Failed to initialize state on install.', error);
  });
});

ext.runtime.onStartup?.addListener(() => {
  loadEnabledState().catch((error) => {
    console.error('[TabulaBili-Plus] Failed to initialize state on startup.', error);
  });
});

ext.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (!isEnabled || !FEED_REQUEST_PATTERN.test(details.url)) {
      return {};
    }

    return {
      requestHeaders: removeCookieHeader(details.requestHeaders)
    };
  },
  {
    urls: ["*://api.bilibili.com/x/web-interface/*"],
    types: ['xmlhttprequest']
  },
  ['blocking', 'requestHeaders']
);

loadEnabledState().catch((error) => {
  console.error('[TabulaBili-Plus] Failed to initialize state.', error);
});
