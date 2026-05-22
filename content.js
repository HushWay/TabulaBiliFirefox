const ext = globalThis.browser ?? globalThis.chrome;
const ENABLED_KEY = 'isTabulaBiliEnabled';

function isHomePage() {
  return window.location.hostname === 'www.bilibili.com' && window.location.pathname === '/';
}

function triggerFeedRefresh() {
  const rollBtn = document.querySelector('.roll-btn');
  if (rollBtn) {
    rollBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }

  if (isHomePage()) {
    window.location.reload();
    return true;
  }

  return false;
}

function scheduleAutoRefresh() {
  if (!isHomePage()) {
    return;
  }

  const tryClickRollBtn = () => {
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

  const observer = new MutationObserver((_, obs) => {
    if (tryClickRollBtn()) {
      obs.disconnect();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
  window.setTimeout(() => {
    observer.disconnect();
  }, 8000);
}

ext.runtime.onMessage.addListener((message) => {
  if (message?.type === 'TABULABILI_REFRESH_FEED') {
    triggerFeedRefresh();
  }
});

ext.storage.local.get(ENABLED_KEY).then((result) => {
  if (result[ENABLED_KEY]) {
    scheduleAutoRefresh();
  }
}).catch((error) => {
  console.error('[TabulaBili-Plus] Failed to read extension state.', error);
});
