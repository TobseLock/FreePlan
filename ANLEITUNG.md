# Stundenplan – Anleitung

Für die Schule gibt es dieselbe Anleitung mit Bildern als [Anleitung.pdf](Anleitung.pdf).

## Starten
`Stundenplan.html` auf den Rechner kopieren und doppelklicken. Sie öffnet sich in Edge oder Chrome. Es wird nichts installiert und kein Internet gebraucht.

## Einen Plan anlegen
1. **Lehrkräfte**: Kürzel, Stunden pro Woche (Teilzeit: „halbe Stelle“ oder eigener Wert) und Fächer eintragen. Keine Namen. Über „Arbeitszeiten“ festlegen, wann jemand nicht da ist.
2. **Klassen**: eine oder zwei Klassenlehrkräfte und den Klassenraum zuordnen.
3. **Zeiten**: Beginn und Ende der Stunden eintragen. Die vorbelegten Zeiten sind nur Platzhalter.
4. **Sperrzeiten**: feste freie Tage, Hallenzeiten und Schwimmzeiten eintragen. Das Schwimmbad überall sperren, wo die Schule es nicht nutzen kann.
5. **Unterricht**: „Aus Stundentafel ergänzen“ legt alle Fächer an. Danach Lehrkräfte zuordnen.
   - Doppelbesetzung: zwei Lehrkräfte in derselben Gruppe auswählen. Soll das nur für einen Teil der Stunden gelten, vorher „In zwei Teile aufteilen“.
   - Kopplung (z. B. katholische und evangelische Religion): mehrere Klassen auswählen und eine parallele Gruppe hinzufügen.
   - Förderung, bei der einzelne Kinder aus dem Unterricht geholt werden: „Zusatzförderung“ ankreuzen.
   - Schwimmen: neuen Unterricht mit dem Fach Schwimmen anlegen und die Sportstunden der Klasse entsprechend kürzen.
6. **Prüfung**: Fehler zuerst beheben, dann **Automatisch planen**. Bleibt etwas offen, beweist das nicht, dass es unmöglich ist: länger rechnen lassen oder noch einmal starten.

Die Fragezeichen im Programm erklären jedes Feld beim Überfahren mit der Maus.

## Von Hand ändern
Stunde ziehen oder anklicken und dann das Zielfeld wählen. Grün passt, Gelb verletzt einen Wunsch, Orange eine Pflichtregel, Rot gestrichelt ist belegt, Grau ist nicht möglich. Tasten: `F` fixieren, `Entf` herausnehmen, `Esc` abwählen, `Strg+Z` rückgängig, `Strg+S` speichern.

## Speichern und sichern
- Maßgeblich ist die **Projektdatei**. Bitte in einem Ordner speichern, der regelmäßig gesichert wird.
- Eine Notfallkopie und frühere Stände liegen zusätzlich im Browser dieses Rechners („Projekt …“). Dort lassen sie sich auch löschen.
- Frühere Stände sind nach Projekt getrennt (je 15).
- Neues Halbjahr: oben „Halbjahre verwalten …“ wählen.

## Vor dem Einsatz an der Schule
- Beim ersten Mal einen alten Plan nachbauen und sich noch nicht allein auf das Programm verlassen.
- Jeden Plan vor dem Aushang von einer zweiten Person prüfen lassen.
- Nicht enthalten: Vertretungen, Pausenaufsichten, Fahrt- und Umkleidezeiten, Überschneidungen einzelner Kinder in Fördergruppen.
- Die Projektdatei ist nicht verschlüsselt. Dienstlichen Rechner und geschützten Ordner nutzen, Einsatz mit der oder dem Datenschutzbeauftragten absprechen.
- Findet der Planer keinen Plan mit allen freien Tagen, diese selbst als Sperrzeiten festlegen.

## Für die Entwicklung
Nur mit erfundenen Daten entwickeln. Empfohlen sind Node.js 24 und Chrome. Alle Befehle im Projektordner ausführen.

| Befehl | Zweck |
| --- | --- |
| `npm ci` | einmalig einrichten |
| `npm run dev` | Entwicklungsserver |
| `npm test` | Tests der Logik |
| `npm run build` | baut `Stundenplan.html` |
| `npm run test:e2e` | Tests im Browser (braucht Chrome und vorher einen Build) |
| `npm run anleitung` | baut `Anleitung.pdf` aus `anleitung/anleitung.html` mit frischen Bildern (nach einem Build) |
| `npm run format` | Code einheitlich formatieren |
| `npm run benchmark -- --ms=30000 --seeds=6` | Planer an 16 erfundenen Schulen messen, weitere Optionen in `bench/messen.mjs` |

### Wo was steht

| Ort | Inhalt |
| --- | --- |
| `src/core/types.ts`, `modell.ts` | Datenmodell, Nachschlagen und Zählen |
| `src/core/aenderungen.ts` | Umbauten am Plan: aufräumen, aufteilen, kopieren, aus Stundentafel ergänzen |
| `src/core/projektdatei.ts` | Projektdatei schreiben und geprüft einlesen |
| `src/core/vorgaben.ts`, `beispielschule.ts` | Vorbelegung und erfundene Beispielschule |
| `src/core/pruefung.ts`, `vorpruefung.ts` | Prüfung des Stundenplans und der Eingaben, unabhängig vom Planer |
| `src/core/planer.ts`, `planung/`, `mehrfach.ts` | automatische Planung |
| `src/ui/store.ts`, `speicher.ts` | Zustand, Rückgängig, Dateien und lokale Kopien |
| `src/ui/stundenplan/`, `src/ui/seiten/` | Stundenplan und Eingabeseiten |
| `src/stil/` | Gestaltung, Farben stehen oben in `grund.css` |

Kurze Namen im Code: `p` ist immer ein Plan, `u` ein Unterricht, `k`, `l` und `r` stehen für Klasse, Lehrkraft und Raum.

### Wie die automatische Planung arbeitet

Simuliertes Abkühlen mit Tauschketten (`planung/suche.ts`): Ein verschobener Block stößt bis zu neun weitere an, die gegenläufig rücken. Am Ende setzt eine begrenzte Umverteilung (`planung/umverteilung.ts`) noch offene Blöcke, indem mehrere andere gemeinsam ausweichen. Die Rangfolge ist immer: nichts doppelt oder offen, dann Pflichtregeln, dann Wünsche. Je nach Rechner laufen ein bis drei Planungen gleichzeitig (`mehrfach.ts`), das beste Ergebnis zählt. Wie gut ein Plan ist, berechnet allein `bewerte` in `planer.ts` am fertigen Plan. Programm und Benchmark benutzen dieselbe Funktion.

Die Grundidee der Umverteilung ist aus der veröffentlichten Verfahrensbeschreibung von FET (L. Lalescu) bekannt. Der Code ist eigenständig geschrieben, es wurde kein fremder Quelltext übernommen.
