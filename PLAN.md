## 本轮修改计划

目标：将 GitHub Actions 发布流程从错误指向 `.xpi` 的配置，回退为生成 Firefox 可用于测试和提交流程的 `zip` 扩展包。

拟修改文件与目的：

1. `.github/workflows/release.yml`
   - 将当前 `npm run build` 后上传 `web-ext-artifacts/*.xpi` 的配置，改回上传 `web-ext build` 实际生成的 `zip` 文件。
   - 继续保留 Node.js 安装和标准构建流程，保证 CI 与本地打包一致。

2. `README.md`
   - 修正文档中对 GitHub Release 产物的说明，明确自动发布产物是 `zip`。
   - 说明 `zip` 可用于 `about:debugging` 临时测试，正式分发仍涉及签名问题。

3. `FIREFOX_RELEASE.md`
   - 调整 GitHub Actions 自动打包说明，明确 `web-ext build` 的实际产物为 `zip`。
   - 区分 `zip` 测试包、AMO 上传包与签名后的安装形态。

4. `LOG.md`
   - 任务完成后按约定写入 5 行记录：日期、修改了什么、为什么、下一步是什么、注意事项。

预期结果：

- GitHub Actions 发布流程与 `web-ext build` 的真实行为一致。
- Release 产物回到可直接用于 Firefox 临时测试和 AMO 上传的 `zip` 文件。
- 文档不再错误声称自动产出 `.xpi`。
