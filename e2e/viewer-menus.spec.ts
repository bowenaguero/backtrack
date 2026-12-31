import { test, expect } from '@playwright/test';
import { fixtures, clearIndexedDB, waitForProcessingComplete, waitForTableLoad } from './helpers/fixtures';

test.describe('Viewer menus dismiss', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearIndexedDB(page);
    await page.locator('input[type="file"]').setInputFiles(fixtures.chromeHistory);
    await waitForProcessingComplete(page);
    await waitForTableLoad(page);
  });

  const menus = [
    { name: 'View settings' },
    { name: /^Date range/ },
    { name: /per page/ },
    { name: 'More actions' },
    { name: 'Sessions' },
  ];

  for (const { name } of menus) {
    test(`closes ${String(name)} on an outside press and on Escape`, async ({ page }) => {
      const trigger = page.getByRole('button', { name }).first();
      await trigger.click();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await page.locator('[role=status]').first().click();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');

      await trigger.click();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('Escape');
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
  }

  test('returns focus to the date range button when Escape closes it from a field', async ({ page }) => {
    const trigger = page.getByRole('button', { name: /^Date range/ });
    await trigger.click();
    await page.getByRole('button', { name: 'Custom' }).click();
    await page.getByRole('textbox', { name: 'From', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('keeps the range when a date field is cleared while editing', async ({ page }) => {
    await page.getByRole('button', { name: /^Date range/ }).click();
    await page.getByRole('button', { name: 'Custom' }).click();
    const from = page.getByRole('textbox', { name: 'From', exact: true });
    const to = page.getByRole('textbox', { name: 'To', exact: true });
    await from.fill('2026-01-10');
    await to.fill('2026-01-15');
    await expect(page).toHaveURL(/from=2026-01-10&to=2026-01-15/);

    await from.fill('');
    await expect(from).toHaveValue('');
    await expect(page).toHaveURL(/from=2026-01-10&to=2026-01-15/);

    await from.fill('2026-01-12');
    await expect(page).toHaveURL(/from=2026-01-12&to=2026-01-15/);
  });

  test('closes the filters popover on an outside press', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'Filters are a bottom sheet on a phone');
    const trigger = page.getByRole('button', { name: 'Filters' }).first();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.locator('[role=status]').first().click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('opening one menu closes another', async ({ page }) => {
    const settings = page.getByRole('button', { name: 'View settings' });
    const range = page.getByRole('button', { name: /^Date range/ });
    await settings.click();
    await range.click();
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    await expect(range).toHaveAttribute('aria-expanded', 'true');
  });
});
