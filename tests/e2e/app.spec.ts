import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Plan } from '../../src/core/types';
import { neuesProjekt } from '../../src/core/vorgaben';
import { klein, u } from '../hilfe';
const URL_ = pathToFileURL('dist/index.html').href;
const BILD = process.env.BILDER;
test.use({ channel: process.env.FREEPLAN_BROWSER === 'msedge' ? 'msedge' : 'chrome' });
const fehler: string[] = [];
const netz: string[] = [];
test.beforeEach(async ({ page }) => {
  fehler.length = netz.length = 0;
  page.on('pageerror', e => fehler.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') fehler.push(m.text());
  });
  page.on('request', r => {
    if (/^(https?|wss?):/.test(r.url())) netz.push(r.url());
  });
  await page.goto(URL_);
});
test.afterEach(() => {
  expect(fehler).toEqual([]);
  expect(netz).toEqual([]);
});
const bild = async (p: Page, n: string) => {
  if (BILD) await p.screenshot({ path: `${BILD}/${n}.png` });
};
const beispiel = (p: Page) => p.getByRole('button', { name: 'Beispielschule ansehen' }).click();
const reiter = (p: Page, n: string) =>
  p
    .getByRole('navigation', { name: 'Bereiche' })
    .getByRole('button', { name: new RegExp('^' + n) })
    .click();
async function planen(page: Page) {
  await page.getByRole('button', { name: 'Automatisch planen' }).click();
  await page.getByLabel('10 Sekunden').check();
  await page.getByRole('button', { name: 'Planung starten' }).click();
  await expect(page.getByRole('heading', { name: 'Der Stundenplan ist vollständig' })).toBeVisible({ timeout: 40000 });
  await page.getByRole('button', { name: 'Zum Stundenplan' }).click();
}

test('automatisch planen, verschieben, fixieren, rückgängig', async ({ page }) => {
  await bild(page, 'start');
  await beispiel(page);
  await bild(page, 'leer');
  await planen(page);
  await bild(page, 'klasse');
  await expect(page.locator('.ablage')).toContainText('Hier ist alles gesetzt');
  const st = page.locator('.stunde').first();
  const id = await st.getAttribute('data-platz');
  await st.click();
  await bild(page, 'gewaehlt');
  await page.getByRole('button', { name: 'Fixieren', exact: true }).click();
  await expect(page.locator(`[data-platz="${id}"] .schloss`)).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('.schloss')).toHaveCount(0);
  const n = await page.locator('.stunde').count();
  await page.getByRole('button', { name: 'Herausnehmen' }).click();
  await expect(page.locator('.stunde')).toHaveCount(n - 1);
  await expect(page.locator('.karte')).toHaveCount(1);
  await page.getByRole('button', { name: 'Wohin?' }).click();
  await bild(page, 'wohin');
  await page.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('.stunde')).toHaveCount(n);
  await reiter(page, 'Lehrkräfte');
  await bild(page, 'lehrertabelle');
  await reiter(page, 'Stundenplan');
  for (const a of ['Lehrkräfte', 'Räume', 'Gesamt']) {
    await page.locator('.ansichtswahl').getByRole('button', { name: a }).click();
    await bild(page, a);
  }
});
test('Drag-and-drop setzt und warnt bei Konflikt', async ({ page }) => {
  await beispiel(page);
  const karten = page.locator('.karte');
  await karten.nth(0).dragTo(page.locator('[data-feld="0-0"]'));
  await expect(page.locator('.stunde')).toHaveCount(1);
  await karten.nth(1).dragTo(page.locator('[data-platz]').first(), { force: true });
  await expect(page.getByRole('heading', { name: 'Hier gibt es einen Konflikt' })).toBeVisible();
  await bild(page, 'konflikt');
  await page.getByRole('button', { name: 'Trotzdem setzen' }).click();
  await expect(page.locator('.stunde.konflikt')).toHaveCount(2);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('.stunde')).toHaveCount(1);
  await page.locator('.stunde').dragTo(page.locator('[data-feld="2-3"]'));
  await expect(page.locator('.stunde')).toHaveCSS('grid-column-start', '4');
});
test('speichern, laden und Wiederherstellung nach Neustart', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as any).showSaveFilePicker;
    delete (window as any).showOpenFilePicker;
  });
  await page.reload();
  await beispiel(page);
  await page.locator('.karte').first().click();
  await page.locator('[data-ziel="1-1"]').click();
  await expect(page.locator('.stunde')).toHaveCount(1);
  await expect(page.locator('.datei')).toContainText('nicht gespeichert');
  const [d] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Speichern', exact: true }).click(),
  ]);
  const pfad = await d.path();
  expect(JSON.parse(readFileSync(pfad, 'utf8')).plaene[0].plaetze).toHaveLength(1);
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator('.stunde')).toHaveCount(1);
  await expect(page.locator('.balken')).toContainText('wiederhergestellt');
  await page.getByRole('button', { name: 'Rückgängig' }).isDisabled();
  const [w] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Öffnen' }).click()]);
  await w.setFiles(pfad);
  await expect(page.locator('.toast')).toContainText('Geöffnet');
  await expect(page.locator('.stunde')).toHaveCount(1);
  const [x] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Öffnen' }).click()]);
  await x.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.locator('.toast')).toContainText('keine Stundenplan-Projektdatei');
});
test('direktes Speichern ist über file:// verfügbar', async ({ page }) => {
  expect(await page.evaluate(() => [isSecureContext, typeof (window as any).showSaveFilePicker])).toEqual([true, 'function']);
  // echter Dateihandle aus dem privaten Dateisystem statt des nicht automatisierbaren Systemdialogs
  await page.evaluate(() => {
    (window as any).showSaveFilePicker = async () =>
      ((window as any).__h ??= {
        name: 'test.json',
        createWritable: async () => ({
          write: async (t: string) => {
            (window as any).__t = t;
          },
          close: async () => {},
        }),
      });
  });
  await beispiel(page);
  await page.keyboard.press('Control+s');
  await expect(page.locator('.datei')).toHaveText('test.json');
  expect(await page.evaluate(() => JSON.parse((window as any).__t).format)).toBe('stundenplan-projekt');
});
test('neuer Plan von Hand: Lehrkraft, Stundentafel, Sperrzeit, Halbjahr', async ({ page }) => {
  await page.getByRole('button', { name: 'Neuen Stundenplan beginnen' }).click();
  await reiter(page, 'Lehrkräfte');
  await page.getByRole('button', { name: 'Lehrkraft hinzufügen' }).click();
  await page.getByLabel('Kürzel').fill('Zz');
  await page.getByLabel('Kürzel').press('Enter');
  await reiter(page, 'Unterricht');
  await page.getByRole('button', { name: 'Aus Stundentafel ergänzen' }).click();
  await expect(page.locator('.toast')).toContainText('ergänzt');
  await page.getByRole('button', { name: 'Bearbeiten' }).first().click();
  await page.getByRole('group', { name: 'Lehrkräfte' }).getByRole('button', { name: 'Zz' }).click();
  await bild(page, 'unterricht');
  await reiter(page, 'Sperrzeiten');
  await page.locator('.umschalter').getByRole('button', { name: 'Lehrkräfte' }).click();
  await page.locator('[data-sperre="0-0"]').click();
  await expect(page.locator('[data-sperre="0-0"]')).toHaveText('gesperrt');
  await page.locator('[data-sperre="0-0"]').click();
  await expect(page.locator('[data-sperre="0-0"]')).toHaveText('ungern');
  await page.getByRole('button', { name: 'Montag', exact: true }).click();
  await expect(page.locator('.sperrtabelle td .gesperrt')).toHaveCount(6);
  await bild(page, 'sperren');
  await page.locator('.kopfzeile select').selectOption('+');
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.locator('.kopfzeile select option')).toHaveCount(3);
  for (const s of ['Klassen', 'Räume', 'Fächer', 'Stundentafel', 'Zeiten', 'Regeln', 'Prüfung']) {
    await reiter(page, s);
    await bild(page, 's-' + s);
  }
  await expect(page.locator('main')).toContainText('Turnhalle wird 33 Std. gebraucht');
});
test('Teilzeit, zwei Klassenlehrkräfte und Erklärungen', async ({ page }) => {
  await page.getByRole('button', { name: 'Neuen Stundenplan beginnen' }).click();
  await bild(page, 'schritte');
  await page.getByRole('button', { name: 'Zu den Lehrkräften' }).click();
  for (const k of ['Aa', 'Bb']) {
    await page.getByRole('button', { name: 'Lehrkraft hinzufügen' }).click();
    await page.getByLabel('Kürzel').last().fill(k);
    await page.getByLabel('Kürzel').last().press('Enter');
  }
  await page.getByLabel('Stellenumfang Aa').selectOption('14');
  await expect(page.getByLabel('Stunden pro Woche Aa')).toHaveValue('14');
  await expect(page.locator('main')).toContainText('noch 14 frei');
  await page.getByLabel('Stunden pro Woche Bb').fill('17.5');
  await page.getByLabel('Stunden pro Woche Bb').blur();
  await expect(page.getByLabel('Stellenumfang Bb')).toHaveValue('');
  await page.getByRole('button', { name: 'Erklärung' }).first().hover();
  await expect(page.getByRole('tooltip')).toContainText('halbe Stelle: 14');
  expect((await page.getByRole('tooltip').boundingBox())!.width).toBe(320);
  await bild(page, 'hilfe');
  await reiter(page, 'Klassen');
  await page.getByLabel('Klassenlehrkraft für 1a hinzufügen').selectOption({ label: 'Aa' });
  await page.getByLabel('Klassenlehrkraft für 1a hinzufügen').selectOption({ label: 'Bb' });
  await expect(page.getByLabel('2. Klassenlehrkraft 1a')).toHaveValue(/.+/);
  await bild(page, 'zwei');
  await page.getByLabel('1. Klassenlehrkraft 1a').selectOption('');
  await expect(page.getByLabel('2. Klassenlehrkraft 1a')).toHaveCount(0);
});
test('Zahlen: schnelles Tippen kommt richtig an und ist ein einziger Rückgängig-Schritt', async ({ page }) => {
  // Fing sich der Code preact/compat ein, käme onChange bei jedem Tastendruck, und aus 17,5 würde 40.
  await page.getByRole('button', { name: 'Neuen Stundenplan beginnen' }).click();
  await page.getByRole('button', { name: 'Zu den Lehrkräften' }).click();
  await page.getByRole('button', { name: 'Lehrkraft hinzufügen' }).click();
  const feld = page.getByLabel('Stunden pro Woche Neu');
  const zurueck = page.getByRole('button', { name: /^Rückgängig/ }).first();
  await feld.click({ clickCount: 3 });
  await page.keyboard.type('17.5');
  await page.keyboard.press('Tab');
  await expect(feld).toHaveValue('17.5');
  await expect(page.locator('main')).toContainText('noch 17,5 frei');
  await zurueck.click();
  await expect(feld).toHaveValue('28');
  // Pfeiltasten übernehmen sofort
  await feld.press('ArrowDown');
  await expect(page.locator('main')).toContainText('noch 27,5 frei');
});
test('Druck: eine Seite je Klasse, schwarz-weiß', async ({ page }) => {
  await beispiel(page);
  await planen(page);
  await reiter(page, 'Drucken');
  await bild(page, 'druck');
  await expect(page.locator('#druck .blatt')).toHaveCount(11);
  expect(
    await page.locator('.vorschau .druckstunde').evaluateAll(e => [...new Set(e.map(x => getComputedStyle(x).backgroundColor))]),
  ).toEqual(['rgb(255, 255, 255)']);
  const seiten = (b: Buffer) => (b.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  const pdf = async (n: string) => page.pdf({ preferCSSPageSize: true, ...(BILD ? { path: `${BILD}/${n}.pdf` } : {}) });
  expect(seiten(await pdf('klassen'))).toBe(11);
  await page.getByLabel('Querformat').check();
  expect(seiten(await pdf('quer'))).toBe(11);
  await page.locator('.druckseite .umschalter').getByRole('button', { name: 'Gesamt' }).click();
  expect(seiten(await pdf('gesamt'))).toBe(1);
});

const ladeDatei = async (page: Page, d: unknown) => {
  const [w] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: /^(Projektdatei öffnen|Öffnen)$/ }).click(),
  ]);
  await w.setFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await expect(page.locator('.toast')).toContainText('Geöffnet');
};
const ohneDialoge = async (page: Page) => {
  await page.addInitScript(() => {
    delete (window as any).showSaveFilePicker;
    delete (window as any).showOpenFilePicker;
  });
  await page.reload();
};
const gespeichert = async (page: Page, tue: () => Promise<unknown>) => {
  const [d] = await Promise.all([page.waitForEvent('download'), tue()]);
  return JSON.parse(readFileSync(await d.path(), 'utf8'));
};
function projekt(f: (p: Plan) => void, id = 'e2e', schule = 'Testschule') {
  const p = klein();
  f(p);
  return neuesProjekt(schule, p, id);
}

test('6: Strg+S speichert auch die laufende Eingabe', async ({ page }) => {
  await ohneDialoge(page);
  await beispiel(page);
  await page.getByRole('button', { name: 'Projekt …' }).click();
  await page.getByLabel('Name der Schule').last().fill('Testschule ABC');
  expect((await gespeichert(page, () => page.keyboard.press('Control+s'))).schule).toBe('Testschule ABC');
  await page.getByRole('button', { name: 'Schließen' }).click();
  await reiter(page, 'Lehrkräfte');
  await page.getByLabel('Stunden pro Woche Amb').fill('19');
  expect((await gespeichert(page, () => page.keyboard.press('Control+s'))).plaene[0].lehrer[0].deputat).toBe(19);
});
test('3 und 8: keine Erfolgsmeldung bei fehlerhaften Eingaben', async ({ page }) => {
  await ohneDialoge(page);
  await ladeDatei(
    page,
    projekt(p => {
      p.lehrer[0].deputat = 1;
      p.unterricht = [u('x', ['1a'], 'd', ['A'], 2)];
    }),
  );
  await page.getByRole('button', { name: 'Automatisch planen' }).click();
  await page.getByLabel('10 Sekunden').check();
  await page.getByRole('button', { name: 'Planung starten' }).click();
  await expect(page.getByRole('heading', { name: 'die Eingaben enthalten Fehler' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('dialog')).toContainText('verfügbar sind 1');
  await page.getByRole('button', { name: 'Zum Stundenplan' }).click();
  await reiter(page, 'Zeiten');
  await page.getByLabel('Beginn 2. Stunde').fill('08:20');
  await page.getByLabel('Beginn 2. Stunde').blur();
  await page.getByRole('button', { name: 'Automatisch planen' }).click();
  await expect(page.getByRole('button', { name: 'Planung starten' })).toBeDisabled();
});
test('9: Aufteilen erhält Fixiertes, Kürzen fragt nach', async ({ page }) => {
  await ohneDialoge(page);
  await ladeDatei(
    page,
    projekt(p => {
      p.unterricht = [u('x', ['1a'], 'ku', ['A'], 2, { doppel: 1 })];
      p.plaetze = [{ id: 'p', uId: 'x', tag: 1, stunde: 2, laenge: 2, fix: true }];
    }),
  );
  await reiter(page, 'Unterricht');
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'In zwei Teile aufteilen' }).click();
  await reiter(page, 'Stundenplan');
  await expect(page.locator('.stunde .schloss')).toHaveCount(2);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await reiter(page, 'Unterricht');
  let frage = '';
  page.once('dialog', d => {
    frage = d.message();
    d.dismiss();
  });
  await page.getByLabel('Wochenstunden').fill('1');
  await page.getByLabel('Wochenstunden').blur();
  await expect(page.getByLabel('Wochenstunden')).toHaveValue('2');
  expect(frage).toContain('2 fixiert');
  await reiter(page, 'Stundenplan');
  await expect(page.locator('.stunde')).toHaveCount(1);
});
test('10 und 11: Dialog und Farben sagen die Wahrheit', async ({ page }) => {
  await ohneDialoge(page);
  await ladeDatei(
    page,
    projekt(p => {
      p.regeln.luecken.modus = 'pflicht';
      p.unterricht = [u('d', ['1a'], 'd', ['A'], 1), u('m', ['1a'], 'm', ['B'], 1)];
      p.sperren['l:B'] = { '0-0': 2 };
      p.plaetze = [{ id: 'p', uId: 'd', tag: 0, stunde: 0, laenge: 1, fix: false }];
    }),
  );
  await page.locator('.karte').click();
  await expect(page.locator('[data-ziel="0-1"]')).toHaveClass(/gut/);
  await expect(page.locator('[data-ziel="0-2"]')).toHaveClass(/pflicht/);
  await bild(page, 'pflicht');
  await page.locator('[data-ziel="0-0"]').click();
  await expect(page.getByRole('heading', { name: 'Hier gibt es einen Konflikt' })).toBeVisible();
  await expect(page.getByRole('button', { name: /herausnehmen/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await page.locator('[data-ziel="0-2"]').click();
  await expect(page.locator('.toast')).toContainText('Freistunde');
});
test('13 und 14: lokale Kopien bleiben gelöscht und nach Projekt getrennt', async ({ page }) => {
  await page.clock.install();
  await ohneDialoge(page);
  const x = (n: number) => (p: Plan) => {
    p.unterricht = [u('x', ['1a'], 'd', ['A'], n)];
  };
  await ladeDatei(page, projekt(x(1), 'a', 'Schule A'));
  await gespeichert(page, () => page.getByRole('button', { name: 'Speichern', exact: true }).click());
  await ladeDatei(page, projekt(x(2), 'b', 'Schule B'));
  await gespeichert(page, () => page.getByRole('button', { name: 'Speichern', exact: true }).click());
  await page.locator('.karte').click();
  await page.locator('[data-ziel="0-0"]').click();
  await page.getByRole('button', { name: 'Projekt …' }).click();
  await expect(page.locator('.staende').first()).toContainText('Schule B');
  await expect(page.locator('.staende').last()).toContainText('Schule A');
  await bild(page, 'staende');
  page.on('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Lokale Kopien löschen' }).click();
  await expect(page.locator('.staende')).toHaveCount(0);
  await page.getByRole('button', { name: 'Schließen' }).click();
  await page.clock.runFor(1300000);
  await page.getByRole('button', { name: 'Projekt …' }).click();
  await page.clock.runFor(500);
  await expect(page.locator('dialog')).toContainText('Noch keine');
  await expect(page.locator('.staende')).toHaveCount(0);
});
test('17: Doppelstunde neben zwei Förderungen überdeckt sich nicht', async ({ page }) => {
  await ohneDialoge(page);
  await ladeDatei(
    page,
    projekt(p => {
      p.unterricht = [u('f', ['1a'], 'foe', ['B'], 2, { zusatz: true }), u('k', ['1a'], 'ku', ['A'], 2, { doppel: 1 })];
      p.plaetze = [
        { id: '1', uId: 'f', tag: 0, stunde: 0, laenge: 1, fix: false },
        { id: '2', uId: 'f', tag: 0, stunde: 1, laenge: 1, fix: false },
        { id: '3', uId: 'k', tag: 0, stunde: 0, laenge: 2, fix: false },
      ];
    }),
  );
  const frei = async (sel: string) => {
    const b = await page.locator(sel).evaluateAll(e =>
      e.map(x => {
        const r = x.getBoundingClientRect();
        return [r.left, r.right, r.top, r.bottom];
      }),
    );
    expect(b).toHaveLength(3);
    for (const a of b)
      for (const c of b)
        if (a !== c) expect(a[0] < c[1] - 1 && c[0] < a[1] - 1 && a[2] < c[3] - 1 && c[2] < a[3] - 1).toBe(false);
  };
  await frei('.stunde');
  await bild(page, 'spuren');
  await reiter(page, 'Drucken');
  await page.getByRole('group', { name: 'Auswahl' }).getByRole('button', { name: '1a' }).click();
  await frei('.vorschau .druckstunde');
});
