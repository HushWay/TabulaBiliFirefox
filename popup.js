const ext = globalThis.browser ?? globalThis.chrome;
const Core = globalThis.TabulaBiliCore;

const MODE_STATUS_META = Object.freeze({
  [Core.MODES.PURE]: {
    active: true,
    text: '纯净模式运行中，阻止个人数据回传',
    showResetFingerprint: false
  },
  [Core.MODES.EXPLORE]: {
    active: true,
    text: '探索模式运行中，每次都有新花样',
    showResetFingerprint: true
  },
  [Core.MODES.MIXED]: {
    active: true,
    text: '混合模式运行中，热门与推荐兼顾',
    showResetFingerprint: true
  },
  [Core.MODES.NATIVE]: {
    active: false,
    text: '个性模式运行中，已恢复B站原生推荐算法',
    showResetFingerprint: false
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  const versionBadge = document.getElementById('versionBadge');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const resetFingerprintBtn = document.getElementById('resetFingerprintBtn');
  const radioInputs = Array.from(document.querySelectorAll('input[name="biliMode"]'));
  const modeCards = Array.from(document.querySelectorAll('.mode-card'));

  const manifestVersion = ext.runtime.getManifest?.().version;
  if (versionBadge && manifestVersion) {
    versionBadge.textContent = `V${manifestVersion}`;
  }

  let currentMode = Core.DEFAULT_NEW_INSTALL_MODE;
  let statusResetTimer = null;

  const setTransientStatus = (text, active = true, durationMs = 2200) => {
    if (statusResetTimer) {
      window.clearTimeout(statusResetTimer);
      statusResetTimer = null;
    }

    statusDot.classList.toggle('active', active);
    statusText.textContent = text;
    statusText.classList.toggle('active', active);

    if (durationMs > 0) {
      statusResetTimer = window.setTimeout(() => {
        statusResetTimer = null;
        renderModeStatus(currentMode);
      }, durationMs);
    }
  };

  const renderModeStatus = (mode) => {
    const meta = MODE_STATUS_META[mode] ?? MODE_STATUS_META[Core.MODES.NATIVE];
    statusDot.classList.toggle('active', meta.active);
    statusText.textContent = meta.text;
    statusText.classList.toggle('active', meta.active);
    resetFingerprintBtn.classList.toggle('is-visible', meta.showResetFingerprint);
  };

  const renderSelectedCard = (mode) => {
    for (const radio of radioInputs) {
      radio.checked = radio.value === mode;
    }
    for (const card of modeCards) {
      const input = card.querySelector('input[type="radio"]');
      card.classList.toggle('is-selected', Boolean(input && input.value === mode));
    }
  };

  const setRadiosDisabled = (disabled) => {
    for (const radio of radioInputs) {
      radio.disabled = disabled;
    }
  };

  const getActiveTab = async () => {
    try {
      const tabs = await ext.tabs.query({ active: true, currentWindow: true });
      return tabs.length > 0 ? tabs[0] : null;
    } catch {
      return null;
    }
  };

  const refreshActiveHomepageIfPresent = async () => {
    const activeTab = await getActiveTab();
    if (!activeTab || typeof activeTab.id !== 'number' || !Core.isBilibiliHomeUrl(activeTab.url)) {
      return { onHomePage: false, refreshed: false };
    }

    try {
      const result = await ext.tabs.sendMessage(activeTab.id, {
        type: Core.MESSAGES.REFRESH_FEED
      });
      return { onHomePage: true, refreshed: Boolean(result?.ok) };
    } catch {
      return { onHomePage: true, refreshed: false };
    }
  };

  try {
    const stored = await ext.storage.local.get([
      Core.STORAGE_KEYS.MODE,
      Core.STORAGE_KEYS.LEGACY_ENABLED
    ]);
    const resolved = Core.resolveModeFromStorage(stored);
    currentMode = resolved.mode;

    if (resolved.shouldPersist) {
      await ext.storage.local.set({ [Core.STORAGE_KEYS.MODE]: currentMode });
    }

    renderSelectedCard(currentMode);
    renderModeStatus(currentMode);
  } catch (error) {
    console.error('[TabulaBili-Plus] Failed to load mode in popup.', error);
    statusDot.classList.remove('active');
    statusText.classList.remove('active');
    statusText.textContent = '状态获取失败，请确认在 Firefox 扩展环境中运行。';
  }

  for (const radio of radioInputs) {
    radio.addEventListener('change', async (event) => {
      const selectedMode = Core.normalizeMode(event.target.value);
      if (!selectedMode || selectedMode === currentMode) {
        return;
      }

      const previousMode = currentMode;
      setRadiosDisabled(true);

      try {
        await ext.storage.local.set({ [Core.STORAGE_KEYS.MODE]: selectedMode });
        currentMode = selectedMode;
        renderSelectedCard(currentMode);
        renderModeStatus(currentMode);

        const refreshResult = await refreshActiveHomepageIfPresent();
        const isActive = currentMode !== Core.MODES.NATIVE;
        if (refreshResult.onHomePage && refreshResult.refreshed) {
          setTransientStatus('已切换，正在刷新 B 站首页推荐流...', isActive, 1800);
        } else if (refreshResult.onHomePage) {
          setTransientStatus('已切换，请刷新 B 站首页生效', isActive, 0);
        } else {
          setTransientStatus('已切换，返回或刷新 B 站首页生效', isActive, 0);
        }
      } catch (error) {
        console.error('[TabulaBili-Plus] Failed to switch mode.', error);
        currentMode = previousMode;
        renderSelectedCard(previousMode);
        setTransientStatus('模式切换失败，请重试', false, 2500);
      } finally {
        setRadiosDisabled(false);
      }
    });
  }

  resetFingerprintBtn.addEventListener('click', async () => {
    const defaultLabel = '🔄 刷新设备指纹';
    resetFingerprintBtn.disabled = true;
    resetFingerprintBtn.textContent = '刷新中...';

    try {
      const response = await ext.runtime.sendMessage({
        type: Core.MESSAGES.RESET_FINGERPRINT
      });

      if (response?.ok) {
        resetFingerprintBtn.textContent = '✨ 已刷新';
        const refreshResult = await refreshActiveHomepageIfPresent();
        if (refreshResult.onHomePage && refreshResult.refreshed) {
          setTransientStatus('设备指纹已刷新，正在更新首页推荐流...', true, 1800);
        } else if (refreshResult.onHomePage) {
          setTransientStatus('设备指纹已刷新，请刷新 B 站首页生效', true, 0);
        } else {
          setTransientStatus('设备指纹已刷新，返回或刷新 B 站首页生效', true, 0);
        }
      } else if (response?.fallbackCookieClear) {
        const activeTab = await getActiveTab();
        if (activeTab && typeof activeTab.id === 'number' && Core.isBilibiliHomeUrl(activeTab.url)) {
          try {
            const clearRes = await ext.tabs.sendMessage(activeTab.id, {
              type: Core.MESSAGES.CLEAR_DOCUMENT_FINGERPRINT
            });
            if (clearRes?.ok) {
              resetFingerprintBtn.textContent = '✨ 已重置';
              setTransientStatus('已清除旧指纹并重载 B 站首页', true, 1800);
            } else {
              setTransientStatus('指纹重置失败，请刷新首页后重试', false, 2600);
            }
          } catch {
            setTransientStatus('指纹获取失败，请刷新 B 站首页后重试', false, 2600);
          }
        } else {
          setTransientStatus('虚拟指纹获取失败，请在 B 站首页重试', false, 3000);
        }
      } else {
        setTransientStatus('设备指纹刷新失败，请稍后重试', false, 2600);
      }
    } catch (error) {
      console.error('[TabulaBili-Plus] Failed to reset device fingerprint.', error);
      setTransientStatus('设备指纹刷新失败，请稍后重试', false, 2600);
    } finally {
      window.setTimeout(() => {
        resetFingerprintBtn.textContent = defaultLabel;
        resetFingerprintBtn.disabled = false;
      }, 1000);
    }
  });
});
