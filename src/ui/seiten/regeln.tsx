import { JAHRGAENGE, REGEL_TEXT } from '../../core/types';
import type { Modus, RegelId } from '../../core/types';
import { aendere, plan, useStore } from '../store';
import { Wahl, Zahl, type Option } from '../teile';
import { Seitenrahmen, Spalte } from './rahmen';

const REGELN = Object.keys(REGEL_TEXT) as RegelId[];
const MODI: Option[] = [
  ['pflicht', 'Pflicht'],
  ['wunsch', 'Wunsch'],
  ['aus', 'Aus'],
];

export function Regeln() {
  useStore();
  const { regeln, tageslaenge } = plan();
  return (
    <Seitenrahmen titel="Regeln für die automatische Planung" text="Doppelbelegungen und Sperrzeiten sind immer ausgeschlossen.">
      <table class="daten">
        <thead>
          <tr>
            <Spalte name="Regel" />
            <Spalte name="Art" hilfe="Pflicht soll immer eingehalten werden. Wünsche werden erfüllt, soweit es geht." />
            <Spalte name="Gewicht" hilfe="10 = sehr wichtig, 1 = nur nebenbei. Bei Konflikten gewinnt der wichtigere Wunsch." />
          </tr>
        </thead>
        <tbody>
          {REGELN.map(id => {
            const [name, erklaerung] = REGEL_TEXT[id];
            const { modus, gewicht } = regeln[id];
            return (
              <tr key={id}>
                <td>
                  <b>{name}</b>
                  <br />
                  <small>{erklaerung}</small>
                </td>
                <td>
                  <Wahl
                    label={`Art: ${name}`}
                    wert={modus}
                    optionen={MODI}
                    setze={v =>
                      aendere('Regel ändern', entwurf => {
                        entwurf.regeln[id].modus = v as Modus;
                      })
                    }
                  />
                </td>
                <td>
                  {modus === 'wunsch' && (
                    <Zahl
                      label={`Gewicht: ${name}`}
                      min={1}
                      max={10}
                      wert={gewicht}
                      setze={v =>
                        aendere('Regel ändern', entwurf => {
                          entwurf.regeln[id].gewicht = v;
                        })
                      }
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>Stunden pro Tag</h2>
      <table class="daten">
        <thead>
          <tr>
            <th>Jahrgang</th>
            <th>Mindestens</th>
            <th>Höchstens</th>
          </tr>
        </thead>
        <tbody>
          {JAHRGAENGE.map(j => (
            <tr key={j}>
              <td>Klasse {j}</td>
              <td>
                <Zahl
                  label={`Klasse ${j} mindestens`}
                  max={12}
                  wert={tageslaenge[j].min}
                  setze={v =>
                    aendere('Tageslänge ändern', entwurf => {
                      entwurf.tageslaenge[j].min = v;
                    })
                  }
                />
              </td>
              <td>
                <Zahl
                  label={`Klasse ${j} höchstens`}
                  max={12}
                  wert={tageslaenge[j].max}
                  setze={v =>
                    aendere('Tageslänge ändern', entwurf => {
                      entwurf.tageslaenge[j].max = v;
                    })
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Seitenrahmen>
  );
}
