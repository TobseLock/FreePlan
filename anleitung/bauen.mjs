/** Baut Anleitung.pdf: fotografiert das fertige Programm mit der Beispielschule und druckt anleitung.html. */
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ordner = new URL('./', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome' });
const app = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1.5 });
const bild = name => app.screenshot({ path: fileURLToPath(new URL(`bilder/${name}.jpg`, ordner)), type: 'jpeg', quality: 85 });
const knopf = name => app.getByRole('button', { name }).first();
const bereich = name =>
  app
    .getByRole('navigation', { name: 'Bereiche' })
    .getByRole('button', { name: new RegExp('^' + name) })
    .click();

await app.goto(new URL('../dist/index.html', ordner).href);
await bild('start');
await knopf('Beispielschule ansehen').click();
await bereich('Lehrkräfte');
await bild('lehrkraefte');
await bereich('Unterricht');
await knopf('Bearbeiten').click();
await bild('unterricht');
await bereich('Sperrzeiten');
await app.getByRole('group', { name: 'Sperrzeiten für' }).getByRole('button', { name: 'Lehrkräfte' }).click();
await app.getByLabel('Lehrkraft', { exact: true }).selectOption({ label: 'Cre •' });
await bild('sperrzeiten');
await bereich('Stundenplan');
await knopf('Automatisch planen').click();
await bild('planen');
await app.getByLabel('10 Sekunden').check();
await knopf('Planung starten').click();
await app.getByRole('button', { name: 'Zum Stundenplan' }).click({ timeout: 40000 });
await bild('fertig');
await app.locator('.stunde').first().click();
await bild('verschieben');
await bereich('Drucken');
await bild('drucken');

const seite = await browser.newPage();
await seite.goto(new URL('anleitung.html', ordner).href);
await seite.pdf({
  path: fileURLToPath(new URL('../Anleitung.pdf', ordner)),
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate:
    '<div style="width:100%;text-align:center;font:9pt Arial;color:#535a7c">Seite <span class="pageNumber"></span> von <span class="totalPages"></span></div>',
  margin: { top: '16mm', bottom: '18mm', left: '18mm', right: '18mm' },
});
await browser.close();
