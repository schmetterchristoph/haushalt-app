# Datenschutzerklärung der App „Haushalt“

Stand: 29. Dezember 2026

- **Eingaben und Kontoauszüge** verarbeitet die App nur auf deinem Handy. Ohne Anmeldung bleiben sie auch nur dort gespeichert.
- **Bankkonten (freiwillig):** Wer ein Bankkonto verbindet, lässt die Umsätze über den Dienst Enable Banking Oy (Finnland) abrufen. Dieser Dienst sieht dabei die Kontodaten und Umsätze. Je nach Bank gibst du die Zugangsdaten auf seiner Seite oder auf der Seite der Bank ein, nie in der App. Der Zugangsschlüssel zum Dienst liegt nur auf deinem Handy. Nach der Freigabe leitet eine Seite auf GitHub Pages zurück zur App, GitHub sieht dabei die IP-Adresse und einen einmaligen Code, der ohne den Schlüssel wertlos ist. Es gilt die [Datenschutzerklärung von Enable Banking](https://enablebanking.com/privacy/).
- **Anmeldung mit Mail und PIN (freiwillig):** Wer sich anmeldet, speichert eine Kopie der Einträge, Aufgaben und Bilder bei Google Firebase in Frankfurt. Die App verschlüsselt sie vorher auf dem Handy (AES-256-GCM). Der Schlüssel dazu liegt mit der PIN gesichert ebenfalls dort. Andere Nutzer kommen nicht an die Daten, falsche PINs werden nach fünf Versuchen gebremst. Weil eine PIN kurz ist, könnten Google oder der Betreiber des Firebase-Projekts sie theoretisch durch Ausprobieren herausfinden und die Daten lesen. Die Mail-Adresse wird nicht im Klartext gespeichert, sondern nur als Prüfwert, und die App verschickt keine Mails. Google sieht die IP-Adresse. Es gelten die [Hinweise zum Datenschutz von Firebase](https://firebase.google.com/support/privacy).
- **Kamera:** Fotos zu Aufgaben und Artikeln machst du mit der Kamera-App deines Handys.
- **Bilder zu Aufgaben und Artikeln:** Die App bekommt nur die Bilder, die du auswählst oder aufnimmst. Sie speichert davon eine verkleinerte Kopie auf dem Handy und, wenn du angemeldet bist, verschlüsselt in deinem Konto. Dort bleibt die verschlüsselte Kopie auch, wenn du das Bild in der App löschst.
- **Erinnerungen:** Dein Handy zeigt sie selbst an. Dafür wird nichts übertragen.
- **Einkaufszettel:** Was du kaufst, wertet die App nur auf dem Handy aus, um dir Vorschläge zu machen. Sie fragt dafür nirgends etwas ab. Tippst du einen Artikel an, lädt sie ein passendes Foto von GitHub. Übertragen wird dabei nur der Dateiname eines allgemeinen Fotos, zum Beispiel für Milch.
- **Internet:** Die App nutzt es für gemeinsame Daten und, wenn eingerichtet, für den Abruf von Bankumsätzen. Die Fassung von GitHub fragt dort außerdem nach neuen Versionen, etwa stündlich auch bei geschlossener App. Dabei sieht GitHub wie bei jedem Abruf die IP-Adresse.
- **Keine Werbung, keine Statistik, keine Weitergabe an Dritte.**
- **Löschen:** Beim Deinstallieren der App werden die Daten auf dem Handy gelöscht. Die Daten im Konto bleiben erhalten, damit du dich wieder anmelden kannst. Soll das Konto ganz weg, sag dem Betreiber Bescheid. Gespeicherte Sicherungsdateien löschst du dort, wo du sie abgelegt hast.

Fragen kannst du [hier stellen](https://github.com/schmetterchristoph/haushalt-app/issues). Schreib dort bitte keine persönlichen Daten hinein, die Seite ist öffentlich.
