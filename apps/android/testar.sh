#!/usr/bin/env bash
# Instala o app no emulador, abre e guarda as telas em telas/.
set -eu
mkdir -p telas
tela() { adb exec-out screencap -p > "telas/$1.png"; }
P=br.com.quiplus.app
# Chrome sem telas de boas-vindas e aceitando a versão de teste (assinada com outra chave) em tela cheia
adb shell "echo 'chrome --disable-fre --no-default-browser-check --no-first-run --disable-digital-asset-link-verification-for-url=https://quiplus.com.br' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep versionName | head -1 | tee telas/chrome.txt
adb install -r apps/android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1
sleep 2; tela 1-abrindo
sleep 25; tela 2-inicio
adb shell am start -W -n $P/com.google.androidbrowserhelper.trusted.LauncherActivity -a android.intent.action.VIEW -d https://quiplus.com.br/ao-vivo
sleep 15; tela 3-ao-vivo
adb shell dumpsys activity activities > telas/activities.txt
adb logcat -d > telas/logcat.txt
if grep -A3 "FATAL EXCEPTION" telas/logcat.txt | grep -q "$P"; then echo "o app fechou sozinho"; exit 1; fi
grep -q "$P" telas/activities.txt
