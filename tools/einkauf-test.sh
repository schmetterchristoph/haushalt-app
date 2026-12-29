#!/bin/bash
# Prüft auf echtem Android: Einkaufszettel öffnen, Artikel eintippen, echte Preisabfrage bei ALDI, Neustart.
O=$1; P=de.schmetter.haushalt
source <(sed -n '/^shot()/,/^}/p' tools/emulator.sh)
adb root >/dev/null; sleep 3; adb wait-for-device
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20
adb install "$O/app.apk"
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 60; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6
adb logcat -c; shot 1-start
tap "Einkaufszettel"; shot 2-leer
tap "Was braucht ihr\?|android.widget.EditText"; adb shell input text "Butter"; sleep 5; shot 3-tippen; adb shell input keyevent 66; sleep 2
adb shell input text "2%sMilch"; sleep 1; adb shell input keyevent 66; sleep 6; shot 4-liste
adb shell input keyevent 4; sleep 2; shot 5-liste; tap "Butter(?! abhaken)[^\"]*"; sleep 3; shot 6-artikel
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; shot 7-neustart; tap "Einkaufszettel"; sleep 3; shot 8-wieder
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml | grep -oP 'text="[^"]*(Butter|€|ALDI)[^"]*"' | tee "$O/ergebnis.txt"
adb logcat -d | grep -E 'Haushalt|E AndroidRuntime|CONSOLE' | tail -80 > "$O/log.txt"
true
