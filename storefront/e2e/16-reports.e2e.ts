// The dashboard's latest orders and the reports page: charts with sales in them, keyboard reading, a range that cannot be shown.
import { expect, test } from './fixtures';
import { axeCheck, login, shot } from './helpers';

test('reports: charts read out with the arrow keys, and an impossible range explains itself', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'آخرین سفارش‌ها' })).toBeVisible();
  // Only confirmed orders count as sales; the discount and phone-order specs left pending ones.
  await page.goto('/admin/orders?status=pending');
  await page.locator('tbody tr a').first().click();
  await page.waitForURL(/\/admin\/orders\/\d+$/);
  await page.locator('form:has(input[name="status"]) button[type="submit"]').first().click();
  await expect(page.locator('input[name="status"][value="shipped"]')).toBeAttached();

  await page.goto('/admin/reports');
  await axeCheck(page, '/admin/reports with orders');
  await shot(page, 'reports');
  const plot = page.getByRole('group', { name: 'نمودار فروش و سود' });
  await plot.focus();
  await page.keyboard.press('End');
  await expect(plot).toContainText('تومان');
  const last = await plot.innerText();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => plot.innerText()).not.toBe(last);
  await page.keyboard.press('Escape');
  await expect(plot).not.toContainText('تومان');

  // A tap keeps the tooltip after the finger lifts, until something else is tapped.
  const box = (await plot.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 20, y: box.y + 60 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(plot).toContainText('تومان');
  await page.waitForTimeout(500);
  await expect(plot).toContainText('تومان');
  await page.locator('h1').click();
  await expect(plot).not.toContainText('تومان');

  await page.goto('/admin/reports?from=2026-02-01&to=2026-01-01');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('بازهٔ انتخاب‌شده درست نیست');
  await expect(page.locator('a[aria-current="true"]')).toHaveText('۷ روز گذشته');
});
