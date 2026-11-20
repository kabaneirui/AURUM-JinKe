#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="dist/金刻.app"; mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web" build
cp native/macos/Info.plist "$app/Contents/Info.plist"; cp web/* "$app/Contents/Resources/web/"
cp assets/Aurum.icns "$app/Contents/Resources/Aurum.icns"
xcrun clang -fobjc-arc -O2 -mmacosx-version-min=12.0 -arch arm64 -arch x86_64 \
  -framework Cocoa -framework WebKit native/macos/main.m -o "$app/Contents/MacOS/Aurum"
codesign --force --sign - "$app"
printf '已生成：%s/%s\n' "$PWD" "$app"
