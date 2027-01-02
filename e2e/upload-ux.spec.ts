// The upload screen's UX rules, checked. See docs/ux-guidelines.md.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, devices, type Page } from '@playwright/test';
import { createHash } from 'crypto';
import { gzipSync } from 'zlib';
import { readFileSync } from 'fs';
import { clearIndexedDB, fixtures, makeUserDataFolder } from './helpers/fixtures';

const dropInput = (page: Page) => page.locator('input[type="file"]').first();
const viewLink = (page: Page) => page.getByRole('link', { name: 'View history', exact: true });

async function loadFile(page: Page) {
  await dropInput(page).setInputFiles(fixtures.chromeHistory);
  await viewLink(page).waitFor({ timeout: 60000 });
}

async function chooseFolder(page: Page, folder: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose folder' }).first().click();
  await (await chooser).setFiles(folder);
}

// A drag from the desktop, which is what react-dropzone sees as a drop.
async function dragFile(page: Page, name: string, source: string | Buffer = fixtures.edgeHistory) {
  const data = await page.evaluateHandle(
    ([fileName, base64]) => {
      const transfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      transfer.items.add(new File([bytes], fileName));
      return transfer;
    },
    [name, (typeof source === 'string' ? readFileSync(source) : source).toString('base64')],
  );
  const card = page.getByRole('region', { name: 'Loaded history' });
  await card.dispatchEvent('dragenter', { dataTransfer: data });
  await card.dispatchEvent('drop', { dataTransfer: data });
}

// Contrast, names, roles and labels, plus no sideways scroll.
async function expectClean(page: Page) {
  // Entrance fades would otherwise be measured as low contrast.
  await page.waitForTimeout(500);
  const { violations } = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(', ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

// A touch phone, minus the browser choice, which cannot change inside a describe.
const pixel = devices['Pixel 7'];
const phone = { viewport: pixel.viewport, userAgent: pixel.userAgent, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

for (const [label, use] of [
  ['desktop', {}],
  ['phone', phone],
] as const) {
  test.describe(`upload screen, ${label}`, () => {
    test.use(use);

    test.beforeEach(async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Phone emulation and synthetic drags are checked in Chromium');
      await page.addInitScript(() => {
        delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
      });
      await page.goto('/');
      await clearIndexedDB(page);
    });

    test('start, file summary and error states pass the accessibility check', async ({ page }) => {
      await expect(page.getByRole('link', { name: 'Where is my history file?' })).toBeVisible();
      await expectClean(page);
      await loadFile(page);
      await expectClean(page);
      await page.reload();
      await expect(page.getByText(/Kept in this browser since/)).toBeVisible();
      await expectClean(page);
      await clearIndexedDB(page);
      await page.reload();
      await dropInput(page).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a database') });
      await expect(page.getByRole('alert').filter({ hasText: 'not a SQLite database' })).toBeVisible();
      await expectClean(page);
    });

    test('file summary leads with history and ties the file to its hash', async ({ page }) => {
      await loadFile(page);
      await expect(page.getByRole('heading', { name: /history events/ })).toBeVisible();
      await expect(page.getByText('(UTC)')).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Done.' })).toBeAttached();
      const digest = createHash('sha256').update(readFileSync(fixtures.chromeHistory)).digest('hex');
      await expect(page.getByRole('button', { name: /^Copy SHA-256/ })).toHaveAttribute(
        'title',
        `SHA-256 ${digest}`,
      );
      for (const control of [viewLink(page), page.getByRole('button', { name: 'Start over' })]) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(label === 'phone' ? 44 : 32);
      }
    });
  });
}

test.describe('upload screen, decisions', () => {
  test.beforeEach(async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Synthetic drags are checked in Chromium');
    await page.addInitScript(() => {
      delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
    });
    await page.goto('/');
    await clearIndexedDB(page);
  });

  test('a drop on an open history asks before replacing it', async ({ page }) => {
    await loadFile(page);
    await dragFile(page, 'other-history.db');
    const dialog = page.getByRole('dialog', { name: 'Replace what’s open?' });
    await expect(dialog).toContainText('other-history.db');
    await expectClean(page);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('chrome-history.db')).toBeVisible();

    await dragFile(page, 'other-history.db');
    await dialog.getByRole('button', { name: 'Replace' }).click();
    await expect(page.getByText('other-history.db')).toBeVisible({ timeout: 60000 });
    await expect(page.getByText('chrome-history.db')).toHaveCount(0);
  });

  test('an error is shown while a history stays open', async ({ page }) => {
    await loadFile(page);
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Add another file' }).click();
    await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a database') });
    await expect(page.getByRole('alert').filter({ hasText: 'not a SQLite database' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /history events/ })).toBeVisible();
    await expectClean(page);
  });

  test('a dropped file that cannot be added does not offer to', async ({ page }) => {
    await loadFile(page);
    await dragFile(page, 'profile.zip', Buffer.from('PK\u0003\u0004 not really a zip'));
    const dialog = page.getByRole('dialog', { name: 'Replace what’s open?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Add to this history' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  });

  test('adding a dropped saved history keeps what is open', async ({ page }) => {
    await loadFile(page);
    const investigation = { format: 'webviewer-investigation', version: 1, savedAt: '2026-01-01T00:00:00Z', source: {}, view: '', iocs: null, annotations: [] };
    const row = { id: 1, url: 'https://example.com/', visitTime: Date.UTC(2026, 0, 1), eventType: 'Visit', browser: 'Chrome' };
    const saved = gzipSync(`${JSON.stringify({ investigation, rows: 1, summary: { total: 1, browser: 'Chrome', eventTypes: [{ type: 'Visit', count: 1 }], fileName: 'saved' } })}\n${JSON.stringify(row)}\n`);
    await dragFile(page, 'saved.wvi', saved);
    await page.getByRole('button', { name: 'Add to this history' }).click();
    await expect(page.getByRole('heading', { name: /27 history events/ })).toBeVisible({ timeout: 60000 });
  });

  test('the profile chooser takes focus, says whose profile it is, and closes on Escape', async ({ page }) => {
    await chooseFolder(page, makeUserDataFolder({ second: true }).root);
    const chooser = page.getByRole('region', { name: '2 profiles found' });
    await expect(chooser.getByRole('heading')).toBeFocused();
    await expect(chooser).toContainText('Analyst workstation');
    await expectClean(page);
    await page.keyboard.press('Escape');
    await expect(chooser).toBeHidden();
    await expect(page.getByText('Drop a history file or profile folder')).toBeVisible();
  });

  test('a profile folder summary passes the accessibility check', async ({ page }) => {
    await chooseFolder(page, makeUserDataFolder().profile);
    await viewLink(page).waitFor({ timeout: 60000 });
    await page.getByText('7 files read').click();
    await expect(page.getByText(/Passwords and cookie values are never read/)).toBeVisible();
    await expectClean(page);
  });
});
