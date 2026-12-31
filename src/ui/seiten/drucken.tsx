import { useState } from 'preact/hooks';
import { createPortal } from 'preact';
import { TAGE } from '../../core/types';
import type { Fach, Plan, SperrArt } from '../../core/types';
import { fachVon, hatPauseNach, unterrichtVon, verteileSpuren } from '../../core/modell';
import { ART_EINZAHL, ART_MEHRZAHL, eintraege, feldText, gehoertZu } from '../ansicht';
import { plan, useStore, type Ansicht } from '../store';
import { spurbreite } from '../stundenplan/bloecke';
import { Gesamttabelle } from '../stundenplan/gesamtplan';
import { fachfarbe, Mehrfach, Umschalter } from '../teile';

const OPTIONEN = { farbe: 'In Farbe', zeiten: 'Uhrzeiten', details: 'Lehrkraft und Raum', quer: 'Querformat' };
type Druckoption = keyof typeof OPTIONEN;
type Druckoptionen = Record<Druckoption, boolean>;

export function Drucken() {
  const { projekt } = useStore();
  const p = plan();
  const [ansicht, setAnsicht] = useState<Ansicht>('k');
  const [gewaehlt, setGewaehlt] = useState<string[]>([]);
  const [optionen, setOptionen] = useState<Druckoptionen>({ farbe: false, zeiten: true, details: true, quer: false });
  const gesamt = ansicht === 'alle';
  const quer = gesamt || optionen.quer;

  const liste = gesamt ? [] : eintraege(p, ansicht);
  // Ohne Auswahl alle, aber keine leeren Blätter für Räume und Lehrkräfte ohne Unterricht
  const lohntSich = ([id]: [string, string]) =>
    ansicht === 'k' || (!gesamt && p.unterricht.some(u => gehoertZu(p, u, ansicht, id)));
  const auswahl = liste.filter(([id]) => gewaehlt.includes(id));
  const drucke = auswahl.length ? auswahl : liste.filter(lohntSich);
  const blaetter = gesamt ? (
    <Gesamtblatt p={p} schule={projekt.schule} farbe={optionen.farbe} />
  ) : (
    drucke.map(([id, name]) => (
      <Blatt key={id} p={p} art={ansicht} id={id} name={name} schule={projekt.schule} optionen={optionen} />
    ))
  );
  const seiten = gesamt ? 1 : drucke.length;
  const wechsle = (neu: Ansicht) => {
    setAnsicht(neu);
    setGewaehlt([]);
  };
  const angeboten = (Object.keys(OPTIONEN) as Druckoption[]).filter(o => !gesamt || o === 'farbe');
  return (
    <div class="druckseite">
      <aside>
        <h1>Drucken / PDF</h1>
        <Umschalter
          label="Ansicht"
          wert={ansicht}
          setze={wechsle}
          optionen={[...Object.entries(ART_MEHRZAHL), ['alle', 'Gesamt']] as [Ansicht, string][]}
        />
        {!gesamt && (
          <>
            <p>Auswahl (leer = alle)</p>
            <Mehrfach label="Auswahl" werte={gewaehlt} optionen={liste} setze={setGewaehlt} />
          </>
        )}
        <div class="optionen">
          {angeboten.map(o => (
            <label key={o}>
              <input type="checkbox" checked={optionen[o]} onChange={() => setOptionen({ ...optionen, [o]: !optionen[o] })} />{' '}
              {OPTIONEN[o]}
            </label>
          ))}
        </div>
        <button class="haupt" onClick={() => print()}>
          Drucken oder als PDF speichern
        </button>
        <p class="klein">
          Für ein PDF im Druckfenster als Ziel „Als PDF speichern“ wählen. {seiten} {seiten === 1 ? 'Seite' : 'Seiten'}.
        </p>
      </aside>
      <div class="vorschau">{blaetter}</div>
      {createPortal(
        <>
          <style>{`@page{size:A4 ${quer ? 'landscape' : 'portrait'};margin:12mm}`}</style>
          {blaetter}
        </>,
        document.getElementById('druck')!,
      )}
    </div>
  );
}

const Blattkopf = ({ schule, halbjahr, titel }: { schule: string; halbjahr: string; titel: string }) => (
  <>
    <header>
      <b>{schule}</b>
      <span>{halbjahr}</span>
    </header>
    <h1>{titel}</h1>
  </>
);

const Gesamtblatt = ({ p, schule, farbe }: { p: Plan; schule: string; farbe: boolean }) => (
  <article class={'blatt quer' + (farbe ? '' : ' schwarzweiss')}>
    <Blattkopf schule={schule} halbjahr={p.name} titel="Alle Klassen" />
    <Gesamttabelle p={p} />
  </article>
);

interface Blatteigenschaften {
  p: Plan;
  art: SperrArt;
  id: string;
  name: string;
  schule: string;
  optionen: Druckoptionen;
}
function Blatt({ p, art, id, name, schule, optionen }: Blatteigenschaften) {
  const plaetze = p.plaetze.filter(x => gehoertZu(p, unterrichtVon(p, x.uId)!, art, id));
  const unterrichte = plaetze.map(x => unterrichtVon(p, x.uId)!);
  const faecher = new Set<Fach>(unterrichte.flatMap(u => u.gruppen.map(g => fachVon(p, g.fachId)!)));
  const legende = [...faecher].map(f => `${f.kuerzel} = ${f.name}`);
  if (unterrichte.some(u => u.zusatz)) legende.push('+ = Zusatzförderung');
  const pause = (stunde: number) => (hatPauseNach(p, stunde) ? ' pause' : '');
  return (
    <article class={'blatt' + (optionen.quer ? ' quer' : '')}>
      <Blattkopf schule={schule} halbjahr={p.name} titel={`${ART_EINZAHL[art]} ${name}`} />
      <div class="druckraster" style={{ gridTemplateRows: `9mm repeat(${p.stunden.length}, 1fr)` }}>
        <div class="druckkopf" />
        {TAGE.map((tag, i) => (
          <div key={tag} class="druckkopf" style={{ gridColumn: i + 2, gridRow: 1 }}>
            {tag}
          </div>
        ))}
        {p.stunden.map(({ start, ende }, i) => (
          <div key={i} class={'druckkopf' + pause(i)} style={{ gridColumn: 1, gridRow: i + 2 }}>
            <b>{i + 1}</b>
            {optionen.zeiten && (
              <small>
                {start}–{ende}
              </small>
            )}
          </div>
        ))}
        {TAGE.flatMap((_, tag) =>
          p.stunden.map((_, stunde) => (
            <div
              key={`${tag}-${stunde}`}
              class={'druckfeld' + pause(stunde)}
              style={{ gridColumn: tag + 2, gridRow: stunde + 2 }}
            />
          )),
        )}
        {verteileSpuren(plaetze).map(({ platz: x, spur, spuren }) => {
          const u = unterrichtVon(p, x.uId)!;
          const { fach, zeilen, farbe } = feldText(p, u, art, id);
          const lage = { gridColumn: x.tag + 2, gridRow: `${x.stunde + 2} / span ${x.laenge}`, ...spurbreite(spur, spuren) };
          return (
            <div
              key={x.id}
              class={'druckstunde' + (hatPauseNach(p, x.stunde + x.laenge - 1) ? ' vor-pause' : '')}
              style={{ ...lage, ...(optionen.farbe && fachfarbe(farbe)) }}
            >
              <b>
                {fach}
                {u.zusatz && ' +'}
              </b>
              {optionen.details && zeilen.map(zeile => <small key={zeile}>{zeile}</small>)}
            </div>
          );
        })}
      </div>
      <footer>{legende.join('   ')}</footer>
    </article>
  );
}
