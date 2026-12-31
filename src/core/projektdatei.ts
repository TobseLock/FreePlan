/** Projektdatei schreiben und streng geprüft einlesen */
import { FORMAT, JAHRGAENGE, REGEL_TEXT, ROLLEN, VERSION } from './types';
import type { Plan, Projekt } from './types';
import { bereinige } from './aenderungen';

export const exportiere = (projekt: Projekt) => JSON.stringify(projekt, null, 1);

/* ---------- Prüfbausteine: nehmen beliebige Werte entgegen und sagen, ob sie passen ---------- */

type Pruefer = (wert: any) => boolean;
const text: Pruefer = x => typeof x === 'string';
const jaNein: Pruefer = x => typeof x === 'boolean';
const textOderLeer: Pruefer = x => x == null || text(x);
const uhrzeit: Pruefer = x => text(x) && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const farbe: Pruefer = x => text(x) && /^#[0-9a-f]{6}$/i.test(x);
const zahl =
  (von = 0, bis = 100): Pruefer =>
  x =>
    Number.isFinite(x) && x >= von && x <= bis;
const ganzzahl =
  (von = 0, bis = 100): Pruefer =>
  x =>
    Number.isInteger(x) && x >= von && x <= bis;
const einesVon =
  (werte: unknown[]): Pruefer =>
  x =>
    werte.includes(x);
const liste =
  (eintrag: Pruefer): Pruefer =>
  x =>
    Array.isArray(x) && x.every(eintrag);
const objekt =
  (felder: Record<string, Pruefer>): Pruefer =>
  x =>
    !!x && typeof x === 'object' && Object.entries(felder).every(([name, passt]) => passt(x[name]));
/** Objekt mit beliebigen Schlüsseln, deren Werte alle passen */
const zuordnung =
  (eintrag: (schluessel: string, wert: any) => boolean): Pruefer =>
  x =>
    !!x && typeof x === 'object' && Object.entries(x).every(([k, w]) => eintrag(k, w));
/** Liste von Einträgen mit eindeutiger Kennung */
const eintraege =
  (felder: Record<string, Pruefer>): Pruefer =>
  x =>
    liste(objekt({ id: id => text(id) && id !== '', ...felder }))(x) &&
    new Set(x.map((e: { id: string }) => e.id)).size === x.length;
const jeJahrgang = (eintrag: Pruefer): Pruefer => objekt(Object.fromEntries(JAHRGAENGE.map(j => [j, eintrag])));
const spanne: Pruefer = x => objekt({ min: ganzzahl(), max: ganzzahl() })(x) && x.min <= x.max;

const STUNDEN_MAX = 12;
/** Was ein Halbjahr enthalten muss, mit der Bezeichnung für die Fehlermeldung */
const PLAN: [feld: keyof Plan, bezeichnung: string, passt: Pruefer][] = [
  ['name', 'Halbjahr', text],
  ['stunden', 'Zeiten', x => liste(objekt({ start: uhrzeit, ende: uhrzeit }))(x) && x.length > 0 && x.length <= STUNDEN_MAX],
  [
    'klassen',
    'Klassen',
    eintraege({ name: text, jahrgang: einesVon(JAHRGAENGE), leitungIds: liste(text), raumId: textOderLeer }),
  ],
  [
    'lehrer',
    'Lehrkräfte',
    eintraege({
      kuerzel: text,
      rolle: einesVon(Object.keys(ROLLEN)),
      deputat: zahl(),
      anrechnung: zahl(),
      freieTage: ganzzahl(0, 5),
      maxTag: ganzzahl(0, STUNDEN_MAX),
      faecher: liste(text),
    }),
  ],
  ['raeume', 'Räume', eintraege({ name: text, kapazitaet: ganzzahl(1) })],
  [
    'faecher',
    'Fächer',
    eintraege({
      kuerzel: text,
      name: text,
      farbe,
      maxTag: ganzzahl(1, STUNDEN_MAX),
      hauptfach: jaNein,
      letzte: jaNein,
      raumId: textOderLeer,
    }),
  ],
  [
    'unterricht',
    'Unterricht',
    eintraege({
      klassenIds: liste(text),
      stunden: ganzzahl(0, 60),
      doppel: ganzzahl(0, 30),
      zusatz: jaNein,
      gruppen: liste(objekt({ fachId: text, lehrerIds: liste(text), raumId: textOderLeer })),
    }),
  ],
  [
    'plaetze',
    'Stundenplan',
    eintraege({ uId: text, tag: ganzzahl(0, 4), stunde: ganzzahl(0, STUNDEN_MAX - 1), laenge: ganzzahl(1, 2), fix: jaNein }),
  ],
  [
    'tafel',
    'Stundentafel',
    objekt({
      bereiche: eintraege({
        name: text,
        fachIds: liste(text),
        gekoppelt: jaNein,
        summe12: x => x === null || ganzzahl()(x),
        grenzen: jeJahrgang(spanne),
      }),
      soll: jeJahrgang(zuordnung((_, stunden) => ganzzahl()(stunden))),
      gesamt: jeJahrgang(spanne),
    }),
  ],
  ['tageslaenge', 'Tageslänge', jeJahrgang(spanne)],
  [
    'regeln',
    'Regeln',
    objekt(
      Object.fromEntries(
        Object.keys(REGEL_TEXT).map(id => [id, objekt({ modus: einesVon(['pflicht', 'wunsch', 'aus']), gewicht: zahl(1, 10) })]),
      ),
    ),
  ],
  [
    'sperren',
    'Sperrzeiten',
    zuordnung((_, felder) => zuordnung((feld, wert) => /^\d-\d{1,2}$/.test(feld) && (wert === 1 || wert === 2))(felder)),
  ],
];

/** Hebt Dateien älterer Programmversionen auf den heutigen Stand. */
function hebeAn(daten: any) {
  // Bis Version 1 gab es nur eine Klassenlehrkraft.
  if (daten.version < 2 && Array.isArray(daten.plaene)) {
    for (const klasse of daten.plaene.flatMap((p: any) => (Array.isArray(p?.klassen) ? p.klassen : []))) {
      if (!klasse || klasse.leitungIds) continue;
      klasse.leitungIds = klasse.leitungId ? [klasse.leitungId] : [];
      delete klasse.leitungId;
    }
  }
  // Bis Version 2 hatten Projekte keine Kennung.
  if (daten.version < 3) daten.id = 'alt-' + daten.schule;
  daten.version = VERSION;
}

function lies(inhalt: string): any {
  try {
    return JSON.parse(inhalt);
  } catch {
    throw new Error('Die Datei ist keine lesbare Projektdatei (beschädigt oder falsches Format).');
  }
}

/** Liest eine Projektdatei und prüft sie streng. Wirft verständliche Fehler. */
export function importiere(inhalt: string): Projekt {
  const daten = lies(inhalt);
  if (daten?.format !== FORMAT) throw new Error('Das ist keine Stundenplan-Projektdatei.');
  if (typeof daten.version !== 'number' || daten.version > VERSION)
    throw new Error('Die Datei stammt aus einer neueren Programmversion.');
  const verlange = (stimmt: boolean, bezeichnung: string) => {
    if (!stimmt) throw new Error(`Die Projektdatei ist unvollständig oder beschädigt (${bezeichnung}).`);
  };
  verlange(text(daten.schule), 'Schule');
  hebeAn(daten);
  verlange(text(daten.id) && daten.id !== '', 'Projektkennung');
  verlange(eintraege({})(daten.plaene) && daten.plaene.length > 0, 'Halbjahre');
  for (const plan of daten.plaene) {
    for (const [feld, bezeichnung, passt] of PLAN) verlange(passt(plan[feld]), bezeichnung);
    bereinige(plan);
  }
  if (!daten.plaene.some((p: Plan) => p.id === daten.aktiv)) daten.aktiv = daten.plaene[0].id;
  return daten as Projekt;
}
