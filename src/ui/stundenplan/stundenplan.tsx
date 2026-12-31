/** Seite „Stundenplan“: Raster zum Ziehen und Klicken, daneben die noch offenen Stunden */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { TAGE } from '../../core/types';
import type { Plan, Platz, SperrArt } from '../../core/types';
import { neueId, offeneStunden, unterrichtVon, uText, zeitText } from '../../core/modell';
import { bewertePlatz, erklaere, pruefePlan, pruefePlatz, type Konflikt } from '../../core/pruefung';
import { ART_MEHRZAHL, eintraege, gehoertZu } from '../ansicht';
import { aendere, plan, pruefung, sage, setze, useStore, type Ansicht } from '../store';
import { Dialog, Umschalter } from '../teile';
import { Ablage } from './ablage';
import { feld, type Auswahl, type Ziel } from './bloecke';
import { ErsteSchritte, ersteSchritte } from './erste-schritte';
import { Gesamtplan } from './gesamtplan';
import { Konfliktfrage } from './konfliktfrage';
import { Raster } from './raster';

const FIXIERT = 'Die Stunde ist fixiert. Löse zuerst die Fixierung.';
const ohneHarte = (konflikte: Konflikt[]) => !konflikte.some(k => k.hart);

export function Stundenplan() {
  const { ansicht, ziel } = useStore();
  const p = plan();
  const [gewaehlt, setGewaehlt] = useState<Auswahl | null>(null);
  const [zieht, setZieht] = useState(false);
  const [frage, setFrage] = useState<{ auswahl: Auswahl; ziel: Ziel; konflikte: Konflikt[] } | null>(null);
  const [wohin, setWohin] = useState<Auswahl | null>(null);

  const liste = ansicht === 'alle' ? [] : eintraege(p, ansicht);
  const id = liste.some(([i]) => i === ziel) ? ziel : (liste[0]?.[0] ?? '');
  useEffect(() => setGewaehlt(null), [ansicht, id, p.id]);

  // Nach Rückgängig oder Löschen kann die gewählte Stunde verschwunden sein.
  const nochDa = (a: Auswahl) => unterrichtVon(p, a.unterrichtId) && (!a.platzId || p.plaetze.some(x => x.id === a.platzId));
  const auswahl = gewaehlt && nochDa(gewaehlt) ? gewaehlt : null;
  const platz = p.plaetze.find(x => x.id === auswahl?.platzId);

  // Einmal je Auswahl berechnen, nicht bei jeder Mausbewegung
  const urteile = useMemo(() => {
    const ergebnis = new Map<string, Konflikt[]>();
    const u = auswahl && unterrichtVon(p, auswahl.unterrichtId);
    if (!u) return ergebnis;
    TAGE.forEach((_, tag) =>
      p.stunden.forEach((_, stunde) =>
        ergebnis.set(feld(tag, stunde), bewertePlatz(p, u, tag, stunde, auswahl.laenge, auswahl.platzId)),
      ),
    );
    return ergebnis;
  }, [p, auswahl?.unterrichtId, auswahl?.platzId, auswahl?.laenge]);

  /** Setzt die Stunde. `raus` wird herausgenommen, `tausch` wandert auf den alten Platz. */
  const setzeStunde = (a: Auswahl, { tag, stunde }: Ziel, raus: string[] = [], tausch?: Platz) => {
    const meldungen = () =>
      pruefePlan(plan())
        .filter(m => m.stufe === 'fehler')
        .map(m => m.text);
    const vorher = new Set(meldungen());
    aendere(`${uText(p, unterrichtVon(p, a.unterrichtId)!)} auf ${zeitText(tag, stunde)}`, entwurf => {
      entwurf.plaetze = entwurf.plaetze.filter(x => !raus.includes(x.id));
      const alt = entwurf.plaetze.find(x => x.id === a.platzId);
      const partner = entwurf.plaetze.find(x => x.id === tausch?.id);
      if (alt && partner) Object.assign(partner, { tag: alt.tag, stunde: alt.stunde });
      if (alt) Object.assign(alt, { tag, stunde });
      else entwurf.plaetze.push({ id: neueId('s'), uId: a.unterrichtId, tag, stunde, laenge: a.laenge, fix: false });
    });
    setGewaehlt(null);
    setFrage(null);
    const neue = meldungen().filter(text => !vorher.has(text));
    if (neue.length)
      sage(`Gesetzt, aber: ${neue[0]}${neue.length > 1 ? ` (und ${neue.length - 1} weitere, siehe Prüfung)` : ''}`, true);
    else if (tausch) sage('Die beiden Stunden wurden getauscht.');
  };

  const versuche = (a: Auswahl, ziel: Ziel) => {
    const u = unterrichtVon(p, a.unterrichtId)!;
    const alt = p.plaetze.find(x => x.id === a.platzId);
    const { tag, stunde } = ziel;
    if (alt?.tag === tag && alt.stunde === stunde) return setGewaehlt(null);
    if (alt?.fix) return sage(FIXIERT, true);
    if (stunde + a.laenge > p.stunden.length) return sage('Die Doppelstunde passt nicht mehr in den Tag.', true);
    const konflikte = pruefePlatz(p, u, tag, stunde, a.laenge, a.platzId ? [a.platzId] : []);
    if (ohneHarte(konflikte)) return setzeStunde(a, ziel);
    const partner = alt && tauschpartner(p, alt, ziel, konflikte);
    if (partner) return setzeStunde(a, ziel, [], partner);
    setFrage({ auswahl: a, ziel, konflikte });
  };
  const nimmHeraus = (x: Platz) => {
    if (x.fix) return sage(FIXIERT, true);
    aendere(`${uText(p, unterrichtVon(p, x.uId)!)} herausnehmen`, entwurf => {
      entwurf.plaetze = entwurf.plaetze.filter(y => y.id !== x.id);
    });
    setGewaehlt(null);
  };
  const fixiere = (x: Platz) =>
    aendere(x.fix ? 'Fixierung lösen' : 'Stunde fixieren', entwurf => {
      entwurf.plaetze.find(y => y.id === x.id)!.fix = !x.fix;
    });

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,dialog')) return;
      if (e.key === 'Escape') setGewaehlt(null);
      if (!platz) return;
      if (e.key === 'Delete' || e.key === 'Backspace') nimmHeraus(platz);
      if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) fixiere(platz);
    };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  });

  const ziehen = {
    beginne: (a: Auswahl) => (e: DragEvent) => {
      e.dataTransfer!.setData('text/plain', a.unterrichtId);
      e.dataTransfer!.effectAllowed = 'move';
      // Erst nach dem Start neu zeichnen, sonst bricht Chrome das Ziehen ab.
      setTimeout(() => {
        setGewaehlt(a);
        setZieht(true);
      });
    },
    beende: () => {
      setZieht(false);
      setGewaehlt(null);
    },
  };
  const fehlerhafte = new Set(
    pruefung()
      .plan.filter(m => m.stufe === 'fehler')
      .flatMap(m => m.platzIds ?? []),
  );
  const schritte = ersteSchritte(p);
  const amAnfang = !p.plaetze.length && !auswahl && schritte.some(s => !s.erledigt);

  const mitte = () => {
    if (ansicht === 'alle') return <Gesamtplan p={p} fehlerhafte={fehlerhafte} />;
    if (amAnfang) return <ErsteSchritte schritte={schritte} />;
    return (
      <Raster
        p={p}
        art={ansicht}
        id={id}
        auswahl={auswahl}
        zieht={zieht}
        urteile={urteile}
        fehlerhafte={fehlerhafte}
        ziehen={ziehen}
        waehle={setGewaehlt}
        setzeAuf={z => {
          setZieht(false);
          versuche(auswahl!, z);
        }}
      />
    );
  };
  return (
    <div class={'planseite' + (ansicht === 'alle' ? ' alle' : '')}>
      <Ansichtswahl p={p} ansicht={ansicht} id={id} />
      {mitte()}
      {ansicht !== 'alle' && (
        <Ablage
          p={p}
          art={ansicht}
          id={id}
          auswahl={auswahl}
          platz={platz}
          ziehen={ziehen}
          waehle={setGewaehlt}
          zeigeWohin={setWohin}
          fixiere={fixiere}
          nimmHeraus={x => {
            setZieht(false);
            nimmHeraus(x);
          }}
        />
      )}
      {frage && (
        <Konfliktfrage p={p} {...frage} setze={raus => setzeStunde(frage.auswahl, frage.ziel, raus)} zu={() => setFrage(null)} />
      )}
      {wohin && nochDa(wohin) && <WohinDialog p={p} auswahl={wohin} zu={() => setWohin(null)} />}
    </div>
  );
}

/** Liegt genau eine gleich lange Stunde im Weg und gehen beide Plätze auf, werden sie direkt getauscht. */
function tauschpartner(p: Plan, alt: Platz, { tag, stunde }: Ziel, konflikte: Konflikt[]): Platz | undefined {
  const imWeg = [...new Set(konflikte.map(k => k.platzId))];
  const partner = p.plaetze.find(x => x.id === imWeg[0]);
  if (
    imWeg.length !== 1 ||
    !partner ||
    partner.fix ||
    partner.laenge !== alt.laenge ||
    partner.tag !== tag ||
    partner.stunde !== stunde
  )
    return;
  const a = { ...alt, tag, stunde };
  const b = { ...partner, tag: alt.tag, stunde: alt.stunde };
  const danach: Plan = { ...p, plaetze: [...p.plaetze.filter(x => x !== alt && x !== partner), a, b] };
  const gehtAuf = [a, b].every(x => ohneHarte(pruefePlatz(danach, unterrichtVon(p, x.uId)!, x.tag, x.stunde, x.laenge, [x.id])));
  return gehtAuf ? partner : undefined;
}

function Ansichtswahl({ p, ansicht, id }: { p: Plan; ansicht: Ansicht; id: string }) {
  const wechsle = (neu: Ansicht) =>
    setze(neu === 'alle' ? { ansicht: neu } : { ansicht: neu, ziel: eintraege(p, neu)[0]?.[0] ?? '' });
  const offen = (art: SperrArt, i: string) =>
    p.unterricht.reduce((summe, u) => summe + (gehoertZu(p, u, art, i) ? offeneStunden(p, u) : 0), 0);
  const liste = ansicht === 'alle' ? [] : eintraege(p, ansicht);
  return (
    <nav class="ansichtswahl" aria-label="Ansicht wählen">
      <Umschalter
        label="Ansicht"
        wert={ansicht}
        setze={wechsle}
        optionen={[...Object.entries(ART_MEHRZAHL), ['alle', 'Gesamt']] as [Ansicht, string][]}
      />
      {ansicht !== 'alle' && !liste.length && (
        <p class="leer">Noch keine {ansicht === 'l' ? 'Lehrkräfte' : 'Einträge'} angelegt.</p>
      )}
      {ansicht !== 'alle' && liste.length > 0 && (
        <ul>
          {liste.map(([i, name]) => {
            const anzahl = offen(ansicht, i);
            return (
              <li key={i}>
                <button aria-current={i === id} onClick={() => setze({ ziel: i })}>
                  {name}
                  {anzahl > 0 && <small title={`${anzahl} Stunden noch nicht gesetzt`}>{anzahl}</small>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

function WohinDialog({ p, auswahl, zu }: { p: Plan; auswahl: Auswahl; zu: () => void }) {
  const { titel, gruende, tipp } = erklaere(p, unterrichtVon(p, auswahl.unterrichtId)!, auswahl.laenge);
  return (
    <Dialog titel={`Wohin passt ${titel}?`} zu={zu}>
      <ul>
        {gruende.map(g => (
          <li key={g}>{g}</li>
        ))}
      </ul>
      <p>{tipp}</p>
    </Dialog>
  );
}
