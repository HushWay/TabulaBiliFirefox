# TabulaBiliFirefox (初见哔哩火狐版) 简介

在日常浏览 B 站时，我们往往会陷入一个两难的困境：

1. **不登录账号**：虽然能避免算法推荐的信息茧房，但页面频繁弹出烦人的登录框、限制页面滚动，且**最高只能观看 480P/720P 画质**。
2. **登录账号**：能看 1080P 高清和参与评论点赞，但首页推荐流会迅速被算法捕获，反复推送同质化内容，视野日益狭窄。

**TabulaBiliFirefox** 正是为解决这一痛点而生。它源自哲学概念 `Tabula Rasa`（白板说/初生无瑕），让你既能享受登录状态下的完整特权，又能自由调节 B 站首页推荐流的泛化程度，打破信息茧房。

---

## 安装与使用指南

### 1. Firefox 扩展商店安装（推荐）

直接从 Mozilla Add-ons 安装公开版本（已有用户将在新版本通过 AMO 审核后自动更新，配置无损迁移）：

[https://addons.mozilla.org/addon/tabulabili-plus/](https://addons.mozilla.org/addon/tabulabili-plus/)

### 2. 本地安装（开发/调试）

1. 下载扩展：[GitHub Releases](https://github.com/HushWay/TabulaBiliFirefox/releases/latest) 中的 `.zip` 扩展包，或本地执行 `npm install && npm run build`。
2. 打开 Firefox，在地址栏输入 `about:debugging#/runtime/this-firefox`。
3. 点击 **“临时载入附加组件”**。
4. 选择刚下载的 `.zip` 文件（或项目根目录的 `manifest.json`）。

### 3. 使用方法

1. 在浏览器右上角的扩展工具栏中找到 **TabulaBili-Plus** 并将其固定（Pin）。
2. 点击扩展图标打开四选一控制面板：
   * **纯净模式（最高纯净度）**：完全剥离首页推荐请求的全部 Cookie，并在首页载入时自动点击「换一换」替换首屏前 10 条个性化推荐。
   * **探索模式（推荐首选）**：保留首屏内容作为探索起点，后续推荐请求剥离账号登录态、仅保留匿名设备指纹（`buvid3`/`buvid4`），避免重复推送固定缓存流。
   * **混合模式（舒适·破圈并存）**：按标签页交替请求热门泛化流（仅保留设备指纹）与个性化流（完整 Cookie），兼顾破圈与个人喜好。
   * **个性模式（原生算法）**：不做任何干预，恢复 B 站原生个性化推荐算法。
3. **无打扰切换**：在 B 站首页切换模式时，扩展会自动点击「换一换」立即刷新推荐流；如果在视频播放页或其他网站切换，不会重载页面或打断播放。
4. **刷新设备指纹**：在「探索模式」或「混合模式」下，可点击状态栏右侧的 **「🔄 刷新设备指纹」** 按钮，立即换用全新匿名 `buvid3`/`buvid4` 指纹并刷新首页推荐流（不修改或删除浏览器在其他 B 站页面的真实 Cookie，任意标签页均可操作）。

---

## 核心特性

* **画质无损与功能完整**：全局保持你的 B 站账号登录状态，完美享受 1080P+ 高清画质、发弹幕、评论、点赞与收藏功能。
* **四档工作模式**：纯净模式 ＞ 探索模式 ＞ 混合模式 ＞ 个性模式，自由控制对推荐算法的干预强度。
* **Firefox 原生网络层实现**：基于 Firefox MV3 保留的 `webRequestBlocking`，在后台直接按标签页计数并原地过滤出站 `Cookie` 请求头；无需劫持页面 `window.fetch`，无多标签页规则冲突，零新增权限。
* **无损升级与虚拟指纹刷新**：从旧版（v1.1.x）升级时自动将开关状态迁移到对应模式；支持一键获取全新匿名虚拟设备指纹（接口异常时自动降级为首页 Cookie 清理）。
* **自适应深浅色控制面板**：支持系统深色/浅色模式自适应的四卡片单选界面与实时运行状态提示。

---

## 技术原理

B 站首页推荐流通过异步接口 `api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd`（及兼容旧路径）拉取数据。B 站的 Wbi 签名只校验 URL Query 参数，不校验 HTTP 请求头中的 `Cookie`。

TabulaBiliFirefox 在 Firefox 中直接使用 **`webRequest.onBeforeSendHeaders`** 对目标推荐接口进行请求头清洗：

- **纯净模式**：整条剥离 `Cookie` 请求头，并由 `content.js` 在首页载入后自动触发一次「换一换」覆盖服务端渲染（SSR）的首屏前 10 条视频。
- **探索模式**：不自动替换首屏；拦截后续推荐请求，剥离 `SESSDATA` 等账号登录态 Cookie，仅保留匿名设备指纹 `buvid3`/`buvid4`（或在用户点击「刷新设备指纹」后注入扩展持有的全新虚拟设备指纹）。
- **混合模式**：后台按 `tabId` 维护独立请求计数器，单数次请求按「仅留设备指纹」放行热门泛化流，双数次请求透传完整 Cookie 获取个性化流；页面重载或切换模式时自动重置计数。
- **个性模式**：直接放行，不做任何修改。

* **安全与隔离机制**：拦截规则仅针对首页 feed 接口生效。进入视频播放页 (`/video/`) 或用户中心时，视频流请求 (`playurl`) 及其他 API 均不受影响；`content.js` 也仅注入 B 站首页，不会介入视频播放页。

---

## 修改说明

### v1.2.0
1. 「功能性」对齐上游 `tjsky/TabulaBili` v1.2.0，从二元开关升级为 **纯净 / 探索 / 混合 / 个性** 四种工作模式，并同步重构为四卡片单选深浅色面板。
2. 「功能性」新增 **刷新设备指纹** 功能：零新增权限下通过 B 站公开 SPI 接口按需换取全新匿名虚拟 `buvid3`/`buvid4`（异常时自动降级为首页清 Cookie）。
3. 「架构」坚持 Firefox 原生 `webRequestBlocking` 实现（参见 [ADR-0001](docs/adr/0001-firefox-native-webrequest-architecture.md)），免去上游 Chrome 的 `MAIN` 世界 `fetch` 劫持与全局 DNR 规则竞争问题。
4. 「稳定性」支持 `v1.1.5` 老用户 `isTabulaBiliEnabled` 无损迁移（开启→纯净，关闭→个性，新装默认→探索）；修复 MV3 非持久事件页冷启动异步竞态与视频页切换模式的消息报错；补充 `node --test` 自动化单元测试。

### v1.1.x
1. 优化 B 站域名匹配逻辑，防止误匹配三方网页。
2. 拆分独立样式表，优化弹窗排版与扩展命名/图标以符合商店分发要求。
3. 加入首页自动「换一换」应对首屏 SSR 个性化视频。
4. 将 Chromium DNR 实现迁移为 Firefox 可用的 `webRequest` 拦截实现并上架 AMO。

---

## 常见问题 (FAQ)

#### Q1：为什么「纯净模式」有时会刷到重复视频？
在纯净模式下扩展移除了整个 `Cookie` 请求头，B 站后端无法区分已推送历史，容易将无 Cookie 请求识别为爬虫并在一段时间内返回相对固定的缓存热门流。若希望每次都有新鲜内容，建议切换到 **探索模式** 或 **混合模式**。

#### Q2：探索模式/混合模式下的「刷新设备指纹」有什么用？
探索/混合模式需要向 B 站提供匿名设备指纹（`buvid3`/`buvid4`）来避免重复推送。长时间使用同一对设备指纹后，B 站仍可能逐渐围绕该设备指纹构建推荐画像。点击 **刷新设备指纹** 会让扩展立即换用一对全新的匿名指纹，切断基于设备指纹的长期追踪，同时不会删除你在 B 站其他页面的真实 Cookie。

#### Q3：会影响我的历史播放记录、弹幕和点赞收藏吗？
**没有任何影响。** 扩展只处理首页推荐流请求，你在播放页的画质、观看进度、一键三连、稍后再看等行为都正常保存在你的 B 站账号下。

#### Q4：为什么 Firefox 版没有上游仓库里的 `content-main.js` 和 `rules.json`？
Chrome MV3 移除了 `webRequestBlocking`，上游不得不通过 `declarativeNetRequest` + 劫持 `window.fetch` 绕路实现混合模式。Firefox 完整保留了 `webRequestBlocking`，我们在后台网络层即可原位完成多标签页计数与 Cookie 过滤，更轻、更稳，也不会与其他前端脚本冲突。详见 [docs/adr/0001-firefox-native-webrequest-architecture.md](docs/adr/0001-firefox-native-webrequest-architecture.md)。

#### Q5：从 v1.1.5 升级到 v1.2.0 会丢失设置或弹出新权限提示吗？
**不会。** v1.2.0 未新增任何浏览器权限，AMO 用户将静默自动更新；旧版已开启状态会自动迁移为「纯净模式」，已关闭状态自动迁移为「个性模式」。

---

## 目录结构

```text
TabulaBiliFirefox/
├── manifest.json          # Firefox MV3 扩展配置声明
├── core.js                # 共享领域逻辑（模式迁移、Cookie 过滤、URL 校验、SPI 解析）
├── background.js          # Firefox 后台 webRequestBlocking 拦截与虚拟指纹管理
├── content.js             # 首页自动「换一换」与降级指纹清理脚本
├── popup.html             # 四模式卡片式控制面板 UI
├── popup.css              # 深浅色自适应样式表
├── popup.js               # 弹窗状态管理、无打扰切换与指纹刷新交互
├── tests/                 # Node 原生单元测试（core.test.js / background.test.js）
├── docs/adr/              # 架构决策记录（ADR）
├── GLOSSARY.md            # 项目领域术语表
├── FIREFOX_RELEASE.md     # Firefox 本地测试、打包与 AMO 发布指南
├── promo.html             # 【非运行必需】软件截图生成器
├── LICENSE                # MIT 开源许可证
└── README.md              # 项目说明文档
```

---

## 📄 开源与许可声明 (License & Open Source)

本项目采用 **MIT 开源许可证 (MIT License)**。

原作者没有上架应用商店的计划，根据原作者意愿扩展内保留他的博客信息。

* **自由开发与分发**：任何人都可以自由地获取源码、修改功能逻辑、定制 UI 界面，甚至打包分发或用于商业项目。
* **署名要求**：仅需在二次开发或分发时保留原作者版权及许可声明。
* **免责声明**：本扩展按原样提供，作者不对任何因使用或修改本扩展产生的意外损失或账号问题承担连带责任。

---

## 🌐 联系与关注二开作者

- **tjsky**
   - **Blog**: [秋风于渭水](https://www.tjsky.net)
   - **GitHub**: [tjsky](https://github.com/tjsky)

- **HushWay**
   - **E-mail**: pseudoway@163.com
   - **Blog**: [心之回响](https://hushway.github.io/blog/)
   - **GitHub**: [HushWay](https://github.com/HushWay)

---

## 🌐 联系与关注原作者

* **Blog**: [wangdaodao.me](https://wangdaodao.me)
* **项目介绍**: [TabulaBili - 初见哔哩](https://wangdaodao.me/2026/tabulabili/)
* **Twitter / X**: [@goodwdd](https://twitter.com/goodwdd)
* **GitHub**: [wangdaodaodao](https://github.com/wangdaodaodao)

---
**Author**: wangdaodao | **Upstream Plus**: tjsky | **Firefox Maintainer**: HushWay | **License**: MIT
