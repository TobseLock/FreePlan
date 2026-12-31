/** Erzeugt loesungen.json: je ein vollständiger, fehlerfreier Plan. Nur nötig, wenn sich die Beispielschule ändert. */
import './laden.mjs';
import { writeFileSync } from 'node:fs';

const { einfach, doppelt } = await import('./schulen.ts');
const { plane } = await import('../src/core/planer.ts');
const { pruefePlan } = await import('../src/core/pruefung.ts');

function loese(plan) {
  for (let seed = 1; seed <= 5; seed++) {
    const { plaetze, offen } = plane(plan, { ms: 1e9, maxZuege: 180000 * plan.klassen.length, seed });
    const fehler = pruefePlan({ ...plan, plaetze }).filter(m => m.stufe === 'fehler');
    if (!offen.length && !fehler.length) return plaetze.map(x => [x.uId, x.tag, x.stunde, x.laenge]);
  }
  throw new Error('Keine fehlerfreie Lösung gefunden');
}
writeFileSync(
  new URL('loesungen.json', import.meta.url),
  JSON.stringify({ einfach: loese(einfach()), doppelt: loese(doppelt()) }),
);
