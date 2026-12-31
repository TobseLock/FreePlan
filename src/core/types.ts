/** Datenmodell. Bewusst ohne Namen, Notizen oder Gründe: Lehrkräfte sind nur Kürzel. */

export const FORMAT = 'stundenplan-projekt';
export const VERSION = 3;
export const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
export const TAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
export const JAHRGAENGE = [1, 2, 3, 4];

export interface Projekt {
  format: typeof FORMAT;
  version: number;
  /** Kennung, damit frühere Stände verschiedener Projekte getrennt bleiben */
  id: string;
  schule: string;
  /** Je Halbjahr ein vollständiger, unabhängiger Plan. */
  plaene: Plan[];
  aktiv: string;
}

export interface Stunde {
  start: string;
  ende: string;
}
export interface Klasse {
  id: string;
  name: string;
  jahrgang: number;
  /** Eine oder mehrere Klassenlehrkräfte */ leitungIds: string[];
  raumId: string | null;
}
export type Rolle = 'KL' | 'FL' | 'SL' | 'SOP' | 'SOZ';
export const ROLLEN: Record<Rolle, string> = {
  KL: 'Klassenlehrkraft',
  FL: 'Fachlehrkraft',
  SL: 'Schulleitung',
  SOP: 'Sonderpädagogik',
  SOZ: 'Sozialpädagogik',
};
export interface Lehrkraft {
  id: string;
  kuerzel: string;
  rolle: Rolle;
  deputat: number;
  anrechnung: number;
  /** Mindestzahl unterrichtsfreier Tage (egal welche). Feste freie Tage: Sperrzeiten. */
  freieTage: number;
  maxTag: number;
  faecher: string[];
}
export interface Raum {
  id: string;
  name: string;
  kapazitaet: number;
}
export interface Fach {
  id: string;
  kuerzel: string;
  name: string;
  farbe: string;
  raumId: string | null;
  hauptfach: boolean;
  letzte: boolean;
  maxTag: number;
}
export interface Spanne {
  min: number;
  max: number;
}
export interface Bereich {
  id: string;
  name: string;
  fachIds: string[];
  /** Fächer laufen gleichzeitig (Religion) und zählen nur einmal. */
  gekoppelt: boolean;
  grenzen: Record<number, Spanne>;
  /** NRW gibt für die Schuleingangsphase nur die Summe vor: Stunden in Kl. 1 + Stunden in Kl. 2. Kein gemeinsamer Unterricht! */
  summe12: number | null;
}
export interface Stundentafel {
  bereiche: Bereich[];
  soll: Record<number, Record<string, number>>;
  gesamt: Record<number, Spanne>;
}
export interface Gruppe {
  fachId: string;
  lehrerIds: string[];
  raumId: string | null;
}
export interface Unterricht {
  id: string;
  klassenIds: string[];
  /** Gruppen finden gleichzeitig statt. Zwei Lehrkräfte in einer Gruppe = Doppelbesetzung. */
  gruppen: Gruppe[];
  stunden: number;
  doppel: number;
  /** Zusatzförderung neben dem Klassenunterricht: belegt die Klasse nicht. */
  zusatz: boolean;
}
export interface Platz {
  id: string;
  uId: string;
  tag: number;
  stunde: number;
  laenge: number;
  fix: boolean;
}

export const UNGERN = 1;
export const GESPERRT = 2;
export type SperrArt = 'k' | 'l' | 'r';
/** Schlüssel "l:<id>" → "tag-stunde" → 1 (ungern) | 2 (gesperrt) */
export type Sperren = Record<string, Record<string, number>>;

export type RegelId =
  | 'luecken'
  | 'beginn'
  | 'tageslaenge'
  | 'fachProTag'
  | 'letzte'
  | 'leitungErste'
  | 'hauptFrueh'
  | 'springstunden'
  | 'lehrerMaxTag'
  | 'freieTage'
  | 'ungern'
  | 'doppelPause';
export type Modus = 'pflicht' | 'wunsch' | 'aus';
export interface Regel {
  modus: Modus;
  gewicht: number;
}
export const REGEL_TEXT: Record<RegelId, [string, string]> = {
  luecken: [
    'Keine Freistunden für Klassen',
    'Zwischen erster und letzter Stunde eines Tages hat die Klasse durchgehend Unterricht.',
  ],
  beginn: ['Klassen beginnen zur 1. Stunde', 'Der Unterrichtstag startet nicht erst zur 2. Stunde.'],
  tageslaenge: ['Tageslänge der Klassen einhalten', 'Mindest- und Höchststunden pro Tag je Jahrgang (unten einstellbar).'],
  fachProTag: ['Fächer über die Woche verteilen', 'Höchstzahl je Fach und Tag (bei den Fächern einstellbar).'],
  letzte: ['Randstunden-Fächer in die letzte Stunde', 'Gilt für Fächer mit dem Merkmal „Letzte Stunde“, z. B. Religion.'],
  leitungErste: [
    'Klassenlehrkraft in der 1. Stunde',
    'Der Tag beginnt bei der eigenen Klassenlehrkraft. Bei zwei Klassenlehrkräften genügt eine von beiden.',
  ],
  hauptFrueh: ['Hauptfächer in den Stunden 1 bis 4', 'Gilt für Fächer mit dem Merkmal „Hauptfach“.'],
  springstunden: ['Wenige Springstunden für Lehrkräfte', 'Leerlauf zwischen zwei Stunden vermeiden.'],
  lehrerMaxTag: ['Höchststunden pro Tag für Lehrkräfte', 'Je Lehrkraft einstellbar.'],
  freieTage: ['Freie Tage der Lehrkräfte', 'Anzahl unterrichtsfreier Tage je Lehrkraft.'],
  ungern: ['„Ungern“-Zeiten meiden', 'Gelb markierte Zeiten nur nutzen, wenn es nicht anders geht.'],
  doppelPause: ['Doppelstunden nicht über eine Pause', 'Eine Doppelstunde wird nicht durch eine Pause zerteilt.'],
};

export interface Plan {
  id: string;
  name: string;
  stunden: Stunde[];
  klassen: Klasse[];
  lehrer: Lehrkraft[];
  raeume: Raum[];
  faecher: Fach[];
  tafel: Stundentafel;
  unterricht: Unterricht[];
  plaetze: Platz[];
  sperren: Sperren;
  regeln: Record<RegelId, Regel>;
  tageslaenge: Record<number, Spanne>;
}
