#!/usr/bin/env bash
set -euo pipefail

# One-click macOS v5.2 .app builder for Cat on Duty
# Usage:
#   bash macos/build_mac.sh              # Build for current Mac architecture (arm64 or x86_64)
#   bash macos/build_mac.sh --universal  # Build arm64 + x86_64 Universal binary
#   bash macos/build_mac.sh --build-web  # Force rebuilding frontend dist/ first

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SRC_DIR="${SCRIPT_DIR}/CatOnDuty.Mac/Sources"
PLIST_SRC="${SCRIPT_DIR}/CatOnDuty.Mac/Info.plist"
OUT_DIR="${SCRIPT_DIR}/build"
APP_NAME="Cat on Duty.app"
APP_BUNDLE="${OUT_DIR}/${APP_NAME}"
BIN_NAME="CatOnDuty"

UNIVERSAL=0
FORCE_WEB=0

for arg in "$@"; do
  case "$arg" in
    --universal) UNIVERSAL=1 ;;
    --build-web) FORCE_WEB=1 ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--universal] [--build-web]" >&2
      exit 1
      ;;
  esac
done

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Error: macos/build_mac.sh must be run on macOS (requires swiftc, AppKit, WebKit)." >&2
  exit 1
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "Error: swiftc not found. Please install Xcode Command Line Tools: xcode-select --install" >&2
  exit 1
fi

# 1. Ensure unified frontend dist/ exists
if [[ "${FORCE_WEB}" -eq 1 || ! -f "${REPO_ROOT}/dist/index.html" ]]; then
  echo "==> Building unified v5.2 web renderer (dist/)..."
  if ! command -v npm >/dev/null 2>&1; then
    echo "Error: npm not found and dist/index.html is missing. Run 'npm install && npm run build' first." >&2
    exit 1
  fi
  (
    cd "${REPO_ROOT}"
    if [[ ! -d "node_modules" ]]; then
      npm install
    fi
    npm run build
  )
fi

if [[ ! -f "${REPO_ROOT}/dist/index.html" ]]; then
  echo "Error: dist/index.html still missing after build." >&2
  exit 1
fi

# 2. Prepare clean .app bundle layout
echo "==> Assembling ${APP_BUNDLE}..."
rm -rf "${APP_BUNDLE}"
mkdir -p "${APP_BUNDLE}/Contents/MacOS"
mkdir -p "${APP_BUNDLE}/Contents/Resources"

SWIFT_FILES=(
  "${SRC_DIR}/Models.swift"
  "${SRC_DIR}/PetProfileStore.swift"
  "${SRC_DIR}/DistSchemeHandler.swift"
  "${SRC_DIR}/WorkBuddyMonitor.swift"
  "${SRC_DIR}/MenuBarCatView.swift"
  "${SRC_DIR}/AppDelegate.swift"
  "${SRC_DIR}/main.swift"
)

COMMON_FLAGS=(
  -O
  -framework Cocoa
  -framework WebKit
  -framework Foundation
)

# 3. Compile Swift binary
if [[ "${UNIVERSAL}" -eq 1 ]]; then
  echo "==> Compiling Universal binary (arm64 + x86_64)..."
  TMP_ARM="${OUT_DIR}/${BIN_NAME}-arm64"
  TMP_X64="${OUT_DIR}/${BIN_NAME}-x86_64"
  swiftc "${COMMON_FLAGS[@]}" -target arm64-apple-macos12.0 "${SWIFT_FILES[@]}" -o "${TMP_ARM}"
  swiftc "${COMMON_FLAGS[@]}" -target x86_64-apple-macos12.0 "${SWIFT_FILES[@]}" -o "${TMP_X64}"
  lipo -create -output "${APP_BUNDLE}/Contents/MacOS/${BIN_NAME}" "${TMP_ARM}" "${TMP_X64}"
  rm -f "${TMP_ARM}" "${TMP_X64}"
else
  HOST_ARCH="$(uname -m)"
  echo "==> Compiling native Swift binary (${HOST_ARCH})..."
  swiftc "${COMMON_FLAGS[@]}" -target "${HOST_ARCH}-apple-macos12.0" "${SWIFT_FILES[@]}" -o "${APP_BUNDLE}/Contents/MacOS/${BIN_NAME}"
fi

chmod +x "${APP_BUNDLE}/Contents/MacOS/${BIN_NAME}"

# 4. Copy Info.plist and unified dist/
cp "${PLIST_SRC}" "${APP_BUNDLE}/Contents/Info.plist"
cp -R "${REPO_ROOT}/dist" "${APP_BUNDLE}/Contents/Resources/dist"

# 5. Generate AppIcon.icns from finalized 1024px stretching-cat icon (fallback to repo appicon.icns)
ICON_PNG="${REPO_ROOT}/public/icons/app-icon-1024.png"
if [[ -f "${ICON_PNG}" ]] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  echo "==> Generating AppIcon.icns from finalized stretching-cat icon..."
  ICONSET_DIR="${OUT_DIR}/AppIcon.iconset"
  rm -rf "${ICONSET_DIR}"
  mkdir -p "${ICONSET_DIR}"
  for sz in 16 32 128 256 512; do
    sips -z "${sz}" "${sz}" "${ICON_PNG}" --out "${ICONSET_DIR}/icon_${sz}x${sz}.png" >/dev/null
    sz2=$((sz * 2))
    sips -z "${sz2}" "${sz2}" "${ICON_PNG}" --out "${ICONSET_DIR}/icon_${sz}x${sz}@2x.png" >/dev/null
  done
  iconutil -c icns "${ICONSET_DIR}" -o "${APP_BUNDLE}/Contents/Resources/AppIcon.icns"
  rm -rf "${ICONSET_DIR}"
elif [[ -f "${REPO_ROOT}/appicon.icns" ]]; then
  echo "==> Using fallback appicon.icns..."
  cp "${REPO_ROOT}/appicon.icns" "${APP_BUNDLE}/Contents/Resources/AppIcon.icns"
fi

# 6. Ad-hoc codesign for smooth local macOS execution
if command -v codesign >/dev/null 2>&1; then
  echo "==> Ad-hoc signing ${APP_NAME}..."
  codesign --force --deep --sign - "${APP_BUNDLE}" >/dev/null 2>&1 || true
fi

echo ""
echo "Build complete: ${APP_BUNDLE}"
echo "Launch now:     open \"${APP_BUNDLE}\""
echo "Install app:    cp -R \"${APP_BUNDLE}\" /Applications/"
