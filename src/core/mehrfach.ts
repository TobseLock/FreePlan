import type { Plan, Platz } from './types';
import { besserAls, istMakellos, type Ergebnis, type Fortschritt, type Guete, type Optionen } from './planer';

/** Was der Worker schickt */
export type Nachricht =
  { typ: 'fortschritt'; fortschritt: Fortschritt } | { typ: 'fertig'; ergebnis: Ergebnis } | { typ: 'fehler'; text: string };
/** Ein Rechenlauf im Hintergrund, im Browser ein Worker */
export interface Arbeiter {
  onmessage: ((e: MessageEvent<Nachricht>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage(auftrag: { plan: Plan; optionen: Optionen }): void;
  terminate(): void;
}
export interface Rueckmeldung {
  fortschritt(f: Fortschritt): void;
  fertig(plaetze: Platz[]): void;
  fehler(text: string): void;
}
interface Lauf {
  arbeiter: Arbeiter;
  anteil: number;
  laeuft: boolean;
}

const LAEUFE_MAX = 3;
/** Abstand der Startwerte, damit jeder Lauf andere Zufallszahlen bekommt */
const STARTWERT_ABSTAND = 7919;

/** Auf schwachen Rechnern ein Lauf, sonst zwei oder drei. Mindestens die Hälfte der Kerne bleibt frei. */
export const anzahlLaeufe = (kerne = 1) => Math.min(LAEUFE_MAX, Math.max(1, Math.floor(kerne / 2)));

/**
 * Plant gleichzeitig mit verschiedenen Startwerten und nimmt das beste Ergebnis. Fällt ein Lauf aus, zählen die übrigen.
 * Gibt eine Funktion zum Abbrechen zurück. Danach kommt keine Rückmeldung mehr.
 */
export function planeMehrfach(
  neuerArbeiter: () => Arbeiter,
  anzahl: number,
  plan: Plan,
  optionen: Optionen,
  melde: Rueckmeldung,
): () => void {
  const laeufe: Lauf[] = [];
  let beendet = false;
  let fehlertext = '';
  let bestes: Ergebnis | null = null;
  let zwischenstand: { fortschritt: Fortschritt; guete: Guete } | null = null;

  const beende = () => {
    beendet = true;
    for (const lauf of laeufe) lauf.arbeiter.terminate();
  };
  const schliesseAb = (lauf: Lauf) => {
    lauf.laeuft = false;
    lauf.arbeiter.terminate();
    const makellos = bestes && istMakellos(bestes.guete);
    if (!makellos && laeufe.some(x => x.laeuft)) return;
    beende();
    if (bestes) melde.fertig(bestes.plaetze);
    else melde.fehler(fehlertext);
  };
  const meldeFortschritt = (lauf: Lauf, fortschritt: Fortschritt) => {
    lauf.anteil = fortschritt.anteil;
    const guete: Guete = [fortschritt.hart, fortschritt.pflicht, fortschritt.wunsch];
    const besser = !zwischenstand || besserAls(guete, zwischenstand.guete);
    if (besser) zwischenstand = { fortschritt, guete };
    const anteil = Math.min(...laeufe.filter(x => x.laeuft).map(x => x.anteil));
    melde.fortschritt({ ...zwischenstand!.fortschritt, anteil, plaetze: besser ? fortschritt.plaetze : null });
  };
  const empfange = (lauf: Lauf, nachricht: Nachricht) => {
    if (beendet || !lauf.laeuft) return;
    if (nachricht.typ === 'fortschritt') return meldeFortschritt(lauf, nachricht.fortschritt);
    if (nachricht.typ === 'fehler') fehlertext = nachricht.text;
    else if (!bestes || besserAls(nachricht.ergebnis.guete, bestes.guete)) bestes = nachricht.ergebnis;
    schliesseAb(lauf);
  };

  for (let i = 0; i < anzahl; i++) {
    try {
      const lauf: Lauf = { arbeiter: neuerArbeiter(), anteil: 0, laeuft: true };
      lauf.arbeiter.onmessage = e => empfange(lauf, e.data);
      lauf.arbeiter.onerror = () =>
        empfange(lauf, { typ: 'fehler', text: fehlertext || 'Der Planer konnte in diesem Browser nicht gestartet werden.' });
      laeufe.push(lauf);
    } catch (e) {
      fehlertext = String(e);
    }
  }
  if (!laeufe.length) melde.fehler(fehlertext);
  laeufe.forEach((lauf, i) =>
    lauf.arbeiter.postMessage({ plan, optionen: { ...optionen, seed: ((optionen.seed ?? 1) + i * STARTWERT_ABSTAND) >>> 0 } }),
  );
  return beende;
}
