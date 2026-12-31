import { describe, expect, it } from 'vitest';
import { beispielProjekt } from '../src/core/beispielschule';
import type { Platz } from '../src/core/types';
import { bereinigeErgebnis, plane } from '../src/core/planer';
import { pruefePlan } from '../src/core/pruefung';
import { harteVerstoesse } from './hilfe';

const zuege = 700000;
const lange = { ms: 1e9, maxZuege: zuege };
describe('Beispielschule', () => {
  it.each([1, 2, 3, 4, 5])('Startwert %i: vollständig, konfliktfrei, alle Pflichtregeln erfüllt', seed => {
    const p = beispielProjekt().plaene[0];
    const e = plane(p, { ...lange, seed });
    const q = { ...p, plaetze: e.plaetze };
    expect(e.offen).toEqual([]);
    expect(harteVerstoesse(q)).toEqual([]);
    expect(
      pruefePlan(q)
        .filter(m => m.stufe === 'fehler')
        .map(m => m.text),
    ).toEqual([]);
    expect(e.plaetze.reduce((a, x) => a + x.laenge, 0)).toBe(p.unterricht.reduce((a, x) => a + x.stunden, 0));
  });
  it('Fortschrittsmeldungen bremsen nicht, Zwischenstände lassen sich gültig übernehmen', () => {
    const p = beispielProjekt().plaene[0];
    let n = 0;
    let roh: Platz[] | null = null;
    const t = performance.now();
    const e = plane(p, {
      ms: 3000,
      seed: 6,
      fortschritt: f => {
        n++;
        if (!roh && f.plaetze) roh = f.plaetze;
      },
    });
    expect(performance.now() - t).toBeLessThan(5000);
    expect(n).toBeGreaterThan(3);
    expect(e.offen).toEqual([]);
    expect(roh).not.toBeNull();
    expect(harteVerstoesse(p, bereinigeErgebnis(p, roh!, false))).toEqual([]);
  });
});
