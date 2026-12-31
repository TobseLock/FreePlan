/** Eine Stunde, die gerade gesetzt oder verschoben werden soll */
export interface Auswahl {
  unterrichtId: string;
  laenge: number;
  /** null: noch nicht gesetzt, kommt aus der Ablage */
  platzId: string | null;
}
export interface Ziel {
  tag: number;
  stunde: number;
}
/** Schlüssel eines Feldes im Raster, auch in den Sperrzeiten */
export const feld = (tag: number, stunde: number) => `${tag}-${stunde}`;

/** Teilt die Breite einer Spalte auf, wenn mehrere Stunden gleichzeitig liegen. */
export const spurbreite = (spur: number, spuren: number) => ({
  width: `${100 / spuren}%`,
  marginLeft: `${(100 / spuren) * spur}%`,
});
