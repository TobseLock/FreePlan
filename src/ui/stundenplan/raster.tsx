import { useEffect, useState } from 'preact/hooks';
import { GESPERRT, TAGE, TAGE_LANG, UNGERN } from '../../core/types';
import type { Plan, Platz, SperrArt } from '../../core/types';
import {
  hatPauseNach,
  klasseVon,
  komma,
  lehrerStunden,
  lehrerText,
  lehrerVon,
  sperre,
  unterrichtVon,
  uText,
  verteileSpuren,
  zeitText,
} from '../../core/modell';
import type { Konflikt } from '../../core/pruefung';
import { ART_EINZAHL, eintraege, feldText, gehoertZu } from '../ansicht';
import { Symbolbild } from '../symbole';
import { fachfarbe } from '../teile';
import { feld, spurbreite, type Auswahl, type Ziel } from './bloecke';

export interface Ziehen {
  beginne: (a: Auswahl) => (e: DragEvent) => void;
  beende: () => void;
}

/** Farbe und Bedeutung eines möglichen Zielfelds, von gut nach schlecht */
const LEGENDE = {
  gut: 'passt',
  wunsch: 'verletzt Wunsch',
  pflicht: 'verletzt Pflichtregel',
  belegt: 'belegt',
  nein: 'nicht möglich',
};
function urteil(konflikte: Konflikt[]): keyof typeof LEGENDE {
  if (konflikte.some(k => k.hart && !k.platzId)) return 'nein';
  if (konflikte.some(k => k.hart)) return 'belegt';
  if (konflikte.some(k => k.pflicht)) return 'pflicht';
  return konflikte.length ? 'wunsch' : 'gut';
}
function urteilText(konflikte: Konflikt[]) {
  const vorspann = (k: Konflikt) => (k.pflicht ? 'Pflichtregel verletzt: ' : k.hart ? '' : 'Wunsch nicht erfüllt: ');
  return konflikte.length ? konflikte.map(k => vorspann(k) + k.text).join(' ') : 'Passt.';
}
/** Alle Felder der Woche */
const jedesFeld = <T,>(p: Plan, zeichne: (tag: number, stunde: number) => T) =>
  TAGE.flatMap((_, tag) => p.stunden.map((_, stunde) => zeichne(tag, stunde)));
/** Lage im Raster. Erste Spalte und Zeile sind die Beschriftung. */
const lage = (tag: number, stunde: number, laenge = 1) => ({ gridColumn: tag + 2, gridRow: `${stunde + 2} / span ${laenge}` });

interface RasterEigenschaften {
  p: Plan;
  art: SperrArt;
  id: string;
  auswahl: Auswahl | null;
  zieht: boolean;
  urteile: Map<string, Konflikt[]>;
  fehlerhafte: Set<string>;
  ziehen: Ziehen;
  waehle: (a: Auswahl | null) => void;
  setzeAuf: (z: Ziel) => void;
}
export function Raster({ p, art, id, auswahl, zieht, urteile, fehlerhafte, ziehen, waehle, setzeAuf }: RasterEigenschaften) {
  const [hinweis, setHinweis] = useState('');
  useEffect(() => setHinweis(''), [auswahl]);
  const gewaehlt = p.plaetze.find(x => x.id === auswahl?.platzId);
  const pause = (stunde: number) => (hatPauseNach(p, stunde) ? ' pause' : '');
  const zeitArt = (tag: number, stunde: number) =>
    ({ [GESPERRT]: ' gesperrt', [UNGERN]: ' ungern' })[sperre(p, art, id, tag, stunde)] ?? '';
  /** Die gewählte Stunde bleibt anklickbar. Nur beim Ziehen ist auch ihr eigener Platz ein Ziel. */
  const eigenerPlatz = (tag: number, stunde: number) =>
    !zieht && gewaehlt?.tag === tag && stunde >= gewaehlt.stunde && stunde < gewaehlt.stunde + gewaehlt.laenge;
  const eigene = p.plaetze.filter(x => gehoertZu(p, unterrichtVon(p, x.uId)!, art, id));

  const zeichneZiel = (tag: number, stunde: number) => {
    if (eigenerPlatz(tag, stunde)) return null;
    const konflikte = urteile.get(feld(tag, stunde))!;
    const text = urteilText(konflikte);
    return (
      <button
        key={'ziel' + feld(tag, stunde)}
        class={'zielfeld ' + urteil(konflikte)}
        data-ziel={feld(tag, stunde)}
        style={lage(tag, stunde)}
        aria-label={`${zeitText(tag, stunde)}: ${text}`}
        title={text}
        onMouseEnter={() => setHinweis(text)}
        onClick={() => setzeAuf({ tag, stunde })}
        onDragOver={e => {
          e.preventDefault();
          if (hinweis !== text) setHinweis(text);
        }}
        onDrop={e => {
          e.preventDefault();
          setzeAuf({ tag, stunde });
        }}
      />
    );
  };
  return (
    <section class="rasterbereich">
      <Ueberschrift p={p} art={art} id={id} />
      <div class="raster" style={{ gridTemplateRows: `36px repeat(${p.stunden.length}, minmax(60px, 1fr))` }}>
        <div class="kopf ecke" />
        {TAGE_LANG.map((name, tag) => (
          <div key={name} class="kopf" style={{ gridColumn: tag + 2, gridRow: 1 }}>
            {name}
          </div>
        ))}
        {p.stunden.map(({ start, ende }, stunde) => (
          <div key={stunde} class={'kopf uhrzeit' + pause(stunde)} style={{ gridColumn: 1, gridRow: stunde + 2 }}>
            <b>{stunde + 1}</b>
            <small>
              {start}
              <br />
              {ende}
            </small>
          </div>
        ))}
        {jedesFeld(p, (tag, stunde) => (
          <div
            key={feld(tag, stunde)}
            class={'feld' + pause(stunde) + zeitArt(tag, stunde)}
            data-feld={feld(tag, stunde)}
            style={lage(tag, stunde)}
          />
        ))}
        {verteileSpuren(eigene).map(({ platz, spur, spuren }) => (
          <Stunde
            key={platz.id}
            p={p}
            platz={platz}
            art={art}
            id={id}
            breite={spurbreite(spur, spuren)}
            fehlerhaft={fehlerhafte.has(platz.id)}
            gewaehlt={platz === gewaehlt}
            ziehen={ziehen}
            waehle={waehle}
          />
        ))}
        {auswahl && !gewaehlt?.fix && jedesFeld(p, zeichneZiel)}
      </div>
      <p class="statuszeile" aria-live="polite">
        {auswahl
          ? hinweis || 'Zielfeld wählen: anklicken oder dorthin ziehen.'
          : 'Stunde ziehen oder anklicken, dann das Zielfeld wählen.'}
      </p>
      {auswahl && (
        <div class="legende">
          {Object.entries(LEGENDE).map(([art, text]) => (
            <span key={art} class={art}>
              {text}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function Ueberschrift({ p, art, id }: { p: Plan; art: SperrArt; id: string }) {
  const lehrkraft = art === 'l' && lehrerVon(p, id);
  const leitung = (art === 'k' && klasseVon(p, id)?.leitungIds) || [];
  return (
    <h1>
      {ART_EINZAHL[art]} {eintraege(p, art).find(([i]) => i === id)?.[1]}
      {lehrkraft && (
        <small>
          {lehrerStunden(p, id)} von {komma(lehrkraft.deputat - lehrkraft.anrechnung)} Std. verplant
        </small>
      )}
      {leitung.length > 0 && <small>Klassenleitung {leitung.map(l => lehrerVon(p, l)?.kuerzel).join(' und ')}</small>}
    </h1>
  );
}

interface StundeEigenschaften {
  p: Plan;
  platz: Platz;
  art: SperrArt;
  id: string;
  breite: object;
  fehlerhaft: boolean;
  gewaehlt: boolean;
  ziehen: Ziehen;
  waehle: (a: Auswahl | null) => void;
}
function Stunde({ p, platz, art, id, breite, fehlerhaft, gewaehlt, ziehen, waehle }: StundeEigenschaften) {
  const u = unterrichtVon(p, platz.uId)!;
  const { fach, zeilen, farbe } = feldText(p, u, art, id);
  const auswahl: Auswahl = { unterrichtId: u.id, laenge: platz.laenge, platzId: platz.id };
  const vorPause = hatPauseNach(p, platz.stunde + platz.laenge - 1);
  return (
    <button
      data-platz={platz.id}
      draggable={!platz.fix}
      class={'stunde' + (fehlerhaft ? ' konflikt' : '') + (gewaehlt ? ' gewaehlt' : '') + (vorPause ? ' vor-pause' : '')}
      style={{ ...lage(platz.tag, platz.stunde, platz.laenge), ...breite, ...fachfarbe(farbe) }}
      title={`${uText(p, u)}, ${lehrerText(p, u)}${platz.fix ? ', fixiert' : ''}`}
      onDragStart={ziehen.beginne(auswahl)}
      onDragEnd={ziehen.beende}
      onClick={() => waehle(gewaehlt ? null : auswahl)}
    >
      {platz.fix && (
        <span class="schloss">
          <Symbolbild name="schloss" />
        </span>
      )}
      <b>
        {fach}
        {u.zusatz && ' +'}
      </b>
      {zeilen.map(zeile => (
        <small key={zeile}>{zeile}</small>
      ))}
    </button>
  );
}
