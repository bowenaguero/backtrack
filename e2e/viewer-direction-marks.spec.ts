import { copyFileSync } from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { test, expect } from '@playwright/test';
import { fixtures, clearIndexedDB, waitForProcessingComplete, waitForTableLoad } from './helpers/fixtures';

const VISIT_TIME = 13411700000000000;

test.describe('Direction overrides in names', () => {
  test('shows an override in a download name instead of reversing the text', async ({ page }) => {
    const spoofPath = path.join(os.tmpdir(), 'backtrack-direction-override.db');
    copyFileSync(fixtures.chromeHistory, spoofPath);
    const database = new Database(spoofPath);
    database
      .prepare(
        `INSERT INTO downloads (id, guid, current_path, target_path, start_time, received_bytes, total_bytes, state, end_time, mime_type)
         VALUES (3000, 'override', ?, ?, ?, 10, 10, 1, ?, 'application/octet-stream')`,
      )
      .run('C:\\Users\\a\\Downloads\\invoice\u202egpj.exe', 'C:\\Users\\a\\Downloads\\invoice\u202egpj.exe', VISIT_TIME, VISIT_TIME + 1_000_000);
    database.close();

    await page.goto('/');
    await clearIndexedDB(page);
    await page.locator('input[type="file"]').setInputFiles(spoofPath);
    await waitForProcessingComplete(page);
    await waitForTableLoad(page);

    await page.getByRole('textbox', { name: 'Search history' }).fill('gpj.exe');
    const row = page.locator('table tbody tr[data-history-row]').first();
    await expect(row).toContainText('invoice‹U+202E›gpj.exe');
    await row.click();
    await expect(page.getByText('C:\\Users\\a\\Downloads\\invoice‹U+202E›gpj.exe').first()).toBeVisible();
  });
});
