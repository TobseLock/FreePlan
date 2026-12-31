/** Kleines Bild einer Schulwoche. Beim Planen füllt es sich mit dem Fortschritt. */
const TAGE = 5;
const STUNDEN = 6;
/** Farben der Fächer in einer erfundenen Woche, Stunde für Stunde. Leer: frei */
const WOCHE = [
  'D',
  'M',
  'D',
  'M',
  'D',
  'M',
  'D',
  'M',
  'D',
  'M',
  'S',
  'E',
  'K',
  'S',
  'E',
  'P',
  'S',
  'K',
  'E',
  'P',
  'R',
  'P',
  'M',
  'K',
  'R',
  '',
  'R',
  '',
  'S',
  '',
];
/** Reihenfolge, in der sich die Felder füllen: durcheinander, so wie beim Planen von Hand */
const REIHENFOLGE = WOCHE.map((_, i) => (i * 11 + 4) % (TAGE * STUNDEN));

export function Wochenbild({ anteil = 1 }: { anteil?: number }) {
  return (
    <div class="wochenbild" aria-hidden="true">
      {['Mo', 'Di', 'Mi', 'Do', 'Fr'].map(tag => (
        <b key={tag}>{tag}</b>
      ))}
      {WOCHE.map((fach, i) => (
        <i key={i} class={fach && REIHENFOLGE[i] < anteil * TAGE * STUNDEN ? 'fach-' + fach : ''} />
      ))}
    </div>
  );
}
