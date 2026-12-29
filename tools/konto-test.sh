#!/bin/bash
# Prüft auf echtem Android mit einem Testkonto in der echten Datenbank: Konto anlegen, App löschen, neu installieren, anmelden, Daten sind da.
O=$1; P=de.schmetter.haushalt; M="test-$2@example.com"
source <(sed -n '/^shot()/,/^}/p' tools/emulator.sh)
feld() { b=$(ui | grep -oP 'class="android.widget.EditText"[^>]*bounds="\[\d+,\d+\]\[\d+,\d+\]"' | sed -n "$1p" | grep -oP '\d+,\d+\]\[\d+,\d+' | tr '][,' '   '); set -- $b "$2"; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2; adb shell input text "$5"; sleep 1; adb shell input keyevent 111; sleep 2; }
start() { adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; }
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20
adb install "$O/app.apk"; adb logcat -c; start; shot 1-start
tap "ToDo"; feld 1 Milch; shot 1b-aufgabe; tap "Aufgabe eintragen"; sleep 1; tap "Zum Startbildschirm"
tap "Anmelden"; feld 1 "$M"; feld 2 482915; shot 2-anmelden; tap "Weiter"; sleep 8; shot 3-neu
feld 1 482915; tap "Konto anlegen"; sleep 8; shot 4-angelegt
adb uninstall $P; adb install "$O/app.apk"; start
tap "Anmelden"; feld 1 "$M"; feld 2 482915; tap "Weiter"; sleep 9; shot 5-wieder-da; tap "ToDo"; sleep 1; shot 6-daten
ui | grep -c "Milch" | sed 's/^/Eintrag nach Neuinstallation: /' | tee -a "$O/ergebnis.txt"
adb shell am force-stop $P; start; shot 7-neustart; adb shell input swipe 500 1800 500 300 300; sleep 1; tap "Einstellungen"; shot 8-einstellungen
adb logcat -d | grep -E 'E AndroidRuntime|CONSOLE|Haushalt' | tail -80 > "$O/log.txt"
true
