# An FreePlan mitarbeiten

Für Fehler und Vorschläge gibt es [Vorlagen](https://github.com/TobseLock/FreePlan/issues/new/choose). Sicherheitsprobleme bitte [vertraulich melden](SECURITY.md).

## Mit Testdaten arbeiten

Nutze die Beispielschule oder selbst erfundene Kürzel. Echte Projektdateien, Screenshots, Ausdrucke und Sicherungen gehören weder ins Repository noch in öffentliche Meldungen. Bewahre Schuldaten außerhalb des Projektordners auf.

Nach dem Klonen kannst du mit `git config --local core.hooksPath .githooks` den mitgelieferten Commit-Check aktivieren. Er erkennt das FreePlan-Format in vorgemerkten JSON- und Textdateien. Prüfe zusätzlich mit `git diff --cached --stat`, was du veröffentlichst. Bilder und PDFs musst du selbst kontrollieren.

## Änderungen prüfen

1. Node.js 24 und Chrome installieren. Im Projektordner `npm ci` und dann `npm run dev` ausführen.
2. Fehler möglichst mit einem kleinen, reproduzierbaren Test abdecken. Für Änderungen am Planer außerdem gleiches Zugbudget und dieselben Startwerte vergleichen. Beispiele stehen in [der technischen Anleitung](ANLEITUNG.md#für-die-entwicklung).
3. `npm run format:check`, `npm test`, `npm run build` und `npm run test:e2e` ausführen. Der Build aktualisiert die mitgelieferte HTML-Datei. Geänderte Fassungen zusammen mit dem Quellcode einchecken.
4. Bei sichtbaren Änderungen die Anleitung überprüfen. `npm run anleitung` erzeugt nach dem Build neue Beispielbilder und die PDF. Wegen der zufälligen Planung können Bilder auch ohne Quellcodeänderung abweichen.

Bitte im Pull Request kurz beschreiben, welcher Schulalltag damit besser abgedeckt ist und wie du getestet hast. Die Anwendung soll offline per Doppelklick funktionieren. Bei Änderungen am Dateiformat ältere Projekte und die Migration testen.
