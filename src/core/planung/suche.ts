/**
 * Simuliertes Abkühlen: Zufällige Züge werden übernommen, wenn sie den Plan verbessern. Verschlechterungen werden anfangs
 * oft und später immer seltener erlaubt, damit die Suche nicht in der erstbesten Sackgasse stecken bleibt.
 */
import type { Platz } from '../types';
import { besserAls, GENAU, type Guete, type Planstand } from './stand';

/** Gewichte für harte Konflikte, Pflichtregeln und Wünsche, dazu Anfangs- und Endtemperatur */
interface Phase {
  hart: number;
  pflicht: number;
  wunsch: number;
  heiss: number;
  kalt: number;
}

export const PHASEN = {
  /** Alles zusammen und durchlässig, damit der Plan gut durchmischt wird */
  ueberblick: { hart: 100, pflicht: 60, wunsch: 1, heiss: 45, kalt: 0.4 },
  /** Wünsche zählen nicht, bis Konflikte und Pflichtverletzungen erledigt sind */
  reparatur: { hart: 100, pflicht: 60, wunsch: 0, heiss: 50, kalt: 4 },
  /** Konflikte und Pflichtregeln wiegen so schwer, dass kein Wunschgewinn sie ausgleichen kann */
  feinschliff: { hart: 1e7, pflicht: 1e4, wunsch: 1, heiss: 14, kalt: 0.4 },
} satisfies Record<string, Phase>;

/** Anteil der Züge, die eine ganze Tauschkette bewegen, und ihre größte Länge. Beides gemessen, siehe bench/. */
const KETTENANTEIL = 0.6;
const KETTE_MAX = 10;
/** Anteil der übrigen Züge, die mit dem Zielplatz tauschen, statt nur umzuziehen */
const TAUSCHANTEIL = 0.85;
/** Anteil der Tausche, die auch Lehrkräfte und Räume einbeziehen und nicht nur Klassen */
const WEITER_TAUSCH = 0.15;
/** So viele Züge liegen zwischen zwei Blicken auf die Uhr (Zweierpotenz). */
const UHR_ALLE = 128;
const MELDUNG_ALLE_MS = 400;
/** Ab so vielen Konflikten lohnt es sich nicht, den Zwischenstand zum Übernehmen anzubieten. */
const ZU_VIELE_KONFLIKTE = 20;

/** Zwischenmeldung an die Oberfläche. `plaetze` ist ein roher Stand, vor dem Übernehmen durch bereinigeErgebnis schicken. */
export interface Fortschritt {
  anteil: number;
  hart: number;
  pflicht: number;
  wunsch: number;
  plaetze: Platz[] | null;
}

/** Zufallszahlen von 0 bis 1 (Mulberry32). Gleicher Startwert, gleiche Folge. */
export function zufallsfolge(startwert: number): () => number {
  let a = startwert >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Suche {
  zuege = 0;
  besteZeiten: number[];
  besteKosten: Guete;

  private readonly stand: Planstand;
  private readonly zufall: () => number;
  private readonly budget: { ms: number; maxZuege: number };
  private readonly melde?: (f: Fortschritt) => void;
  private readonly beginn = performance.now();
  private letzteMeldung = -Infinity;
  private neuerBester = true;

  // Der gerade geprüfte Zug: betroffene Blöcke, ihre alten Zeiten und die neuen Kosten der betroffenen Einheiten
  private readonly bewegt: number[] = [];
  private readonly vorher: number[] = [];
  private readonly betroffen: number[] = [];
  private readonly gesehen: Int32Array;
  private zugNummer = 0;
  private readonly neuHart: Float64Array;
  private readonly neuPflicht: Float64Array;
  private readonly neuWunsch: Float64Array;

  constructor(
    stand: Planstand,
    zufall: () => number,
    budget: { ms: number; maxZuege: number },
    melde?: (f: Fortschritt) => void,
  ) {
    this.stand = stand;
    this.zufall = zufall;
    this.budget = budget;
    this.melde = melde;
    this.besteZeiten = stand.zeiten.slice();
    this.besteKosten = stand.kosten;
    this.gesehen = new Int32Array(stand.anzahlEinheiten);
    this.neuHart = new Float64Array(stand.anzahlEinheiten);
    this.neuPflicht = new Float64Array(stand.anzahlEinheiten);
    this.neuWunsch = new Float64Array(stand.anzahlEinheiten);
  }

  /** Verbrauchter Teil des Budgets von 0 bis 1 */
  anteil = (): number => Math.max((performance.now() - this.beginn) / this.budget.ms, this.zuege / this.budget.maxZuege);
  konfliktfrei = (): boolean => this.besteKosten[0] < GENAU;
  fehlerfrei = (): boolean => this.konfliktfrei() && this.besteKosten[1] < GENAU;
  perfekt = (): boolean => this.fehlerfrei() && this.besteKosten[2] < GENAU;

  zurueckZumBesten() {
    this.stand.setzeZeiten(this.besteZeiten);
  }

  /** Macht den momentanen Stand zum neuen Ausgangspunkt, auch wenn er schlechter ist als der bisher beste. */
  beginneHier() {
    this.besteZeiten = this.stand.zeiten.slice();
    this.besteKosten = this.stand.kosten;
    this.neuerBester = true;
  }

  /** Sucht mit den Gewichten einer Phase, bis der Anteil `bis` des Budgets verbraucht oder `fertig` erreicht ist. */
  kuehleAb(phase: Phase, bis: number, fertig: () => boolean) {
    const { stand, zufall } = this;
    const { beweglich, bloecke, zeiten } = stand;
    const von = this.anteil();
    if (von >= bis || !beweglich.length) return;
    let temperatur = phase.heiss;
    for (let n = 0; ; n++) {
      if (n % UHR_ALLE === 0) {
        const jetzt = this.anteil();
        if (jetzt >= bis || fertig()) return;
        temperatur = phase.heiss * Math.pow(phase.kalt / phase.heiss, (jetzt - von) / (bis - von));
        this.meldeFortschritt(jetzt);
      }
      this.zuege++;
      const block = beweglich[(zufall() * beweglich.length) | 0];
      const starts = bloecke[block].starts;
      const alt = zeiten[block];
      const ziel = starts[(zufall() * starts.length) | 0];
      // Blöcke ohne Platz wurden vorerst herausgenommen. Sie versucht erst die Umverteilung wieder zu setzen.
      if (ziel === alt || alt < 0) continue;

      this.bewegt.length = this.vorher.length = 0;
      this.verschiebe(block, ziel);
      if (zufall() < KETTENANTEIL) this.bildeKette();
      else if (zufall() < TAUSCHANTEIL) this.tauscheEinfach(block, alt, ziel);
      this.entscheide(phase, temperatur);
    }
  }

  private verschiebe(block: number, zeit: number) {
    this.bewegt.push(block);
    this.vorher.push(this.stand.zeiten[block]);
    this.stand.zeiten[block] = zeit;
  }

  /**
   * Tauschkette: Wer durch einen Zug im Weg liegt, rückt genau gegenläufig. Das kann bei anderen Klassen und Lehrkräften
   * weitere Blöcke anstoßen. So bleibt der Plan meist überschneidungsfrei, obwohl sich viel bewegt.
   */
  private bildeKette() {
    const { bewegt, vorher, stand } = this;
    const { bloecke, zeiten, bloeckeVon, ersteLehrkraft, ersterRaum, kapazitaet } = stand;
    for (let glied = 0; glied < bewegt.length; glied++) {
      const ausloeser = bewegt[glied];
      const a = bloecke[ausloeser];
      const neu = zeiten[ausloeser];
      const weite = neu - vorher[glied];
      for (const e of a.einheiten) {
        if (e >= ersterRaum && kapazitaet[e - ersterRaum] > 1) continue;
        for (const anderer of bloeckeVon[e]) {
          const zeit = zeiten[anderer];
          const b = bloecke[anderer];
          if (zeit < 0 || zeit >= neu + a.laenge || neu >= zeit + b.laenge) continue;
          if (b.fest || (e < ersteLehrkraft && (a.zusatz || b.zusatz)) || bewegt.includes(anderer)) continue;
          if (!stand.darfBeginnen(anderer, zeit - weite)) continue;
          if (bewegt.length >= KETTE_MAX) return;
          this.verschiebe(anderer, zeit - weite);
        }
      }
    }
  }

  /** Was bei denselben Klassen (manchmal auch Lehrkräften und Räumen) am Ziel liegt, rückt auf den alten Platz. */
  private tauscheEinfach(block: number, alt: number, ziel: number) {
    const { bewegt, stand } = this;
    const { bloecke, zeiten, bloeckeVon, ersteLehrkraft } = stand;
    const a = bloecke[block];
    for (const e of a.zusatz || this.zufall() < WEITER_TAUSCH ? a.einheiten : a.klassen) {
      for (const anderer of bloeckeVon[e]) {
        if (bewegt.includes(anderer)) continue;
        const zeit = zeiten[anderer];
        const b = bloecke[anderer];
        if (zeit < 0 || zeit >= ziel + a.laenge || ziel >= zeit + b.laenge) continue;
        if (b.fest || (e < ersteLehrkraft && a.zusatz !== b.zusatz)) continue;
        const nach = alt + (zeit - ziel);
        if (stand.darfBeginnen(anderer, nach)) this.verschiebe(anderer, nach);
      }
    }
  }

  /** Rechnet die Folgen des Zuges aus und übernimmt ihn oder nimmt ihn zurück. */
  private entscheide(phase: Phase, temperatur: number) {
    const { stand, bewegt, vorher, betroffen, gesehen, neuHart, neuPflicht, neuWunsch } = this;
    betroffen.length = 0;
    this.zugNummer++;
    stand.leereTeilkosten();
    for (let i = 0; i < bewegt.length; i++) {
      const block = bewegt[i];
      if (stand.bloecke[block].laenge > 1)
        stand.zaehleGeteilte(+stand.geteilt(block, stand.zeiten[block]) - +stand.geteilt(block, vorher[i]));
      for (const e of stand.bloecke[block].einheiten) {
        if (gesehen[e] === this.zugNummer) continue;
        gesehen[e] = this.zugNummer;
        betroffen.push(e);
      }
    }
    let hart = 0;
    let pflicht = stand.teilPflicht;
    let wunsch = stand.teilWunsch;
    for (const e of betroffen) {
      stand.berechne(e);
      hart += (neuHart[e] = stand.teilHart) - stand.hartVon[e];
      pflicht += (neuPflicht[e] = stand.teilPflicht) - stand.pflichtVon[e];
      wunsch += (neuWunsch[e] = stand.teilWunsch) - stand.wunschVon[e];
    }

    const mehrkosten = hart * phase.hart + pflicht * phase.pflicht + wunsch * phase.wunsch;
    if (mehrkosten > 0 && this.zufall() >= Math.exp(-mehrkosten / temperatur)) {
      for (let i = 0; i < bewegt.length; i++) stand.zeiten[bewegt[i]] = vorher[i];
      return;
    }
    stand.hart += hart;
    stand.pflicht += pflicht;
    stand.wunsch += wunsch;
    for (const e of betroffen) {
      stand.hartVon[e] = neuHart[e];
      stand.pflichtVon[e] = neuPflicht[e];
      stand.wunschVon[e] = neuWunsch[e];
    }
    // Erst die Zahl vergleichen: kosten legt ein Feld an, und die allermeisten Züge sind kein neuer Bestwert.
    if (stand.hart <= this.besteKosten[0] + GENAU && besserAls(stand.kosten, this.besteKosten)) this.beginneHier();
  }

  private meldeFortschritt(anteil: number) {
    const jetzt = performance.now();
    if (!this.melde || jetzt - this.letzteMeldung <= MELDUNG_ALLE_MS) return;
    const [hart, pflicht, wunsch] = this.besteKosten;
    const anbieten = this.neuerBester && hart < ZU_VIELE_KONFLIKTE;
    this.letzteMeldung = jetzt;
    this.neuerBester = false;
    this.melde({
      anteil: Math.min(1, anteil),
      hart: Math.round(hart) + this.stand.offeneStunden(this.besteZeiten),
      pflicht: Math.ceil(pflicht - GENAU),
      wunsch,
      plaetze: anbieten ? this.stand.alsPlaetze(this.besteZeiten) : null,
    });
  }
}
