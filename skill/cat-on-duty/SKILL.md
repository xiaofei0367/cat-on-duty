---
name: cat-on-duty
description: Cat on Duty（桌面小猫挂件 / 原「工作灯」）的安装、启停与排障。Windows 11 上是一个无边框透明置顶悬浮窗，用一只奔跑 / 蹲坐 / 趴睡的猫表示本机 AI Agent 当前是干活中、刚完成、还是根本没开。当用户提到 工作灯、WorkBuddy 工作灯、cat on duty、桌面猫咪挂件、小猫挂件、桌面小挂件、装个工作灯、挂件不显示猫、猫不动了、猫一直在睡、猫卡住、托盘没有图标、开机自启工作灯、卸载小猫 时触发。
agent_created: true
---

# Cat on Duty · 桌面小猫挂件

## 这是什么

一个常驻桌面右下角的无边框、透明、置顶小窗，只干一件事：不用切回工作窗口，扫一眼就知道 AI Agent 还在不在干活。

| 画面 | 含义 |
|---|---|
| 6 帧奔跑猫追毛线球（或小鱼干） | 正在干活：调工具、出 token |
| 闪 3 下 → 蹲坐猫守玩具、每 3.2s 眨眼 | 这一轮刚完成，可以回去看结果了 |
| 伸懒腰 2.6s → 蜷身趴睡、飘 z | 长时间没新任务（默认 3 分钟） |
| 趴睡 + 完全不动的玩具 | Agent 主进程根本没启动 |

任意状态下出现新活动，立即唤醒回奔跑。

## 边界（先确认再动手）

- **平台**：v5.1 只有 **Windows 11/10 外壳**（WPF + WebView2）。macOS 侧仍是 v5.0 的 Swift 原生菜单栏版，两者不是同一套渲染代码，**不要拿 Windows 的文件去修 Mac**。
- **依赖**：只需 .NET 8 Desktop Runtime + WebView2 Runtime（Win11 自带，Win10 需确认）。不需要 Node、不需要 SDK。
- **不联网、不带设置窗口、不做语音**。改外观改前端 `dist/`，不要改 C# 外壳。

## 判断原理（改装前必读，写错必误报）

信号来自本机会话日志 `%USERPROFILE%\.workbuddy\projects\*\*.jsonl`，**不是 CPU、不是心跳**：

1. 遍历所有工作区子目录（目录名含中文与空格，必须用通配符，不能拼死路径），取全局 `LastWriteTime` 最新的一个 jsonl
2. 只读尾部 64 KB，`FileShare.ReadWrite` 打开，**不锁文件**
3. 倒序找最后一条能解析的 JSON，按内容判态：
   - `type` 为 `function_call` / `function_call_result` / `reasoning_text` 或任何非 `message` → **忙**，且不参与收尾判定
   - `type=message` 且 `role=user` → **立即忙**
   - `type=message` 且 `role=assistant` → 进冷静窗口（默认 4.0 s，限幅 1.5–8.0 s），窗口内出现新记录立刻回忙，窗口耗尽无记录 → 闪 → 蹲坐
4. 找不到主进程 → 趴睡

> **最容易踩的错**：写成「最近 N 秒有写入才算忙」。模型推理时会静默 30–80 秒不写文件，这种写法会在静默期误报完成，v2.3/v2.4 就是死在这里。默认值必须是「忙」，fail-closed。

进程判据用「存在任一 `WorkBuddy.exe`」，**不要试图区分主进程/渲染进程**（实测同时 11–13 个），也不要算进 `workbuddy-cua.exe` / `workbuddy-cu.exe` 两个旁支。

## 快速开始

脚本都在 `scripts/`，用任意 Python 3.9+ 执行。优先用 `%USERPROFILE%\.workbuddy\binaries\python\envs\default\Scripts\python.exe`，系统自带的 `python` 可能不存在。

### 安装

没有现成 zip 时先从仓库下载（4.4 MB，需联网）：

```bash
curl -L -o "$TEMP/CatOnDuty-v5.1-win-x64.zip" \
  https://raw.githubusercontent.com/xiaofei0367/cat-on-duty/feat/windows/windows/release/CatOnDuty-v5.1-win-x64.zip
```

然后：

```bash
python scripts/install.py --zip <发布包 zip 路径>          # 从 zip 装
python scripts/install.py --dir <已解压目录>               # 从目录装
python scripts/install.py --zip <zip> --autostart          # 顺便写开机自启
```

安装位置固定 `%LOCALAPPDATA%\CatOnDuty\`，做四件事：铺文件 → 校验 exe 与 `dist` → 建桌面入口 → 跑 `--selftest` 确认信号链路通。

### 诊断

```bash
python scripts/diagnose.py              # 人读报告
python scripts/diagnose.py --json       # 机器可读
```

覆盖：进程数、窗口是否真的可见（含矩形）、WebView2 是否装、`runtime.log` 尾部、`crash.log` 有无新异常、jsonl 是否可读、最新一条记录的判态结果。

### 卸载

```bash
python scripts/install.py --uninstall          # 删程序与桌面入口
python scripts/install.py --uninstall --purge  # 连配置一起删
```

## 已知坑（按踩坑频率排序）

1. **窗口「存在但看不见」**：`AllowsTransparency=True` 会给窗口加 `WS_EX_LAYERED`，而 WebView2 是 `HwndHost` 子窗口，DWM 不会把子窗口画进 layered 顶层窗。表现为 `GetWindowRect` 有值、`IsWindowVisible=True`、屏幕上什么都没有。修法是 `WindowChrome` + `DwmExtendFrameIntoClientArea`，`AllowsTransparency=False`。**不要试图用「把窗口调不透明」绕过，那是另一个 bug。**
2. **单文件发布必崩**：`-p:PublishSingleFile=true` 与 WebView2 的 native loader 不兼容。必须普通目录发布，产物要有 `WebView2Loader.dll` 与 `runtimes/win-x64/native/`。
3. **参数名不一致**：URL 查询参数叫 `sleepAfter`，config 下发叫 `sleepAfterSec`。写错静默失效，不报错。
4. **`ready` 消息会重发**：前端每次 config 变更都重发 `ready`。外壳若「收到 ready 就回推 config」会死循环，必须幂等。
5. **桌面图标换不掉**：资源管理器缓存的是「快捷方式路径 + 时间戳 → 图标」的映射，与被引用 `.ico` 的内容无关。原地覆盖 `.ico` 无效，必须**换图标文件名**或重建快捷方式，再 `ie4uinit.exe -show`。
6. **多屏 + 高 DPI 坐标漂移**：窗口坐标存的是 DIP，副屏高缩放时会被 clamp 到另一块屏。拖回来一次能记住，重装或换屏会再犯。
7. **托盘图标不做动画**：Windows 通知区对图标替换有约 1 Hz 的系统级节流，实测走不通。托盘只做入口（显示/隐藏/退出）。
8. **托盘图标默认进折叠区**：Win11 新装应用的通知区图标默认不常显，这是系统行为，程序控制不了，只能让用户手动拖出来。
9. **一次只能有一个实例**：主程序有命名 Mutex 保护，第二次启动会激活已有窗口后自行退出。`--selftest` 与 `--allow-multi` 不受限制。

更细的排障路径见 `references/troubleshooting.md`；外壳与前端之间的消息协议见 `references/protocol.md`。

## 交付口径

- 改任何东西之后，**跑一轮 `--selftest` 看真实输出**，不要只看返回码。`processCount` / `tailType` / `tokenDelta` 三项缺一就是链路没通。
- 验证窗口是否真的显示，必须用 `GetWindowRect` 加宽高 > 50 判定，并截图看。`tasklist` 有进程 ≠ 程序正常，实测踩过「进程存活其实是崩溃前瞬间」的假通过。
- 汇报时给命令原文与输出原文，不要只说「已完成」。
