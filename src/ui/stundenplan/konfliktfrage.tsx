import type { Plan } from '../../core/types';
import { unterrichtVon, uText, zeitText } from '../../core/modell';
import type { Konflikt } from '../../core/pruefung';
import { Dialog } from '../teile';
import type { Auswahl, Ziel } from './bloecke';

interface Eigenschaften {
  p: Plan;
  auswahl: Auswahl;
  ziel: Ziel;
  konflikte: Konflikt[];
  setze: (raus?: string[]) => void;
  zu: () => void;
}
/** Fragt nach, wenn eine Stunde auf einem Platz landen soll, der eigentlich nicht geht. */
export function Konfliktfrage({ p, auswahl, ziel, konflikte, setze, zu }: Eigenschaften) {
  const imWeg = [...new Set(konflikte.flatMap(k => k.platzId ?? []))];
  const nurStunden = konflikte.every(k => k.platzId);
  const herausnehmbar = nurStunden && !p.plaetze.some(x => imWeg.includes(x.id) && x.fix);
  const knoepfe = (
    <>
      <button onClick={zu}>Abbrechen</button>
      <button onClick={() => setze()}>Trotzdem setzen</button>
      {herausnehmbar && (
        <button class="haupt" onClick={() => setze(imWeg)}>
          {imWeg.length > 1 ? `${imWeg.length} Stunden` : 'Vorhandene Stunde'} herausnehmen
        </button>
      )}
    </>
  );
  return (
    <Dialog titel="Hier gibt es einen Konflikt" zu={zu} knoepfe={knoepfe}>
      <p>
        <b>{uText(p, unterrichtVon(p, auswahl.unterrichtId)!)}</b> auf {zeitText(ziel.tag, ziel.stunde)}:
      </p>
      <ul>
        {konflikte.map(k => (
          <li key={k.text}>{k.text}</li>
        ))}
      </ul>
      {imWeg.length > 0 && !nurStunden && (
        <p>Die andere Stunde herauszunehmen reicht hier nicht. Wähle am besten einen anderen Platz.</p>
      )}
      <p>„Trotzdem setzen“ lässt den Konflikt bestehen. Er wird rot markiert.</p>
    </Dialog>
  );
}
