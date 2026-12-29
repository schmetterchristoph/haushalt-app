#!/bin/bash
# Spielt im Emulator die ToDo-Liste durch: Aufgabe eintragen, Foto aus Kamera und Galerie, Neustart.
O=$1; P=de.schmetter.haushalt
say() { echo "$*" | tee -a "$O/ergebnis.txt"; }
shot() { adb exec-out screencap -p > "$O/$1.png"; }
ui() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
tap() { # Regulärer Ausdruck für Text, Beschreibung oder Kennung, $2 = Versuche
  for _ in $(seq "${2:-5}"); do
    b=$(ui | grep -oP "(text|content-desc|resource-id|class)=\"($1)\"[^>]*bounds=\"\[\d+,\d+\]\[\d+,\d+\]\"" | head -1 | grep -oP '\[\d+,\d+\]\[\d+,\d+\]' | tail -1 | tr '][,' '   ')
    [ -n "$b" ] && { set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2; return 0; }
    sleep 2
  done
  say "nicht gefunden: $1"; return 1
}
pics() { adb shell "run-as $P ls files/pics 2>/dev/null; su 0 ls /data/data/$P/files/pics" 2>/dev/null | grep -c 'jpg'; }
adb root >/dev/null; sleep 3; adb wait-for-device
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20; adb logcat -c
adb install "$O/app.apk"
# Nach dem ersten Start erneuert der Emulator die Play-Dienste und beendet dabei Apps mit WebView. Erst danach geht es los.
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 60
adb shell pidof $P >/dev/null || say "App wurde beendet"; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; shot 1-start
tap "ToDo"; tap "d-title|Neue Aufgabe|android.widget.EditText"; adb shell input text "Regal"; sleep 1; shot 2-eintragen; adb shell input keyevent 66; sleep 1; adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1
ui | grep -q 'ToDo' && ui | grep -q "Priorit" || tap "ToDo"
shot 3-liste
tap "Regal(?! erledigt)[^\"]*"; sleep 1; shot 14-kopf; adb shell input swipe 540 1900 540 300 300; sleep 1; adb shell input swipe 540 1900 540 300 300; sleep 1; shot 4-detail
tap "Kamera"; sleep 3; shot 5-freigabe; tap "(?i)(while using the app|allow|only this time)" 2; sleep 6; shot 6-kamera
for _ in 1 2 3; do tap "(?i)(next|got it|deny|skip|don.t allow|while using the app)" 1; done; shot 7-kamera
tap "[^\"]*shutter[^\"]*|(?i)take photo|(?i)shutter" 3 || adb shell input keyevent 27; sleep 6; shot 8-foto
tap "[^\"]*done_button|(?i)done|(?i)ok" 3; sleep 6; shot 9-eingefuegt; say "Bilder nach Kamera: $(pics)"
adb push "$O/1-start.png" /sdcard/Pictures/a.png >/dev/null; adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/a.png >/dev/null; sleep 3
tap "Galerie"; sleep 5; shot 10-auswahl
tap "(?i)(photo taken[^\"]*|[^\"]*icon_thumbnail|a.png)" 3; sleep 1; shot 11-gewaehlt; tap "(?i)(add|done|select|open|hinzufügen)[^\"]*" 2; sleep 7; shot 12-eingefuegt; say "Bilder nach Galerie: $(pics)"
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; tap "ToDo"; sleep 2; shot 13-neustart
ui | grep -q Regal && say "Aufgabe erhalten" || say "AUFGABE FEHLT"
adb logcat -d | grep -E 'Haushalt|E AndroidRuntime|chromium.*CONSOLE|Fatal signal|(ActivityManager|WindowManager).*(haushalt|ANR)' | tail -150 > "$O/log.txt"
true
