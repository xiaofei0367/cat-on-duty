#!/bin/bash
# Cat on Duty 一键打包脚本
# 用法: ./build.sh
# 自动完成: 编译 Swift+C 桥接 → 生成图标 → 打包成 .app → 复制到 /Applications

set -e
cd "$(dirname "$0")"

APP_NAME="Cat on Duty"
BUILD_DIR="build"
APP="$BUILD_DIR/$APP_NAME.app"
ICON="$(pwd)/icon.png"

echo "▶ 1. 定位 macOS SDK ..."
SDK="/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk"
if [ ! -d "$SDK" ]; then
    # 尝试找可用的 SDK
    SDK=$(ls -d /Library/Developer/CommandLineTools/SDKs/MacOSX*.sdk 2>/dev/null | tail -1)
fi
if [ -z "$SDK" ] || [ ! -d "$SDK" ]; then
    echo "✘ 找不到 macOS SDK，请安装 Xcode 命令行工具: xcode-select --install"
    exit 1
fi
echo "   使用 SDK: $SDK"

echo "▶ 2. 编译主程序(Swift + C 桥接) ..."
rm -rf "$BUILD_DIR"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
if [ -d "sprites" ]; then
    mkdir -p "$APP/Contents/Resources/sprites"
    cp sprites/*.png "$APP/Contents/Resources/sprites/" 2>/dev/null || true
fi
mkdir -p /tmp/wl_modcache
swiftc -O -module-cache-path /tmp/wl_modcache -framework AppKit -framework Cocoa -Xcc -I"$SDK/usr/include" \
    breathing_dot.swift cpu_probe.c \
    -o "$APP/Contents/MacOS/CatOnDuty"

echo "▶ 3. 生成图标(如无 icon.png 则自动绘制) ..."
if [ ! -f icon.png ]; then
    echo "   未找到 icon.png，用 Swift 绘制默认图标 ..."
    cat > /tmp/wl_makeicon.swift << 'SWIFTEOF'
import AppKit
import Foundation
let size = 1024
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
                           bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                           colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let W = CGFloat(size)
let bg = NSBezierPath(roundedRect: NSRect(x: 0, y: 0, width: W, height: W), xRadius: W*0.22, yRadius: W*0.22)
let grad = NSGradient(colors: [NSColor(calibratedRed: 0.03, green: 0.05, blue: 0.07, alpha: 1.0),
                               NSColor(calibratedRed: 0.08, green: 0.14, blue: 0.18, alpha: 1.0)])!
bg.addClip(); grad.draw(in: bg, angle: 90)
let dotRect = NSRect(x: W*0.30, y: W*0.30, width: W*0.40, height: W*0.40)
let dot = NSBezierPath(ovalIn: dotRect)
let dg = NSGradient(colors: [NSColor(calibratedRed: 0.35, green: 0.95, blue: 0.80, alpha: 1.0),
                             NSColor(calibratedRed: 0.18, green: 0.66, blue: 0.55, alpha: 1.0)])!
dg.draw(in: dot, relativeCenterPosition: NSPoint(x: 0, y: 0.4))
let hi = NSBezierPath(ovalIn: NSRect(x: W*0.36, y: W*0.40, width: W*0.22, height: W*0.18))
NSColor(calibratedRed: 0.75, green: 1.0, blue: 0.92, alpha: 0.75).setFill(); hi.fill()
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "$ICON"))
SWIFTEOF
    swiftc -O /tmp/wl_makeicon.swift -o /tmp/wl_makeicon 2>/dev/null
    /tmp/wl_makeicon
fi

echo "▶ 4. 放入应用图标 ..."
if [ -f appicon.icns ]; then
    cp appicon.icns "$APP/Contents/Resources/AppIcon.icns"
else
    echo "   未找到 appicon.icns，回退用 icon.png 转换..."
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
    iconutil -c icns /tmp/wl_iconset -o "$APP/Contents/Resources/AppIcon.icns" 2>/dev/null || echo "   (转化失败，跳过图标)"
fi

echo "▶ 5. 写入 Info.plist ..."
cat > "$APP/Contents/Info.plist" << 'PLISTEOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key>
    <string>Cat on Duty</string>
    <key>CFBundleDisplayName</key>
    <string>Cat on Duty</string>
    <key>CFBundleIdentifier</key>
    <string>io.github.catonduty.menubar</string>
    <key>CFBundleExecutable</key>
    <string>CatOnDuty</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>5.0</string>
    <key>CFBundleVersion</key>
    <string>5.0</string>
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

echo "▶ 6. 复制到 /Applications ..."
chmod +x "$APP/Contents/MacOS/CatOnDuty"
rm -rf "/Applications/$APP_NAME.app"
cp -R "$APP" "/Applications/"

echo ""
echo "✔ 打包完成!"
echo "  • 安装到: /Applications/$APP_NAME.app"
echo "  • 打开:   open \"/Applications/$APP_NAME.app\""
