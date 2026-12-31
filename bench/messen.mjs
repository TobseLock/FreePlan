/**
 * Wiederholbarer Vergleich des Planers: gleiche Schulen, gleiche Startwerte, gleiches Budget.
 *
 *   npm run benchmark                             schneller Überblick mit festem Zugbudget
 *   npm run benchmark -- --ms=30000 --seeds=6     Standardzeit des Programms
 *
 *   --laeufe=3        so viele Läufe gleichzeitig, das beste Ergebnis zählt (im Programm je nach Rechner 1 bis 3)
 *   --zuege=200000    Budget in Zügen statt Zeit, damit unabhängig von der Geschwindigkeit des Rechners
 *   --fall=eng        nur Schulen, deren Name das enthält
 *   --kerne=6         so viele Läufe höchstens gleichzeitig
 *   --quelle=/pfad/src   anderer Programmstand zum Vergleichen
 *   --json=datei      Einzelergebnisse speichern
 *
 * Gerechnet und ausgewählt wird auf demselben Weg wie im Programm: Worker, planeMehrfach und bewerte.
 * „hart“ kommt aus einer davon unabhängigen Kontrolle und muss immer 0 sein.
 */
import './laden.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const optionen = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const quelle = pathToFileURL(resolve(optionen.quelle ?? fileURLToPath(new URL('../src', import.meta.url)))).href;
const laeufe = Number(optionen.laeufe ?? 1);
const startwerte = Number(optionen.seeds ?? 8);
const kerne = Number(optionen.kerne ?? Math.max(1, availableParallelism() - 2));
const budget = optionen.ms ? { ms: Number(optionen.ms) } : { ms: 1e9, maxZuege: Number(optionen.zuege ?? 200000) };

const { faelle } = await import('./schulen.ts');
const { harteVerstoesse } = await import('../tests/hilfe.ts');
const { pruefePlan } = await import('../src/core/pruefung.ts');
const { bewerte } = await import('../src/core/planer.ts');
const { planeMehrfach } = await import(quelle + '/core/mehrfach.ts');

function arbeiter() {
  const thread = new Worker(new URL('arbeiter.mjs', import.meta.url), {
    workerData: { planerWorker: quelle + '/core/planer.worker.ts' },
  });
  const a = {
    onmessage: null,
    onerror: null,
    postMessage: daten => thread.postMessage(daten),
    terminate: () => thread.terminate(),
  };
  thread.on('message', data => a.onmessage?.({ data }));
  thread.on('error', fehler => {
    console.error(fehler);
    a.onerror?.(fehler);
  });
  return a;
}

const rechne = (fall, seed) =>
  new Promise((fertig, fehler) => {
    const beginn = performance.now();
    planeMehrfach(
      arbeiter,
      laeufe,
      fall.plan,
      { ...budget, seed, nurOffene: fall.nurOffene },
      {
        fortschritt() {},
        fehler: text => fehler(new Error(`${fall.name}: ${text}`)),
        fertig: plaetze => fertig(werteAus(fall, seed, plaetze, performance.now() - beginn)),
      },
    );
  });

function werteAus({ name, plan, nurOffene, mindestOffen }, seed, plaetze, ms) {
  const verschoben = plan.plaetze.filter(
    x => (x.fix || nurOffene) && !plaetze.some(y => JSON.stringify(y) === JSON.stringify(x)),
  ).length;
  const offen = plan.unterricht.reduce((n, u) => n + u.stunden, 0) - plaetze.reduce((n, x) => n + x.laenge, 0);
  const pflicht = pruefePlan({ ...plan, plaetze }).filter(m => m.stufe === 'fehler').length;
  const hart = harteVerstoesse(plan, plaetze).length + verschoben;
  return {
    name,
    seed,
    offen,
    hart,
    pflicht,
    wunsch: bewerte(plan, plaetze)[2],
    ms,
    gut: !hart && offen === mindestOffen && (mindestOffen > 0 || !pflicht),
  };
}

const loesungen = JSON.parse(readFileSync(new URL('loesungen.json', import.meta.url), 'utf8'));
const auswahl = faelle(loesungen).filter(f => !optionen.fall || f.name.includes(optionen.fall));
// Große Schulen zuerst, damit am Ende alle Kerne gleichzeitig fertig werden
const auftraege = auswahl
  .flatMap(fall => Array.from({ length: startwerte }, (_, i) => ({ fall, seed: i + 1 })))
  .sort((a, b) => b.fall.plan.klassen.length - a.fall.plan.klassen.length);
const ergebnisse = [];
await Promise.all(
  Array.from({ length: Math.max(1, Math.floor(kerne / laeufe)) }, async () => {
    for (let a = auftraege.shift(); a; a = auftraege.shift()) ergebnisse.push(await rechne(a.fall, a.seed));
  }),
);

const mittel = (liste, feld, stellen = 0) =>
  Number((liste.reduce((summe, e) => summe + e[feld], 0) / liste.length).toFixed(stellen));
console.log(
  `${fileURLToPath(quelle)}, ${optionen.ms ? `${budget.ms} ms` : `${budget.maxZuege} Züge`}, ${laeufe} Lauf/Läufe gleichzeitig`,
);
console.table(
  Object.fromEntries(
    auswahl.map(({ name }) => {
      const e = ergebnisse.filter(x => x.name === name);
      return [
        name,
        {
          bestmöglich: `${e.filter(x => x.gut).length}/${e.length}`,
          offen: mittel(e, 'offen', 2),
          hart: mittel(e, 'hart'),
          Pflicht: mittel(e, 'pflicht', 2),
          Wunschpunkte: mittel(e, 'wunsch'),
          Sekunden: Number((mittel(e, 'ms') / 1000).toFixed(1)),
        },
      ];
    }),
  ),
);
if (optionen.json) writeFileSync(optionen.json, JSON.stringify(ergebnisse));
