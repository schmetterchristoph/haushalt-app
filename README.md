# Haushalt

Android-App für die gemeinsamen Kosten eines Haushalts: Fixkosten und Einzelausgaben, Summen pro Monat und Jahr, Auswertung von Kontoauszügen (PDF, CSV, CAMT) auf dem Handy.

- `app/src/main/assets/www`: Oberfläche und Logik. `core.js` liest Auszüge, erkennt Wiederkehrendes und rechnet.
- `app/src/main/java`: Android-Hülle (Speicher, Dateien, Kamera, Update).
- `npm ci --prefix tools && npm test`: Tests mit erfundenen Kontoauszügen.

Jeder Push auf `main` baut eine APK ohne Signatur. Signiert und als Release `v1.0.<Build>` veröffentlicht wird sie außerhalb, damit der Schlüssel nie im öffentlichen Repository liegt. Die App meldet das neue Release und installiert es per Knopf.

Gemeinsame Daten liegen verschlüsselt (AES-256-GCM) in einem separaten privaten Repository. In diesem Repository stehen keine persönlichen Daten.
