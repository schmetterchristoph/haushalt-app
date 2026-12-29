#!/bin/bash
# Prüft auf echtem Android: Schlüssel erzeugen, Code kopieren und teilen, Schlüssel nach Neustart noch da, Rückweg aus dem Browser.
O=$1; P=de.schmetter.haushalt
source <(sed -n '/^shot()/,/^}/p' tools/emulator.sh)
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20
adb install "$O/app.apk"
adb logcat -c; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8
tap "Einstellungen"; tap "Bank verbinden"; sleep 6; shot 1-schritt; tap "Code kopieren"; shot 2-kopiert; tap "Code teilen"; sleep 2; shot 3-teilen; adb shell input keyevent 4; sleep 1
tap "Fertig"; adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; tap "Einstellungen"; tap "Weiter"; sleep 4; shot 4-nach-neustart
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
