#!/bin/bash
# Prüft auf echtem Android: Schlüsseldatei wählen, echte Anfrage an Enable Banking (wird abgelehnt), Rückweg aus dem Browser.
O=$1; P=de.schmetter.haushalt
source <(sed -n '/^shot()/,/^}/p' tools/emulator.sh)
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20
adb install "$O/app.apk"
adb push "$O"/*.pem /sdcard/Download/ >/dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.pem >/dev/null
adb logcat -c; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8
tap "Einstellungen"; tap "Einrichten"; shot 1-anleitung
adb shell input tap 400 1500; sleep 1; shot 2-kopiert
for _ in 1 2 3 4 5; do adb shell input swipe 500 1900 500 500 300; sleep 1; done; shot 3-unten
tap "Schlüsseldatei wählen"; sleep 3; shot 4-auswahl; tap 'aaaaaaaa[^"]*pem'; for i in 1 2 3; do sleep 2; shot 5-antwort-$i; done
(cd "$O" && python3 -m http.server 8000 >/dev/null 2>&1) & S=$!
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell am start -a android.intent.action.VIEW -d "'http://10.0.2.2:8000/bank.html?state=abc&code=xyz'" com.android.chrome; sleep 15; shot 6-browser
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tee -a "$O/ergebnis.txt"
tap "Haushalt öffnen"; sleep 4; shot 7-app
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tee -a "$O/ergebnis.txt"
kill $S
adb logcat -d | grep -E 'E AndroidRuntime|CONSOLE|Haushalt|dat=haushalt|scheme=haushalt' | tail -80 > "$O/log.txt"
true
