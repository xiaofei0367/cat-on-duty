---
name: cat-on-duty
display_name: 桌宠小猫挂件
display_name_en: Cat on Duty
description: Cat on Duty —— 搭配 WorkBuddy 使用的安装、启停与排障。WorkBuddy 干活的时候，一只常驻屏幕或菜单栏的小猫陪你发呆，替你盯住它的状态：追毛线球＝正在干活，伸懒腰＝这轮刚完成，趴睡＝没在跑。基于本机会话日志判定，不靠 CPU 占用率，全程不联网、不上传。Windows 11/10 为透明置顶悬浮窗，macOS 上直接住在顶部菜单栏。v5.3 新增每日 Token 喂养三段形态（小奶猫 / 成年猫 / 大猫球）、支持自定义给猫取名、手动档与自动养成双模式。macOS 预编译包仅支持 Apple Silicon（M 系列）机型，Intel Mac 暂不支持。当用户提到 工作灯、WorkBuddy 工作灯、cat on duty、桌宠、桌宠小猫、小猫挂件、桌面挂件、桌面小猫、菜单栏小猫、托盘小猫、装个挂件、挂件不显示猫、猫不动了、猫一直在睡、猫卡住、托盘没有图标、菜单栏没有猫、开机自启、卸载小猫 时触发。
description_zh: Cat on Duty —— 搭配 WorkBuddy 使用的安装、启停与排障。WorkBuddy 干活的时候，一只常驻屏幕或菜单栏的小猫陪你发呆，替你盯住它的状态：追毛线球＝正在干活，伸懒腰＝这轮刚完成，趴睡＝没在跑。基于本机会话日志判定，不靠 CPU 占用率，全程不联网、不上传。Windows 11/10 为透明置顶悬浮窗，macOS 上直接住在顶部菜单栏。v5.3 新增每日 Token 喂养三段形态（小奶猫 / 成年猫 / 大猫球）、支持自定义给猫取名、手动档与自动养成双模式。macOS 预编译包仅支持 Apple Silicon（M 系列）机型，Intel Mac 暂不支持。
description_en: Cat on Duty is a desktop-pet cat widget for WorkBuddy — it installs, starts, stops and troubleshoots itself. While WorkBuddy works, a cat sits on your screen or in the menu bar and keeps an eye on things — chasing a ball of yarn means working, stretching means this round just finished, sleeping means nothing is running. State is derived from local session logs, never from CPU usage; no network, no upload. On Windows 11/10 it is a borderless always-on-top floating widget; on macOS it lives in the menu bar. Use when the user mentions a status lamp, desktop pet, cat widget, menu bar cat, widget not showing, cat frozen, cat always sleeping, tray icon missing, autostart, or uninstalling the widget.
version: 5.3.5
author: xiaofei0367
keywords: [桌宠, 桌宠小猫, 小猫挂件, 桌面挂件, 桌面小猫, 菜单栏小猫, 工作灯, 状态灯, AI 干活状态, cat on duty, 摸鱼, 托盘图标]
agent_created: true
---

# Cat on Duty · 桌宠小猫挂件

## 这是什么

常驻屏幕边缘的一只猫，只干一件事：**不用切回工作窗口，扫一眼就知道 AI Agent 还在不在干活。**

| 画面 | 含义 |
|---|---|
| 6 帧奔跑猫追毛线球（或小鱼干） | 正在干活：调工具、出 token |
| 平稳减速 → 伸懒腰 2.6s → 蹲坐守玩具，每 3.2s 眨眼 | 这一轮刚完成，可以回去看结果了 |
| 蹲坐久闲 → 朝左舒展弓背 2.6s → 蜷身趴睡、飘 z | 长时间没新任务（默认 180s，可配 15/60/180/300s） |
| 趴睡 + 完全不动的玩具 | Agent 主进程根本没启动 |

任意状态下出现新活动，立即唤醒回奔跑。

## 平台边界（先确认再动手）

| 平台 | 形态 | 安装方式 |
|---|---|---|
| Windows 11/10 | 无边框透明置顶悬浮窗，可拖拽、右键菜单、托盘入口 | 下载预编译 zip，一条命令装好 |
| macOS 12+（仅 Apple Silicon / M 系列） | 直接住在顶部菜单栏（`NSStatusItem` 内嵌透明 `WKWebView`），无 Dock 图标，随菜单栏明暗自动切换白猫／黑猫 | 脚本自动下载预编译 zip，安装到 /Applications 并启动 |

- **两端共用同一份渲染内核**（前端由仓库源码构建产出 React + Canvas + 五态状态机静态资源）。改外观、改动画、改精灵图，都只需修改前端源码并重新构建前端，**不要动 C# 或 Swift 外壳**。
- **依赖**：Windows 需 .NET 8 Desktop Runtime + WebView2 Runtime（Win11 自带 WebView2，Win10 需确认）；macOS 仅支持 Apple Silicon（arm64 / M 系列），无需 Node.js 与 Xcode（Intel Mac 暂不支持）。两者都不需要 SDK 才能运行。
- **不联网、不上传、无账号、无设置窗口、无语音**。全部判定只依赖本机进程与本机会话日志。

## 判断原理（排障前必读，写错必误报）

信号来自本机会话日志 `~/.workbuddy/projects/*/*.jsonl`，**不是 CPU、不是心跳、不是窗口焦点**：

1. 遍历所有工作区子目录（目录名含中文与空格，必须用通配符，不能拼死路径），取全局 `LastWriteTime` 最新的一个 jsonl
2. 只读尾部 64 KB，以共享读方式打开（Windows 用 `FileShare.ReadWrite`），**不锁文件、不改文件**
3. 倒序找最后一条能解析的 JSON，按内容判态：
   - `type` 为 `function_call` / `function_call_result` / `reasoning_text` 或任何非 `message` → **忙**，且不参与收尾判定
   - `type=message` 且 `role=user` → **立即忙**
   - `type=message` 且 `role=assistant` → 进冷静窗口（默认 4.0s，限幅 1.5–8.0s），窗口内出现新记录立刻回忙，窗口耗尽无记录 → 收尾
4. 找不到主进程 → 趴睡

> **最容易踩的错**：写成「最近 N 秒有写入才算忙」。模型推理时会静默 30–80 秒不写文件，这种写法会在静默期误报完成。默认值必须是「忙」，fail-closed。

进程判据用「存在任一主进程」——Windows 上 `WorkBuddy.exe`，macOS 上用 `proc_listallpids` / `proc_pidpath`。**不要试图区分主进程／渲染进程**（实测同时 11–13 个），也不要算进 `workbuddy-cua.exe` / `workbuddy-cu.exe` 两个旁支。

## 快速开始

脚本在 `scripts/`，用任意 Python 3.9+ 执行。Windows 上优先用 `%USERPROFILE%\.workbuddy\binaries\python\envs\default\Scripts\python.exe`，系统自带的 `python` 可能不存在。

### Windows 安装

**方式 A（推荐）**：直接给 zip 让脚本装

```bash
python scripts/install.py --zip <发布包 zip 路径>
```

**方式 B**：让脚本自己去仓库下载（4.4 MB，需联网）

```bash
python scripts/install.py
```

下载源依次尝试 jsDelivr → GitHub raw，任一成功即继续。国内网络优先 jsDelivr。

其他参数：

```bash
python scripts/install.py --dir <已解压目录>      # 从目录装
python scripts/install.py --zip <zip> --autostart # 顺便写开机自启
python scripts/install.py --skip-preflight        # 确认依赖已装但检测误判时跳过检查
```

安装前会硬检查 **.NET 8 Desktop Runtime** 和 **WebView2 Runtime**——本程序是 framework-dependent 发布，不自带运行时，缺任一双击就是闪退或白屏。缺了会直接报错并给出下载地址，**不会静默装一半**。

安装位置固定 `%LOCALAPPDATA%\CatOnDuty\`，做四件事：铺文件 → 校验 exe 与前端静态资源目录 → 建桌面入口 → 跑 `--selftest` 确认信号链路通。

### macOS 安装

macOS 端提供 Apple Silicon（M 系列，arm64）预编译包，由安装脚本自动下载并安装：

```bash
bash scripts/install_mac.sh
```

脚本会依次执行：检查系统为 macOS 且架构为 `arm64`（Intel Mac 暂不支持，会明确报错退出）与 `curl` 可用 → 自动下载预编译包（Apple Silicon 专用）到临时目录 → 使用 `ditto` 解压（失败时回退到 `unzip`）→ 退出旧进程并将旧版备份移至废纸篓（或缓存备份目录）→ 复制安装到 /Applications → 调用 `xattr -dr com.apple.quarantine` 去除隔离属性 → `open` 自动启动。

可选参数：

```bash
bash scripts/install_mac.sh --install    # 同默认行为，安装到 /Applications
bash scripts/install_mac.sh --universal  # 兼容旧参数（仅提示忽略，仍安装 arm64 预编译包）
bash scripts/install_mac.sh -h           # 查看帮助
```

**前置条件（不满足即明确报错退出，不会装一半）**：macOS 12+、Apple Silicon（M 系列，arm64 架构）、系统自带 `curl` 且可访问 GitHub Releases、具备 /Applications 写入权限。**无需 Node.js，无需 Xcode（含 Command Line Tools），无需 git**；Intel Mac 不支持，运行脚本会直接报错退出。

**macOS 版目前没有开机自启**（Windows 有）。菜单里只有：状态、追逐玩具、小猫配色、休眠时长、退出。

**在 macOS 上排查问题不要用 `scripts/diagnose.py`**——它只支持 Windows，在 Mac 上会直接报「本脚本只支持 Windows」并退出。macOS 侧按这个顺序查：`pgrep -lf CatOnDuty` 看进程 → `xattr -l` 看有没有被隔离 → `ls ~/.workbuddy/projects/*/*.jsonl` 看会话日志在不在 → 都没有就重跑 `bash scripts/install_mac.sh` 看安装输出。

### 诊断

```bash
python scripts/diagnose.py          # 人读报告
python scripts/diagnose.py --json   # 机器可读
```

覆盖：进程数、窗口是否真的可见（含矩形）、WebView2 是否装、`runtime.log` 尾部、`crash.log` 有无新异常、jsonl 是否可读、最新一条记录的判态结果。

### 卸载

```bash
python scripts/install.py --uninstall          # 删程序与桌面入口
python scripts/install.py --uninstall --purge  # 连配置一起删
```

macOS 卸载：`rm -rf "/Applications/Cat on Duty.app"`，配置在 `~/Library/Application Support/CatOnDuty/`。

## 已知坑（按踩坑频率排序）

1. **窗口「存在但看不见」**：`AllowsTransparency=True` 会给窗口加 `WS_EX_LAYERED`，而 WebView2 是 `HwndHost` 子窗口，DWM 不会把子窗口画进 layered 顶层窗。表现为 `GetWindowRect` 有值、`IsWindowVisible=True`、屏幕上什么都没有。修法是 `WindowChrome` + `DwmExtendFrameIntoClientArea`，`AllowsTransparency=False`。**不要试图用「把窗口调不透明」绕过，那是另一个 bug。**
2. **单文件发布必崩**：`-p:PublishSingleFile=true` 与 WebView2 的 native loader 不兼容。必须普通目录发布，产物要有 `WebView2Loader.dll` 与对应架构的原生依赖目录。
3. **参数名不一致**：URL 查询参数叫 `sleepAfter`，config 下发叫 `sleepAfterSec`。写错静默失效，不报错。macOS 与 Windows 两端都遵守这条。
4. **`ready` 消息会重发**：前端每次 config 变更都重发 `ready`。外壳若「收到 ready 就回推 config」会死循环，必须幂等。
5. **桌面图标换不掉**：资源管理器缓存的是「快捷方式路径 + 时间戳 → 图标」的映射，与被引用 `.ico` 的内容无关。原地覆盖 `.ico` 无效，必须**换图标文件名**或重建快捷方式，再 `ie4uinit.exe -show`。
6. **多屏 + 高 DPI 坐标漂移**：窗口坐标存的是 DIP，副屏高缩放时会被 clamp 到另一块屏。拖回来一次能记住，重装或换屏会再犯。
7. **托盘图标不做动画**：Windows 通知区对图标替换有约 1 Hz 的系统级节流，实测走不通。托盘只做入口（显示／隐藏／退出）。
8. **托盘图标默认进折叠区**：Win11 新装应用的通知区图标默认不常显，这是系统行为，程序控制不了，只能让用户手动拖出来。**不要误判成安装失败**——先用诊断脚本确认进程与窗口都在。
9. **一次只能有一个实例**：主程序有命名 Mutex 保护，第二次启动会激活已有窗口后自行退出。`--selftest` 与 `--allow-multi` 不受限制。
10. **macOS 菜单栏宽度会变**：奔跑态 `60pt`（56×18pt 画布），蹲坐／趴睡缩到 `42pt`（38×18pt）。这是设计行为，不是抖动。
11. **显卡驱动重置会让挂件退出**（v5.1.0 之前）：`WebView2 GpuProcessExited` 之后 DWM 会短暂关闭桌面合成，WPF `WindowChrome` 此时调 `DwmExtendFrameIntoClientArea` 必抛 `0x80263001`。旧版没接住这个异常，表现为「挂件用着用着没了」。现已只吞这一个 HResult，其余异常照旧终止。**若用户反馈「自己消失」，先看 `%LOCALAPPDATA%\CatOnDuty\crash.log` 里有没有 `0x80263001`。**

更细的排障路径见 `references/troubleshooting.md`；外壳与前端之间的消息协议见 `references/protocol.md`。

## 隐私与权限

- **读取**：`~/.workbuddy/projects/*/*.jsonl` 的**尾部 64 KB**（只读、不锁、不改），以及「本机是否存在 WorkBuddy 进程」。
- **不读取**：会话的完整内容不会被加载；正文只用于判定 `type` / `role` / token 计数三类字段。
- **不上传**：无任何网络请求，无遥测，无账号体系。
- **写入**：仅安装目录、配置目录、桌面入口，以及（可选）开机自启注册表项 `HKCU\...\Run`（仅 Windows；macOS 版不写任何自启项）。
- **卸载**：`install.py --uninstall --purge` 会清干净上述全部位置。

## 交付口径

- 改任何东西之后，**跑一轮 `--selftest` 看真实输出**，不要只看返回码。`processCount` / `tailType` / `tokenDelta` 三项缺一就是链路没通。
- 验证窗口是否真的显示，必须用 `GetWindowRect` 加宽高 > 50 判定，并截图看。`tasklist` 有进程 ≠ 程序正常，实测踩过「进程存活其实是崩溃前瞬间」的假通过。
- 汇报时给命令原文与输出原文，不要只说「已完成」。
