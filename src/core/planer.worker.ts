import type { Nachricht } from './mehrfach';
import { plane, type Optionen } from './planer';
import type { Plan } from './types';

const melde = (nachricht: Nachricht) => self.postMessage(nachricht);

self.onmessage = ({ data }: MessageEvent<{ plan: Plan; optionen: Optionen }>) => {
  try {
    const ergebnis = plane(data.plan, {
      ...data.optionen,
      fortschritt: fortschritt => melde({ typ: 'fortschritt', fortschritt }),
    });
    melde({ typ: 'fertig', ergebnis });
  } catch (e) {
    melde({ typ: 'fehler', text: String(e) });
  }
};
