/** Nachschlagen, Beschriften und Zählen in einem Plan. Verändert nichts. */
import { TAGE } from './types';
import type { Fach, Klasse, Lehrkraft, Plan, Platz, Projekt, Raum, SperrArt, Unterricht } from './types';

let zaehler = 0;
export const neueId = (vorsatz: string) =>
  vorsatz + Date.now().toString(36) + (zaehler++).toString(36) + Math.floor(Math.random() * 1296).toString(36);

/* ---------- Nachschlagen ---------- */

const finde = <T extends { id: string }>(liste: T[], id: string | null | undefined) =>
  id ? liste.find(x => x.id === id) : undefined;
export const fachVon = (p: Plan, id: string): Fach | undefined => finde(p.faecher, id);
export const klasseVon = (p: Plan, id: string | null): Klasse | undefined => finde(p.klassen, id);
export const lehrerVon = (p: Plan, id: string | null): Lehrkraft | undefined => finde(p.lehrer, id);
export const raumVon = (p: Plan, id: string | null): Raum | undefined => finde(p.raeume, id);
export const unterrichtVon = (p: Plan, id: string): Unterricht | undefined => finde(p.unterricht, id);
export const aktiverPlan = (projekt: Projekt): Plan => finde(projekt.plaene, projekt.aktiv) ?? projekt.plaene[0];

/** Raum einer Gruppe: eigener Raum, sonst Fachraum, sonst Klassenraum. Zusatzförderung nie von selbst im Klassenraum. */
export function gruppenRaum(p: Plan, u: Unterricht, index: number): string | null {
  const gruppe = u.gruppen[index];
  const fest = gruppe.raumId ?? fachVon(p, gruppe.fachId)?.raumId;
  if (fest) return fest;
  return u.zusatz ? null : (klasseVon(p, u.klassenIds[index] ?? null)?.raumId ?? null);
}
export const lehrerIds = (u: Unterricht) => [...new Set(u.gruppen.flatMap(g => g.lehrerIds))];
/** Räume aller Gruppen. Ein Raum steht mehrfach darin, wenn ihn mehrere Gruppen brauchen. */
export const raumIds = (p: Plan, u: Unterricht) =>
  u.gruppen.map((_, i) => gruppenRaum(p, u, i)).filter((id): id is string => !!id);
/** 0 (frei), UNGERN oder GESPERRT */
export const sperre = (p: Plan, art: SperrArt, id: string, tag: number, stunde: number) =>
  p.sperren[`${art}:${id}`]?.[`${tag}-${stunde}`] ?? 0;

/* ---------- Blöcke und Stunden zählen ---------- */

/** Zerlegt Wochenstunden in Blöcke, Doppelstunden zuerst. */
export function bloecke(u: Unterricht): number[] {
  const doppel = Math.max(0, Math.min(u.doppel, Math.floor(u.stunden / 2)));
  return [...Array(doppel).fill(2), ...Array(Math.max(0, u.stunden - 2 * doppel)).fill(1)];
}
export function offeneBloecke(p: Plan, u: Unterricht): number[] {
  const offen = bloecke(u);
  for (const platz of p.plaetze) {
    const i = platz.uId === u.id ? offen.indexOf(platz.laenge) : -1;
    if (i >= 0) offen.splice(i, 1);
  }
  return offen;
}
export const zaehleStunden = (plaetze: Platz[]) => plaetze.reduce((summe, x) => summe + x.laenge, 0);
export const gesetzteStunden = (p: Plan) => zaehleStunden(p.plaetze);
/** Stunden eines Unterrichts, die noch keinen Platz haben */
export const offeneStunden = (p: Plan, u: Unterricht) => offeneBloecke(p, u).reduce((summe, laenge) => summe + laenge, 0);

const wochenstunden = (p: Plan, zaehlt: (u: Unterricht) => boolean) =>
  p.unterricht.reduce((summe, u) => summe + (zaehlt(u) ? u.stunden : 0), 0);
export const lehrerStunden = (p: Plan, id: string) => wochenstunden(p, u => lehrerIds(u).includes(id));
export const klassenStunden = (p: Plan, id: string) => wochenstunden(p, u => !u.zusatz && u.klassenIds.includes(id));

/* ---------- Uhrzeiten ---------- */

/** Ab dieser Länge gilt ein Abstand zwischen zwei Stunden als Pause. */
const PAUSE_AB_MINUTEN = 10;
export function alsMinuten(uhrzeit: string) {
  const [stunden, minuten] = uhrzeit.split(':').map(Number);
  return stunden * 60 + minuten;
}
/** Minuten bis zur nächsten Stunde */
export function pauseNach(p: Plan, stunde: number) {
  const naechste = p.stunden[stunde + 1];
  return naechste ? Math.max(0, alsMinuten(naechste.start) - alsMinuten(p.stunden[stunde].ende)) : 0;
}
export const hatPauseNach = (p: Plan, stunde: number) => pauseNach(p, stunde) >= PAUSE_AB_MINUTEN;

/** Uhrzeiten, die nicht aufgehen: Ende vor Beginn oder Überschneidung mit der nächsten Stunde */
export function zeitFehler(p: Plan): string[] {
  return p.stunden.flatMap(({ start, ende }, i) => {
    const fehler: string[] = [];
    const naechste = p.stunden[i + 1];
    if (alsMinuten(ende) <= alsMinuten(start)) fehler.push(`Die ${i + 1}. Stunde endet nicht nach ihrem Beginn.`);
    if (naechste && alsMinuten(naechste.start) < alsMinuten(ende))
      fehler.push(`Die ${i + 1}. und die ${i + 2}. Stunde überschneiden sich (${ende} und ${naechste.start} Uhr).`);
    return fehler;
  });
}

/* ---------- Beschriften ---------- */

export const fachText = (p: Plan, u: Unterricht) =>
  [...new Set(u.gruppen.map(g => fachVon(p, g.fachId)?.kuerzel ?? '?'))].join('/');
export const klassenText = (p: Plan, u: Unterricht) => u.klassenIds.map(id => klasseVon(p, id)?.name ?? '?').join(', ');
/** „+“ steht für Doppelbesetzung, „/“ trennt gleichzeitige Gruppen. */
export const lehrerText = (p: Plan, u: Unterricht) =>
  u.gruppen.map(g => g.lehrerIds.map(id => lehrerVon(p, id)?.kuerzel ?? '?').join('+') || '–').join('/');
export const uText = (p: Plan, u: Unterricht) => `${fachText(p, u)} ${klassenText(p, u)}`;
export const zeitText = (tag: number, stunde: number) => `${TAGE[tag]} ${stunde + 1}. Std.`;
/** Zahl mit deutschem Dezimalkomma */
export const komma = (n: number) => String(n).replace('.', ',');

/* ---------- Anzeige ---------- */

export interface Spur {
  platz: Platz;
  spur: number;
  spuren: number;
}
/** Legt gleichzeitige Stunden in Spuren nebeneinander. `spuren` ist die Zahl der Spuren in der zusammenhängenden Gruppe. */
export function verteileSpuren(plaetze: Platz[]): Spur[] {
  const reihenfolge = (a: Platz, b: Platz) =>
    a.stunde - b.stunde || b.laenge - a.laenge || (a.uId + a.id < b.uId + b.id ? -1 : 1);
  return TAGE.flatMap((_, tag) => {
    const fertig: Spur[] = [];
    let gruppe: Spur[] = [];
    let endeJeSpur: number[] = [];
    const schliesseGruppe = () => {
      fertig.push(...gruppe.map(x => ({ ...x, spuren: endeJeSpur.length })));
      gruppe = [];
      endeJeSpur = [];
    };
    for (const platz of plaetze.filter(x => x.tag === tag).sort(reihenfolge)) {
      if (platz.stunde >= Math.max(...endeJeSpur)) schliesseGruppe();
      const freie = endeJeSpur.findIndex(ende => ende <= platz.stunde);
      const spur = freie < 0 ? endeJeSpur.length : freie;
      endeJeSpur[spur] = platz.stunde + platz.laenge;
      gruppe.push({ platz, spur, spuren: 1 });
    }
    schliesseGruppe();
    return fertig;
  });
}
