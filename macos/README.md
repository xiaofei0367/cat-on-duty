# Cat on Duty v5.3.1 — macOS 菜单栏原生外壳 (`CatOnDuty.Mac`)

与 Windows 11 桌面悬浮窗外壳（`windows/CatOnDuty.Win/`）共享同一份前端渲染与五态状态机内核（`dist/index.html?widget=1`），但尊重 macOS 原生体验：**小猫直接住在顶部菜单栏（`NSStatusItem`）里，不弹桌面悬浮窗，也没有 Dock 图标（`LSUIElement = true`）。**

## 架构要点

- **直接住在菜单栏 (`MenuBarCatView.swift`)**：
  - 将透明 `WKWebView`（`drawsBackground = false`，点击事件透传给原生 `NSStatusBarButton`）直接嵌入 `NSStatusItem.button`。
  - 加载同一份构建产物：`catonduty://app/index.html?widget=1&menubar=1&scale=1&theme=dark&toy=yarn&glass=0&sleepAfter=180`。
  - 根据状态与当前体型动态伸缩菜单栏宽度，完整展示 `@4x` 三形态精灵与新版玩具。
  - 自动监听菜单栏真实明暗外观（`effectiveAppearance`），壁纸或系统深浅色切换时小猫自动适配深/浅外观（也可在菜单中手动锁定）。
  - 启用 `userInitiatedAllowingIdleSystemSleep` 防止 macOS App Nap 暂停 60fps 动画，同时不影响系统正常休眠。
- **三级 `dist/` 路径解析**（零硬编码路径）：
  1. 环境变量 `CAT_ON_DUTY_DIST`
  2. `.app` 内置 `Contents/Resources/dist`
  3. 从可执行文件与当前工作目录向上自动查找 `dist/index.html`
- **v5.3.1 全天 Token 扫描 + 00:00 自动重置 (`WorkBuddyMonitor.swift`)**：
  - 通过 `NSWorkspace` + Darwin `proc_listallpids`/`proc_pidpath` 检测主 `WorkBuddy` 进程（排除 `workbuddy-cua` / `workbuddy-cu`）。
  - 启动时全量扫描当日修改过的 `~/.workbuddy/projects/*/*.jsonl` 并按 `message.id` / `requestId` 去重累加当日总 Token（含输入、输出与缓存），随后以 O(delta) 字节偏移量增量轮询；跨过本地凌晨 00:00 自动归零重置回 Lv.1 小奶猫。
- **v5.3.1 三形态自动养成 + 手动档、自定义取名与档案持久化 (`PetProfileStore.swift`)**：
  - 前端作为唯一渲染与档案引擎，macOS 外壳将 `petProfileSync` 原子落盘至 `~/Library/Application Support/CatOnDuty/pet-profile.json`，并在启动首次 `ready` 时回放恢复。
  - 菜单栏下拉菜单实时显示当前体型（`Lv.1 小奶猫 / Lv.2 标准成年猫 / Lv.3 糯米大猫球`）与今日投喂 Token，提供「品种花色」（经典剪影 / 奶牛猫 / 三花）、「给小猫取名…」、「体型形态」（自动养成 / 手动切换 Lv.1~3）与「追逐玩具」（毛线球 / 小鱼干 / 蝴蝶 / 激光绿点 / 纸飞机）快捷切换。
- **与 Windows 端 100% 统一的双向协议**：
  - URL 查询参数用 `sleepAfter`，运行时回推 `config` 消息用 `sleepAfterSec`。
  - 宿主 → 页面：`signal`（含 `todayTotalTokens` 与 `todayDate`）/ `config` / `petProfile` / `petAction` / `triggerStretch`。
  - 页面 → 宿主：`ready` / `state` / `petProfileSync`（经 `window.webkit.messageHandlers.catOnDuty`）。

## 一键构建与安装

在装有 Xcode Command Line Tools 的 Mac 上，在仓库根目录执行：

```bash
bash macos/build_mac.sh
open "macos/build/Cat on Duty.app"
```

可选参数：

- `bash macos/build_mac.sh --build-web`：先强制重新执行 `npm run build` 再打包 `.app`。
- `bash macos/build_mac.sh --universal`：编译 `arm64 + x86_64` 通用二进制。

安装到应用程序文件夹：

```bash
cp -R "macos/build/Cat on Duty.app" /Applications/
```

> 注：v5.0 遗留的根目录 `build.sh` 与 `build_release.sh`（引用已删除的 `breathing_dot.swift` / `cpu_probe.c`）已彻底废弃；`main` 分支已于 2026-11-30 删除。

## 踩坑（改脚本前必读）

1. **macOS 自带 bash 是 3.2，空数组别用 `"${arr[@]:-}"`**。在 bash 3.2 下它会展开成**一个空参数**，`build_mac.sh` 的 `case` 命中 `*)`，直接打 `Unknown option:` 后 `exit 1`，而报错里选项名是空的，极难排查（已在 2026-11-30 修掉一次）。正确写法：

   ```bash
   if [[ ${#BUILD_ARGS[@]} -gt 0 ]]; then
     bash macos/build_mac.sh "${BUILD_ARGS[@]}"
   else
     bash macos/build_mac.sh
   fi
   ```

2. **`skill/cat-on-duty/scripts/diagnose.py` 只支持 Windows**（开头 `os.name != "nt"` 就退出）。Mac 侧排障用 `pgrep -lf CatOnDuty` / `xattr -l` / `ls ~/.workbuddy/projects/*/*.jsonl`，别在安装脚本里引导用户跑它。

3. **`.sh` 必须 LF**。仓库 `.gitattributes` 已强制 `*.sh text eol=lf`，新增脚本别用 CRLF，否则 Mac 上 `bad interpreter`。

4. **`SKILL.md` 里不要写 macOS 有开机自启**。Swift 外壳没有 LaunchAgent / SMAppService，菜单里也没有该项；只有 Windows 写 `HKCU\...\Run`。

5. **首次构建要 Node 18+**，`npm install` 约 3–5 分钟；不提供预编译 `.app`（未签名会被 Gatekeeper 拦）。
