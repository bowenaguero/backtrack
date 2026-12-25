import { test, expect } from '@playwright/test';
import { fixtures, clearIndexedDB, waitForProcessingComplete, waitForTableLoad } from './helpers/fixtures';

test.describe('Rare hosts count field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearIndexedDB(page);
    await page.locator('input[type="file"]').setInputFiles(fixtures.chromeHistory);
    await waitForProcessingComplete(page);
    await waitForTableLoad(page);
    await page.getByRole('button', { name: 'Filters' }).first().click();
    await page.getByRole('switch', { name: 'Rare hosts only' }).click();
  });

  test('can be cleared and retyped without a leftover 1', async ({ page }) => {
    const count = page.getByRole('spinbutton', { name: 'Times or fewer' });
    await count.click();
    await count.press('ControlOrMeta+a');
    await count.press('Backspace');
    await expect(count).toHaveValue('');
    await count.pressSequentially('5');
    await expect(count).toHaveValue('5');
    await expect(page.getByRole('switch', { name: 'Rare hosts only' })).toHaveAttribute('title', 'Showing hosts seen 5 times or fewer');
  });

  test('goes back to the applied count when left empty or at zero', async ({ page }) => {
    const count = page.getByRole('spinbutton', { name: 'Times or fewer' });
    await count.fill('3');
    await count.fill('');
    await count.blur();
    await expect(count).toHaveValue('3');
    await count.fill('0');
    await count.blur();
    await expect(count).toHaveValue('3');
  });
});
