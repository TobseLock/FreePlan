/** Speichern: maßgeblich ist die Projektdatei. IndexedDB hält nur Notfallkopie und frühere Stände auf diesem Rechner. */
import type { Projekt } from '../core/types';
import { aktiverPlan } from '../core/modell';
import { exportiere, importiere } from '../core/projektdatei';

/* ---------- Kopien im Browser ---------- */

const DATENBANK = 'stundenplan-lokal';
const KOPIE = 'kv';
const STAENDE = 'staende';
const NOTFALL = 'notfall';
/** Je Projekt eine eigene Grenze, damit Testprojekte keine echten Stände verdrängen. */
const STAENDE_JE_PROJEKT = 15;
const STAENDE_GESAMT = 90;

/** Früherer Stand eines Projekts */
export interface Stand {
  zeit: number;
  text: string;
  projektId: string;
  schule: string;
  halbjahr: string;
  dateiname: string | null;
}
interface Notfallkopie {
  text: string;
  dateiname: string | null;
  ungespeichert: boolean;
}

function oeffneDatenbank(): Promise<IDBDatabase> {
  return new Promise((ok, fehler) => {
    const anfrage = indexedDB.open(DATENBANK, 1);
    anfrage.onupgradeneeded = () => {
      anfrage.result.createObjectStore(KOPIE);
      anfrage.result.createObjectStore(STAENDE, { keyPath: 'zeit' });
    };
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error);
  });
}
async function mitSpeicher<T>(name: string, modus: IDBTransactionMode, tue: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const datenbank = await oeffneDatenbank();
  try {
    return await new Promise<T>((ok, fehler) => {
      const vorgang = datenbank.transaction(name, modus);
      const anfrage = tue(vorgang.objectStore(name));
      vorgang.oncomplete = () => ok(anfrage.result);
      vorgang.onerror = vorgang.onabort = () => fehler(vorgang.error);
    });
  } finally {
    datenbank.close();
  }
}

export function sichereNotfall(projekt: Projekt, dateiname: string | null, ungespeichert: boolean) {
  const kopie: Notfallkopie = { text: exportiere(projekt), dateiname, ungespeichert };
  return mitSpeicher(KOPIE, 'readwrite', s => s.put(kopie, NOTFALL));
}
export async function ladeNotfall() {
  const kopie: Notfallkopie | undefined = await mitSpeicher(KOPIE, 'readonly', s => s.get(NOTFALL));
  return kopie ? { projekt: importiere(kopie.text), dateiname: kopie.dateiname, ungespeichert: kopie.ungespeichert } : null;
}

/** Alle früheren Stände, neueste zuerst */
export async function staende(): Promise<Stand[]> {
  const alle = await mitSpeicher<Stand[]>(STAENDE, 'readonly', s => s.getAll());
  return alle.reverse().map(mitKennung);
}
/** Stände aus älteren Programmversionen kannten ihr Projekt noch nicht. */
function mitKennung(stand: Stand): Stand {
  if (stand.projektId) return stand;
  try {
    const projekt = importiere(stand.text);
    return { ...stand, projektId: projekt.id, schule: projekt.schule, halbjahr: '', dateiname: null };
  } catch {
    return { ...stand, projektId: '?', schule: 'Nicht lesbar', halbjahr: '', dateiname: null };
  }
}
export async function neuerStand(projekt: Projekt, dateiname: string | null) {
  const alle = await staende();
  const eigene = alle.filter(s => s.projektId === projekt.id);
  const text = exportiere(projekt);
  if (eigene[0]?.text === text) return;
  const stand: Stand = {
    zeit: Date.now(),
    text,
    projektId: projekt.id,
    schule: projekt.schule,
    halbjahr: aktiverPlan(projekt).name,
    dateiname,
  };
  await mitSpeicher(STAENDE, 'readwrite', s => s.put(stand));
  const zuAlt = new Set([...eigene.slice(STAENDE_JE_PROJEKT - 1), ...alle.slice(STAENDE_GESAMT - 1)]);
  for (const { zeit } of zuAlt) await mitSpeicher(STAENDE, 'readwrite', s => s.delete(zeit));
}
export async function loescheLokal() {
  await mitSpeicher(KOPIE, 'readwrite', s => s.clear());
  await mitSpeicher(STAENDE, 'readwrite', s => s.clear());
}

/* ---------- Projektdatei ---------- */

/** Der Teil der File System Access API, den TypeScript noch nicht kennt. Fehlt in Firefox und Safari. */
interface Dateidialoge {
  showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (o: object) => Promise<FileSystemFileHandle[]>;
}
export type Datei = FileSystemFileHandle;
const dialoge = window as Dateidialoge;
const types = [{ description: 'Stundenplan-Projekt', accept: { 'application/json': ['.json'] } }];

export const kannDirekt = () => typeof dialoge.showSaveFilePicker === 'function';
/** Der Benutzer hat den Dateidialog geschlossen. */
export const abgebrochen = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
export const waehleZiel = (suggestedName: string) => dialoge.showSaveFilePicker!({ suggestedName, types });

export async function schreibe(datei: Datei, projekt: Projekt) {
  const strom = await datei.createWritable();
  await strom.write(exportiere(projekt));
  await strom.close();
}
export function herunterladen(projekt: Projekt, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([exportiere(projekt)], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export async function oeffne(): Promise<{ projekt: Projekt; datei: Datei | null; name: string }> {
  if (dialoge.showOpenFilePicker) {
    const [datei] = await dialoge.showOpenFilePicker({ types });
    const inhalt = await datei.getFile();
    return { projekt: importiere(await inhalt.text()), datei, name: inhalt.name };
  }
  const inhalt = await waehleMitEingabefeld();
  return { projekt: importiere(await inhalt.text()), datei: null, name: inhalt.name };
}
function waehleMitEingabefeld(): Promise<File> {
  return new Promise((ok, fehler) => {
    const feld = document.createElement('input');
    feld.type = 'file';
    feld.accept = '.json';
    feld.onchange = () => ok(feld.files![0]);
    feld.oncancel = () => fehler(new DOMException('', 'AbortError'));
    feld.click();
  });
}
