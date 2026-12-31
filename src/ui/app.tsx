import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import {
  oeffnen,
  plan,
  pruefung,
  rueckgaengig,
  setze,
  speichern,
  useStore,
  wechsleHalbjahr,
  wiederholen,
  type Seite,
} from './store';
import { Automatik } from './automatik';
import { Halbjahre, ProjektDialog } from './dialoge';
import { Startseite } from './startseite';
import { Symbolbild, type Symbolname } from './symbole';
import { Stundenplan } from './stundenplan/stundenplan';
import { Drucken } from './seiten/drucken';
import { Faecher } from './seiten/faecher';
import { Klassen } from './seiten/klassen';
import { Lehrkraefte } from './seiten/lehrkraefte';
import { Pruefung } from './seiten/pruefung';
import { Raeume } from './seiten/raeume';
import { Regeln } from './seiten/regeln';
import { Sperrzeiten } from './seiten/sperrzeiten';
import { Stundentafel } from './seiten/stundentafel';
import { Unterrichtsliste } from './seiten/unterrichtsliste';
import { Zeiten } from './seiten/zeiten';

const SEITEN: Record<Seite, { name: string; Inhalt: ComponentType }> = {
  plan: { name: 'Stundenplan', Inhalt: Stundenplan },
  pruefung: { name: 'Prüfung', Inhalt: Pruefung },
  druck: { name: 'Drucken', Inhalt: Drucken },
  lehrer: { name: 'Lehrkräfte', Inhalt: Lehrkraefte },
  klassen: { name: 'Klassen', Inhalt: Klassen },
  raeume: { name: 'Räume', Inhalt: Raeume },
  faecher: { name: 'Fächer', Inhalt: Faecher },
  zeiten: { name: 'Zeiten', Inhalt: Zeiten },
  unterricht: { name: 'Unterricht', Inhalt: Unterrichtsliste },
  tafel: { name: 'Stundentafel', Inhalt: Stundentafel },
  sperren: { name: 'Sperrzeiten', Inhalt: Sperrzeiten },
  regeln: { name: 'Regeln', Inhalt: Regeln },
};
const NAVIGATION: { titel: string; seiten: Seite[] }[] = [
  { titel: 'Plan', seiten: ['plan', 'pruefung', 'druck'] },
  { titel: 'Schule', seiten: ['lehrer', 'klassen', 'raeume', 'faecher', 'zeiten'] },
  { titel: 'Vorgaben', seiten: ['unterricht', 'tafel', 'sperren', 'regeln'] },
];
type Dialogname = 'automatik' | 'halbjahre' | 'projekt';

function useTastenkuerzel() {
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const buchstabe = e.key.toLowerCase();
      if (buchstabe === 's') {
        e.preventDefault();
        speichern(e.shiftKey);
      }
      // In Eingabefeldern gehört Strg+Z dem Browser.
      if ((e.target as HTMLElement).closest('input,dialog')) return;
      if (buchstabe !== 'z' && buchstabe !== 'y') return;
      e.preventDefault();
      if (buchstabe === 'y' || e.shiftKey) wiederholen();
      else rueckgaengig();
    };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  }, []);
}

export function App() {
  const { geoeffnet, seite, meldung, dateiname, notfallGestoert, wiederhergestellt } = useStore();
  const [dialog, setDialog] = useState<Dialogname | null>(null);
  const zu = () => setDialog(null);
  useTastenkuerzel();
  const { Inhalt } = SEITEN[seite];
  return (
    <>
      {!geoeffnet ? (
        <Startseite />
      ) : (
        <div class="app">
          <Kopfzeile oeffne={setDialog} />
          <Navigation />
          <div class="inhalt">
            {notfallGestoert && (
              <p class="balken">
                Die automatische Notfallkopie funktioniert in diesem Browser nicht. Bitte regelmäßig speichern.
              </p>
            )}
            {wiederhergestellt && (
              <p class="balken">
                Letzter Stand wurde wiederhergestellt{dateiname && ` (${dateiname})`}. Beim nächsten Speichern wählst du die Datei
                einmal neu aus.
                <button onClick={() => setze({ wiederhergestellt: false })}>Verstanden</button>
              </p>
            )}
            <main>
              <Inhalt />
            </main>
          </div>
        </div>
      )}
      {meldung && (
        <div class={'toast' + (meldung.fehler ? ' fehler' : '')} role="status">
          {meldung.text}
        </div>
      )}
      {dialog === 'automatik' && <Automatik zu={zu} />}
      {dialog === 'halbjahre' && <Halbjahre zu={zu} />}
      {dialog === 'projekt' && <ProjektDialog zu={zu} />}
    </>
  );
}

const VERWALTEN = '+';
function Kopfzeile({ oeffne }: { oeffne: (d: Dialogname) => void }) {
  const { projekt, dateiname, geaendert, zurueck, vor } = useStore();
  const p = plan();
  const waehleHalbjahr = (e: { currentTarget: HTMLSelectElement }) => {
    const id = e.currentTarget.value;
    if (id !== VERWALTEN) return wechsleHalbjahr(id);
    e.currentTarget.value = p.id;
    oeffne('halbjahre');
  };
  return (
    <header class="kopfzeile">
      <b class="schule">{projekt.schule}</b>
      <select aria-label="Halbjahr" value={p.id} onChange={waehleHalbjahr}>
        {projekt.plaene.map(x => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
        <option value={VERWALTEN}>Halbjahre verwalten …</option>
      </select>
      <span class="datei">
        {(dateiname || !geaendert) && (
          <span class="dateiname" title={dateiname ?? ''}>
            {dateiname ?? 'Noch keine Datei'}
          </span>
        )}
        {geaendert && <span class="ungespeichert">nicht gespeichert</span>}
      </span>
      <div class="werkzeuge" role="toolbar" aria-label="Werkzeuge">
        <Werkzeug
          symbol="zurueck"
          text="Rückgängig"
          tue={rueckgaengig}
          aus={!zurueck.length}
          hinweis={zurueck.length ? `Strg+Z: ${zurueck.at(-1)!.was}` : ''}
        />
        <Werkzeug symbol="vor" text="Wiederholen" tue={wiederholen} aus={!vor.length} hinweis="Strg+Y" />
        <hr />
        <Werkzeug symbol="oeffnen" text="Öffnen" tue={oeffnen} />
        <Werkzeug symbol="speichern" text="Speichern" tue={() => speichern()} hinweis="Strg+S" />
        <Werkzeug symbol="projekt" text="Projekt …" tue={() => oeffne('projekt')} />
        <button class="haupt" onClick={() => oeffne('automatik')}>
          <Symbolbild name="automatisch" />
          Automatisch planen
        </button>
      </div>
    </header>
  );
}
const Werkzeug = ({
  symbol,
  text,
  tue,
  aus,
  hinweis,
}: {
  symbol: Symbolname;
  text: string;
  tue: () => void;
  aus?: boolean;
  hinweis?: string;
}) => (
  <button disabled={aus} onClick={tue} title={hinweis}>
    <Symbolbild name={symbol} />
    {text}
  </button>
);

function Navigation() {
  const { seite: aktuelle } = useStore();
  const { eingaben, plan: imPlan } = pruefung();
  const fehler = [...eingaben, ...imPlan].filter(m => m.stufe === 'fehler').length;
  return (
    <nav class="navigation" aria-label="Bereiche">
      {NAVIGATION.map(({ titel, seiten }) => (
        <div key={titel}>
          <h2>{titel}</h2>
          {seiten.map(seite => (
            <button key={seite} aria-current={seite === aktuelle ? 'page' : undefined} onClick={() => setze({ seite })}>
              <Symbolbild name={seite} />
              {SEITEN[seite].name}
              {seite === 'pruefung' && fehler > 0 && <em title={`${fehler} Fehler`}>{fehler}</em>}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
