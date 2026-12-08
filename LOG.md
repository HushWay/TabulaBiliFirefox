日期：2026-05-22
修改了什么：将扩展从基于 Chromium DNR 的实现迁移为 Firefox 可用的 `webRequest` + `background.js` 方案，改写了 `manifest.json`、`popup.js`、`content.js`，新增 `background.js` 与 `FIREFOX_RELEASE.md`，并删除未使用的 `rules.json`。
为什么：当前仓库原实现依赖 Chrome 专有扩展能力，Firefox 不能直接使用，必须改为 Firefox 兼容方案，同时为本地安装和后续 AMO 上架预留基础结构。
下一步是什么：在 Firefox 中通过 `about:debugging#/runtime/this-firefox` 临时加载 `manifest.json` 做实机验证；如果需要生成安装包，再安装 `web-ext` 并执行打包。
注意事项：当前环境未实际启动 Firefox 验证；临时加载不会生成 `.xpi`；若后续要上架 AMO，还需要补充截图、简介、隐私说明和签名发布流程。

日期：2026-05-22
修改了什么：成功生成 `web-ext-artifacts/tabulabili-plus_-1.1.4.zip`，并修改相关说明

日期：2026-12-09
修改了什么：将扩展升级至 `v1.2.0`：新增 `core.js`、重构 `background.js`/`content.js`/`popup.*` 对齐上游四模式（纯净/探索/混合/个性）与新版 UI；在零新增权限下以 Firefox 原生 `webRequestBlocking` + 匿名 SPI 虚拟指纹实现刷新设备指纹与多标签页隔离；修复事件页冷启动竞态与视频页发消息报错；新增 `tests/` 单元测试、`GLOSSARY.md`、`docs/adr/0001-firefox-native-webrequest-architecture.md` 并同步更新 `README.md` 与 `FIREFOX_RELEASE.md`。
为什么：响应 GitHub Issue #3 用户对上游 1.2.0 模式切换的诉求，同时发挥 Firefox `webRequestBlocking` 优势避免上游 Chrome DNR + `fetch` 劫持的多标签页竞态与权限升级弹窗。
下一步是什么：在 Firefox 中通过 `about:debugging#/runtime/this-firefox` 实机验收四种模式与指纹刷新，确认无误后将 `web-ext-artifacts/tabulabili-plus_-1.2.0.zip` 上传至 AMO、推送 `v1.2.0` tag 并回复关闭 Issue #3。
注意事项：本地测试需用 `about:debugging` 临时加载，正式更新通过 AMO 审核签名后本地商店版会自动更新；未新增任何权限，老用户将无感升级并自动迁移旧开关状态。

## 2026-12-09 完整测试与流程补齐

规格 #4、实施票据 #5–#8 已发布，跟踪配置落入源码仓。补充弹窗、首页及后台边界行为测试，并用 Firefox 142 隔离运行验证真实网络头、首页操作、多标签页与后台停止恢复；修复冷启动覆盖新模式、弹窗保存后错误回滚、非首页请求误改写、延迟首屏操作未取消以及 SPI 指纹值验证。自动化 25/25、Firefox 13 项、lint 与构建通过。真实账号权益未验收；完整证据与审查结果见 docs/workflow/v1.2.0-validation.md。

### 审查收尾

Standards 0 项；Spec 3 项：迁移写入失败透传、刷新指纹打乱其他标签页混合次序、删除指纹失败无法降级。均先新增失败回归后修复。最终自动化 29/29、Firefox 集成 13 项、真实 SPI 与推荐接口 HTTP 200/code 0、lint/语法/构建通过。父规格 #4 与原需求 #3 保持打开；真实账号权益待验收，开发工具链仍有16项依赖漏洞，详见验证记录。

### AMO 兼容性警告复核

用户上传报告 0 错误、2 条数据收集声明最低版本警告。升级并锁定 web-ext 10.9.0 后复现；旧版 8.8.0 未检出。依据 Mozilla 文档保留 Firefox 121 最低版本和不收集数据声明，避免仅为清除非阻塞警告排除旧版用户或启用未经验证的 Android 支持。更新发布检查与验证记录；开发依赖审计现余 3 项 moderate。
