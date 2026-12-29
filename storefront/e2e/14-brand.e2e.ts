// The logo card on the settings page: publishes a new logo at once and keeps a theme draft someone is still editing.
import sharp from 'sharp';
import { expect } from '@playwright/test';
import { test } from './fixtures';
import { BASE, axeCheck, login } from './helpers';

test('settings: a new logo goes live without publishing the pending theme draft', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE}/admin/site/theme`);
  const live = await page.locator('input[name="accent"]').inputValue();
  await page.fill('input[name="accent"]', '#f0b030');
  await page.click('button[name="intent"][value="save"]');
  await expect(page.locator('button[name="intent"][value="discard"]')).toBeVisible();

  const logoOf = () => page.locator('header a[href="/"] img').first().getAttribute('src');
  await page.goto(`${BASE}/`);
  const before = await logoOf();

  await page.goto(`${BASE}/admin/settings`);
  await page.locator('input[name="logo.mediaIdFile"]').setInputFiles({
    name: 'logo.png', mimeType: 'image/png',
    buffer: await sharp({ create: { width: 420, height: 96, channels: 4, background: { r: 244, g: 183, b: 64, alpha: 1 } } }).png().toBuffer(),
  });
  await expect(page.locator('input[name="logo.mediaId"]')).not.toHaveValue('');
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'انتشار لوگو' }).click();
  await expect(page.getByText('لوگو منتشر شد و روی سایت')).toBeVisible();
  await axeCheck(page, '/admin/settings (logo published)');

  await page.goto(`${BASE}/`);
  expect(await logoOf()).not.toBe(before);
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim());
  expect(accent.toLowerCase()).toBe(live.toLowerCase());

  await page.goto(`${BASE}/admin/site/theme`);
  await expect(page.locator('input[name="accent"]')).toHaveValue('#f0b030');
  await page.click('button[name="intent"][value="discard"]');
});
