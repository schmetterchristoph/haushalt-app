# Haushalt

Android-App mit drei Bereichen: einer gemeinsamen ToDo-Liste, einem Einkaufszettel und den gemeinsamen Kosten eines Haushalts: Fixkosten und Einzelausgaben, Summen pro Monat und Jahr, Auswertung von Kontoauszügen (PDF, CSV, CAMT) auf dem Handy.

- `app/src/main/assets/www`: Oberfläche und Logik. `core.js` liest Auszüge, erkennt Wiederkehrendes und rechnet.
- `app/src/main/assets/www/todo.js`: ToDo-Liste. Aufgaben liegen im selben Bestand, Bilder als einzelne Dateien.
- `app/src/main/assets/www/bank.js`: Umsätze über Enable Banking. Das Handy erzeugt sein Schlüsselpaar selbst und zeigt nur den öffentlichen Teil als Code. Damit wird unter enablebanking.com/cp ein Zugang angelegt. Der Zweig `seite` (GitHub Pages) enthält `bank.html`, das nach der Freigabe zurück zur App führt, und `zugang.json`, das jedem Schlüssel (Kürzel aus `keyName`) seine Application ID zuordnet.
- `app/src/main/assets/www/einkauf.js`: Einkaufszettel, Gerichte und Wochenplan. `waren.js` rechnet: Mengen, Lernen, Preisvergleich.
- `tools/preise.mjs`: sammelt täglich gemeldete Preise aus [Open Prices](https://prices.openfoodfacts.org) (Open Food Facts, ODbL) in den Zweig `preise`.
- `app/src/main/assets/www/konto.js`: Anmeldung mit Mail und PIN und Ablage in Firestore. Die Regeln stehen in `firebase/firestore.rules` und werden von Hand in der Firebase Console veröffentlicht, geprüft mit `firebase/konto-test.mjs`.
- `app/src/main/java`: Android-Hülle (Speicher, Dateien, Kamera, Update).
- `npm ci --prefix tools && npm test`: Tests mit erfundenen Kontoauszügen.

## Veröffentlichen

1. Ein Push auf `main` testet, baut eine APK ohne Signatur und legt sie im Zweig `build` ab.
2. `SIGNATUR=<Ordner mit signatur.jks und signatur-passwort.txt> tools/publish.sh "Was ist neu"` signiert sie und legt sie mit `version.json` im Zweig `apk` ab.
3. Die App liest `version.json`, zeigt das Update an und installiert es per Knopf.

Hat sich nur `app/src/main/assets/www` geändert, lädt die App bloß die Oberfläche als signierte ZIP-Datei nach und bleibt offen. Ändert sich etwas anderes unter `app` oder am Gradle-Aufbau (Kennung aus `tools/huelle.sh`), kommt eine neue APK. Für die fragt Google Play Protect vor der Installation nach einem Scan. Die APK wird in beiden Fällen veröffentlicht.

### Play Store

Es gibt zwei Fassungen: `github` mit eigenem Update-Knopf und `play` ohne, weil Google Play eigene Updates verbietet. Derselbe Build legt auch `play.aab` im Zweig `build` ab. `SIGNATUR=<Ordner mit upload.jks und upload-passwort.txt> tools/play.sh` signiert es mit dem Upload-Schlüssel. Hochgeladen wird die Datei von Hand in der Play Console.

Google signiert die Play-Fassung mit einem eigenen Schlüssel. Ein Wechsel zwischen den Fassungen geht deshalb nur über Sicherung speichern, deinstallieren, neu installieren, Sicherung laden.

Der Signierschlüssel liegt nie in diesem öffentlichen Repository. Geht er verloren, lassen sich installierte Apps nicht mehr aktualisieren.

Gemeinsame Daten liegen verschlüsselt (AES-256-GCM) bei Google Firebase, je Anmeldung getrennt. In diesem Repository stehen keine persönlichen Daten.
