# Firefox 发布说明

## 1. 本地临时安装

1. 打开 Firefox。
2. 访问 `about:debugging#/runtime/this-firefox`。
3. 点击“临时载入附加组件”。
4. 选择当前目录下的 `manifest.json`。

说明：
- 这种方式适合自用和调试。
- 重启 Firefox 后需要重新临时加载。

## 2. 本地打包为 XPI

推荐工具：`web-ext`

常见流程：

1. 安装 Node.js。
2. 在项目根目录执行 `npm install`。
3. 执行 `npm run build`。
4. 在 `web-ext-artifacts/` 目录中取得 `.xpi` 文件。

说明：
- 未签名的 `.xpi` 通常不适合普通用户长期直接安装。
- 正式分发通常需要通过 AMO 签名。

## 3. 提交 AMO 前检查

提交前建议确认以下内容：

1. `manifest.json` 中的权限是否保持最小化。
2. 扩展说明页是否明确说明会拦截的请求范围与用途。
3. 是否准备好图标、截图、简介、详细描述。
4. 是否准备好隐私说明，说明只对 B 站首页推荐接口移除 `Cookie`，不上传用户数据。
5. 是否在 Firefox 中手动验证：
   - 扩展开关能正常保存状态。
   - 启用时首页推荐请求会被去 Cookie。
   - 关闭时 B 站恢复个性化推荐。
   - 非首页或非目标接口不受影响。

## 4. 当前实现说明

当前 Firefox 版本采用：

- `background.js` 中的 `webRequest.onBeforeSendHeaders`
- `popup.js` 中的本地开关状态管理
- `content.js` 中的首页“换一换”自动刷新逻辑

当前版本不再使用 Chromium 的 `declarativeNetRequest` 规则文件。
