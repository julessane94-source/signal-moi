#!/usr/bin/env bash
set -euo pipefail

ADB_DEVICE="${ANDROID_SERIAL:-emulator-5554}"
APK_PATH="${GITHUB_WORKSPACE}/mobile/output/signal-moi.apk"
PACKAGE_NAME="sn.signalmoi.mobile"

adb -s "$ADB_DEVICE" wait-for-device
adb -s "$ADB_DEVICE" shell getprop sys.boot_completed
adb -s "$ADB_DEVICE" devices -l

# Wait for Android Package Manager to become responsive.
package_ready=0
for attempt in 1 2 3 4 5 6; do
  if adb -s "$ADB_DEVICE" shell cmd package list packages >/dev/null 2>&1; then
    package_ready=1
    break
  fi
  echo "Package Manager not ready (attempt $attempt/6); waiting 10 seconds."
  sleep 10
done

if [[ "$package_ready" -ne 1 ]]; then
  echo "Package Manager never became ready. Android diagnostics:"
  adb -s "$ADB_DEVICE" shell getprop
  adb -s "$ADB_DEVICE" logcat -d -t 1500
  exit 1
fi

test -s "$APK_PATH"
installed=0
for attempt in 1 2 3; do
  if adb -s "$ADB_DEVICE" install -r "$APK_PATH"; then
    installed=1
    break
  fi
  echo "APK installation failed (attempt $attempt/3); retrying."
  adb -s "$ADB_DEVICE" wait-for-device || true
  sleep 10
done

if [[ "$installed" -ne 1 ]]; then
  echo "APK installation failed after 3 attempts. Recent Android logs:"
  adb -s "$ADB_DEVICE" logcat -d -t 1500
  exit 1
fi

adb -s "$ADB_DEVICE" logcat -c
adb -s "$ADB_DEVICE" shell am force-stop "$PACKAGE_NAME"
adb -s "$ADB_DEVICE" shell monkey -p "$PACKAGE_NAME" 1
sleep 20

if adb -s "$ADB_DEVICE" shell pidof "$PACKAGE_NAME" >/dev/null; then
  echo "APK launched and process is alive after 20 seconds."
else
  echo "APK process exited during startup. Recent Android logs:"
  adb -s "$ADB_DEVICE" logcat -d -t 1000
  exit 1
fi
