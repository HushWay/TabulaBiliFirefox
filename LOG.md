日期：2026-05-22
修改了什么：将扩展从基于 Chromium DNR 的实现迁移为 Firefox 可用的 `webRequest` + `background.js` 方案，改写了 `manifest.json`、`popup.js`、`content.js`，新增 `background.js` 与 `FIREFOX_RELEASE.md`，并删除未使用的 `rules.json`。
为什么：当前仓库原实现依赖 Chrome 专有扩展能力，Firefox 不能直接使用，必须改为 Firefox 兼容方案，同时为本地安装和后续 AMO 上架预留基础结构。
下一步是什么：在 Firefox 中通过 `about:debugging#/runtime/this-firefox` 临时加载 `manifest.json` 做实机验证；如果需要生成安装包，再安装 `web-ext` 并执行打包。
注意事项：当前环境未实际启动 Firefox 验证；临时加载不会生成 `.xpi`；若后续要上架 AMO，还需要补充截图、简介、隐私说明和签名发布流程。

日期：2026-05-22
修改了什么：成功生成 `web-ext-artifacts/tabulabili-plus_-1.1.4.zip`，并修改相关说明
