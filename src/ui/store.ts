/** Zustand der Oberfläche. Alle Änderungen am Projekt laufen über aendere(), damit sie sich rückgängig machen lassen. */
import { useEffect, useState } from 'preact/hooks';
import type { Plan, Projekt, SperrArt } from '../core/types';
import { bereinige } from '../core/aenderungen';
import { aktiverPlan, gesetzteStunden, zaehleStunden } from '../core/modell';
import { pruefePlan, type Meldung } from '../core/pruefung';
import { neuesProjekt } from '../core/vorgaben';
import { vorpruefung } from '../core/vorpruefung';
import * as speicher from './speicher';

export type Seite =
  | 'plan'
  | 'unterricht'
  | 'klassen'
  | 'lehrer'
  | 'raeume'
  | 'faecher'
  | 'tafel'
  | 'zeiten'
  | 'sperren'
  | 'regeln'
  | 'pruefung'
  | 'druck';
/** Wessen Plan gezeigt wird: Klasse, Lehrkraft, Raum oder alle Klassen auf einmal */
export type Ansicht = SperrArt | 'alle';

/** Ein Schritt im Verlauf: das Projekt davor oder danach und was getan wurde */
interface Schritt {
  projekt: Projekt;
  was: string;
}
interface Zustand {
  projekt: Projekt;
  /** false: Startseite */
  geoeffnet: boolean;
  seite: Seite;
  ansicht: Ansicht;
  /** Kennung der gezeigten Klasse, Lehrkraft oder des Raums */
  ziel: string;
  zurueck: Schritt[];
  vor: Schritt[];
  datei: speicher.Datei | null;
  dateiname: string | null;
  geaendert: boolean;
  meldung: { text: string; fehler: boolean } | null;
  wiederhergestellt: boolean;
  /** Die Notfallkopie im Browser lässt sich nicht schreiben. */
  notfallGestoert: boolean;
}
const zustand: Zustand = {
  projekt: neuesProjekt(),
  geoeffnet: false,
  seite: 'plan',
  ansicht: 'k',
  ziel: '',
  zurueck: [],
  vor: [],
  datei: null,
  dateiname: null,
  geaendert: false,
  meldung: null,
  wiederhergestellt: false,
  notfallGestoert: false,
};

const SCHRITTE_MAX = 80;
const NOTFALLKOPIE_NACH_MS = 400;
const STAND_ALLE_MS = 10 * 60 * 1000;
const MELDUNG_MS = 4500;
const FEHLERMELDUNG_MS = 9000;

const hoerer = new Set<() => void>();
const zeichneNeu = () => hoerer.forEach(f => f());

/** Liefert den Zustand und zeichnet die Komponente bei jeder Änderung neu. */
export function useStore(): Readonly<Zustand> {
  const [, setZaehler] = useState(0);
  useEffect(() => {
    const neu = () => setZaehler(n => n + 1);
    hoerer.add(neu);
    return () => {
      hoerer.delete(neu);
    };
  }, []);
  return zustand;
}
export function setze(teil: Partial<Zustand>) {
  Object.assign(zustand, teil);
  zeichneNeu();
}
export const plan = (): Plan => aktiverPlan(zustand.projekt);

let meldungsUhr = 0;
/** Zeigt unten kurz einen Hinweis. */
export function sage(text: string, fehler = false) {
  clearTimeout(meldungsUhr);
  setze({ meldung: { text, fehler } });
  meldungsUhr = window.setTimeout(() => setze({ meldung: null }), fehler ? FEHLERMELDUNG_MS : MELDUNG_MS);
}

/* ---------- Lokale Kopien ---------- */

let notfallUhr = 0;
/** Nach „Lokale Kopien löschen“ entsteht erst durch eine neue Änderung oder ein Speichern wieder eine Kopie. */
let lokalRuht = false;

function sichereBald() {
  clearTimeout(notfallUhr);
  lokalRuht = false;
  notfallUhr = window.setTimeout(async () => {
    const gestoert = await speicher.sichereNotfall(zustand.projekt, zustand.dateiname, zustand.geaendert).then(
      () => false,
      () => true,
    );
    if (gestoert !== zustand.notfallGestoert) setze({ notfallGestoert: gestoert });
  }, NOTFALLKOPIE_NACH_MS);
}
export async function lokalLoeschen() {
  clearTimeout(notfallUhr);
  lokalRuht = true;
  await speicher.loescheLokal();
}

/* ---------- Ändern, rückgängig, wiederholen ---------- */

let gefragt = false;
/** Für Aktionen, die selbst schon nachgefragt haben. */
export function schonGefragt(aktion: () => void) {
  gefragt = true;
  try {
    aktion();
  } finally {
    gefragt = false;
  }
}

const summe = (projekt: Projekt, zaehle: (p: Plan) => number) => projekt.plaene.reduce((n, p) => n + zaehle(p), 0);
const fixierteStunden = (p: Plan) => zaehleStunden(p.plaetze.filter(x => x.fix));

function uebernehme(projekt: Projekt) {
  zustand.projekt = projekt;
  zustand.geaendert = true;
  sichereBald();
  zeichneNeu();
}

/**
 * Einziger Weg, Daten zu ändern: macht jede Änderung rückgängig-fähig und räumt Verweise auf.
 * Würden dadurch gesetzte Stunden aus dem Plan fallen, wird vorher gefragt. Gibt zurück, ob geändert wurde.
 */
export function aendere(was: string, aenderung: (entwurf: Plan, projekt: Projekt) => void): boolean {
  const neu = structuredClone(zustand.projekt);
  aenderung(aktiverPlan(neu), neu);
  const vorher = { alle: summe(neu, gesetzteStunden), fixiert: summe(neu, fixierteStunden) };
  neu.plaene.forEach(bereinige);
  const faelltWeg = vorher.alle - summe(neu, gesetzteStunden);
  const davonFixiert = vorher.fixiert - summe(neu, fixierteStunden);
  if (faelltWeg > 0 && !gefragt) {
    const stunden = faelltWeg === 1 ? 'fällt 1 gesetzte Stunde' : `fallen ${faelltWeg} gesetzte Stunden`;
    if (!confirm(`Dadurch ${stunden} aus dem Stundenplan${davonFixiert ? `, davon ${davonFixiert} fixiert` : ''}. Fortfahren?`)) {
      zeichneNeu();
      return false;
    }
  }
  zustand.zurueck.push({ projekt: zustand.projekt, was });
  if (zustand.zurueck.length > SCHRITTE_MAX) zustand.zurueck.shift();
  zustand.vor = [];
  uebernehme(neu);
  return true;
}
export const wechsleHalbjahr = (id: string) => uebernehme({ ...zustand.projekt, aktiv: id });

function springe(von: Schritt[], nach: Schritt[], wort: string) {
  const schritt = von.pop();
  if (!schritt) return;
  nach.push({ projekt: zustand.projekt, was: schritt.was });
  uebernehme(schritt.projekt);
  sage(`${wort}: ${schritt.was}`);
}
export const rueckgaengig = () => springe(zustand.zurueck, zustand.vor, 'Rückgängig');
export const wiederholen = () => springe(zustand.vor, zustand.zurueck, 'Wiederholt');

/* ---------- Prüfung ---------- */

let gepruefterPlan: Plan | null = null;
let ergebnis: { eingaben: Meldung[]; plan: Meldung[] } = { eingaben: [], plan: [] };
/** Vollständige Prüfung des geöffneten Plans, einmal je Änderung berechnet */
export function pruefung() {
  const p = plan();
  if (p !== gepruefterPlan) {
    gepruefterPlan = p;
    ergebnis = { eingaben: vorpruefung(p), plan: pruefePlan(p) };
  }
  return ergebnis;
}

/* ---------- Dateien ---------- */

interface Herkunft {
  datei?: speicher.Datei | null;
  dateiname?: string | null;
  geaendert?: boolean;
}
export function lade(projekt: Projekt, { datei = null, dateiname = null, geaendert = false }: Herkunft = {}) {
  setze({
    projekt,
    datei,
    dateiname,
    geaendert,
    geoeffnet: true,
    wiederhergestellt: false,
    zurueck: [],
    vor: [],
    seite: 'plan',
    ansicht: 'k',
    ziel: aktiverPlan(projekt).klassen[0]?.id ?? '',
  });
  sichereBald();
}

/** Übernimmt eine laufende Eingabe, bevor gespeichert wird. */
function eingabeAbschliessen() {
  const feld = document.activeElement;
  if (!(feld instanceof HTMLInputElement)) return;
  feld.blur();
  feld.focus();
}
const zeitstempel = (laenge: number) => new Date().toISOString().slice(0, laenge).replace(/[T:]/g, '-');

export async function speichern(unterNeuemNamen = false) {
  eingabeAbschliessen();
  const { projekt } = zustand;
  const vorschlag = zustand.dateiname ?? `Stundenplan-${zeitstempel(10)}.stundenplan.json`;
  try {
    if (speicher.kannDirekt()) {
      const datei = !unterNeuemNamen && zustand.datei ? zustand.datei : await speicher.waehleZiel(vorschlag);
      await speicher.schreibe(datei, projekt);
      // Während des Schreibens kann schon weitergearbeitet worden sein.
      setze({ datei, dateiname: datei.name, geaendert: zustand.projekt !== projekt });
      sage(`Gespeichert: ${datei.name}`);
    } else {
      speicher.herunterladen(projekt, vorschlag);
      setze({ geaendert: false });
      sage('Die Projektdatei liegt im Download-Ordner.');
    }
    sichereBald();
    speicher.neuerStand(projekt, zustand.dateiname).catch(() => {});
  } catch (e) {
    if (!speicher.abgebrochen(e))
      sage('Speichern hat nicht geklappt. Bitte „Speichern unter“ mit einem anderen Ordner versuchen.', true);
  }
}
export function sicherung() {
  eingabeAbschliessen();
  speicher.herunterladen(zustand.projekt, `Sicherung-${zeitstempel(16)}.stundenplan.json`);
  sage('Sicherungskopie liegt im Download-Ordner.');
}
export const darfVerwerfen = () =>
  !zustand.geaendert || confirm('Es gibt Änderungen, die noch nicht in einer Datei gespeichert sind. Trotzdem fortfahren?');

export async function oeffnen() {
  if (!darfVerwerfen()) return;
  try {
    const { projekt, datei, name } = await speicher.oeffne();
    lade(projekt, { datei, dateiname: name });
    sage(`Geöffnet: ${name}`);
  } catch (e) {
    if (!speicher.abgebrochen(e)) sage(e instanceof Error ? e.message : 'Die Datei konnte nicht geöffnet werden.', true);
  }
}

export async function starte() {
  try {
    const kopie = await speicher.ladeNotfall();
    if (kopie) {
      lade(kopie.projekt, { dateiname: kopie.dateiname, geaendert: kopie.ungespeichert });
      setze({ wiederhergestellt: true });
    }
  } catch {
    /* erster Start oder Speicher gesperrt: dann eben ohne Kopie */
  }
  setInterval(() => {
    if (zustand.geaendert && !lokalRuht) speicher.neuerStand(zustand.projekt, zustand.dateiname).catch(() => {});
  }, STAND_ALLE_MS);
  addEventListener('beforeunload', e => {
    eingabeAbschliessen();
    if (zustand.geaendert) e.preventDefault();
  });
}
