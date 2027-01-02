# 开发、测试与提交

[快速开始](README.md) · [架构与接口](docs/开发指南.md) · [团队记录](docs/团队与版本.md) · [实测记录](docs/阶段验收.md)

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

## 提交前检查

安装依赖和桌面 Chrome 后，在项目根目录运行 `npm run check`。它依次执行静态检查、生产构建、自动化测试和发行检查。完整测试包含两首歌的同步检查，预计需要数分钟。

- `npm test` 自动发现 `scripts/check-*.mjs`，发行检查单独在构建后运行。
- `npm test -- storage backup-api bundle` 只检查存储、备份接口和迁移包。名称取自脚本文件名，省去 `check-` 和 `.mjs`。
- `npm test -- pip video-pip` 分别验证交互式悬浮窗和视频画中画。浏览器支持两者时，应用优先保留交互式小窗。

测试入口会启动临时本地开发服务，禁用本机磁盘备份，并单独为固定素材启动测试服务。各项独立执行，结束时汇总失败项目并返回非零退出码。运行摘要输出到终端。部分测试会写入 `output/`，该目录不纳入 Git。需要留存日志时可使用下方命令。

### 按改动选择回归范围

[测试调度器](scripts/run-checks.mjs)发现 30 个测试脚本，另有一个独立的发行检查。以下各行可单独运行。命令中的名称与 `scripts/check-名称.mjs` 对应。

```sh
npm test -- integrated browser catalog artists albums
npm test -- collections depth management local bundle
npm test -- reliability storage backup-api queue-source continuity listening
npm test -- lyric-sync word-paint lyric-gesture interlude passages
npm test -- stage stage-effects performance mobile mobile-progress
npm test -- media pip video-pip wall
```

`npm test` 会将子进程的 `PREVIEW_URL` 设为本次 Vite 开发服务的实际地址。固定素材的 `browser` 另开服务。若要验证刚构建的 `dist/`，请直接执行下节的 Node 脚本。

PowerShell 下可单独记录回归输出。运行结束后核对退出码，勿将日志中的私人路径或本地数据直接提交。

```powershell
New-Item -ItemType Directory -Force output | Out-Null
npm.cmd run check *> output/check.log
$exitCode = $LASTEXITCODE
Get-Content output/check.log -Tail 25
if ($exitCode -ne 0) { throw "检查失败，退出码 $exitCode" }
```

## 手动检查生产构建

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
node scripts/check-artists.mjs
node scripts/check-stage.mjs
node scripts/check-bundle.mjs
node scripts/check-release.mjs
Remove-Item Env:PREVIEW_URL
```

### 验证 45 组歌词和背景组合

保留上一步的生产预览服务，在新的 PowerShell 终端运行以下命令。默认的 [word-paint](scripts/check-word-paint.mjs) 只检查 9 组代表搭配，完整模式会执行 9 × 5 组，每组 5 个定位点。

```powershell
$env:PREVIEW_URL = 'http://127.0.0.1:4213/'
$env:FULL_LYRIC_MATRIX = '1'
try {
  node scripts/check-word-paint.mjs
  if ($LASTEXITCODE -ne 0) { throw '歌词组合检查失败' }
} finally {
  Remove-Item Env:FULL_LYRIC_MATRIX, Env:PREVIEW_URL
}
```

macOS 或 Linux 可在仓库根目录执行 `PREVIEW_URL=http://127.0.0.1:4213/ FULL_LYRIC_MATRIX=1 node scripts/check-word-paint.mjs`。若只需要开发服务，设置 `FULL_LYRIC_MATRIX=1` 后运行 `npm test -- word-paint` 即可。

定位通过后另跑 `npm test -- lyric-sync` 检查连续播放。两项测试分别依赖正式目录里的 Yellow 与《起风了》等指定曲目。遇到缺失条目，先核对曲库来源与测试前提。修改源码后重新构建，再检查生产预览。

## 固定素材浏览器回归

在没有设置 `PREVIEW_URL` 的终端运行 `npm run test:browser`。脚本自动启动仅监听本机的 Vite 测试服务，使用 `browser-test` 模式和独立浏览器上下文，结束后关闭服务。无需另开预览，也不会使用日常曲库和个人歌单。

五组用例分别覆盖发现页拖动和筛选、逐字歌词与全屏、歌单管理和播放模式、异常数据与重试、窄屏导入和队列拼贴。默认使用 Chrome，可通过 `BROWSER_CHANNEL=msedge` 指定 Edge。截图保存在 `output/playwright/regression/`。

如需测试专用构建，可将 `PREVIEW_URL` 指向已启动的 `browser-test` 预览地址。正式曲库请使用上方专项脚本。

## 提交合并请求

推送自己的分支，在 GitHub 选择 `main` 为目标。说明改动解决的用户问题、复现步骤、验证结果和未验证项。界面变更附桌面与手机截图。涉及存储时说明旧数据能否读取、重复导入结果以及恢复方法。
