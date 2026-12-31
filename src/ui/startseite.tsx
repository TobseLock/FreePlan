import { beispielProjekt } from '../core/beispielschule';
import { neuesProjekt } from '../core/vorgaben';
import { lade, oeffnen } from './store';
import { Wochenbild } from './wochenbild';

export function Startseite() {
  return (
    <div class="startseite">
      <section>
        <h1>Stundenplan für die Grundschule</h1>
        <p>Trag ein, wer was unterrichtet. Den Plan baut das Programm, und du kannst danach alles von Hand verschieben.</p>
        <button class="haupt" onClick={() => lade(neuesProjekt(), { geaendert: true })}>
          Neuen Stundenplan beginnen
        </button>
        <small>Mit 11 Klassen, Fächern und NRW-Stundentafel vorbelegt</small>
        <button onClick={oeffnen}>Projektdatei öffnen</button>
        <button onClick={() => lade(beispielProjekt())}>Beispielschule ansehen</button>
        <small>Erfundene Daten zum Ausprobieren</small>
        <p class="datenschutz">
          Alle Daten bleiben auf diesem Rechner. Bitte Lehrkräfte nur als Kürzel und keine Daten von Kindern eintragen.
        </p>
      </section>
      <Wochenbild />
    </div>
  );
}
