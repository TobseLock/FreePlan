/** Größere Umbauten an einem Plan. Alle Funktionen ändern den übergebenen Plan direkt, außer kopierePlan. */
import { JAHRGAENGE, TAGE } from './types';
import type { Klasse, Plan, Platz, Unterricht } from './types';
import { bloecke, lehrerVon, neueId } from './modell';

const kennungen = (liste: { id: string }[]) => new Set(liste.map(x => x.id));
const ohneDoppelte = <T>(liste: T[]) => [...new Set(liste)];
const fixierteZuerst = (a: Platz, b: Platz) => Number(b.fix) - Number(a.fix);

/** Macht aus einer gesetzten Doppelstunde zwei Einzelstunden am selben Ort. Gibt die zweite zurück. */
function zerlege(p: Plan, platz: Platz): Platz {
  platz.laenge = 1;
  const zweite = { ...platz, id: neueId('s'), stunde: platz.stunde + 1 };
  p.plaetze.push(zweite);
  return zweite;
}

/** Entfernt verwaiste Verweise und überzählige Plätze. Läuft nach jeder Änderung und nach jedem Import. */
export function bereinige(p: Plan): Plan {
  bereinigeVerweise(p);
  bereinigeSperren(p);
  bereinigePlaetze(p);
  return p;
}
function bereinigeVerweise(p: Plan) {
  const klassen = kennungen(p.klassen);
  const lehrer = kennungen(p.lehrer);
  const raeume = kennungen(p.raeume);
  const faecher = kennungen(p.faecher);
  const gueltigerRaum = (id: string | null) => (id && raeume.has(id) ? id : null);
  const gueltigeLehrer = (ids: string[]) => ohneDoppelte(ids.filter(id => lehrer.has(id)));
  for (const k of p.klassen) {
    k.raumId = gueltigerRaum(k.raumId);
    k.leitungIds = gueltigeLehrer(k.leitungIds);
  }
  for (const f of p.faecher) f.raumId = gueltigerRaum(f.raumId);
  for (const l of p.lehrer) l.faecher = l.faecher.filter(id => faecher.has(id));
  for (const b of p.tafel.bereiche) b.fachIds = b.fachIds.filter(id => faecher.has(id));
  for (const u of p.unterricht) {
    u.klassenIds = ohneDoppelte(u.klassenIds.filter(id => klassen.has(id)));
    u.gruppen = u.gruppen.filter(g => faecher.has(g.fachId));
    for (const g of u.gruppen) {
      g.lehrerIds = gueltigeLehrer(g.lehrerIds);
      g.raumId = gueltigerRaum(g.raumId);
    }
  }
  p.unterricht = p.unterricht.filter(u => u.klassenIds.length && u.gruppen.length);
}
function bereinigeSperren(p: Plan) {
  const vorhanden = { k: kennungen(p.klassen), l: kennungen(p.lehrer), r: kennungen(p.raeume) };
  for (const [schluessel, felder] of Object.entries(p.sperren)) {
    for (const feld of Object.keys(felder)) {
      const [tag, stunde] = feld.split('-').map(Number);
      if (!(tag < TAGE.length && stunde < p.stunden.length)) delete felder[feld];
    }
    const art = schluessel[0] as keyof typeof vorhanden;
    const id = schluessel.slice(2);
    if (!vorhanden[art]?.has(id) || !Object.keys(felder).length) delete p.sperren[schluessel];
  }
}
function bereinigePlaetze(p: Plan) {
  const offen = new Map(p.unterricht.map(u => [u.id, bloecke(u)]));
  // Aufgelöste Doppelstunden bleiben als zwei Einzelstunden liegen.
  for (const [uId, soll] of offen) {
    const gesetzt = p.plaetze.filter(x => x.uId === uId);
    const anzahl = (laenge: number) => soll.filter(x => x === laenge).length;
    let freieDoppel = anzahl(2);
    let freieEinzelne = anzahl(1) - gesetzt.filter(x => x.laenge === 1).length;
    for (const platz of gesetzt.filter(x => x.laenge === 2).sort(fixierteZuerst)) {
      if (freieDoppel > 0) freieDoppel--;
      else if (freieEinzelne >= 2) {
        freieEinzelne -= 2;
        zerlege(p, platz);
      }
    }
  }
  const imRaster = (x: Platz) => x.tag >= 0 && x.tag < TAGE.length && x.stunde >= 0 && x.stunde + x.laenge <= p.stunden.length;
  const behalten = new Set<Platz>();
  for (const platz of [...p.plaetze].sort(fixierteZuerst)) {
    const soll = offen.get(platz.uId);
    const i = soll?.indexOf(platz.laenge) ?? -1;
    if (i < 0 || !imRaster(platz)) continue;
    soll!.splice(i, 1);
    behalten.add(platz);
  }
  p.plaetze = p.plaetze.filter(x => behalten.has(x));
}

/** Teilt einen Unterricht in zwei etwa gleich große Teile. Gesetzte Stunden bleiben an ihrem Platz. Gibt die Kennung des neuen Teils zurück. */
export function teileUnterricht(p: Plan, id: string): string {
  const index = p.unterricht.findIndex(u => u.id === id);
  const alt = p.unterricht[index];
  const neu = neueId('u');
  const alle = bloecke(alt);
  const doppel = alle.filter(laenge => laenge === 2).length;
  const neuStunden = Math.floor(alt.stunden / 2);
  const neuDoppel = Math.min(Math.floor(doppel / 2), Math.floor(neuStunden / 2));
  const neuEinzelne = neuStunden - 2 * neuDoppel;
  // Reichen die Einzelstunden nicht, müssen Doppelstunden zerlegt werden.
  const einzelneVorher = alle.length - doppel;
  const zerlegt = Math.max(0, Math.ceil((neuEinzelne - einzelneVorher) / 2));
  const altDoppel = doppel - neuDoppel - zerlegt;
  const altEinzelne = einzelneVorher + 2 * zerlegt - neuEinzelne;

  const gesetzt = p.plaetze.filter(x => x.uId === id);
  const gesetzteDoppel = gesetzt.filter(x => x.laenge === 2);
  const gesetzteEinzelne = gesetzt.filter(x => x.laenge === 1);
  // Möglichst eine noch nicht gesetzte Doppelstunde zerlegen
  const nichtGesetzt = doppel - gesetzteDoppel.length;
  for (const platz of gesetzteDoppel.splice(0, Math.max(0, zerlegt - nichtGesetzt))) {
    const zweite = zerlege(p, platz);
    gesetzteEinzelne.push(platz, zweite);
  }
  for (const platz of [...gesetzteDoppel.slice(altDoppel), ...gesetzteEinzelne.slice(altEinzelne)]) platz.uId = neu;

  p.unterricht.splice(index + 1, 0, { ...structuredClone(alt), id: neu, stunden: neuStunden, doppel: neuDoppel });
  alt.stunden -= neuStunden;
  alt.doppel = altDoppel;
  return neu;
}

/** Neues Halbjahr aus einem bestehenden Plan */
export function kopierePlan(p: Plan, name: string, mitPlaetzen: boolean): Plan {
  const kopie = structuredClone(p);
  return { ...kopie, id: neueId('p'), name, plaetze: mitPlaetzen ? kopie.plaetze : [] };
}

/** Ergänzt fehlenden Unterricht aus der Stundentafel. Vorhandenes bleibt unangetastet. Gibt die Anzahl der neuen Einträge zurück. */
export function ausStundentafel(p: Plan): number {
  const vorher = p.unterricht.length;
  const hatFach = (k: Klasse, fachIds: string[]) =>
    p.unterricht.some(u => !u.zusatz && u.klassenIds.includes(k.id) && u.gruppen.some(g => fachIds.includes(g.fachId)));
  const lege = (klassen: Klasse[], gruppen: { fachId: string; lehrerIds: string[] }[], stunden: number) => {
    const neu: Unterricht = {
      id: neueId('u'),
      klassenIds: klassen.map(k => k.id),
      gruppen: gruppen.map(g => ({ ...g, raumId: null })),
      stunden,
      doppel: 0,
      zusatz: false,
    };
    p.unterricht.push(neu);
  };
  for (const { fachIds, gekoppelt } of p.tafel.bereiche) {
    for (const jahrgang of JAHRGAENGE) {
      const klassen = p.klassen.filter(k => k.jahrgang === jahrgang);
      const soll = p.tafel.soll[jahrgang] ?? {};
      if (gekoppelt) {
        legeKurse(
          fachIds,
          soll,
          klassen.filter(k => !hatFach(k, fachIds)),
          lege,
        );
        continue;
      }
      for (const k of klassen) {
        for (const fachId of fachIds) {
          if (!soll[fachId] || hatFach(k, [fachId])) continue;
          const leitung = k.leitungIds.find(id => lehrerVon(p, id)?.faecher.includes(fachId));
          lege([k], [{ fachId, lehrerIds: leitung ? [leitung] : [] }], soll[fachId]);
        }
      }
    }
  }
  return p.unterricht.length - vorher;
}
/** Kurse eines Jahrgangs laufen gleichzeitig. Hat einer mehr Stunden, bekommt er den Rest allein. */
function legeKurse(
  fachIds: string[],
  soll: Record<string, number>,
  klassen: Klasse[],
  lege: (k: Klasse[], gruppen: { fachId: string; lehrerIds: string[] }[], stunden: number) => void,
) {
  if (!klassen.length) return;
  let verteilt = 0;
  for (;;) {
    const laufend = fachIds.filter(id => (soll[id] ?? 0) > verteilt);
    if (!laufend.length) return;
    const bis = Math.min(...laufend.map(id => soll[id]));
    lege(
      klassen,
      laufend.map(fachId => ({ fachId, lehrerIds: [] })),
      bis - verteilt,
    );
    verteilt = bis;
  }
}
