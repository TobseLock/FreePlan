/** Vollständig erfundene Beispielschule in realistischer Größe */
import { GESPERRT, TAGE, UNGERN } from './types';
import type { Lehrkraft, Plan, Projekt, Rolle } from './types';
import { bereinige } from './aenderungen';
import { KLASSEN, leererPlan, neuesProjekt } from './vorgaben';

/** Klassenlehrkräfte in der Reihenfolge der Klassen, mit ihren Wochenstunden */
const KLASSENLEITUNG: [kuerzel: string, deputat: number][] = [
  ['Amb', 28],
  ['Bol', 28],
  ['Cre', 20],
  ['Dax', 24],
  ['Elm', 28],
  ['Fin', 20],
  ['Gro', 18],
  ['Hux', 24],
  ['Ibe', 28],
  ['Jol', 18],
  ['Kra', 28],
];
/** Zwei Klassen haben eine geteilte Klassenleitung, je eine halbe Stelle dazu. */
const ZWEITE_LEITUNG: Record<string, string> = { '1c': 'Uma', '2c': 'Vig' };
const SONDERPAEDAGOGIK = ['Qui', 'Rho', 'Sol'];

export function beispielProjekt(): Projekt {
  const p = leererPlan();
  p.lehrer = lehrkraefte();
  p.klassen.forEach((k, i) => {
    k.leitungIds = [KLASSENLEITUNG[i][0], ZWEITE_LEITUNG[k.name] ?? []].flat().map(kuerzel => 'l-' + kuerzel);
  });
  legeUnterrichtAn(p);

  sperre(p, 'r:r-bad', GESPERRT, (tag, stunde) => !((tag === 2 || tag === 3) && stunde < 4)); // Badzeiten: Mi und Do, 1. bis 4. Stunde
  sperre(p, 'r:r-halle', GESPERRT, (tag, stunde) => tag === 4 && stunde === 5);
  sperre(p, 'l:l-Cre', GESPERRT, tag => tag === 4);
  sperre(p, 'l:l-Fin', GESPERRT, tag => tag === 0);
  sperre(p, 'l:l-Hux', UNGERN, (_, stunde) => stunde === 5);
  return neuesProjekt('Beispielschule (erfundene Daten)', bereinige(p), 'beispiel');
}

function lehrkraefte(): Lehrkraft[] {
  const neu = (kuerzel: string, rolle: Rolle, deputat: number, faecher: string, mehr: Partial<Lehrkraft> = {}): Lehrkraft => ({
    id: 'l-' + kuerzel,
    kuerzel,
    rolle,
    deputat,
    anrechnung: 0,
    freieTage: 0,
    maxTag: 6,
    faecher: faecher.split(' ').map(f => 'f-' + f),
    ...mehr,
  });
  return [
    ...KLASSENLEITUNG.map(([kuerzel, deputat]) =>
      neu(kuerzel, 'KL', deputat, 'd m su ku sp', { freieTage: deputat === 18 ? 1 : 0 }),
    ),
    neu('Uma', 'KL', 14, 'm ku'),
    neu('Vig', 'KL', 14, 'm ku'),
    neu('Lyn', 'FL', 28, 'm rk'),
    neu('Mov', 'FL', 28, 'sp sw'),
    neu('Nix', 'FL', 28, 're ku mu'),
    neu('Orb', 'FL', 16, 'e', { freieTage: 1 }),
    neu('Pax', 'SL', 28, 'su d', { anrechnung: 20 }),
    neu('Qui', 'SOP', 27.5, 'd m foe'),
    neu('Rho', 'SOP', 20, 'd m foe', { freieTage: 1 }),
    neu('Sol', 'SOP', 27.5, 'd m foe'),
    neu('Tez', 'SOZ', 20, 'foe'),
  ];
}

function legeUnterrichtAn(p: Plan) {
  /** `gruppen`: Fach und Lehrkräfte je gleichzeitiger Gruppe */
  const lege = (
    klassen: string[],
    gruppen: [fach: string, lehrer: string[], raumId?: string][],
    stunden: number,
    mehr: { doppel?: number; zusatz?: boolean } = {},
  ) =>
    p.unterricht.push({
      id: 'u-' + (p.unterricht.length + 1),
      klassenIds: klassen.map(k => 'k-' + k),
      stunden,
      doppel: 0,
      zusatz: false,
      ...mehr,
      gruppen: gruppen.map(([fach, lehrer, raumId = null]) => ({
        fachId: 'f-' + fach,
        lehrerIds: lehrer.map(l => 'l-' + l),
        raumId,
      })),
    });

  KLASSEN.forEach(([klasse, jahrgang], i) => {
    const soll = p.tafel.soll[jahrgang];
    const [leitung] = KLASSENLEITUNG[i];
    const partner = ZWEITE_LEITUNG[klasse] ?? leitung;
    const foerderung = SONDERPAEDAGOGIK[i % SONDERPAEDAGOGIK.length];
    // Ein Teil der Deutsch- und Mathestunden ist doppelt besetzt.
    lege([klasse], [['d', [leitung]]], soll['f-d'] - 2);
    lege([klasse], [['d', [leitung, foerderung]]], 2);
    if (klasse === '3a' || klasse === '4a') lege([klasse], [['m', ['Lyn']]], soll['f-m']);
    else {
      lege([klasse], [['m', [partner]]], soll['f-m'] - 1);
      lege([klasse], [['m', [partner, foerderung]]], 1);
    }
    lege([klasse], [['su', [klasse === '4b' ? 'Pax' : leitung]]], soll['f-su']);
    lege([klasse], [['ku', [partner]]], 2, { doppel: 1 });
    lege([klasse], [['mu', ['Nix']]], soll['f-mu']);
    if (soll['f-e']) lege([klasse], [['e', ['Orb']]], 3);
    if (jahrgang === 3) {
      lege([klasse], [['sw', ['Mov']]], 2, { doppel: 1 });
      lege([klasse], [['sp', ['Mov']]], 1);
    } else lege([klasse], [['sp', [klasse === '1a' || klasse === '1b' ? leitung : 'Mov']]], 3);
    if (jahrgang <= 2) lege([klasse], [['foe', ['Tez'], 'r-foe']], 2, { zusatz: true });
  });
  // Religion läuft im ganzen Jahrgang gleichzeitig.
  for (const jahrgang of [1, 2, 3, 4])
    lege(
      KLASSEN.filter(k => k[1] === jahrgang).map(k => k[0]),
      [
        ['rk', ['Lyn']],
        ['re', ['Nix']],
      ],
      2,
    );
}

function sperre(p: Plan, schluessel: string, wert: number, trifftZu: (tag: number, stunde: number) => boolean) {
  const felder = TAGE.flatMap((_, tag) => p.stunden.map((_, stunde) => [tag, stunde]));
  p.sperren[schluessel] = Object.fromEntries(
    felder.filter(([tag, stunde]) => trifftZu(tag, stunde)).map(([tag, stunde]) => [`${tag}-${stunde}`, wert]),
  );
}
