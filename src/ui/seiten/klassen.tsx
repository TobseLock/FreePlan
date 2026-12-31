import { JAHRGAENGE } from '../../core/types';
import type { Klasse, Plan } from '../../core/types';
import { klassenStunden, neueId } from '../../core/modell';
import { aendere, plan, useStore } from '../store';
import { alsOptionen, Text, Wahl } from '../teile';
import { LoeschenKnopf, Seitenrahmen, Spalte, zaehleUnterricht } from './rahmen';

const LEITUNGEN_MAX = 2;

export function Klassen() {
  useStore();
  const p = plan();
  const fuegeHinzu = () =>
    aendere('Klasse hinzufügen', entwurf => {
      entwurf.klassen.push({ id: neueId('k'), name: 'Neu', jahrgang: 1, leitungIds: [], raumId: null });
    });
  return (
    <Seitenrahmen
      titel="Klassen"
      knopf={
        <button class="haupt" onClick={fuegeHinzu}>
          Klasse hinzufügen
        </button>
      }
    >
      <table class="daten">
        <thead>
          <tr>
            <Spalte name="Name" />
            <Spalte name="Jahrgang" />
            <Spalte
              name="Klassenlehrkräfte"
              hilfe="Eine oder zwei Lehrkräfte. Bei zweien genügt es, wenn eine von beiden den Tag beginnt. Wer welches Fach gibt, legst du unter „Unterricht“ fest."
            />
            <Spalte name="Klassenraum" hilfe="Wird automatisch benutzt, wenn das Fach keinen eigenen Raum hat." />
            <Spalte name="Wochenstunden" hilfe="Summe der Stunden, die unter „Unterricht“ für die Klasse eingetragen sind." />
            <th />
          </tr>
        </thead>
        <tbody>
          {p.klassen.map((k, i) => (
            <Klassenzeile key={k.id} p={p} k={k} index={i} />
          ))}
        </tbody>
      </table>
    </Seitenrahmen>
  );
}

function Klassenzeile({ p, k, index }: { p: Plan; k: Klasse; index: number }) {
  const aendereKlasse = (f: (k: Klasse) => void) => aendere(`Klasse ${k.name} ändern`, entwurf => f(entwurf.klassen[index]));
  return (
    <tr>
      <td>
        <Text
          label="Name"
          max={8}
          breite={70}
          wert={k.name}
          setze={v =>
            aendereKlasse(x => {
              x.name = v;
            })
          }
        />
      </td>
      <td>
        <Wahl
          label="Jahrgang"
          wert={String(k.jahrgang)}
          optionen={JAHRGAENGE.map(j => [String(j), String(j)])}
          setze={v =>
            aendereKlasse(x => {
              x.jahrgang = Number(v);
            })
          }
        />
      </td>
      <td>
        <Klassenleitung
          p={p}
          k={k}
          setze={leitungIds =>
            aendereKlasse(x => {
              x.leitungIds = leitungIds;
            })
          }
        />
      </td>
      <td>
        <Wahl
          label="Raum"
          leer="– keiner –"
          wert={k.raumId}
          optionen={alsOptionen(p.raeume, r => r.name)}
          setze={v =>
            aendereKlasse(x => {
              x.raumId = v;
            })
          }
        />
      </td>
      <td>{klassenStunden(p, k.id)}</td>
      <td>
        <LoeschenKnopf
          name={`Klasse ${k.name}`}
          verwendet={zaehleUnterricht(p, u => u.klassenIds.includes(k.id))}
          loesche={() =>
            aendere(`Klasse ${k.name} löschen`, entwurf => {
              entwurf.klassen.splice(index, 1);
            })
          }
        />
      </td>
    </tr>
  );
}

function Klassenleitung({ p, k, setze }: { p: Plan; k: Klasse; setze: (leitungIds: string[]) => void }) {
  const { leitungIds } = k;
  /** Wer schon gewählt ist, steht in den anderen Listen nicht mehr. */
  const waehlbar = (auch?: string) =>
    alsOptionen(
      p.lehrer.filter(l => l.id === auch || !leitungIds.includes(l.id)),
      l => l.kuerzel,
    );
  const nochEine = leitungIds.length < LEITUNGEN_MAX && p.lehrer.length > leitungIds.length;
  return (
    <div class="leitung">
      {leitungIds.map((id, i) => (
        <Wahl
          key={id}
          label={`${i + 1}. Klassenlehrkraft ${k.name}`}
          leer="– entfernen –"
          wert={id}
          optionen={waehlbar(id)}
          setze={v => setze(leitungIds.flatMap(x => (x === id ? (v ?? []) : x)))}
        />
      ))}
      {nochEine && (
        <Wahl
          key={'neu' + leitungIds.length}
          label={`Klassenlehrkraft für ${k.name} hinzufügen`}
          leer={leitungIds.length ? '+ zweite' : '– auswählen –'}
          wert={null}
          optionen={waehlbar()}
          setze={v => v && setze([...leitungIds, v])}
        />
      )}
    </div>
  );
}
