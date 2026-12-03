# Windows 11 桌面挂件外壳（CatOnDuty.Win · v5.3.1）

> 极简 C# / WPF + WebView2 外壳：**不实现任何动画与状态机**，只负责载入仓库根的 `dist/`、扫本机 WorkBuddy 当日日志与活动信号喂给前端、并把前端的拖动/右键请求翻译成原生窗口操作。

- 目标框架：`.NET 8`（`net8.0-windows`，WPF）
- 前置：.NET 8 SDK（构建）+ .NET 8 Desktop Runtime + Microsoft Edge WebView2 Runtime（运行，Win11 一般自带）
- NuGet：仅 `Microsoft.Web.WebView2`（托盘图标用 `System.Windows.Forms.NotifyIcon`，项目已开 `UseWindowsForms`）
- 窗口尺寸、动画帧、三形态喂食成长与五态衔接全部由前端 `dist/` 决定，**改外观请改前端，不要改这里**

---

## 0. 直接用或源码构建

- **体验最新 v5.3.1**（含每日 Token 自动长胖 + 手动切三形态、自定义取名与 `@4x` 图集）：请按下方第 1 节在 Windows 11 上运行 `npm run build` 与 `dotnet publish` 打包。
- 历史免编译包归档：[`windows/release/CatOnDuty-v5.2.2-win-x64.zip`](release/CatOnDuty-v5.2.2-win-x64.zip)（解压到 `%LOCALAPPDATA%\CatOnDuty\`，需让 `dist/` 与 `CatOnDuty.exe` 同级）。

要求：Windows 10 1809+ / Windows 11；系统需有 .NET 8 **Desktop** Runtime 与 WebView2 Runtime（Win11 自带，Win10 可能需另行安装）。

放到固定目录而不是临时目录，否则开机自启项会因为路径变化失效。

**或者用技能自动装**：仓库根的 [`skill/cat-on-duty/`](../skill/cat-on-duty/) 是一份 WorkBuddy 技能，覆盖安装、启停、排障。复制到 `~/.workbuddy/skills/` 后，对 WorkBuddy 说「装个工作灯」即可；也可以直接下 [`skill/cat-on-duty.zip`](../skill/cat-on-duty.zip)。

---

## 1. 构建

前端产物要先存在（仓库根执行）：

```bash
npm install
npm run build          # 产出 dist/
```

然后：

```bash
cd windows/CatOnDuty.Win
dotnet publish CatOnDuty.Win.csproj -c Release -r win-x64 --self-contained false -o publish
```

> **必须用普通目录发布，不要加 `-p:PublishSingleFile=true`。**
> 单文件发布与 WebView2 的 native loader（`WebView2Loader.dll` / `runtimes/win-x64/native/`）不兼容，实测启动即崩。

---

## 2. 安装

把两样东西放到同一个目录（`publish/` 的全部内容 + 前端 `dist/` 整个目录）：

```
%LOCALAPPDATA%\CatOnDuty\
├── CatOnDuty.exe
├── CatOnDuty.dll
├── Microsoft.Web.WebView2.*.dll
├── runtimes\win-x64\native\WebView2Loader.dll
└── dist\                  ← 仓库根 dist/ 整个复制过来
    ├── index.html
    ├── assets\
    ├── icons\             ← 官方应用图标（cat-on-duty.ico 等 5 个文件）
    └── sprites\           ← 含 sprites/v6/ 下 11 张 @4x 三形态与玩具图集
```

双击 `CatOnDuty.exe` 即可。`dist` 必须与 exe 同级；程序会依次尝试：

1. `<exe 目录>\dist`
2. `%LOCALAPPDATA%\CatOnDuty\dist`
3. 从 exe 目录逐级向上最多 8 层找 `dist\index.html`（仓库内开发用）

---

## 3. 应用图标（三处统一）

官方图标源在仓库 `public/icons/cat-on-duty.ico`（7 档尺寸：16/24/32/48/64/128/256），`npm run build` 后随 `public/` 一起进 `dist/icons/`。外壳不重新画图，**同一份 ico 管三个地方**：

| 位置 | 实现 | 影响范围 |
|---|---|---|
| exe 文件图标 | `CatOnDuty.Win.csproj` 的 `<ApplicationIcon>Assets\cat-on-duty.ico</ApplicationIcon>` | 资源管理器、桌面快捷方式、任务栏「已固定」项 |
| 运行中窗口 | `<Resource Include="Assets\cat-on-duty.ico" />` 嵌进程序集，`MainWindow.ApplyWindowIcon()` 用 `BitmapDecoder` 取**最大帧**（256×256）赋给 `Window.Icon` | 任务栏按钮、Alt+Tab、窗口缩略图 |
| 系统托盘 | `TrayIconManager.TryLoadOfficialIcon()` 读同一份嵌入资源，按 `SystemInformation.SmallIconSize` 取最合适的一档 | 右下角通知区域 |

注意三点：

1. **必须挑最大帧**。`BitmapFrame.Create(packUri)` 默认返回 ico 的第 0 帧（通常 16×16），拿它当窗口图标会被放大成马赛克。
2. **托盘要按系统尺寸取帧**。100% 缩放是 16 px、150% 是 24 px、200% 是 32 px；直接 `new Icon(path)` 会让 Windows 自己缩，边缘发糊。
3. **换图标后任务栏可能仍显示旧图标**，那是 Explorer 图标缓存，不是程序没生效。执行 `ie4uinit.exe -show`，或把任务栏固定项取消固定再重新固定。

新装的托盘图标默认会被 Win11 放进折叠区（任务栏那个 `∨`），需要手动拖到常显区；这不是本程序能控制的。

---

## 4. 载入方式

```
SetVirtualHostNameToFolderMapping("catonduty.local", distPath, Allow)
→ https://catonduty.local/index.html?widget=1&scale=1.5&theme=dark&toy=yarn&glass=1&sleepAfter=180
```

- **不能改成 `file://`**：会被 CORS 拦死，`sprites/` 与 `assets/` 全部 404
- 窗口尺寸不是写死的：前端发来 `{"type":"state","payload":{"width":..,"height":..}}` 后由外壳改 `ClientWidth/ClientHeight`，这是尺寸的唯一来源

---

## 5. 本机信号探测（`SignalMonitor.cs`）

每 400 ms 一轮，**整轮包在 try/catch 里，单轮失败只写 `runtime.log`，绝不终止进程**：

| 信号 | 取法 |
|---|---|
| 进程是否在跑 | `Process.GetProcessesByName("WorkBuddy")` 数量 > 0。实测本机同时有 11~13 个同名进程（多进程架构），**不要试图区分主进程/渲染进程**，也不要把 `workbuddy-cua` / `workbuddy-cu` 算进来 |
| 当日总 Token（v5.3.1） | 启动及跨本地 00:00 时扫描 `%USERPROFILE%\.workbuddy\projects\*\*.jsonl` 中当日修改过的全部日志，按 `message.id`/`requestId` 去重累加当日总 Token（含输入、输出、缓存），随后按字节偏移量做 O(delta) 增量读取 |
| 会话活跃度 | 取最近修改的前 6 个会话日志最新状态，结合增量 Token、工具调用尾状态与写入新鲜度实时判定 `isActive` 与 `tailType` |

判定规则（与 macOS v5.3.1 一致，**fail-closed：默认当忙**）：

- `type ∈ {function_call, function_call_result, reasoning_text}` 或其它非 `message` → `busy`，且**不参与收尾判定**
- `type=message` 且 `role=user` → 立即 `busy`
- `type=message` 且 `role=assistant` → 进入冷静窗口（默认 4.0 s，限幅 1.5–8.0 s）；窗口内出现任何新记录立刻回 `busy`；窗口耗尽 → `stretchToSit` → `idle`

> 关键教训：模型推理时会静默 30–80 秒不写文件。任何「最近 N 秒有写入才算忙」的写法都会在静默期误报完成，所以默认值必须是「忙」。

发出的消息：

```json
{"type":"signal","payload":{"workBuddyRunning":true,"isActive":true,"tailType":"toolRunning","tokenDelta":42000,"totalTokens":24500000,"todayTotalTokens":24500000,"todayDate":"2026-12-01"}}
```

`--selftest` 参数：不开窗口，只跑一轮探测，把 JSON 打到 stdout 后退出，用于无人值守验证链路。

**单实例**：主程序持有命名互斥体 `Local\CatOnDuty.SingleInstance.Widget`。第二次启动不报错，会找到已有可见窗口、`ShowWindow(SW_RESTORE)` + `SetForegroundWindow` 叫到前台，然后自己以退出码 0 退出。加 `--allow-multi` 可跳过保护（排查用），`--selftest` 不受限制、能跟主实例并存。

---

## 6. 前端 → 外壳

| 消息 | 外壳动作 |
|---|---|
| `ready` | 只记日志，**必须幂等**（前端每次 config 变更都会重发，外壳若回推 config 会死循环） |
| `state` | 取 `width/height` 改窗口客户区尺寸 |
| `dragStart` | `ReleaseCapture()` + `SendMessage(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0)` 走系统原生拖拽 |
| `contextMenu` | 用 `clientX/clientY` 换算屏幕坐标弹原生菜单 |

配置下发字段：`toy` / `scale` / `theme` / `glassBackdrop` / `sleepAfterSec`。
⚠️ URL 里那个叫 `sleepAfter`，config 里叫 `sleepAfterSec`，**两个名字不一样**，写错静默失效。

---

## 7. 开机自启

写 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`，值名 `CatOnDuty`，内容为当前 exe 的绝对路径（带引号）。右键菜单可取消。

窗口坐标与用户偏好存 `%APPDATA%\CatOnDuty\config.json`；崩溃栈写 `%LOCALAPPDATA%\CatOnDuty\crash.log`，运行日志写同目录 `runtime.log`。

---

## 8. 已知问题（留给下一轮迭代）

0. ~~**桌面合成失效时整个程序退出**~~（2026-11-30 已修）。实测链路：`WebView2 GpuProcessExited(ExitCode=34)` → 2.4 秒后 DWM 关掉桌面合成 → WPF `WindowChromeWorker._HandleDwmCompositionChanged` 调 `DwmExtendFrameIntoClientArea` 抛 `COMException 0x80263001`（`ERROR_DWM_COMPOSITION_DISABLED`）→ 冒到 `DispatcherUnhandledException` → 原代码 `e.Handled = false` 直接带走进程。**两处改动**：① `App.xaml.cs` 只吞这一个 HResult，其余异常照旧终止（不掩盖真 bug）；② `ProcessFailed` 不再在 GPU 进程退出时隐藏 WebView（WebView2 会自建 GPU 进程，藏起来等于猫再也不回来），渲染/浏览器进程崩溃则先 `Reload()` 两次，仍失败才降级成文字提示。触发条件：显卡驱动重置、远程桌面接管、显示器热插拔、系统休眠唤醒。
1. **毛玻璃是降级的**：现在是前端 CSS 半透明深色卡片，桌面背景没有被真实模糊。当前窗口用 `WindowChrome` + `DwmExtendFrameIntoClientArea` 实现透明（`AllowsTransparency=False`）；若改成 `AllowsTransparency=True`，窗口会拿到 `WS_EX_LAYERED`，而 WebView2 是 `HwndHost` 子窗口，**DWM 不会把子窗口绘制进 layered 顶层窗** —— 表现为窗口存在、`GetWindowRect` 有值、屏幕上却什么都没有，这是本外壳踩过的最深的坑。要真模糊建议换 `DWMWA_SYSTEMBACKDROP_TYPE` 且窗口不透明，需重做透明方案。
2. **多显示器 + 高 DPI 下窗口坐标会漂**：主屏 4K@200% 时 config 里记的 DIP 坐标，重启后 `ClampInsideWorkArea` 会把窗口压到另一块屏。需要在保存/还原时统一换算到物理像素（`PerMonitorV2` + 记录显示器 ID）。
3. **贴边吸附只做了四边 20 px 判定**，没有做多屏各自的工作区边界。
4. 托盘图标只做入口（显示/隐藏/退出），不做动画——Windows 通知区对图标替换有约 1 Hz 的系统级节流，8 月已实测走不通。
5. **每 400 ms 递归扫描全部 jsonl 取最新**：实测本机 `projects/` 下已积累 **666 个 jsonl**，折算每秒约 1600 次 stat。功能正确、开销也不算大，但长期使用会线性累积。优化方向：缓存目录文件清单只对新文件做 stat，或改用 `ReadDirectoryChangesW` 事件监听。

---

## 9. 交互验收清单（人工）

1. 关掉 WorkBuddy → 3 秒内从奔跑/蹲坐转为趴睡猫（v5.1 不画黄绿圆点，状态只靠姿势与玩具表达）
2. 发一条带工具调用的长任务 → 立刻奔跑追玩具
3. 模型连续推理 60 秒不写文件 → 期间**不许**掉回蹲坐
4. 任务结束 → ≤ 2 秒内完成伸懒腰 2.6 s → 蹲坐眨眼
5. 拖到四边 → 自动贴边；重启回到原位
6. 125% 缩放的副屏拖动 → 猫不变形不模糊
7. 切系统浅/深色 → 猫实时反色
