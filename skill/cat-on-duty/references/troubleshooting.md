# 排障手册

按症状查。每条给出「怎么确认」和「怎么修」，尽量用命令验证，不要靠猜。

先跑一遍总检：

```bash
python scripts/diagnose.py
```

它会把进程、窗口矩形、WebView2、日志尾部、jsonl 判态一次性列出来，多数问题看结论段就能定位。

---

## 1. 双击后什么都没发生

**确认**：`tasklist /FI "IMAGENAME eq CatOnDuty.exe"` 有没有进程。

- **没有进程** → 启动即崩。看 `%LOCALAPPDATA%\CatOnDuty\crash.log` 顶部时间戳最新的一段堆栈。
  历史真因之一是 `Console.OutputEncoding` 在无控制台的 WinExe 里抛 `IOException: 句柄无效` 直接杀进程。任何写控制台的代码都必须包 try/catch。
- **有进程但一秒后消失** → 同上看 crash.log。
- **有进程、没有 crash.log 更新** → 转下一条。

## 2. 有进程，但屏幕上看不到猫

这是本项目最深的坑，**不是渲染 bug，是窗口样式问题**。

**确认**：`diagnose.py` 里 `mainWindowVisible` 为真、`rect` 有值，但截图里什么都没有。

**原因**：`AllowsTransparency=True` 会给窗口加 `WS_EX_LAYERED`；WebView2 是 `HwndHost` 子窗口，DWM **不会把子窗口合成进 layered 顶层窗**。于是窗口逻辑上存在、`IsWindowVisible` 也返回 true，屏幕上却是空的。

**修**：`AllowsTransparency=False`，改用 `WindowChrome` + `DwmExtendFrameIntoClientArea`（四边 margin 设 -1）实现透明。WebView2 的 `DefaultBackgroundColor` 设成透明。

**别试的弯路**：给窗口加不透明底色「先让它显示出来」——那会盖住整个矩形，看起来像一块黑板，反而更难判断。

## 3. 猫一直在睡，但 Agent 明明在干活

**确认**：

```bash
python scripts/diagnose.py --json
```

看 `jsonl.fileCount`、`jsonl.latest`、`jsonl.tailType`、`jsonl.ageSeconds`。

| 现象 | 原因 | 处理 |
|---|---|---|
| `fileCount = 0` | 路径不对，或该机器从未跑过 Agent | 确认 `%USERPROFILE%\.workbuddy\projects` 存在且有子目录 |
| `latest` 指向的文件 `ageSeconds` 很大 | 判态取的是「全局最新文件」，若另有一个旧工作区文件被误判为最新，说明取最新那步用错了字段 | 必须按 `LastWriteTime` 排序取最大，不能按文件名 |
| `tailType = none` | 尾部 64KB 里没有可识别 `type` 的记录 | 加大读取窗口，或检查记录是否换过格式 |
| `tailType` 正确但猫不动 | 外壳没把 signal 发出去，或前端没收到 | 看 `runtime.log` 里有没有 signal 日志 |

**另外确认进程判据**：必须按「存在任一 `WorkBuddy.exe`」。实测同时有 11–13 个同名进程（多进程架构），另有两个旁支 `workbuddy-cua.exe` / `workbuddy-cu.exe` **不能算进去**。如果按「主进程 PID」判断，会频繁误报未启动。

## 4. 猫一直在跑，任务早结束了

**原因**：判态写成了「最近 N 秒有写入就算忙」，或冷静窗口没有出口。

**确认**：`tailType` 是不是长期停在 `toolRunning`。

- 如果尾部确实停在 `function_call_result`，那是**正常**的——模型可能在等待下一次调用，也可能推理静默 30–80 秒不写文件。这种情况**必须保持忙**，宁可多跑不可早收。
- 只有当尾部是 `message`（assistant）且冷静窗口耗尽无新记录，才允许收尾。

**反过来的错误更严重**：把默认值设成「不忙」会在推理静默期误报完成，用户以为好了、切回去发现还在跑。默认必须 fail-closed。

## 5. 托盘里找不到图标

**确认**：Win11 新装应用的通知区图标**默认进折叠区**（任务栏那个 `∨`）。点开折叠区手动拖出来即可，这是系统行为。

**另一个常见误判**：托盘里那只橙色圆脸猫是 **Clash Verge** 的 logo，不是本程序。做 A/B 对照——先退出本程序再截同一块区域，两张图逐字节相同就说明那个图标与你无关。

## 6. 桌面图标是白纸带蓝箭头

**原因**：`.url` 的 `IconFile` 没被读取，系统退回默认图标（`url.dll,5`）；或者资源管理器缓存没刷新。

**资源管理器的缓存键是「快捷方式路径 + 时间戳」，与被引用 `.ico` 的内容无关**。所以原地覆盖 `.ico` 文件**永远不会**生效。

**修**（三步缺一不可）：

1. 把图标换个**新文件名**（换名字就是换缓存键）
2. 删掉快捷方式重建，指向新文件名
3. 跑 `ie4uinit.exe -ClearIconCache` 然后 `ie4uinit.exe -show`

`scripts/install.py` 已经内置「先删后建」，重装一次即可。

## 7. 猫跑到副屏 / 位置错乱

**原因**：窗口坐标以 DIP 存储，而不同显示器的缩放比不同。主屏 4K@200% 时记下的 DIP 坐标，在 2.5x 缩放副屏上会被 `ClampInsideWorkArea` 压到另一块屏。

**临时办法**：拖回主屏一次，程序会记住。重装或换屏可能再犯。

**根治**：保存/还原时统一换算到物理像素，并记录显示器 ID；窗口声明 `PerMonitorV2` DPI 感知。

## 8. 双击两次出现两只猫

**确认**：`tasklist` 里有两个 `CatOnDuty.exe`。

程序应有命名 Mutex 单实例保护：第二次启动会激活已有窗口，然后自己退出。
排查用 `--allow-multi` 可以跳过保护（故意多开时用）。

## 9. 窗口是白的 / 一片空白

**确认**：`diagnose.py` 里 `webview2.installed`。

- `false` → 装 WebView2 Runtime（https://developer.microsoft.com/microsoft-edge/webview2/）。
- `true` 但仍白 → 检查 `%LOCALAPPDATA%\CatOnDuty\dist\index.html` 是否存在。前端没打包，或 `dist` 没跟着 exe 放。

**再确认加载方式**：必须用虚拟主机映射

```
SetVirtualHostNameToFolderMapping("catonduty.local", distPath, Allow)
→ https://catonduty.local/index.html?widget=1&scale=1.5&theme=dark&toy=yarn&glass=1&sleepAfter=180
```

**绝不能改成 `file://`**——会被 CORS 拦死，`sprites/` 与 `assets/` 全 404，表现为窗口有猫的轮廓但图全裂。

## 10. 改完代码不生效

- 前端改动：要重新 `npm run build`，再把新的 `dist/` 覆盖到安装目录；`dist` 是构建产物，不在仓库里。
- 外壳改动：要重新 publish，再覆盖到 `%LOCALAPPDATA%\CatOnDuty\`。**注意磁盘上残留的旧 `CatOnDuty.exe` 可能仍在运行**，先 `taskkill /F /IM CatOnDuty.exe`，否则文件被占用复制失败或复制了但跑的是旧进程。
- 桌面图标不刷新：见第 6 条。

---

## 验证纪律

- `tasklist` 里有进程 **不等于** 程序正常。实测踩过「进程存活 5.51 秒」其实是崩溃前瞬间被采样到的假通过。要判活，必须等足够久（≥10 秒）后再查一次。
- 判「窗口可见」必须取 `GetWindowRect` 且宽高 > 50，并**截图确认**。逻辑可见与肉眼可见是两件事（见第 2 条）。
- 判「信号通了」必须看 `--selftest` 的 `processCount` / `tailType` / `tokenDelta` 三项都有值，只看退出码 0 没有意义。
