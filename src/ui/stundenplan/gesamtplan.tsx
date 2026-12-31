import { TAGE, TAGE_LANG } from '../../core/types';
import type { Plan } from '../../core/types';
import { fachText, fachVon, lehrerText, unterrichtVon, uText } from '../../core/modell';
import { setze } from '../store';
import { fachfarbe } from '../teile';

export function Gesamtplan({ p, fehlerhafte }: { p: Plan; fehlerhafte: Set<string> }) {
  return (
    <section class="rasterbereich">
      <h1>Alle Klassen</h1>
      <Gesamttabelle
        p={p}
        fehlerhafte={fehlerhafte}
        klassenname={k => (
          <button class="link" onClick={() => setze({ ansicht: 'k', ziel: k.id })}>
            {k.name}
          </button>
        )}
      />
    </section>
  );
}

interface Eigenschaften {
  p: Plan;
  fehlerhafte?: Set<string>;
  klassenname?: (k: Plan['klassen'][number]) => preact.ComponentChildren;
}
/** Erlaubt einen Umbruch nach „/“ und „+“, damit die schmalen Spalten reichen. */
const umbrechbar = (text: string) => text.replace(/[/+]/g, '$&\u200b');

/** Alle Klassen untereinander, die Woche nebeneinander. Auch für den Druck. */
export function Gesamttabelle({ p, fehlerhafte, klassenname = k => k.name }: Eigenschaften) {
  const tagesbeginn = (stunde: number) => (stunde === 0 ? 'tagesbeginn' : '');
  const zeichneFeld = (klasseId: string, tag: number, stunde: number) => {
    const hier = p.plaetze
      .filter(x => x.tag === tag && x.stunde <= stunde && stunde < x.stunde + x.laenge)
      .map(platz => ({ platz, u: unterrichtVon(p, platz.uId)! }))
      .filter(({ u }) => !u.zusatz && u.klassenIds.includes(klasseId));
    const erster = hier[0]?.u;
    const konflikt = hier.some(({ platz }) => fehlerhafte?.has(platz.id));
    return (
      <td
        key={`${tag}-${stunde}`}
        class={tagesbeginn(stunde) + (konflikt ? ' konflikt' : '')}
        style={erster && fachfarbe(fachVon(p, erster.gruppen[0].fachId)!.farbe)}
        title={erster && `${uText(p, erster)}, ${lehrerText(p, erster)}`}
      >
        {umbrechbar(hier.map(({ u }) => fachText(p, u)).join(' '))}
        {erster && <small>{umbrechbar(lehrerText(p, erster))}</small>}
      </td>
    );
  };
  return (
    <div class="gesamt">
      <table>
        <thead>
          <tr>
            <th rowSpan={2} />
            {TAGE_LANG.map(tag => (
              <th key={tag} colSpan={p.stunden.length} class="tagesbeginn">
                {tag}
              </th>
            ))}
          </tr>
          <tr>
            {TAGE.flatMap(tag =>
              p.stunden.map((_, stunde) => (
                <th key={tag + stunde} class={tagesbeginn(stunde)}>
                  {stunde + 1}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {p.klassen.map(k => (
            <tr key={k.id}>
              <th>{klassenname(k)}</th>
              {TAGE.flatMap((_, tag) => p.stunden.map((_, stunde) => zeichneFeld(k.id, tag, stunde)))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
