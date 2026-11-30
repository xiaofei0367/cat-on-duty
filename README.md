# Cat on Duty v5.1

> **看一眼小猫就知道本地 AI Agent 有没有在干活 — 统一 Web/Canvas 渲染内核 + Windows 11 WebView2 桌面悬浮小挂件 / macOS 菜单栏状态灯。**

![States preview](docs/states_preview.png)

## 1. v5.1 架构定案（唯一标准源）

- **技术栈确定**：采用 **React + TypeScript + HTML5 Canvas (`dist/`) 作为唯一渲染与状态机内核**，Windows 11 桌面端采用 **轻量化 C# WebView2 外壳**直接加载 `dist/index.html?widget=1`（取代早期 `windows_plan.md` 中在 WPF 里重画精灵图的草案）。
- **这样分工的优势**：小猫的全部画风、毛茸茸 `@2x` 边缘质感、五态衔接动效由本仓库统一迭代；本地桌面外壳只需极简包装 + 抓取本机进程/日志/token 状态，升级版本时直接替换 `dist/` 即可，零重复移植成本。

## 2. 五态丝滑流转规则（严禁本地外壳修改）

1. `busy` (`56×18pt`)：检测到 `WorkBuddy.exe` 运行且有活跃会话或 `token` 增量 → 小猫奔跑追逐玩具（毛线球/小鱼干）；结束前平稳减速停步，直接衔接伸懒腰。
2. `stretchToSit` (`38×18pt`, `2.6s`)：任务刚完成 → 从奔跑停步姿势直接伏低弓背伸懒腰，再收回前爪坐起守球（无突兀先蹲坐再伸展）。
3. `idle` (`38×18pt`)：蹲坐守球 → 玩具停在身旁，每 `3.2s` 自然眨眼。
4. `stretchToSleep` (`38×18pt`, `2.6s`)：蹲坐久闲（默认 `180s`，可配 `15s/60s/180s/300s`）→ 原地朝左舒展弓背，顺势蜷身收爪融入趴睡。
5. `sleep` (`38×18pt`)：长期无任务或 `WorkBuddy.exe` 未运行 → 趴睡守着玩具飘出轻柔 `z`；新任务或新 token 消耗到来时立即唤醒回到 `busy`。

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
// 1. 实时推送本机 WorkBuddy 与 token 活动状态（建议每 250ms~500ms 或文件变更时推送）
{
  "type": "signal",
  "payload": {
    "workBuddyRunning": true,
    "isActive": true,
    "tailType": "toolRunning",
    "tokenDelta": 420,
    "totalTokens": 12840,
    "effectiveCalmAfterSec": 4.0
  }
}

// 2. 更新托盘/右键菜单配置（深浅主题、玩具、倍率、毛玻璃底、久闲入睡时长）
{
  "type": "config",
  "payload": {
    "theme": "dark",
    "toy": "yarn",
    "scale": 1.5,
    "glassBackdrop": true,
    "sleepAfterSec": 180
  }
}

// 3. 手动测试伸懒腰转场
{ "type": "triggerStretch", "target": "sit" }
```

### 页面 → 宿主（`window.chrome.webview.postMessage`）

- `{ "type": "ready", "version": "5.1" }`：前端挂载完成，可立即下发初始配置与状态。
- `{ "type": "state", "state": "busy", "width": 122, "height": 48 }`：状态与建议窗口尺寸变化。
- `{ "type": "dragStart" }`：左键按下挂件，宿主可直接调用 Win32 `ReleaseCapture` + `WM_NCLBUTTONDOWN(HTCAPTION)` 实现丝滑拖窗与边缘吸附。
- `{ "type": "contextMenu", "clientX": 42, "clientY": 18 }`：右键点击挂件，宿主弹出 Win11 原生托盘/右键菜单。

## 4. macOS 菜单栏原生外壳 (`macos/CatOnDuty.Mac/`)

macOS 版与 Windows 端共享同一份 `dist/` 渲染与状态机内核，但尊重 macOS 习惯：**小猫直接住在顶部菜单栏（`NSStatusItem` + 透明 `WKWebView`），无 Dock 图标（`LSUIElement = true`），不弹桌面悬浮窗**，并随菜单栏深浅色自动切换纯白/墨黑小猫与动态宽度（`60pt` 奔跑 / `42pt` 蹲坐与趴睡）。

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

打开 `http://localhost:3000` 查看完整模拟器与素材工坊；打开 `http://localhost:3000/?widget=1` 可直接预览纯透明桌面挂件模式。
