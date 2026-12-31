/** Dialog „Automatisch planen“: einstellen, rechnen, Ergebnis erklären */
import { useEffect, useRef, useState } from 'preact/hooks';
import PlanerWorker from '../core/planer.worker?worker&inline';
import type { Plan, Platz } from '../core/types';
import { offeneBloecke, zeitFehler } from '../core/modell';
import { anzahlLaeufe, planeMehrfach } from '../core/mehrfach';
import { bereinigeErgebnis, type Fortschritt } from '../core/planer';
import { erklaere, type Meldung } from '../core/pruefung';
import { aendere, plan, pruefung, setze, useStore } from './store';
import { Dialog } from './teile';
import { Wochenbild } from './wochenbild';

const RECHENZEITEN: [sekunden: number, text: string][] = [
  [10, '10 Sekunden'],
  [30, '30 Sekunden'],
  [120, '2 Minuten'],
  [300, '5 Minuten'],
];
const MELDUNGEN_MAX = 8;
const nurFehler = (m: Meldung[]) => m.filter(x => x.stufe === 'fehler');
const ohneLehrkraft = (p: Plan) => p.unterricht.filter(u => u.gruppen.some(g => !g.lehrerIds.length)).length;

export function Automatik({ zu }: { zu: () => void }) {
  useStore();
  const p = plan();
  const [sekunden, setSekunden] = useState(30);
  const [nurOffene, setNurOffene] = useState(false);
  const [fehler, setFehler] = useState('');
  const [fortschritt, setFortschritt] = useState<Omit<Fortschritt, 'plaetze' | 'wunsch'> | null>(null);
  const [fertig, setFertig] = useState(false);
  const stoppe = useRef(() => {});
  const bisherBester = useRef<Platz[] | null>(null);
  useEffect(() => () => stoppe.current(), []);

  const beende = () => {
    stoppe.current();
    setFortschritt(null);
  };
  const uebernehme = (plaetze: Platz[]) => {
    aendere('Automatische Planung', entwurf => {
      entwurf.plaetze = plaetze;
    });
    beende();
    setFertig(true);
  };
  const starte = () => {
    bisherBester.current = null;
    setFehler('');
    setFortschritt({ anteil: 0, hart: 0, pflicht: 0 });
    const optionen = { ms: sekunden * 1000, nurOffene, seed: Math.floor(Math.random() * 1e9) };
    stoppe.current = planeMehrfach(() => new PlanerWorker(), anzahlLaeufe(navigator.hardwareConcurrency), p, optionen, {
      fortschritt: f => {
        if (f.plaetze) bisherBester.current = f.plaetze;
        setFortschritt(f);
      },
      fertig: uebernehme,
      fehler: text => {
        setFortschritt(null);
        setFehler(text);
      },
    });
  };

  if (fertig) return <Ergebnis p={p} zu={zu} />;
  if (fortschritt) {
    const knoepfe = (
      <>
        <button
          disabled={!bisherBester.current}
          onClick={() => uebernehme(bereinigeErgebnis(p, bisherBester.current!, nurOffene))}
        >
          Bisher besten Plan übernehmen
        </button>
        <button onClick={beende}>Abbrechen</button>
      </>
    );
    return (
      <Dialog titel="Plan wird berechnet" zu={() => {}} knoepfe={knoepfe}>
        <Wochenbild anteil={fortschritt.anteil} />
        <progress value={fortschritt.anteil} max={1} aria-label="Fortschritt" />
        <p>{standText(fortschritt)}</p>
      </Dialog>
    );
  }

  const zeiten = zeitFehler(p);
  const eingabefehler = nurFehler(pruefung().eingaben);
  const fehlende = ohneLehrkraft(p);
  const knoepfe = (
    <>
      <button onClick={zu}>Abbrechen</button>
      <button class="haupt" disabled={!p.unterricht.length || zeiten.length > 0} onClick={starte}>
        Planung starten
      </button>
    </>
  );
  return (
    <Dialog titel="Automatisch planen" zu={zu} knoepfe={knoepfe}>
      {!p.unterricht.length && <p>Es ist noch kein Unterricht angelegt.</p>}
      {zeiten.length > 0 && (
        <p class="kasten fehler">
          Bitte zuerst die Uhrzeiten unter „Zeiten“ korrigieren. Vorher lässt sich nicht verlässlich planen.
        </p>
      )}
      {eingabefehler.length > 0 && (
        <div class="kasten fehler">
          <b>So kann der Plan nicht vollständig aufgehen:</b>
          <Meldungen liste={eingabefehler} />
        </div>
      )}
      {fehlende > 0 && (
        <p class="kasten warnung">
          Bei {fehlende} Unterrichten fehlt eine Lehrkraft. Sie werden trotzdem gesetzt, aber ohne Prüfung auf Doppelbelegung der
          Lehrkraft.
        </p>
      )}
      <fieldset>
        <legend>Umfang</legend>
        <label>
          <input type="radio" name="umfang" checked={!nurOffene} onChange={() => setNurOffene(false)} /> Neu planen, fixierte
          Stunden bleiben
        </label>
        <label>
          <input type="radio" name="umfang" checked={nurOffene} onChange={() => setNurOffene(true)} /> Nur offene Stunden ergänzen
        </label>
      </fieldset>
      <fieldset>
        <legend>Rechenzeit</legend>
        {RECHENZEITEN.map(([wert, text]) => (
          <label key={wert}>
            <input type="radio" name="rechenzeit" checked={sekunden === wert} onChange={() => setSekunden(wert)} /> {text}
          </label>
        ))}
      </fieldset>
      {fehler && <p class="kasten fehler">{fehler}</p>}
    </Dialog>
  );
}

function standText({ anteil, hart, pflicht }: { anteil: number; hart: number; pflicht: number }) {
  if (!anteil) return 'Die Planung beginnt …';
  if (hart) return 'Noch passen nicht alle Stunden, der Planer sucht weiter.';
  if (pflicht) return 'Alle Stunden haben einen Platz. Einige Pflichtregeln sind noch verletzt.';
  return 'Alle Pflichtregeln sind erfüllt, jetzt werden die Wünsche verbessert.';
}
const Meldungen = ({ liste }: { liste: Meldung[] }) => (
  <>
    <ul>
      {liste.slice(0, MELDUNGEN_MAX).map(m => (
        <li key={m.text}>{m.text}</li>
      ))}
    </ul>
    {liste.length > MELDUNGEN_MAX && <p>und {liste.length - MELDUNGEN_MAX} weitere</p>}
  </>
);

function ergebnisTitel({
  offen,
  eingaben,
  planfehler,
  fehlende,
}: {
  offen: number;
  eingaben: number;
  planfehler: number;
  fehlende: number;
}) {
  if (offen) return 'Nicht alles konnte gesetzt werden';
  if (eingaben) return 'Alles gesetzt, aber die Eingaben enthalten Fehler';
  if (planfehler) return 'Alles gesetzt, aber der Plan enthält noch Fehler';
  if (fehlende) return 'Alles gesetzt, aber es fehlen noch Lehrkräfte';
  return 'Der Stundenplan ist vollständig';
}
function Ergebnis({ p, zu }: { p: Plan; zu: () => void }) {
  const { eingaben, plan: imPlan } = pruefung();
  const eingabefehler = nurFehler(eingaben);
  const planfehler = nurFehler(imPlan);
  const fehlende = ohneLehrkraft(p);
  const unerfuellt = imPlan.filter(m => m.stufe === 'hinweis').length;
  // Gleiche Blöcke desselben Unterrichts nur einmal erklären
  const offen = p.unterricht.flatMap(u => {
    const laengen = offeneBloecke(p, u);
    return [...new Set(laengen)].map(laenge => ({ u, laenge, anzahl: laengen.filter(x => x === laenge).length }));
  });
  const knoepfe = (
    <>
      <button
        onClick={() => {
          setze({ seite: 'pruefung' });
          zu();
        }}
      >
        Alle Meldungen ansehen
      </button>
      <button class="haupt" onClick={zu}>
        Zum Stundenplan
      </button>
    </>
  );
  return (
    <Dialog
      breit
      titel={ergebnisTitel({ offen: offen.length, eingaben: eingabefehler.length, planfehler: planfehler.length, fehlende })}
      zu={zu}
      knoepfe={knoepfe}
    >
      {eingabefehler.length > 0 && (
        <div class="kasten fehler">
          <b>Fehler in den Eingaben:</b>
          <Meldungen liste={eingabefehler} />
        </div>
      )}
      {offen.length > 0 && (
        <p>
          Der Planer hat in dieser Zeit keinen Platz gefunden. Das beweist nicht, dass es keinen gibt: Mehr Rechenzeit oder ein
          zweiter Versuch kann helfen.
        </p>
      )}
      {fehlende > 0 && <p class="kasten warnung">Bei {fehlende} Unterrichten fehlt noch eine Lehrkraft.</p>}
      {offen.map(({ u, laenge, anzahl }) => {
        const { titel, gruende, tipp } = erklaere(p, u, laenge);
        return (
          <div class="erklaerung" key={u.id + laenge}>
            <b>
              {titel}, {anzahl}× offen
            </b>
            <ul>
              {gruende.map(g => (
                <li key={g}>{g}</li>
              ))}
            </ul>
            <p>{tipp}</p>
          </div>
        );
      })}
      {planfehler.length > 0 && (
        <>
          <p>
            <b>Das stimmt noch nicht:</b>
          </p>
          <Meldungen liste={planfehler} />
        </>
      )}
      <p>
        {unerfuellt ? `${unerfuellt} Wünsche konnten nicht erfüllt werden.` : 'Alle Wünsche sind erfüllt.'} Mit „Rückgängig“
        kommst du zum vorherigen Plan zurück.
      </p>
    </Dialog>
  );
}
