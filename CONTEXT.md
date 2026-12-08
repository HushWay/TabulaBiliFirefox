## 项目目标
维护与演进 Firefox 版 `TabulaBili-Plus`，以符合 Firefox AMO 上架标准、零多余权限与原生 `webRequestBlocking` 架构为原则，持续提供稳定轻量的 B 站首页去个性化体验。

## 工作流程规则

每轮会话关注一个核心任务，在 `LOG.md` 中记录日期、修改内容、原因、下一步与注意事项；领域术语维护在 `GLOSSARY.md`，关键架构取舍记录在 `docs/adr/`。

## 文件结构
```text
TabulaBiliFirefox/
├── manifest.json          # Firefox MV3 扩展配置文件声明
├── core.js                # 共享纯函数领域逻辑（模式、Cookie 过滤、SPI 解析、URL 校验）
├── background.js          # Firefox 后台 webRequestBlocking 拦截与虚拟指纹刷新
├── content.js             # 首页自动「换一换」与降级指纹清理脚本
├── popup.html             # 四模式卡片式控制面板 UI
├── popup.css              # 深浅色自适应样式表
├── popup.js               # 弹窗状态与交互逻辑
├── tests/                 # Node 原生单元测试
├── docs/adr/              # 架构决策记录（ADR）
├── GLOSSARY.md            # 领域术语表
├── FIREFOX_RELEASE.md     # Firefox 本地测试、打包与 AMO 提交说明
├── promo.html             # 【非运行必需】软件截图生成器
├── LICENSE                # MIT 开源许可证
└── README.md              # 项目说明文档
```
