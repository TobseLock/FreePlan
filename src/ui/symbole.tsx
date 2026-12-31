/** Eigene Liniensymbole. Sie stehen immer neben einem Wort, nie allein. */
const PFADE = {
  plan: 'M4 5h16v15H4zM4 10h16M9.3 10v10M14.7 10v10M8 3v4M16 3v4',
  pruefung: 'M12 3l7.5 3v5.5c0 4.4-3 7.6-7.5 9.5-4.5-1.9-7.5-5.1-7.5-9.5V6zM8.5 12l2.5 2.5 4.5-5',
  druck: 'M7 8V3.5h10V8M7 17H4V8h16v9h-3M7 13.5h10v7H7z',
  lehrer:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.5c2.2.8 3.5 2.8 3.5 5.5',
  klassen: 'M3 9l9-4.5L21 9l-9 4.5zM7 11.2V16c1.4 1.3 3 2 5 2s3.6-.7 5-2v-4.8M21 9v6',
  raeume: 'M5 20.5V3.5h11v17M3 20.5h18M12.7 12v.6M16 7h3v13.5',
  faecher: 'M12 6.5C10 4.8 7.3 4.3 3.5 4.5v14c3.8-.2 6.5.3 8.5 2 2-1.7 4.7-2.2 8.5-2v-14c-3.8-.2-6.5.3-8.5 2zM12 6.5v14',
  zeiten: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.3l3.5 2.2',
  unterricht: 'M4 4.5h16v11H4zM12 15.5v3M8 21l4-2.5L16 21M8 8.5h8M8 11.5h5',
  tafel: 'M4 6h2M4 12h2M4 18h2M9.5 6H20M9.5 12H20M9.5 18H20',
  sperren: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.8 5.8l12.4 12.4',
  regeln:
    'M4 7h9M18 7h2M4 17h2M11 17h9M15.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  zurueck: 'M8.5 5L4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
  vor: 'M15.5 5L20 9.5 15.5 14M20 9.5H10a5.5 5.5 0 0 0 0 11h3',
  oeffnen: 'M3 19V5h6l2 2.5h8V10M3 19l3-9h15.5l-3 9z',
  speichern: 'M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M4 15.5v5h16v-5',
  projekt: 'M4 4h7v7H4zM13.5 4h6.5v7h-6.5zM4 13.5h7V20H4zM13.5 13.5h6.5V20h-6.5z',
  automatisch:
    'M10.5 4l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2L3.5 11l5.2-1.8zM18 14.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z',
  schloss: 'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
} as const;

export type Symbolname = keyof typeof PFADE;

export const Symbolbild = ({ name }: { name: Symbolname }) => (
  <svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PFADE[name]} />
  </svg>
);
