/**
 * Prüft Pläne unabhängig vom Planer.
 *  - pruefePlatz: Was steht einer Stunde an einem bestimmten Platz im Weg?
 *  - pruefePlan:  Was stimmt am ganzen Stundenplan nicht?
 *  - erklaere:    Warum passt eine offene Stunde nirgends?
 * Ob die Eingaben rechnerisch aufgehen, prüft vorpruefung.ts.
 */
import { GESPERRT, TAGE, UNGERN } from './types';
import type { Klasse, Lehrkraft, Plan, Platz, RegelId, SperrArt, Unterricht } from './types';
import {
  fachText,
  fachVon,
  hatPauseNach,
  klasseVon,
  lehrerIds,
  lehrerVon,
  offeneBloecke,
  raumIds,
  raumVon,
  sperre,
  unterrichtVon,
  uText,
  zeitText,
} from './modell';

/** Hauptfächer sollen in den ersten Stunden des Tages liegen, bis einschließlich dieser. */
export const HAUPT_BIS = 4;

export interface Konflikt {
  art: 'klasse' | 'lehrer' | 'raum' | 'sperre' | 'zusatz' | 'eingabe' | 'regel';
  /** true: darf nicht sein. false: verletzt nur eine Regel */
  hart: boolean;
  /** Verletzt eine Regel, die als Pflicht eingestellt ist */
  pflicht?: boolean;
  text: string;
  /** Kurzform ohne Uhrzeit, zum Zusammenfassen */
  grund: string;
  /** Platz, der im Weg liegt */
  platzId?: string;
}
export interface Meldung {
  stufe: 'fehler' | 'warnung' | 'hinweis';
  text: string;
  regel?: RegelId;
  /** Wessen Plan die Meldung betrifft */
  ziel?: { art: SperrArt; id: string };
  platzIds?: string[];
}

/** Liegt der gesetzte Platz in dieser Stunde des Tages? */
const belegt = (x: Platz, stunde: number) => x.stunde <= stunde && stunde < x.stunde + x.laenge;
const stundenVon = (start: number, laenge: number) => Array.from({ length: laenge }, (_, i) => start + i);
const anzahl = <T>(liste: T[], wert: T) => liste.filter(x => x === wert).length;

/** Klassen, Lehrkräfte und Räume eines Unterrichts mit ihrem Namen */
const beteiligte = (p: Plan, u: Unterricht): { art: SperrArt; id: string; name: string }[] => [
  ...u.klassenIds.map(id => ({ art: 'k' as const, id, name: klasseVon(p, id)!.name })),
  ...lehrerIds(u).map(id => ({ art: 'l' as const, id, name: lehrerVon(p, id)!.kuerzel })),
  ...[...new Set(raumIds(p, u))].map(id => ({ art: 'r' as const, id, name: raumVon(p, id)!.name })),
];

/* ---------- Ein einzelner Platz ---------- */

/** Was schließt diesen Platz aus? Nur harte Hindernisse; eingestellte Regeln bewertet bewertePlatz. `ohne`: Plätze, die nicht zählen. */
export function pruefePlatz(
  p: Plan,
  u: Unterricht,
  tag: number,
  stunde: number,
  laenge: number,
  ohne: string[] = [],
): Konflikt[] {
  if (stunde < 0 || stunde + laenge > p.stunden.length) {
    return [
      { art: 'sperre', hart: true, text: 'Passt nicht mehr in den Tag.', grund: 'Die Doppelstunde passt nicht mehr in den Tag' },
    ];
  }
  const gleichzeitig = p.plaetze
    .filter(x => x.tag === tag && !ohne.includes(x.id) && x.stunde < stunde + laenge && stunde < x.stunde + x.laenge)
    .flatMap(platz => {
      const unterricht = unterrichtVon(p, platz.uId);
      return unterricht ? { platz, unterricht } : [];
    });
  const stunden = stundenVon(stunde, laenge);
  return [
    ...doppeltEingetragen(p, u),
    ...gleichzeitig.flatMap(x => doppeltBelegt(p, u, x)),
    ...raumBelegt(p, u, tag, stunden, gleichzeitig),
    ...gesperrt(p, u, tag, stunden),
    ...(u.zusatz ? ohneKlassenunterricht(p, u, tag, stunden, gleichzeitig) : []),
  ];
}
interface Gesetzt {
  platz: Platz;
  unterricht: Unterricht;
}

function doppeltEingetragen(p: Plan, u: Unterricht): Konflikt[] {
  const alle = u.gruppen.flatMap(g => g.lehrerIds);
  return lehrerIds(u)
    .filter(id => anzahl(alle, id) > 1)
    .map(id => {
      const grund = `${lehrerVon(p, id)?.kuerzel} ist in zwei gleichzeitigen Gruppen eingetragen`;
      return { art: 'eingabe', hart: true, text: grund + '.', grund };
    });
}
function doppeltBelegt(p: Plan, u: Unterricht, { platz, unterricht: anderer }: Gesetzt): Konflikt[] {
  const wann = zeitText(platz.tag, platz.stunde);
  const konflikte: Konflikt[] = [];
  if (!u.zusatz && !anderer.zusatz) {
    for (const id of u.klassenIds.filter(k => anderer.klassenIds.includes(k))) {
      const name = klasseVon(p, id)?.name;
      konflikte.push({
        art: 'klasse',
        hart: true,
        platzId: platz.id,
        text: `Klasse ${name} hat ${wann} schon ${fachText(p, anderer)}.`,
        grund: `Klasse ${name} hat dort schon Unterricht`,
      });
    }
  }
  const eigene = lehrerIds(u);
  for (const id of lehrerIds(anderer).filter(l => eigene.includes(l))) {
    const name = lehrerVon(p, id)?.kuerzel;
    konflikte.push({
      art: 'lehrer',
      hart: true,
      platzId: platz.id,
      text: `${name} unterrichtet ${wann} schon ${uText(p, anderer)}.`,
      grund: `${name} unterrichtet dort schon`,
    });
  }
  return konflikte;
}
function raumBelegt(p: Plan, u: Unterricht, tag: number, stunden: number[], gleichzeitig: Gesetzt[]): Konflikt[] {
  const konflikte: Konflikt[] = [];
  const eigene = raumIds(p, u);
  for (const id of new Set(eigene)) {
    const raum = raumVon(p, id)!;
    const gebraucht = anzahl(eigene, id);
    for (const stunde of stunden) {
      const andere = gleichzeitig
        .map(x => ({ ...x, gruppen: belegt(x.platz, stunde) ? anzahl(raumIds(p, x.unterricht), id) : 0 }))
        .filter(x => x.gruppen);
      if (andere.reduce((summe, x) => summe + x.gruppen, gebraucht) <= raum.kapazitaet) continue;
      if (!andere.length)
        konflikte.push({
          art: 'raum',
          hart: true,
          text: `${raum.name} ist für ${gebraucht} Gruppen zu klein.`,
          grund: `${raum.name} ist für die Gruppen zu klein`,
        });
      for (const { platz, unterricht } of andere) {
        if (konflikte.some(k => k.platzId === platz.id)) continue;
        konflikte.push({
          art: 'raum',
          hart: true,
          platzId: platz.id,
          text: `${raum.name} ist ${zeitText(tag, stunde)} belegt (${uText(p, unterricht)}).`,
          grund: `${raum.name} ist dort belegt`,
        });
      }
    }
  }
  return konflikte;
}
function gesperrt(p: Plan, u: Unterricht, tag: number, stunden: number[]): Konflikt[] {
  return beteiligte(p, u).flatMap(({ art, id, name }) => {
    const wer = art === 'k' ? `Klasse ${name}` : name;
    return stunden
      .filter(s => sperre(p, art, id, tag, s) === GESPERRT)
      .map((s): Konflikt => ({
        art: 'sperre',
        hart: true,
        text: `${wer}: ${zeitText(tag, s)} ist gesperrt.`,
        grund: `${wer} ist dort gesperrt`,
      }));
  });
}
/** Zusatzförderung holt Kinder aus dem Unterricht, also muss die Klasse gleichzeitig welchen haben. */
function ohneKlassenunterricht(p: Plan, u: Unterricht, tag: number, stunden: number[], gleichzeitig: Gesetzt[]): Konflikt[] {
  const hatUnterricht = (klasseId: string, stunde: number) =>
    gleichzeitig.some(
      ({ platz, unterricht }) => !unterricht.zusatz && unterricht.klassenIds.includes(klasseId) && belegt(platz, stunde),
    );
  return u.klassenIds.flatMap(id =>
    stunden
      .filter(s => !hatUnterricht(id, s))
      .map((s): Konflikt => {
        const name = klasseVon(p, id)?.name;
        return {
          art: 'zusatz',
          hart: true,
          text: `Klasse ${name} hat ${zeitText(tag, s)} keinen Unterricht, aus dem Kinder zur Förderung kommen könnten.`,
          grund: `Klasse ${name} hat dort keinen Unterricht`,
        };
      }),
  );
}

/** Alles, was dieser Platz auslöst: harte Hindernisse, sonst die Regeln, die dadurch neu verletzt werden. */
export function bewertePlatz(
  p: Plan,
  u: Unterricht,
  tag: number,
  stunde: number,
  laenge: number,
  platzId: string | null,
): Konflikt[] {
  const hindernisse = pruefePlatz(p, u, tag, stunde, laenge, platzId ? [platzId] : []);
  if (hindernisse.length) return hindernisse;
  const nur: Ausschnitt = { klassen: new Set(u.klassenIds), lehrkraefte: new Set(lehrerIds(u)) };
  const probe: Platz = { id: platzId ?? 'probe', uId: u.id, tag, stunde, laenge, fix: false };
  const danach: Plan = { ...p, plaetze: [...p.plaetze.filter(x => x.id !== platzId), probe] };
  const schluessel = (m: Meldung) => m.stufe + m.text;
  const vorher = new Set(pruefePlan(p, nur).map(schluessel));
  return pruefePlan(danach, nur)
    .filter(m => m.stufe !== 'warnung' && !vorher.has(schluessel(m)))
    .map(m => ({ art: 'regel', hart: false, pflicht: m.stufe === 'fehler', text: m.text, grund: m.text }));
}

/* ---------- Der ganze Plan ---------- */

/** Beschränkt die Prüfung der Regeln auf einige Klassen und Lehrkräfte. */
interface Ausschnitt {
  klassen: Set<string>;
  lehrkraefte: Set<string>;
}
type MeldeRegel = (regel: RegelId, text: string, mehr?: Pick<Meldung, 'ziel' | 'platzIds'> & { nochFuellbar?: boolean }) => void;
const NOCH_FUELLBAR = ' Eine offene Stunde könnte das noch füllen.';

/**
 * Prüft den aktuellen Stundenplan vollständig.
 * Sind noch Stunden offen, wird alles, was sich durch sie noch erledigen kann, als vorläufige Warnung gemeldet.
 * Lässt es sich nicht mehr erledigen, bleibt es ein Fehler.
 */
export function pruefePlan(p: Plan, nur?: Ausschnitt): Meldung[] {
  const meldungen: Meldung[] = nur ? [] : pruefeBelegung(p);
  const melde: MeldeRegel = (regel, text, { nochFuellbar = false, ...mehr } = {}) => {
    const { modus } = p.regeln[regel];
    if (modus === 'aus') return;
    const stufe = modus === 'wunsch' ? 'hinweis' : nochFuellbar ? 'warnung' : 'fehler';
    meldungen.push({ stufe, regel, text: nochFuellbar ? text + NOCH_FUELLBAR : text, ...mehr });
  };
  for (const k of p.klassen) if (!nur || nur.klassen.has(k.id)) pruefeKlasse(p, k, melde, m => meldungen.push(m));
  for (const l of p.lehrer) if (!nur || nur.lehrkraefte.has(l.id)) pruefeLehrkraft(p, l, melde);
  for (const platz of p.plaetze) {
    const u = unterrichtVon(p, platz.uId)!;
    if (!nur || u.klassenIds.some(id => nur.klassen.has(id)) || lehrerIds(u).some(id => nur.lehrkraefte.has(id)))
      pruefeZeit(p, platz, u, melde);
  }
  return meldungen;
}

/** Doppelbelegungen und Sperrzeiten. Jeder Konflikt zwischen zwei Stunden wird nur einmal gemeldet. */
function pruefeBelegung(p: Plan): Meldung[] {
  const gemeldet = new Map<string, Meldung>();
  for (const platz of p.plaetze) {
    const u = unterrichtVon(p, platz.uId);
    if (!u) continue;
    for (const { art, text, platzId } of pruefePlatz(p, u, platz.tag, platz.stunde, platz.laenge, [platz.id])) {
      if (art === 'zusatz') continue; // meldet pruefeKlasse, dort mit Blick auf offene Stunden
      const paar = [platz.id, platzId].sort().join() + art;
      const schluessel = platzId ? paar : (art === 'eingabe' ? u.id : platz.id) + text;
      if (gemeldet.has(schluessel)) continue;
      gemeldet.set(schluessel, {
        stufe: 'fehler',
        text: `${uText(p, u)} (${zeitText(platz.tag, platz.stunde)}): ${text}`,
        platzIds: platzId ? [platz.id, platzId] : [platz.id],
      });
    }
  }
  return [...gemeldet.values()];
}

function pruefeKlasse(p: Plan, klasse: Klasse, melde: MeldeRegel, meldeDirekt: (m: Meldung) => void) {
  const ziel = { art: 'k' as const, id: klasse.id };
  const { min, max } = p.tageslaenge[klasse.jahrgang];
  const gesetzt: Gesetzt[] = p.plaetze
    .map(platz => ({ platz, unterricht: unterrichtVon(p, platz.uId)! }))
    .filter(x => x.unterricht.klassenIds.includes(klasse.id));
  const offene = p.unterricht
    .filter(u => !u.zusatz && u.klassenIds.includes(klasse.id))
    .flatMap(u => offeneBloecke(p, u).map(laenge => ({ u, laenge })));
  const offeneSumme = offene.reduce((summe, x) => summe + x.laenge, 0);
  const verschiedene = offene.filter(({ u, laenge }, i) => offene.findIndex(x => x.u === u && x.laenge === laenge) === i);
  /** Kann irgendeine offene Stunde der Klasse diese Zeit noch belegen? */
  const fuellbar = (tag: number, stunde: number) =>
    verschiedene.some(({ u, laenge }) =>
      stundenVon(stunde - laenge + 1, laenge).some(start => !pruefePlatz(p, u, tag, start, laenge).length),
    );

  TAGE.forEach((tagname, tag) => {
    const wo = `Klasse ${klasse.name}, ${tagname}`;
    const heute = gesetzt.filter(x => x.platz.tag === tag);
    const unterricht = heute.filter(x => !x.unterricht.zusatz);
    const foerderung = heute.filter(x => x.unterricht.zusatz);
    /** Unterricht je Stunde des Tages. Zusatzförderung zählt nicht. */
    const stunden = p.stunden.map((_, s) => unterricht.filter(x => belegt(x.platz, s)).at(-1));
    const belegte = stunden.flatMap((x, s) => (x ? s : []));
    const erste = belegte[0] ?? -1;
    const letzte = belegte.at(-1) ?? -1;

    const laenge = `${wo}: ${belegte.length} Stunden, vorgesehen sind ${min}–${max}.`;
    if (belegte.length > max) melde('tageslaenge', laenge, { ziel });
    else if (belegte.length < min && gesetzt.length) {
      const fehlen = min - belegte.length;
      const nochFuellbar = offeneSumme >= fehlen && stunden.filter((x, s) => !x && fuellbar(tag, s)).length >= fehlen;
      // Ein noch leerer Tag ist beim Planen normal und wird erst gemeldet, wenn ihn nichts mehr füllen kann.
      const nurWunsch = p.regeln.tageslaenge.modus !== 'pflicht';
      if (belegte.length || (!nochFuellbar && !(nurWunsch && offeneSumme))) melde('tageslaenge', laenge, { ziel, nochFuellbar });
    }
    for (let s = erste + 1; s < letzte; s++)
      if (!stunden[s]) melde('luecken', `${wo}: Freistunde in der ${s + 1}. Stunde.`, { ziel, nochFuellbar: fuellbar(tag, s) });
    if (erste > 0)
      melde('beginn', `${wo}: Beginn erst zur ${erste + 1}. Stunde.`, {
        ziel,
        nochFuellbar: stundenVon(0, erste).every(s => fuellbar(tag, s)),
      });

    for (const { platz, unterricht: u } of unterricht) {
      const amEnde = platz.stunde + platz.laenge > letzte;
      if (!amEnde && u.gruppen.some(g => fachVon(p, g.fachId)?.letzte))
        melde('letzte', `${wo}: ${fachText(p, u)} liegt in der ${platz.stunde + 1}. Stunde und nicht am Ende.`, {
          ziel,
          platzIds: [platz.id],
        });
    }
    for (const { platz, unterricht: u } of foerderung) {
      for (const s of stundenVon(platz.stunde, platz.laenge).filter(s => !stunden[s])) {
        const spaeter = fuellbar(tag, s);
        const text = `${wo}: ${fachText(p, u)} liegt in der ${s + 1}. Stunde, dann hat die Klasse keinen Unterricht.`;
        meldeDirekt({
          stufe: spaeter ? 'warnung' : 'fehler',
          ziel,
          platzIds: [platz.id],
          text: spaeter ? text + NOCH_FUELLBAR : text,
        });
      }
    }
    const zuerst = stunden[erste];
    if (zuerst && klasse.leitungIds.length && !klasse.leitungIds.some(id => lehrerIds(zuerst.unterricht).includes(id)))
      melde('leitungErste', `${wo}: Der Tag beginnt nicht bei der Klassenlehrkraft.`, { ziel });

    const jeFach = new Map<string, { stunden: number; laengsterBlock: number }>();
    for (const { platz, unterricht: u } of unterricht) {
      const faecher = [...new Set(u.gruppen.map(g => g.fachId))].map(id => fachVon(p, id)!);
      const hauptfaecher = faecher.filter(f => f.hauptfach);
      for (const { id } of faecher) {
        const bisher = jeFach.get(id) ?? { stunden: 0, laengsterBlock: 0 };
        jeFach.set(id, { stunden: bisher.stunden + platz.laenge, laengsterBlock: Math.max(bisher.laengsterBlock, platz.laenge) });
      }
      if (hauptfaecher.length && platz.stunde + platz.laenge > HAUPT_BIS) {
        melde('hauptFrueh', `${wo}: ${hauptfaecher.map(f => f.kuerzel).join('/')} liegt nach der ${HAUPT_BIS}. Stunde.`, {
          ziel,
          platzIds: [platz.id],
        });
      }
    }
    for (const [id, { stunden, laengsterBlock }] of jeFach) {
      const { kuerzel, maxTag } = fachVon(p, id)!;
      if (stunden > Math.max(maxTag, laengsterBlock))
        melde('fachProTag', `${wo}: ${stunden} Stunden ${kuerzel} an einem Tag.`, { ziel });
    }
  });
}

function pruefeLehrkraft(p: Plan, l: Lehrkraft, melde: MeldeRegel) {
  const ziel = { art: 'l' as const, id: l.id };
  const eigene = p.plaetze.filter(x => lehrerIds(unterrichtVon(p, x.uId)!).includes(l.id));
  let freieTage = 0;
  TAGE.forEach((tagname, tag) => {
    const stunden = new Set(eigene.filter(x => x.tag === tag).flatMap(x => stundenVon(x.stunde, x.laenge)));
    if (!stunden.size) return freieTage++;
    const luecken = Math.max(...stunden) - Math.min(...stunden) + 1 - stunden.size;
    if (luecken) melde('springstunden', `${l.kuerzel}, ${tagname}: ${luecken} Springstunde${luecken > 1 ? 'n' : ''}.`, { ziel });
    if (stunden.size > l.maxTag)
      melde('lehrerMaxTag', `${l.kuerzel}, ${tagname}: ${stunden.size} Stunden, höchstens ${l.maxTag} gewünscht.`, { ziel });
  });
  if (freieTage < l.freieTage) melde('freieTage', `${l.kuerzel}: ${freieTage} statt ${l.freieTage} freie Tage.`, { ziel });
}

/** Pausen und „ungern“-Zeiten einer gesetzten Stunde */
function pruefeZeit(p: Plan, platz: Platz, u: Unterricht, melde: MeldeRegel) {
  const { id: platzId, tag, stunde, laenge } = platz;
  if (laenge > 1 && hatPauseNach(p, stunde))
    melde('doppelPause', `${uText(p, u)} (${zeitText(tag, stunde)}): Die Doppelstunde wird durch eine Pause geteilt.`, {
      platzIds: [platzId],
    });
  for (const { art, id, name } of beteiligte(p, u)) {
    for (const s of stundenVon(stunde, laenge)) {
      if (sperre(p, art, id, tag, s) === UNGERN)
        melde('ungern', `${name}: ${uText(p, u)} liegt ${zeitText(tag, s)}, das ist als „ungern“ markiert.`, {
          ziel: { art, id },
          platzIds: [platzId],
        });
    }
  }
}

/* ---------- Erklärung ---------- */

export interface Erklaerung {
  titel: string;
  gruende: string[];
  tipp: string;
}
const GRUENDE_MAX = 5;
const ZEITEN_MAX = 6;

/** Erklärt in Worten, wohin ein offener Block passt oder warum er nirgends passt. */
export function erklaere(p: Plan, u: Unterricht, laenge: number): Erklaerung {
  const frei: string[] = [];
  const nurGegenPflicht: string[] = [];
  const haeufigkeit = new Map<string, number>();
  let plaetze = 0;
  let beispiel = '';
  let wenigsteImWeg = Infinity;
  let vorschlag = '';
  for (let tag = 0; tag < TAGE.length; tag++) {
    for (let stunde = 0; stunde + laenge <= p.stunden.length; stunde++) {
      plaetze++;
      const wann = zeitText(tag, stunde);
      const hindernisse = pruefePlatz(p, u, tag, stunde, laenge);
      if (!hindernisse.length) {
        const verletzt = bewertePlatz(p, u, tag, stunde, laenge, null).find(k => k.pflicht);
        if (verletzt) beispiel ||= `Zum Beispiel ${wann}: ${verletzt.text}`;
        (verletzt ? nurGegenPflicht : frei).push(wann);
        continue;
      }
      for (const grund of new Set(hindernisse.map(k => k.grund))) haeufigkeit.set(grund, (haeufigkeit.get(grund) ?? 0) + 1);
      // Liegen nur bewegliche Stunden im Weg? Dann lohnt der Hinweis, welche weichen müssten.
      const imWeg = [...new Set(hindernisse.map(k => k.platzId))].map(id => p.plaetze.find(x => x.id === id));
      if (imWeg.length >= wenigsteImWeg || !imWeg.every(x => x && !x.fix)) continue;
      wenigsteImWeg = imWeg.length;
      const wer = imWeg.map(x => uText(p, unterrichtVon(p, x!.uId)!)).join(' und ');
      vorschlag = `Am ehesten ginge ${wann}: Dafür müsste${imWeg.length > 1 ? 'n' : ''} ${wer} woanders liegen.`;
    }
  }
  const titel = `${uText(p, u)}${laenge > 1 ? ' (Doppelstunde)' : ''}`;
  const kurz = (zeiten: string[]) => zeiten.slice(0, ZEITEN_MAX).join(', ') + (zeiten.length > ZEITEN_MAX ? ' …' : '');
  if (frei.length) {
    const gruende = [`Passt ohne Verstoß gegen eine Pflicht: ${kurz(frei)}.`];
    if (nurGegenPflicht.length) gruende.push(`Frei, verletzt aber eine Pflichtregel: ${kurz(nurGegenPflicht)}.`);
    return { titel, gruende, tipp: 'Ziehe die Stunde auf einen dieser Plätze.' };
  }
  if (nurGegenPflicht.length) {
    return {
      titel,
      gruende: [`Frei, verletzt aber überall eine Pflichtregel: ${kurz(nurGegenPflicht)}.`, beispiel],
      tipp: 'Verschiebe zuerst andere Stunden oder ändere die Pflichtregel in einen Wunsch.',
    };
  }
  const haeufigste = [...haeufigkeit].sort((a, b) => b[1] - a[1]).slice(0, GRUENDE_MAX);
  return {
    titel,
    gruende: haeufigste.map(([grund, n]) => `${grund} – an ${n} von ${plaetze} Plätzen.`),
    tipp:
      vorschlag ||
      'Kein Platz wird allein durch Verschieben frei. Prüfe Sperrzeiten, fixierte Stunden oder die eingesetzte Lehrkraft.',
  };
}
