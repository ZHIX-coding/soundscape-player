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
node scripts/check-artists.mjs
node scripts/check-stage.mjs
node scripts/check-bundle.mjs
```

| 脚本 | 检查重点 |
| --- | --- |
| [integrated](scripts/check-integrated.mjs) | 浏览、播放、歌单、队列、本地入口 |
| [artists](scripts/check-artists.mjs) | 关注、搜索、返回位置、六种宽度 |
| [stage](scripts/check-stage.mjs) | 前奏、人声切换、歌词浏览、横竖屏 |
| [bundle](scripts/check-bundle.mjs) | 损坏检测、曲序、手机尺寸重复导入 |

这些脚本使用独立浏览器上下文。部分断言依赖示例数据，替换正式曲库后应核对测试前提。预览使用构建产物，改动源码后须重新构建。

## 独立素材测试

`npm run test:browser` 使用另一套固定素材。先在终端一构建专用版本并预览，再开一个没有设置 PREVIEW_URL 的新终端执行测试。

```sh
npm run build -- --mode browser-test --outDir node_modules/.cache/browser-test
npm run preview -- --outDir node_modules/.cache/browser-test --host 127.0.0.1 --port 4173 --strictPort
```

该脚本可通过 `BROWSER_CHANNEL=msedge` 指定 Edge，默认截图目录为 `output/playwright/regression/`。旧测试用例与当前 UI 可能存在差异，单独记录运行结果。

## 提交合并请求

推送自己的分支，在 GitHub 选择 `main` 为目标。说明改动解决的用户问题、复现步骤、验证结果和未验证项。界面变更附桌面与手机截图。涉及存储时说明旧数据能否读取、重复导入结果以及恢复方法。
