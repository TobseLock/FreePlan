import { Fragment } from 'preact';
import { JAHRGAENGE } from '../../core/types';
import type { Bereich, Plan, Spanne, Stundentafel as Tafel } from '../../core/types';
import { fachVon } from '../../core/modell';
import { pruefeTafel } from '../../core/vorpruefung';
import { stundentafel } from '../../core/vorgaben';
import { aendere, plan, useStore } from '../store';
import { alsOptionen, Hilfe, Wahl, Zahl } from '../teile';
import { Seitenrahmen, Spalte } from './rahmen';

const aendereTafel = (f: (tafel: Tafel) => void) => aendere('Stundentafel ändern', entwurf => f(entwurf.tafel));

export function Stundentafel() {
  useStore();
  const p = plan();
  const { bereiche, gesamt } = p.tafel;
  const abweichungen = pruefeTafel(p);
  const setzeZurueck = () => {
    if (confirm('Stundentafel auf die NRW-Vorgabe zurücksetzen?'))
      aendere('Stundentafel zurücksetzen', entwurf => {
        entwurf.tafel = stundentafel();
      });
  };
  return (
    <Seitenrahmen
      titel="Stundentafel"
      text="Vorbelegt nach der Stundentafel der AO-GS NRW (Fassung ab 1. August 2025). Jede Klasse hat ihren Unterricht für sich."
      knopf={<button onClick={setzeZurueck}>NRW-Vorgabe wiederherstellen</button>}
    >
      {abweichungen.length > 0 && (
        <ul class="kasten warnung">
          {abweichungen.map(text => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      <table class="daten">
        <thead>
          <tr>
            <Spalte
              name="Fach"
              hilfe="Graue Zeile: von NRW erlaubte Spanne. Weiße Zeile: so viele Stunden pro Woche plant ihr für jede einzelne Klasse."
            />
            {JAHRGAENGE.map(j => (
              <th key={j}>Klasse {j}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {bereiche.map((bereich, i) => (
            <Bereichszeilen key={bereich.id} p={p} bereich={bereich} index={i} />
          ))}
          <tr class="bereich">
            <th>Gesamt</th>
            {JAHRGAENGE.map(j => (
              <Spannenfeld
                key={j}
                name={`Gesamt Klasse ${j}`}
                wert={gesamt[j]}
                aendereSpanne={f => aendereTafel(tafel => f(tafel.gesamt[j]))}
              />
            ))}
            <td />
          </tr>
        </tbody>
      </table>
    </Seitenrahmen>
  );
}

function Bereichszeilen({ p, bereich, index }: { p: Plan; bereich: Bereich; index: number }) {
  const { bereiche, soll } = p.tafel;
  const { name, gekoppelt, summe12, grenzen, fachIds } = bereich;
  const nichtZugeordnet = p.faecher.filter(f => !bereiche.some(b => b.fachIds.includes(f.id)));
  return (
    <Fragment>
      <tr class="bereich">
        <th>
          {name}
          {gekoppelt && (
            <>
              {' '}
              <Hilfe>Die Kurse laufen gleichzeitig. Jedes Kind besucht nur einen, deshalb zählen die Stunden nur einmal.</Hilfe>
            </>
          )}
          {summe12 != null && (
            <>
              {' '}
              <Hilfe>
                NRW schreibt vor: Stunden in Klasse 1 plus Stunden in Klasse 2 ergeben {summe12}. Wie ihr sie auf die beiden
                Schuljahre verteilt, ist frei. Unterrichtet wird getrennt.
              </Hilfe>
            </>
          )}
        </th>
        {JAHRGAENGE.map(j => (
          <Spannenfeld
            key={j}
            name={`${name} Klasse ${j}`}
            wert={grenzen[j]}
            aendereSpanne={f => aendereTafel(tafel => f(tafel.bereiche[index].grenzen[j]))}
          />
        ))}
        <td>
          {nichtZugeordnet.length > 0 && (
            <Wahl
              label={`Fach zu ${name} hinzufügen`}
              leer="Fach hinzufügen …"
              wert={null}
              optionen={alsOptionen(nichtZugeordnet, f => f.name)}
              setze={v =>
                v &&
                aendereTafel(tafel => {
                  tafel.bereiche[index].fachIds.push(v);
                })
              }
            />
          )}
        </td>
      </tr>
      {fachIds.map(id => {
        const fach = fachVon(p, id)!.name;
        return (
          <tr key={id}>
            <td class="eingerueckt">{fach}</td>
            {JAHRGAENGE.map(j => (
              <td key={j}>
                <Zahl
                  label={`${fach} Klasse ${j}`}
                  wert={soll[j][id] ?? 0}
                  setze={v =>
                    aendereTafel(tafel => {
                      tafel.soll[j][id] = v;
                    })
                  }
                />
              </td>
            ))}
            <td />
          </tr>
        );
      })}
    </Fragment>
  );
}

const Spannenfeld = ({
  name,
  wert,
  aendereSpanne,
}: {
  name: string;
  wert: Spanne;
  aendereSpanne: (f: (s: Spanne) => void) => void;
}) => (
  <td class="eng">
    <Zahl
      label={`${name} mindestens`}
      wert={wert.min}
      setze={v =>
        aendereSpanne(s => {
          s.min = v;
        })
      }
    />{' '}
    –{' '}
    <Zahl
      label={`${name} höchstens`}
      wert={wert.max}
      setze={v =>
        aendereSpanne(s => {
          s.max = v;
        })
      }
    />
  </td>
);
