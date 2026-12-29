# PDF Studio

PDF-Editor als Web-App (läuft im Browser, auf dem Handy installierbar).

- PDF-Text ändern, Passagen entfernen, Text, Bilder (JPG, PNG, GIF, TIFF) und Unterschriften (auch mit Stift) einfügen
- Seiten löschen, duplizieren, umsortieren, PDFs anhängen
- **Formulare:** vorhandene PDF-Formularfelder werden erkannt und können ausgefüllt werden (Text, Ankreuzfelder, Auswahl, Optionsfelder)
- **Feld +:** eigene Felder in PDFs ohne Felder – in ein Kästchen oder auf eine Linie tippen, die Größe wird automatisch erkannt
- **Ausfüllen:** vergrößert die Seite und springt mit „Weiter ›“ von Feld zu Feld
- Beim Speichern bleiben alle Felder mit Inhalt erhalten und sind später wieder änderbar
- Dokument-Modus wie Word, Word/Excel/OpenOffice/TXT einlesen, Export als Word (.docx)
- Helles und dunkles Design

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Die fertige App (wird über GitHub Pages ausgeliefert) |
| `sw.js`, `manifest.webmanifest` | Installation als App, Offline-Start, „Teilen“-Menü |
| `icon*.png`, `icon.svg`, `apple-touch-icon.png`, `favicon-32.png` | App-Symbole |
| `src/` | Quelltext: `head.html` (Gestaltung), `body.html` (Oberfläche), `app.js` (Programm), `fonts.js` (eingebettete Schriften) |

Nach Änderungen in `src/` mit `sh src/build.sh` die `index.html` neu erzeugen.

## Online-Adresse

Über GitHub Pages: https://burkhard144.github.io/pdf-studio/
