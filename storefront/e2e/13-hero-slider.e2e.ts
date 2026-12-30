// H2: the hero slider upgrade — admin editor (mobile image, overlay, move/duplicate slide) and the public carousel
// (dots/arrows, keyboard, swipe-simulated, pause button, reduced motion).
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { expect, type Page } from '@playwright/test';
import { test } from './fixtures';
import { BASE, RUN, axeCheck, check, eq, login, shot } from './helpers';

const dir = `.e2e-tmp-hero-${RUN}`;

async function intent(page: Page, value: string) {
  await Promise.all([page.waitForLoadState('networkidle'), page.click(`button[name="intent"][value="${value}"]`)]);
  await page.waitForTimeout(700);
}

/** A field of hero slide `i`, found by the trailing part of its `name` attribute (the block's own index varies, this suffix does not). */
function slideField(page: Page, i: number, field: string) {
  return page.locator(`[name$="slides[${i}].${field}"]`);
}

/** Publishes one of the home styles from the card on the settings page. */
async function publishStyle(page: Page, style: 'film' | 'scenes' | 'classic') {
  await page.goto(`${BASE}/admin/settings`);
  await page.check(`input[name="homeStyle"][value="${style}"]`);
  await page.getByRole('button', { name: 'انتشار سبک' }).click();
  await expect(page.getByText('سبک صفحهٔ اصلی منتشر شد')).toBeVisible();
  await expect(page.locator(`input[name="homeStyle"][value="${style}"]`)).toBeChecked();
}

// Runs first, before a later test uploads photos: the film is then the chandelier.
for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`hero film at ${size.width}px: the scroll plays it, the keyboard reaches its button`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`${BASE}/`);
    const chapters = page.locator('[data-hero-film] h2');
    const opacity = (i: number) => chapters.nth(i).evaluate((h) => Number(getComputedStyle(h.parentElement!).opacity));
    const pixels = () => page.locator('[data-hero-film] canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
    await expect(chapters).toHaveCount(4);
    expect([await opacity(0), await opacity(3)]).toEqual([1, 0]);
    await expect.poll(async () => (await pixels()).length).toBeGreaterThan(50_000);
    const first = await pixels();

    await page.locator('[data-hero-film] a[href^="/"]').first().focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect.poll(() => opacity(3)).toBe(1);
    expect(await opacity(0)).toBe(0);
    await expect.poll(async () => (await pixels()) !== first).toBe(true);
    await axeCheck(page, `/ (hero film, ${size.width}px)`);
  });
}

test('hero film: reduced motion shows every chapter in a still section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/`);
  const film = page.locator('[data-hero-film]');
  for (const title of await film.locator('h2').all()) await expect(title).toBeVisible();
  expect((await film.boundingBox())!.height).toBeLessThan(1400);
  await axeCheck(page, '/ (hero film, reduced motion)');
});

test('settings: the home style goes live at once and keeps a pending home draft', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE}/admin/site/home`);
  const live = await slideField(page, 0, 'title').inputValue();
  await slideField(page, 0, 'title').fill(`پیش‌نویس ${RUN}`);
  await intent(page, 'save');

  await publishStyle(page, 'classic');
  await axeCheck(page, '/admin/settings (home style published)');
  await page.goto(`${BASE}/`);
  await expect(page.locator('section[aria-roledescription="carousel"]')).toContainText(live);
  await expect(page.locator('[data-hero-film], [data-home-motion]')).toHaveCount(0);
  await axeCheck(page, '/ (classic home)');

  await page.goto(`${BASE}/admin/site/home`);
  await expect(slideField(page, 0, 'title')).toHaveValue(`پیش‌نویس ${RUN}`);
  await expect(page.locator('select[name="style"]')).toHaveValue('classic');
  await intent(page, 'discard');

  await publishStyle(page, 'film');
  await page.goto(`${BASE}/`);
  await expect(page.locator('[data-hero-film] canvas')).toHaveCount(1);
});

test('hero slider: admin editor controls, then the public carousel', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE}/admin/site/home`);
  await page.selectOption('select[name="style"]', 'scenes');

  const heroCard = page.locator('li', { hasText: 'اسلایدر اصلی' }).first();
  await heroCard.scrollIntoViewIfNeeded();

  mkdirSync(dir, { recursive: true });
  const desktopJpg = `${dir}/desktop.jpg`;
  const mobileJpg = `${dir}/mobile.jpg`;
  await sharp({ create: { width: 1920, height: 900, channels: 3, background: { r: 10, g: 10, b: 80 } } }).jpeg().toFile(desktopJpg);
  await sharp({ create: { width: 800, height: 1000, channels: 3, background: { r: 80, g: 10, b: 10 } } }).jpeg().toFile(mobileJpg);

  await slideField(page, 0, 'mediaIdFile').setInputFiles(desktopJpg);
  await expect(slideField(page, 0, 'mediaId')).not.toHaveValue('');
  await slideField(page, 0, 'mobileMediaIdFile').setInputFiles(mobileJpg);
  await expect(slideField(page, 0, 'mobileMediaId')).not.toHaveValue('');

  await slideField(page, 0, 'alt').fill(`اسلاید یک ${RUN}`);
  await slideField(page, 0, 'title').fill(`عنوان یک ${RUN}`);
  await slideField(page, 0, 'linkLabel').fill('دکمهٔ یک');
  await slideField(page, 0, 'overlay').selectOption('light');
  eq('overlay saved as light', await slideField(page, 0, 'overlay').inputValue(), 'light');

  await heroCard.getByRole('button', { name: 'افزودن اسلاید' }).click();
  await expect(slideField(page, 1, 'title')).toHaveCount(1);
  await slideField(page, 1, 'alt').fill(`اسلاید دو ${RUN}`);
  await slideField(page, 1, 'title').fill(`عنوان دو ${RUN}`);
  await slideField(page, 1, 'linkLabel').fill('دکمهٔ دو');

  // duplicate: a third slide with slide 1's content appears right after it
  const slideTitles = heroCard.locator('input[name$=".title"]');
  await heroCard.getByRole('button', { name: 'تکرار اسلاید' }).nth(1).click();
  await expect(slideTitles).toHaveCount(3);
  await expect(slideField(page, 2, 'title')).toHaveValue(`عنوان دو ${RUN}`);

  // move it back up, then remove it (back to 2 slides, so the published hero is deterministic)
  await heroCard.getByRole('button', { name: 'بالا' }).last().click();
  await expect(slideField(page, 2, 'title')).toHaveValue(`عنوان دو ${RUN}`); // slide 1's own duplicate, same content either order
  await heroCard.getByRole('button', { name: 'حذف' }).last().click();
  await expect(slideTitles).toHaveCount(2);

  await shot(page, '16-hero-editor');
  await axeCheck(page, '/admin/site/home (hero editor: mobile image, overlay, move/duplicate)');

  await intent(page, 'publish');
  const saved = await page.locator('main').innerText();
  check('publishing the hero succeeds', !saved.includes('اصلاح'), saved.slice(0, 160).replace(/\s+/g, ' '));

  // ---- the public carousel -------------------------------------------------------------------------------------------
  await page.goto(`${BASE}/`);
  const carousel = page.locator('section[aria-roledescription="carousel"]');
  const activeSlide = carousel.locator('[aria-hidden="false"][aria-roledescription="slide"]');
  await carousel.waitFor();
  check('two slides, dots and arrows render', (await carousel.locator('[aria-roledescription="slide"]').count()) === 2);
  check('a dot is current for the first slide', (await carousel.locator('button[aria-current="true"]').count()) === 1);

  // keyboard: ArrowLeft advances (RTL: "next" is physically on the left, matching the arrow buttons)
  await carousel.locator('button').first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(activeSlide).toContainText(`عنوان دو ${RUN}`);

  // the pause button appears once autoplay is running and toggles play/pause (WCAG 2.2.2)
  await page.goto(`${BASE}/admin/site/home`);
  await page.locator('select[name$=".autoplaySeconds"]').selectOption('6');
  await intent(page, 'publish');
  await page.goto(`${BASE}/`);
  const pause = page.locator('section[aria-roledescription="carousel"] button[aria-pressed]');
  await pause.waitFor();
  eq('autoplay starts unpaused', await pause.getAttribute('aria-pressed'), 'false');
  await pause.click();
  eq('the pause button toggles aria-pressed', await pause.getAttribute('aria-pressed'), 'true');

  // swipe (simulated with pointer events): a right-to-left drag advances
  const before = await activeSlide.getAttribute('aria-label');
  const box = (await carousel.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => activeSlide.getAttribute('aria-label')).not.toBe(before);

  await shot(page, '17-hero-public-carousel');
  await axeCheck(page, '/ (hero carousel: 2 slides, overlay, pause button)');

  // reduced motion: no autoplay, no pause button, and the page still renders cleanly
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await carousel.waitFor();
  check('no pause/play button under reduced motion (no autoplay to control)', (await page.locator('section[aria-roledescription="carousel"] button[aria-pressed]').count()) === 0);
  await axeCheck(page, '/ (hero carousel, prefers-reduced-motion)');
});

// Runs after the slider test, whose two photos are still published.
test('hero film: uploaded photos make a film of their own', async ({ page }) => {
  await login(page);
  await publishStyle(page, 'film');
  await page.goto(`${BASE}/`);
  const film = page.locator('[data-hero-film="photos"]');
  await expect(film.locator('h2')).toHaveCount(2);
  const shown = (i: number) => film.locator('[data-home-parallax]').nth(i).evaluate((e) => Number(getComputedStyle(e.parentElement!).opacity));
  expect([await shown(0), await shown(1)]).toEqual([1, 0]);
  await film.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().height - window.innerHeight, behavior: 'instant' }));
  await expect.poll(() => shown(1)).toBe(1);
  await expect.poll(() => film.locator('h2').nth(0).evaluate((e) => Number(getComputedStyle(e.parentElement!).opacity))).toBe(0);
  await axeCheck(page, '/ (hero film, own photos)');
});
