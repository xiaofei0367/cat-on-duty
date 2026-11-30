#!/usr/bin/env bash
# Cat on Duty — macOS 菜单栏版一键安装
# 用法：
#   bash scripts/install_mac.sh              # 编译并在 Finder 里打开
#   bash scripts/install_mac.sh --install    # 编译后自动拷进 /Applications
#   bash scripts/install_mac.sh --universal  # 编 arm64 + x86_64 通用二进制
#   CAT_ON_DUTY_SRC=~/foo bash scripts/install_mac.sh   # 指定源码目录
set -euo pipefail

REPO_HTTPS="https://github.com/xiaofei0367/cat-on-duty.git"
REPO_SSH="git@github.com:xiaofei0367/cat-on-duty.git"
SRC_DIR="${CAT_ON_DUTY_SRC:-$HOME/Library/Caches/CatOnDuty/src}"

INSTALL_TO_APPS=0
BUILD_ARGS=()

for arg in "$@"; do
  case "$arg" in
    --install)   INSTALL_TO_APPS=1 ;;
    --universal) BUILD_ARGS+=("--universal") ;;
    -h|--help)   sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "未知参数：$arg" >&2; exit 1 ;;
  esac
done

info(){ printf '\033[36m▶ %s\033[0m\n' "$*"; }
ok(){   printf '\033[32m✔ %s\033[0m\n' "$*"; }
warn(){ printf '\033[33m! %s\033[0m\n' "$*"; }
die(){  printf '\033[31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------- 1. 环境检查 ----------
[[ "$(uname -s)" == "Darwin" ]] || die "本脚本只能在 macOS 上运行。Windows 请用 install.py。"

if ! xcode-select -p >/dev/null 2>&1; then
  die "缺 Xcode Command Line Tools。先运行：xcode-select --install  （装完重开终端再跑本脚本）"
fi
command -v swiftc >/dev/null 2>&1 || die "找不到 swiftc。请确认 xcode-select --install 已装完。"
command -v npm    >/dev/null 2>&1 || die "找不到 npm。请先安装 Node.js 18+（https://nodejs.org 或 brew install node）。"
command -v git    >/dev/null 2>&1 || die "找不到 git。运行 xcode-select --install 会一并提供。"

# ---------- 2. 定位源码仓库 ----------
# 从技能目录往上找 macos/build_mac.sh；市场安装的技能包里没有源码，退化为克隆仓库
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT=""
_d="$SCRIPT_DIR"
for _ in 1 2 3 4 5; do
  _d="$(cd "$_d/.." && pwd)"
  if [[ -f "$_d/macos/build_mac.sh" ]]; then
    REPO_ROOT="$_d"
    break
  fi
done

if [[ -z "$REPO_ROOT" ]]; then
  info "技能目录内不含源码，准备获取仓库副本 → $SRC_DIR"
  mkdir -p "$(dirname "$SRC_DIR")"
  if [[ -d "$SRC_DIR/.git" ]]; then
    info "更新已有副本 ..."
    git -C "$SRC_DIR" fetch --depth 1 origin main
    git -C "$SRC_DIR" reset --hard FETCH_HEAD
  else
    git clone --depth 1 "$REPO_HTTPS" "$SRC_DIR" \
      || git clone --depth 1 "$REPO_SSH" "$SRC_DIR" \
      || die "克隆仓库失败，请检查网络或手动 git clone $REPO_HTTPS"
  fi
  REPO_ROOT="$SRC_DIR"
fi
ok "源码目录：$REPO_ROOT"

# ---------- 3. 构建前端 ----------
cd "$REPO_ROOT"
if [[ ! -d node_modules ]]; then
  info "安装前端依赖（首次约 1-2 分钟）..."
  npm install
fi
info "构建渲染内核 dist/ ..."
npm run build

# ---------- 4. 编译 .app ----------
info "编译 macOS 外壳 ..."
# 注意：macOS 自带的是 bash 3.2，空数组用 "${arr[@]:-}" 会展开成一个空参数，
# 被 build_mac.sh 当成未知选项直接退出。必须显式判空。
if [[ ${#BUILD_ARGS[@]} -gt 0 ]]; then
  bash macos/build_mac.sh "${BUILD_ARGS[@]}"
else
  bash macos/build_mac.sh
fi

APP="$REPO_ROOT/macos/build/Cat on Duty.app"
[[ -d "$APP" ]] || die "编译结束但没找到 $APP"

# ---------- 5. 安装 / 打开 ----------
if [[ "$INSTALL_TO_APPS" -eq 1 ]]; then
  info "安装到 /Applications ..."
  osascript -e 'tell application "System Events" to quit' >/dev/null 2>&1 || true
  pkill -x CatOnDuty 2>/dev/null || true
  rm -rf "/Applications/Cat on Duty.app"
  cp -R "$APP" /Applications/
  ok "已安装：/Applications/Cat on Duty.app"
  open "/Applications/Cat on Duty.app"
else
  open "$APP"
  echo
  ok "已启动。想把小猫长期留在 /Applications，跑：bash $0 --install"
fi

echo
echo "接下来：小猫应该出现在屏幕右上角菜单栏。"
echo "看不到猫？按顺序查："
echo "  1) 进程在不在：   pgrep -lf CatOnDuty"
echo "  2) 有没有被拦：   xattr -l \"/Applications/Cat on Duty.app\""
echo "  3) 会话日志有没有：ls -1 ~/.workbuddy/projects/*/*.jsonl 2>/dev/null | tail -3"
echo
echo "注意：scripts/diagnose.py 只支持 Windows，在 macOS 上会直接退出，别用它排障。"
