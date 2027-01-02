import { test, expect, type Page } from '@playwright/test';
import { fixtures, clearIndexedDB, waitForProcessingComplete, waitForTableLoad } from './helpers/fixtures';

async function openSaveDialog(page: Page) {
  await page.getByRole('button', { name: 'Sessions' }).click();
  await page.getByRole('button', { name: /Save this session/ }).click();
  return page.getByRole('dialog', { name: 'Save session' });
}

test.describe('Saving and managing sessions from the keyboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearIndexedDB(page);
    await page.goto('/');
    await page.locator('input[type="file"]').first().setInputFiles(fixtures.chromeHistory);
    await waitForProcessingComplete(page);
    await waitForTableLoad(page);
  });

  test('saves with Enter as soon as the dialog opens', async ({ page }) => {
    const dialog = await openSaveDialog(page);
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused();
    await page.keyboard.type('Case 7');
    await page.keyboard.press('Enter');

    await expect(page.getByText('Session saved')).toBeVisible();
    await page.goto('/sessions');
    await expect(page.getByRole('button', { name: 'Open Case 7' })).toBeVisible();
  });

  test('keeps focus through rename and delete', async ({ page }) => {
    const dialog = await openSaveDialog(page);
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Case 7');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Session saved')).toBeVisible();
    await page.goto('/sessions');

    const rename = page.getByRole('button', { name: 'Rename Case 7' });
    const field = page.getByRole('textbox', { name: 'Session name' });
    await rename.press('Enter');
    await field.fill('Dropped edit');
    await field.press('Escape');
    await expect(rename).toBeFocused();
    await rename.press('Enter');
    await expect(field).toHaveValue('Case 7');
    await field.press('Enter');
    await expect(rename).toBeFocused();

    const remove = page.getByRole('button', { name: 'Delete Case 7' });
    await remove.press('Enter');
    await expect(page.getByRole('button', { name: 'Keep' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(remove).toBeFocused();
    await remove.press('Enter');
    await page.getByRole('button', { name: 'Keep' }).press('Enter');
    await expect(remove).toBeFocused();
  });
});
