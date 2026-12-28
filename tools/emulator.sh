#!/bin/bash
# Installiert die veröffentlichte App im Emulator und spielt die wichtigsten Wege durch.
O=$1; P=de.schmetter.haushalt
shot() { adb exec-out screencap -p > "$O/$1.png"; }
ui() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
tap() { # Text eines Bedienelements antippen
  for _ in 1 2 3 4 5; do
    b=$(ui | grep -oP "(text|content-desc)=\"$1\"[^>]*bounds=\"\[\d+,\d+\]\[\d+,\d+\]\"" | head -1 | grep -oP '\[\d+,\d+\]\[\d+,\d+\]' | tail -1 | tr '][,' '   ')
    [ -n "$b" ] && { set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2; return 0; }
    sleep 2
  done
  echo "NICHT GEFUNDEN: $1" | tee -a "$O/ergebnis.txt"
}
adb shell settings put global hide_error_dialogs 1
adb shell input keyevent 82; sleep 25 # Startlast abwarten
b=$(ui | grep -c "isn't responding"); [ "$b" -gt 0 ] && tap "Wait"
adb logcat -c
adb install "$O"/haushalt-*.apk | tee -a "$O/ergebnis.txt"
adb shell am start -W -n $P/.MainActivity | grep -E 'Status|TotalTime' | tee -a "$O/ergebnis.txt"
sleep 8; shot 1-start
tap "Haushalt"; tap "Von Hand eintragen"; adb shell input text 85; sleep 1; shot 2-eintrag; tap "Speichern"; sleep 1; shot 3-gespeichert
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 5; tap "Haushalt"; shot 4-neustart
adb push "$O/auszug.pdf" /sdcard/Download/auszug.pdf >/dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/auszug.pdf >/dev/null; sleep 2
tap "Kontoauszug einlesen"; sleep 3; shot 5-dateiauswahl; tap "auszug.pdf"; sleep 6; shot 6-gefunden; tap "Übernehmen"; sleep 2; shot 7-uebersicht
adb shell input keyevent 4; sleep 1
if [ -n "$(ls "$O"/alt/*.apk 2>/dev/null)" ]; then
  adb uninstall $P >/dev/null; adb install "$O"/alt/*.apk >/dev/null; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; shot 8-update
  tap "Jetzt aktualisieren"; sleep 10; shot 9-freigabe; adb shell appops set $P REQUEST_INSTALL_PACKAGES allow; adb shell input keyevent 4; sleep 4; shot 10-installer
  tap "(?i)(update|install)"; sleep 12; shot 11-danach
  adb shell dumpsys package $P | grep versionName | tee -a "$O/ergebnis.txt"
fi
adb logcat -d | grep -E 'E AndroidRuntime|chromium.*(CONSOLE|FATAL)|Fatal signal|DEBUG   :|Haushalt|lowmemory|(ActivityManager|ActivityTaskManager|WindowManager).*(haushalt|webview|ANR)' | tail -250 > "$O/log.txt"
true
