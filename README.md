# FreePlan – Stundenplanung für Grundschulen

FreePlan erstellt aus Klassen, Lehrkräften, Räumen und Unterricht einen Wochenplan. Du kannst Stunden verschieben, einzelne Termine fixieren und die restliche Woche neu berechnen lassen. Die Anwendung läuft offline in einer einzigen HTML-Datei.

**[FreePlan herunterladen](https://github.com/TobseLock/FreePlan/releases/download/v0.9.0-beta.1/Stundenplan.html)** · [Anleitung mit Bildern](Anleitung.pdf) · [Änderungen](CHANGELOG.md) · [Fehler melden](https://github.com/TobseLock/FreePlan/issues/new/choose)

**Öffentliche Beta 0.9.0-beta.1** · Zum Einstieg empfiehlt sich die erfundene Beispielschule. Vor dem ersten Einsatz einen früheren Stundenplan nachbauen und die Ergebnisse im Kollegium prüfen.

![Stundenplan einer Klasse. Farbige Felder zeigen, wohin die gewählte Stunde passt.](anleitung/bilder/verschieben.jpg)

## Ausprobieren

1. Über den Download oben die Datei `Stundenplan.html` speichern. Alternativ im [Projektordner](Stundenplan.html) auf das Download-Symbol klicken.
2. Die gespeicherte Datei mit Chrome oder Edge öffnen. Es ist kein Konto erforderlich.
3. **Beispielschule ansehen** wählen. Alle Daten darin sind erfunden.

Wie es weitergeht, steht mit Bildern in der [Anleitung als PDF](Anleitung.pdf).

## Was es kann

- **Automatisch planen:** Das Programm baut aus Lehrkräften, Klassen und Unterricht einen Vorschlag. Offene Stunden und verletzte Pflichtregeln werden im Ergebnis aufgelistet.
- **Von Hand ändern:** Stunden mit der Maus verschieben. Farben zeigen vorher, was geht. Einzelne Stunden lassen sich fixieren, Änderungen lassen sich rückgängig machen.
- **Grundschulalltag abbilden:** Klassenlehrkräfte, Teilzeit und freie Tage, Doppelbesetzung, Religion in gemischten Kursen, Förderung, Turnhalle und Schwimmzeiten.
- **Prüfen:** Doppelbelegungen, Sperrzeiten und verletzte Regeln werden angezeigt.
- **Drucken:** Pläne für Klassen, Lehrkräfte, Räume und die ganze Schule, auch in Schwarz-Weiß.

Die Vorlage orientiert sich an der [Stundentafel für Grundschulen in Nordrhein-Westfalen](https://bass.schule.nrw/6181.htm) (Stand der Vorlage 1. August 2025). Fächer, Stundenzahlen, Zeiten und Regeln lassen sich ändern.

## Was es nicht kann

Vertretungen, Pausenaufsichten sowie Fahrt- und Umkleidezeiten beim Schwimmen plant das Programm nicht. Es erkennt auch nicht, ob ein Kind in zwei Fördergruppen gleichzeitig sein müsste. Bitte jeden Plan vor dem Aushang von einer zweiten Person prüfen lassen.

Die Suche ist zeitlich begrenzt. Ein offener Block beweist keine Unlösbarkeit. Bei Teilzeit können feste freie Tage als Sperrzeiten helfen. Falls alle Klassen zur ersten Stunde beginnen müssen, unter „Regeln“ den Unterrichtsbeginn auf „Pflicht“ setzen.

Lokal getestet mit Chrome auf macOS. Den aktuellen Stand der Tests auf Windows, macOS und Linux zeigt [GitHub Actions](https://github.com/TobseLock/FreePlan/actions/workflows/tests.yml).

## Datenschutz

Die heruntergeladene Anwendung arbeitet lokal. Bitte nur Kürzel und keine Kinderdaten eintragen. Im Browserprofil liegen zusätzlich eine Notfallkopie und frühere Stände. Unter „Projekt“ lassen sich diese Kopien löschen. Die Projektdatei ist nicht verschlüsselt und gehört in einen geschützten Ordner. Schulen sollten den Einsatz mit ihrer oder ihrem Datenschutzbeauftragten absprechen.

**Bitte keine echten Projektdateien in Issues oder Pull Requests hochladen.** Zum Nachstellen eines Fehlers eignet sich die Beispielschule.

## Entwicklung

Gebaut mit TypeScript, Preact und Vite. Empfohlen sind Node.js 24 mit npm und ein installiertes Chrome. Hinweise für Beiträge stehen in [CONTRIBUTING.md](CONTRIBUTING.md).

```sh
npm ci             # Abhängigkeiten installieren
npm run dev        # Entwicklungsserver
npm test           # Tests der Logik
npm run build      # baut Stundenplan.html
npm run test:e2e   # Tests im Browser, braucht Chrome und vorher einen Build
```

Aufbau des Codes, weitere Befehle und die Arbeitsweise der automatischen Planung stehen in der [ANLEITUNG.md](ANLEITUNG.md#für-die-entwicklung).

## Inspiration

Die Beschreibung des Tauschverfahrens von [FET](https://lalescu.ro/liviu/fet/) war eine Anregung für die Umverteilung. FreePlan implementiert das Verfahren eigenständig in TypeScript.

## Lizenz

[MIT](LICENSE). Das Programm darf kostenlos genutzt, verändert und weitergegeben werden, ohne Gewähr. `Stundenplan.html` enthält Preact, das ebenfalls unter der MIT-Lizenz steht.
