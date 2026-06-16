## 项目目标
将这个项目转换成Firefox可以使用的版本，最好采用Firefox可以上架的标准来改动

## 工作流程规则

每轮会话关注一个核心任务，我在`LOG.md`中给出需求、预期结果、验收标准、最终改动，AI每次读取最新的几条唤醒记忆

## 文件结构
TabulaBili-Plus/
├── manifest.json   # 扩展配置文件声明
├── background.js   # Firefox 后台请求拦截逻辑
├── popup.html      # 精美的弹窗控制面板 UI
├── popup.css       # 独立拆分的样式表
├── popup.js        # 弹窗逻辑与开关切换脚本
├── content.js      # 自动化「换一换」脚本
├── FIREFOX_RELEASE.md # Firefox 本地安装、打包与 AMO 提交说明
├── promo.html      # 【非运行必需】软件截图生成器
├── LICENSE         # MIT 开源许可证
└── README.md       # 项目说明文档