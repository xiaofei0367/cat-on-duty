# Cat on Duty — Windows 11 移植交接说明

## 目标
在 `windows/` 目录下实现与 macOS v5.0（`breathing_dot.swift`）体验一致的 **Windows 11 桌面置顶自由拖动小挂件**，监控本地 **WorkBuddy** 状态，并复用仓库根目录现有的 11 张 `sprites/*.png`（`@2x` 单色透明精灵图）。

## 核心形态与交互
1. **无边框置顶透明悬浮窗**：`AllowsTransparency=True`、`Topmost=True`、`ShowInTaskbar=False`，可左键自由拖动、靠近屏幕边缘自动贴边并记忆上次坐标。
2. **外观选项**：支持「毛玻璃半透明胶囊」与「纯透明无底色」切换，支持 `1x / 1.5x / 2x` 倍率，自动监听系统深浅色（`AppsUseLightTheme`）给精灵图着白/黑色。
3. **系统托盘 + 右键菜单**：托盘常驻图标 + 挂件右键菜单（切换毛线球/小鱼干、切换倍率与背景、锁定位置、开机自启、退出）。

## 推荐技术栈
- **C# (.NET 8 + WPF)**，最终使用 `dotnet publish -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true` 打包成双击即用的单文件 `.exe`。

## 状态判定与动画（完全复用 macOS v5.0 规则）
1. **进程检测**：检测是否存在 `WorkBuddy` 主进程；未运行 → `noWB`（趴睡猫 + 呼吸 `z` + 右上角黄灯）。
2. **会话日志解析**：扫描 `%USERPROFILE%\.workbuddy\projects\*\*.jsonl` 最新修改文件，用 `FileShare.ReadWrite` 只读末尾 64KB，倒序解析最后一条有效 JSON：
   - `type` 为 `function_call` 或 `function_call_result` → `busy`（6 帧奔跑追毛线球/小鱼干）
   - `type == "message"` 且 `role == "user"` → `busy`
   - `type == "message"` 且非 `user` → 进入自适应冷静窗口（默认 `4.0s`，限幅 `1.5s ~ 8.0s`），窗口内无新工具调用则进入 `flash` 快闪 3 下，再切为 `idle`（坐猫每 `3.2s` 眨眼 + 右下角绿灯）。
