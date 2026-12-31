import { describe, expect, it } from 'vitest';
import { ausStundentafel, bereinige, kopierePlan } from '../src/core/aenderungen';
import { bloecke, klassenStunden } from '../src/core/modell';
import { exportiere, importiere } from '../src/core/projektdatei';
import { beispielProjekt } from '../src/core/beispielschule';
import { leererPlan, neuesProjekt } from '../src/core/vorgaben';
import { erklaere, pruefePlan, pruefePlatz } from '../src/core/pruefung';
import { pruefeTafel, vorpruefung } from '../src/core/vorpruefung';
import { klein, u } from './hilfe';

describe('Modell', () => {
  it('Doppelstunden werden richtig zerlegt', () => {
    expect(bloecke(u('x', ['1a'], 'd', [], 5, { doppel: 2 }))).toEqual([2, 2, 1]);
  });
  it('NRW-Stundentafel ist in sich stimmig', () => {
    expect(pruefeTafel(leererPlan())).toEqual([]);
    const p = leererPlan();
    p.tafel.soll[1]['f-d'] = 6;
    expect(pruefeTafel(p).join()).toContain('zusammen 12 statt 11');
  });
  it('Unterricht aus Stundentafel ergibt 21/23/26/26 Stunden und läuft nur einmal', () => {
    const p = leererPlan();
    expect(ausStundentafel(p)).toBeGreaterThan(0);
    expect(p.klassen.map(k => klassenStunden(p, k.id))).toEqual([21, 21, 21, 23, 23, 23, 26, 26, 26, 26, 26]);
    expect(ausStundentafel(p)).toBe(0);
  });
  it('Löschen einer Lehrkraft hinterlässt keine Verweise', () => {
    const p = beispielProjekt().plaene[0];
    p.lehrer = p.lehrer.filter(l => l.id !== 'l-Cre');
    bereinige(p);
    expect(JSON.stringify([p.unterricht, p.klassen, p.sperren])).not.toContain('l-Cre');
  });
  it('Weniger Wochenstunden: überzählige Plätze verschwinden, fixierte bleiben', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 2)];
    p.plaetze = [
      { id: '1', uId: 'x', tag: 0, stunde: 0, laenge: 1, fix: false },
      { id: '2', uId: 'x', tag: 1, stunde: 0, laenge: 1, fix: true },
    ];
    p.unterricht[0].stunden = 1;
    bereinige(p);
    expect(p.plaetze.map(x => x.id)).toEqual(['2']);
  });
  it('Halbjahr kopieren ist unabhängig', () => {
    const p = klein();
    const n = kopierePlan(p, '2', false);
    n.klassen[0].name = 'x';
    expect(p.klassen[0].name).toBe('1a');
    expect(n.id).not.toBe(p.id);
  });
});
describe('Datei', () => {
  it('Export und Import sind verlustfrei', () => {
    const p = beispielProjekt();
    expect(importiere(exportiere(p))).toEqual(p);
  });
  it.each([
    ['kein json', '{'],
    ['fremd', '{"a":1}'],
    ['neuer', JSON.stringify({ ...neuesProjekt(), version: 99 })],
    ['ohne Pläne', JSON.stringify({ ...neuesProjekt(), plaene: [] })],
  ])('lehnt ab: %s', (_n, t) => {
    expect(() => importiere(t)).toThrow();
  });
  it('lehnt beschädigte Teile ab', () => {
    for (const k of [
      'stunden',
      'klassen',
      'lehrer',
      'raeume',
      'faecher',
      'tafel',
      'unterricht',
      'plaetze',
      'sperren',
      'regeln',
      'tageslaenge',
    ]) {
      const p: any = beispielProjekt();
      delete p.plaene[0][k];
      expect(() => importiere(JSON.stringify(p)), k).toThrow(/beschädigt/);
    }
    const p: any = beispielProjekt();
    p.plaene[0].faecher[0].farbe = 'red;x';
    expect(() => importiere(JSON.stringify(p))).toThrow();
  });
});
describe('Klassenleitung und Teilzeit', () => {
  it('alte Projektdatei mit einer Klassenlehrkraft wird übernommen', () => {
    const p: any = beispielProjekt();
    p.version = 1;
    for (const k of p.plaene[0].klassen) {
      k.leitungId = k.leitungIds[0];
      delete k.leitungIds;
    }
    p.plaene[0].klassen[3].leitungId = null;
    const n = importiere(JSON.stringify(p));
    expect(n.version).toBe(3);
    expect(n.plaene[0].klassen[0]).toMatchObject({ leitungIds: ['l-Amb'] });
    expect(n.plaene[0].klassen[3].leitungIds).toEqual([]);
    expect(JSON.stringify(n)).not.toContain('leitungId"');
  });
  it('bei zwei Klassenlehrkräften genügt eine in der 1. Stunde', () => {
    const p = klein();
    p.regeln.leitungErste.modus = 'wunsch';
    p.klassen[0].leitungIds = ['A', 'B'];
    p.unterricht = [u('x', ['1a'], 'd', ['B'], 1)];
    p.plaetze = [{ id: '1', uId: 'x', tag: 0, stunde: 0, laenge: 1, fix: false }];
    expect(pruefePlan(p)).toEqual([]);
    p.klassen[0].leitungIds = ['A'];
    expect(pruefePlan(p).map(m => m.regel)).toEqual(['leitungErste']);
  });
  it('Fächer gehen an die Klassenlehrkraft, die sie geben kann', () => {
    const p = klein();
    p.klassen[0].leitungIds = ['A', 'B'];
    p.lehrer[0].faecher = ['f-d'];
    p.lehrer[1].faecher = ['f-m'];
    ausStundentafel(p);
    const l = (f: string) =>
      p.unterricht.find(x => x.klassenIds[0] === 'k-1a' && x.gruppen[0].fachId === f)!.gruppen[0].lehrerIds;
    expect([l('f-d'), l('f-m'), l('f-su')]).toEqual([['A'], ['B'], []]);
  });
  it('halbe Stelle: mehr als 14 Stunden ist ein Fehler', () => {
    const p = klein();
    p.lehrer[0].deputat = 14;
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 15)];
    expect(
      vorpruefung(p)
        .filter(m => m.stufe === 'fehler')
        .map(m => m.text)
        .join(),
    ).toContain('verfügbar sind 14');
  });
  it('Vorgaben mischen keine Jahrgänge, von Hand gemischt wird gewarnt', () => {
    const p = beispielProjekt().plaene[0];
    const misch = () => vorpruefung(p).filter(m => m.text.includes('verschiedenen Jahrgängen')).length;
    expect(misch()).toBe(0);
    p.unterricht[0].klassenIds.push('k-4a');
    expect(misch()).toBe(1);
  });
});
describe('Konfliktprüfung', () => {
  const belegt = () => {
    const p = klein();
    p.unterricht = [
      u('x', ['1a'], 'd', ['A'], 1),
      u('y', ['1a'], 'm', ['B'], 1),
      u('z', ['1b'], 'm', ['A'], 1),
      u('s1', ['1a'], 'sp', [], 1),
      u('s2', ['1b'], 'sp', [], 1),
    ];
    p.plaetze = [
      { id: 'px', uId: 'x', tag: 0, stunde: 0, laenge: 1, fix: false },
      { id: 'ps', uId: 's1', tag: 1, stunde: 0, laenge: 1, fix: false },
    ];
    return p;
  };
  const arten = (p: any, id: string, t: number, s: number) =>
    pruefePlatz(
      p,
      p.unterricht.find((x: any) => x.id === id),
      t,
      s,
      1,
    )
      .filter(k => k.hart)
      .map(k => k.art);
  it('Klasse, Lehrkraft, Raum', () => {
    const p = belegt();
    expect(arten(p, 'y', 0, 0)).toContain('klasse');
    expect(arten(p, 'z', 0, 0)).toEqual(['lehrer']);
    expect(arten(p, 's2', 1, 0)).toEqual(['raum']);
    expect(arten(p, 'z', 0, 1)).toEqual([]);
  });
  it('Raum mit Kapazität 2 erlaubt zwei Klassen', () => {
    const p = belegt();
    p.raeume.find(r => r.id === 'r-halle')!.kapazitaet = 2;
    expect(arten(p, 's2', 1, 0)).toEqual([]);
  });
  it('Sperrzeit und Zusatzförderung', () => {
    const p = belegt();
    p.sperren['l:B'] = { '2-0': 2 };
    expect(arten(p, 'y', 2, 0)).toEqual(['sperre']);
    p.unterricht.push(u('f', ['1a'], 'foe', ['B'], 1, { zusatz: true }));
    expect(arten(p, 'f', 0, 0)).toEqual([]);
  });
  it('Freistunde wird gemeldet', () => {
    const p = klein();
    p.regeln.luecken.modus = 'pflicht';
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 2)];
    p.plaetze = [0, 2].map(s => ({ id: 'p' + s, uId: 'x', tag: 0, stunde: s, laenge: 1, fix: false }));
    expect(pruefePlan(p).map(m => m.regel)).toEqual(['luecken']);
  });
});
describe('Vorprüfung nennt unlösbare Eingaben', () => {
  const fehler = (p: any) =>
    vorpruefung(p)
      .filter(m => m.stufe === 'fehler')
      .map(m => m.text)
      .join('\n');
  it('Beispielschule ist rechnerisch lösbar', () => {
    expect(fehler(beispielProjekt().plaene[0])).toBe('');
  });
  it('Halle zu klein: 33 Stunden auf 30 Plätzen', () => {
    const p = leererPlan();
    ausStundentafel(p);
    expect(fehler(p)).toContain('Turnhalle wird 33 Std. gebraucht, es gibt aber nur 30');
  });
  it('Deputat überschritten', () => {
    const p = klein();
    p.lehrer[0].deputat = 3;
    p.lehrer[0].anrechnung = 1;
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 3)];
    expect(fehler(p)).toContain('verfügbar sind 2');
  });
  it('kein gemeinsamer Platz', () => {
    const p = klein();
    p.unterricht = [u('x', ['1a'], 'd', ['A', 'B'], 1)];
    for (const [l, g] of [
      ['A', 0],
      ['B', 1],
    ] as const) {
      p.sperren['l:' + l] = {};
      for (let t = 0; t < 5; t++) for (let s = 0; s < 6; s++) if ((t + s) % 2 === g) p.sperren['l:' + l][t + '-' + s] = 2;
    }
    expect(fehler(p)).toContain('kein gemeinsamer Platz');
  });
  it('Erklärung nennt Ursache und Ausweg', () => {
    const p = klein();
    p.stunden = p.stunden.slice(0, 1);
    p.unterricht = [u('x', ['1a'], 'd', ['A'], 5), u('y', ['1b'], 'm', ['A'], 1)];
    p.plaetze = [0, 1, 2, 3, 4].map(t => ({ id: 'p' + t, uId: 'x', tag: t, stunde: 0, laenge: 1, fix: false }));
    const e = erklaere(p, p.unterricht[1], 1);
    expect(e.gruende.join()).toContain('A unterrichtet dort schon – an 5 von 5 Plätzen');
    expect(e.tipp).toContain('D 1a');
  });
});
