/** Regressionstests zu den Befunden der externen Prüfung (Nummern wie im Prüfbericht). */
import { describe, expect, it } from 'vitest';
import { ausStundentafel, bereinige, teileUnterricht } from '../src/core/aenderungen';
import { bloecke, verteileSpuren } from '../src/core/modell';
import { bewertePlatz, erklaere, pruefePlan, pruefePlatz } from '../src/core/pruefung';
import { vorpruefung } from '../src/core/vorpruefung';
import { importiere } from '../src/core/projektdatei';
import { plane } from '../src/core/planer';
import { beispielProjekt } from '../src/core/beispielschule';
import { leererPlan } from '../src/core/vorgaben';
import type { Plan, RegelId } from '../src/core/types';
import { harteVerstoesse, klein, nurFrei, platz, u, WOCHE, zufallszahlen } from './hilfe';

const fehler = (p: Plan) => pruefePlan(p).filter(m => m.stufe === 'fehler');
const schalteRegel = (p: Plan, r: RegelId, modus: 'pflicht' | 'wunsch' = 'pflicht', gewicht = 10) => {
  p.regeln[r] = { modus, gewicht };
};
function fall1() {
  const p = klein();
  schalteRegel(p, 'freieTage');
  schalteRegel(p, 'ungern', 'wunsch');
  p.lehrer[0].freieTage = 1;
  p.unterricht = [u('fest', ['1b'], 'd', ['A'], 4), u('x', ['1a'], 'd', ['A', 'B'], 2, { doppel: 1 })];
  p.plaetze = [0, 1, 2, 3].map(t => platz('fest', t, 0, 1, true));
  const fr = p.stunden.map((_, s) => '4-' + s);
  for (const k of ['l:A', 'l:B', 'k:k-1a', 'r:r-1a']) nurFrei(p, k, fr, 1);
  return p;
}
function fall2(umgekehrt: boolean) {
  const p = leererPlan();
  p.klassen = p.klassen.slice(0, 3);
  for (const r of Object.values(p.regeln)) r.modus = 'aus';
  schalteRegel(p, 'beginn', 'wunsch');
  p.lehrer = klein().lehrer;
  nurFrei(p, 'k:k-1a', ['0-0']);
  nurFrei(p, 'k:k-1b', ['0-0', '0-5']);
  p.unterricht = [u('d', ['1a'], 'd', ['A'], 1), u('r', ['1b', '1c'], 'rk', ['A'], 1)];
  if (umgekehrt) p.unterricht.reverse();
  return p;
}
const zehn = Array.from({ length: 10 }, (_, i) => i + 1);
const grenzen = { ms: 1e9, maxZuege: 20000 };

describe('1–2 Rangfolge im Planer', () => {
  it('1: Wünsche überstimmen nie eine Pflichtregel', () => {
    for (const seed of zehn) {
      const p = fall1();
      const e = plane(p, { ...grenzen, seed });
      expect(e.offen).toEqual([]);
      expect(fehler({ ...p, plaetze: e.plaetze })).toEqual([]);
    }
  });
  it('2: Lösbares bleibt nie offen, unabhängig von der Reihenfolge', () => {
    for (const v of [false, true]) for (const seed of zehn) expect(plane(fall2(v), { ...grenzen, seed }).offen).toEqual([]);
  });
  it('Vergleich mit vollständigem Durchprobieren: gibt es eine fehlerfreie Lösung, findet der Planer eine', () => {
    const r = zufallszahlen(11);
    const regeln: RegelId[] = [
      'luecken',
      'beginn',
      'fachProTag',
      'letzte',
      'leitungErste',
      'hauptFrueh',
      'lehrerMaxTag',
      'freieTage',
      'ungern',
      'springstunden',
    ];
    let loesbar = 0;
    for (let i = 0; i < 40; i++) {
      const p = klein();
      p.stunden = p.stunden.slice(0, 5);
      for (const x of regeln) schalteRegel(p, x, r(2) ? 'pflicht' : 'wunsch');
      p.regeln.ungern.modus = 'wunsch';
      p.klassen[0].leitungIds = ['A'];
      p.lehrer[0].freieTage = 3 + r(2);
      p.lehrer[1].maxTag = 1 + r(3);
      for (const k of ['k:k-1a', 'k:k-1b'])
        nurFrei(
          p,
          k,
          [0, 1].flatMap(t => p.stunden.map((_, x) => t + '-' + x)).filter(() => r(5) > 0),
        );
      for (const k of ['l:A', 'l:B'])
        nurFrei(
          p,
          k,
          p.stunden.flatMap((_, x) => WOCHE.map(t => t + '-' + x)).filter(() => r(2) > 0),
          1,
        );
      p.unterricht = [0, 1, 2].map(j =>
        u('u' + j, j === 2 && r(2) ? ['1a', '1b'] : [r(2) ? '1a' : '1b'], ['d', 'm', 'rk', 'sp'][r(4)], [r(2) ? 'A' : 'B'], 1, {
          zusatz: j === 1 && r(4) === 0,
        }),
      );
      bereinige(p);
      const orte = [0, 1].flatMap(t => p.stunden.map((_, x) => [t, x]));
      let gibt = false;
      for (const a of orte) {
        for (const b of orte) {
          for (const c of orte) {
            const q = { ...p, plaetze: [a, b, c].map((y, j) => platz('u' + j, y[0], y[1])) };
            if (!harteVerstoesse(q).length && !fehler(q).length) {
              gibt = true;
              break;
            }
          }
          if (gibt) break;
        }
        if (gibt) break;
      }
      const e = plane(p, { ...grenzen, seed: i });
      const q = { ...p, plaetze: e.plaetze };
      expect(harteVerstoesse(q)).toEqual([]);
      if (gibt) {
        loesbar++;
        expect([i, e.offen, fehler(q).map(m => m.text)]).toEqual([i, [], []]);
      }
    }
    expect(loesbar).toBeGreaterThan(10);
  });
});
describe('3–5 Verlässliche Prüfung', () => {
  const doppelt = () => {
    const p = klein();
    p.unterricht = [
      u('x', ['1a', '1b'], 'd', [], 1, {
        gruppen: [
          { fachId: 'f-d', lehrerIds: ['A'], raumId: null },
          { fachId: 'f-m', lehrerIds: ['A'], raumId: null },
        ],
      }),
    ];
    return p;
  };
  it('3: Lehrkraft in zwei gleichzeitigen Gruppen wird nicht geplant und immer gemeldet', () => {
    const p = doppelt();
    expect(plane(p, grenzen).offen).toHaveLength(1);
    p.plaetze = [platz('x', 0, 0)];
    expect(
      fehler(p)
        .map(m => m.text)
        .join(),
    ).toContain('zwei gleichzeitigen Gruppen');
  });
  it('4: Zusatzförderung ohne Klassenunterricht bleibt offen und wird erklärt', () => {
    const p = klein();
    nurFrei(
      p,
      'l:A',
      WOCHE.flatMap(t => [0, 1, 2].map(s => t + '-' + s)),
    );
    nurFrei(
      p,
      'l:B',
      WOCHE.flatMap(t => [3, 4, 5].map(s => t + '-' + s)),
    );
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 1), u('f', ['1a'], 'foe', ['B'], 1, { zusatz: true })];
    const e = plane(p, grenzen);
    expect(e.offen.map(x => x.uId)).toEqual(['f']);
    expect(erklaere({ ...p, plaetze: e.plaetze }, p.unterricht[1], 1).gruende.join()).toContain('keinen Unterricht');
    p.unterricht[0].stunden = 2;
    p.plaetze = [platz('f', 0, 5)];
    p.sperren['k:k-1a'] = { '0-5': 0 };
    expect(fehler(p).length).toBeGreaterThan(0);
  });
  it('5: nicht mehr füllbare Lücke ist trotz offener Stunden ein Fehler, füllbare eine Warnung', () => {
    const p = klein();
    schalteRegel(p, 'luecken');
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 3)];
    p.plaetze = [platz('x', 0, 0), platz('x', 0, 2)];
    expect(
      pruefePlan(p)
        .filter(m => m.regel === 'luecken')
        .map(m => m.stufe),
    ).toEqual(['warnung']);
    p.sperren['l:A'] = { '0-1': 2 };
    expect(fehler(p).map(m => m.regel)).toEqual(['luecken']);
  });
  it('5: zu langer Tag und Religion mitten im Tag sind auch bei offenen Stunden Fehler', () => {
    const p = klein();
    schalteRegel(p, 'tageslaenge');
    schalteRegel(p, 'letzte');
    p.tageslaenge[1] = { min: 0, max: 2 };
    p.unterricht = [u('r', ['1a'], 'rk', ['B'], 1), u('x', ['1a'], 'd', ['A'], 3)];
    p.plaetze = [platz('r', 0, 0), platz('x', 0, 1), platz('x', 0, 2)];
    expect(
      fehler(p)
        .map(m => m.regel)
        .sort(),
    ).toEqual(['letzte', 'tageslaenge']);
  });
});
describe('7–12 Regeln, Zeiten, Aufteilen', () => {
  it('7: Reihenfolge paralleler Gruppen ist egal', () => {
    const f = (a: string, b: string) => {
      const p = klein();
      schalteRegel(p, 'hauptFrueh');
      schalteRegel(p, 'fachProTag');
      p.unterricht = [
        u('x', ['1a'], a, [], 3, { gruppen: [a, b].map((y, i) => ({ fachId: 'f-' + y, lehrerIds: ['AB'[i]], raumId: null })) }),
      ];
      p.plaetze = [3, 4, 5].map(s => platz('x', 0, s));
      return [
        fehler(p)
          .map(m => m.regel)
          .sort(),
        vorpruefung(p)
          .filter(m => /Mathematik|Kunst/.test(m.text))
          .map(m => m.text)
          .sort(),
      ];
    };
    expect(f('ku', 'm')).toEqual(f('m', 'ku'));
    expect(f('ku', 'm')[0]).toContain('hauptFrueh');
  });
  it('8: überschneidende Uhrzeiten sind ein Fehler', () => {
    const p = klein();
    p.stunden[1].start = '08:20';
    expect(
      vorpruefung(p)
        .filter(m => m.stufe === 'fehler')
        .map(m => m.text)
        .join(),
    ).toContain('überschneiden');
  });
  it('9: Aufteilen erhält gesetzte und fixierte Stunden', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'ku', ['A'], 2, { doppel: 1 })];
    p.plaetze = [platz('x', 1, 2, 2, true)];
    const id = teileUnterricht(p, 'x');
    bereinige(p);
    expect(p.unterricht.map(x => [x.stunden, x.doppel])).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(p.plaetze.map(x => [x.uId, x.tag, x.stunde, x.laenge, x.fix])).toEqual([
      ['x', 1, 2, 1, true],
      [id, 1, 3, 1, true],
    ]);
    for (let n = 2; n <= 9; n++)
      for (let d = 0; d <= n >> 1; d++) {
        const q = klein();
        q.unterricht = [u('x', ['1a'], 'd', ['A'], n, { doppel: d })];
        q.plaetze = bloecke(q.unterricht[0]).map((l, i) => platz('x', i % 5, 2 * Math.floor(i / 5), l));
        teileUnterricht(q, 'x');
        bereinige(q);
        expect([n, d, q.unterricht.reduce((a, x) => a + x.stunden, 0), q.plaetze.reduce((a, x) => a + x.laenge, 0)]).toEqual([
          n,
          d,
          n,
          n,
        ]);
      }
  });
  it('9: Doppelstunde auflösen behält beide Stunden im Plan', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'ku', ['A'], 2, { doppel: 0 })];
    p.plaetze = [platz('x', 1, 2, 2, true)];
    bereinige(p);
    expect(p.plaetze.map(x => [x.stunde, x.laenge, x.fix])).toEqual([
      [2, 1, true],
      [3, 1, true],
    ]);
  });
  it('11: Zielbewertung nennt Pflichtverletzungen', () => {
    const p = klein();
    schalteRegel(p, 'freieTage');
    p.lehrer[0].freieTage = 1;
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 5)];
    p.plaetze = [0, 1, 2, 3].map(t => platz('x', t, 0));
    const b = bewertePlatz(p, p.unterricht[0], 4, 0, 1, null);
    expect(b.map(k => [k.hart, k.pflicht])).toEqual([[false, true]]);
    expect(bewertePlatz(p, p.unterricht[0], 0, 1, 1, null)).toEqual([]);
    const q = klein();
    schalteRegel(q, 'luecken');
    q.unterricht = [u('x', ['1a'], 'd', ['A'], 2)];
    q.plaetze = [platz('x', 0, 0)];
    expect(bewertePlatz(q, q.unterricht[0], 0, 2, 1, null).some(k => k.pflicht)).toBe(true);
  });
  it('12: ungleiche Kursstunden werden getrennt angelegt', () => {
    const f = (rk: number, re: number) => {
      const p = klein();
      p.klassen = p.klassen.slice(0, 1);
      p.tafel.soll[1] = { 'f-rk': rk, 'f-re': re };
      ausStundentafel(p);
      return p.unterricht.map(x => [x.stunden, x.gruppen.map(g => g.fachId)]);
    };
    expect(f(2, 0)).toEqual([[2, ['f-rk']]]);
    expect(f(2, 1)).toEqual([
      [1, ['f-rk', 'f-re']],
      [1, ['f-rk']],
    ]);
    expect(f(2, 2)).toEqual([[2, ['f-rk', 'f-re']]]);
  });
});
describe('15–20 Import, Texte, Darstellung', () => {
  it('15: beschädigte Dateien werden abgelehnt', () => {
    const f = (a: (p: any, pr: any) => void) => {
      const d: any = beispielProjekt();
      a(d.plaene[0], d);
      return () => importiere(JSON.stringify(d));
    };
    for (const a of [
      (p: any) => {
        p.unterricht[1].id = p.unterricht[0].id;
      },
      (p: any) => {
        p.lehrer[1].id = p.lehrer[0].id;
      },
      (p: any) => {
        p.lehrer[0].deputat = -5;
      },
      (p: any) => {
        p.raeume[0].kapazitaet = 0;
      },
      (p: any) => {
        p.tafel.soll[1]['f-d'] = 'x';
      },
      (p: any) => {
        p.tafel.gesamt[1] = { min: 9, max: 2 };
      },
      (p: any) => {
        p.unterricht[0].doppel = -1;
      },
      (p: any) => {
        p.stunden[0].start = '99:99';
      },
      (p: any) => {
        p.unterricht[0].zusatz = 'ja';
      },
      (p: any) => {
        p.sperren['l:l-Amb'] = { '0-0': 7 };
      },
      (_: any, d: any) => {
        d.plaene.push(structuredClone(d.plaene[0]));
      },
    ])
      expect(f(a), String(a)).toThrow(/beschädigt/);
    expect(f(() => {})).not.toThrow();
  });
  it('16: gesperrte Stunde einer Doppelstunde wird richtig benannt', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'ku', ['A'], 2, { doppel: 1 })];
    p.sperren['l:A'] = { '0-1': 2 };
    expect(pruefePlatz(p, p.unterricht[0], 0, 0, 2)[0].text).toContain('Mo 2. Std.');
  });
  it('17: gleichzeitige Einträge überdecken sich nie', () => {
    const pl = [platz('k', 0, 0, 2), platz('a', 0, 0), platz('b', 0, 1), platz('c', 0, 3)];
    for (const l of [pl, [...pl].reverse(), [pl[1], pl[2], pl[0], pl[3]]]) {
      const s = verteileSpuren(l);
      expect(s.map(x => [x.platz.uId, x.spuren]).sort()).toEqual([
        ['a', 2],
        ['b', 2],
        ['c', 1],
        ['k', 2],
      ]);
      for (const a of s)
        for (const b of s)
          if (a !== b && a.platz.stunde < b.platz.stunde + b.platz.laenge && b.platz.stunde < a.platz.stunde + a.platz.laenge)
            expect(a.spur / a.spuren).not.toBe(b.spur / b.spuren);
    }
  });
  it('18: ausgeschaltete Regel verursacht keinerlei Kosten', () => {
    const p = klein();
    p.unterricht = [u('r', ['1a'], 'rk', ['B'], 1), u('x', ['1a'], 'd', ['A'], 5)];
    const f = (seed: number) => plane(p, { ...grenzen, seed }).zuege;
    for (const s of zehn) expect(f(s)).toBeLessThan(2000);
  });
  it('20: tatsächlicher Unterricht wird mit der eigenen Stundentafel verglichen', () => {
    const p = leererPlan();
    ausStundentafel(p);
    const w = () => vorpruefung(p).filter(m => m.text.includes('zusammen 11')).length;
    expect(w()).toBe(0);
    p.unterricht.find(x => x.klassenIds[0] === 'k-2a' && x.gruppen[0].fachId === 'f-d')!.stunden = 5;
    expect(w()).toBe(1);
  });
  describe('Vorprüfung: späte Stunden reichen nicht für die freien Tage', () => {
    /** A braucht 20 Stunden an vier Tagen mit fünf Stunden. Eine Klasse mit 21 Stunden hat nur einmal eine fünfte Stunde. */
    function knapp(klassen: string[]) {
      const p = klein();
      p.stunden = p.stunden.slice(0, 5);
      for (const id of ['luecken', 'beginn', 'tageslaenge', 'freieTage'] as const) p.regeln[id].modus = 'pflicht';
      p.tageslaenge[1] = { min: 4, max: 5 };
      p.lehrer[0].freieTage = 1;
      p.unterricht = klassen.flatMap(k => [
        u('a' + k, [k], 'd', ['A'], 20 / klassen.length),
        u('b' + k, [k], 'm', ['B'], 21 - 20 / klassen.length),
      ]);
      return p;
    }
    const gemeldet = (p: Plan) => vorpruefung(p).filter(m => m.stufe === 'fehler' && m.text.includes('späten Stunden'));
    it('meldet den unmöglichen Fall', () => {
      expect(gemeldet(knapp(['1a', '1b']))).toHaveLength(1);
      expect(gemeldet(knapp(['1a', '1b']))[0].ziel).toEqual({ art: 'l', id: 'A' });
    });
    it('schweigt, sobald eine der Voraussetzungen fehlt', () => {
      for (const id of ['luecken', 'beginn', 'freieTage'] as const) {
        const p = knapp(['1a', '1b']);
        p.regeln[id].modus = 'wunsch';
        expect([id, gemeldet(p)]).toEqual([id, []]);
      }
      const p = knapp(['1a', '1b']);
      for (const x of p.unterricht) if (x.id.startsWith('b')) x.stunden += 2;
      expect(gemeldet(p)).toEqual([]);
    });
  });
});
