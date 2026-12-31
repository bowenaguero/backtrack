import { test, expect } from '@playwright/test';
import { fixtures, clearIndexedDB, waitForProcessingComplete, waitForTableLoad } from './helpers/fixtures';

test.describe('Viewer quick wins', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.removeItem('webviewer.timeZone'));
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(fixtures.chromeHistory);
    await waitForProcessingComplete(page);
    await waitForTableLoad(page);
  });

  test('shows UTC timestamps and keeps a local-time choice', async ({ page }) => {
    await page.getByRole('button', { name: 'View settings' }).click();
    await expect(page.getByRole('button', { name: 'UTC', pressed: true })).toBeVisible();
    await expect(page.locator('table tbody').getByText(/\d{2}:\d{2}:\d{2} UTC/).first()).toBeVisible();

    await page.getByRole('button', { name: 'Local', pressed: false }).click();
    await expect(page.getByRole('button', { name: 'Local', pressed: true })).toBeVisible();

    await page.reload();
    await waitForTableLoad(page);
    await page.getByRole('button', { name: 'View settings' }).click();
    await expect(page.getByRole('button', { name: 'Local', pressed: true })).toBeVisible();
  });

  test('sorts newest or oldest from the time column', async ({ page }) => {
    const header = page.getByRole('columnheader', { name: /Time/ });
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    const first = await page.locator('table tbody tr[data-history-row]').first().innerText();
    await header.getByRole('button', { name: /Time/ }).click();
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(page).toHaveURL(/sort=asc/);
    await expect(page.locator('table tbody tr[data-history-row]').first()).not.toHaveText(first);
  });

  test('highlights a literal match and restores it from the URL', async ({ page }) => {
    const search = page.getByRole('textbox', { name: 'Search history' });
    await search.fill('github');
    await expect(page).toHaveURL(/q=github/, { timeout: 5000 });
    await expect(page.locator('mark').first()).toBeVisible();

    await page.reload();
    await waitForTableLoad(page);
    await expect(page.getByRole('textbox', { name: 'Search history' })).toHaveValue('github');
    await expect(page.locator('mark').first()).toBeVisible();
  });

  test('opens filters and page size without stretching the results row', async ({ page }) => {
    const row = page.locator('[data-results-row]');
    const before = await row.boundingBox();
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const menu = page.locator('#history-filters');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveCSS('position', 'absolute');
    const after = await row.boundingBox();
    expect(Math.abs(after!.height - before!.height)).toBeLessThan(2);

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '15 per page' }).click();
    await expect(page.getByRole('menu', { name: 'Rows per page' })).toBeVisible();
    const withMenu = await row.boundingBox();
    expect(Math.abs(withMenu!.height - before!.height)).toBeLessThan(2);
  });

  test('shows the download file name and the chain URL', async ({ page }) => {
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.locator('#history-filters').getByText('Download', { exact: true }).click();
    await page.keyboard.press('Escape');

    await expect(page.getByText('invoice-attachment.zip').first()).toBeVisible();
    await expect(page.getByText('https://example.com/files/invoice-attachment.zip').first()).toBeVisible();
    await page.locator('table tbody tr[data-history-row]').filter({ hasText: 'invoice-attachment.zip' }).click();
    await expect(page.getByText('https://example.com/invoice-portal').first()).toBeVisible();
  });

  test('clearing the search box keeps the filter chips', async ({ page }) => {
    const search = page.getByRole('textbox', { name: 'Search history' });
    await search.fill('type:Download');
    await expect(page.getByText('Type: Download')).toBeVisible();
    await search.fill('zip');
    await expect(page.getByText('1 result', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(page.getByText('Type: Download')).toBeVisible();
    await expect(page.getByText('2 results', { exact: true })).toBeVisible();
  });

  test('Escape closes an open menu without clearing the filters', async ({ page }) => {
    await page.getByRole('textbox', { name: 'Search history' }).fill('type:Download');
    await expect(page.getByText('Type: Download')).toBeVisible();
    await page.getByRole('textbox', { name: 'Search history' }).blur();

    await page.getByRole('button', { name: 'View settings' }).click();
    await expect(page.getByRole('button', { name: 'UTC', pressed: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'UTC' })).toBeHidden();
    await expect(page.getByText('Type: Download')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByText('Type: Download')).toBeHidden();
  });
});
