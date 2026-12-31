/** Lässt Node die TypeScript-Quellen direkt lesen, obwohl die Importe dort ohne Dateiendung stehen. */
import { registerHooks } from 'node:module';

registerHooks({
  resolve(pfad, kontext, weiter) {
    const ohneEndung = pfad.startsWith('.') && !/\.\w+$/.test(pfad) && kontext.parentURL?.endsWith('.ts');
    return weiter(ohneEndung ? pfad + '.ts' : pfad, kontext);
  },
});
