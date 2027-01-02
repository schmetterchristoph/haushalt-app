#!/bin/bash
# Installiert die alte Testfassung wie aus dem Browser und aktualisiert sie über den Knopf in der App.
O=$1; A=$2; P=de.schmetter.haushalt
say() { echo "$*" | tee -a "$O/ergebnis.txt"; }
shot() { adb exec-out screencap -p > "$O/$1.png"; }
ui() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
tap() { # Text eines Bedienelements antippen, $2 = Versuche
  for _ in $(seq "${2:-6}"); do
    b=$(ui | sed 's/<node/\n<node/g' | grep -v 'class="android.webkit.WebView"' | grep -oP "(text|content-desc)=\"($1)\"[^>]*bounds=\"\[\d+,\d+\]\[\d+,\d+\]\"" | head -1 | grep -oP '\[\d+,\d+\]\[\d+,\d+\]' | tail -1 | tr '][,' '   ')
    [ -n "$b" ] && { set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2; return 0; }
    sleep 2
  done
  say "nicht gefunden: $1"; return 1
}
version() { adb shell dumpsys package $P | grep -m1 versionName | tr -d ' \r'; }
adb shell settings put global hide_error_dialogs 1
adb shell input keyevent 82; sleep 25
adb logcat -c
adb install -i com.android.chrome "$O/$A.apk"
adb shell am start -W -n $P/.MainActivity >/dev/null
# Der Emulator erneuert nach dem ersten Start die Play-Dienste und beendet dabei Apps mit WebView. Abwarten, dann neu öffnen.
sleep 60; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8
tap "Haushalt"; tap "Von Hand eintragen"; adb shell input text 85; sleep 1; tap "Speichern"; sleep 1; shot 1-alt
say "vorher $(version)"
if [ "$A" = 1 ]; then # Meldung über die neue Version: Prüfung von Hand anstoßen, sonst käme sie erst in einer Stunde
  adb shell input keyevent 3; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; sleep 2
  note() { adb shell dumpsys notification --noredact | grep -c "android.title=String (Update 1.0.2 ist da)"; }
  for n in 1 2; do adb shell cmd jobscheduler run -f $P 7 | tee -a "$O/ergebnis.txt"; sleep 12; say "Meldungen nach Prüfung $n: $(note)"; done
  adb shell cmd statusbar expand-notifications; sleep 2; shot 1b-meldung; tap "Update 1.0.2 ist da"; sleep 6; shot 1c-geoeffnet; say "Meldungen nach dem Antippen: $(note)"
  tap "Haushalt"
fi
if [ "$A" = web ] || [ "$A" = falsch ] || [ "$A" = kaputt ]; then # nur die Oberfläche, ohne neue APK
  pid=$(adb shell pidof $P | tr -d '\r'); want=1.0.3; [ "$A" = web ] || want=1.0.1
  tap "Jetzt aktualisieren"; shot 2-direkt; sleep 25; shot 3-danach
  [ "$pid" = "$(adb shell pidof $P | tr -d '\r')" ] && say "App blieb offen"
  ui > "$O/ui.xml"; [ "$A" = falsch ] && { grep -q "Signatur" "$O/ui.xml" && say "Falsche Signatur abgelehnt" || say "KEINE ABLEHNUNG"; }
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 12; shot 4-neustart
  tap "Haushalt"; ok="EINTRAG FEHLT"; for _ in 1 2 3 4 5; do ui | grep -q Lebensmittel && { ok="Eintrag erhalten"; break; }; sleep 2; done; say "$ok"
  tap "Mehr"; sleep 2; for _ in 1 2 3 4; do ui > "$O/ui.xml"; grep -q "Version 1.0" "$O/ui.xml" && break; adb shell input swipe 500 1700 500 500; sleep 2; done; shot 5-mehr
  got=$(grep -oE "Version 1\.0\.[0-9]+" "$O/ui.xml" | head -1); say "Oberfläche: $got, erwartet $want"
  adb logcat -d | grep -E 'Haushalt|E AndroidRuntime|chromium.*CONSOLE' | tail -80 > "$O/log.txt"
  [ "$got" = "Version $want" ] && [ "$ok" = "Eintrag erhalten" ]; exit
fi
tap "Jetzt aktualisieren"; sleep 3; shot 2-erlaubnis
tap "Allow from this source"; sleep 2; shot 3-erlaubt
adb shell input keyevent 4; sleep 4; shot 4-zurueck
for i in $(seq 20); do [ "$(version)" = versionName=1.0.2 ] && break; [ $i = 3 ] && shot 5-laeuft; sleep 1; done
say "nach Erlaubnis und Zurück: $(version)"
if [ "$(version)" != versionName=1.0.2 ]; then
  shot 6-dialog
  tap "Update|UPDATE|Install|INSTALL" 2 && say "Dialog bestätigt"; sleep 8; say "nach Dialog: $(version)"
fi
shot 7-danach; say "vorne: $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -d '\r')"
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; tap "Haushalt"; shot 8-neu-geoeffnet
ok="EINTRAG FEHLT"; for _ in 1 2 3 4 5; do ui | grep -q Lebensmittel && { ok="Eintrag erhalten"; break; }; sleep 2; done; say "$ok"
adb logcat -d | grep -E 'Haushalt|E AndroidRuntime|PackageInstaller|Background activity|(ActivityTaskManager|ActivityManager).*haushalt' | tail -150 > "$O/log.txt"
[ "$(version)" = versionName=1.0.2 ]
