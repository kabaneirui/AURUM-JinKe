#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/smoke/金刻测试.app"; mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web"
cp native/macos/Info.plist "$app/Contents/Info.plist"; /usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier studio.aurum.floatquote.smoke' "$app/Contents/Info.plist"
cp tests/mac-ui.js "$app/Contents/Resources/"
cp web/* "$app/Contents/Resources/web/"
xcrun clang -fobjc-arc -O2 -mmacosx-version-min=12.0 -DAURUM_SMOKE -framework Cocoa -framework WebKit native/macos/main.m -o "$app/Contents/MacOS/Aurum"
codesign --force --sign - "$app"
AURUM_SMOKE_DIR="$PWD/build/smoke" "$app/Contents/MacOS/Aurum"
