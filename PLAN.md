## 本轮修改计划

目标：在已可本地安装的 Firefox 版本基础上，进一步清理旧版 Chromium 痕迹，补齐后续 AMO 上架所需的仓库说明与基础元数据。

拟修改文件与目的：

1. `PLAN.md`
   - 更新本轮计划，记录本轮清理与上架预留工作的范围。

2. `manifest.json`
   - 视需要补充对 Firefox 分发更友好的元数据。
   - 保持权限最小化，不引入新的运行时依赖。

3. `popup.js`
   - 清理仍然沿用“规则”措辞的状态提示文字，使其与当前 `webRequest` 实现一致。

4. `README.md`
   - 移除残留的 Chrome / DNR / 旧规则文件描述。
   - 补充 Firefox 本地安装、打包和 AMO 提交流程说明。

5. `rules.json`
   - 删除当前 Firefox 版本不再使用的旧版 Chromium 规则文件，避免后续维护和上架时造成误解。

6. `FIREFOX_RELEASE.md`（新增）
   - 单独整理本地安装、`.xpi` 打包、AMO 提交前检查项，方便后续发布。

预期结果：

- 仓库不再包含当前实现未使用的 Chromium DNR 资产。
- 文档描述与实际 Firefox 实现一致。
- 后续若要打包或提交 AMO，仓库内已有明确操作说明。
