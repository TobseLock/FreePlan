import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

// Die MIT-Lizenz verlangt, dass ihr Text mit weitergegeben wird, auch der von Preact.
const text = (datei: string) => readFileSync(datei, 'utf8');
const lizenz = `<!--\n${text('LICENSE')}\nEnthält Preact:\n${text('node_modules/preact/LICENSE')}-->\n`;

// Ergebnis ist EINE HTML-Datei, die per Doppelklick (file://) läuft.
export default defineConfig({
  plugins: [
    {
      name: 'lizenz',
      apply: 'build',
      transformIndexHtml: { order: 'post', handler: html => html.replace('<head>', () => '<head>\n' + lizenz) },
    },
    viteSingleFile(),
    {
      // Fertige Datei: gar keine Verbindungen. Nur der Entwicklungsserver braucht 'self'.
      name: 'csp-dicht',
      apply: 'build',
      transformIndexHtml: h => h.replace(/ 'self'/g, '').replace('connect-src;', "connect-src 'none';"),
    },
  ],
  build: { target: 'es2020', outDir: 'dist' },
  worker: { format: 'iife' },
  test: { include: ['tests/*.test.ts'], testTimeout: 60000 },
});
