import type { Meldung } from '../../core/pruefung';
import { plan, pruefung, setze, useStore } from '../store';
import { Seitenrahmen } from './rahmen';

const STUFEN = { fehler: 'Fehler', warnung: 'Warnung', hinweis: 'Hinweis' };

export function Pruefung() {
  useStore();
  const { eingaben, plan: imPlan } = pruefung();
  const ohneMeldung = () => {
    if (!plan().plaetze.length) return 'Es sind noch keine Stunden gesetzt.';
    if (eingaben.some(m => m.stufe === 'fehler'))
      return 'Bei den gesetzten Stunden wurde nichts gefunden. Behebe zuerst die Fehler in den Eingaben oben, vorher ist der Plan nicht verlässlich.';
    return 'Keine Konflikte im Stundenplan.';
  };
  return (
    <Seitenrahmen
      titel="Prüfung"
      text="Fehler müssen behoben werden, Warnungen sollten geprüft werden, Hinweise betreffen unerfüllte Wünsche."
    >
      <Meldungsliste titel="Eingaben" meldungen={eingaben} leer="Die Eingaben gehen rechnerisch auf." />
      <Meldungsliste titel="Stundenplan" meldungen={imPlan} leer={ohneMeldung()} />
    </Seitenrahmen>
  );
}

function Meldungsliste({ titel, meldungen, leer }: { titel: string; meldungen: Meldung[]; leer: string }) {
  const sortiert = (Object.keys(STUFEN) as Meldung['stufe'][]).flatMap(stufe => meldungen.filter(m => m.stufe === stufe));
  return (
    <>
      <h2>{titel}</h2>
      {!meldungen.length ? (
        <p class="leer">{leer}</p>
      ) : (
        <ul class="meldungen">
          {sortiert.map(({ stufe, text, ziel }, i) => (
            <li key={i} class={stufe}>
              <b>{STUFEN[stufe]}</b>
              <span>{text}</span>
              {ziel && <button onClick={() => setze({ seite: 'plan', ansicht: ziel.art, ziel: ziel.id })}>Anzeigen</button>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
