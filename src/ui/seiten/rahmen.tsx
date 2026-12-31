/** Bausteine, die alle Eingabeseiten teilen */
import type { ComponentChildren } from 'preact';
import type { Plan, Unterricht } from '../../core/types';
import { schonGefragt } from '../store';
import { Hilfe } from '../teile';

export function Seitenrahmen({
  titel,
  text,
  knopf,
  children,
}: {
  titel: string;
  text?: string;
  knopf?: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <section class="seite">
      <header>
        <div>
          <h1>{titel}</h1>
          {text && <p>{text}</p>}
        </div>
        {knopf}
      </header>
      {children}
    </section>
  );
}

/** Spaltenüberschrift mit Erklärung */
export const Spalte = ({ name, hilfe }: { name: string; hilfe?: string }) => (
  <th>
    {name}
    {hilfe && (
      <>
        {' '}
        <Hilfe>{hilfe}</Hilfe>
      </>
    )}
  </th>
);

export const zaehleUnterricht = (p: Plan, trifftZu: (u: Unterricht) => boolean) => p.unterricht.filter(trifftZu).length;

/** Fragt nach, wenn der Eintrag noch in `verwendet` Unterrichten vorkommt. */
export function LoeschenKnopf({ name, verwendet = 0, loesche }: { name: string; verwendet?: number; loesche: () => void }) {
  const klick = () => {
    if (!verwendet) return loesche();
    const frage = `${name} wird in ${verwendet} Unterrichten verwendet. Wirklich löschen? Gesetzte Stunden können dadurch aus dem Plan fallen. (Lässt sich rückgängig machen.)`;
    if (confirm(frage)) schonGefragt(loesche);
  };
  return (
    <button class="weg" aria-label={`${name} löschen`} onClick={klick}>
      Löschen
    </button>
  );
}
