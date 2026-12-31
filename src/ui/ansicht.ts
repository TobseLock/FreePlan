/** Derselbe Stundenplan aus Sicht einer Klasse, einer Lehrkraft oder eines Raums */
import type { Plan, SperrArt, Unterricht } from '../core/types';
import { fachVon, gruppenRaum, klassenText, klasseVon, lehrerIds, lehrerVon, raumIds, raumVon } from '../core/modell';
import { alsOptionen, type Option } from './teile';

export const ART_EINZAHL: Record<SperrArt, string> = { k: 'Klasse', l: 'Lehrkraft', r: 'Raum' };
export const ART_MEHRZAHL: Record<SperrArt, string> = { k: 'Klassen', l: 'Lehrkräfte', r: 'Räume' };

export const gehoertZu = (p: Plan, u: Unterricht, art: SperrArt, id: string): boolean => {
  if (art === 'k') return u.klassenIds.includes(id);
  return (art === 'l' ? lehrerIds(u) : raumIds(p, u)).includes(id);
};
export const eintraege = (p: Plan, art: SperrArt): Option[] => {
  if (art === 'k') return alsOptionen(p.klassen, k => k.name);
  return art === 'l' ? alsOptionen(p.lehrer, l => l.kuerzel) : alsOptionen(p.raeume, r => r.name);
};

/** Beschriftung eines Feldes: Was schon in der Überschrift steht, wird weggelassen. */
export function feldText(p: Plan, u: Unterricht, art: SperrArt, id: string): { fach: string; zeilen: string[]; farbe: string } {
  const raumVonGruppe = (i: number) => gruppenRaum(p, u, i);
  const beteiligt = u.gruppen
    .map((gruppe, i) => ({ ...gruppe, raumId: raumVonGruppe(i) }))
    .filter(g => {
      if (art === 'k') return true;
      return art === 'l' ? g.lehrerIds.includes(id) : g.raumId === id;
    });
  const eigenerRaum = art === 'k' && beteiligt.length === 1 ? klasseVon(p, id)?.raumId : null;
  const raeume = [...new Set(beteiligt.map(g => g.raumId))]
    .filter(r => r && r !== eigenerRaum)
    .map(r => raumVon(p, r)!.name)
    .join('/');
  const lehrkraefte = beteiligt.map(g => g.lehrerIds.map(l => lehrerVon(p, l)?.kuerzel).join('+') || '–').join('/');
  const klassen = klassenText(p, u);
  const zeilen = { k: [lehrkraefte, raeume], l: [klassen, raeume], r: [klassen, lehrkraefte] }[art];
  return {
    fach: [...new Set(beteiligt.map(g => fachVon(p, g.fachId)?.kuerzel))].join('/'),
    zeilen: zeilen.filter(Boolean),
    farbe: fachVon(p, (beteiligt[0] ?? u.gruppen[0]).fachId)!.farbe,
  };
}
