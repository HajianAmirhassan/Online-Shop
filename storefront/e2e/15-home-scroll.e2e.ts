// The cinematic home page: the category photos travel sideways with the scroll, the page itself never does, and visitors
// who prefer reduced motion get the plain grid.
import { expect } from '@playwright/test';
import { test } from './fixtures';
import { BASE, axeCheck } from './helpers';

const tiles = '#home-categories li a[href*="category"]';

for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 800 }]) {
  test(`home scenes at ${size.width}px: sideways photos, no sideways page`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`${BASE}/`);
    const last = page.locator(tiles).last();
    await last.waitFor();
    // The next category is on the left (RTL), so the last photo starts off screen and ends fully on it.
    const box = async () => (await last.boundingBox())!;
    expect((await box()).x).toBeLessThan(0);
    await page.evaluate(() => {
      const scene = document.querySelector('#home-categories section')!.getBoundingClientRect();
      window.scrollTo({ top: scene.bottom + window.scrollY - window.innerHeight, behavior: 'instant' });
    });
    await expect.poll(async () => (await box()).x).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await page.evaluate(() => {
      const scene = document.querySelector('[data-home-scene]')!.getBoundingClientRect();
      window.scrollTo({ top: scene.bottom + window.scrollY - window.innerHeight, behavior: 'instant' });
    });
    await expect(page.locator('[data-home-scene] h2')).toBeInViewport({ ratio: 1 });
    await axeCheck(page, `/ (light scene, ${size.width}px)`);
  });
}

test('home scenes: reduced motion shows every category at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/`);
  const scene = page.locator('#home-categories section');
  await scene.waitFor();
  expect((await scene.boundingBox())!.height).toBeLessThan(1100);
  for (const box of await page.locator(tiles).evaluateAll((links) => links.map((link) => link.getBoundingClientRect().left))) expect(box).toBeGreaterThanOrEqual(0);
});
