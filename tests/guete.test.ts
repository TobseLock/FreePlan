/** Die Güte entscheidet, welcher Lauf gewinnt. Sie muss deshalb genau das zählen, was im fertigen Plan wirklich fehlt. */
import { describe, expect, it } from 'vitest';
import { bewerte, plane } from '../src/core/planer';
import { pruefePlan } from '../src/core/pruefung';
import { planeMehrfach, type Arbeiter } from '../src/core/mehrfach';
import type { Plan, Platz, RegelId } from '../src/core/types';
import { harteVerstoesse, klein, nurFrei, platz, u, zufallszahlen } from './hilfe';

const grenzen = { ms: 1e9, maxZuege: 6000 };
const offeneStunden = (p: Plan, plaetze: Platz[]) =>
  p.unterricht.reduce((n, x) => n + x.stunden, 0) - plaetze.reduce((n, x) => n + x.laenge, 0);
/** Zwei Klassen, eine Lehrkraft mit einem einzigen freien Platz: eine Stunde bleibt zwangsläufig offen. */
function einPlatz() {
  const p = klein();
  nurFrei(p, 'l:A', ['0-0']);
  p.unterricht = [u('x', ['1a'], 'd', ['A'], 1), u('y', ['1b'], 'd', ['A'], 1)];
  return p;
}
/** Einzel- und Doppelstunden, die zusammen nicht in die freien Zeiten passen. */
function ueberbucht() {
  const p = klein();
  nurFrei(p, 'l:A', ['0-0', '0-1', '0-2', '1-0', '1-1']);
  nurFrei(p, 'l:B', ['0-1', '0-2', '0-3', '1-1']);
  p.unterricht = [
    u('a', ['1a'], 'd', ['A'], 4, { doppel: 1 }),
    u('b', ['1b'], 'm', ['A'], 3, { doppel: 1 }),
    u('c', ['1a'], 'su', ['B'], 3, { doppel: 1 }),
    u('d', ['1b'], 'ku', ['A', 'B'], 1),
  ];
  return p;
}

describe('Güte des Ergebnisses', () => {
  it('ein unvollständiger Plan gilt nie als perfekt', () => {
    const e = plane(einPlatz(), grenzen);
    expect(e.offen).toHaveLength(1);
    expect(e.guete).toEqual([1, 0, 0]);
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('Startwert %i: erste Zahl sind genau die offenen Stunden', seed => {
    const p = ueberbucht();
    const e = plane(p, { ...grenzen, seed });
    expect(e.guete[0]).toBe(offeneStunden(p, e.plaetze));
    expect(e.offen.reduce((n, x) => n + x.laenge, 0)).toBe(offeneStunden(p, e.plaetze));
  });
  it('eine fixierte Stunde in einer Sperrzeit zählt als Fehler, je Beteiligtem und Stunde', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'ku', ['A'], 2, { doppel: 1 })];
    p.plaetze = [platz('x', 0, 0, 2, true)];
    expect(bewerte(p, p.plaetze)).toEqual([0, 0, 0]);
    p.sperren['l:A'] = { '0-1': 2 };
    expect(bewerte(p, p.plaetze)).toEqual([1, 0, 0]);
    p.sperren['k:k-1a'] = { '0-0': 2, '0-1': 1 };
    expect(bewerte(p, p.plaetze)[0]).toBe(2);
    expect(plane(p, grenzen).guete[0]).toBe(2);
  });
  it('ein fast freier Tag ist besser als ein voller, aber nie so gut wie ein freier', () => {
    const p = klein();
    p.regeln.freieTage.modus = 'pflicht';
    p.lehrer[0].freieTage = 1;
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 10)];
    const pflicht = (jeTag: number[]) =>
      bewerte(
        p,
        jeTag.flatMap((n, tag) => Array.from({ length: n }, (_, stunde) => platz('x', tag, stunde))),
      )[1];
    expect(pflicht([3, 3, 2, 2, 0])).toBe(0);
    expect(pflicht([3, 2, 2, 2, 1])).toBeGreaterThan(0);
    expect(pflicht([3, 2, 2, 2, 1])).toBeLessThan(pflicht([2, 2, 2, 2, 2]));
  });
  it('auch Fortschrittsmeldungen zählen herausgenommene Stunden mit', () => {
    const gemeldet: number[] = [];
    plane(einPlatz(), { ms: 1500, fortschritt: f => gemeldet.push(f.hart) });
    expect(gemeldet.length).toBeGreaterThan(1);
    expect(Math.min(...gemeldet)).toBe(1);
  });
  it('mehrere echte Läufe: es gewinnt immer der mit den wenigsten offenen Stunden', () => {
    const p = ueberbucht();
    const offen: number[] = [];
    let gewinner: Platz[] | null = null;
    /** Rechnet erst bei `los`, sonst wie der Worker im Browser */
    const wartend: (() => void)[] = [];
    const neu = (): Arbeiter => {
      const a: Arbeiter = {
        onmessage: null,
        onerror: null,
        terminate() {},
        postMessage(d: any) {
          wartend.push(() => {
            const ergebnis = plane(d.plan, { ...d.optionen, ms: 1e9, maxZuege: 40 });
            offen.push(offeneStunden(p, ergebnis.plaetze));
            a.onmessage!({ data: { typ: 'fertig', ergebnis } } as MessageEvent);
          });
        },
      };
      return a;
    };
    for (let seed = 1; seed <= 30; seed++) {
      wartend.length = offen.length = 0;
      gewinner = null;
      planeMehrfach(
        neu,
        3,
        p,
        { seed },
        {
          fortschritt() {},
          fertig: x => {
            gewinner = x;
          },
          fehler: t => {
            throw new Error(t);
          },
        },
      );
      wartend.forEach(f => f());
      expect([seed, offeneStunden(p, gewinner!)]).toEqual([seed, Math.min(...offen)]);
    }
  });
  it('Planer und unabhängige Prüfung sind sich einig, ob eine Pflichtregel verletzt ist', () => {
    const zufall = zufallszahlen(5);
    const gezaehlt = { verletzt: 0, erfuellt: 0 };
    for (let i = 0; i < 400; i++) {
      const p = klein();
      for (const id of Object.keys(p.regeln) as RegelId[]) p.regeln[id].modus = zufall(4) ? 'aus' : 'pflicht';
      p.klassen[0].leitungIds = ['A'];
      p.tageslaenge[1] = { min: 0, max: 2 };
      p.lehrer[0].freieTage = 2;
      p.lehrer[1].maxTag = 2;
      p.unterricht = [
        u('a', ['1a'], 'd', ['A'], 3),
        u('b', ['1b'], 'rk', ['B'], 2),
        u('c', ['1a'], 'ku', ['B'], 2, { doppel: 1 }),
      ];
      const laengen = { a: [1, 1, 1], b: [1, 1], c: [2] };
      p.plaetze = Object.entries(laengen).flatMap(([id, l]) => l.map(laenge => platz(id, zufall(5), zufall(7 - laenge), laenge)));
      if (harteVerstoesse(p).length) continue;
      const verletzt = pruefePlan(p).filter(m => m.stufe === 'fehler');
      const [, pflicht] = bewerte(p, p.plaetze);
      expect([i, pflicht > 0]).toEqual([i, verletzt.length > 0]);
      gezaehlt[pflicht > 0 ? 'verletzt' : 'erfuellt']++;
    }
    expect(Math.min(gezaehlt.verletzt, gezaehlt.erfuellt)).toBeGreaterThan(20);
  });
});
