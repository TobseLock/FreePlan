import type { Plan } from '../../core/types';
import { setze, type Seite } from '../store';

interface Schritt {
  titel: string;
  text: string;
  erledigt: boolean;
  seite: Seite;
  knopf: string;
}

/** Was vor der ersten Planung noch eingetragen werden muss */
export function ersteSchritte(p: Plan): Schritt[] {
  const ohneLeitung = p.klassen.filter(k => !k.leitungIds.length).length;
  const ohneLehrkraft = p.unterricht.filter(u => u.gruppen.some(g => !g.lehrerIds.length)).length;
  return [
    {
      titel: 'Lehrkräfte eintragen',
      text: 'Kürzel, Stunden pro Woche und Fächer.',
      erledigt: p.lehrer.length > 0,
      seite: 'lehrer',
      knopf: 'Zu den Lehrkräften',
    },
    {
      titel: 'Klassenlehrkräfte zuordnen',
      text: ohneLeitung
        ? `Bei ${ohneLeitung} Klassen fehlt noch jemand. Zwei pro Klasse sind möglich.`
        : 'Alle Klassen haben eine Klassenlehrkraft.',
      erledigt: !ohneLeitung,
      seite: 'klassen',
      knopf: 'Zu den Klassen',
    },
    {
      titel: 'Unterricht anlegen',
      text: 'Die Fächer lassen sich mit einem Klick aus der Stundentafel übernehmen.',
      erledigt: p.unterricht.length > 0,
      seite: 'unterricht',
      knopf: 'Zum Unterricht',
    },
    {
      titel: 'Unterricht verteilen',
      text: ohneLehrkraft ? `Bei ${ohneLehrkraft} Einträgen fehlt noch eine Lehrkraft.` : 'Festlegen, wer welches Fach gibt.',
      erledigt: p.unterricht.length > 0 && !ohneLehrkraft,
      seite: 'unterricht',
      knopf: 'Zum Unterricht',
    },
  ];
}

export function ErsteSchritte({ schritte }: { schritte: Schritt[] }) {
  // Nur der nächste Schritt ist hervorgehoben, damit klar ist, wo es weitergeht.
  const naechster = schritte.find(s => !s.erledigt);
  return (
    <section class="rasterbereich">
      <h1>So entsteht dein Stundenplan</h1>
      <ol class="schritte">
        {schritte.map(s => (
          <li key={s.titel} class={s.erledigt ? 'erledigt' : ''}>
            <div>
              <b>{s.titel}</b>
              <p>{s.text}</p>
            </div>
            {s.erledigt ? (
              <span>Erledigt</span>
            ) : (
              <button class={s === naechster ? 'haupt' : ''} onClick={() => setze({ seite: s.seite })}>
                {s.knopf}
              </button>
            )}
          </li>
        ))}
        <li>
          <div>
            <b>Planen lassen</b>
            <p>Oben rechts auf „Automatisch planen“ klicken. Danach kannst du alles von Hand verschieben.</p>
          </div>
        </li>
      </ol>
    </section>
  );
}
