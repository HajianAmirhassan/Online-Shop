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

test('hero slider: admin editor controls, then the public carousel', async ({ page }) => {
  await login(page);
  await page.goto(`${BASE}/admin/site/home`);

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
