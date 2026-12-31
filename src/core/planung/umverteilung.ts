/**
 * Umverteilung: setzt offene Blöcke, indem andere gemeinsam ausweichen. Läuft nach der Suche, wenn nur noch wenig fehlt.
 *
 * Die Grundidee (verdrängen, Verdrängtes weiter unterbringen, bei Misserfolg alles zurücknehmen) ist als „recursive swapping“
 * oder „ejection chain“ bekannt. Kein Block wird in einer Kette zweimal bewegt, deshalb gibt es keine Kreise.
 */
import { besserAls, GENAU, OHNE_PLATZ, type Guete, type Planstand } from './stand';

/** So viele Verdrängungen dürfen aufeinander folgen. */
const TIEFE_MAX = 10;
/** Oben alle Plätze versuchen, tiefer nur noch die aussichtsreichsten */
const breite = (tiefe: number) => (tiefe < 2 ? Infinity : tiefe < 5 ? 3 : 2);

export interface Grenzen {
  /** Verdrängungen, die je offenem Block ausprobiert werden */
  versuche: number;
  /** Gesamtzeit */
  ms: number;
}
/** Suche nach einem Platz für einen offenen Block */
interface Auftrag {
  versucheUebrig: number;
  /** Mehr harte Konflikte darf die Lösung nicht haben. Festes kann schon vorher kollidieren. */
  hartErlaubt: number;
  loesung: { zeiten: number[]; kosten: Guete } | null;
}

/** Setzt möglichst viele Blöcke ohne Platz. Was nicht geht, bleibt offen; der übrige Plan bleibt dabei unverändert gültig. */
export function verteileUm(stand: Planstand, grenzen: Grenzen) {
  const { bloecke, zeiten, bloeckeVon, ersteLehrkraft, ersterRaum, kapazitaet } = stand;
  const ende = performance.now() + grenzen.ms;
  const inKette = new Uint8Array(bloecke.length);
  const darfWeichen = (i: number) => !bloecke[i].fest && !inKette[i];
  const auswahl = (i: number) => bloecke[i].starts.length;

  /** Blöcke, die weichen müssten, damit `block` auf `zeit` passt. null, wenn etwas Unbewegliches im Weg liegt. */
  function hindernisse(block: number, zeit: number): number[] | null {
    const b = bloecke[block];
    const weg: number[] = [];
    for (const e of b.einheiten) {
      const gleichzeitig = bloeckeVon[e].filter(
        i =>
          i !== block &&
          !weg.includes(i) &&
          zeiten[i] >= 0 &&
          zeiten[i] < zeit + b.laenge &&
          zeit < zeiten[i] + bloecke[i].laenge,
      );
      if (e < ersterRaum) {
        for (const i of gleichzeitig) {
          // Förderung findet neben dem Unterricht der Klasse statt und verdrängt ihn nicht.
          if (e < ersteLehrkraft && (b.zusatz || bloecke[i].zusatz)) continue;
          if (!darfWeichen(i)) return null;
          weg.push(i);
        }
      } else if (!raeumeRaum(block, zeit, e - ersterRaum, gleichzeitig, weg)) return null;
    }
    return weg;
  }

  /** In einem Raum für mehrere Gruppen weichen nur so viele wie nötig, zuerst die mit den meisten Ausweichplätzen. */
  function raeumeRaum(block: number, zeit: number, raum: number, gleichzeitig: number[], weg: number[]): boolean {
    for (let z = zeit; z < zeit + bloecke[block].laenge; z++) {
      for (;;) {
        const drin = gleichzeitig.filter(i => !weg.includes(i) && zeiten[i] <= z && z < zeiten[i] + bloecke[i].laenge);
        const gruppen = drin.reduce((summe, i) => summe + stand.gruppenImRaum(i, raum), stand.gruppenImRaum(block, raum));
        if (gruppen <= kapazitaet[raum]) break;
        const weicht = drin.filter(darfWeichen).sort((x, y) => auswahl(y) - auswahl(x))[0];
        if (weicht === undefined) return false;
        weg.push(weicht);
      }
    }
    return true;
  }

  /** Legt den Block auf `zeit`, nimmt die Hindernisse heraus, führt `dann` aus und stellt alles wieder her. */
  function probiere(block: number, zeit: number, weg: number[], dann: () => void) {
    const alt = zeiten[block];
    const altWeg = weg.map(i => zeiten[i]);
    for (const i of weg) stand.lege(i, OHNE_PLATZ);
    stand.lege(block, zeit);
    dann();
    stand.lege(block, alt);
    weg.forEach((i, n) => stand.lege(i, altWeg[n]));
  }

  /** Erste bewegliche Förderung, neben der ihre Klasse keinen Unterricht hat */
  function verwaisteFoerderung() {
    for (let i = 0; i < bloecke.length; i++) {
      const b = bloecke[i];
      if (!b.zusatz || b.fest || zeiten[i] < 0) continue;
      for (const klasse of b.klassen) {
        for (let zeit = zeiten[i]; zeit < zeiten[i] + b.laenge; zeit++)
          if (!stand.hatUnterricht(klasse, zeit)) return { block: i, klasse, zeit };
      }
    }
    return null;
  }

  /** Verbraucht einen Versuch. true, wenn Schluss ist: Budget aufgebraucht oder schon eine Lösung ohne Pflichtverletzung gefunden. */
  const genug = (a: Auftrag) =>
    a.versucheUebrig-- <= 0 || performance.now() > ende || (a.loesung !== null && a.loesung.kosten[1] <= GENAU);

  /** Setzt alle `offen`en Blöcke gemeinsam. Was sie verdrängen, kommt auf dieselbe Liste. Gemerkt wird die beste Lösung. */
  function suche(offen: number[], tiefe: number, a: Auftrag) {
    if (!offen.length) {
      if (stand.hart > a.hartErlaubt + GENAU) return versorgeFoerderung(tiefe, a);
      if (!a.loesung || besserAls(stand.kosten, a.loesung.kosten)) a.loesung = { zeiten: zeiten.slice(), kosten: stand.kosten };
      return;
    }
    if (tiefe >= TIEFE_MAX) return;
    // Der Block mit den wenigsten Möglichkeiten zuerst
    const block = offen.reduce((x, y) => (auswahl(y) < auswahl(x) ? y : x));
    const rest = offen.filter(i => i !== block);
    const wege: { zeit: number; weg: number[]; preis: number }[] = [];
    for (const zeit of bloecke[block].starts) {
      const weg = hindernisse(block, zeit);
      if (weg)
        probiere(block, zeit, weg, () =>
          wege.push({ zeit, weg, preis: weg.length + stand.hart * 20 + stand.pflicht + stand.wunsch * 0.001 }),
        );
    }
    wege.sort((x, y) => x.preis - y.preis);
    inKette[block] = 1;
    for (const { zeit, weg } of wege.slice(0, breite(tiefe))) {
      if (genug(a)) break;
      probiere(block, zeit, weg, () => suche([...rest, ...weg], tiefe + 1, a));
    }
    inKette[block] = 0;
  }

  /** Eine Förderung liegt neben keinem Unterricht: Entweder zieht sie um, oder es kommt Unterricht der Klasse dorthin. */
  function versorgeFoerderung(tiefe: number, a: Auftrag) {
    const f = verwaisteFoerderung();
    if (!f) return;
    if (darfWeichen(f.block)) {
      const alt = zeiten[f.block];
      stand.lege(f.block, OHNE_PLATZ);
      suche([f.block], tiefe, a);
      stand.lege(f.block, alt);
    }
    if (tiefe >= TIEFE_MAX) return;
    for (const i of bloeckeVon[f.klasse]) {
      if (bloecke[i].zusatz || !darfWeichen(i)) continue;
      for (const zeit of bloecke[i].starts) {
        if (zeit > f.zeit || f.zeit >= zeit + bloecke[i].laenge) continue;
        const weg = hindernisse(i, zeit);
        if (!weg) continue;
        if (genug(a)) return;
        inKette[i] = 1;
        probiere(i, zeit, weg, () => suche(weg, tiefe + 1, a));
        inKette[i] = 0;
      }
    }
  }

  function setze(block: number): boolean {
    const a: Auftrag = { versucheUebrig: grenzen.versuche, hartErlaubt: stand.hart, loesung: null };
    suche([block], 0, a);
    if (a.loesung) stand.setzeZeiten(a.loesung.zeiten);
    return a.loesung !== null;
  }

  // Förderung zuletzt, weil sie Unterricht braucht, neben dem sie liegen kann. Sonst Knappes zuerst.
  let offen = stand.beweglich
    .filter(i => zeiten[i] < 0)
    .sort((x, y) => +bloecke[x].zusatz - +bloecke[y].zusatz || auswahl(x) - auswahl(y));
  // Jeder gesetzte Block verändert den Plan. Deshalb die übrigen erneut versuchen, solange es weitergeht.
  for (let vorher = Infinity; offen.length && offen.length < vorher;) {
    vorher = offen.length;
    offen = offen.filter(i => !setze(i));
  }
}
