import { describe, expect, it } from 'vitest';
import { beispielProjekt } from '../src/core/beispielschule';
import { plane } from '../src/core/planer';
import { harteVerstoesse } from './hilfe';

const lange = { ms: 1e9, maxZuege: 700000 };
describe('Beispielschule mit vorhandenen Stunden', () => {
  it('fixierte Stunden bleiben genau liegen', () => {
    const p = beispielProjekt().plaene[0];
    const a = plane(p, { ...lange, seed: 9 }).plaetze;
    p.plaetze = a.map((x, i) => ({ ...x, fix: i % 7 === 0 }));
    const b = plane(p, { ...lange, seed: 10 });
    for (const x of p.plaetze.filter(y => y.fix)) expect(b.plaetze.find(y => y.id === x.id)).toEqual(x);
    expect(harteVerstoesse(p, b.plaetze)).toEqual([]);
  });
  it('nur Offene ergänzen verschiebt nichts', () => {
    const p = beispielProjekt().plaene[0];
    p.plaetze = plane(p, { ...lange, seed: 3 }).plaetze.filter((_, i) => i % 10);
    const vor = structuredClone(p.plaetze);
    const e = plane(p, { ms: 1e9, maxZuege: 100000, seed: 4, nurOffene: true });
    for (const x of vor) expect(e.plaetze.find(y => y.id === x.id)).toEqual(x);
    expect(harteVerstoesse(p, e.plaetze)).toEqual([]);
    expect(e.offen).toEqual([]);
  });
});
