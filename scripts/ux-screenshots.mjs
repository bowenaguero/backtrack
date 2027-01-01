// Captures every state of the upload screen on desktop and on a touch phone, for design review.
// Usage: node scripts/ux-screenshots.mjs [--url http://localhost:3000] [--out tmp/ux]
import { chromium, devices } from '@playwright/test';
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
const url = args.url ?? 'http://localhost:3000';
const out = args.out ?? 'tmp/ux';
const samples = path.resolve('samples');
const work = mkdtempSync(path.join(os.tmpdir(), 'backtrack-ux-'));
mkdirSync(out, { recursive: true });

const history = path.join(samples, 'chrome-history.db');
const large = path.join(work, 'History');
execFileSync('node', ['scripts/generate-large-history.mjs', '--rows', '200000', '--years', '2', '--out', large]);

function userData(second) {
  const root = path.join(mkdtempSync(path.join(work, 'profile-')), 'User Data');
  const files = [
    ['History', 'chrome-history.db'],
    ['Bookmarks', 'artifacts/chrome-bookmarks.json'],
    ['Preferences', 'artifacts/chrome-preferences.json'],
    ['Secure Preferences', 'artifacts/chrome-secure-preferences.json'],
    ['Login Data', 'artifacts/chrome-login-data'],
    ['Web Data', 'artifacts/chrome-web-data'],
    ['Network/Cookies', 'artifacts/chrome-cookies'],
  ];
  for (const [name, source] of files) {
    const target = path.join(root, 'Default', name);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(samples, source), target);
  }
  writeFileSync(path.join(root, 'Last Version'), '131.0.6778.86');
  if (second) {
    mkdirSync(path.join(root, 'Profile 1'));
    copyFileSync(path.join(samples, 'edge-history.db'), path.join(root, 'Profile 1', 'History'));
  }
  return root;
}

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
);

for (const [device, options] of [
  ['desktop', { viewport: { width: 1280, height: 800 } }],
  ['phone', { ...devices['Pixel 7'] }],
]) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.addInitScript(() => delete window.showDirectoryPicker);

  const shot = async (name) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${device}-${name}.png`), fullPage: true });
    console.log(`${device}-${name}`);
  };
  const fresh = async () => {
    await page.goto(url);
    await page.evaluate(async () => {
      for (const db of await indexedDB.databases()) if (db.name) indexedDB.deleteDatabase(db.name);
      localStorage.clear();
    });
    await page.goto(url);
    await page.waitForTimeout(1500);
  };
  const load = (file) => page.locator('input[type="file"]').first().setInputFiles(file);
  const ready = () => page.getByRole('link', { name: 'View history', exact: true }).waitFor({ timeout: 120000 });
  const folder = async (root) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose folder' }).first().click();
    await (await chooser).setFiles(root);
  };

  await fresh();
  await shot('01-start');

  await load(history);
  await ready();
  await shot('02-file-summary');

  await page.reload();
  await page.getByRole('link', { name: 'View saved history' }).waitFor();
  await shot('03-after-reload');

  await page.getByRole('button', { name: 'Start over' }).first().click();
  await shot('04-start-over-dialog');

  // A drag from the desktop onto an open history.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (device === 'desktop') {
    const data = await page.evaluateHandle((base64) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'other-history.db'));
      return transfer;
    }, readFileSync(path.join(samples, 'edge-history.db')).toString('base64'));
    const card = page.locator('[data-drag-active]').first();
    await card.dispatchEvent('dragenter', { dataTransfer: data });
    await shot('05-drag-over');
    await card.dispatchEvent('drop', { dataTransfer: data });
    await shot('06-replace-confirm');
  }

  await fresh();
  await load(large);
  await page.getByRole('progressbar').first().waitFor();
  await shot('07-reading');
  await page.getByRole('progressbar', { name: /Saving/ }).waitFor({ timeout: 120000 }).catch(() => {});
  await shot('08-saving');

  await fresh();
  await load({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a database') });
  await shot('09-error');

  if (device === 'desktop') {
    await fresh();
    await folder(path.join(userData(false), 'Default'));
    await ready();
    await shot('10-profile-summary');
    await page.getByText(/files read/).click();
    await shot('11-profile-files');

    await fresh();
    await folder(userData(true));
    await page.getByText(/profiles found/).first().waitFor();
    await shot('12-profile-chooser');
  } else {
    // A phone opens a profile from a zip; the sample profile stands in for one.
    await fresh();
    await page.getByRole('button', { name: 'Load a sample' }).click();
    await page.getByRole('menuitem', { name: /Chrome profile/ }).click();
    await ready();
    await shot('10-profile-summary');
    await page.getByText(/files read/).click();
    await shot('11-profile-files');
  }
  await context.close();
}

await browser.close();
