import { useEffect, useState } from 'preact/hooks';
import type { Plan } from '../core/types';
import { kopierePlan } from '../core/aenderungen';
import { importiere } from '../core/projektdatei';
import { beispielProjekt } from '../core/beispielschule';
import { neuesProjekt } from '../core/vorgaben';
import { staende, type Stand } from './speicher';
import { aendere, darfVerwerfen, lade, lokalLoeschen, plan, sage, schonGefragt, sicherung, speichern, useStore } from './store';
import { Dialog, Text } from './teile';

export function Halbjahre({ zu }: { zu: () => void }) {
  const { projekt } = useStore();
  const p = plan();
  const [name, setName] = useState('2. Halbjahr');
  const [mitPlaetzen, setMitPlaetzen] = useState(true);

  const loesche = ({ id, name }: Plan) => {
    if (!confirm(`„${name}“ mit allen Daten löschen?`)) return;
    schonGefragt(() =>
      aendere(`${name} löschen`, (_, neu) => {
        neu.plaene = neu.plaene.filter(x => x.id !== id);
        if (neu.aktiv === id) neu.aktiv = neu.plaene[0].id;
      }),
    );
  };
  const legeAn = () => {
    aendere('Halbjahr anlegen', (vorlage, neu) => {
      const kopie = kopierePlan(vorlage, name.trim(), mitPlaetzen);
      neu.plaene.push(kopie);
      neu.aktiv = kopie.id;
    });
    zu();
  };
  return (
    <Dialog titel="Halbjahre" zu={zu}>
      <table class="daten">
        <tbody>
          {projekt.plaene.map((x, i) => (
            <tr key={x.id}>
              <td>
                <Text
                  label="Name"
                  max={40}
                  breite={220}
                  wert={x.name}
                  setze={v =>
                    aendere('Halbjahr umbenennen', (_, neu) => {
                      neu.plaene[i].name = v;
                    })
                  }
                />
              </td>
              <td>{x.id === p.id && 'geöffnet'}</td>
              <td>
                {projekt.plaene.length > 1 && (
                  <button class="weg" onClick={() => loesche(x)}>
                    Löschen
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <fieldset>
        <legend>Neues Halbjahr aus „{p.name}“</legend>
        <label>
          Name <input value={name} maxLength={40} onInput={e => setName(e.currentTarget.value)} />
        </label>
        <label>
          <input type="checkbox" checked={mitPlaetzen} onChange={() => setMitPlaetzen(!mitPlaetzen)} /> Gesetzte Stunden mit
          übernehmen
        </label>
        <p class="klein">Klassen, Lehrkräfte, Unterricht und Regeln werden kopiert und sind danach unabhängig.</p>
        <button class="haupt" disabled={!name.trim()} onClick={legeAn}>
          Anlegen
        </button>
      </fieldset>
    </Dialog>
  );
}

export function ProjektDialog({ zu }: { zu: () => void }) {
  const { projekt } = useStore();
  const [fruehere, setFruehere] = useState<Stand[]>([]);
  useEffect(() => {
    staende().then(setFruehere, () => {});
  }, []);

  const ersetze = (ladeNeues: () => void) => {
    if (!darfVerwerfen()) return;
    ladeNeues();
    zu();
  };
  const ladeStand = (stand: Stand) => {
    try {
      lade(importiere(stand.text), { dateiname: stand.dateiname, geaendert: true });
      sage(`Früherer Stand von „${stand.schule}“ geladen.`);
    } catch (e) {
      sage((e as Error).message, true);
    }
  };
  const loescheKopien = async () => {
    if (!confirm('Notfallkopie und frühere Stände in diesem Browser löschen? Gespeicherte Projektdateien bleiben erhalten.'))
      return;
    await lokalLoeschen();
    setFruehere([]);
    sage('Lokale Kopien gelöscht. Neue entstehen erst bei der nächsten Änderung oder beim Speichern.');
  };
  const eigene = fruehere.filter(s => s.projektId === projekt.id);
  const andere = fruehere.filter(s => s.projektId !== projekt.id);
  return (
    <Dialog titel="Projekt" zu={zu}>
      <p>
        <label>
          Name der Schule{' '}
          <Text
            label="Name der Schule"
            max={60}
            breite={260}
            wert={projekt.schule}
            setze={v =>
              aendere('Schule umbenennen', (_, neu) => {
                neu.schule = v;
              })
            }
          />
        </label>
      </p>
      <div class="knoepfe">
        <button
          onClick={() => {
            zu();
            speichern(true);
          }}
        >
          Speichern unter
        </button>
        <button onClick={sicherung}>Sicherungskopie erstellen</button>
        <button onClick={() => ersetze(() => lade(neuesProjekt(), { geaendert: true }))}>Neues Projekt</button>
        <button onClick={() => ersetze(() => lade(beispielProjekt()))}>Beispielschule laden</button>
      </div>
      <h3>Frühere Stände auf diesem Rechner</h3>
      {!fruehere.length && <p class="leer">Noch keine. Beim Speichern und alle 10 Minuten wird einer angelegt.</p>}
      {eigene.length > 0 && <Staende liste={eigene} waehle={s => ersetze(() => ladeStand(s))} />}
      {andere.length > 0 && (
        <>
          <h4>Andere Projekte</h4>
          <Staende liste={andere} waehle={s => ersetze(() => ladeStand(s))} />
        </>
      )}
      <h3>Gemeinsam genutzter Rechner</h3>
      <button class="weg" onClick={loescheKopien}>
        Lokale Kopien löschen
      </button>
    </Dialog>
  );
}
const Staende = ({ liste, waehle }: { liste: Stand[]; waehle: (s: Stand) => void }) => (
  <ul class="staende">
    {liste.map(s => (
      <li key={s.zeit}>
        <span>
          {new Date(s.zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}
          <small>{[s.schule, s.halbjahr, s.dateiname].filter(Boolean).join(', ')}</small>
        </span>
        <button onClick={() => waehle(s)}>Laden</button>
      </li>
    ))}
  </ul>
);
