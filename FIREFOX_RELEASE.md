# Firefox 发布与本地测试说明

## 1. 本地测试（提交 AMO 前）

1. 使用 Node.js 24 或更高版本，在项目根目录执行 `npm ci` 后运行自动化检查：
   - `npm test`（运行核心与后台行为单元测试）
   - `npm run lint`（运行 `web-ext lint` 校验清单与脚本）
2. 打开 Firefox，访问 `about:debugging#/runtime/this-firefox`。
3. 点击 **“临时载入附加组件”**，选择项目根目录的 `manifest.json`（或构建出的 `.zip`）。

说明：
- 普通正式版 Firefox 不允许长期安装本地未签名扩展，临时载入会在当前会话接管同 ID 的扩展供实机验收，重启 Firefox 后恢复为商店已安装版本。

## 2. 本地打包（产出 `.zip`）

工具：`web-ext`（已声明在 `devDependencies`）

1. 执行 `npm install`（如未安装依赖）。
2. 执行 `npm run build`。
3. 在 `web-ext-artifacts/` 目录取得 `tabulabili-plus_-<version>.zip`。

说明：
- `web-ext build` 与 GitHub Actions（`.github/workflows/release.yml`）均产出 `.zip` 包。
- `.zip` 可直接用于 `about:debugging` 临时调试，也可直接上传至 AMO 开发者后台。
- 正式签名后的 `.xpi` 由 AMO 审核签发；用户（包括开发者本地已安装的 AMO 版）在通过审核后会自动收到更新，或在 `about:addons` 点击 **检查更新** 立即生效。

## 3. 提交 AMO 前检查清单

1. **权限零新增核查**：确认 `manifest.json` 仍仅包含 `storage`、`tabs`、`webRequest`、`webRequestBlocking` 及两个 bilibili host 权限，且 `data_collection_permissions.required` 为 `["none"]`。
2. **自动化检查**：`npm test` 全部通过，`npm run lint` 为 0 error。当前已知有 2 条最低版本兼容性警告，原因和处理见下文；其他警告须逐条核对。
3. **版本号同步**：确认 `manifest.json` 与 `package.json` 的 `version` 一致，且打包产物 `web-ext-artifacts/` 不含文档、测试或开发配置。
4. **Firefox 实机验收**：
   - 老用户升级：`isTabulaBiliEnabled: true` 迁移为「纯净模式」，`false` 迁移为「个性模式」；全新安装默认为「探索模式」。
   - 纯净模式：推荐请求无 `Cookie` 头，首页载入自动点击「换一换」。
   - 探索模式：保留首屏，后续推荐请求仅保留 `buvid3`/`buvid4`，无 `SESSDATA`。
   - 混合模式：单双次请求按标签页独立交替（单数次仅留指纹，双数次完整 Cookie），重载页面后重置计数。
   - 个性模式：不拦截任何请求。
   - 刷新设备指纹：在首页与非首页标签页点击均不报错、不弹 `alert`，且后续推荐请求立即切用新匿名指纹。
   - 视频播放页（`/video/...`）：切换模式不重载页面、不打断播放，高清画质与账号功能正常。

### 数据收集声明与最低版本警告

插件继续支持桌面 Firefox 121 及以上，未声明 Android 支持。`data_collection_permissions.required: ["none"]` 声明插件不收集数据。这个清单字段从桌面 Firefox 140、Android Firefox 142 起受支持，因此 AMO 和 web-ext 10.9.0 会针对最低版本 121 各给出一条兼容性警告。旧版浏览器忽略这个字段，警告不阻止提交；保留最低版本以便旧版用户继续升级。

不要为清除警告删除数据收集声明，或添加 `gecko_android` 而扩大支持范围。[Mozilla 的数据收集说明](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)允许支持旧版浏览器；只有收集数据的扩展才需要在旧版上停用收集或提供自定义同意流程。[MDN 的平台设置说明](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings)列出了该字段的版本支持和 Android 启用方式。

## 4. 集成测试与本轮证据

构建后运行 `npm run test:firefox`。需要 Firefox、geckodriver（Selenium Manager 可自动下载）与 OpenSSL。通过 `FIREFOX_BINARY` 指定浏览器路径；脚本默认查找本机 Scoop Firefox Developer。测试使用隔离配置与本地 HTTPS 代理、合成 Cookie，不读取个人浏览器配置。真实站点接口检查在受控测试结束后直接联网执行。

具体结果、未验收范围与运行环境见 `docs/workflow/v1.2.0-validation.md`。Firefox 非持久后台休眠后混合计数重新开始，首次仍为泛化请求。

## 5. 当前架构说明

Firefox 版本（v1.2.0）采用：

- `core.js`：纯函数领域逻辑（模式归一化/迁移、Cookie 白名单过滤、SPI 指纹解析、URL 判定）
- `background.js`：Firefox 原生 `webRequest.onBeforeSendHeaders` 阻塞拦截、按标签页混合模式计数、匿名 SPI 虚拟指纹刷新与冷启动状态安全加载
- `content.js`：仅注入 B 站首页，负责纯净模式首屏「换一换」与 SPI 异常时的 `document.cookie` 降级清理
- `popup.html` / `popup.css` / `popup.js`：四模式单选自适应控制面板

更多架构取舍见 `docs/adr/0001-firefox-native-webrequest-architecture.md`。
