/** Schlussbereinigung: Offenes wird gesetzt, indem andere Blöcke gemeinsam ausweichen. Alle Zwischenstände sind absichtlich kaputt. */
import { describe, expect, it } from 'vitest';
import type { Plan, Platz, Unterricht } from '../src/core/types';
import { bereinigeErgebnis, plane } from '../src/core/planer';
import { pruefePlan } from '../src/core/pruefung';
import { bereinige } from '../src/core/aenderungen';
import { harteVerstoesse, klein, u } from './hilfe';

const pl = (uId: string, stunde: number, laenge = 1, x: Partial<Platz> = {}): Platz => ({
  id: 'P-' + uId,
  uId,
  tag: 0,
  stunde,
  laenge,
  fix: false,
  ...x,
});
/** Sperrt für diesen Schlüssel alles außer den genannten Montagsstunden. */
const nur = (p: Plan, key: string, ...frei: number[]) => {
  p.sperren[key] = {};
  for (let t = 0; t < 5; t++)
    for (let s = 0; s < p.stunden.length; s++) if (t || !frei.includes(s)) p.sperren[key][t + '-' + s] = 2;
};
const lehrer = (p: Plan, n: number) => {
  p.lehrer = Array.from({ length: n }, (_, i) => ({ ...p.lehrer[0], id: 'L' + i, kuerzel: 'L' + i }));
};
const wo = (e: Platz[]) => Object.fromEntries(e.map(x => [x.uId, x.stunde]));
/** Gilt nach jeder Bereinigung: nichts doppelt, jeder Block höchstens einmal, IDs und Längen unverändert, Fixes liegt still. */
const pruefe = (p: Plan, roh: Platz[], e: Platz[]) => {
  const alt = new Map(roh.map(x => [x.id, x]));
  expect(harteVerstoesse(p, e)).toEqual([]);
  expect(new Set(e.map(x => x.id)).size).toBe(e.length);
  for (const x of e) {
    const a = alt.get(x.id)!;
    expect([a.uId, a.laenge, a.fix]).toEqual([x.uId, x.laenge, x.fix]);
  }
  for (const x of roh.filter(y => y.fix)) expect(e.find(y => y.id === x.id)).toEqual(x);
};
/** L0 liegt fest auf der 1. Stunde, jede weitere Lehrkraft kann nur auf zwei benachbarte. Eine Lösung verlangt, dass alle rücken. */
function kette(tiefe: number) {
  const p = klein();
  p.klassen.length = 1;
  lehrer(p, tiefe + 2);
  p.unterricht = p.lehrer.map((l, i) => {
    nur(p, 'l:' + l.id, i, ...(i ? [i - 1] : []));
    return u('U' + i, ['1a'], 'd', [l.id], 1);
  });
  const roh = p.lehrer.map((_, i) => pl('U' + i, Math.max(0, i - 1), 1, { fix: i === 0 }));
  p.plaetze = [roh[0]];
  return { p, roh };
}

describe('Tauschketten', () => {
  it.each([1, 2, 3, 4])('Tiefe %i wird vollständig gesetzt', t => {
    const { p, roh } = kette(t);
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual(Object.fromEntries(roh.map((x, i) => [x.uId, i])));
  });
  it.each([1, 2, 3, 4])('Tiefe %i mit gesperrtem Ende: genau einer bleibt offen, der Rest bleibt gültig', t => {
    const { p, roh } = kette(t);
    p.sperren['k:k-1a'] = { ['0-' + (t + 1)]: 2 };
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(e).toHaveLength(roh.length - 1);
  });
  it('Kreis ohne freien Platz endet, statt endlos zu tauschen', () => {
    const p = klein();
    p.klassen.length = 1;
    lehrer(p, 4);
    p.unterricht = p.lehrer.map((l, i) => {
      nur(p, 'l:' + l.id, 0, 1, 2);
      return u('U' + i, ['1a'], 'd', [l.id], 1);
    });
    const roh = [0, 1, 2, 0].map((s, i) => pl('U' + i, s));
    const t = performance.now();
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(e).toHaveLength(3);
    expect(performance.now() - t).toBeLessThan(1000);
  });
  it('Abbruch an jeder Stelle hinterlässt einen gültigen Stand', () => {
    const { p, roh } = kette(4);
    const voll = [0, 1, 2, 3, 4, 5, 6, 8, 12, 50].map(versuche => {
      const e = bereinigeErgebnis(p, roh, false, { versuche });
      pruefe(p, roh, e);
      expect(e.length).toBeGreaterThanOrEqual(roh.length - 2);
      return e.length;
    });
    expect(voll[0]).toBeLessThan(roh.length);
    expect(voll.at(-1)).toBe(roh.length);
  });
});

describe('Tauschketten mit besonderen Blöcken', () => {
  it('Doppelstunde verdrängt zwei Einzelstunden gleichzeitig', () => {
    const p = klein();
    p.klassen.length = 1;
    lehrer(p, 3);
    nur(p, 'l:L0', 0, 1);
    nur(p, 'l:L1', 0, 2);
    nur(p, 'l:L2', 1, 3);
    p.unterricht = [
      u('D', ['1a'], 'd', ['L0'], 2, { doppel: 1 }),
      u('a', ['1a'], 'm', ['L1'], 1),
      u('b', ['1a'], 'su', ['L2'], 1),
    ];
    const roh = [pl('D', 0, 2), pl('a', 0), pl('b', 1)];
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual({ D: 0, a: 2, b: 3 });
  });
  it('Kopplung: Hindernisse in zwei Klassen weichen gemeinsam, eins davon über eine weitere Stunde', () => {
    const p = klein();
    lehrer(p, 5);
    nur(p, 'l:L0', 0);
    nur(p, 'l:L2', 0, 1);
    nur(p, 'l:L3', 0, 1);
    nur(p, 'l:L4', 1, 2);
    p.unterricht = [
      u('R', ['1a', '1b'], 'rk', [], 1, {
        gruppen: [
          { fachId: 'f-rk', lehrerIds: ['L0'], raumId: null },
          { fachId: 'f-re', lehrerIds: ['L1'], raumId: null },
        ],
      }),
      u('a', ['1a'], 'd', ['L2'], 1),
      u('b', ['1b'], 'd', ['L3'], 1),
      u('c', ['1b'], 'm', ['L4'], 1),
    ];
    const roh = [pl('R', 0), pl('a', 0), pl('b', 0), pl('c', 1)];
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual({ R: 0, a: 1, b: 1, c: 2 });
  });
  it.each([1, 2])('Raum für %i Gruppen: es weicht nur, wer muss', kap => {
    const p = klein();
    p.klassen = [...p.klassen, { ...p.klassen[0], id: 'k-1c', name: '1c' }];
    lehrer(p, 3);
    p.raeume.find(r => r.id === 'r-halle')!.kapazitaet = kap;
    nur(p, 'l:L0', 0, 1, 2);
    nur(p, 'l:L1', 0, 1, 2);
    nur(p, 'l:L2', 0);
    p.unterricht = ['1a', '1b', '1c'].map((k, i) => u('S' + i, [k], 'sp', ['L' + i], 1));
    const roh = [0, 1, 2].map(i => pl('S' + i, 0));
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(e).toHaveLength(3);
    expect(wo(e).S2).toBe(0);
    expect(e.filter(x => x.stunde === 0)).toHaveLength(kap);
  });
  it('Förderung zieht mit, wenn ihr Klassenunterricht für eine Kette weichen muss', () => {
    const p = klein();
    p.klassen.length = 1;
    lehrer(p, 3);
    nur(p, 'l:L0', 1);
    nur(p, 'l:L1', 1, 2);
    nur(p, 'l:L2', 1, 2, 3);
    p.sperren['r:r-foe'] = { '0-1': 0 };
    p.unterricht = [
      u('x', ['1a'], 'd', ['L0', 'L2'], 1),
      u('y', ['1a'], 'm', ['L1'], 1),
      u('F', ['1a'], 'foe', ['L2'], 1, { zusatz: true }),
    ];
    const roh = [pl('x', 1), pl('y', 1), pl('F', 1)];
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual({ x: 1, y: 2, F: 2 });
  });
  it('liegengebliebene Förderung wird nachgezogen, wenn sonst kein Tausch aufgeht', () => {
    const p = klein();
    lehrer(p, 4);
    nur(p, 'l:L0', 0, 2);
    nur(p, 'l:L1', 0, 2);
    nur(p, 'l:L2', 0);
    nur(p, 'k:k-1b', 0);
    p.klassen[0].leitungIds = [];
    p.unterricht = [
      u('a', ['1a'], 'd', ['L0'], 1),
      u('F', ['1a'], 'foe', ['L1'], 1, { zusatz: true }),
      u('N', ['1b'], 'm', ['L2', 'L0'], 1),
    ];
    const roh = [pl('a', 0), pl('F', 0), pl('N', 0)];
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual({ a: 2, F: 2, N: 0 });
  });
  it('nur Offene ergänzen: Vorhandenes weicht nie, neu Gesetztes schon', () => {
    const { p, roh } = kette(2);
    p.plaetze = [roh[0], (roh[1] = { ...roh[1], stunde: 1 }), (roh[2] = { ...roh[2], stunde: 2 })];
    roh[3] = { ...roh[3], stunde: 2 };
    const e = bereinigeErgebnis(p, roh, true);
    pruefe(p, roh, e);
    for (const x of p.plaetze) expect(e).toContainEqual(x);
    expect(wo(e).U3).toBe(3);
    const eng = kette(2);
    eng.p.plaetze = [eng.roh[0], { ...eng.roh[2], stunde: 1 }];
    const r2 = [eng.roh[0], eng.p.plaetze[1], eng.roh[1]];
    const e2 = bereinigeErgebnis(eng.p, r2, true);
    for (const x of eng.p.plaetze) expect(e2).toContainEqual(x);
    expect(wo(e2).U1).toBeUndefined();
  });
});

describe('Rangfolge und Verlässlichkeit', () => {
  it('unter mehreren Umverteilungen gewinnt die ohne Pflichtverletzung, auch gegen Wünsche', () => {
    const p = klein();
    p.klassen.length = 1;
    lehrer(p, 3);
    p.regeln.hauptFrueh = { modus: 'pflicht', gewicht: 5 };
    p.regeln.ungern = { modus: 'wunsch', gewicht: 10 };
    p.faecher.forEach(f => {
      f.hauptfach = f.id === 'f-m';
    });
    nur(p, 'l:L0', 0);
    nur(p, 'l:L1', 0, 2, 5);
    p.sperren['l:L1']['0-2'] = 1;
    p.unterricht = [u('x', ['1a'], 'su', ['L0'], 1), u('m', ['1a'], 'm', ['L1'], 1)];
    const roh = [pl('x', 0), pl('m', 0)];
    const e = bereinigeErgebnis(p, roh, false);
    pruefe(p, roh, e);
    expect(wo(e)).toEqual({ x: 0, m: 2 });
  });
  it('lieber Pflichtregel verletzen als eine Stunde offen lassen', () => {
    const p = klein();
    p.klassen.length = 1;
    lehrer(p, 2);
    p.regeln.hauptFrueh = { modus: 'pflicht', gewicht: 5 };
    p.faecher.forEach(f => {
      f.hauptfach = f.id === 'f-m';
    });
    nur(p, 'l:L0', 0);
    nur(p, 'l:L1', 0, 5);
    p.unterricht = [u('x', ['1a'], 'su', ['L0'], 1), u('m', ['1a'], 'm', ['L1'], 1)];
    const e = bereinigeErgebnis(p, [pl('x', 0), pl('m', 0)], false);
    expect(wo(e)).toEqual({ x: 0, m: 5 });
  });
  it('Vergleich mit vollständigem Durchprobieren: Lösbares wird auch aus kaputten Ständen vollständig', () => {
    let z = 5;
    const r = (n: number) => {
      z = (z * 1103515245 + 12345) % 2147483648;
      return Math.floor((z / 2147483648) * n);
    };
    let loesbar = 0;
    let schwer = 0;
    for (let i = 0; i < 300; i++) {
      const p = klein();
      p.stunden = p.stunden.slice(0, 5);
      lehrer(p, 3);
      const N = 5;
      p.unterricht = Array.from({ length: N }, (_, j): Unterricht => {
        const d = r(4) === 0;
        return u(
          'u' + j,
          r(5) ? [r(2) ? '1a' : '1b'] : ['1a', '1b'],
          ['d', 'm', 'sp', 'su'][r(4)],
          [...new Set(['L' + r(3), ...(r(5) ? [] : ['L' + r(3)])])],
          d ? 2 : 1,
          { doppel: d ? 1 : 0, zusatz: !d && j === N - 1 && r(2) === 0 },
        );
      });
      for (const l of p.lehrer) nur(p, 'l:' + l.id, ...[0, 1, 2, 3, 4].filter(() => r(4) > 0));
      for (const k of p.klassen) nur(p, 'k:' + k.id, 0, 1, 2, 3, 4);
      bereinige(p);
      const len = p.unterricht.map(x => (x.doppel ? 2 : 1));
      const roh = p.unterricht.map((x, j) => pl(x.id, r(6 - len[j]), len[j]));
      const gibt = (j: number, da: Platz[]): boolean => {
        if (j === N) return !harteVerstoesse(p, da).length;
        for (let s = 0; s + len[j] <= 5; s++) {
          const n = [...da, pl('u' + j, s, len[j])];
          if (!harteVerstoesse(p, n).some(f => f !== 'Zusatz ohne Unterricht') && gibt(j + 1, n)) return true;
        }
        return false;
      };
      const e = bereinigeErgebnis(p, roh, false);
      pruefe(p, roh, e);
      if (!gibt(0, [])) continue;
      loesbar++;
      if (harteVerstoesse(p, roh).length > 1) schwer++;
      expect([i, e.length]).toEqual([i, N]);
    }
    expect(loesbar).toBeGreaterThan(80);
    expect(schwer).toBeGreaterThan(50);
  });
  it('gleicher Startwert, gleiches Ergebnis; angegebene Güte stimmt mit der Prüfung überein', () => {
    const { p } = kette(3);
    const a = plane(p, { ms: 1e9, maxZuege: 3000, seed: 4 });
    const b = plane(p, { ms: 1e9, maxZuege: 3000, seed: 4 });
    const ort = (e: Platz[]) => e.map(x => [x.uId, x.tag, x.stunde]);
    expect(ort(a.plaetze)).toEqual(ort(b.plaetze));
    expect(a.guete).toEqual([0, 0, 0]);
    expect(pruefePlan({ ...p, plaetze: a.plaetze })).toEqual([]);
  });
});
