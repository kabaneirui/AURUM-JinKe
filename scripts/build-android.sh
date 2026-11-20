#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p dist
(cd native/android && "${GRADLE:-gradle}" :app:assembleDebug "$@")
cp native/android/app/build/outputs/apk/debug/app-debug.apk dist/金刻-Android.apk
