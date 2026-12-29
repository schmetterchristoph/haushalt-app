#!/bin/bash
# Prüft im Emulator Erinnerung (auch bei beendeter App), Unterpunkte und die Sicherung mit Bildern.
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
ms() { adb shell date +%s | tr -d '\r'; }
adb install "$O/app.apk"; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8
tap "ToDo"; tap "d-title|Neue Aufgabe|android.widget.EditText"; adb shell input text "Regal"; adb shell input keyevent 66; sleep 1; adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1
ui | grep -q "Priorit" || tap "ToDo"
tap "Regal(?! erledigt)[^\"]*"; tap "s-new|Unterpunkt hinzuf[^\"]*"; for w in Bretter Kisten; do adb shell input text $w; adb shell input keyevent 66; sleep 1; done; shot 1-unterpunkte
adb shell input keyevent 4; sleep 1; tap "Bretter"; shot 2-abgehakt
adb shell input swipe 540 1900 540 700 300; sleep 1; tap "Morgen"; sleep 2; shot 3-freigabe; tap "(?i)allow" 2; sleep 1; shot 4-erinnerung
ui | grep -q "noch keine Benachrichtigungen" && say "HINWEIS STEHT NOCH DA"
adb shell dumpsys alarm | grep -A3 "$P" | grep -E 'RTC_WAKEUP|origWhen|type=' | head -3 | tee -a "$O/ergebnis.txt"
# Bild direkt aus der Galerie, danach Sicherung
adb exec-out screencap -p > "$O/a.png"; adb push "$O/a.png" /sdcard/Pictures/a.png >/dev/null; adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/a.png >/dev/null; sleep 3
adb shell input swipe 540 1900 540 300 300; sleep 1; adb shell input swipe 540 1900 540 300 300; sleep 1
tap "Galerie"; sleep 5; tap "(?i)(photo taken[^\"]*|[^\"]*icon_thumbnail|a.png|[^\"]*:id/thumbnail)" 3; tap "(?i)(add|done|select|open)[^\"]*" 2; sleep 6; shot 5-bild; say "Bilder: $(pics)"
# Mit beendeter App auf morgen, 9:05 Uhr vorstellen
adb shell input keyevent 3; sleep 2; adb shell am kill $P; sleep 1; say "Prozess: [$(adb shell pidof $P)]"
adb shell settings put global auto_time 0; t=$(( $(date -u -d "$(adb shell date -u +%F | tr -d '\r') +1 day 09:05" +%s) )); adb shell cmd alarm set-time ${t}000; sleep 15; say "Uhr: $(adb shell date | tr -d '\r')"
adb shell dumpsys notification --noredact | grep -E "android.title=|android.text=" | grep -iE "regal|fällig" | sort -u | tee -a "$O/ergebnis.txt"
adb shell cmd statusbar expand-notifications; sleep 3; shot 6-nachricht; tap "Regal"; sleep 6; shot 7-angetippt
ui | grep -q "Regal" && ui | grep -q "Notizen\|Unterpunkte" && say "Antippen öffnet die Aufgabe" || say "ANTIPPEN ÖFFNET NICHT"
# Sicherung speichern, App leeren, Sicherung laden
adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1; tap "Einstellungen"; adb shell input swipe 540 1900 540 300 300; sleep 1; adb shell input swipe 540 1900 540 300 300; sleep 1; shot 8-einstellungen
tap "Sicherung speichern"; sleep 4; shot 9-speichern; tap "(?i)save"; sleep 5; shot 10-gespeichert
F=$(adb shell "ls /sdcard/Download/*.json /sdcard/Documents/*.json 2>/dev/null" | head -1 | tr -d '\r'); say "Datei: $F"; adb pull "$F" "$O/sicherung.json" >/dev/null
python3 -c 'import json,sys,base64; j=json.load(open(sys.argv[1])); print("Sicherung:",len(j["recs"]),"Einträge,",[base64.b64decode(v)[:3].hex() for v in j["pics"].values()])' "$O/sicherung.json" | tee -a "$O/ergebnis.txt"
adb shell pm clear $P >/dev/null; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; tap "Einstellungen"; adb shell input swipe 540 1900 540 300 300; sleep 1; adb shell input swipe 540 1900 540 300 300; sleep 1
tap "Sicherung laden"; sleep 4; shot 11-laden; tap "haushalt-[^\"]*json" 3; sleep 5; shot 12-geladen; say "Bilder nach Laden: $(pics)"
adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1; tap "ToDo"; sleep 2; shot 13-liste
rm -f "$O/a.png"; adb logcat -d | grep -E ' Haushalt|E AndroidRuntime|chromium.*CONSOLE|Fatal signal' | tail -150 > "$O/log.txt"
true
