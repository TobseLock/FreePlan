/** Womit ein neues Projekt vorbelegt ist: Zeiten, Fächer, Stundentafel, Regeln, Klassen und Räume */
import { FORMAT, VERSION } from './types';
import type { Fach, Klasse, Plan, Projekt, Raum, Regel, RegelId, Spanne, Stundentafel } from './types';
import { neueId } from './modell';

/** Übliche Zeiten, unter „Zeiten“ änderbar */
const STUNDEN = [
  ['08:00', '08:45'],
  ['08:45', '09:30'],
  ['09:55', '10:40'],
  ['10:40', '11:25'],
  ['11:40', '12:25'],
  ['12:25', '13:10'],
].map(([start, ende]) => ({ start, ende }));

const fach = (id: string, kuerzel: string, name: string, farbe: string, mehr: Partial<Fach> = {}): Fach => ({
  id,
  kuerzel,
  name,
  farbe,
  raumId: null,
  hauptfach: false,
  letzte: false,
  maxTag: 1,
  ...mehr,
});
const faecher = (): Fach[] => [
  fach('f-d', 'D', 'Deutsch', '#ffff80', { hauptfach: true, maxTag: 2 }),
  fach('f-m', 'M', 'Mathematik', '#b9b900', { hauptfach: true, maxTag: 2 }),
  fach('f-su', 'SU', 'Sachunterricht', '#d5ffd5'),
  fach('f-ku', 'Ku', 'Kunst', '#c8f7ff', { maxTag: 2 }),
  fach('f-mu', 'Mu', 'Musik', '#ffffff'),
  fach('f-e', 'E', 'Englisch', '#ff8080'),
  fach('f-rk', 'RK', 'Kath. Religion', '#004646', { letzte: true }),
  fach('f-re', 'RE', 'Ev. Religion', '#2f6b6b', { letzte: true }),
  fach('f-sp', 'Sp', 'Sport', '#8080ff', { raumId: 'r-halle' }),
  fach('f-sw', 'Sw', 'Schwimmen', '#1f3fd6', { raumId: 'r-bad', maxTag: 2 }),
  fach('f-foe', 'Fö', 'Förderung', '#f3c98b', { maxTag: 2 }),
];

/** Stundentafel nach Anlage zur AO-GS NRW, Fassung ab 01.08.2025 (BASS 13-11 Nr. 1.1). */
export function stundentafel(): Stundentafel {
  /** Spannen für Klasse 1 bis 4 */
  const spannen = (...werte: [number, number][]): Record<number, Spanne> =>
    Object.fromEntries(werte.map(([min, max], i) => [i + 1, { min, max }]));
  const bereich = (
    id: string,
    name: string,
    fachIds: string[],
    grenzen: Record<number, Spanne>,
    summe12: number | null = null,
    gekoppelt = false,
  ) => ({ id, name, fachIds, grenzen, summe12, gekoppelt });
  return {
    bereiche: [
      bereich('b-d', 'Deutsch', ['f-d'], spannen([5, 6], [5, 6], [6, 6], [6, 6]), 11),
      bereich('b-m', 'Mathematik', ['f-m'], spannen([5, 6], [5, 6], [5, 5], [6, 6]), 11),
      bereich('b-su', 'Sachunterricht', ['f-su'], spannen([2, 3], [2, 3], [2, 3], [2, 3]), 5),
      bereich('b-km', 'Kunst, Musik', ['f-ku', 'f-mu'], spannen([3, 4], [3, 4], [4, 4], [4, 4])),
      bereich('b-e', 'Englisch', ['f-e'], spannen([0, 0], [0, 0], [3, 3], [3, 3])),
      bereich('b-r', 'Religionslehre', ['f-rk', 'f-re'], spannen([2, 2], [2, 2], [2, 2], [2, 2]), null, true),
      bereich('b-s', 'Sport', ['f-sp', 'f-sw'], spannen([3, 3], [3, 3], [3, 3], [3, 3])),
    ],
    soll: {
      1: { 'f-d': 5, 'f-m': 5, 'f-su': 2, 'f-ku': 2, 'f-mu': 2, 'f-rk': 2, 'f-re': 2, 'f-sp': 3 },
      2: { 'f-d': 6, 'f-m': 6, 'f-su': 3, 'f-ku': 2, 'f-mu': 1, 'f-rk': 2, 'f-re': 2, 'f-sp': 3 },
      3: { 'f-d': 6, 'f-m': 5, 'f-su': 3, 'f-ku': 2, 'f-mu': 2, 'f-e': 3, 'f-rk': 2, 'f-re': 2, 'f-sp': 3 },
      4: { 'f-d': 6, 'f-m': 6, 'f-su': 2, 'f-ku': 2, 'f-mu': 2, 'f-e': 3, 'f-rk': 2, 'f-re': 2, 'f-sp': 3 },
    },
    gesamt: spannen([21, 22], [22, 23], [25, 26], [26, 27]),
  };
}

function regeln(): Record<RegelId, Regel> {
  const pflicht: Regel = { modus: 'pflicht', gewicht: 5 };
  const wunsch = (gewicht: number): Regel => ({ modus: 'wunsch', gewicht });
  return {
    luecken: { ...pflicht },
    tageslaenge: { ...pflicht },
    lehrerMaxTag: { ...pflicht },
    freieTage: { ...pflicht },
    letzte: wunsch(9),
    beginn: wunsch(8),
    fachProTag: wunsch(7),
    doppelPause: wunsch(6),
    ungern: wunsch(5),
    leitungErste: wunsch(4),
    hauptFrueh: wunsch(3),
    springstunden: wunsch(3),
  };
}

export const KLASSEN: [name: string, jahrgang: number][] = [
  ['1a', 1],
  ['1b', 1],
  ['1c', 1],
  ['2a', 2],
  ['2b', 2],
  ['2c', 2],
  ['3a', 3],
  ['3b', 3],
  ['3c', 3],
  ['4a', 4],
  ['4b', 4],
];

export function leererPlan(name = '1. Halbjahr'): Plan {
  const klassen: Klasse[] = KLASSEN.map(([name, jahrgang]) => ({
    id: 'k-' + name,
    name,
    jahrgang,
    leitungIds: [],
    raumId: 'r-' + name,
  }));
  const raeume: Raum[] = [
    ...KLASSEN.map(([name, jahrgang]) => ({
      id: 'r-' + name,
      name: `${jahrgang === 4 ? 'Container' : 'Raum'} ${name}`,
      kapazitaet: 1,
    })),
    { id: 'r-halle', name: 'Turnhalle', kapazitaet: 1 },
    { id: 'r-bad', name: 'Schwimmbad', kapazitaet: 1 },
    { id: 'r-foe', name: 'Förderraum', kapazitaet: 1 },
  ];
  return {
    id: 'plan-1',
    name,
    stunden: STUNDEN.map(s => ({ ...s })),
    klassen,
    lehrer: [],
    raeume,
    faecher: faecher(),
    tafel: stundentafel(),
    unterricht: [],
    plaetze: [],
    sperren: {},
    regeln: regeln(),
    tageslaenge: { 1: { min: 4, max: 5 }, 2: { min: 4, max: 5 }, 3: { min: 5, max: 6 }, 4: { min: 5, max: 6 } },
  };
}
export const neuesProjekt = (schule = 'Meine Grundschule', plan = leererPlan(), id = neueId('pr')): Projekt => ({
  id,
  format: FORMAT,
  version: VERSION,
  schule,
  plaene: [plan],
  aktiv: plan.id,
});
