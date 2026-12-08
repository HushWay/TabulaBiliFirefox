## 本轮修改计划（v1.2.0）

目标：在保持零新增权限的前提下，完整对齐上游 `tjsky/TabulaBili` v1.2.0 的四模式切换、设备指纹刷新与新版四卡片 UI，并以 Firefox 原生 `webRequestBlocking` 架构重构与修复现网隐患。

已完成改动：

1. **核心与后台拦截（`core.js`、`background.js`、`manifest.json`）**
   - 拆出纯函数模块 `core.js`，实现四模式归一化、`v1.1.5` 布尔开关无损迁移（`true`→纯净，`false`→个性，新装默认→探索）、`buvid3`/`buvid4` 请求头白名单提取、SPI 指纹解析与首页 URL 严格校验。
   - 在 `background.js` 中采用 Firefox 原生 `webRequestBlocking` 实现按 `tabId` 隔离的混合模式交替计数、非持久事件页冷启动异步状态保护，以及通过公开 SPI 接口（`credentials: 'omit'`）按需换取虚拟设备指纹。
   - `manifest.json` 升级至 `1.2.0`，严格保持零新增权限。

2. **首页脚本与新版 UI（`content.js`、`popup.html`、`popup.css`、`popup.js`）**
   - `content.js` 仅在纯净模式下自动触发首页「换一换」，并保留 8 秒观察超时与滚动保护，新增 SPI 失败时的 `document.cookie` 降级清理处理。
   - 弹窗升级为深浅色自适应的四卡片单选界面与状态栏「刷新设备指纹」按钮；在非首页 B 站页面切换模式不重载、不报错。

3. **自动化测试、领域文档与打包（`tests/`、`GLOSSARY.md`、`docs/adr/`、`package.json`、`README.md`、`FIREFOX_RELEASE.md`）**
   - 新增 `tests/core.test.js` 与 `tests/background.test.js`（`npm test`）。
   - 沉淀 `GLOSSARY.md` 与 `docs/adr/0001-firefox-native-webrequest-architecture.md`，并修复文档中的 `.xpi`/`.zip` 漂移。
   - 通过 `npm run lint` 与 `npm run build` 产出可提交 AMO 的 `v1.2.0` `.zip` 扩展包。
