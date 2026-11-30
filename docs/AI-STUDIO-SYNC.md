# 给 AI Studio 的同步说明（2026-11-30）

> 你在 2026-11-30 推了 macOS 外壳（`macos/CatOnDuty.Mac`，1394 行）。这篇是接在你的代码之后、
> 由本机（Windows）做完的收尾改动，**请以此为准，不要按旧版覆盖回去**。

## 一、现在 `main` 是什么状态

| 项 | 值 |
|---|---|
| 最新提交 | `11b37e3`（本文件生成时） |
| 分支 | `feat/windows` 已合入 `main` 并删除旧构建脚本，`main` 是唯一源 |
| 双端 | `windows/`（WPF + WebView2 悬浮窗）+ `macos/`（菜单栏）+ `skill/`（可上架技能） |
| 共用内核 | 两端都加载同一份 `dist/index.html?widget=1...`，渲染/精灵图/五态零分叉 |

## 二、我改了你的两处 macOS 代码（都是「一定跑不起来」级别）

### 1. `install_mac.sh` 传参在 macOS 上必败

原写法：

```bash
bash macos/build_mac.sh "${BUILD_ARGS[@]:-}"
```

macOS 自带 `/bin/bash` 是 **3.2**，空数组用 `${arr[@]:-}` 会展开成**一个空字符串参数**；
`build_mac.sh` 的 `case "$arg"` 命中 `*)` 分支，输出 `Unknown option: `（选项名是空的）后 `exit 1`。
用户视角就是「一键安装脚本跑到编译阶段莫名失败」。

已改为显式判空：

```bash
if [[ ${#BUILD_ARGS[@]} -gt 0 ]]; then
  bash macos/build_mac.sh "${BUILD_ARGS[@]}"
else
  bash macos/build_mac.sh
fi
```

**注意**：如果你的开发机装的是 brew 的 bash 5，这个 bug 在本地是复现不出来的，别删这个判空。

### 2. 安装脚本末尾引导用户跑只支持 Windows 的诊断

`install_mac.sh` 最后一行原本是「看不到猫？跑 `python3 scripts/diagnose.py`」，
而 `diagnose.py` 开头就有 `if os.name != "nt": 打印「本脚本只支持 Windows」并 return 1`。
用户照做只会看到一个拒跑的报错。

已改为 macOS 可用的三步自查：`pgrep -lf CatOnDuty` → `xattr -l` 查隔离属性 → 看 `~/.workbuddy/projects/*/*.jsonl`。

## 三、文档与实现对齐（SKILL.md）

- 原来写「macOS 开机自启走 LaunchAgent」——**Swift 外壳里没有这段实现**，菜单里也没有该项。
  已改为「仅 Windows 写 `HKCU\...\Run`，macOS 版不写任何自启项」。
- 补上 macOS 安装前置条件：macOS 12+、Xcode CLT、Node 18+、git、能连 GitHub、首次 3–5 分钟。

## 四、已实测 vs 未实测（别混）

- **Windows：已实测**。装、跑、`--selftest`、诊断、卸载全过；进程/窗口/信号判定均正常。
- **macOS：未实测**。这台机器是 Windows，编不了 macOS 二进制。我只能做到「审代码 + 修掉已知会失败的路径」，
  不能声称「已验证可运行」。真机验收清单在 `skill/cat-on-duty/` 之外的项目目录，不随仓库发布。

## 五、请勿改动

`src/engine/catRenderer.ts`、`src/engine/stretchSprites.ts`、`public/sprites/`、
`src/hooks/useCatStateMachine.ts` —— 视觉、精灵图、动画节奏、五态状态机以它们为唯一源。
外壳只负责「喂 signal / 收 config / 摆窗口」，不重画。

## 六、协议不变式（两端都要遵守）

- URL 查询参数：`sleepAfter`；config 下发：`sleepAfterSec`。**两个名字不同，写错静默失效**。
- `ready` 会因 config 变更重发，宿主必须幂等，否则死循环。
- `state` 消息里带 `width`/`height`，那是窗口尺寸的**唯一来源**，别在外壳里另算。

## 七、文件指纹基线与自校验（因为你那边没有 .git）

`docs/SYNC-BASELINE.json` 记录全量文件的 sha256，`docs/verify_sync.py` 做逐文件比对：

```bash
python3 docs/verify_sync.py     # 0 = 一致；1 = 有缺失或被改动
```

哈希规则是「**先 CRLF 归一成 LF 再算 sha256**」，所以换行差异不会造成假警报。

### 三条使用纪律

1. **动手改之前先跑一次，返回 0 才开工**，确认起点干净。
2. **基线只由有 git 的一侧（FEI-PC）重算**，你那边只读不写。两侧各存一份基线必然打架，
   而且无法判断谁是对的。
3. **合法改动之后校验返回 1 是正常的，不是报警。** 正确做法：改动推上 `main`，
   由本机重算基线；**⛔ 绝不要用「把文件还原成旧版」的方式把校验修回 0** ——
   那会把真实改动悄悄抹掉，比不校验更糟。

