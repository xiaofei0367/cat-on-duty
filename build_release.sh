#!/bin/bash
# Cat on Duty 版本化发布脚本
# 用法: ./build_release.sh <版本> <源文件> <说明>
#   例: ./build_release.sh 1.0 versions/v1.0/breathing_dot.swift
#       ./build_release.sh 2.0 breathing_dot.swift
#  产出: releases/CatOnDuty-v<版本>.app (带独立 bundleID, 多版本共存)
set -e
cd "$(dirname "$0")"

VERSION="${1:?用法: ./build_release.sh <版本> <源文件> <显示名>}"
SRC_FILE="${2:?需指定源文件, 如 breathing_dot.swift 或 versions/v1.0/breathing_dot.swift}"
APP_DISPLAY="${3:-Cat on Duty v$VERSION}"    # 可选: Finder/系统里看到的显示名
RELEASE_DIR="releases"
APP_NAME="CatOnDuty-v$VERSION.app"
BUNDLE_ID="io.github.catonduty.menubar.v${VERSION//./_}"
APP="$RELEASE_DIR/$APP_NAME"
ICON="$(pwd)/icon.png"

echo "▶ 发布 v$VERSION (bundleID: $BUNDLE_ID) 源: $SRC_FILE"

# 1. SDK
SDK="/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk"
if [ ! -d "$SDK" ]; then
    SDK=$(ls -d /Library/Developer/CommandLineTools/SDKs/MacOSX*.sdk 2>/dev/null | tail -1)
fi
if [ -z "$SDK" ] || [ ! -d "$SDK" ]; then
    echo "✘ 找不到 macOS SDK"; exit 1
fi

# 2. 编译
echo "▶ 编译 ..."
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
if [ -d "sprites" ]; then
    mkdir -p "$APP/Contents/Resources/sprites"
    cp sprites/*.png "$APP/Contents/Resources/sprites/" 2>/dev/null || true
fi
mkdir -p /tmp/wl_modcache
swiftc -O -module-cache-path /tmp/wl_modcache -framework AppKit -framework Cocoa -Xcc -I"$SDK/usr/include" \
    "$SRC_FILE" cpu_probe.c \
    -o "$APP/Contents/MacOS/CatOnDuty"

# 3-4. 图标
if [ -f appicon.icns ]; then
    cp appicon.icns "$APP/Contents/Resources/AppIcon.icns"
else
    echo "   未找到 appicon.icns，用 icon.png 转换..."
    rm -rf /tmp/wl_iconset && mkdir -p /tmp/wl_iconset
    sips -z 16 16 "$ICON" --out /tmp/wl_iconset/icon_16x16.png >/dev/null 2>&1
    sips -z 32 32 "$ICON" --out /tmp/wl_iconset/icon_16x16@2x.png >/dev/null 2>&1
    sips -z 32 32 "$ICON" --out /tmp/wl_iconset/icon_32x32.png >/dev/null 2>&1
    sips -z 64 64 "$ICON" --out /tmp/wl_iconset/icon_32x32@2x.png >/dev/null 2>&1
    sips -z 128 128 "$ICON" --out /tmp/wl_iconset/icon_128x128.png >/dev/null 2>&1
    sips -z 256 256 "$ICON" --out /tmp/wl_iconset/icon_128x128@2x.png >/dev/null 2>&1
    sips -z 256 256 "$ICON" --out /tmp/wl_iconset/icon_256x256.png >/dev/null 2>&1
    sips -z 512 512 "$ICON" --out /tmp/wl_iconset/icon_256x256@2x.png >/dev/null 2>&1
    sips -z 512 512 "$ICON" --out /tmp/wl_iconset/icon_512x512.png >/dev/null 2>&1
    cp "$ICON" /tmp/wl_iconset/icon_512x512@2x.png
    iconutil -c icns /tmp/wl_iconset -o "$APP/Contents/Resources/AppIcon.icns" 2>/dev/null || echo "   (图标转化失败,跳过)"
fi

# 5. Info.plist (版本化 bundleID)
echo "▶ 写 Info.plist (v$VERSION) ..."
cat > "$APP/Contents/Info.plist" << PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key>
    <string>Cat on Duty</string>
    <key>CFBundleDisplayName</key>
    <string>$APP_DISPLAY</string>
    <key>CFBundleIdentifier</key>
    <string>$BUNDLE_ID</string>
    <key>CFBundleExecutable</key>
    <string>CatOnDuty</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>$VERSION</string>
    <key>CFBundleVersion</key>
    <string>$VERSION</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>LSMinimumSystemVersion</key>
    <string>11.0</string>
    <key>LSUIElement</key>
    <true/>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
PLISTEOF

# 6. 发布到 releases/
chmod +x "$APP/Contents/MacOS/CatOnDuty"
echo ""
echo "✔ 发布完成!"
echo "  • $RELEASE_DIR/$APP_NAME"
echo "  • bundleID: $BUNDLE_ID"
echo "  • 打开: open \"$RELEASE_DIR/$APP_NAME\""
