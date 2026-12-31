/** Kleine erfundene Pläne und eine eigenständige Kontrolle für die Tests */
import { gruppenRaum } from '../src/core/modell';
import { GESPERRT } from '../src/core/types';
import type { Lehrkraft, Plan, Platz, Unterricht } from '../src/core/types';
import { leererPlan } from '../src/core/vorgaben';

export const WOCHE = [0, 1, 2, 3, 4];

/** Kleiner Plan: Klassen 1a und 1b, Lehrkräfte A und B, alle Regeln aus */
export function klein(): Plan {
  const p = leererPlan();
  p.klassen = p.klassen.slice(0, 2);
  for (const regel of Object.values(p.regeln)) regel.modus = 'aus';
  p.lehrer = ['A', 'B'].map((id): Lehrkraft => ({
    id,
    kuerzel: id,
    rolle: 'KL',
    deputat: 40,
    anrechnung: 0,
    freieTage: 0,
    maxTag: 12,
    faecher: [],
  }));
  return p;
}
/** Unterricht mit einer Gruppe. Klassen und Fach ohne Vorsatz, also „1a“ und „d“ */
export const u = (
  id: string,
  klassen: string[],
  fach: string,
  lehrerIds: string[],
  stunden: number,
  mehr: Partial<Unterricht> = {},
): Unterricht => ({
  id,
  klassenIds: klassen.map(k => 'k-' + k),
  gruppen: [{ fachId: 'f-' + fach, lehrerIds, raumId: null }],
  stunden,
  doppel: 0,
  zusatz: false,
  ...mehr,
});
export const platz = (uId: string, tag: number, stunde: number, laenge = 1, fix = false): Platz => ({
  id: `p-${uId}-${tag}-${stunde}`,
  uId,
  tag,
  stunde,
  laenge,
  fix,
});

/** Sperrt alles außer den genannten Zeiten („Tag-Stunde“). */
export function nurFrei(p: Plan, schluessel: string, frei: string[], wert = GESPERRT) {
  const felder = (p.sperren[schluessel] ??= {});
  for (const tag of WOCHE) {
    for (let stunde = 0; stunde < p.stunden.length; stunde++)
      if (!frei.includes(`${tag}-${stunde}`)) felder[`${tag}-${stunde}`] = wert;
  }
}
/** Wiederholbare Zufallszahlen: liefert ganze Zahlen von 0 bis unter `n` */
export function zufallszahlen(startwert: number) {
  const M = 2 ** 31;
  let x = startwert;
  return (n: number) => {
    x = (x * 1103515245 + 12345) % M;
    return Math.floor((x / M) * n);
  };
}

/** Doppelbelegungen, Sperrzeiten und Zusatzförderung ohne Unterricht. Nutzt die Prüfung der App bewusst nicht. */
export function harteVerstoesse(p: Plan, plaetze: Platz[] = p.plaetze): string[] {
  const verstoesse: string[] = [];
  /** „wer@Tag-Stunde“ → wie oft gleichzeitig belegt */
  const belegt = new Map<string, number>();
  const jedeStunde = plaetze.flatMap(x =>
    Array.from({ length: x.laenge }, (_, i) => ({
      unterricht: p.unterricht.find(y => y.id === x.uId)!,
      stunde: x.stunde + i,
      zeit: `${x.tag}-${x.stunde + i}`,
    })),
  );

  for (const { unterricht, stunde, zeit } of jedeStunde) {
    if (stunde >= p.stunden.length) verstoesse.push('außerhalb');
    const wer = [
      ...(unterricht.zusatz ? [] : unterricht.klassenIds.map(id => 'k:' + id)),
      ...unterricht.gruppen.flatMap(g => g.lehrerIds.map(id => 'l:' + id)),
      ...unterricht.gruppen.flatMap((_, i) => {
        const raum = gruppenRaum(p, unterricht, i);
        return raum ? 'r:' + raum : [];
      }),
    ];
    for (const w of wer) belegt.set(`${w}@${zeit}`, (belegt.get(`${w}@${zeit}`) ?? 0) + 1);
  }
  for (const { unterricht, zeit } of jedeStunde) {
    if (unterricht.zusatz && unterricht.klassenIds.some(id => !belegt.has(`k:${id}@${zeit}`)))
      verstoesse.push('Zusatz ohne Unterricht');
  }
  for (const [schluessel, anzahl] of belegt) {
    const [wer, zeit] = schluessel.split('@');
    const erlaubt = p.raeume.find(r => 'r:' + r.id === wer)?.kapazitaet ?? 1;
    if (anzahl > erlaubt) verstoesse.push('doppelt ' + schluessel);
    if (p.sperren[wer]?.[zeit] === GESPERRT) verstoesse.push('gesperrt ' + schluessel);
  }
  return verstoesse;
}
