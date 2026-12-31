import { neueId } from '../../core/modell';
import { aendere, plan, setze, useStore } from '../store';
import { Text, Zahl } from '../teile';
import { LoeschenKnopf, Seitenrahmen, Spalte } from './rahmen';

export function Raeume() {
  useStore();
  const p = plan();
  const fuegeHinzu = () =>
    aendere('Raum hinzufügen', entwurf => {
      entwurf.raeume.push({ id: neueId('r'), name: 'Neuer Raum', kapazitaet: 1 });
    });
  return (
    <Seitenrahmen
      titel="Räume"
      text="Klassenräume, Turnhalle, Schwimmbad und alles, was verplant werden soll."
      knopf={
        <button class="haupt" onClick={fuegeHinzu}>
          Raum hinzufügen
        </button>
      }
    >
      <table class="daten">
        <thead>
          <tr>
            <Spalte name="Name" />
            <Spalte
              name="Gruppen gleichzeitig"
              hilfe="Wie viele Gruppen den Raum zur selben Zeit nutzen dürfen, zum Beispiel 2 bei einer geteilten Turnhalle."
            />
            <Spalte name="Zeiten" hilfe="Wann der Raum nicht zur Verfügung steht, zum Beispiel Hallen- und Schwimmzeiten." />
            <th />
          </tr>
        </thead>
        <tbody>
          {p.raeume.map((r, i) => (
            <tr key={r.id}>
              <td>
                <Text
                  label="Name"
                  max={30}
                  breite={200}
                  wert={r.name}
                  setze={v =>
                    aendere('Raum umbenennen', entwurf => {
                      entwurf.raeume[i].name = v;
                    })
                  }
                />
              </td>
              <td>
                <Zahl
                  label="Gruppen gleichzeitig"
                  min={1}
                  max={6}
                  wert={r.kapazitaet}
                  setze={v =>
                    aendere(`${r.name} ändern`, entwurf => {
                      entwurf.raeume[i].kapazitaet = v;
                    })
                  }
                />
              </td>
              <td>
                <button onClick={() => setze({ seite: 'sperren', ansicht: 'r', ziel: r.id })}>Zeiten einstellen</button>
              </td>
              <td>
                <LoeschenKnopf
                  name={r.name}
                  loesche={() =>
                    aendere(`${r.name} löschen`, entwurf => {
                      entwurf.raeume.splice(i, 1);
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
