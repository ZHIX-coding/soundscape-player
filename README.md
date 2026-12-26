# 声境 · Soundscape

面向学习、通勤和休息场景的沉浸式音乐播放器。记得封面时可以在展厅里找歌，知道歌名时可以直接搜索。切到歌手、歌单或队列时，音乐会继续播放。

**Vue 3 · Vite · Pinia · Vue Router · JavaScript**　｜　《前端开发实训》Web 方向小组项目

[使用与答辩](docs/使用与答辩.md) · [架构与曲库接口](docs/开发指南.md) · [测试与协作](CONTRIBUTING.md) · [成员贡献](docs/团队与版本.md) · [课程要求](frontend-training-assessment.pdf)

![发现页的三排封面墙与悬浮播放栏](screenshots/current/library.jpg)

| 播放页 · 封面取色与同步歌词 | 队列拼贴 · 定位当前曲目 |
| --- | --- |
| ![播放页前奏](screenshots/current/player.jpg) | ![队列拼贴](screenshots/current/queue.jpg) |

## 快速开始

需要 Git、Node.js 24 和 npm。仓库含音频，首次下载较大。已下载 ZIP 的同学请先完整解压，在含 `package.json` 的目录直接从 `npm ci` 开始。

```sh
git clone --depth 1 https://github.com/ZHIX-coding/soundscape-player.git
cd soundscape-player
npm ci
npm run dev
```

打开终端给出的地址，点击一张封面开始播放。默认读取[内置目录](public/music-library/catalog.json)，当前收录 176 条曲目记录，无需启动后端或配置密钥。

## 页面与操作

| 页面 | 路由 | 可以做什么 |
| --- | --- | --- |
| 发现 | `/#/library` | 拖动封面、提交搜索、筛选和排序，切换列表与空间卡片 |
| 歌手 | `/#/artists` | 切换精选与关注，按首字母定位，进入歌手详情 |
| 歌单 | `/#/my`、`/#/my/:id` | 收藏、建单、调整曲序、设置封面、打包下载 |
| 本地 | `/#/local` | 导入音频、文件夹或 ZIP，管理封面和歌词，迁移数据 |
| 播放 | `/#/player` | 点击歌词跳转，自由组合歌词和背景，进入全屏 |
| 队列拼贴 | `/#/queue` | 纵向循环浏览，定位当前歌曲，打开播放列表 |

## 构建与预览

```sh
npm run lint
npm run build
npm run preview -- --host 127.0.0.1 --port 4213 --strictPort
```

打开[本机生产预览](http://127.0.0.1:4213/#/library)。发布时将整个 `dist/` 交给 HTTP 静态服务，保留目录结构。直接双击 HTML 不能代表部署结果。[浏览器测试命令和验收范围](CONTRIBUTING.md)

## 数据与已知限制

- 歌单、收藏和偏好跟随浏览器与站点地址。更换端口、浏览器或设备前，请在「本地 → 打包与迁移」导出备份。分享歌单地址不会传输私人数据。
- 本地文件存入 IndexedDB，受浏览器配额限制。清除站点数据可能丢失导入内容。大包请分批处理，当前迁移工具不支持加密 ZIP 和 ZIP64。
- 歌词精度取决于时间标记。只有逐行时间的歌词无法提供原始逐字时序。音频格式和全屏体验受浏览器支持情况影响。
- [素材说明](docs/素材.md)区分正式曲库与测试素材。仓库公开不代表第三方音频、歌词或图片已获再分发许可。对外发布前请逐项核实或替换。

## 团队与项目记录

按 Git 记录，Zhix 主要参与播放器、画廊与集成，hutaao 参与媒体快捷键、统计与迁移，away 参与沉浸舞台和专辑背景。详见[贡献证据与版本记录](docs/团队与版本.md)。

[最新界面截图](screenshots/current/) · [阶段验收记录](docs/阶段验收.md) · [早期方案与交接](项目方案与开发交接.md)
