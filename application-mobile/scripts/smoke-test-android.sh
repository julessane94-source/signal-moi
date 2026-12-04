#!/usr/bin/env bash
set -euo pipefail

DEVICE="${ANDROID_SERIAL:-emulator-5554}"
APK="${GITHUB_WORKSPACE}/application-mobile/output/signal-moi-citoyen.apk"
PACKAGE="sn.signalmoi.citoyen"

test -s "$APK"
adb -s "$DEVICE" wait-for-device

booted=0
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if [[ "$(adb -s "$DEVICE" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; then
    booted=1
    break
  fi
  sleep 5
done
if [[ "$booted" -ne 1 ]]; then
  echo "Android emulator did not finish booting."
  adb -s "$DEVICE" logcat -d -t 1000
  exit 1
fi

package_ready=0
for attempt in $(seq 1 24); do
  adb start-server >/dev/null 2>&1 || true
  adb -s "$DEVICE" wait-for-device >/dev/null 2>&1 || true
  if adb -s "$DEVICE" shell cmd package list packages >/dev/null 2>&1; then
    package_ready=1
    break
  fi
  sleep 5
done
if [[ "$package_ready" -ne 1 ]]; then
  echo "Android Package Manager is not ready."
  adb -s "$DEVICE" logcat -d -t 1200
  exit 1
fi

installed=0
for attempt in 1 2 3 4 5; do
  if adb -s "$DEVICE" install -r "$APK"; then
    installed=1
    break
  fi
  echo "APK installation attempt $attempt failed; waiting for Android Package Manager."
  sleep 10
done
if [[ "$installed" -ne 1 ]]; then
  echo "APK installation failed after retries."
  adb -s "$DEVICE" logcat -d -t 1500
  exit 1
fi
adb -s "$DEVICE" logcat -c
adb -s "$DEVICE" shell am force-stop "$PACKAGE"
adb -s "$DEVICE" shell monkey -p "$PACKAGE" 1
sleep 20

if adb -s "$DEVICE" shell pidof "$PACKAGE" >/dev/null 2>&1; then
  echo "Signal-Moi Citizen App started and stayed alive for 20 seconds."
else
  echo "Signal-Moi Citizen App exited during startup."
  adb -s "$DEVICE" logcat -d -t 1500
  exit 1
fi
