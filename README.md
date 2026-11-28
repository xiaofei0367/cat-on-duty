# Cat on Duty

> 一句话定位：**菜单栏小猫状态灯，看一眼就知道 agent 在不在干活。**

![Cat on Duty icon preview](docs/cat_app_icon_preview.png)

![三态预览](docs/states_preview.png)

![跑姿循环](docs/cat_run.gif)

这是一个极简的 macOS 菜单栏常驻应用（Swift + C 桥接，无第三方依赖）。把仓库交给你的 AI agent，照着本说明即可直接编译、修改或适配成任意 AI 编程助手的工作灯。

---

## 三态语义表

三种状态的实拍预览见下方动图和总览图。

| 菜单栏画面 | 状态标识 | 含义 | 尺寸与动画说明 |
|---|---|---|---|
| 奔跑小猫追玩具（毛线球 / 小鱼干） | `busy`（干活中） | agent 正在执行任务或调用工具 | 宽 `56×18pt`；6 帧奔跑循环 + 速度线，玩具间距周期性收放；右键菜单可切换毛线球/小鱼干并记住偏好 |
| 坐姿小猫 + 右下角绿灯 | `idle`（完成 / 待命中） | 当前轮次已结束，可切回查看结果 | 宽 `28×18pt`；刚从 `busy` 结束时会先快闪 3 下（`flash` 态）提醒，随后每 `3.2s` 自然眨眼一次 |
| 趴睡小猫 + 右上角黄灯 | `noWB`（`agent offline`） | 目标 agent 主进程未启动 | 宽 `32×18pt`；趴睡姿势 + 柔和起伏的 `z` 呼吸动画 |

---

## 怎么判断状态

判断逻辑分为两层，**不靠 CPU**（AI agent 的推理算力主要在云端 API，本地进程干活时 CPU 占用几乎不上升；也不用固定最近 N 秒写入窗口，因为大模型推理静默期可能长达数十秒而不写盘）：

1. **进程是否在线（`cpu_probe.c`）**
   - 通过 `proc_listallpids` + `proc_pidpath` 检查系统进程中是否存在 `/Applications/WorkBuddy.app/Contents/`，对应 Swift 侧 `isWorkBuddyRunning()`（C 符号 `is_workbuddy_running`）。
   - 未检测到则进入 `noWB`（趴睡 + 黄灯）。

2. **是否在干活（`breathing_dot.swift` 读 `.jsonl` 尾部）**
   - `latestSessionTail()` 扫描 `~/.workbuddy/projects/<workspace>/*.jsonl`，按修改时间找到最新的会话文件。
   - `tailType(of:)` 只读取该文件末尾最多 64KB，倒序解析最后一条有效 JSON 记录的 `type` / `role`：
     - `type == "function_call"` 或 `"function_call_result"` → `toolRunning`（仍在干活，哪怕推理静默也不会误停）
     - `type == "message"` 且 `role == "user"` → `justSent`（用户刚发送指令，立即起跑）
     - `type == "message"` 且非 `user`（如 `assistant`）→ `msgDone`（进入自适应冷静窗口 `effectiveCalmAfter`，默认 `4.0s`、限幅 `1.5s ~ 8.0s`，窗口内无新工具调用则快闪 3 下切为坐猫）

> **换别的 agent 就改这个读取函数**：想把小猫灯接到 Claude Code、Cursor、Codex 或其他本地 agent，只需修改 `breathing_dot.swift` 里的 `latestSessionTail()` / `tailType(of:)`（会话日志路径与 JSON 字段判定）以及 `cpu_probe.c` 里的 `is_workbuddy_running()`（目标进程路径/名称匹配），其余渲染与三态状态机可直接复用。

---

## 目录结构与文件说明

```text
cat-on-duty/
├── breathing_dot.swift            # 主程序源码（NSStatusItem 菜单栏、状态机、jsonl 判定、@2x 模板渲染）
├── cpu_probe.c                    # C 桥接（用 libproc 检测目标 agent 主程序是否在运行）
├── build.sh                       # 一键编译打包脚本 → build/Cat on Duty.app 并安装到 /Applications
├── build_release.sh               # 版本化多开打包脚本 → releases/CatOnDuty-v<版本>.app
├── appicon.icns                   # macOS 应用图标（打包时写入 Contents/Resources/AppIcon.icns）
├── sprites/                       # 菜单栏 @2x 透明单色模板精灵图（11 张运行/玩具图）
│   ├── cat_run_0@2x.png .. cat_run_5@2x.png   # 6 帧奔跑猫（48×36px = 24×18pt）
│   ├── cat_sit_open@2x.png / cat_sit_blink@2x.png  # 坐猫睁眼/眨眼（34×36px = 17×18pt）
│   ├── cat_sleep@2x.png           # 趴睡猫（44×36px = 22×18pt）
│   ├── toy_yarn@2x.png            # 毛线球（18×18px = 9×9pt）
│   ├── toy_fish@2x.png            # 小鱼干（22×18px = 11×9pt）
│   └── source/                    # 原始素材归档（cat_run_sheet.png、cat_states_sheet.png、old_icon_v1_v4.png）
├── docs/
│   └── cat_app_icon_preview.png   # README 展示图
├── README.md                      # 本配方说明书
├── LICENSE                        # MIT 协议
└── .gitignore                     # Git 忽略规则
```

---

## 从零复刻步骤

1. **安装 Xcode Command Line Tools**
   ```bash
   xcode-select --install
   ```
   确认终端能找到 `swiftc` 与 `/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk`。

2. **按需修改 `bundleID`**
   - `build.sh` 中默认 `CFBundleIdentifier` 为 `io.github.catonduty.menubar`。
   - `build_release.sh` 中默认 `BUNDLE_ID` 为 `io.github.catonduty.menubar.v${VERSION//./_}`。
   - 如果你要做自己的衍生版或多开并存，先修改这里的 bundleID（`defaults write` 调试时也要用对应 bundleID）。

3. **执行一键打包**
   ```bash
   ./build.sh
   ```
   脚本会自动完成：定位 SDK → 用 `swiftc` 编译 `breathing_dot.swift` + `cpu_probe.c` → 拷贝 `sprites/*.png` 与 `appicon.icns` → 生成 `Info.plist`（`LSUIElement=true`，不在 Dock 占图标）→ 输出 `build/Cat on Duty.app` 并复制到 `/Applications/Cat on Duty.app`。

   如需打独立版本到 `releases/`：
   ```bash
   ./build_release.sh 5.0 breathing_dot.swift
   ```

4. **用 `open` 启动**
   ```bash
   open "/Applications/Cat on Duty.app"
   ```
   > **必须用 `open` 走 LaunchServices 启动**。菜单栏 GUI 常驻进程不能用 `nohup ... &`（会随 shell 退出或挂起）或直接 `launchctl` 裸拉二进制（易报权限/沙箱错误 5）。

---

## 精灵图规格

- **逻辑尺寸与 `@2x` 像素**：菜单栏高度固定 `18pt`（`@2x` 下 `36px` 高）。各态整体逻辑宽度紧凑控制在 `28~56×18pt`（早期矢量单画布约 `42×18pt` 量级；当前精灵图模式下，`busy` 为 `56×18pt`、`idle` 为 `28×18pt`、`noWB` 为 `32×18pt`）。其中奔跑猫主体为 `24×18pt`（`48×36px`），坐猫为 `17×18pt`（`34×36px`），趴睡猫为 `22×18pt`（`44×36px`）。
- **macOS 模板图机制**：所有 `sprites/*.png` 都是纯单色 + Alpha 抗锯齿的透明底 PNG。渲染时通过 `button.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua])` 识别当前菜单栏深浅色，再用 CoreGraphics 透明层（`beginTransparencyLayer` + `.sourceIn`）整体着色——**黑底（深色菜单栏）显白猫，白底（浅色菜单栏）显黑猫**；只有状态指示圆点保留独立绿/黄色彩与微描边。
- **6 帧跑姿**：`cat_run_0@2x.png` 到 `cat_run_5@2x.png` 组成完整 6 帧奔跑循环（60fps 定时器每 5 tick 切换一帧，即 12fps 步频），配合脚下 2 条流动速度线与正弦周期起伏的玩具间距，呈现「追着跑但总差一点抓到」的动感。

---

## 踩坑清单

1. **必须每帧重绘，不能缓存静止画面**
   macOS 系统会自行重绘/回收菜单栏图层，若对坐猫或趴睡等静止态做缓存跳过 `button.image` 赋值，图标会间歇性消失。因此 `displayTick()` 在所有状态下都必须每帧重新生成并设置 `button.image`；同时 `applyWidth(_:)` 仅在状态切换导致宽度变化时才修改 `statusItem.length`，避免每帧改动宽度引发渲染抖动或丢图标。
2. **`open --args` 在 macOS 27 不透传参数，调试走 `UserDefaults` 的 `demoMode`**
   通过 `open -n "Cat on Duty.app" --args --demo=idle` 启动时，参数不会稳定透传进进程 `CommandLine.arguments`。固定预览某一种状态请使用 `UserDefaults`（或直接设环境变量 `WB_LAMP_DEMO`）：
   ```bash
   # 锁定预览状态（可选值：busy | idle | noWB）
   defaults write io.github.catonduty.menubar demoMode busy
   killall CatOnDuty; open "/Applications/Cat on Duty.app"

   # 恢复真实检测
   defaults delete io.github.catonduty.menubar demoMode
   killall CatOnDuty; open "/Applications/Cat on Duty.app"
   ```
   另外支持无头自检导出深/浅色各态 PNG：
   ```bash
   WB_LAMP_DUMP_DIR=/tmp/cat_dump "/Applications/Cat on Duty.app/Contents/MacOS/CatOnDuty"
   ```
3. **改版本要同步改源码 `appVersion` 和 `Info.plist`**
   - 菜单顶部灰色版本行（`Cat on Duty v5.0`）读取自 `breathing_dot.swift` 里的 `appVersion` 编译期常量。
   - Finder「显示简介」里的版本号读取自 `Info.plist` 的 `CFBundleShortVersionString` 与 `CFBundleVersion`（`build.sh` 内写死，`build_release.sh` 会按传入的 `<版本>` 参数自动写入）。

---

## 已知限制

- **强依赖 WorkBuddy 内部格式**：当前进程检测匹配 `/Applications/WorkBuddy.app/Contents/`，任务状态依赖 `~/.workbuddy/projects/<workspace>/*.jsonl` 的结构与 `type` / `role` 字段约定；若目标应用升级修改了目录或 jsonl 格式，需同步调整判定逻辑。
- **未公证的 ad-hoc 签名**：本地编译产物无 Apple 付费开发者账号公证。若将打包好的 `.app` 分发给他人下载解压，首次打开若被 Gatekeeper 拦截，需在终端清除隔离属性后再打开：
  ```bash
  xattr -cr "Cat on Duty.app"
  open "Cat on Duty.app"
  ```

---

## 给 agent 的话

如果你是帮用户复刻或二次开发这个项目的 AI agent：

1. **直接复用 `sprites/` 里的 14 张图和 `appicon.icns`，不要重新画猫**（11 张 `@2x` 精灵图已切好对齐并做过透明抗锯齿处理，`sprites/source/` 里也保留了原始精灵表）。
2. **直接基于 `breathing_dot.swift` 与 `cpu_probe.c` 修改**：若用户使用的是别的 coding agent，只替换 `is_workbuddy_running()`、`latestSessionTail()` 与 `tailType(of:)` 即可，保留 60fps 每帧重绘、透明层模板着色与固定分段宽度逻辑。
3. **验证闭环**：改完后执行 `./build.sh`（若无权限写入 `/Applications` 可先检查 `build/Cat on Duty.app`），用 `WB_LAMP_DUMP_DIR` 导出实渲染截图或用 `defaults write ... demoMode` + `open` 逐态验收。
