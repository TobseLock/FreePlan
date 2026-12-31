import { useState } from 'preact/hooks';
import { GESPERRT, TAGE, TAGE_LANG, UNGERN } from '../../core/types';
import type { SperrArt } from '../../core/types';
import { ART_EINZAHL, ART_MEHRZAHL, eintraege } from '../ansicht';
import { aendere, plan, setze, useStore } from '../store';
import { Umschalter, Wahl } from '../teile';
import { Seitenrahmen } from './rahmen';

const FREI = 0;
const NAME = ['frei', 'ungern', 'gesperrt'];
const NAECHSTER: Record<number, number> = { [FREI]: GESPERRT, [GESPERRT]: UNGERN, [UNGERN]: FREI };
const ARTEN: [SperrArt, string][] = [
  ['l', ART_MEHRZAHL.l],
  ['k', ART_MEHRZAHL.k],
  ['r', ART_MEHRZAHL.r],
];
/** Feld „Tag-Stunde“ → frei, ungern oder gesperrt */
type Werte = Record<string, number>;

export function Sperrzeiten() {
  const { ansicht, ziel } = useStore();
  const p = plan();
  const art = ansicht === 'alle' ? 'l' : ansicht;
  const liste = eintraege(p, art);
  const id = liste.some(([i]) => i === ziel) ? ziel : liste[0]?.[0];
  const mitMarke = liste.map(([i, name]): [string, string] => [i, name + (p.sperren[`${art}:${i}`] ? ' •' : '')]);
  return (
    <Seitenrahmen
      titel="Sperrzeiten"
      text="Klicken wechselt zwischen frei, gesperrt und ungern. Ziehen markiert mehrere Felder, ein Klick auf Tag oder Stunde sperrt alles. Gründe werden nicht gespeichert."
    >
      <div class="leiste">
        <Umschalter
          label="Sperrzeiten für"
          wert={art}
          optionen={ARTEN}
          setze={neu => setze({ ansicht: neu, ziel: eintraege(p, neu)[0]?.[0] ?? '' })}
        />
        {id && <Wahl label={ART_EINZAHL[art]} wert={id} optionen={mitMarke} setze={v => v && setze({ ziel: v })} />}
      </div>
      {id ? <Sperrtabelle schluessel={`${art}:${id}`} /> : <p class="leer">Noch keine Einträge angelegt.</p>}
    </Seitenrahmen>
  );
}

function Sperrtabelle({ schluessel }: { schluessel: string }) {
  const p = plan();
  /** Solange die Maustaste gedrückt ist: der Wert, mit dem gemalt wird, und die bisher übermalten Felder */
  const [malen, setMalen] = useState<{ wert: number; felder: Werte } | null>(null);
  const wertVon = (feld: string) => malen?.felder[feld] ?? p.sperren[schluessel]?.[feld] ?? FREI;

  const schreibe = (werte: Werte) =>
    aendere('Sperrzeiten ändern', entwurf => {
      const sperren = (entwurf.sperren[schluessel] ??= {});
      for (const [feld, wert] of Object.entries(werte)) {
        if (wert === FREI) delete sperren[feld];
        else sperren[feld] = wert;
      }
    });
  /** Sperrt alle Felder; sind sie es schon, werden alle frei. */
  const schalteAlle = (felder: string[]) => {
    const wert = felder.every(feld => wertVon(feld) === GESPERRT) ? FREI : GESPERRT;
    schreibe(Object.fromEntries(felder.map(feld => [feld, wert])));
  };
  const beende = () => {
    if (!malen) return;
    schreibe(malen.felder);
    setMalen(null);
  };
  const zeichneFeld = (tag: number, stunde: number) => {
    const feld = `${tag}-${stunde}`;
    const wert = wertVon(feld);
    return (
      <td key={feld}>
        <button
          class={NAME[wert]}
          data-sperre={feld}
          aria-label={`${TAGE_LANG[tag]} ${stunde + 1}. Stunde: ${NAME[wert]}`}
          onPointerDown={e => {
            // Auf Touchgeräten hielte sonst das erste Feld alle weiteren Ereignisse fest.
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            setMalen({ wert: NAECHSTER[wert], felder: { [feld]: NAECHSTER[wert] } });
          }}
          onPointerEnter={() => {
            if (malen) setMalen({ ...malen, felder: { ...malen.felder, [feld]: malen.wert } });
          }}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            schreibe({ [feld]: NAECHSTER[wert] });
          }}
        >
          {wert !== FREI && NAME[wert]}
        </button>
      </td>
    );
  };
  return (
    <table class="sperrtabelle" onPointerUp={beende} onPointerLeave={beende}>
      <thead>
        <tr>
          <th />
          {TAGE_LANG.map((name, tag) => (
            <th key={name}>
              <button onClick={() => schalteAlle(p.stunden.map((_, stunde) => `${tag}-${stunde}`))}>{name}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {p.stunden.map((_, stunde) => (
          <tr key={stunde}>
            <th>
              <button onClick={() => schalteAlle(TAGE.map((_, tag) => `${tag}-${stunde}`))}>{stunde + 1}.</button>
            </th>
            {TAGE.map((_, tag) => zeichneFeld(tag, stunde))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
