import { describe, expect, it } from 'vitest';
import { anzahlLaeufe, planeMehrfach, type Arbeiter } from '../src/core/mehrfach';
import type { Guete } from '../src/core/planer';
import type { Platz } from '../src/core/types';
import { klein } from './hilfe';

const stand = (id: string) => [{ id, uId: id, tag: 0, stunde: 0, laenge: 1, fix: false }] as Platz[];
function aufbau(n: number, kaputt: number[] = []) {
  const a: (Arbeiter & { aus: boolean; seed?: number })[] = [];
  const log: string[] = [];
  let i = 0;
  const stopp = planeMehrfach(
    () => {
      if (kaputt.includes(i++)) throw new Error('geht nicht');
      const x = {
        onmessage: null,
        onerror: null,
        aus: false,
        seed: undefined as number | undefined,
        postMessage(d: any) {
          x.seed = d.optionen.seed;
        },
        terminate() {
          x.aus = true;
        },
      } as (typeof a)[number];
      a.push(x);
      return x;
    },
    n,
    klein(),
    { seed: 5 },
    {
      fortschritt: f => log.push(`f ${f.anteil} ${f.hart} ${f.plaetze?.[0].id ?? '-'}`),
      fertig: p => log.push('fertig ' + p[0].id),
      fehler: t => log.push('fehler ' + t),
    },
  );
  const sende = (j: number, data: unknown) => a[j].onmessage!({ data } as MessageEvent);
  return {
    a,
    log,
    stopp,
    fertig: (j: number, guete: Guete, id: string) => sende(j, { typ: 'fertig', ergebnis: { guete, plaetze: stand(id) } }),
    fehler: (j: number) => sende(j, { typ: 'fehler', text: 'kaputt' }),
    f: (j: number, anteil: number, hart: number, id: string) =>
      sende(j, { typ: 'fortschritt', fortschritt: { anteil, hart, pflicht: 0, wunsch: 0, plaetze: stand(id) } }),
  };
}
describe('mehrere Läufe gleichzeitig', () => {
  it('lässt mindestens die Hälfte der Kerne frei', () =>
    expect([undefined, 1, 2, 4, 6, 8, 32].map(anzahlLaeufe)).toEqual([1, 1, 1, 2, 3, 3, 3]));
  it('wartet auf alle und nimmt das beste: offen vor Pflicht vor Wunsch', () => {
    const t = aufbau(3);
    expect(new Set(t.a.map(x => x.seed)).size).toBe(3);
    t.fertig(0, [1, 0, 0], 'A');
    t.fertig(1, [0, 1, 500], 'B');
    expect(t.log).toEqual([]);
    t.fertig(2, [0, 2, 0], 'C');
    expect(t.log).toEqual(['fertig B']);
    expect(t.a.every(x => x.aus)).toBe(true);
  });
  it('perfekter Plan beendet die übrigen Läufe sofort', () => {
    const t = aufbau(3);
    t.fertig(1, [0, 0, 0], 'B');
    t.fertig(0, [0, 0, 0], 'A');
    expect(t.log).toEqual(['fertig B']);
    expect(t.a.every(x => x.aus)).toBe(true);
  });
  it('Zwischenstand wird nie schlechter, Fortschritt richtet sich nach dem langsamsten', () => {
    const t = aufbau(2);
    t.f(0, 0.2, 3, 'A');
    t.f(1, 0.1, 5, 'B');
    t.f(1, 0.3, 1, 'C');
    expect(t.log).toEqual(['f 0 3 A', 'f 0.1 3 -', 'f 0.2 1 C']);
  });
  it('ein ausgefallener Lauf schadet nicht, erst wenn alle ausfallen, gibt es einen Fehler', () => {
    const t = aufbau(3, [0]);
    t.fehler(0);
    t.fertig(1, [0, 0, 7], 'A');
    expect(t.log).toEqual(['fertig A']);
    const s = aufbau(2);
    s.fehler(0);
    s.a[1].onerror!({} as ErrorEvent);
    expect(s.log).toEqual(['fehler kaputt']);
    expect(aufbau(2, [0, 1]).log).toEqual(['fehler Error: geht nicht']);
  });
  it('nach dem Abbrechen kommt nichts mehr', () => {
    const t = aufbau(2);
    t.stopp();
    t.fertig(0, [0, 0, 0], 'A');
    expect(t.log).toEqual([]);
    expect(t.a.every(x => x.aus)).toBe(true);
  });
});
