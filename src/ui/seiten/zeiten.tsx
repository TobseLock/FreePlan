import { alsMinuten, pauseNach } from '../../core/modell';
import { aendere, plan, useStore } from '../store';
import { Text } from '../teile';
import { Seitenrahmen } from './rahmen';

const STUNDEN_MAX = 12;
const SCHULSTUNDE = 45;
const LETZTE_MINUTE = 24 * 60 - 1;

function spaeter(uhrzeit: string, minuten: number) {
  const zeit = Math.min(LETZTE_MINUTE, alsMinuten(uhrzeit) + minuten);
  const zweistellig = (n: number) => String(n).padStart(2, '0');
  return `${zweistellig(Math.floor(zeit / 60))}:${zweistellig(zeit % 60)}`;
}

export function Zeiten() {
  useStore();
  const p = plan();
  const letzte = p.stunden.length - 1;
  const fuegeHinzu = () =>
    aendere('Stunde hinzufügen', entwurf => {
      const start = entwurf.stunden.at(-1)!.ende;
      entwurf.stunden.push({ start, ende: spaeter(start, SCHULSTUNDE) });
    });
  const pausentext = (i: number) => (i === letzte ? '–' : `${pauseNach(p, i)} Min.`);
  return (
    <Seitenrahmen
      titel="Stunden- und Pausenzeiten"
      text="Pausen ergeben sich aus dem Abstand zwischen zwei Stunden. Ab 10 Minuten zeigt der Plan eine Pause an."
      knopf={
        <button class="haupt" disabled={p.stunden.length >= STUNDEN_MAX} onClick={fuegeHinzu}>
          Stunde hinzufügen
        </button>
      }
    >
      <table class="daten">
        <thead>
          <tr>
            <th>Stunde</th>
            <th>Beginn</th>
            <th>Ende</th>
            <th>Pause danach</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {p.stunden.map(({ start, ende }, i) => {
            const falsch = ende <= start || (i < letzte && p.stunden[i + 1].start < ende);
            return (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <Text
                    uhrzeit
                    label={`Beginn ${i + 1}. Stunde`}
                    wert={start}
                    setze={v =>
                      aendere('Zeiten ändern', entwurf => {
                        entwurf.stunden[i].start = v;
                      })
                    }
                  />
                </td>
                <td>
                  <Text
                    uhrzeit
                    label={`Ende ${i + 1}. Stunde`}
                    wert={ende}
                    setze={v =>
                      aendere('Zeiten ändern', entwurf => {
                        entwurf.stunden[i].ende = v;
                      })
                    }
                  />
                </td>
                <td class={falsch ? 'rot' : ''}>{falsch ? 'Zeiten überschneiden sich' : pausentext(i)}</td>
                <td>
                  {i === letzte && i > 0 && (
                    <button
                      class="weg"
                      onClick={() =>
                        aendere('Letzte Stunde entfernen', entwurf => {
                          entwurf.stunden.pop();
                        })
                      }
                    >
                      Entfernen
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Seitenrahmen>
  );
}
