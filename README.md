# 声境 · Soundscape

## 项目背景与目标用户

本项目选题来自《前端开发实训》Web 方向。我们围绕一个具体问题设计播放器——浏览、检索和整理曲库时，怎样让正在播放的歌曲、队列顺序和歌词进度保持一致？

面向学习、通勤和休息场景的沉浸式音乐播放器。记得封面时可以在展厅里找歌，知道歌名时可以直接搜索。切到歌手、歌单或队列时，音乐会继续播放。

**Vue 3 · Vite · Pinia · Vue Router · JavaScript**　｜　《前端开发实训》Web 方向小组项目

[使用与答辩](docs/使用与答辩.md) · [架构与曲库接口](docs/开发指南.md) · [测试与协作](CONTRIBUTING.md) · [成员贡献](docs/团队与版本.md) · [课程要求](frontend-training-assessment.pdf)

![发现页的三排封面墙与悬浮播放栏](screenshots/current/library.jpg)

| 播放页 · 封面取色与同步歌词 | 队列拼贴 · 定位当前曲目 |
| --- | --- |
| ![播放页前奏](screenshots/current/player.jpg) | ![队列拼贴](screenshots/current/queue.jpg) |

## 快速开始

需要 Git、Node.js 24 和 npm。仓库含音频，首次下载较大。已下载 ZIP 的同学请先完整解压，在含 `package.json` 的目录直接从 `npm install` 开始。

```sh
git clone --depth 1 https://github.com/ZHIX-coding/soundscape-player.git
cd soundscape-player
npm install
npm run dev
```

打开终端给出的地址，点击一张封面开始播放。默认读取[内置目录](public/music-library/catalog.json)，当前收录 176 条曲目记录，无需启动后端或配置密钥。

## 页面结构与功能

| 页面 | 路由 | 可以做什么 |
| --- | --- | --- |
| 发现 | `/#/library` | 拖动封面、提交搜索、筛选和排序，切换列表与空间卡片 |
| 歌手 | `/#/artists` | 切换精选与关注，按首字母定位，查看歌手、专辑和全部歌曲 |
| 歌单 | `/#/my`、`/#/my/:id` | 收藏、建单、切换画廊与网格、置顶、合并、调整曲序和封面 |
| 本地 | `/#/local` | 导入音频、文件夹或 ZIP，管理封面和歌词，迁移数据 |
| 播放 | `/#/player` | 点击歌词跳转，自由组合歌词和背景，进入全屏 |
| 队列拼贴 | `/#/queue` | 纵向循环浏览，定位当前歌曲，打开播放列表 |

### 用一组操作核对结果

1. 在发现页输入 **Coldplay**，按回车提交。默认曲库中有 7 首，选择「摇滚」后剩 5 首。按时长从短到长排序，第一首为 *Adventure of a Lifetime*，最后一首为 *The Scientist*。
2. 播放全部结果，打开播放列表核对数量和顺序。进入队列拼贴，纵向滚动后定位当前曲目，切歌时观察中心封面和底栏是否同步。
3. 将队列保存成歌单，切换到「歌单」查看。尝试用空名称建单，检查表单提示。刷新页面后核对已保存的歌单。
4. 从底栏进入播放页，拖动歌词并点选目标句。切换歌词样式和动态背景，观察进度、歌词高亮与音频的对应关系。

## 技术栈与数据来源

| 层次 | 实现与代码入口 |
| --- | --- |
| 页面 | Vue 3、JavaScript、响应式 CSS 和 [Vue Router 哈希路由](src/main.js)。手机端可用触控手势浏览曲目。 |
| 播放 | [Pinia 音乐仓库](src/stores/music.js)管理曲目、队列和进度。[全局播放器](src/components/GlobalPlayer.vue)与播放页共享状态。 |
| 曲库 | 默认从静态 JSON 读取歌曲 ID、标题、歌手、编辑分类、时长和媒体路径。可通过 `VITE_CATALOG_URL` 替换目录，字段约定见[解析模块](src/data/remote.js)。 |
| 本地数据 | music-metadata 解析用户文件。IndexedDB 保存导入文件，localStorage 保留偏好与播放记录。本机备份接口默认关闭，静态部署无需启用。 |
| 工程 | Vite 开发与构建，Git 协作，ESLint 与 Prettier 规范代码，playwright-core 驱动浏览器回归。 |

## 构建与预览

```sh
npm run lint
npm run build
npm run preview -- --host 127.0.0.1 --port 4213 --strictPort
```

打开[本机生产预览](http://127.0.0.1:4213/#/library)。发布时将整个 `dist/` 交给 HTTP 静态服务，保留目录结构。直接双击 HTML 不能代表部署结果。[浏览器测试命令和验收范围](CONTRIBUTING.md)

## 自动化检查

使用 Node.js 24 和已安装的 Google Chrome。复现锁文件环境可先运行 `npm ci`。测试脚本会启动本地服务。

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 依次执行静态检查、生产构建、回归脚本和发行清单核对 |
| `npm test -- catalog storage backup-api word-paint wall` | 单独复查目录、存储、备份接口、歌词绘制和拼贴布局 |
| `npm run test:browser` | 使用独立测试数据检查浏览器交互 |

## 已知问题与使用限制

- 歌单、收藏和偏好跟随浏览器与站点地址。更换端口、浏览器或设备前，请在「本地 → 打包与迁移」导出备份。分享歌单地址不会传输私人数据。
- 本地文件存入 IndexedDB，受浏览器配额限制。清除站点数据可能丢失导入内容。大包请分批处理，当前迁移工具不支持加密 ZIP 和 ZIP64。
- 歌词精度取决于时间标记。只有逐行时间的歌词无法提供原始逐字时序。音频格式和全屏体验受浏览器支持情况影响。
- [素材说明](docs/素材.md)区分正式曲库与测试素材。仓库公开不代表第三方音频、歌词或图片已获再分发许可。对外发布前请逐项核实或替换。

## 小组分工与版本记录

| Git 作者 | 主要工作 | 代表提交 |
| --- | --- | --- |
| Zhix | 页面整合、画廊与队列布局、歌词同步、回归检查 | [队列布局](https://github.com/ZHIX-coding/soundscape-player/commit/08f8112) |
| hutaao | 媒体快捷键、听歌统计、备份迁移与悬浮窗 | [数据迁移](https://github.com/ZHIX-coding/soundscape-player/commit/0a5e3bf) |
| away | 沉浸播放舞台、专辑背景与光影 | [播放舞台](https://github.com/ZHIX-coding/soundscape-player/commit/2f0aa6c) |

[分工与开发记录](docs/团队与版本.md) · [完整提交历史](https://github.com/ZHIX-coding/soundscape-player/commits/main/)

## 参考与工具

空间陈列与歌词舞台的交互设计参考了 Folia。开发中使用 Codex 辅助代码编写、问题排查、测试和文档整理。第三方媒体与测试素材的来源、许可范围见[素材与参考资料](docs/素材.md)。

[最新界面截图](screenshots/current/) · [阶段验收记录](docs/阶段验收.md) · [早期方案与交接](项目方案与开发交接.md)
