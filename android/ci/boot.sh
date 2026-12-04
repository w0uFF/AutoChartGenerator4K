#!/usr/bin/env bash
set -euo pipefail
export ANDROID_AVD_HOME="$RUNNER_TEMP/avd"
test -e /dev/kvm
sudo chmod 0666 /dev/kvm
image='system-images;android-35;google_apis;x86_64'
sdkmanager --install "$image" 'platform-tools' 'emulator'
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --force --name wuffbeat_ci --package "$image"
nohup emulator -avd wuffbeat_ci -port 5554 -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader_indirect >"$RUNNER_TEMP/emulator.log" 2>&1 &
timeout 240 adb wait-for-device
timeout 240 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 2; done'
adb shell wm size 412x915
adb shell wm density 160
adb shell input keyevent 82
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
