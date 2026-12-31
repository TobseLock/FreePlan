// Nur Indexinhalte prüfen, damit lokale Änderungen die Prüfung nicht verfälschen.
import { execFileSync } from 'node:child_process';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
for (const name of git('ls-files', '-z').split('\0').filter(Boolean)) {
  if (!/\.(json|txt|stundenplan)$/i.test(name)) continue;
  const text = git('show', ':' + name);
  if (/"format"\s*:\s*"stundenplan-projekt"/.test(text)) {
    console.error('Projektdatei aus dem Commit entfernen: ' + JSON.stringify(name));
    process.exitCode = 1;
  }
}
