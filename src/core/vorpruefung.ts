/** Prüft die Eingaben, unabhängig vom Stundenplan: Kann das rechnerisch überhaupt aufgehen? */
import { GESPERRT, JAHRGAENGE, TAGE } from './types';
import type { Bereich, Klasse, Lehrkraft, Plan, Raum, Spanne, SperrArt, Unterricht } from './types';
import {
  bloecke,
  klassenStunden,
  klasseVon,
  komma,
  lehrerStunden,
  lehrerVon,
  raumIds,
  raumVon,
  sperre,
  uText,
  zeitFehler,
} from './modell';
import { pruefePlatz, type Meldung } from './pruefung';

const summe = (zahlen: number[]) => zahlen.reduce((a, b) => a + b, 0);
const spanneText = ({ min, max }: Spanne) => (min === max ? String(min) : `${min}–${max}`);
const ausserhalb = (n: number, { min, max }: Spanne) => n < min || n > max;
/** Nicht gesperrte Stunden je Wochentag */
const freieJeTag = (p: Plan, art: SperrArt, id: string) =>
  TAGE.map((_, tag) => p.stunden.filter((_, stunde) => sperre(p, art, id, tag, stunde) !== GESPERRT).length);

export function vorpruefung(p: Plan): Meldung[] {
  return [
    ...zeitFehler(p).map((text): Meldung => ({ stufe: 'fehler', text: `Zeiten: ${text}` })),
    ...pruefeTafel(p).map((text): Meldung => ({ stufe: 'warnung', text: `Stundentafel: ${text}` })),
    ...p.klassen.flatMap(k => pruefeKlasse(p, k)),
    ...p.lehrer.flatMap(l => pruefeLehrkraft(p, l)),
    ...p.raeume.flatMap(r => pruefeRaum(p, r)),
    ...p.unterricht.flatMap(u => pruefeUnterricht(p, u)),
  ];
}

function pruefeKlasse(p: Plan, k: Klasse): Meldung[] {
  const meldungen: Meldung[] = [];
  const melde = (stufe: Meldung['stufe'], text: string) =>
    meldungen.push({ stufe, ziel: { art: 'k', id: k.id }, text: `Klasse ${k.name}${text}` });
  const stunden = klassenStunden(p, k.id);
  const { min, max } = p.tageslaenge[k.jahrgang];
  const pflicht = p.regeln.tageslaenge.modus === 'pflicht';
  const moeglich = summe(freieJeTag(p, 'k', k.id).map(frei => (pflicht ? Math.min(frei, max) : frei)));
  const mindestens = min * TAGE.length;
  if (stunden > moeglich)
    melde(
      'fehler',
      ` hat ${stunden} Wochenstunden, aber nur ${moeglich} mögliche Plätze (Sperrzeiten und Höchststunden pro Tag beachten).`,
    );
  if (pflicht && stunden > 0 && stunden < mindestens)
    melde('warnung', ` hat ${stunden} Wochenstunden. Für mindestens ${min} Stunden an jedem Tag wären ${mindestens} nötig.`);

  const gesamt = p.tafel.gesamt[k.jahrgang];
  if (ausserhalb(stunden, gesamt)) melde('warnung', `: ${stunden} Wochenstunden, Stundentafel sieht ${spanneText(gesamt)} vor.`);
  for (const bereich of p.tafel.bereiche) {
    const { name, fachIds, grenzen, summe12 } = bereich;
    const geplant = tafelStunden(p, bereich, k.jahrgang);
    const angelegt = summe(
      p.unterricht
        .filter(u => !u.zusatz && u.klassenIds.includes(k.id) && u.gruppen.some(g => fachIds.includes(g.fachId)))
        .map(u => u.stunden),
    );
    if (ausserhalb(angelegt, grenzen[k.jahrgang]))
      melde('warnung', `: ${angelegt} Std. ${name}, Stundentafel sieht ${spanneText(grenzen[k.jahrgang])} vor.`);
    else if (summe12 != null && k.jahrgang <= 2 && angelegt !== geplant) {
      melde(
        'warnung',
        `: ${angelegt} Std. ${name} angelegt, eure Stundentafel plant ${geplant}. Über Klasse 1 und 2 müssen es zusammen ${summe12} werden.`,
      );
    }
  }
  return meldungen;
}

function pruefeLehrkraft(p: Plan, l: Lehrkraft): Meldung[] {
  const meldungen: Meldung[] = [];
  const melde = (text: string) => meldungen.push({ stufe: 'fehler', ziel: { art: 'l', id: l.id }, text: `${l.kuerzel} ${text}` });
  const stunden = lehrerStunden(p, l.id);
  const verfuegbar = l.deputat - l.anrechnung;
  const abzug = l.anrechnung ? ` (${komma(l.deputat)} pro Woche abzüglich ${komma(l.anrechnung)})` : '';
  if (stunden > verfuegbar) melde(`ist mit ${stunden} Std. verplant, verfügbar sind ${komma(verfuegbar)}${abzug}.`);

  // Bestenfalls liegen die freien Tage dort, wo ohnehin am wenigsten geht.
  const jeTag = freieJeTag(p, 'l', l.id)
    .map(frei => (p.regeln.lehrerMaxTag.modus === 'pflicht' ? Math.min(frei, l.maxTag) : frei))
    .sort((a, b) => b - a);
  const tage = p.regeln.freieTage.modus === 'pflicht' ? Math.max(0, TAGE.length - l.freieTage) : TAGE.length;
  const moeglich = summe(jeTag.slice(0, tage));
  if (stunden > moeglich)
    melde(`hat ${stunden} Std., aber wegen Sperrzeiten, freier Tage und Tageshöchstzahl nur ${moeglich} mögliche Plätze.`);
  else {
    const erreichbar = plaetzeNebenKlassen(p, l, tage);
    if (stunden > erreichbar)
      melde(
        `hat ${stunden} Std. an höchstens ${tage} Tagen, aber nur ${erreichbar} mögliche Plätze: Die eigenen Klassen haben zu selten Unterricht in den späten Stunden. Weniger freie Tage, weniger Stunden oder mehr Klassen würden helfen.`,
      );
  }
  return meldungen;
}

/**
 * Wie viele Stunden kann die Lehrkraft höchstens geben, wenn man auch beachtet, wann ihre Klassen da sind? Beginnen Klassen immer
 * zur 1. Stunde und haben keine Lücken, dann gibt es späte Stunden nur an langen Tagen, und davon hat jede Klasse nur wenige.
 * Gezählt wird immer zugunsten der Lehrkraft. Was hier nicht reicht, geht deshalb sicher nicht.
 */
function plaetzeNebenKlassen(p: Plan, l: Lehrkraft, tage: number): number {
  if (p.regeln.beginn.modus !== 'pflicht' || p.regeln.luecken.modus !== 'pflicht') return Infinity;
  const eigene = p.unterricht.filter(u => u.gruppen.some(g => g.lehrerIds.includes(l.id)));
  const klassen = p.klassen.flatMap(k => {
    const gemeinsam = summe(eigene.filter(u => u.klassenIds.includes(k.id)).map(u => u.stunden));
    return gemeinsam ? [{ gemeinsam, langeTage: (stunde: number) => langeTage(p, k, stunde) }] : [];
  });
  const angebot = p.stunden.map((_, s) => summe(klassen.map(k => Math.min(k.gemeinsam, k.langeTage(s)))));
  const frei = TAGE.map((_, tag) => p.stunden.map((_, s) => sperre(p, 'l', l.id, tag, s) !== GESPERRT));
  const jeAuswahl = auswahlen(tage).map(auswahl =>
    summe(angebot.map((n, s) => Math.min(n, auswahl.filter(tag => frei[tag][s]).length))),
  );
  return Math.max(...jeAuswahl);
}
/** An so vielen Tagen kann die Klasse in dieser Stunde (ab 0 gezählt) höchstens Unterricht haben, ohne Lücke und ohne späten Beginn. */
function langeTage(p: Plan, k: Klasse, stunde: number): number {
  const stunden = klassenStunden(p, k.id);
  const min = p.regeln.tageslaenge.modus === 'pflicht' ? p.tageslaenge[k.jahrgang].min : 0;
  // Reicht es nicht einmal für die kürzesten Tage, ist das ein anderer Fehler und wird bei der Klasse gemeldet.
  const sicher = min * TAGE.length <= stunden ? min : 0;
  if (stunde < sicher) return TAGE.length;
  return Math.min(TAGE.length, Math.floor((stunden - sicher * TAGE.length) / (stunde + 1 - sicher)));
}
/** Alle Möglichkeiten, so viele Wochentage auszuwählen */
const auswahlen = (anzahl: number): number[][] =>
  Array.from({ length: 2 ** TAGE.length }, (_, bits) => TAGE.flatMap((_, tag) => (bits & (1 << tag) ? tag : []))).filter(
    auswahl => auswahl.length === anzahl,
  );

function pruefeRaum(p: Plan, raum: Raum): Meldung[] {
  const gebraucht = summe(p.unterricht.map(u => u.stunden * raumIds(p, u).filter(id => id === raum.id).length));
  const frei = summe(freieJeTag(p, 'r', raum.id)) * raum.kapazitaet;
  if (gebraucht <= frei) return [];
  return [
    {
      stufe: 'fehler',
      ziel: { art: 'r', id: raum.id },
      text: `${raum.name} wird ${gebraucht} Std. gebraucht, es gibt aber nur ${frei} freie Plätze.`,
    },
  ];
}

function pruefeUnterricht(p: Plan, u: Unterricht): Meldung[] {
  const meldungen: Meldung[] = [];
  const name = uText(p, u);
  const melde = (stufe: Meldung['stufe'], text: string, ziel?: Meldung['ziel']) =>
    meldungen.push({ stufe, text, ...(ziel && { ziel }) });
  const alleLehrer = u.gruppen.flatMap(g => g.lehrerIds);
  const doppelt = new Set(alleLehrer).size < alleLehrer.length;
  if (doppelt) melde('fehler', `${name}: Eine Lehrkraft ist in zwei gleichzeitigen Gruppen eingetragen.`);
  if (u.gruppen.some(g => !g.lehrerIds.length)) melde('warnung', `${name}: Es fehlt noch eine Lehrkraft.`);
  for (const { fachId, lehrerIds } of u.gruppen) {
    for (const id of lehrerIds) {
      const { kuerzel, faecher } = lehrerVon(p, id)!;
      if (faecher.length && !faecher.includes(fachId))
        melde('hinweis', `${kuerzel} unterrichtet ${name}, das Fach ist bei der Lehrkraft aber nicht eingetragen.`, {
          art: 'l',
          id,
        });
    }
  }
  if (new Set(u.klassenIds.map(id => klasseVon(p, id)!.jahrgang)).size > 1)
    melde('warnung', `${name}: Hier sind Klassen aus verschiedenen Jahrgängen gemeinsam eingetragen. Ist das gewollt?`);
  const raeume = raumIds(p, u);
  for (const id of new Set(raeume)) {
    const raum = raumVon(p, id)!;
    if (raeume.filter(x => x === id).length > raum.kapazitaet)
      melde('fehler', `${name}: Mehrere gleichzeitige Gruppen sind im selben Raum (${raum.name}).`, { art: 'r', id });
  }
  if (!doppelt) {
    for (const laenge of new Set(bloecke(u))) {
      if (!passtInLeerenPlan(p, u, laenge))
        melde(
          'fehler',
          `${name}: Durch die Sperrzeiten von Lehrkräften, Klassen und Räumen bleibt kein gemeinsamer Platz${laenge > 1 ? ' für eine Doppelstunde' : ''}.`,
        );
    }
  }
  return meldungen;
}
/** Gibt es ganz ohne andere Stunden überhaupt einen Platz? */
function passtInLeerenPlan(p: Plan, u: Unterricht, laenge: number) {
  const leer: Plan = { ...p, plaetze: [] };
  return TAGE.some((_, tag) =>
    p.stunden.some((_, stunde) => pruefePlatz(leer, u, tag, stunde, laenge).every(k => k.art === 'zusatz')),
  );
}

/** Stunden, die die Stundentafel für einen Bereich vorsieht. Gleichzeitige Kurse zählen nur einmal. */
function tafelStunden(p: Plan, { fachIds, gekoppelt }: Bereich, jahrgang: number) {
  const stunden = fachIds.map(id => p.tafel.soll[jahrgang]?.[id] ?? 0);
  return gekoppelt ? Math.max(0, ...stunden) : summe(stunden);
}
/** Kontrolle der Stundentafel selbst: Spannen, Gesamtzahl, Klasse 1 und 2 zusammen */
export function pruefeTafel(p: Plan): string[] {
  const { bereiche, gesamt } = p.tafel;
  const abweichungen: string[] = [];
  for (const j of JAHRGAENGE) {
    for (const bereich of bereiche) {
      const n = tafelStunden(p, bereich, j);
      const { min, max } = bereich.grenzen[j];
      if (ausserhalb(n, { min, max }))
        abweichungen.push(`Klasse ${j}, ${bereich.name}: ${n} Std. liegt außerhalb von ${min}–${max}.`);
    }
    const n = summe(bereiche.map(b => tafelStunden(p, b, j)));
    const { min, max } = gesamt[j];
    if (ausserhalb(n, { min, max })) abweichungen.push(`Klasse ${j}: Gesamtzahl ${n} liegt außerhalb von ${min}–${max}.`);
  }
  for (const bereich of bereiche) {
    const { name, summe12 } = bereich;
    const n = tafelStunden(p, bereich, 1) + tafelStunden(p, bereich, 2);
    if (summe12 != null && n !== summe12)
      abweichungen.push(`${name}: Die Stunden aus Klasse 1 und Klasse 2 ergeben zusammen ${n} statt ${summe12} (NRW-Vorgabe).`);
  }
  return abweichungen;
}
