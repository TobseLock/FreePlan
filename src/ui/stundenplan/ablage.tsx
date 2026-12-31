/** Rechte Spalte: die gewählte Stunde und alles, was noch keinen Platz hat */
import type { Plan, Platz, SperrArt } from '../../core/types';
import {
  fachText,
  fachVon,
  klassenText,
  lehrerText,
  offeneBloecke,
  offeneStunden,
  raumIds,
  raumVon,
  unterrichtVon,
} from '../../core/modell';
import { gehoertZu } from '../ansicht';
import { setze } from '../store';
import { fachfarbe, Hilfe } from '../teile';
import type { Auswahl } from './bloecke';
import type { Ziehen } from './raster';

interface AblageEigenschaften {
  p: Plan;
  art: SperrArt;
  id: string;
  auswahl: Auswahl | null;
  platz: Platz | undefined;
  ziehen: Ziehen;
  waehle: (a: Auswahl | null) => void;
  zeigeWohin: (a: Auswahl) => void;
  fixiere: (x: Platz) => void;
  nimmHeraus: (x: Platz) => void;
}
export function Ablage({ p, art, id, auswahl, platz, ziehen, waehle, zeigeWohin, fixiere, nimmHeraus }: AblageEigenschaften) {
  const insgesamt = p.unterricht.reduce((summe, u) => summe + offeneStunden(p, u), 0);
  // Gleiche Blöcke desselben Unterrichts zu einer Karte zusammenfassen, Doppelstunden zuerst
  const karten = p.unterricht
    .filter(u => gehoertZu(p, u, art, id))
    .flatMap(u => {
      const offen = offeneBloecke(p, u);
      return [2, 1].map(laenge => ({ u, laenge, anzahl: offen.filter(x => x === laenge).length })).filter(k => k.anzahl);
    });
  return (
    <aside
      class="ablage"
      onDragOver={e => {
        if (platz) e.preventDefault();
      }}
      onDrop={e => {
        e.preventDefault();
        if (platz) nimmHeraus(platz);
      }}
    >
      {platz && <Details p={p} platz={platz} fixiere={fixiere} nimmHeraus={nimmHeraus} />}
      <h2>
        Noch zu setzen{' '}
        <Hilfe>
          Diese Stunden haben noch keinen Platz. Zieh sie ins Raster oder klick auf „Wohin?“, um mögliche Plätze zu sehen.
        </Hilfe>
        <small>{insgesamt} Std. insgesamt</small>
      </h2>
      {!karten.length && <p class="leer">{p.unterricht.length ? 'Hier ist alles gesetzt.' : 'Noch kein Unterricht angelegt.'}</p>}
      {!p.unterricht.length && <button onClick={() => setze({ seite: 'unterricht' })}>Unterricht anlegen</button>}
      <ul>
        {karten.map(({ u, laenge, anzahl }) => {
          const a: Auswahl = { unterrichtId: u.id, laenge, platzId: null };
          const gewaehlt = auswahl?.platzId === null && auswahl.unterrichtId === u.id && auswahl.laenge === laenge;
          return (
            <li key={u.id + laenge}>
              <button
                class={'karte' + (gewaehlt ? ' gewaehlt' : '')}
                draggable
                onDragStart={ziehen.beginne(a)}
                onDragEnd={ziehen.beende}
                onClick={() => waehle(gewaehlt ? null : a)}
              >
                <span class="fachmarke" style={fachfarbe(fachVon(p, u.gruppen[0].fachId)!.farbe)}>
                  {fachText(p, u)}
                </span>
                <span class="wer">
                  {klassenText(p, u)}
                  <small>
                    {lehrerText(p, u)}
                    {laenge > 1 && ', Doppelstunde'}
                    {u.zusatz && ', Zusatz'}
                  </small>
                </span>
                <b>{anzahl}×</b>
              </button>
              <button class="wohin" onClick={() => zeigeWohin(a)}>
                Wohin?
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function Details({
  p,
  platz,
  fixiere,
  nimmHeraus,
}: Pick<AblageEigenschaften, 'p' | 'fixiere' | 'nimmHeraus'> & { platz: Platz }) {
  const u = unterrichtVon(p, platz.uId)!;
  return (
    <div class="details">
      <h2>Gewählte Stunde</h2>
      <dl>
        <dt>Fach</dt>
        <dd>{u.gruppen.map(g => fachVon(p, g.fachId)!.name).join(' / ')}</dd>
        <dt>Klassen</dt>
        <dd>{klassenText(p, u)}</dd>
        <dt>Lehrkraft</dt>
        <dd>{lehrerText(p, u)}</dd>
        <dt>Raum</dt>
        <dd>{[...new Set(raumIds(p, u))].map(r => raumVon(p, r)!.name).join(', ') || '–'}</dd>
      </dl>
      <button onClick={() => fixiere(platz)}>{platz.fix ? 'Fixierung lösen' : 'Fixieren'}</button>
      <Hilfe>Fixierte Stunden bleiben liegen, auch wenn du automatisch neu planen lässt.</Hilfe>
      <button onClick={() => nimmHeraus(platz)} disabled={platz.fix}>
        Herausnehmen
      </button>
    </div>
  );
}
