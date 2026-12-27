# Haushalt

Android-App für die gemeinsamen Kosten eines Haushalts: Fixkosten und Einzelausgaben, Summen pro Monat und Jahr, Auswertung von Kontoauszügen (PDF, CSV, CAMT) auf dem Handy.

- `app/src/main/assets/www`: Oberfläche und Logik. `core.js` liest Auszüge, erkennt Wiederkehrendes und rechnet.
- `app/src/main/java`: Android-Hülle (Speicher, Dateien, Kamera, Update).
- `npm ci --prefix tools && npm test`: Tests mit erfundenen Kontoauszügen.

## Veröffentlichen

1. Ein Push auf `main` testet, baut eine APK ohne Signatur und legt sie im Zweig `build` ab.
2. `SIGNATUR=<Ordner mit signatur.jks und signatur-passwort.txt> tools/publish.sh "Was ist neu"` signiert sie und legt sie mit `version.json` im Zweig `apk` ab.
3. Die App liest `version.json`, zeigt das Update an und installiert es per Knopf.

Der Signierschlüssel liegt nie in diesem öffentlichen Repository. Geht er verloren, lassen sich installierte Apps nicht mehr aktualisieren.

Gemeinsame Daten liegen verschlüsselt (AES-256-GCM) in einem separaten privaten Repository. In diesem Repository stehen keine persönlichen Daten.
