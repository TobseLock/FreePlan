/**
 * Automatische Planung. Drei Schritte, jeder in einer eigenen Datei unter planung/:
 *  1. suche.ts         simuliertes Abkühlen mit Tauschketten über alle Stundenblöcke
 *  2. umverteilung.ts  setzt, was danach noch offen ist, indem andere gemeinsam ausweichen
 *  3. bereinige()      unabhängige Endkontrolle mit pruefung.ts
 *
 * Rangfolge immer: nichts doppelt oder offen, dann Pflichtregeln, dann Wünsche.
 * Das Ergebnis ist frei von Doppelbelegungen und Sperrzeit-Verstößen. Was nicht passt, bleibt offen und wird erklärt.
 */
import type { Plan, Platz } from './types';
import { gesetzteStunden, neueId, offeneBloecke, unterrichtVon } from './modell';
import { pruefePlatz } from './pruefung';
import { besserAls, istMakellos, OHNE_PLATZ, Planstand, starterlaubnis, type Guete } from './planung/stand';
import { PHASEN, Suche, zufallsfolge, type Fortschritt } from './planung/suche';
import { verteileUm, type Grenzen } from './planung/umverteilung';

export { besserAls, istMakellos, type Fortschritt, type Guete };

export interface Optionen {
  /** Rechenzeit. Die Schlussbereinigung kann bis zu 5 % dazukommen, höchstens aber UMVERTEILEN_MS. */
  ms?: number;
  /** Statt der Zeit: Zahl der Züge. Damit sind Ergebnisse wiederholbar. */
  maxZuege?: number;
  seed?: number;
  /** true: nur offene Stunden ergänzen, alles Gesetzte bleibt liegen */
  nurOffene?: boolean;
  fortschritt?: (f: Fortschritt) => void;
}
export interface Ergebnis {
  plaetze: Platz[];
  offen: { uId: string; laenge: number }[];
  guete: Guete;
  zuege: number;
  ms: number;
}

/** Bis zu diesen Anteilen der Rechenzeit laufen die Phasen. */
const UEBERBLICK_BIS = 0.4;
const REPARATUR_BIS = [0.55, 0.7];
const HERAUSNEHMEN_AB = 0.85;
const VERSUCHE = 400;
const UMVERTEILEN_MS = 1500;
const UMVERTEILEN_ANTEIL = 0.05;

export function plane(p: Plan, o: Optionen = {}): Ergebnis {
  const beginn = performance.now();
  const ms = o.ms ?? 20000;
  const nurOffene = !!o.nurOffene;
  const zufall = zufallsfolge(o.seed ?? 1);
  const grenzen: Grenzen = { versuche: VERSUCHE, ms: Math.min(UMVERTEILEN_MS, ms * UMVERTEILEN_ANTEIL) };

  const stand = new Planstand(p, [
    ...p.plaetze.map(x => vorgabe(p, x, x.fix || nurOffene)),
    ...offenePlaetze(p, p.plaetze).map(x => ({ ...x, zeit: OHNE_PLATZ, fest: false })),
  ]);
  for (const i of stand.beweglich) if (stand.zeiten[i] < 0) stand.zeiten[i] = zufaellig(stand.bloecke[i].starts, zufall);
  stand.berechneAlles();

  const suche = new Suche(stand, zufall, { ms, maxZuege: o.maxZuege ?? Infinity }, o.fortschritt);
  const bereinigt = () => bereinige(p, stand.alsPlaetze(suche.besteZeiten), nurOffene, grenzen);
  const ergebnisse: Platz[][] = [];

  suche.kuehleAb(PHASEN.ueberblick, UEBERBLICK_BIS, suche.perfekt);
  for (const bis of REPARATUR_BIS) {
    if (suche.fehlerfrei()) break;
    suche.zurueckZumBesten();
    suche.kuehleAb(PHASEN.reparatur, bis, suche.fehlerfrei);
  }
  if (!suche.konfliktfrei()) {
    suche.zurueckZumBesten();
    suche.kuehleAb(PHASEN.feinschliff, HERAUSNEHMEN_AB, suche.perfekt);
  }
  if (!suche.konfliktfrei()) {
    // Es passt wohl nicht alles. Überzähliges jetzt schon herausnehmen und mit dem Rest weiterplanen, sonst blieben am Ende
    // Löcher. Früher aufzugeben hat bei engen, aber lösbaren Schulen mehr geschadet als genützt.
    const plaetze = bereinigt();
    const zeitVon = new Map(plaetze.map(x => [x.id, vorgabe(p, x, false).zeit]));
    ergebnisse.push(plaetze);
    stand.setzeZeiten(stand.bloecke.map(b => zeitVon.get(b.id) ?? OHNE_PLATZ));
    suche.beginneHier();
    if (!suche.fehlerfrei()) suche.kuehleAb(PHASEN.reparatur, halbzeit(suche), suche.fehlerfrei);
  }
  for (const bis of [halbzeit(suche), 1]) {
    suche.zurueckZumBesten();
    suche.kuehleAb(PHASEN.feinschliff, bis, suche.perfekt);
  }
  ergebnisse.push(bereinigt());

  const [bestes] = ergebnisse
    .map(plaetze => ({ plaetze, guete: bewerte(p, plaetze) }))
    .sort((a, b) => (besserAls(a.guete, b.guete) ? -1 : 1));
  return {
    ...bestes,
    offen: offenePlaetze(p, bestes.plaetze).map(({ uId, laenge }) => ({ uId, laenge })),
    zuege: suche.zuege,
    ms: performance.now() - beginn,
  };
}

/** Mitte zwischen jetzt und dem Ende der Rechenzeit */
const halbzeit = (suche: Suche) => (suche.anteil() + 1) / 2;
const zufaellig = <T>(liste: T[], zufall: () => number): T => liste[Math.floor(zufall() * liste.length)];
const vorgabe = (p: Plan, x: Platz, fest: boolean) => ({ ...x, zeit: x.tag * p.stunden.length + x.stunde, fest });
/** Neue Kennungen für alle Blöcke, die im Plan noch fehlen */
const offenePlaetze = (p: Plan, plaetze: Platz[]) =>
  p.unterricht.flatMap(u =>
    offeneBloecke({ ...p, plaetze }, u).map(laenge => ({ id: neueId('s'), uId: u.id, laenge, fix: false })),
  );

/**
 * Bewertet einen fertigen Plan. Einzige Stelle, an der die Güte entsteht: Sie zählt die Plätze selbst nach und verlässt sich
 * nicht auf das, was die Suche unterwegs mitgerechnet hat.
 */
export function bewerte(p: Plan, plaetze: Platz[]): Guete {
  const [hart, pflicht, wunsch] = new Planstand(
    p,
    plaetze.map(x => vorgabe(p, x, true)),
  ).kosten;
  const offen = p.unterricht.reduce((summe, u) => summe + u.stunden, 0) - gesetzteStunden({ ...p, plaetze });
  return [hart + offen + gesperrteStunden(p, plaetze), pflicht, wunsch];
}
/** Nur Fixiertes kann in einer Sperrzeit liegen. Der Planer selbst legt dort nichts hin. */
function gesperrteStunden(p: Plan, plaetze: Platz[]): number {
  const leer: Plan = { ...p, plaetze: [] };
  return plaetze.reduce((summe, x) => {
    const hindernisse = pruefePlatz(leer, unterrichtVon(p, x.uId)!, x.tag, x.stunde, x.laenge);
    return summe + hindernisse.filter(k => k.art === 'sperre').length;
  }, 0);
}

/** Macht aus einem Zwischenstand einen gültigen Plan. Auch für „Bisher besten Plan übernehmen“. */
export function bereinigeErgebnis(p: Plan, plaetze: Platz[], nurOffene: boolean, grenzen: Partial<Grenzen> = {}): Platz[] {
  return bereinige(p, plaetze, nurOffene, { versuche: VERSUCHE, ms: UMVERTEILEN_MS, ...grenzen });
}

function bereinige(p: Plan, plaetze: Platz[], nurOffene: boolean, grenzen: Grenzen): Platz[] {
  const vorhanden = new Set(p.plaetze.map(x => x.id));
  const starts = starterlaubnis(p);
  const istFest = (x: Platz) => x.fix || (nurOffene && vorhanden.has(x.id));
  const auswahl = (x: Platz) => starts(x.uId, x.laenge).length;

  const { bleibt, raus } = nimmHeraus(p, plaetze, istFest, auswahl);
  const stand = new Planstand(
    p,
    [
      ...bleibt.map(x => vorgabe(p, x, istFest(x))),
      ...[...raus, ...offenePlaetze(p, plaetze)].map(x => ({ ...x, zeit: OHNE_PLATZ, fest: false })),
    ],
    starts,
  );
  verteileUm(stand, grenzen);
  // Zweite Kontrolle mit der unabhängigen Prüfung: Was ihr nicht standhält, wird lieber offen gelassen.
  return nimmHeraus(p, stand.alsPlaetze(), istFest, auswahl).bleibt;
}

/** Nimmt so lange bewegliche Blöcke heraus, bis nichts mehr kollidiert. Bei Gleichstand weicht, wer mehr Ausweichplätze hat. */
function nimmHeraus(p: Plan, plaetze: Platz[], istFest: (x: Platz) => boolean, auswahl: (x: Platz) => number) {
  const raus: Platz[] = [];
  let bleibt = plaetze.slice();
  for (;;) {
    const jetzt: Plan = { ...p, plaetze: bleibt };
    const [weg] = bleibt
      .filter(x => !istFest(x))
      .map(x => ({ x, konflikte: pruefePlatz(jetzt, unterrichtVon(p, x.uId)!, x.tag, x.stunde, x.laenge, [x.id]).length }))
      .filter(y => y.konflikte)
      .sort((a, b) => b.konflikte - a.konflikte || auswahl(b.x) - auswahl(a.x));
    if (!weg) return { bleibt, raus };
    raus.push(weg.x);
    bleibt = bleibt.filter(x => x !== weg.x);
  }
}
