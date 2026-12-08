const ext = globalThis.browser ?? globalThis.chrome;
const Core = globalThis.TabulaBiliCore;
let autoRefreshCancelled = false;
let autoRefreshObserver = null;

ext.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[Core.STORAGE_KEYS.MODE] &&
      Core.normalizeMode(changes[Core.STORAGE_KEYS.MODE].newValue) !== Core.MODES.PURE) {
    autoRefreshCancelled = true;
    autoRefreshObserver?.disconnect();
  }
});

function isHomePage() {
  return Core.isBilibiliHomeUrl(window.location.href);
}

function triggerFeedRefresh() {
  if (!isHomePage()) {
    return { ok: false, action: 'ignored' };
  }

  const rollBtn = document.querySelector('.roll-btn');
  if (rollBtn) {
    rollBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return { ok: true, action: 'roll' };
  }

  window.setTimeout(() => {
    window.location.reload();
  }, 0);
  return { ok: true, action: 'reload' };
}

function clearDocumentFingerprintCookies() {
  if (!isHomePage()) {
    return { ok: false, action: 'ignored' };
  }

  const expiry = 'Thu, 01 Jan 1970 00:00:00 UTC';
  document.cookie = `buvid3=; expires=${expiry}; path=/; domain=.bilibili.com`;
  document.cookie = `buvid4=; expires=${expiry}; path=/; domain=.bilibili.com`;
  document.cookie = `buvid3=; expires=${expiry}; path=/`;
  document.cookie = `buvid4=; expires=${expiry}; path=/`;

  window.setTimeout(() => {
    window.location.reload();
  }, 50);

  return { ok: true, action: 'cookie-reload' };
}

function scheduleAutoRefresh() {
  if (!isHomePage()) {
    return;
  }

  const tryClickRollBtn = () => {
    if (autoRefreshCancelled) {
      return true;
    }
    const rollBtn = document.querySelector('.roll-btn');
    if (!rollBtn) {
      return false;
    }

    if (window.scrollY < 100) {
      rollBtn.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      console.log('[TabulaBili-Plus] 按钮加载过慢，用户已开始浏览，放弃自动刷新以保护体验。');
    }

    return true;
  };

  if (tryClickRollBtn()) {
    return;
  }

  const targetNode = document.body || document.documentElement;
  if (!targetNode) {
    return;
  }

  const observer = new MutationObserver((_, obs) => {
    if (tryClickRollBtn()) {
      obs.disconnect();
    }
  });
  autoRefreshObserver = observer;

  observer.observe(targetNode, { childList: true, subtree: true });
  window.setTimeout(() => {
    observer.disconnect();
  }, 8000);
}

ext.runtime.onMessage.addListener((message) => {
  if (message?.type === Core.MESSAGES.REFRESH_FEED) {
    return Promise.resolve(triggerFeedRefresh());
  }

  if (message?.type === Core.MESSAGES.CLEAR_DOCUMENT_FINGERPRINT) {
    return Promise.resolve(clearDocumentFingerprintCookies());
  }

  return undefined;
});

ext.storage.local
  .get([Core.STORAGE_KEYS.MODE, Core.STORAGE_KEYS.LEGACY_ENABLED])
  .then((stored) => {
    const resolved = Core.resolveModeFromStorage(stored);
    if (resolved.mode === Core.MODES.PURE) {
      scheduleAutoRefresh();
    }
  })
  .catch((error) => {
    console.error('[TabulaBili-Plus] Failed to read extension mode.', error);
  });
