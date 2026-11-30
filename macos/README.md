# Cat on Duty v5.1 — macOS 菜单栏原生外壳 (`CatOnDuty.Mac`)

与 Windows 11 桌面悬浮窗外壳（`windows/CatOnDuty.Win/`）共享同一份前端渲染与五态状态机内核（`dist/index.html?widget=1`），但尊重 macOS 原生体验：**小猫直接住在顶部菜单栏（`NSStatusItem`）里，不弹桌面悬浮窗，也没有 Dock 图标（`LSUIElement = true`）。**

## 架构要点

- **直接住在菜单栏 (`MenuBarCatView.swift`)**：
  - 将透明 `WKWebView`（`drawsBackground = false`，点击事件透传给原生 `NSStatusBarButton`）直接嵌入 `NSStatusItem.button`。
  - 加载同一份构建产物：`catonduty://app/index.html?widget=1&menubar=1&scale=1&theme=dark&toy=yarn&glass=0&sleepAfter=180`。
  - 根据状态动态伸缩菜单栏宽度：追球工作时 `60pt`（`56×18pt` 画布），伸懒腰 / 蹲坐 / 趴睡时自动收窄为 `42pt`（`38×18pt` 画布）。
  - 自动监听菜单栏真实明暗外观（`effectiveAppearance`），壁纸或系统深浅色切换时小猫自动在纯白与墨黑间切换（也可在菜单中手动锁定）。
  - 启用 `userInitiatedAllowingIdleSystemSleep` 防止 macOS App Nap 暂停 60fps 动画，同时不影响系统正常休眠。
- **三级 `dist/` 路径解析**（零硬编码路径）：
  1. 环境变量 `CAT_ON_DUTY_DIST`
  2. `.app` 内置 `Contents/Resources/dist`
  3. 从可执行文件与当前工作目录向上自动查找 `dist/index.html`
- **本机信号采集 (`WorkBuddyMonitor.swift`)**：
  - 通过 `NSWorkspace` + Darwin `proc_listallpids`/`proc_pidpath` 检测主 `WorkBuddy` 进程（排除 `workbuddy-cua` / `workbuddy-cu`）。
  - 扫描 `~/.workbuddy/projects/*/*.jsonl`，非锁定只读尾部 64KB，同步解析 `tailType`（`toolRunning` / `justSent` / `msgDone` / `none`）与真实 `usage` token 增量。
- **与 Windows 端 100% 统一的双向协议**：
  - URL 查询参数用 `sleepAfter`，运行时回推 `config` 消息用 `sleepAfterSec`。
  - 宿主 → 页面：`signal` / `config` / `triggerStretch`。
  - 页面 → 宿主：`ready` / `state`（经 `window.webkit.messageHandlers.catOnDuty`）。

## 一键构建与安装

在装有 Xcode Command Line Tools 的 Mac 上，在仓库根目录执行：

```bash
bash macos/build_mac.sh
open "macos/build/Cat on Duty.app"
```

可选参数：

- `bash macos/build_mac.sh --build-web`：先强制重新执行 `npm run build` 再打包 `.app`。
- `bash macos/build_mac.sh --universal`：编译 `arm64 + x86_64` 通用二进制。

安装到应用程序文件夹：

```bash
cp -R "macos/build/Cat on Duty.app" /Applications/
```

> 注：v5.0 遗留的根目录 `build.sh` 与 `build_release.sh`（引用已删除的 `breathing_dot.swift` / `cpu_probe.c`）已彻底废弃；如 `main` 分支仍残留这两个死脚本，合并时直接删除即可。
