/** Gemeinsame Bausteine der Oberfläche */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** Eintrag einer Auswahl: Kennung und sichtbarer Text */
export type Option = [id: string, text: string];
export const alsOptionen = <T extends { id: string }>(liste: T[], text: (x: T) => string): Option[] =>
  liste.map(x => [x.id, text(x)]);

/** Fachfarbe als Hintergrund mit gut lesbarer Schrift */
export function fachfarbe(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const rot = n >> 16;
  const gruen = (n >> 8) & 255;
  const blau = n & 255;
  const helligkeit = (rot * 299 + gruen * 587 + blau * 114) / 1000;
  return { background: hex, color: helligkeit > 140 ? '#111' : '#fff' };
}

interface DialogEigenschaften {
  titel: string;
  zu: () => void;
  children: ComponentChildren;
  knoepfe?: ComponentChildren;
  breit?: boolean;
}
export function Dialog({ titel, zu, children, knoepfe, breit }: DialogEigenschaften) {
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => element.current!.showModal(), []);
  return (
    <dialog
      ref={element}
      class={breit ? 'breit' : ''}
      aria-label={titel}
      onCancel={e => {
        e.preventDefault();
        zu();
      }}
    >
      <h2>{titel}</h2>
      <div class="dialoginhalt">{children}</div>
      <div class="dialogknoepfe">{knoepfe ?? <button onClick={zu}>Schließen</button>}</div>
    </dialog>
  );
}

/** Preact setzt bei Zahlen keine Einheit. */
const px = (n: number) => `${n}px`;

const HILFE_BREITE = 320;
const HILFE_HOEHE = 160;
const RANDABSTAND = 8;
/** Fragezeichen mit Erklärung: beim Überfahren, per Tastatur oder Antippen. */
export function Hilfe({ children }: { children: ComponentChildren }) {
  const [ort, setOrt] = useState<{ left: string; top?: string; bottom?: string } | null>(null);
  const [id] = useState(() => 'hilfe-' + Math.random().toString(36).slice(2));
  const auf = (e: { currentTarget: HTMLElement }) => {
    const knopf = e.currentTarget.getBoundingClientRect();
    const left = px(Math.max(RANDABSTAND, Math.min(innerWidth - HILFE_BREITE - RANDABSTAND, knopf.left - 20)));
    setOrt(
      knopf.bottom + HILFE_HOEHE > innerHeight
        ? { left, bottom: px(innerHeight - knopf.top + 6) }
        : { left, top: px(knopf.bottom + 6) },
    );
  };
  const zu = () => setOrt(null);
  const taste = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !ort) return;
    e.stopPropagation();
    zu();
  };
  return (
    <span class="hilfe">
      <button
        type="button"
        aria-label="Erklärung"
        aria-describedby={ort ? id : undefined}
        onMouseEnter={auf}
        onFocus={auf}
        onClick={auf}
        onMouseLeave={zu}
        onBlur={zu}
        onKeyDown={taste}
      >
        ?
      </button>
      {ort && (
        <span role="tooltip" id={id} style={{ ...ort, width: px(HILFE_BREITE) }}>
          {children}
        </span>
      )}
    </span>
  );
}

/**
 * Zwischenspeicher für ein Eingabefeld. Übernimmt neue Werte von außen, überschreibt aber nie eine laufende Eingabe.
 * `abgleichen` stellt nach einer abgelehnten Änderung den gültigen Wert wieder her.
 */
function usePuffer(wert: string) {
  const [eingabe, setEingabe] = useState(wert);
  const aktuell = useRef(wert);
  // Muss vor `abgleichen` laufen. Mit useEffect käme es zu spät, und das Feld zeigte kurz wieder den alten Wert.
  useLayoutEffect(() => {
    if (aktuell.current === wert) return;
    aktuell.current = wert;
    setEingabe(wert);
  }, [wert]);
  const abgleichen = () => setTimeout(() => setEingabe(aktuell.current));
  return { eingabe, setEingabe, abgleichen };
}

interface TextEigenschaften {
  wert: string;
  setze: (s: string) => void;
  label: string;
  max?: number;
  breite?: number;
  uhrzeit?: boolean;
}
/** Textfeld, das erst beim Verlassen übernimmt (ein Rückgängig-Schritt je Eingabe). */
export function Text({ wert, setze, label, max, breite, uhrzeit }: TextEigenschaften) {
  const { eingabe, setEingabe, abgleichen } = usePuffer(wert);
  const fertig = (e: { currentTarget: HTMLInputElement }) => {
    const text = e.currentTarget.value.trim();
    if (!text || text === wert) return setEingabe(wert);
    setze(text);
    abgleichen();
  };
  return (
    <input
      {...(uhrzeit ? { type: 'time' as const } : { type: 'text' as const, maxLength: max })}
      aria-label={label}
      value={eingabe}
      style={{ width: breite && px(breite) }}
      onInput={e => setEingabe(e.currentTarget.value)}
      onBlur={fertig}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

interface ZahlEigenschaften {
  wert: number;
  setze: (n: number) => void;
  label: string;
  min?: number;
  max?: number;
  schritt?: number;
}
export function Zahl({ wert, setze, label, min = 0, max = 60, schritt = 1 }: ZahlEigenschaften) {
  const { eingabe, setEingabe, abgleichen } = usePuffer(String(wert));
  const fertig = (e: { currentTarget: HTMLInputElement }) => {
    const text = e.currentTarget.value;
    const zahl = Math.round(Math.min(max, Math.max(min, Number(text))) / schritt) * schritt;
    if (text === '' || !Number.isFinite(zahl) || zahl === wert) return setEingabe(String(wert));
    setze(zahl);
    abgleichen();
  };
  return (
    <input
      type="number"
      class="zahl"
      aria-label={label}
      value={eingabe}
      min={min}
      max={max}
      step={schritt}
      onInput={e => setEingabe(e.currentTarget.value)}
      onBlur={fertig}
      onChange={fertig}
    />
  );
}

/** Aufklappliste. `leer` ist der Text für „nichts gewählt“; ohne ihn muss etwas gewählt sein. */
export function Wahl({
  wert,
  setze,
  optionen,
  label,
  leer,
}: {
  wert: string | null;
  setze: (s: string | null) => void;
  optionen: Option[];
  label: string;
  leer?: string;
}) {
  return (
    <select aria-label={label} value={wert ?? ''} onChange={e => setze(e.currentTarget.value || null)}>
      {leer !== undefined && <option value="">{leer}</option>}
      {optionen.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** Mehrere Einträge zum An- und Abwählen */
export function Mehrfach({
  werte,
  setze,
  optionen,
  label,
}: {
  werte: string[];
  setze: (w: string[]) => void;
  optionen: Option[];
  label: string;
}) {
  const schalte = (id: string) => setze(werte.includes(id) ? werte.filter(x => x !== id) : [...werte, id]);
  return (
    <div class="mehrfach" role="group" aria-label={label}>
      {optionen.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={werte.includes(id)} onClick={() => schalte(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Umschalter: genau eine von wenigen Möglichkeiten */
export function Umschalter<T extends string>({
  wert,
  setze,
  optionen,
  label,
}: {
  wert: T;
  setze: (w: T) => void;
  optionen: [T, string][];
  label: string;
}) {
  return (
    <div class="umschalter" role="group" aria-label={label}>
      {optionen.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={wert === id} onClick={() => setze(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}
