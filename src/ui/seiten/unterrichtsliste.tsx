import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import type { Gruppe, Plan, Unterricht } from '../../core/types';
import { ausStundentafel, teileUnterricht } from '../../core/aenderungen';
import { fachText, fachVon, klassenStunden, klassenText, lehrerVon, neueId, uText } from '../../core/modell';
import { aendere, plan, sage, useStore } from '../store';
import { alsOptionen, fachfarbe, Hilfe, Mehrfach, Wahl, Zahl } from '../teile';
import { LoeschenKnopf, Seitenrahmen, Spalte } from './rahmen';

const LEERER_TEXT =
  'Noch kein Unterricht. „Aus Stundentafel ergänzen“ legt für alle Klassen die vorgesehenen Fächer an. Danach musst du nur noch Lehrkräfte zuordnen.';

export function Unterrichtsliste() {
  useStore();
  const p = plan();
  const [klasseId, setKlasseId] = useState<string | null>(null);
  const [offen, setOffen] = useState<string | null>(null);
  const sichtbar = p.unterricht.filter(u => !klasseId || u.klassenIds.includes(klasseId));

  const ergaenze = () => {
    let anzahl = 0;
    aendere('Unterricht aus Stundentafel', entwurf => {
      anzahl = ausStundentafel(entwurf);
    });
    sage(anzahl ? `${anzahl} Unterrichte ergänzt.` : 'Alle Klassen haben schon Unterricht in allen Fächern der Stundentafel.');
  };
  const fuegeHinzu = () => {
    const klasse = klasseId ?? p.klassen[0]?.id;
    const fachId = p.faecher[0]?.id;
    const id = neueId('u');
    if (!klasse || !fachId) return sage('Lege zuerst Klassen und Fächer an.', true);
    aendere('Unterricht hinzufügen', entwurf => {
      entwurf.unterricht.unshift({
        id,
        klassenIds: [klasse],
        gruppen: [{ fachId, lehrerIds: [], raumId: null }],
        stunden: 1,
        doppel: 0,
        zusatz: false,
      });
    });
    setOffen(id);
  };
  const teile = (u: Unterricht) => {
    let neu = '';
    if (
      aendere('Unterricht aufteilen', entwurf => {
        neu = teileUnterricht(entwurf, u.id);
      })
    )
      setOffen(neu);
  };
  const knoepfe = (
    <div class="knoepfe">
      <button onClick={ergaenze}>Aus Stundentafel ergänzen</button>
      <button class="haupt" onClick={fuegeHinzu}>
        Unterricht hinzufügen
      </button>
    </div>
  );
  return (
    <Seitenrahmen titel="Unterricht" text="Wer unterrichtet was, in welcher Klasse und wie oft." knopf={knoepfe}>
      <div class="leiste">
        <label>
          Klasse{' '}
          <Wahl
            label="Nach Klasse filtern"
            leer="Alle"
            wert={klasseId}
            optionen={alsOptionen(p.klassen, k => k.name)}
            setze={setKlasseId}
          />
        </label>
        {klasseId && <span>{klassenStunden(p, klasseId)} Wochenstunden</span>}
      </div>
      {!p.unterricht.length && <p class="leer">{LEERER_TEXT}</p>}
      {sichtbar.length > 0 && (
        <table class="daten">
          <thead>
            <tr>
              <Spalte name="Fach" />
              <Spalte
                name="Klassen"
                hilfe="Normalerweise eine. Mehrere nur, wenn sie wirklich gemeinsam Unterricht haben, wie bei den Religionskursen eines Jahrgangs."
              />
              <Spalte
                name="Lehrkräfte"
                hilfe="„+“ heißt Doppelbesetzung: beide sind gleichzeitig in der Gruppe. „/“ trennt Kurse, die gleichzeitig laufen."
              />
              <Spalte name="Std." hilfe="Stunden pro Woche." />
              <Spalte
                name="Doppelstunden"
                hilfe="Wie viele davon als Block aus zwei Stunden. 3 Std. mit 1 Doppelstunde ergibt einen Zweierblock und eine Einzelstunde."
              />
              <th />
            </tr>
          </thead>
          <tbody>
            {sichtbar.map(u => (
              <Unterrichtszeilen
                key={u.id}
                p={p}
                u={u}
                offen={offen === u.id}
                schalte={() => setOffen(offen === u.id ? null : u.id)}
                teile={() => teile(u)}
              />
            ))}
          </tbody>
        </table>
      )}
    </Seitenrahmen>
  );
}

type Aendere = (f: (u: Unterricht) => void) => void;

function Unterrichtszeilen({
  p,
  u,
  offen,
  schalte,
  teile,
}: {
  p: Plan;
  u: Unterricht;
  offen: boolean;
  schalte: () => void;
  teile: () => void;
}) {
  const aendereUnterricht: Aendere = f =>
    aendere(`${uText(p, u)} ändern`, entwurf => f(entwurf.unterricht.find(x => x.id === u.id)!));
  const setzeStunden = (stunden: number) =>
    aendereUnterricht(x => {
      x.stunden = stunden;
      x.doppel = Math.min(x.doppel, Math.floor(stunden / 2));
    });
  const lehrkraefte = u.gruppen.map(g => g.lehrerIds.map(id => lehrerVon(p, id)!.kuerzel).join(' + ') || 'fehlt').join(' / ');
  return (
    <Fragment>
      <tr class={offen ? 'offen' : ''}>
        <td>
          <span class="fachmarke" style={fachfarbe(fachVon(p, u.gruppen[0].fachId)!.farbe)}>
            {fachText(p, u)}
          </span>
          {u.zusatz && ' Zusatz'}
        </td>
        <td>
          {klassenText(p, u)}
          {u.klassenIds.length > 1 && <small> gemeinsam</small>}
        </td>
        <td class={u.gruppen.some(g => !g.lehrerIds.length) ? 'rot' : ''}>{lehrkraefte}</td>
        <td>
          <Zahl label="Wochenstunden" min={1} max={30} wert={u.stunden} setze={setzeStunden} />
        </td>
        <td>
          <Zahl
            label="Doppelstunden"
            max={Math.floor(u.stunden / 2)}
            wert={u.doppel}
            setze={v =>
              aendereUnterricht(x => {
                x.doppel = v;
              })
            }
          />
        </td>
        <td class="rechts">
          <button aria-expanded={offen} onClick={schalte}>
            {offen ? 'Fertig' : 'Bearbeiten'}
          </button>
        </td>
      </tr>
      {offen && (
        <tr class="editor">
          <td colSpan={6}>
            <Editor p={p} u={u} aendereUnterricht={aendereUnterricht} teile={teile} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function Editor({ p, u, aendereUnterricht, teile }: { p: Plan; u: Unterricht; aendereUnterricht: Aendere; teile: () => void }) {
  const setzeKlassen = (ids: string[]) => {
    if (!ids.length) return sage('Mindestens eine Klasse ist nötig.', true);
    aendereUnterricht(x => {
      x.klassenIds = ids;
    });
  };
  return (
    <>
      <div class="feldzeile">
        <b>Klassen</b>
        <Mehrfach label="Klassen" werte={u.klassenIds} optionen={alsOptionen(p.klassen, k => k.name)} setze={setzeKlassen} />
      </div>
      {u.gruppen.map((gruppe, i) => (
        <Gruppenfelder
          key={i}
          p={p}
          gruppe={gruppe}
          titel={u.gruppen.length > 1 ? `Gruppe ${i + 1}` : 'Gruppe'}
          aendereGruppe={f => aendereUnterricht(x => f(x.gruppen[i]))}
          entferne={
            u.gruppen.length > 1
              ? () =>
                  aendereUnterricht(x => {
                    x.gruppen.splice(i, 1);
                  })
              : undefined
          }
        />
      ))}
      <div class="feldzeile">
        <button
          onClick={() =>
            aendereUnterricht(x => {
              x.gruppen.push({ fachId: x.gruppen[0].fachId, lehrerIds: [], raumId: null });
            })
          }
        >
          Parallele Gruppe hinzufügen
        </button>
        <Hilfe>Für Kurse zur selben Zeit, zum Beispiel katholische und evangelische Religion.</Hilfe>
        <button disabled={u.stunden < 2} onClick={teile}>
          In zwei Teile aufteilen
        </button>
        <Hilfe>Wenn nur ein Teil der Stunden doppelt besetzt ist oder zwei Lehrkräfte sich ein Fach teilen.</Hilfe>
        <label>
          <input
            type="checkbox"
            checked={u.zusatz}
            onChange={() =>
              aendereUnterricht(x => {
                x.zusatz = !x.zusatz;
              })
            }
          />{' '}
          Zusatzförderung neben dem Klassenunterricht
        </label>
        <Hilfe>Einzelne Kinder werden aus dem laufenden Unterricht geholt. Die Klasse hat gleichzeitig normal Unterricht.</Hilfe>
        <LoeschenKnopf
          name={uText(p, u)}
          loesche={() =>
            aendere(`${uText(p, u)} löschen`, entwurf => {
              entwurf.unterricht = entwurf.unterricht.filter(x => x.id !== u.id);
            })
          }
        />
      </div>
    </>
  );
}

interface Gruppeneigenschaften {
  p: Plan;
  gruppe: Gruppe;
  titel: string;
  aendereGruppe: (f: (g: Gruppe) => void) => void;
  entferne?: () => void;
}
function Gruppenfelder({ p, gruppe, titel, aendereGruppe, entferne }: Gruppeneigenschaften) {
  // Wer das Fach geben kann, steht vorne.
  const kannFach = (l: Plan['lehrer'][number]) => Number(l.faecher.includes(gruppe.fachId));
  const lehrkraefte = [...p.lehrer].sort((a, b) => kannFach(b) - kannFach(a));
  return (
    <fieldset>
      <legend>{titel}</legend>
      <div class="feldzeile">
        <b>Fach</b>
        <Wahl
          label="Fach"
          wert={gruppe.fachId}
          optionen={alsOptionen(p.faecher, f => f.name)}
          setze={v =>
            v &&
            aendereGruppe(g => {
              g.fachId = v;
            })
          }
        />
        <b>Raum</b>
        <Wahl
          label="Raum"
          leer="automatisch"
          wert={gruppe.raumId}
          optionen={alsOptionen(p.raeume, r => r.name)}
          setze={v =>
            aendereGruppe(g => {
              g.raumId = v;
            })
          }
        />
        {entferne && (
          <button class="weg" onClick={entferne}>
            Gruppe entfernen
          </button>
        )}
      </div>
      <div class="feldzeile">
        <b>Lehrkräfte</b>
        <Mehrfach
          label="Lehrkräfte"
          werte={gruppe.lehrerIds}
          optionen={alsOptionen(lehrkraefte, l => l.kuerzel)}
          setze={v =>
            aendereGruppe(g => {
              g.lehrerIds = v;
            })
          }
        />
      </div>
    </fieldset>
  );
}
