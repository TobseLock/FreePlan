/**
 * Vergleichsschulen für den Benchmark, alle erfunden.
 *
 *  - Varianten der Beispielschule (11 oder 22 Klassen): Zu jeder gehört ein vollständiger, fehlerfreier Plan (loesungen.json).
 *    Daraus folgt, was gesperrt werden darf, ohne die Lösung zu zerstören. „Lösbar“ ist dort bewiesen.
 *  - Eigenständige Schulen mit anderer Struktur: Ihre Eingaben gehen rechnerisch auf, ein Beweis der Lösbarkeit fehlt.
 */
import { GESPERRT, TAGE } from '../src/core/types';
import type { Lehrkraft, Plan, Platz, Unterricht } from '../src/core/types';
import { beispielProjekt } from '../src/core/beispielschule';
import { leererPlan } from '../src/core/vorgaben';

export type Loesung = [unterrichtId: string, tag: number, stunde: number, laenge: number][];
export interface Fall {
  name: string;
  plan: Plan;
  nurOffene?: boolean;
  /** weniger offene Stunden sind beweisbar unmöglich */
  mindestOffen: number;
}

/** Wiederholbare Zufallszahlen von 0 bis 1 */
function wuerfel(startwert: number) {
  let zustand = startwert;
  return () => {
    zustand = (zustand * 1103515245 + 12345) % 2147483648;
    return zustand / 2147483648;
  };
}

/* ---------- Varianten der Beispielschule ---------- */

export const einfach = (): Plan => beispielProjekt().plaene[0];

/** 22 Klassen: zwei Beispielschulen, deren Fach- und Förderkräfte in beiden Hälften unterrichten. */
export function doppelt(): Plan {
  const eins = einfach();
  const zwei = structuredClone(eins);
  const strich = <T extends string | null>(id: T) => (id === null ? id : id + "'") as T;
  const fachraum = (fachId: string) => eins.faecher.find(f => f.id === fachId)!.raumId;

  for (const k of zwei.klassen)
    Object.assign(k, { id: strich(k.id), name: strich(k.name), leitungIds: k.leitungIds.map(strich), raumId: strich(k.raumId) });
  for (const l of zwei.lehrer) Object.assign(l, { id: strich(l.id), kuerzel: strich(l.kuerzel) });
  for (const r of zwei.raeume) Object.assign(r, { id: strich(r.id), name: strich(r.name) });
  for (const u of zwei.unterricht) {
    u.id = strich(u.id);
    u.klassenIds = u.klassenIds.map(strich);
    for (const g of u.gruppen)
      Object.assign(g, { lehrerIds: g.lehrerIds.map(strich), raumId: strich(g.raumId ?? fachraum(g.fachId)) });
  }

  // Jeden zweiten passenden Unterricht über Kreuz vergeben: gleiche Stundenzahl je Lehrkraft, aber die Hälften hängen zusammen.
  const inBeiden = new Set(['l-Nix', 'l-Lyn', 'l-Qui', 'l-Sol', 'l-Mov']);
  for (let i = 0; i < eins.unterricht.length; i += 2) {
    eins.unterricht[i].gruppen.forEach((g, j) => {
      const h = zwei.unterricht[i].gruppen[j];
      g.lehrerIds.forEach((id, n) => {
        if (inBeiden.has(id)) [g.lehrerIds[n], h.lehrerIds[n]] = [h.lehrerIds[n], id];
      });
    });
  }
  for (const [wer, zeiten] of Object.entries(zwei.sperren)) eins.sperren[strich(wer)] = zeiten;
  eins.klassen.push(...zwei.klassen);
  eins.lehrer.push(...zwei.lehrer);
  eins.raeume.push(...zwei.raeume);
  eins.unterricht.push(...zwei.unterricht);
  return eins;
}

const alsPlaetze = (loesung: Loesung): Platz[] =>
  loesung.map(([uId, tag, stunde, laenge], i) => ({ id: 'x' + i, uId, tag, stunde, laenge, fix: false }));

/** Sperrt jede Zeit, die Lehrkräfte in der Lösung nicht brauchen, mit der angegebenen Wahrscheinlichkeit. */
function verenge(p: Plan, loesung: Loesung, anteil: number, startwert: number): Plan {
  const zufall = wuerfel(startwert);
  const gebraucht = new Set<string>();
  for (const [uId, tag, stunde, laenge] of loesung) {
    for (const g of p.unterricht.find(u => u.id === uId)!.gruppen)
      for (const l of g.lehrerIds) for (let i = 0; i < laenge; i++) gebraucht.add(`${l}@${tag}-${stunde + i}`);
  }
  for (const l of p.lehrer) sperre(p, l.id, (tag, stunde) => !gebraucht.has(`${l.id}@${tag}-${stunde}`) && zufall() < anteil);
  return p;
}

function sperre(p: Plan, lehrerId: string, wann: (tag: number, stunde: number) => boolean, art = 'l') {
  for (let tag = 0; tag < TAGE.length; tag++) {
    for (let stunde = 0; stunde < p.stunden.length; stunde++)
      if (wann(tag, stunde)) (p.sperren[`${art}:${lehrerId}`] ??= {})[`${tag}-${stunde}`] = GESPERRT;
  }
}

function beispielVarianten(loesungen: { einfach: Loesung; doppelt: Loesung }): Fall[] {
  const eng = (anteil: number, startwert: number) => verenge(einfach(), loesungen.einfach, anteil, startwert);
  const auswahl = (anteil: number, startwert: number) => {
    const zufall = wuerfel(startwert);
    return alsPlaetze(loesungen.einfach).filter(() => zufall() < anteil);
  };

  const halbFixiert = eng(0.6, 21);
  halbFixiert.plaetze = auswahl(0.5, 22).map(x => ({ ...x, fix: true }));

  const lueckenhaft = einfach();
  lueckenhaft.plaetze = auswahl(0.7, 23);

  // Einer Fachkraft fehlen drei Stunden: Alles, was sie nicht braucht, ist gesperrt, und drei gebrauchte Einzelstunden dazu.
  const zuViel = eng(1, 24);
  const vonOrb = loesungen.einfach.filter(([uId]) =>
    zuViel.unterricht.find(u => u.id === uId)!.gruppen.some(g => g.lehrerIds.includes('l-Orb')),
  );
  for (const [, tag, stunde] of vonOrb.slice(0, 3)) zuViel.sperren['l:l-Orb'][`${tag}-${stunde}`] = GESPERRT;

  return [
    { name: 'Beispielschule', plan: einfach(), mindestOffen: 0 },
    { name: 'eng 60 %', plan: eng(0.6, 11), mindestOffen: 0 },
    { name: 'eng 80 %', plan: eng(0.8, 12), mindestOffen: 0 },
    { name: 'eng 90 %', plan: eng(0.9, 13), mindestOffen: 0 },
    { name: 'eng, halb fixiert', plan: halbFixiert, mindestOffen: 0 },
    { name: 'nur Offene ergänzen', plan: lueckenhaft, nurOffene: true, mindestOffen: 0 },
    { name: 'unlösbar, 3 zu viel', plan: zuViel, mindestOffen: 3 },
    { name: '22 Klassen', plan: doppelt(), mindestOffen: 0 },
    { name: '22 Klassen, eng 60 %', plan: verenge(doppelt(), loesungen.doppelt, 0.6, 31), mindestOffen: 0 },
    { name: '22 Klassen, eng 80 %', plan: verenge(doppelt(), loesungen.doppelt, 0.8, 32), mindestOffen: 0 },
  ];
}

/* ---------- Eigenständige Schulen ---------- */

interface Bauplan {
  /** Klassen je Jahrgang */
  zuege: number;
  /** Jede Klasse teilen sich zwei Lehrkräfte, die nur an drei Tagen da sind. */
  teilzeit?: boolean;
  /** So viele Deutsch- und so viele Mathestunden je Klasse sind doppelt besetzt. */
  doppelbesetzt?: number;
  /** Förderstunden neben dem Unterricht je Klasse */
  foerderung?: number;
  /** Zeiten, zu denen die Turnhalle frei ist */
  hallenzeiten?: number;
  /** 1. und 2. Klassen haben Kunst, Musik und Sport gemeinsam. */
  gemischt?: boolean;
}

/** Eine Fachkraft je so vielen Klassen, damit niemand überlastet ist */
const KLASSEN_JE_FACHKRAFT = 6;

function baueSchule({ zuege, teilzeit, doppelbesetzt = 0, foerderung = 0, hallenzeiten, gemischt }: Bauplan): Plan {
  const p = leererPlan();
  const halle = p.raeume.find(r => r.id === 'r-halle')!;
  const foerderraum = p.raeume.find(r => r.id === 'r-foe')!;
  const jahrgaenge = [1, 2, 3, 4].flatMap(jahrgang =>
    Array.from({ length: zuege }, (_, i) => ({ jahrgang, name: jahrgang + 'abcd'[i] })),
  );
  p.klassen = jahrgaenge.map(({ jahrgang, name }) => ({ id: 'k-' + name, name, jahrgang, leitungIds: [], raumId: 'r-' + name }));
  p.raeume = [...p.klassen.map(k => ({ id: 'r-' + k.name, name: 'Raum ' + k.name, kapazitaet: 1 })), halle, foerderraum];
  // Große Schulen haben mehr Hallen- und Förderplätze.
  halle.kapazitaet = Math.ceil((p.klassen.length * 3) / 28);
  foerderraum.kapazitaet = Math.max(1, Math.ceil((p.klassen.length * foerderung) / 20));

  const lehrkraft = (kuerzel: string, x: Partial<Lehrkraft> = {}) => {
    const id = 'l-' + kuerzel;
    if (!p.lehrer.some(l => l.id === id))
      p.lehrer.push({ id, kuerzel, rolle: 'FL', deputat: 28, anrechnung: 0, freieTage: 0, maxTag: 6, faecher: [], ...x });
    return id;
  };
  const fachkraft = (fach: string, klasse: number) => lehrkraft(fach + (Math.floor(klasse / KLASSEN_JE_FACHKRAFT) + 1));
  const unterricht = (klassenIds: string[], fach: string, lehrerIds: string[], stunden: number, x: Partial<Unterricht> = {}) => {
    if (stunden > 0)
      p.unterricht.push({
        id: 'u-' + p.unterricht.length,
        klassenIds,
        gruppen: [{ fachId: 'f-' + fach, lehrerIds, raumId: null }],
        stunden,
        doppel: 0,
        zusatz: false,
        ...x,
      });
  };

  p.klassen.forEach((k, i) => {
    const soll = p.tafel.soll[k.jahrgang];
    const a = lehrkraft('A' + k.name, { rolle: 'KL', deputat: teilzeit ? 14 : 28 });
    const b = teilzeit ? lehrkraft('B' + k.name, { rolle: 'KL', deputat: 14 }) : a;
    k.leitungIds = [...new Set([a, b])];
    if (teilzeit) {
      // Beide arbeiten an drei Tagen, einen davon gemeinsam. Welche Tage das sind, wechselt von Klasse zu Klasse.
      const gemeinsam = i % TAGE.length;
      const tage = [1, 2, 3, 4].map(n => (gemeinsam + n) % TAGE.length);
      sperre(p, a, tag => tag === tage[0] || tag === tage[1]);
      sperre(p, b, tag => tag === tage[2] || tag === tage[3]);
    }
    const sonder = doppelbesetzt ? lehrkraft('S' + (Math.floor(i / 4) + 1), { rolle: 'SOP' }) : '';
    unterricht([k.id], 'd', [a], soll['f-d'] - doppelbesetzt);
    unterricht([k.id], 'd', [a, sonder], doppelbesetzt);
    unterricht([k.id], 'm', [b], soll['f-m'] - doppelbesetzt);
    unterricht([k.id], 'm', [b, sonder], doppelbesetzt);
    unterricht([k.id], 'su', [a], soll['f-su']);
    unterricht([k.id], 'e', [fachkraft('E', i)], soll['f-e'] ?? 0);
    unterricht([k.id], 'foe', [lehrkraft('F' + (Math.floor(i / 6) + 1), { rolle: 'SOZ' })], foerderung, {
      zusatz: true,
      gruppen: [{ fachId: 'f-foe', lehrerIds: [lehrkraft('F' + (Math.floor(i / 6) + 1))], raumId: 'r-foe' }],
    });

    // In der gemischten Eingangsstufe bringt die 1. Klasse ihre Partnerklasse mit, die 2. Klasse hat hier nichts Eigenes mehr.
    const partner = gemischt && k.jahrgang === 1 ? [p.klassen[i + zuege].id] : [];
    if (gemischt && k.jahrgang === 2) return;
    const gemeinsameMusik = partner.length ? 1 : soll['f-mu'];
    unterricht([k.id, ...partner], 'ku', [b], 2, { doppel: 1 });
    unterricht([k.id, ...partner], 'mu', [fachkraft('M', i)], gemeinsameMusik);
    unterricht([k.id], 'mu', [fachkraft('M', i)], soll['f-mu'] - gemeinsameMusik);
    unterricht([k.id, ...partner], 'sp', [fachkraft('T', i)], 3);
  });

  // Religion läuft in jedem Jahrgang als zwei gleichzeitige Kurse.
  for (const jahrgang of [1, 2, 3, 4]) {
    const gruppen = ['rk', 're'].map(fach => ({ fachId: 'f-' + fach, lehrerIds: [lehrkraft(fach.toUpperCase())], raumId: null }));
    unterricht(
      p.klassen.filter(k => k.jahrgang === jahrgang).map(k => k.id),
      'rk',
      [],
      2,
      { gruppen },
    );
  }
  if (hallenzeiten) {
    let frei = hallenzeiten;
    halle.kapazitaet = 1;
    sperre(p, halle.id, () => frei-- <= 0, 'r');
  }
  return p;
}

const eigeneSchulen = (): Fall[] => [
  { name: 'Dorfschule, 4 Klassen', plan: baueSchule({ zuege: 1 }), mindestOffen: 0 },
  { name: 'Teilzeit, 8 Klassen', plan: baueSchule({ zuege: 2, teilzeit: true }), mindestOffen: 0 },
  { name: 'Inklusion, 12 Klassen', plan: baueSchule({ zuege: 3, doppelbesetzt: 3, foerderung: 3 }), mindestOffen: 0 },
  { name: 'wenig Hallenzeit, 8 Kl.', plan: baueSchule({ zuege: 2, hallenzeiten: 25 }), mindestOffen: 0 },
  { name: 'gemischte Eingangsstufe', plan: baueSchule({ zuege: 2, gemischt: true, foerderung: 1 }), mindestOffen: 0 },
  { name: 'vierzügig, 16 Klassen', plan: baueSchule({ zuege: 4, foerderung: 2 }), mindestOffen: 0 },
];

export const faelle = (loesungen: { einfach: Loesung; doppelt: Loesung }): Fall[] => [
  ...beispielVarianten(loesungen),
  ...eigeneSchulen(),
];
