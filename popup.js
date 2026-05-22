const ext = globalThis.browser ?? globalThis.chrome;
const ENABLED_KEY = 'isTabulaBiliEnabled';

document.addEventListener('DOMContentLoaded', async () => {
  const modeSwitch = document.getElementById('modeSwitch');
  const statusDesc = document.getElementById('statusDesc');
  const footerText = document.getElementById('footerText');
  const modeBadge = document.getElementById('modeBadge');
  const indicator = document.getElementById('indicator');

  const updateUI = (isEnabled) => {
    modeSwitch.checked = isEnabled;
    if (isEnabled) {
      modeBadge.textContent = 'ACTIVE';
      modeBadge.style.color = '#10b981';
      modeBadge.style.background = 'rgba(16, 185, 129, 0.1)';
      modeBadge.style.borderColor = 'rgba(16, 185, 129, 0.2)';
      indicator.classList.add('active');
      statusDesc.textContent = '已开启：自动剥离首页推荐 Cookie，享受纯净热门流，视频播放保持 1080P 高清体验。';
      
      footerText.textContent = '拦截已开启，时刻守护首页纯净'; 
      footerText.style.color = 'var(--status-active)'; // 让文字也变绿
    } else {
      modeBadge.textContent = 'OFF';
      modeBadge.style.color = 'var(--text-sub)';
      modeBadge.style.background = 'rgba(100, 116, 140, 0.1)';
      modeBadge.style.borderColor = 'rgba(100, 116, 140, 0.2)';
      indicator.classList.remove('active');
      statusDesc.textContent = '已关闭：已恢复原版B站个性化推荐，将根据你的历史播放习惯展示内容。';
      footerText.textContent = '功能已关闭，个性化推荐已恢复';
      footerText.style.color = 'var(--text-muted)'; // 变回灰色
    }
  };

  try {
    const stored = await ext.storage.local.get(ENABLED_KEY);
    const isEnabled = typeof stored[ENABLED_KEY] === 'boolean' ? stored[ENABLED_KEY] : true;
    await ext.storage.local.set({ [ENABLED_KEY]: isEnabled });
    updateUI(isEnabled);
  } catch (err) {
    statusDesc.textContent = '状态获取失败，请确保在 Firefox 扩展环境中运行。';
    console.error(err);
  }

  modeSwitch.addEventListener('change', async (e) => {
    const nextState = e.target.checked;
    modeSwitch.disabled = true;

    try {
      await ext.storage.local.set({ [ENABLED_KEY]: nextState });
      updateUI(nextState);

      const tabs = await ext.tabs.query({ active: true, currentWindow: true });
      if (tabs.length > 0 && tabs[0].url) {
        try {
          const tabUrl = new URL(tabs[0].url);
          if (tabUrl.hostname === 'bilibili.com' || tabUrl.hostname.endsWith('.bilibili.com')) {
            footerText.textContent = 'B站首页内容刷新中...';
            await ext.tabs.sendMessage(tabs[0].id, { type: 'TABULABILI_REFRESH_FEED' });
          } else {
            footerText.textContent = '切换成功，打开或刷新 B 站首页生效';
          }
        } catch (urlError) {
          footerText.textContent = '切换成功，打开或刷新 B 站首页生效';
        }
      } else {
        footerText.textContent = '切换成功，打开或刷新 B 站首页生效';
      }
    } catch (err) {
      statusDesc.textContent = '切换状态失败：' + err.message;
      console.error(err);
      modeSwitch.checked = !nextState;
    } finally {
      modeSwitch.disabled = false;
    }
  });
});
