#!/bin/bash
# Prüft auf echtem Android: Einkaufszettel öffnen, Artikel eintippen, Menge, Löschen, Woche, Neustart. Markt wählen. Preise darf es nicht geben.
O=$1; P=de.schmetter.haushalt
source <(sed -n '/^shot()/,/^}/p' tools/emulator.sh)
adb root >/dev/null; sleep 3; adb wait-for-device
adb shell settings put global hide_error_dialogs 1; adb shell input keyevent 82; sleep 20
adb install "$O/app.apk"
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 60; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6
# Der Startbildschirm des Emulators meldet sich manchmal mit "isn't responding" und verdeckt die App.
for _ in 1 2 3 4; do ui | grep -q "t responding" || break; tap "Wait"; sleep 10; done
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 4
adb logcat -c; shot 1-start
tap "Einkaufszettel"; shot 2-leer
tap "Artikel|android.widget.EditText"; adb shell input text "Butter"; sleep 5; shot 3-tippen; adb shell input keyevent 66; sleep 2
adb shell input text "Milch"; sleep 1; adb shell input keyevent 66; sleep 6; shot 4-liste
adb shell input keyevent 4; sleep 2; shot 5-liste; tap "Butter(?! abhaken)[^\"]*"; sleep 3; shot 6-artikel
tap "Fertig"; sleep 1
adb shell input keyevent 4; sleep 1; ui | grep -q "Eintragen" || tap "Einkaufszettel"
# Das Menü steht direkt links neben dem Plus-Knopf.
ui > "$O/menue.xml"; b=$(grep -oP '(text|content-desc)="Eintragen"[^>]*bounds="\[\d+,\d+\]\[\d+,\d+\]"' "$O/menue.xml" | head -1 | grep -oP '\d+,\d+\]\[\d+,\d+' | tr '][,' '   '); set -- $b
X=$1; Y=$((($2 + $4) / 2)); adb shell input tap $((X - 130)) $Y; sleep 3; shot 6a0-markt; tap "Rossmann"; shot 6a1-markt
tap "Artikel|android.widget.EditText"; adb shell input text "Mehl%s1050"; sleep 5; shot 6a-mehl; adb shell input keyevent 66; sleep 2; adb shell input keyevent 4; sleep 2; shot 6b-liste
b=$(ui | grep -oP '(text|content-desc)="Mehl 1050(?! abhaken)[^"]*"[^>]*bounds="\[\d+,\d+\]\[\d+,\d+\]"' | head -1 | grep -oP '\d+,\d+\]\[\d+,\d+' | tr '][,' '   '); set -- $b
adb shell input swipe $((($1 + $3) / 2)) $((($2 + $4) / 2)) $((($1 + $3) / 2)) $((($2 + $4) / 2)) 1200; sleep 2; shot 6c-halten; tap "Mehl 1050 löschen"; sleep 2; shot 6d-geloescht
echo "Mehl nach dem Löschen: $(ui | grep -c 'Mehl 1050')" | tee "$O/halten.txt"
adb shell input tap $(($X - 130)) $Y; sleep 3; tap "Rossmann"; tap "Artikel|android.widget.EditText"; adb shell input text "Zahnpasta"; sleep 3; adb shell input keyevent 66; sleep 2; adb shell input keyevent 4; sleep 2; shot 6d2-rossmann
tap "Woche"; sleep 1; shot 6e-woche
tap "Zettel"; tap "Menge Butter"; sleep 1; tap "Mehr"; tap "Mehr"; shot 6f-menge; tap "Fertig"; sleep 1; shot 6g-menge
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 6; shot 7-neustart; tap "Einkaufszettel"; sleep 3; shot 8-wieder
ui > "$O/u.xml"; grep -oP '(text|content-desc)="[^"]*(Butter|Milch|Rossmann|Aldi|Zahnpasta)[^"]*"' "$O/u.xml" | tee -a "$O/ergebnis.txt"; echo "Preise: $(grep -cE '€|Preis' "$O/u.xml")" | tee -a "$O/ergebnis.txt"; rm "$O/u.xml"
adb logcat -d | grep -E 'Haushalt|E AndroidRuntime|CONSOLE' | tail -80 > "$O/log.txt"
true
