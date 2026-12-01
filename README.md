# Cat on Duty v5.2.2

> **WorkBuddy 桌面小猫状态灯 — 统一 Web/Canvas 渲染内核 + Windows 11 WebView2 桌面悬浮小挂件 / macOS 菜单栏常驻小猫，100% 保留原版经典神态与活泼奔跑，内置 4 款逐帧精修花色、5 款追逐玩具与丝滑伸懒腰动画。**

![States preview](docs/states_preview.png)

> 📋 本次版本升级内容请查看 [`CHANGELOG.md`](./CHANGELOG.md)。

## 1. v5.2.2 核心特性（WorkBuddy 监听 · 4 款花色 · 5 款追逐玩具）

- **唯一标准渲染与状态机内核**：采用 **React + TypeScript + HTML5 Canvas (`dist/`)**，Windows 11 桌面端采用轻量化 C# WebView2 外壳直接加载 `dist/index.html?widget=1`，macOS 采用 `NSStatusItem` + 透明 `WKWebView` 直接驻留顶部菜单栏。
- **专注成熟稳定的 WorkBuddy 监听**：
  - 自动检测本机 `WorkBuddy` 主进程（排除辅助进程），非锁定只读尾部 64KB `~/.workbuddy/projects/*/*.jsonl` 会话日志，实时解析工具调用状态。
- **4 款原版逐帧精修花色 & 自定义昵称**：
  - 支持自定义小猫昵称（默认「小煤球」，最多 12 字）与 **4 款猫咪花色**：**经典剪影、奶牛猫、大橘、三花**；在 100% 保留原版手绘轮廓与活泼奔跑的前提下逐帧精准贴合花纹、眼色与深浅任务栏安全描边。
  - 前端作为唯一权威档案引擎，Windows 端持久化至 `%APPDATA%\CatOnDuty\pet-profile.json`，macOS 端持久化至 `~/Library/Application Support/CatOnDuty/pet-profile.json`。
- **5 款柔边追逐玩具自由切换**：
  - 支持 **毛线球 (`yarn`)、小鱼干 (`fish`)、蝴蝶 (`butterfly`)、激光绿点 (`laser`)、纸飞机 (`paperplane`)**，统一 `@2x` 柔边手绘质感，每款拥有独立的奔跑追逐轨迹与停驻姿态，三端右键/菜单栏快捷菜单即时切换。
- **丝滑伸懒腰动画**：
  - 采用 C¹ 连续单调三次样条补间与逐像素对齐的原图蹲姿起止帧，全程实心变形、无损叠溶，彻底消除首尾跳帧与闪烁感。

## 2. 五态丝滑流转规则（严禁本地外壳修改）

1. `busy` (`56×18pt`)：检测到 WorkBuddy 在线且有活跃任务 → 小猫奔跑追逐玩具（5 款玩具任选）；结束前平稳减速停步，直接衔接伸懒腰。
2. `stretchToSit` (`38×18pt`, `3.0s`)：任务刚完成 → 从奔跑停步姿势直接伏低弓背伸懒腰，再收回前爪坐起守着玩具。
3. `idle` (`38×18pt`)：蹲坐待命 → 玩具停在身旁，每 `3.2s` 自然眨眼。
4. `stretchToSleep` (`38×18pt`, `3.0s`)：蹲坐久闲（默认 `180s`，可配 `15s/60s/180s/300s`）→ 原地朝左舒展弓背，顺势蜷身收爪融入趴睡。
5. `sleep` (`38×18pt`)：长期无任务或 WorkBuddy 未运行 → 趴睡守着玩具飘出轻柔 `z`；新任务到来时立即唤醒回到 `busy`。

## 3. Windows 11 WebView2 外壳接入协议 (`?widget=1`)

先构建静态资源：

```bash
npm install
npm run build
```

WebView2 宿主通过 `SetVirtualHostNameToFolderMapping("catonduty.local", distPath, Allow)` 映射 `dist/` 目录，加载透明窗口页：

```
https://catonduty.local/index.html?widget=1&scale=1.5&theme=dark&toy=yarn&glass=1
```

### 宿主 → 页面（`CoreWebView2.PostWebMessageAsJson` 或 `window.__CAT_ON_DUTY__`）

```json
// 1. 实时推送本机 WorkBuddy 活动状态（建议每 250ms~500ms 推送）
{
  "type": "signal",
  "payload": {
    "workBuddyRunning": true,
    "isActive": true,
    "tailType": "toolRunning"
  }
}

// 2. 首次 ready 时下发本地持久化的花色与昵称档案（仅推一次）
{
  "type": "petProfile",
  "payload": {
    "petName": "小煤球",
    "breed": "tuxedo"
  }
}

// 3. 原生菜单快捷切换品种花色
{ "type": "petAction", "action": "setBreed", "value": "orange" }

// 4. 更新托盘/右键菜单配置（深浅主题、5 款玩具、倍率、毛玻璃底、久闲入睡时长）
{
  "type": "config",
  "payload": {
    "theme": "dark",
    "toy": "butterfly",
    "scale": 1.5,
    "glassBackdrop": true,
    "sleepAfterSec": 180
  }
}

// 5. 手动测试伸懒腰转场
{ "type": "triggerStretch", "target": "sit" }
```

### 页面 → 宿主（`window.chrome.webview.postMessage` / `window.webkit.messageHandlers.catOnDuty`）

- `{ "type": "ready", "version": "5.2.2" }`：前端挂载完成（仅首次挂载发送一次），可立即下发 `petProfile` 与初始信号。
- `{ "type": "state", "state": "busy", "width": 121, "height": 48 }`：状态与建议窗口尺寸变化。
- `{ "type": "petProfileSync", "payload": PetProfileState }`：节流同步最新花色与昵称配置，供原生外壳原子落盘。
- `{ "type": "dragStart" }`：左键按下挂件，宿主可直接调用 Win32 `ReleaseCapture` + `WM_NCLBUTTONDOWN(HTCAPTION)` 实现拖窗与边缘吸附。
- `{ "type": "contextMenu", "clientX": 42, "clientY": 18 }`：右键点击挂件，宿主弹出 Win11 原生右键菜单。

## 4. macOS 菜单栏原生外壳 (`macos/CatOnDuty.Mac/`)

macOS 版与 Windows 端共享同一份 `dist/` 渲染内核，小猫直接住在顶部菜单栏（`NSStatusItem` + 透明 `WKWebView`，无 Dock 图标 `LSUIElement = true`），自动适配菜单栏深浅外观与动态宽度，并在菜单栏下拉菜单提供**品种花色**与**5 款追逐玩具**快捷切换。

```bash
bash macos/build_mac.sh
open "macos/build/Cat on Duty.app"
```

详细说明见 `macos/README.md`。

## 5. 本地开发预览

```bash
npm install
npm run dev
```

打开 `http://localhost:3000` 查看完整模拟器、花色精修台与素材预览；打开 `http://localhost:3000/?widget=1` 可直接预览纯透明桌面挂件模式。
