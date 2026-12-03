# Cat on Duty v5.3.1

> **WorkBuddy 桌面小猫状态灯 — 统一 Web/Canvas `@4x` 渲染内核 + Windows 11 WebView2 桌面悬浮挂件 / macOS 菜单栏常驻小猫。支持「每日 Token 自动长胖」与「手动档随时切三形态」（`<20M` 小奶猫 → `20~100M` 标准成年猫 → `≥100M` 糯米大猫球，每天 00:00 自动重置）、3 款 `@4x` 定稿花色、自定义取名与新版比例自适应追逐玩具。**

![States preview](docs/states_preview.png)

> 📋 完整版本更新记录请查看 [`CHANGELOG.md`](./CHANGELOG.md)。

## 1. v5.3.1 核心特性（自动养成 + 手动切形态 · 3 款 `@4x` 花色 · 5 款追逐玩具）

- **每日 Token 投喂成长 + 手动档双模式**：
  - **自动养成（默认）**：将当日 AI 会话总 Token（含输入、输出与缓存）直接作为小猫的今日食量，越用越胖：
    - `< 20M`：**Lv.1 小奶猫**（大头短腿、蹦跳追玩具）
    - `20M ~ 100M`：**Lv.2 标准成年猫**（标准体型、疾驰追玩具）
    - `≥ 100M`：**Lv.3 糯米大猫球**（圆滚滚大猫球、迈小短腿扭屁股追玩具）
  - **手动档随时切换**：可在菜单栏/右键「体型形态」子菜单或 Web 面板中随时切换并固定 **Lv.1 小奶猫 / Lv.2 标准成年猫 / Lv.3 糯米大猫球**，也可一键切回「自动养成」（手动档期间后台仍会持续记录今日 Token 并在每日凌晨 00:00 自动重置）。
  - **重启自动恢复当日体型**：启动时自动全量扫描 `~/.workbuddy/projects/*/*.jsonl` 中当日修改的日志并按 `message.id` / `requestId` 去重累加当日总 Token，再以 O(delta) 字节偏移量增量轮询。
- **3 款 `@4x` 定稿花色 & 自定义昵称**：
  - 支持自定义小猫昵称（默认「小煤球」，最多 12 字）与 **3 款正式 `@4x` 花色**：**经典剪影、奶牛猫、三花**（大橘暂时下线，旧存档自动平滑兼容至经典剪影）。
  - 前端作为唯一权威档案引擎，Windows 端持久化至 `%APPDATA%\CatOnDuty\pet-profile.json`，macOS 端持久化至 `~/Library/Application Support/CatOnDuty/pet-profile.json`。
- **全新 `@4x` 追逐玩具与真实比例参照**：
  - 支持 **毛线球 (`yarn`)、小鱼干 (`fish`)、蝴蝶 (`butterfly`)、激光绿点 (`laser`)、纸飞机 (`paperplane`)**，全新重绘 `@4x` 图集并按小猫体型反比缩放（小奶猫 `1.15×` / 成年猫 `0.95×` / 大猫球 `0.76×`），强化三种体型的视觉体量差。
- **唯一标准渲染与状态机内核**：
  - 采用 **React + TypeScript + HTML5 Canvas (`dist/`)**，Windows 11 桌面端采用轻量化 C# WebView2 外壳直接加载 `dist/index.html?widget=1`，macOS 采用 `NSStatusItem` + 透明 `WKWebView` 直接驻留顶部菜单栏。

## 2. 五态丝滑流转规则（严禁本地外壳修改）

1. `busy`：检测到 WorkBuddy 在线且有活跃任务 → 小猫按当前体型奔跑/蹦跳/扭屁股追逐玩具；结束前平稳减速停步，直接衔接伸懒腰。
2. `stretchToSit` (`3.0s`)：任务刚完成 → 伏低弓背伸懒腰，再收回前爪坐起守着玩具。
3. `idle`：蹲坐待命 → 玩具停在身旁，每 `3.2s` 自然眨眼。
4. `stretchToSleep` (`3.0s`)：蹲坐久闲（默认 `180s`，可配 `15s/60s/180s/300s`）→ 原地舒展伸懒腰，顺势蜷身收爪融入趴睡。
5. `sleep`：长期无任务或 WorkBuddy 未运行 → 趴睡守着玩具飘出轻柔 `z`；新任务到来时立即唤醒回到 `busy`。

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
// 1. 实时推送本机 WorkBuddy 活动状态与当日去重总 Token（建议每 350ms~400ms 推送）
{
  "type": "signal",
  "payload": {
    "workBuddyRunning": true,
    "isActive": true,
    "tailType": "toolRunning",
    "tokenDelta": 42000,
    "totalTokens": 24500000,
    "todayTotalTokens": 24500000,
    "todayDate": "2026-12-01"
  }
}

// 2. 首次 ready 时下发本地持久化的花色与档案（仅推一次）
{
  "type": "petProfile",
  "payload": {
    "petName": "小煤球",
    "breed": "calico",
    "growthEnabled": true,
    "manualStage": 2
  }
}

// 3. 原生菜单快捷切换品种花色 / 取名 / 体型形态（自动养成或手动 Lv.1~3）
{ "type": "petAction", "action": "setBreed", "value": "calico" }
{ "type": "petAction", "action": "setName", "value": "小煤球" }
{ "type": "petAction", "action": "setStageMode", "value": "auto" }
{ "type": "petAction", "action": "setStageMode", "value": 3 }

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

- `{ "type": "ready", "version": "5.3.1" }`：前端挂载完成（仅首次挂载发送一次），可立即下发 `petProfile` 与初始信号。
- `{ "type": "state", "state": "busy", "width": 121, "height": 48 }`：状态与建议窗口尺寸变化。
- `{ "type": "petProfileSync", "payload": PetProfileState }`：节流同步最新花色、昵称与当日投喂档案，供原生外壳原子落盘。
- `{ "type": "dragStart" }`：左键按下挂件，宿主调用 Win32 `ReleaseCapture` + `WM_NCLBUTTONDOWN(HTCAPTION)` 实现拖窗与边缘吸附。
- `{ "type": "contextMenu", "clientX": 42, "clientY": 18 }`：右键点击挂件，宿主弹出 Win11 原生右键菜单。

## 4. macOS 菜单栏原生外壳 (`macos/CatOnDuty.Mac/`)

macOS 版与 Windows 端共享同一份 `dist/` 渲染内核，小猫直接住在顶部菜单栏（`NSStatusItem` + 透明 `WKWebView`，无 Dock 图标 `LSUIElement = true`），自动适配菜单栏深浅外观与动态宽度，并在菜单栏下拉菜单实时展示当前体型、今日投喂 Token，提供**品种花色**、**给小猫取名**、**体型形态（自动养成 / 手动 Lv.1~3）**与**5 款追逐玩具**快捷切换。

```bash
bash macos/build_mac.sh --build-web
open "macos/build/Cat on Duty.app"
```

详细说明见 `macos/README.md`。

## 5. 本地开发预览

```bash
npm install
npm run dev
```

打开 `http://localhost:3000` 查看完整模拟器、今日投喂成长控制台、三形态打样台与宣传素材工坊；打开 `http://localhost:3000/?widget=1` 可直接预览纯透明桌面挂件模式。
