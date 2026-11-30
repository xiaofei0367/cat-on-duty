# Cat on Duty v5.1 前端构建与外壳对接规格

- **源码仓库**：`https://github.com/xiaofei0367/cat-on-duty.git`（分支 `main`）
- **基线提交**：`8c6b1e13054b2f97abfb0dea0310e85c41945fa8`
- **版本确认**：`package.json` `version = "5.1.0"`；源码常量 `APP_VERSION = '5.1'`（`src/types/catOnDuty.ts:1`）
- **构建产物目录**：仓库根 `dist/`（`npm install && npm run build` 生成，未入库）
- **本文档依据**：全部协议字段、类型、默认值、校验逻辑与路径均逐行提取自实际源码及 `tsc && vite build` 生成的 `dist/` 产物，未照搬 README 概览。

---

## A. URL query 参数全表

前端仅在两处调用 `new URLSearchParams(window.location.search)`：`src/App.tsx:51-53` 与 `src/components/DesktopWidgetView.tsx:69-88`。除 `widget` 在模块加载顶层求值外，其余 5 个参数仅在 `?widget=1` 模式下由 `parseInitialParams()` 在组件挂载时读取一次（存入 `useRef(parseInitialParams()).current`）。

| 参数名 | 解析后类型 | 可选值（源码严格校验规则） | 默认值 | 作用 | 出处文件与行号 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `widget` | `boolean`（内部常量 `IS_WIDGET_MODE`） | `'1'`（严格全等）进入桌面挂件模式；其余任意值或省略进入模拟器 | `false`（默认渲染 `SimulatorApp`） | 决定根组件 `App` 渲染 `<DesktopWidgetView />` 还是 `<SimulatorApp />`。在模块顶层求值，不刷新页面无法切换模式 | `src/App.tsx:51-58` |
| `theme` | `MenuBarTheme` (`'dark' \| 'light'`) | 仅 `sp.get('theme') === 'light'` 生效为 `'light'`；其余均回退 `'dark'` | `'dark'` | 设置初始主题配色（画布前景色与毛玻璃卡片深/浅底色） | `src/components/DesktopWidgetView.tsx:76-77`；类型 `src/types/catOnDuty.ts:8` |
| `toy` | `ToyType` (`'yarn' \| 'fish'`) | 仅 `sp.get('toy') === 'fish'` 生效为 `'fish'`；其余均回退 `'yarn'` | `'yarn'` | 设置初始追逐/守护玩具（毛线球 `toy_yarn@2x.png` 或小鱼干 `toy_fish@2x.png`） | `src/components/DesktopWidgetView.tsx:76,78`；类型 `src/types/catOnDuty.ts:3` |
| `scale` | `WinWidgetScale` (`1 \| 1.5 \| 2`) | 经 `Number()` 转换后仅 `1` 或 `2` 采纳对应值；其余（含 `1.5`、缺省或非法数字）落入 `1.5` | `1.5` | 设置挂件倍率。实际画布 CSS 放大倍数为 `zoom = scale * 1.15`（第 376 行），直接决定上报窗口宽高 `totalW`/`totalH` | `src/components/DesktopWidgetView.tsx:76,79-80`；类型 `src/types/catOnDuty.ts:10` |
| `glass` | `boolean`（对应状态 `glassBackdrop`） | 仅 `'0'`（严格相等）关闭毛玻璃；其余任意值（含 `'1'` 或省略）均为开启 | `true`（省略时 `null !== '0'`） | 控制是否显示毛玻璃圆角卡片背景与内边距（开启 `padX=12, padY=8`；关闭 `padX=4, padY=4`） | `src/components/DesktopWidgetView.tsx:76,81,378-379` |
| `sleepAfter` | `SleepAfterSec` (`15 \| 60 \| 180 \| 300`) | 经 `Number()` 转换后仅白名单 `15 \| 60 \| 180 \| 300` 生效；其余回退默认值 | `180`（`DEFAULT_SLEEP_AFTER_SEC`） | 设置处于 `idle` 状态多久（秒）后触发 `stretchToSleep` 进入 `sleep`。（注意：与 `config` 消息中的字段名 `sleepAfterSec` 不同） | `src/components/DesktopWidgetView.tsx:76,82-86`；类型与常量 `src/types/catOnDuty.ts:11,29` |

---

## B. 前端接收的消息协议（宿主 → 页面）

出处：`src/components/DesktopWidgetView.tsx:20-67, 188-246, 323-374`。

### B.1 接入通道与反序列化规则

`DesktopWidgetView` 同时挂载 3 条宿主输入通道：
1. **WebView2 消息通道（主通道）**：`window.chrome?.webview?.addEventListener('message', webViewListener)`（第 363, 366 行），读取 `ev.data`；对应 C# `CoreWebView2.PostWebMessageAsJson` 或 `PostWebMessageAsString`。
2. **标准 `window` 消息通道（调试通道）**：`window.addEventListener('message', windowListener)`（第 364, 367 行），读取 `ev.data`。
3. **全局 JS 桥对象（直调通道）**：`window.__CAT_ON_DUTY__`（接口 `CatOnDutyBridge`，第 37-52, 325-341 行），宿主可通过 `ExecuteScriptAsync` 直接调用：
   - `version: string`（固定 `APP_VERSION = '5.1'`）
   - `pushSignal(signal: HostSignalPayload): void`
   - `setConfig(config: HostConfigPayload): void`
   - `triggerStretch(target: 'sit' | 'sleep'): void`
   - `getState()`：返回 `{ version, state, stretchMode, theme, toy, scale, glassBackdrop, sleepAfterSec }`

消息反序列化入口 `handleHostMessage(raw: unknown)`（第 343-361 行）：
- 若 `typeof raw === 'string'`，执行 `JSON.parse(raw)`，解析异常则静默丢弃。
- 若解析结果非对象（`!msg || typeof msg !== 'object'`），直接忽略。

### B.2 外层 JSON 结构与 `type` 枚举

| 外层 `type` 值 | 外层结构 | 路由调用 | 说明 |
| :--- | :--- | :--- | :--- |
| `'signal'` | `{ "type": "signal", "payload": HostSignalPayload }` | `pushSignal(obj.payload)` | `payload` 必须存在且 `typeof obj.payload === 'object'`，否则忽略（第 354-355 行） |
| `'config'` | `{ "type": "config", "payload": HostConfigPayload }` | `setConfig(obj.payload)` | `payload` 必须存在且 `typeof obj.payload === 'object'`，否则忽略（第 356-357 行） |
| `'triggerStretch'` | `{ "type": "triggerStretch", "target"?: "sit" \| "sleep" }` | `triggerStretch(obj.target === 'sleep' ? 'sleep' : 'sit')` | **无 `payload` 包裹层**，直接读取外层 `target` 字段（第 358-360 行） |

### B.3 `type: "signal"` 的 `payload` 字段全表（`HostSignalPayload`）

定义于 `src/components/DesktopWidgetView.tsx:20-27`，处理逻辑位于 `pushSignal`（第 188-217 行）与 200ms 生命周期循环（第 249-321 行）：

| 字段名 | TypeScript 类型 | 是否必填 | 默认/初始行为 | 源码语义与边界细节 |
| :--- | :--- | :--- | :--- | :--- |
| `workBuddyRunning` | `boolean \| undefined` | 选填 | 内部 `workBuddyRunningRef` 初始为 `true`（第 132 行） | 仅 `typeof signal.workBuddyRunning === 'boolean'` 时更新缓存（第 190-192 行）；省略时沿用上次值。一旦为 `false`，200ms 循环将立即清零活跃状态并强制切换为 `sleep`（第 263-273 行） |
| `isActive` | `boolean \| undefined` | 选填 | 缺省视为 `false` | 宿主直接给出的活跃标志。与 `tailType`、`tokenDelta` 构成逻辑或：`active = Boolean(signal.isActive \|\| tailActive \|\| tokenBurst)`（第 204 行） |
| `tailType` | `TailType \| undefined` (`'toolRunning' \| 'justSent' \| 'msgDone' \| 'none'`) | 选填 | 缺省视为非活跃 | 当值为 `'toolRunning'` 或 `'justSent'` 时令 `tailActive = true`（第 201-202 行）；`'msgDone'`、`'none'` 或省略则 `tailActive = false` |
| `tokenDelta` | `number \| undefined` | 选填 | 缺省视为 `0` | 当 `typeof signal.tokenDelta === 'number' && signal.tokenDelta > 0` 时令 `tokenBurst = true`（第 203 行），立即唤醒进入 `busy`。**注意**：每次 `pushSignal` 都会覆写 `isActiveRef.current = active`（第 205 行），若下一次推送 `tokenDelta: 0` 且无其他活跃位，即开始冷静倒计时 |
| `totalTokens` | `number \| undefined` | 选填 | 无 | **源码实测**：已在 `HostSignalPayload` 声明（第 25 行），但 `pushSignal` 函数体内（第 188-217 行）当前**未读取或展示**该字段，属协议预留字段 |
| `effectiveCalmAfterSec` | `number \| undefined` | 选填 | 内部 `calmAfterSecRef` 初始为 `DEFAULT_CALM_AFTER_SEC`（`4.0` 秒，第 136 行） | 仅当 `typeof === 'number'` 且满足闭区间 `1.0 <= effectiveCalmAfterSec <= 15.0` 时更新 `calmAfterSecRef`（第 193-199 行）；越界值或省略时保持原值 |

**活跃立即唤醒逻辑（第 207-216 行）**：当 `workBuddyRunningRef.current && active` 为真时，`pushSignal` 在消息到达瞬间（不等 200ms 定时器）立刻更新 `lastActiveAtRef = now`、`everActiveRef = true`、取消正在进行的伸懒腰（`stretchStartedAtRef = null`）与久闲计时（`idleEnteredAtRef = null`）、清空 `calmCountdown`，并立即切回 `catState = 'busy'`。

### B.4 `type: "config"` 的 `payload` 字段

接口为 `HostConfigPayload`（`src/components/DesktopWidgetView.tsx:29-35`），完整字段、校验与副作用见 **E 节**。

### B.5 `type: "triggerStretch"` 的字段与语义

定义于 `src/components/DesktopWidgetView.tsx:235-246, 358-360`：

| 字段名 | 类型 | 可选值与默认归一化 | 源码语义 |
| :--- | :--- | :--- | :--- |
| `target` | `'sit' \| 'sleep'`（外层直接字段） | 仅严格等于 `'sleep'` 时为 `'sleep'`；其余值或省略一律归一为 `'sit'` | `target === 'sit'`：当前状态为 `'busy'` 时以 `stretchMode = 'fromRun'` 进入 `'stretchToSit'`，否则以 `'sit'` 进入 `'stretchToSit'`，2.6s 后落入 `'idle'`。<br>`target === 'sleep'`：当前状态为 `'sleep'` 时以 `stretchMode = 'fromSleep'` 进入 `'stretchToSleep'`，否则以 `'sleep'` 进入 `'stretchToSleep'`，2.6s 后落入 `'sleep'`。 |

> **对接注意事项**：若当前 `isActiveRef.current === true`（且 `workBuddyRunningRef.current === true`），下一次 200ms 循环（第 275-285 行）会打断手动触发的伸懒腰并拉回 `busy`；若 `workBuddyRunningRef.current === false`，200ms 循环会立即拉回 `sleep`。

---

## C. 前端主动发出的 `window.chrome.webview.postMessage` 完整列表

全仓库仅 `src/components/DesktopWidgetView.tsx:90-96` 定义了封装函数 `postToHost`（内部调用 `window.chrome?.webview?.postMessage(payload)`，非 WebView2 环境下异常被 `try/catch` 静默吞掉）。主动外发消息共 **4 种**：

| 消息 `type` | 触发时机与源码行号 | 完整携带字段（JSON 结构） | 字段类型与注意事项 |
| :--- | :--- | :--- | :--- |
| `'ready'` | `DesktopWidgetView.tsx:324-374` 的 `useEffect` 内第 368 行 | `{ "type": "ready", "version": "5.1" }` | `version`: `string`（`APP_VERSION`）。**关键坑点**：该 `useEffect` 依赖数组为 `[pushSignal, setConfig, triggerStretch, theme, toy, scale, glassBackdrop, sleepAfterSec]`（第 374 行），因此不仅首次挂载发送，**每当 `config` 改动任意 5 个配置状态时都会重跑 effect 并再次发送 `ready`**。宿主必须对 `ready` 做幂等防抖，切勿收到 `ready` 后无条件回推导致配置变动循环。 |
| `'state'` | `DesktopWidgetView.tsx:383-390` 的 `useEffect`（依赖 `[catState, totalW, totalH]`） | `{ "type": "state", "state": CatState, "width": number, "height": number }` | `state`: `'busy' \| 'stretchToSit' \| 'idle' \| 'stretchToSleep' \| 'sleep'`（挂载初态为 `'idle'`，第 114 行）。<br>`width` / `height`: 整数逻辑像素（CSS px），由公式 `zoom = scale * 1.15`、`totalW = Math.ceil(logicalW * zoom + padX * 2)`、`totalH = Math.ceil(BAR_H * zoom + padY * 2)` 计算（第 376-381 行）。首次挂载及每次状态切换/倍率或毛玻璃切换导致尺寸变更时触发。 |
| `'dragStart'` | `DesktopWidgetView.tsx:396-400`，根容器 `onPointerDown` 且 `e.button === 0`（鼠标左键/主指针按下） | `{ "type": "dragStart" }` | **不携带任何坐标字段**（无 `clientX`/`clientY`/`screenX`/`screenY`）。宿主直接调用 Win32 `ReleaseCapture` + `SendMessage(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0)` 启动系统原生拖拽即可。 |
| `'contextMenu'` | `DesktopWidgetView.tsx:401-408`，根容器 `onContextMenu`（先执行 `e.preventDefault()` 屏蔽 WebView2 默认右键菜单） | `{ "type": "contextMenu", "clientX": number, "clientY": number }` | `clientX = Math.round(e.clientX)`，`clientY = Math.round(e.clientY)`，均为相对于 WebView2 客户区左上角的整数 CSS 像素坐标；宿主弹出 Win32/WPF 菜单时需按窗口 DPI 缩放并换算为屏幕坐标。 |

### 附：`state` 消息上报尺寸速查表（源码公式精确计算）

常量来源：`src/types/catOnDuty.ts:21-25`（`BAR_H = 18`、`BUSY_W = 56`、`IDLE_W = 38`、`STRETCH_W = 38`、`SLEEP_W = 38`）；`widthForState()` 定义于 `src/engine/catRenderer.ts:91-103`；边距公式定义于 `DesktopWidgetView.tsx:376-381`（`glassBackdrop ? padX=12, padY=8 : padX=4, padY=4`）。

| `scale` | `zoom` (`scale * 1.15`) | `glassBackdrop` | `busy` 建议宽高 (`width × height`) | 非 `busy` 四态建议宽高 (`width × height`) |
| :--- | :--- | :--- | :--- | :--- |
| `1` | `1.15` | `true` | `89 × 37` | `68 × 37` |
| `1` | `1.15` | `false` | `73 × 29` | `52 × 29` |
| `1.5` | `1.725` | `true` | `121 × 48`（注：README 示例写 `122`，源码实算为 `Math.ceil(56*1.725+24)=121`） | `90 × 48` |
| `1.5` | `1.725` | `false` | `105 × 40` | `74 × 40` |
| `2` | `2.3` | `true` | `153 × 58` | `112 × 58` |
| `2` | `2.3` | `false` | `137 × 50` | `96 × 50` |

---

## D. JSONL 解析规则与全部时间常量

### D.1 `parseSessionTail(jsonlText: string)` 解析规则

出处：`src/engine/jsonlParser.ts:3-65`，返回类型 `ParsedTailResult`（`src/types/catOnDuty.ts:40-46`，含 `tailType`, `matchedLine`, `matchedRecord`, `totalLines`, `validJsonLines`）。

1. **尾部字节截断**：定义 `MAX_TAIL_BYTES = 64 * 1024`（65536 字节，第 3 行）。先用 `TextEncoder` 编码为 UTF-8 字节；若超过 64KB，仅切片保留最后 `64 * 1024` 字节再 `TextDecoder` 解码（第 14-19 行）。C# 外壳读取 `.jsonl` 时应保持同等尾部窗口上限（从文件尾 `Seek(-65536, SeekOrigin.End)` 读取）。
2. **分行过滤**：按 `'\n'` 切分，每行 `.trim()`，过滤空字符串得到 `nonEmptyLines`（第 21-22 行），`totalLines = nonEmptyLines.length`。
3. **逆序扫描与首条有效记录锁定**（第 29-56 行）：
   - 从最后一行向前遍历；逐行 `JSON.parse(line)`，解析失败、值为 `null`、非对象或 `Array.isArray(obj)` 均跳过。
   - 合法 JSON 对象使 `validJsonLines++`。
   - 提取 `type = typeof record.type === 'string' ? record.type : null`；若 `!type` 跳过。
   - 仅当 `detectedTail === 'none'`（尚未命中过）时进行分类匹配并锁定 `detectedTail`、`matchedLine`、`matchedRecord`（循环继续跑完剩余行仅为了累计 `validJsonLines`）：

| 判定分类 | `TailType` 返回值 | JSON 记录匹配条件（精确源码条件） | 状态机语义映射 |
| :--- | :--- | :--- | :--- |
| 活跃（工具执行中） | `'toolRunning'` | `record.type === 'function_call' \|\| record.type === 'function_call_result'`（第 42-45 行） | **活跃**：`running = true` / `tailActive = true` → 立即切入/保持 `busy` |
| 活跃（用户刚发送） | `'justSent'` | `record.type === 'message'` 且 `typeof record.role === 'string' && record.role === 'user'`（第 46-50 行） | **活跃**：`running = true` / `tailActive = true` → 立即切入/保持 `busy` |
| 完成（本轮回复结束） | `'msgDone'` | `record.type === 'message'` 且 `role !== 'user'`（含 `role === 'assistant'`、缺失 `role` 或 `role` 非字符串，第 46-50 行） | **非活跃（完成）**：进入冷静期 `effectiveCalmAfter`（默认 4.0s），到期触发 `stretchToSit` (`mode = 'fromRun'`) → `idle` |
| 空闲（无识别事件） | `'none'` | 64KB 尾部无合法 JSON 对象，或所有记录的 `type` 均不等于 `function_call` / `function_call_result` / `message`（默认值第 25 行） | **非活跃（空闲）**：同非活跃分支处理；若已处于 `idle`，继续累计久闲直至 `sleepAfterSec` 进入 `stretchToSleep` → `sleep` |

> **外壳实现提示**：`DesktopWidgetView` 本身不直接调用 `parseSessionTail`；它要求原生宿主按上述规则解析本地 WorkBuddy 会话 `.jsonl`，并通过 `signal.tailType`（及/或 `isActive`、`tokenDelta`）推送给前端。

### D.2 全部时间常量、动态窗口公式与默认值

| 常量/参数名 | 默认值 / 表达式 | 单位 | 作用 | 出处文件与行号 |
| :--- | :--- | :--- | :--- | :--- |
| `DEFAULT_CALM_AFTER_SEC` | `4.0` | 秒 | 活跃信号消失后保持奔跑的默认冷静时长（`useCatStateMachine` 无历史样本时，及 `DesktopWidgetView` 初始 `calmAfterSecRef`） | `src/types/catOnDuty.ts:27`；`src/components/DesktopWidgetView.tsx:136` |
| `effectiveCalmAfter`（自适应冷静窗口） | 采样间隔 `0.05 < dtSec < 30`；保留最近 `6` 个样本（`slice(-5)` 追加）；`Math.min(Math.max(avg * 1.5 + 1.0, 1.5), 8.0)` | 秒 | 模拟器状态机根据 `.jsonl` 写入频率动态调整冷静期（钳制在 `[1.5, 8.0]` 秒）；C# 外壳可复用此算法算好后通过 `signal.effectiveCalmAfterSec` 下发 | `src/hooks/useCatStateMachine.ts:139-161` |
| `effectiveCalmAfterSec` 接收钳制区间 | `[1.0, 15.0]`（越界静默忽略） | 秒 | `DesktopWidgetView.pushSignal` 对宿主下发冷静时长的合法范围校验 | `src/components/DesktopWidgetView.tsx:193-199` |
| `STRETCH_DURATION_SEC` | `2.6` | 秒 | `stretchToSit` 与 `stretchToSleep` 伸懒腰转场标准总时长 | `src/types/catOnDuty.ts:28`；`src/components/CatLampCanvas.tsx:122` |
| 伸懒腰墙钟兜底超时 | `(STRETCH_DURATION_SEC + 0.15) * 1000` = `2750` | 毫秒 | 防止 WebView 后台节流 `requestAnimationFrame` 时卡死在伸展态，由定时循环强制调用 `finishStretch` | `src/hooks/useCatStateMachine.ts:172`；`src/components/DesktopWidgetView.tsx:257` |
| `DEFAULT_SLEEP_AFTER_SEC` | `180`（可选 `15 \| 60 \| 180 \| 300`） | 秒 | 处于 `idle` 状态超过该时长后自动进入 `stretchToSleep` → `sleep` | `src/types/catOnDuty.ts:11,29`；`src/components/DesktopWidgetView.tsx:308-311` |
| 挂件状态机采样周期 | `200` | 毫秒 | `DesktopWidgetView` 内部 `setInterval` 驱动冷静倒计时、久闲入睡与伸懒腰兜底 | `src/components/DesktopWidgetView.tsx:318` |
| 模拟器状态机采样周期 | `250` | 毫秒 | `useCatStateMachine` 内部 `setInterval(runSampleActivity, 250)` | `src/hooks/useCatStateMachine.ts:285` |
| 渲染固定步长 `stepMs` / 帧上限 `dt` | `1000 / 60`（约 `16.67`） / 单帧 `dt <= 100` | 毫秒 | `CatLampCanvas` 以固定 60fps 累加器推进 `AnimationClock` | `src/components/CatLampCanvas.tsx:77,85,92` |
| 奔跑减速收尾窗口 `settleWindow` | `0.65` | 秒 | 当 `calmCountdown <= 0.65` 时平滑递增 `busySettleRef`（阻尼 `0.16`），速度因子降至 `1 - 0.72 = 0.28`，自然刹车衔接 `fromRun` 伸懒腰 | `src/components/CatLampCanvas.tsx:99-116` |
| 奔跑换帧节拍 `chaseTick` | 阈值 `5`（60fps 下全速 `12fps`，6 帧循环） | ticks | 每累积 `chaseTick >= 5` 推进 `chaseFrame = (chaseFrame + 1) % 6` | `src/components/CatLampCanvas.tsx:113-116` |
| 蹲坐眨眼周期 `blinkPhase` | 周期 `3.2`（`> 2.98` 即末尾 `0.22` 闭眼） | 秒 | `idle` 态 `clock.idleTime % 3.2 > 2.98` 切换 `sitBlink` | `src/components/CatLampCanvas.tsx:184-185` |
| 入睡 `z` 淡入时长 | `0.55` | 秒 | `renderSleepingFrame` 中入睡后前 `0.55s` 平滑淡入漂浮 `z` | `src/engine/catRenderer.ts:385` |

---

## E. `config` 同步协议（外壳 → 前端）

出处：`src/components/DesktopWidgetView.tsx:29-35, 219-233`；类型定义 `src/types/catOnDuty.ts:3, 8, 10, 11, 29`。

- **消息外层**：`{ "type": "config", "payload": HostConfigPayload }`（或直调 `window.__CAT_ON_DUTY__.setConfig(payload)`）
- **局部更新语义**：5 个字段均为可选（Partial Patch），仅对传入且通过严格白名单/类型校验的字段生效，非法值与未传字段静默保持原值。

| 字段名 | TypeScript 类型 | 合法可选值 | 默认值（初始） | 对应 URL query 参数 | 变更时的运行时行为与副作用 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `toy` | `ToyType` | `'yarn' \| 'fish'` | `'yarn'` | `toy` | 立即切换渲染玩具精灵；触发 `useEffect` 重建并重发 `ready` |
| `scale` | `WinWidgetScale` | `1 \| 1.5 \| 2` | `1.5` | `scale` | 重算 `zoom = scale * 1.15` 与 `totalW`/`totalH`，触发 `state` 消息通知宿主缩放窗口；同时触发重发 `ready` |
| `theme` | `MenuBarTheme` | `'dark' \| 'light'` | `'dark'` | `theme` | 切换画布前景色与毛玻璃卡片深/浅 Tailwind 样式；触发重发 `ready` |
| `glassBackdrop` | `boolean` | `true \| false` | `true` | `glass`（`'0'` 为 `false`，其余为 `true`） | 切换毛玻璃底板与内边距（`12/8` vs `4/4`），改变 `totalW`/`totalH` 并触发 `state` 消息通知宿主改窗体尺寸；同时触发重发 `ready` |
| `sleepAfterSec` | `SleepAfterSec` | `15 \| 60 \| 180 \| 300` | `180` | `sleepAfter` | 更新久闲入睡阈值，且**同步重置 `idleEnteredAtRef.current = Date.now()`**（第 231 行，久闲倒计时从配置更新时刻重新起算）；同时触发重发 `ready` |

### 持久化与渲染引擎边界说明

1. **无本地存储**：与模拟器 `App.tsx` / `useCatStateMachine.ts`（使用 `localStorage` 键 `cat_on_duty_win_widget_v1`、`cat_on_duty_chase_toy`、`cat_on_duty_theme`、`cat_on_duty_sleep_after_sec` 及 `WinWidgetConfig` 中的 `xRatio`/`yRatio`/`pinned`）不同，**`DesktopWidgetView` 完全不读写 `localStorage`**，也不感知窗体坐标或置顶状态。所有用户偏好持久化、窗口定位与贴边吸附均由原生外壳负责，并在启动 URL query 或首次 `config` 消息中同步给前端。
2. **渲染引擎只读边界（禁止外壳或二次封装修改）**：
   - `src/engine/catRenderer.ts` 对外导出：`SpriteBank`、`loadSpriteBank()`、`widthForState(state)`、`renderChaseFrame(...)`、`renderSittingFrame(...)`、`renderStretchingFrame(...)`、`renderSleepingFrame(...)`、`generateVerificationPNGs()`。
   - `src/engine/stretchSprites.ts` 对外导出：布局常量（`STRETCH_SPRITE_W = 28`、`STRETCH_SPRITE_H = 18`、`STRETCH_CANVAS_OFFSET_X = 1.5`、`NATIVE_SPRITE_LOCAL_X = 0.5`、`SIT_TOY_X = 21.0`、`SIT_TOY_ROT = 0.14`、`RUN_END_TOY_X = 29.0`、`RUN_END_TOY_ROT = 0.14`、`SLEEP_TOY_X = 25.4`、`SLEEP_TOY_ROT = -0.18`、`REST_TOY_CGY = 0.85`）、类型 `StretchNativeSprites`，以及函数 `smoothstep`、`drawStretchPoseAtProgress`、`renderStretchTo2xCanvas`、`stretchToyPlacement`、`getStretchSpriteExports`。

---

## F. `dist` 产物结构与虚拟主机映射 404 风险分析

本次 `npm run build`（`tsc && vite build`）零报错通过，产物位于仓库根 `dist/`（约 24 个文件：`dist/sprites/` 下 11 张精灵图、`dist/icons/` 图标、`dist/assets/` 打包资源）。

### F.1 产物目录与文件清单

```text
dist/
├── index.html                                                (1,165 B)
├── assets/
│   ├── index-DQ5Ff_uX.js                                     (388,721 B)  # 主应用与 Canvas 渲染内核
│   ├── index-D8Lz46yO.css                                    (46,763 B)   # Tailwind v4 打包样式
│   ├── square_icon_card_1795849798445-Br1p6sOQ.jpg           (411,404 B)  # 仅模拟器 PromoStudio 使用
│   ├── wide_promo_banner_1795849799542-Dl7T0SXo.jpg          (325,265 B)  # 仅模拟器 PromoStudio 使用
│   ├── xhs_promo_cover_1795849799607-fkDJn7Wt.jpg            (560,149 B)  # 仅模拟器 PromoStudio 使用
│   └── aistudio/
│       ├── d9cc667cb61fcc638bd40e5c0aac8720_24a63151.jpg     (73,493 B)   # 来自 public/ 原始素材，挂件不用
│       └── __2026-11-29_22.04.48_9125d126.png                (1,893,454 B)# 来自 public/ 原始素材，挂件不用
└── sprites/                                                  (11 个 @2x 精灵图，挂件运行必需)
    ├── cat_run_0@2x.png                                      (760 B)
    ├── cat_run_1@2x.png                                      (765 B)
    ├── cat_run_2@2x.png                                      (758 B)
    ├── cat_run_3@2x.png                                      (762 B)
    ├── cat_run_4@2x.png                                      (746 B)
    ├── cat_run_5@2x.png                                      (767 B)
    ├── cat_sit_blink@2x.png                                  (830 B)
    ├── cat_sit_open@2x.png                                   (814 B)
    ├── cat_sleep@2x.png                                      (881 B)
    ├── toy_fish@2x.png                                       (357 B)
    └── toy_yarn@2x.png                                       (405 B)
```

### F.2 静态资源引用路径形式（构建后实测）

`vite.config.ts:6` 显式配置了 `base: './'`，实际生成的引用路径形式如下：

1. **`dist/index.html`（全部为相对路径 `./...`）**：
   - `<link rel="icon" type="image/png" href="./sprites/cat_sit_open@2x.png" />`（构建时 Vite 已将源码 `index.html:16` 中的 `/sprites/...` 自动重写为 `./sprites/...`）
   - `<script type="module" crossorigin src="./assets/index-DQ5Ff_uX.js"></script>`
   - `<link rel="stylesheet" crossorigin href="./assets/index-D8Lz46yO.css">`
2. **挂件 Canvas 精灵加载（全部为相对路径 `./sprites/...`）**：
   - `src/engine/catRenderer.ts:38-52` 的 `SPRITE_FILES` 硬编码为 `'./sprites/cat_run_0@2x.png'` 等 11 个相对路径，在 `dist/assets/index-DQ5Ff_uX.js` 中原样保留。
3. **宣传工坊图片（相对 `import.meta.url` 解析）**：
   - 打包后为 `new URL("xhs_promo_cover_1795849799607-fkDJn7Wt.jpg", import.meta.url).href`，相对 `dist/assets/index-*.js` 同目录加载。
4. **仅存的根绝对路径（仅非挂件模式触发）**：
   - `src/App.tsx:121` 与 `src/components/Win11WidgetSimulator.tsx:728` 中存在 JSX 字面量 `src="/sprites/cat_sit_open@2x.png"`，在 `dist/assets/index-DQ5Ff_uX.js` 中保留为根绝对路径 `"/sprites/cat_sit_open@2x.png"`。因 `?widget=1` 模式仅渲染 `DesktopWidgetView`，此两处代码不会被执行。

### F.3 WebView2 虚拟主机映射加载时的 404 与运行风险点

| 场景 / 风险点 | 是否会 404 / 失败 | 根因与规避要求 |
| :--- | :--- | :--- |
| 标准虚拟主机根映射：`SetVirtualHostNameToFolderMapping("catonduty.local", distPath, Allow)` + 加载 `https://catonduty.local/index.html?widget=1&...` | **不会 404**（推荐方案） | `./assets/*` 与 `./sprites/*` 均精准解析到虚拟主机根下的 `assets/` 与 `sprites/`，与 `dist/` 目录结构完全一致。 |
| 映射到虚拟主机子路径（如 `https://app.local/cat/index.html?widget=1`） | 挂件模式**不会 404**；若误入模拟器模式会触发 1 处 404 | 挂件路径全是 `./assets/` 与 `./sprites/` 可随子目录解析；但模拟器页头 `/sprites/cat_sit_open@2x.png` 会回溯请求根路径导致 404。若无尾斜杠路由重写（如 `/cat/widget` 映射到 `index.html`），所有 `./` 相对路径都会基准错位而 404。 |
| 直接用 `file:///.../dist/index.html?widget=1` 加载 | **会加载失败（CORS 阻断）** | `dist/index.html` 中 `<script type="module" crossorigin>` 与 `<link rel="stylesheet" crossorigin>` 在 `file://` 协议下受 Chromium 同源策略拦截，必须使用虚拟主机映射通过 `https://` 协议加载。 |
| 部署拷贝时遗漏 `dist/sprites/` 任一 PNG | **静默空白（无异常抛出）** | `catRenderer.ts:54-61` 的 `loadImage` 在 `img.onerror` 时 `resolve(null)` 而非 reject；若精灵文件 404，Canvas 会静默绘制空白。发布脚本须强制校验 `dist/sprites/` 下 11 个 `@2x.png` 完整存在。 |
| 打包体积冗余说明 | 无功能风险 | `dist/assets/aistudio/`（~1.97 MB）及 3 张 promo `.jpg`（~1.30 MB）在 `?widget=1` 模式下永不请求；完整拷贝 `dist/` 约 3.7 MB，若需做安装包瘦身可在独立部署目录裁剪，但不得改动仓库源码。 |
