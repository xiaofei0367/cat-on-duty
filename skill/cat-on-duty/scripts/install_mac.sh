#!/usr/bin/env bash
# Cat on Duty — macOS 菜单栏版一键安装（Apple Silicon arm64 预编译包）
# 用法：
#   bash scripts/install_mac.sh              # 下载预编译包并安装到 /Applications
#   bash scripts/install_mac.sh --install    # 同默认行为，安装到 /Applications
#   bash scripts/install_mac.sh --universal  # 兼容旧参数（当前仅提供 arm64 预编译包）
#   bash scripts/install_mac.sh -h           # 查看帮助
set -euo pipefail

DOWNLOAD_URL="https://github.com/xiaofei0367/cat-on-duty/releases/download/v5.3.1/CatOnDuty-v5.3.1-macos-arm64.zip"
APP_NAME="Cat on Duty.app"
TARGET_APP="/Applications/$APP_NAME"

INSTALL_TO_APPS=1
BUILD_ARGS=()

for arg in "$@"; do
  case "$arg" in
    --install)   INSTALL_TO_APPS=1 ;;
    --universal) BUILD_ARGS+=("--universal") ;;
    -h|--help)   sed -n '2,7p' "$0"; exit 0 ;;
    *) echo "未知参数：$arg" >&2; exit 1 ;;
  esac
done

info(){ printf '\033[36m▶ %s\033[0m\n' "$*"; }
ok(){   printf '\033[32m✔ %s\033[0m\n' "$*"; }
warn(){ printf '\033[33m! %s\033[0m\n' "$*"; }
die(){  printf '\033[31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------- 1. 环境检查 ----------
[[ "$(uname -s)" == "Darwin" ]] || die "本脚本只能在 macOS 上运行。Windows 请用 install.py。"

ARCH="$(uname -m)"
if [[ "$ARCH" != "arm64" ]]; then
  die "当前架构为 $ARCH：macOS 预编译包仅支持 Apple Silicon（M 系列，arm64）机型，Intel Mac 暂不支持。"
fi
command -v curl >/dev/null 2>&1 || die "找不到 curl，无法下载预编译包。"

if [[ ${#BUILD_ARGS[@]} -gt 0 ]]; then
  warn "已忽略 --universal 参数：当前仅提供 Apple Silicon（arm64）预编译包。"
fi

# ---------- 2. 下载预编译包 ----------
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/cat-on-duty.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

ZIP_FILE="$TMP_DIR/CatOnDuty-v5.3.1-macos-arm64.zip"
EXTRACT_DIR="$TMP_DIR/extracted"
mkdir -p "$EXTRACT_DIR"

info "下载 macOS 预编译包（arm64）..."
info "下载地址：$DOWNLOAD_URL"
curl -fL -o "$ZIP_FILE" "$DOWNLOAD_URL" \
  || die "下载预编译包失败，请检查网络或访问 $DOWNLOAD_URL 手动下载。"
ok "下载完成：$ZIP_FILE"

# ---------- 3. 解压预编译包 ----------
info "解压预编译包 ..."
if command -v ditto >/dev/null 2>&1 && ditto -x -k "$ZIP_FILE" "$EXTRACT_DIR"; then
  ok "已使用 ditto 解压完成"
else
  warn "ditto 解压失败或不可用，回退到 unzip ..."
  command -v unzip >/dev/null 2>&1 || die "ditto 失败且找不到 unzip，无法解压 $ZIP_FILE"
  unzip -qo "$ZIP_FILE" -d "$EXTRACT_DIR" \
    || die "unzip 解压失败：$ZIP_FILE"
  ok "已使用 unzip 解压完成"
fi

APP=""
while IFS= read -r _cand; do
  if [[ -z "$APP" && -n "$_cand" && -d "$_cand" ]]; then
    APP="$_cand"
  fi
done < <(find "$EXTRACT_DIR" -maxdepth 3 -name "*.app" -type d)

[[ -n "$APP" && -d "$APP" ]] || die "解压结束但没找到 .app 目录（解压路径：$EXTRACT_DIR）"
ok "已解出应用包：$APP"
info "实际解出的目录结构："
find "$EXTRACT_DIR" -maxdepth 3 | sed "s|^$EXTRACT_DIR|.|"

# ---------- 4. 退出旧进程并移走旧版 ----------
info "退出旧进程 ..."
osascript -e 'tell application "Cat on Duty" to quit' >/dev/null 2>&1 || true
pkill -x CatOnDuty 2>/dev/null || true
sleep 1

if [[ -e "$TARGET_APP" ]]; then
  BACKUP_NAME="${APP_NAME}.bak.$(date +%Y%m%d-%H%M%S)"
  if [[ -d "$HOME/.Trash" ]] && mv "$TARGET_APP" "$HOME/.Trash/$BACKUP_NAME" 2>/dev/null; then
    ok "已将旧版移到废纸篓：$HOME/.Trash/$BACKUP_NAME"
  else
    BACKUP_DIR="$HOME/Library/Caches/CatOnDuty/backup"
    mkdir -p "$BACKUP_DIR"
    mv "$TARGET_APP" "$BACKUP_DIR/$BACKUP_NAME" \
      || die "无法移走旧版 $TARGET_APP，请检查 /Applications 写入权限。"
    ok "已将旧版移至备份目录：$BACKUP_DIR/$BACKUP_NAME"
  fi
fi

# ---------- 5. 安装到 /Applications / 清除隔离属性 / 启动 ----------
info "安装到 /Applications ..."
cp -R "$APP" "$TARGET_APP" || die "复制到 $TARGET_APP 失败，请检查 /Applications 写入权限。"
ok "已安装：$TARGET_APP"

info "移除隔离属性（com.apple.quarantine）..."
xattr -dr com.apple.quarantine "$TARGET_APP" 2>/dev/null \
  || warn "清除隔离属性返回非零（若本机未打 quarantine 标记可忽略）"

info "启动 Cat on Duty ..."
open "$TARGET_APP"
ok "已启动：$TARGET_APP"

echo
echo "接下来：小猫应该出现在屏幕右上角菜单栏。"
echo "看不到猫？按顺序查："
echo "  1) 进程在不在：   pgrep -lf CatOnDuty"
echo "  2) 有没有被拦：   xattr -l \"/Applications/Cat on Duty.app\""
echo "  3) 会话日志有没有：ls -1 ~/.workbuddy/projects/*/*.jsonl 2>/dev/null | tail -3"
echo
echo "注意：scripts/diagnose.py 只支持 Windows，在 macOS 上会直接退出，别用它排障。"
