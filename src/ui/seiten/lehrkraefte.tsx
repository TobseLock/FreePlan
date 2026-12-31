import { Fragment } from 'preact';
import { ROLLEN } from '../../core/types';
import type { Lehrkraft, Plan, Rolle } from '../../core/types';
import { komma, lehrerStunden, neueId } from '../../core/modell';
import { aendere, plan, sage, setze, useStore } from '../store';
import { alsOptionen, Hilfe, Mehrfach, Text, Wahl, Zahl, type Option } from '../teile';
import { LoeschenKnopf, Seitenrahmen, Spalte, zaehleUnterricht } from './rahmen';

const VOLLE_STELLE = 28;
const STELLEN: Option[] = [
  ['28', 'volle Stelle'],
  ['21', '¾ Stelle'],
  ['14', 'halbe Stelle'],
];

export function Lehrkraefte() {
  useStore();
  const p = plan();
  const fuegeHinzu = () =>
    aendere('Lehrkraft hinzufügen', entwurf => {
      entwurf.lehrer.push({
        id: neueId('l'),
        kuerzel: 'Neu',
        rolle: 'KL',
        deputat: VOLLE_STELLE,
        anrechnung: 0,
        freieTage: 0,
        maxTag: 6,
        faecher: [],
      });
    });
  return (
    <Seitenrahmen
      titel="Lehrkräfte"
      text="Bitte nur Kürzel eintragen, keine Namen. Hier steht auch, wer in Teilzeit arbeitet und wann jemand nicht da ist."
      knopf={
        <button class="haupt" onClick={fuegeHinzu}>
          Lehrkraft hinzufügen
        </button>
      }
    >
      {!p.lehrer.length ? (
        <p class="leer">Noch keine Lehrkräfte. Füge zuerst die Kürzel hinzu und ordne sie dann den Klassen zu.</p>
      ) : (
        <table class="daten">
          <thead>
            <tr>
              <Spalte name="Kürzel" />
              <Spalte name="Aufgabe" />
              <Spalte
                name="Stunden pro Woche"
                hilfe="So viele Stunden arbeitet die Lehrkraft laut Vertrag (Deputat). Volle Stelle an Grundschulen in NRW: 28, halbe Stelle: 14. Andere Werte einfach eintippen."
              />
              <Spalte
                name="Davon ohne Unterricht"
                hilfe="Stunden für andere Aufgaben, zum Beispiel Schulleitung oder Entlastung. Sie werden abgezogen."
              />
              <Spalte name="Verplant" hilfe="Bereits eingetragener Unterricht im Verhältnis zu den verfügbaren Stunden." />
              <Spalte
                name="Arbeitszeiten"
                hilfe="Wann die Lehrkraft nicht da ist, zum Beispiel freitags oder nach der 4. Stunde."
              />
              <th />
            </tr>
          </thead>
          <tbody>
            {p.lehrer.map((l, i) => (
              <Lehrkraftzeilen key={l.id} p={p} l={l} index={i} />
            ))}
          </tbody>
        </table>
      )}
    </Seitenrahmen>
  );
}

/** Zwei Zeilen je Lehrkraft: oben Vertrag und Auslastung, darunter Fächer und Wünsche */
function Lehrkraftzeilen({ p, l, index }: { p: Plan; l: Lehrkraft; index: number }) {
  const aendereLehrkraft = (f: (l: Lehrkraft) => void) =>
    aendere(`Lehrkraft ${l.kuerzel} ändern`, entwurf => f(entwurf.lehrer[index]));
  const benenneUm = (kuerzel: string) => {
    if (p.lehrer.some(x => x.id !== l.id && x.kuerzel === kuerzel)) return sage(`Das Kürzel ${kuerzel} gibt es schon.`, true);
    aendereLehrkraft(x => {
      x.kuerzel = kuerzel;
    });
  };
  const stelle = String(l.deputat);
  return (
    <Fragment>
      <tr class="erste">
        <td>
          <Text label="Kürzel" max={5} breite={64} wert={l.kuerzel} setze={benenneUm} />
        </td>
        <td>
          <Wahl
            label="Aufgabe"
            wert={l.rolle}
            optionen={Object.entries(ROLLEN)}
            setze={v =>
              aendereLehrkraft(x => {
                x.rolle = v as Rolle;
              })
            }
          />
        </td>
        <td class="eng">
          <Zahl
            label={`Stunden pro Woche ${l.kuerzel}`}
            schritt={0.5}
            wert={l.deputat}
            max={40}
            setze={v =>
              aendereLehrkraft(x => {
                x.deputat = v;
              })
            }
          />{' '}
          <Wahl
            label={`Stellenumfang ${l.kuerzel}`}
            leer="eigener Wert"
            wert={STELLEN.some(([wert]) => wert === stelle) ? stelle : null}
            optionen={STELLEN}
            setze={v =>
              v &&
              aendereLehrkraft(x => {
                x.deputat = Number(v);
              })
            }
          />
        </td>
        <td>
          <Zahl
            label="Anrechnung"
            schritt={0.5}
            wert={l.anrechnung}
            max={40}
            setze={v =>
              aendereLehrkraft(x => {
                x.anrechnung = v;
              })
            }
          />
        </td>
        <td class="eng">
          <Auslastung verplant={lehrerStunden(p, l.id)} verfuegbar={l.deputat - l.anrechnung} />
        </td>
        <td>
          <button onClick={() => setze({ seite: 'sperren', ansicht: 'l', ziel: l.id })}>
            {p.sperren['l:' + l.id] ? 'Eingeschränkt' : 'Immer da'}
          </button>
        </td>
        <td class="rechts">
          <LoeschenKnopf
            name={l.kuerzel}
            verwendet={zaehleUnterricht(p, u => u.gruppen.some(g => g.lehrerIds.includes(l.id)))}
            loesche={() =>
              aendere(`Lehrkraft ${l.kuerzel} löschen`, entwurf => {
                entwurf.lehrer.splice(index, 1);
              })
            }
          />
        </td>
      </tr>
      <tr class="zweite">
        <td />
        <td colSpan={6}>
          <div class="feldzeile">
            <span>
              Fächer{' '}
              <Hilfe>
                Fächer, die die Lehrkraft geben kann. Sie stehen beim Zuordnen vorne, und Abweichungen werden gemeldet.
              </Hilfe>
            </span>
            <Mehrfach
              label={`Fächer von ${l.kuerzel}`}
              werte={l.faecher}
              optionen={alsOptionen(p.faecher, f => f.kuerzel)}
              setze={v =>
                aendereLehrkraft(x => {
                  x.faecher = v;
                })
              }
            />
            <span class="paar">
              Freie Tage{' '}
              <Hilfe>Anzahl freier Tage, wenn egal ist, welche. Feste freie Tage trägst du bei den Arbeitszeiten ein.</Hilfe>{' '}
              <Zahl
                label="Freie Tage"
                wert={l.freieTage}
                max={4}
                setze={v =>
                  aendereLehrkraft(x => {
                    x.freieTage = v;
                  })
                }
              />
            </span>
            <span class="paar">
              Höchstens pro Tag <Hilfe>Mehr Unterrichtsstunden plant die Automatik an einem Tag nicht ein.</Hilfe>{' '}
              <Zahl
                label="Höchststunden pro Tag"
                min={1}
                max={12}
                wert={l.maxTag}
                setze={v =>
                  aendereLehrkraft(x => {
                    x.maxTag = v;
                  })
                }
              />
            </span>
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

function Auslastung({ verplant, verfuegbar }: { verplant: number; verfuegbar: number }) {
  const zuViel = verplant > verfuegbar;
  const rest = zuViel
    ? `${komma(verplant - verfuegbar)} zu viel`
    : verplant === verfuegbar
      ? 'ausgelastet'
      : `noch ${komma(verfuegbar - verplant)} frei`;
  return (
    <>
      <meter class={zuViel ? 'zuviel' : ''} min={0} max={Math.max(verfuegbar, verplant, 1)} value={verplant} aria-hidden="true" />
      <span class={zuViel ? 'rot' : ''}>
        {komma(verplant)} von {komma(verfuegbar)}
      </span>
      <br />
      <small>{rest}</small>
    </>
  );
}
