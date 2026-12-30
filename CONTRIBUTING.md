# 开发、测试与提交

[快速开始](README.md) · [架构与接口](docs/开发指南.md) · [团队记录](docs/团队与版本.md)

## 开始修改前

先执行 `git status`，确认本地工作已保存。从最新主线建立短期分支。以下以歌单排序为例。

```sh
git switch main
git pull --ff-only origin main
git switch -c feat/playlist-order
npm ci
npm run dev
```

- 页面放在 `src/pages/`，复用组件在 `src/components/`。优先复用音乐状态和现有控件，避免为一个新页面创建第二个播放器。
- 保留锁文件。只格式化改动的文件，例如 `npx prettier --write src/pages/Library.vue`。`npm run format` 会重写整个 src。
- 提交前用 `git diff --check` 和 `git diff --cached` 检查范围。不要提交个人备份、密钥、浏览器数据、未经确认的媒体和自动化截图。文档配图单独选入 `screenshots/current/`。

## 正式曲库回归

需要已安装的桌面 Chrome。终端一在仓库根目录运行以下命令，保留预览服务。

```sh
npm run lint
npm run build
npm run preview -- --host 127.0.0.1 --port 4213 --strictPort
```

终端二使用 PowerShell。地址末尾保留斜杠。macOS 或 Linux 可将第一行替换为 `export PREVIEW_URL=http://127.0.0.1:4213/`。

```powershell
$env:PREVIEW_URL = 'http://127.0.0.1:4213/'
node scripts/check-integrated.mjs
node scripts/check-reliability.mjs
node scripts/check-catalog.mjs
node scripts/check-storage.mjs
node scripts/check-pip.mjs
node scripts/check-release.mjs
node scripts/check-artists.mjs
node scripts/check-stage.mjs
node scripts/check-bundle.mjs
```

| 脚本                                         | 检查重点                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| [integrated](scripts/check-integrated.mjs)   | 浏览、播放、歌单、队列、本地入口                                                       |
| [reliability](scripts/check-reliability.mjs) | 连续插播与取消、失效歌单链接、曲库缺失后恢复收藏、删除播放中的本地歌曲、手动排序和刷新 |
| [catalog](scripts/check-catalog.mjs)         | 内置曲库风格、组合搜索排序、清除条件、异常记录和断网缓存                               |
| [storage](scripts/check-storage.mjs)         | 模拟存储容量不足、损坏记录隔离与备份校验                                               |
| [pip](scripts/check-pip.mjs)                 | 无边框画中画悬浮窗、跨页保持、媒体会话切歌、权限拒绝恢复与轨道释放                     |
| [release](scripts/check-release.mjs)         | 核对 dist 资源、依赖声明及本机文件隔离，运行前先构建                                   |
| [artists](scripts/check-artists.mjs)         | 关注、搜索、返回位置、六种宽度                                                         |
| [stage](scripts/check-stage.mjs)             | 前奏、人声切换、歌词浏览、横竖屏                                                       |
| [bundle](scripts/check-bundle.mjs)           | 损坏检测、曲序、手机尺寸重复导入                                                       |

这些脚本使用独立浏览器上下文。部分断言依赖示例数据，替换正式曲库后应核对测试前提。预览使用构建产物，改动源码后须重新构建。

## 固定素材浏览器回归

在没有设置 `PREVIEW_URL` 的终端运行 `npm run test:browser`。脚本自动启动仅监听本机的 Vite 测试服务，使用 `browser-test` 模式和独立浏览器上下文，结束后关闭服务。无需另开预览，也不会使用日常曲库和个人歌单。

五组用例分别覆盖发现页拖动和筛选、逐字歌词与全屏、歌单管理和播放模式、异常数据与重试、窄屏导入和队列拼贴。默认使用 Chrome，可通过 `BROWSER_CHANNEL=msedge` 指定 Edge。截图保存在 `output/playwright/regression/`。

如需测试专用构建，可将 `PREVIEW_URL` 指向已启动的 `browser-test` 预览地址。正式曲库请使用上方专项脚本。

## 提交合并请求

推送自己的分支，在 GitHub 选择 `main` 为目标。说明改动解决的用户问题、复现步骤、验证结果和未验证项。界面变更附桌面与手机截图。涉及存储时说明旧数据能否读取、重复导入结果以及恢复方法。
