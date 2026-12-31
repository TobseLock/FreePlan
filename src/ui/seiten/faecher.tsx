import type { Fach, Plan } from '../../core/types';
import { neueId } from '../../core/modell';
import { aendere, plan, useStore } from '../store';
import { alsOptionen, Text, Wahl, Zahl } from '../teile';
import { LoeschenKnopf, Seitenrahmen, Spalte, zaehleUnterricht } from './rahmen';

export function Faecher() {
  useStore();
  const p = plan();
  const fuegeHinzu = () =>
    aendere('Fach hinzufügen', entwurf => {
      entwurf.faecher.push({
        id: neueId('f'),
        kuerzel: 'Neu',
        name: 'Neues Fach',
        farbe: '#d9d9d9',
        raumId: null,
        hauptfach: false,
        letzte: false,
        maxTag: 1,
      });
    });
  return (
    <Seitenrahmen
      titel="Fächer"
      knopf={
        <button class="haupt" onClick={fuegeHinzu}>
          Fach hinzufügen
        </button>
      }
    >
      <table class="daten">
        <thead>
          <tr>
            <Spalte name="Farbe" />
            <Spalte name="Kürzel" />
            <Spalte name="Name" />
            <Spalte
              name="Fester Raum"
              hilfe="Zum Beispiel die Turnhalle für Sport. Ohne Eintrag findet das Fach im Klassenraum statt."
            />
            <Spalte
              name="Max. pro Tag"
              hilfe="So oft darf eine Klasse das Fach an einem Tag haben. Geplante Doppelstunden sind immer erlaubt."
            />
            <Spalte name="Hauptfach" hilfe="Soll möglichst in den ersten vier Stunden liegen." />
            <Spalte
              name="Letzte Stunde"
              hilfe="Soll möglichst am Ende des Tages liegen, wie Religion. Wer nicht teilnimmt, kann dann früher gehen."
            />
            <th />
          </tr>
        </thead>
        <tbody>
          {p.faecher.map((f, i) => (
            <Fachzeile key={f.id} p={p} fach={f} index={i} />
          ))}
        </tbody>
      </table>
    </Seitenrahmen>
  );
}

function Fachzeile({ p, fach, index }: { p: Plan; fach: Fach; index: number }) {
  const aendereFach = (f: (fach: Fach) => void) => aendere(`Fach ${fach.kuerzel} ändern`, entwurf => f(entwurf.faecher[index]));
  const setzeFarbe = (e: { currentTarget: HTMLInputElement }) => {
    const farbe = e.currentTarget.value;
    aendereFach(x => {
      x.farbe = farbe;
    });
  };
  return (
    <tr>
      <td>
        <input type="color" aria-label={`Farbe ${fach.name}`} value={fach.farbe} onChange={setzeFarbe} />
      </td>
      <td>
        <Text
          label="Kürzel"
          max={5}
          breite={64}
          wert={fach.kuerzel}
          setze={v =>
            aendereFach(x => {
              x.kuerzel = v;
            })
          }
        />
      </td>
      <td>
        <Text
          label="Name"
          max={30}
          breite={180}
          wert={fach.name}
          setze={v =>
            aendereFach(x => {
              x.name = v;
            })
          }
        />
      </td>
      <td>
        <Wahl
          label="Fester Raum"
          leer="Klassenraum"
          wert={fach.raumId}
          optionen={alsOptionen(p.raeume, r => r.name)}
          setze={v =>
            aendereFach(x => {
              x.raumId = v;
            })
          }
        />
      </td>
      <td>
        <Zahl
          label="Höchstens pro Tag"
          min={1}
          max={6}
          wert={fach.maxTag}
          setze={v =>
            aendereFach(x => {
              x.maxTag = v;
            })
          }
        />
      </td>
      <td>
        <input
          type="checkbox"
          aria-label="Hauptfach"
          checked={fach.hauptfach}
          onChange={() =>
            aendereFach(x => {
              x.hauptfach = !x.hauptfach;
            })
          }
        />
      </td>
      <td>
        <input
          type="checkbox"
          aria-label="Letzte Stunde"
          checked={fach.letzte}
          onChange={() =>
            aendereFach(x => {
              x.letzte = !x.letzte;
            })
          }
        />
      </td>
      <td>
        <LoeschenKnopf
          name={fach.name}
          verwendet={zaehleUnterricht(p, u => u.gruppen.some(g => g.fachId === fach.id))}
          loesche={() =>
            aendere(`Fach ${fach.kuerzel} löschen`, entwurf => {
              entwurf.faecher.splice(index, 1);
            })
          }
        />
      </td>
    </tr>
  );
}
