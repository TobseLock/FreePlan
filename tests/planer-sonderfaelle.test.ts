import { describe, expect, it } from 'vitest';
import { bereinige } from '../src/core/aenderungen';
import { plane } from '../src/core/planer';
import { pruefePlan } from '../src/core/pruefung';
import { harteVerstoesse, klein, u, zufallszahlen } from './hilfe';

describe('Sonderfälle', () => {
  it('unlösbar: Überzähliges bleibt offen, Rest ist sauber', () => {
    const p = klein();
    p.stunden = p.stunden.slice(0, 2);
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 7), u('y', ['1b'], 'd', ['A'], 6)];
    const e = plane(p, { ms: 1e9, maxZuege: 50000 });
    expect(e.plaetze.length).toBe(10);
    expect(e.offen.length).toBe(3);
    expect(harteVerstoesse(p, e.plaetze)).toEqual([]);
  });
  it('ganz gesperrte Lehrkraft: Stunde bleibt offen', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 1)];
    p.sperren['l:A'] = {};
    for (let t = 0; t < 5; t++) for (let s = 0; s < 6; s++) p.sperren['l:A'][t + '-' + s] = 2;
    const e = plane(p, { ms: 1e9, maxZuege: 1000 });
    expect(e.plaetze).toEqual([]);
    expect(e.offen).toEqual([{ uId: 'x', laenge: 1 }]);
  });
  it('widersprüchlich fixierte Stunden werden nicht heimlich verschoben', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 1), u('y', ['1b'], 'd', ['A'], 1)];
    p.plaetze = ['x', 'y'].map(i => ({ id: 'p' + i, uId: i, tag: 0, stunde: 0, laenge: 1, fix: true }));
    expect(plane(p, { ms: 1e9, maxZuege: 1000 }).plaetze).toEqual(p.plaetze);
    expect(pruefePlan(p).some(m => m.stufe === 'fehler')).toBe(true);
  });
  it('Kopplung liegt gleichzeitig, am Tagesende und zählt je Klasse einmal', () => {
    const p = klein();
    p.regeln.luecken = { modus: 'pflicht', gewicht: 5 };
    p.regeln.letzte = { modus: 'pflicht', gewicht: 5 };
    p.unterricht = [
      u('r', ['1a', '1b'], 'rk', ['A'], 2, {
        gruppen: [
          { fachId: 'f-rk', lehrerIds: ['A'], raumId: null },
          { fachId: 'f-re', lehrerIds: ['B'], raumId: null },
        ],
      }),
      u('x', ['1a'], 'd', ['A'], 10),
      u('y', ['1b'], 'd', ['B'], 10),
    ];
    const e = plane(p, { ms: 1e9, maxZuege: 200000 });
    const q = { ...p, plaetze: e.plaetze };
    expect(e.offen).toEqual([]);
    expect(pruefePlan(q)).toEqual([]);
  });
  it('leerer Plan stürzt nicht ab', () => {
    expect(plane(klein(), { ms: 100 }).plaetze).toEqual([]);
  });
  it('zufällige Schulen: Ergebnis nie mit Doppelbelegung, Prüfung und Planer einig', () => {
    const r = zufallszahlen(7);
    for (let i = 0; i < 25; i++) {
      const p = klein();
      p.stunden = p.stunden.slice(0, 3 + r(4));
      const F = ['d', 'm', 'su', 'ku', 'sp', 'sw', 'rk'];
      p.unterricht = Array.from({ length: 5 + r(8) }, (_, j) => {
        const st = 1 + r(5);
        return u('u' + j, r(5) ? [r(2) ? '1a' : '1b'] : ['1a', '1b'], F[r(7)], r(6) ? [r(2) ? 'A' : 'B'] : [], st, {
          doppel: r(Math.floor(st / 2) + 1),
          zusatz: r(8) === 0,
        });
      });
      for (const k of ['l:A', 'l:B', 'k:k-1a', 'r:r-halle']) {
        p.sperren[k] = {};
        for (let j = r(8); j > 0; j--) p.sperren[k][r(5) + '-' + r(p.stunden.length)] = 1 + r(2);
      }
      bereinige(p);
      const e = plane(p, { ms: 1e9, maxZuege: 15000, seed: i });
      expect(harteVerstoesse(p, e.plaetze)).toEqual([]);
      expect(
        pruefePlan({ ...p, plaetze: e.plaetze }).filter(
          m => m.stufe === 'fehler' && /unterrichtet|hat .* schon|belegt|gesperrt/.test(m.text),
        ),
      ).toEqual([]);
      expect(e.plaetze.length + e.offen.length).toBe(p.unterricht.reduce((a, x) => a + x.stunden - x.doppel, 0));
    }
  });
});
