#!/usr/bin/env bash
# Starts the x86_64 test APK in an emulator, opens a block from a link, and takes pictures. Fails when the app closes.
#   bash smoke.sh <folder for the pictures>
set -euo pipefail
out=$1
app=com.stemblocks.app
image="system-images;android-35;google_apis;x86_64"
mkdir -p "$out"
# The two tools do not look in the same folder by themselves
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
apk=$(find src-tauri/gen/android/app/build/outputs/apk -name '*x86_64*.apk' | head -1)
[ -n "$apk" ] || { echo "There is no APK for x86_64"; exit 1; }
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
# `yes` ends with an error when nobody reads on
(yes || true) | "$tools/sdkmanager" --install emulator platform-tools "$image" >/dev/null
echo no | "$tools/avdmanager" create avd --force -n phone -k "$image" -d pixel_6
"$ANDROID_HOME/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 >"$out/emulator.log" 2>&1 &
adb="$ANDROID_HOME/platform-tools/adb"
trap 'timeout 20 "$adb" logcat -d >"$out/log.txt" || true; timeout 20 "$adb" emu kill || true' EXIT
sleep 5
kill -0 $! || { cat "$out/emulator.log"; exit 1; }
timeout 300 "$adb" wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
"$adb" install "$apk"
"$adb" shell dumpsys package com.google.android.webview | grep -m1 versionName || true
look() {
  sleep "$2"
  "$adb" exec-out screencap -p >"$out/$1.png"
  "$adb" shell pidof "$app" >/dev/null || { echo "The app closed before the picture $1"; exit 1; }
}
"$adb" shell am start -W -n "$app/.MainActivity"
look home 20
"$adb" shell am start -W -a android.intent.action.VIEW -d https://stemblocks.org/blocks/slider-crank -p "$app"
look block 25
"$adb" shell input keyevent BACK
look back 5
# On the list the same button leaves the app
"$adb" shell dumpsys activity activities | grep -E "ResumedActivity.*$app" || { echo "Back left the app from a block"; exit 1; }
"$adb" shell input keyevent BACK
sleep 4
if "$adb" shell dumpsys activity activities | grep -E "topResumedActivity.*$app"; then echo "Back does not leave the list"; exit 1; fi
# The system writes "Uncaught" too, so only the page and the app itself count
if "$adb" logcat -d | grep -E "Process: $app|(chromium|Tauri/Console).*Uncaught"; then exit 1; fi
