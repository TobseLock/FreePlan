/**
 * Rechenmodell des Planers: alle Stundenblöcke mit ihrem momentanen Platz und die Kosten, die daraus folgen.
 *
 * Zwei Begriffe ziehen sich durch alle Dateien in diesem Ordner:
 *  - Zeit: fortlaufende Nummer eines Platzes in der Woche, `tag * stundenProTag + stunde`.
 *  - Einheit: eine Klasse, eine Lehrkraft oder ein Raum, fortlaufend nummeriert (erst Klassen, dann Lehrkräfte, dann Räume).
 *
 * Jede Einheit hat eigene Kosten. Ein Zug muss deshalb nur die Einheiten neu berechnen, die er berührt.
 */
import { TAGE, UNGERN } from '../types';
import type { Plan, Platz, RegelId, SperrArt } from '../types';
import { fachVon, hatPauseNach, lehrerIds, raumIds, sperre, unterrichtVon } from '../modell';
import { HAUPT_BIS, pruefePlatz } from '../pruefung';

/** Rangfolge zum Vergleichen: offene oder überschneidende Stunden, Pflichtverletzungen, Wunschpunkte. Kleiner ist besser. */
export type Guete = [hart: number, pflicht: number, wunsch: number];

/** Kosten sind Summen von Kommazahlen, winzige Rundungsfehler dürfen keinen Vergleich entscheiden. */
export const GENAU = 1e-6;
export const besserAls = (a: Guete, b: Guete): boolean => {
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > GENAU) return a[i] < b[i];
  return false;
};

/** Alles gesetzt, alle Regeln und Wünsche erfüllt */
export const istMakellos = (guete: Guete) => guete.every(x => x <= GENAU);

/**
 * Kosten eines fehlenden freien Tages: ein fester Teil und etwas für jede Stunde, die noch wegmüsste. So merkt die Suche, dass
 * ein fast leerer Tag näher am Ziel ist als ein voller. Gemessen: Höhere Werte gehen bei unlösbaren Vorgaben zulasten der Klassen.
 */
const FREIER_TAG_FEHLT = 0.4;
const STUNDE_AM_FREIEN_TAG = 0.2;

/** Der Block liegt gerade nirgends. */
export const OHNE_PLATZ = -1;

/** Eine Einzel- oder Doppelstunde, wie sie der Planer verschiebt. */
export interface Block {
  id: string;
  unterrichtId: string;
  laenge: number;
  /** vom Benutzer fixiert */
  fixiert: boolean;
  /** darf nicht bewegt werden: fixiert oder schon vorhanden, wenn nur Offenes ergänzt wird */
  fest: boolean;
  zusatz: boolean;
  klassen: number[];
  lehrkraefte: number[];
  /** je Gruppe ein Eintrag, ein Raum kann also mehrfach vorkommen */
  raeume: number[];
  /** alle beteiligten Einheiten */
  einheiten: number[];
  faecher: number[];
  hauptfach: boolean;
  /** soll am Ende des Tages liegen */
  letzte: boolean;
  /** Zeiten, zu denen der Block beginnen darf. Leer bei festen Blöcken. */
  starts: number[];
}

export type Blockvorgabe = Pick<Platz, 'id' | 'uId' | 'laenge' | 'fix'> & { zeit: number; fest: boolean };

/** Anfangszeiten, die sogar in einem leeren Plan möglich wären: Sperrzeiten, Raumgröße und Tagesende sind berücksichtigt. */
export function starterlaubnis(p: Plan): (unterrichtId: string, laenge: number) => number[] {
  const leer: Plan = { ...p, plaetze: [] };
  const bekannt = new Map<string, number[]>();
  return (unterrichtId, laenge) => {
    const schluessel = `${laenge}:${unterrichtId}`;
    let starts = bekannt.get(schluessel);
    if (!starts) {
      const u = unterrichtVon(p, unterrichtId)!;
      starts = [];
      for (let tag = 0; tag < TAGE.length; tag++) {
        for (let stunde = 0; stunde + laenge <= p.stunden.length; stunde++) {
          // Ob die Klasse zur Förderung Unterricht hat, hängt vom Plan ab und schließt hier noch nichts aus.
          const hindernisse = pruefePlatz(leer, u, tag, stunde, laenge).filter(k => k.art !== 'zusatz');
          if (!hindernisse.length) starts.push(tag * p.stunden.length + stunde);
        }
      }
      bekannt.set(schluessel, starts);
    }
    return starts;
  };
}

const nummern = (liste: { id: string }[]) => new Map(liste.map((x, i) => [x.id, i]));

export class Planstand {
  readonly bloecke: Block[] = [];
  /** Anfangszeit je Block oder OHNE_PLATZ */
  readonly zeiten: number[] = [];
  /** Nummern der Blöcke, die bewegt werden dürfen und können */
  readonly beweglich: number[];
  /** Blöcke je Einheit */
  readonly bloeckeVon: number[][];

  /** Gesamtkosten des momentanen Stands. Blöcke ohne Platz zählen hier nicht, siehe offeneStunden. */
  hart = 0;
  pflicht = 0;
  wunsch = 0;
  /** Kosten der zuletzt mit berechne() untersuchten Einheit */
  teilHart = 0;
  teilPflicht = 0;
  teilWunsch = 0;
  /** Gültige Kosten je Einheit */
  readonly hartVon: Float64Array;
  readonly pflichtVon: Float64Array;
  readonly wunschVon: Float64Array;

  readonly ersteLehrkraft: number;
  readonly ersterRaum: number;
  readonly anzahlEinheiten: number;
  readonly kapazitaet: number[];

  private readonly p: Plan;
  private readonly stundenProTag: number;
  private readonly anzahlZeiten: number;
  private readonly regel: Record<RegelId, (menge: number) => void>;
  private readonly startErlaubt: Set<number>[];
  private readonly pauseDanach: boolean[];
  /** 1, wenn die Zeit für die Einheit als „ungern“ markiert ist: Index einheit * anzahlZeiten + zeit */
  private readonly ungern: Uint8Array;
  private readonly leitung: number[][];
  private readonly tageslaenge: { min: number; max: number }[];
  private readonly fachMaxTag: number[];
  private readonly lehrerMaxTag: number[];
  private readonly lehrerFreieTage: number[];
  private readonly letzteZaehlt: boolean;

  // Zwischenspeicher für berechne(), damit in der inneren Schleife nichts neu angelegt wird
  private readonly belegt: Int16Array;
  private readonly blockUm: Int16Array;
  private readonly letzteStunde = new Int16Array(TAGE.length);
  private readonly stundenAmTag = new Int16Array(TAGE.length);
  /** Stunden und längster Block je Fach und Tag: Index fach * Tage + tag */
  private readonly fachStunden: Int16Array;
  private readonly fachLaengster: Int16Array;
  private readonly fachTage: Int16Array;

  constructor(p: Plan, vorgaben: Blockvorgabe[], starts = starterlaubnis(p)) {
    this.p = p;
    this.stundenProTag = p.stunden.length;
    this.anzahlZeiten = TAGE.length * this.stundenProTag;
    this.ersteLehrkraft = p.klassen.length;
    this.ersterRaum = this.ersteLehrkraft + p.lehrer.length;
    this.anzahlEinheiten = this.ersterRaum + p.raeume.length;
    this.kapazitaet = p.raeume.map(r => r.kapazitaet);

    const nummer = {
      klasse: nummern(p.klassen),
      lehrkraft: nummern(p.lehrer),
      raum: nummern(p.raeume),
      fach: nummern(p.faecher),
    };
    for (const v of vorgaben) {
      const u = unterrichtVon(p, v.uId)!;
      const faecher = [...new Set(u.gruppen.map(g => g.fachId))].map(id => fachVon(p, id)!);
      const klassen = u.klassenIds.map(id => nummer.klasse.get(id)!);
      const lehrkraefte = lehrerIds(u).map(id => nummer.lehrkraft.get(id)!);
      const raeume = raumIds(p, u).map(id => nummer.raum.get(id)!);
      const block: Block = {
        id: v.id,
        unterrichtId: v.uId,
        laenge: v.laenge,
        fixiert: v.fix,
        fest: v.fest,
        zusatz: u.zusatz,
        klassen,
        lehrkraefte,
        raeume,
        einheiten: [
          ...new Set([...klassen, ...lehrkraefte.map(l => this.ersteLehrkraft + l), ...raeume.map(r => this.ersterRaum + r)]),
        ],
        faecher: faecher.map(f => nummer.fach.get(f.id)!),
        hauptfach: faecher.some(f => f.hauptfach),
        letzte: faecher.some(f => f.letzte),
        starts: v.fest ? [] : starts(v.uId, v.laenge),
      };
      this.bloecke.push(block);
      this.zeiten.push(v.fest || block.starts.includes(v.zeit) ? v.zeit : OHNE_PLATZ);
    }
    this.beweglich = this.bloecke.flatMap((b, i) => (!b.fest && b.starts.length ? [i] : []));
    this.startErlaubt = this.bloecke.map(b => new Set(b.starts));
    this.bloeckeVon = Array.from({ length: this.anzahlEinheiten }, () => []);
    this.bloecke.forEach((b, i) => b.einheiten.forEach(e => this.bloeckeVon[e].push(i)));

    this.ungern = new Uint8Array(this.anzahlEinheiten * this.anzahlZeiten);
    this.merkeUngern('k', p.klassen, 0);
    this.merkeUngern('l', p.lehrer, this.ersteLehrkraft);
    this.merkeUngern('r', p.raeume, this.ersterRaum);
    this.lasseKlassenraeumeWeg();

    this.regel = this.baueRegeln();
    this.pauseDanach = p.stunden.map((_, s) => hatPauseNach(p, s));
    this.leitung = p.klassen.map(k => k.leitungIds.map(id => nummer.lehrkraft.get(id)!));
    this.tageslaenge = p.klassen.map(k => p.tageslaenge[k.jahrgang]);
    this.fachMaxTag = p.faecher.map(f => f.maxTag);
    this.lehrerMaxTag = p.lehrer.map(l => l.maxTag);
    this.lehrerFreieTage = p.lehrer.map(l => l.freieTage);
    this.letzteZaehlt = p.regeln.letzte.modus !== 'aus';

    this.belegt = new Int16Array(this.anzahlZeiten);
    this.blockUm = new Int16Array(this.anzahlZeiten);
    this.fachStunden = new Int16Array(p.faecher.length * TAGE.length);
    this.fachLaengster = new Int16Array(p.faecher.length * TAGE.length);
    this.fachTage = new Int16Array(p.faecher.length * TAGE.length);
    this.hartVon = new Float64Array(this.anzahlEinheiten);
    this.pflichtVon = new Float64Array(this.anzahlEinheiten);
    this.wunschVon = new Float64Array(this.anzahlEinheiten);
    this.berechneAlles();
  }

  /** Jede Regel zählt entweder als Pflicht oder als Wunsch, ausgeschaltete gar nicht. */
  private baueRegeln() {
    const regeln = {} as Record<RegelId, (menge: number) => void>;
    for (const id of Object.keys(this.p.regeln) as RegelId[]) {
      const { modus, gewicht } = this.p.regeln[id];
      if (modus === 'pflicht')
        regeln[id] = menge => {
          this.teilPflicht += menge;
        };
      else if (modus === 'wunsch')
        regeln[id] = menge => {
          this.teilWunsch += menge * gewicht;
        };
      else regeln[id] = () => {};
    }
    return regeln;
  }

  private merkeUngern(art: SperrArt, liste: { id: string }[], ersteEinheit: number) {
    liste.forEach(({ id }, i) => {
      for (let zeit = 0; zeit < this.anzahlZeiten; zeit++) {
        const tag = Math.floor(zeit / this.stundenProTag);
        if (sperre(this.p, art, id, tag, zeit % this.stundenProTag) === UNGERN)
          this.ungern[(ersteEinheit + i) * this.anzahlZeiten + zeit] = 1;
      }
    });
  }

  /** Ein Raum, den nur eine einzige Klasse nutzt, ist frei, sobald die Klasse frei ist. Er muss nicht eigens gerechnet werden. */
  private lasseKlassenraeumeWeg() {
    for (let raum = this.ersterRaum; raum < this.anzahlEinheiten; raum++) {
      const nutzer = this.bloeckeVon[raum].map(i => this.bloecke[i]);
      const ab = raum * this.anzahlZeiten;
      const hatUngern = this.ungern.subarray(ab, ab + this.anzahlZeiten).some(Boolean);
      if (!nutzer.length || hatUngern) continue;
      if (!nutzer[0].klassen.some(k => nutzer.every(b => !b.zusatz && b.klassen.includes(k)))) continue;
      for (const b of nutzer) b.einheiten = b.einheiten.filter(e => e !== raum);
      this.bloeckeVon[raum] = [];
    }
  }

  darfBeginnen = (block: number, zeit: number): boolean => this.startErlaubt[block].has(zeit);

  /** Überdeckt der Block, wenn er bei `beginn` anfängt, diese eine Zeit? */
  private deckt = (block: number, zeit: number): boolean => {
    const beginn = this.zeiten[block];
    return beginn >= 0 && beginn <= zeit && zeit < beginn + this.bloecke[block].laenge;
  };

  /** Hat die Klasse zu dieser Zeit regulären Unterricht? */
  hatUnterricht = (klasse: number, zeit: number): boolean =>
    this.bloeckeVon[klasse].some(i => !this.bloecke[i].zusatz && this.deckt(i, zeit));

  /** Eine Doppelstunde, zwischen deren Hälften eine Pause liegt */
  geteilt = (block: number, zeit: number): boolean =>
    zeit >= 0 && this.bloecke[block].laenge > 1 && this.pauseDanach[zeit % this.stundenProTag];
  /** Zählt geteilte Doppelstunden zu den Teilkosten. */
  zaehleGeteilte = (menge: number) => this.regel.doppelPause(menge);

  leereTeilkosten() {
    this.teilHart = this.teilPflicht = this.teilWunsch = 0;
  }

  /** Berechnet die Kosten einer Einheit und legt sie in teilHart, teilPflicht und teilWunsch ab. */
  berechne(einheit: number) {
    this.leereTeilkosten();
    this.belegt.fill(0);
    if (einheit < this.ersteLehrkraft) this.berechneKlasse(einheit);
    else if (einheit < this.ersterRaum) this.berechneLehrkraft(einheit);
    else this.berechneRaum(einheit);
  }

  private zaehleUngern(einheit: number, zeit: number, laenge: number) {
    for (let i = 0; i < laenge; i++) if (this.ungern[einheit * this.anzahlZeiten + zeit + i]) this.regel.ungern(1);
  }

  private berechneKlasse(klasse: number) {
    const { bloecke, zeiten, belegt, blockUm, stundenProTag, letzteStunde, fachStunden, fachLaengster, fachTage, regel } = this;
    const eigene = this.bloeckeVon[klasse];
    const leitung = this.leitung[klasse];
    const grenze = this.tageslaenge[klasse];
    let anzahlFachTage = 0;
    blockUm.fill(-1);

    for (const i of eigene) {
      const zeit = zeiten[i];
      const b = bloecke[i];
      if (zeit < 0) continue;
      this.zaehleUngern(klasse, zeit, b.laenge);
      if (b.zusatz) continue;
      for (let j = 0; j < b.laenge; j++) {
        if (belegt[zeit + j]++) this.teilHart++;
        blockUm[zeit + j] = i;
      }
      const tag = (zeit / stundenProTag) | 0;
      for (const fach of b.faecher) {
        const index = fach * TAGE.length + tag;
        if (!fachStunden[index]) fachTage[anzahlFachTage++] = index;
        fachStunden[index] += b.laenge;
        if (b.laenge > fachLaengster[index]) fachLaengster[index] = b.laenge;
      }
      if (b.hauptfach && (zeit % stundenProTag) + b.laenge > HAUPT_BIS) regel.hauptFrueh(1);
    }

    for (let i = 0; i < anzahlFachTage; i++) {
      const index = fachTage[i];
      // Eine geplante Doppelstunde ist immer erlaubt, auch wenn das Fach sonst nur einmal am Tag liegen soll.
      const erlaubt = Math.max(this.fachMaxTag[(index / TAGE.length) | 0], fachLaengster[index]);
      if (fachStunden[index] > erlaubt) regel.fachProTag(fachStunden[index] - erlaubt);
      fachStunden[index] = fachLaengster[index] = 0;
    }

    for (let tag = 0; tag < TAGE.length; tag++) {
      const ab = tag * stundenProTag;
      let anzahl = 0;
      let erste = -1;
      let letzte = -1;
      for (let s = 0; s < stundenProTag; s++) {
        if (!belegt[ab + s]) continue;
        anzahl++;
        if (erste < 0) erste = s;
        letzte = s;
      }
      letzteStunde[tag] = letzte;
      if (anzahl < grenze.min) regel.tageslaenge(grenze.min - anzahl);
      else if (anzahl > grenze.max) regel.tageslaenge(anzahl - grenze.max);
      if (!anzahl) continue;
      regel.luecken(letzte - erste + 1 - anzahl);
      if (erste > 0) regel.beginn(erste);
      if (leitung.length) {
        const beginnt = bloecke[blockUm[ab + erste]].lehrkraefte;
        if (!leitung.some(l => beginnt.includes(l))) regel.leitungErste(1);
      }
    }

    for (const i of eigene) {
      const zeit = zeiten[i];
      const b = bloecke[i];
      if (zeit < 0) continue;
      if (b.zusatz) {
        for (let j = 0; j < b.laenge; j++) if (!belegt[zeit + j]) this.teilHart++;
      } else if (b.letzte && this.letzteZaehlt) {
        const abstand = letzteStunde[(zeit / stundenProTag) | 0] - ((zeit % stundenProTag) + b.laenge - 1);
        // Der kleine Zuschlag je Stunde Abstand zeigt der Suche, in welche Richtung es besser wird.
        if (abstand > 0) regel.letzte(1 + abstand * 0.06);
      }
    }
  }

  private berechneLehrkraft(einheit: number) {
    const { belegt, stundenProTag, stundenAmTag, regel } = this;
    const lehrkraft = einheit - this.ersteLehrkraft;
    for (const i of this.bloeckeVon[einheit]) {
      const zeit = this.zeiten[i];
      const laenge = this.bloecke[i].laenge;
      if (zeit < 0) continue;
      for (let j = 0; j < laenge; j++) if (belegt[zeit + j]++) this.teilHart++;
      this.zaehleUngern(einheit, zeit, laenge);
    }
    let arbeitstage = 0;
    for (let tag = 0; tag < TAGE.length; tag++) {
      let anzahl = 0;
      let erste = -1;
      let letzte = -1;
      for (let s = 0; s < stundenProTag; s++) {
        if (!belegt[tag * stundenProTag + s]) continue;
        anzahl++;
        if (erste < 0) erste = s;
        letzte = s;
      }
      stundenAmTag[tag] = anzahl;
      if (!anzahl) continue;
      arbeitstage++;
      regel.springstunden(letzte - erste + 1 - anzahl);
      if (anzahl > this.lehrerMaxTag[lehrkraft]) regel.lehrerMaxTag(anzahl - this.lehrerMaxTag[lehrkraft]);
    }
    const freieTage = this.lehrerFreieTage[lehrkraft];
    const fehlen = freieTage - (TAGE.length - arbeitstage);
    if (fehlen <= 0) return;
    // Am ehesten werden die Tage frei, an denen am wenigsten liegt.
    stundenAmTag.sort();
    let imWeg = 0;
    for (let i = 0; i < freieTage; i++) imWeg += stundenAmTag[i];
    regel.freieTage(fehlen * FREIER_TAG_FEHLT + imWeg * STUNDE_AM_FREIEN_TAG);
  }

  private berechneRaum(einheit: number) {
    const raum = einheit - this.ersterRaum;
    const platz = this.kapazitaet[raum];
    for (const i of this.bloeckeVon[einheit]) {
      const zeit = this.zeiten[i];
      const laenge = this.bloecke[i].laenge;
      if (zeit < 0) continue;
      const gruppen = this.gruppenImRaum(i, raum);
      for (let j = 0; j < laenge; j++) this.belegt[zeit + j] += gruppen;
      this.zaehleUngern(einheit, zeit, laenge);
    }
    for (let zeit = 0; zeit < this.anzahlZeiten; zeit++)
      if (this.belegt[zeit] > platz) this.teilHart += this.belegt[zeit] - platz;
  }

  gruppenImRaum(block: number, raum: number): number {
    let anzahl = 0;
    for (const r of this.bloecke[block].raeume) if (r === raum) anzahl++;
    return anzahl;
  }

  /** Übernimmt die Teilkosten als neue Kosten der Einheit. */
  private buche(einheit: number) {
    this.hart += this.teilHart - this.hartVon[einheit];
    this.pflicht += this.teilPflicht - this.pflichtVon[einheit];
    this.wunsch += this.teilWunsch - this.wunschVon[einheit];
    this.hartVon[einheit] = this.teilHart;
    this.pflichtVon[einheit] = this.teilPflicht;
    this.wunschVon[einheit] = this.teilWunsch;
  }

  berechneAlles() {
    this.hart = this.pflicht = this.wunsch = 0;
    this.hartVon.fill(0);
    this.pflichtVon.fill(0);
    this.wunschVon.fill(0);
    for (let e = 0; e < this.anzahlEinheiten; e++) {
      this.berechne(e);
      this.buche(e);
    }
    this.leereTeilkosten();
    this.bloecke.forEach((_, i) => {
      if (this.geteilt(i, this.zeiten[i])) this.zaehleGeteilte(1);
    });
    this.pflicht += this.teilPflicht;
    this.wunsch += this.teilWunsch;
  }

  /** Legt einen Block auf eine Zeit (oder nimmt ihn mit OHNE_PLATZ heraus) und rechnet die Kosten nach. */
  lege(block: number, zeit: number) {
    this.leereTeilkosten();
    if (this.geteilt(block, zeit)) this.zaehleGeteilte(1);
    if (this.geteilt(block, this.zeiten[block])) this.zaehleGeteilte(-1);
    this.pflicht += this.teilPflicht;
    this.wunsch += this.teilWunsch;
    this.zeiten[block] = zeit;
    for (const e of this.bloecke[block].einheiten) {
      this.berechne(e);
      this.buche(e);
    }
  }

  setzeZeiten(zeiten: number[]) {
    zeiten.forEach((zeit, i) => {
      this.zeiten[i] = zeit;
    });
    this.berechneAlles();
  }

  get kosten(): Guete {
    return [this.hart, this.pflicht, this.wunsch];
  }

  /** Stunden aller Blöcke, die gerade keinen Platz haben */
  offeneStunden(zeiten: readonly number[] = this.zeiten): number {
    return this.bloecke.reduce((summe, b, i) => summe + (zeiten[i] < 0 ? b.laenge : 0), 0);
  }

  alsPlaetze(zeiten: readonly number[] = this.zeiten): Platz[] {
    return this.bloecke.flatMap((b, i) =>
      zeiten[i] < 0
        ? []
        : [
            {
              id: b.id,
              uId: b.unterrichtId,
              tag: Math.floor(zeiten[i] / this.stundenProTag),
              stunde: zeiten[i] % this.stundenProTag,
              laenge: b.laenge,
              fix: b.fixiert,
            },
          ],
    );
  }
}
