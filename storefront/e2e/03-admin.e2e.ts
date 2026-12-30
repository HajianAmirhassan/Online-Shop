// The admin panel: the gate (no session → login), a wrong password, the order the checkout spec placed (list, detail, advance
// the status), and a product edit that shows on the storefront and is put back.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { expect, test } from './fixtures';
import { ADMIN_PASS, ADMIN_USER, BASE, RUN, api, axeCheck, check, login, raw, shot } from './helpers';

const dir = 'e2e-results/admin';

test('the admin is closed without a session and refuses a wrong password', async ({ page, context }) => {
  const gate = await raw(context, '/admin/orders');
  check('no session: redirected to the login page', gate.status >= 300 && gate.status < 400 && (gate.location ?? '').includes('/admin/login'), `${gate.status} ${gate.location}`);
  const headers = (await context.request.get(`${BASE}/admin/login`)).headers();
  check('the admin is never indexed or cached', (headers['x-robots-tag'] ?? '').includes('noindex') && (headers['cache-control'] ?? '').includes('no-store'));

  await page.goto('/admin/login');
  await axeCheck(page, '/admin/login');
  await page.fill('input[name="username"]', ADMIN_USER);
  await page.fill('input[name="password"]', `${ADMIN_PASS}-wrong`);
  await page.click('form button[type="submit"]');
  await expect(page.locator('[role="alert"], .ui-error').first()).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/admin/login');
});

test('orders: list, detail, advance the status', async ({ page }) => {
  await login(page);
  await page.goto('/admin/orders');
  await shot(page, 'orders');
  await axeCheck(page, '/admin/orders');
  const row = page.locator('tbody tr', { hasText: `خریدار آزمایشی ${RUN}` }).first();
  // The checkout spec ran just before in the same run; running this file alone uses the newest order instead.
  const link = ((await row.count()) > 0 ? row : page.locator('tbody tr').first()).locator('a').first();
  await link.click();
  await page.waitForURL(/\/admin\/orders\/\d+$/);
  await shot(page, 'order-detail');
  await axeCheck(page, 'order detail');
  const advance = page.locator('form:has(input[name="status"]) button[type="submit"]').first();
  if ((await advance.count()) > 0) {
    await Promise.all([page.waitForLoadState('networkidle'), advance.click()]);
    await page.waitForTimeout(500);
    check('advancing shows no error', (await page.locator('.ui-error').count()) === 0);
  }
});

test('editing a product in the admin changes the storefront, and is undone', async ({ page }) => {
  await login(page);
  const product = (await api('/catalog/products?pageSize=60')).items.find((p: any) => p.inStock);
  const list = await page.request.get(`${BASE}/admin/products`);
  const id = new RegExp(`/admin/products/(\\d+)"[^>]*>[^<]*${product.name.slice(0, 6)}`).exec(await list.text())?.[1];
  expect(id, 'the product is in the admin list').toBeTruthy();

  const edited = `${product.name} ${RUN}`;
  await page.goto(`/admin/products/${id}`);
  await axeCheck(page, `/admin/products/${id}`);

  // G1: the upload pipeline converts a JPEG to WebP (auto-rotate, strip metadata, resize, SEO file name).
  mkdirSync(dir, { recursive: true });
  const jpegPath = `${dir}/upload.jpg`;
  await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 120, g: 40, b: 40 } } }).jpeg().toFile(jpegPath);
  await page.setInputFiles('input[name="file"]', jpegPath);
  await Promise.all([page.waitForLoadState('networkidle'), page.locator('form:has(input[name="file"]) button[type="submit"]').first().click()]);
  await page.waitForTimeout(500);
  const uploadedImg = page.locator('img[src*="/media/products/"]').last();
  await expect(uploadedImg).toBeVisible();
  const src = await uploadedImg.getAttribute('src');
  check('the uploaded image was converted to WebP', /\.webp$/.test(src ?? ''), src ?? '');

  await page.fill('input[name="name"]', edited);
  await Promise.all([page.waitForLoadState('networkidle'), page.locator('form:has(input[name="name"]) button[type="submit"]').first().click()]);
  await page.waitForTimeout(600);
  await page.goto(product.path);
  await expect(page.locator('h1')).toContainText(RUN);

  await page.goto(`/admin/products/${id}`);
  await page.fill('input[name="name"]', product.name);
  await Promise.all([page.waitForLoadState('networkidle'), page.locator('form:has(input[name="name"]) button[type="submit"]').first().click()]);
  await page.waitForTimeout(600);
  await page.goto(product.path);
  await expect(page.locator('h1')).not.toContainText(RUN);
});

test('an open product form: a stock change does not block a price edit, a second editor is told', async ({ page, context }) => {
  await login(page);
  await page.goto('/admin/products');
  await page.locator('tbody tr a[href^="/admin/products/"]').last().click();
  await page.waitForURL(/\/admin\/products\/\d+$/);
  const other = await context.newPage();
  await other.goto(page.url());

  const variantForm = (p: typeof page) => p.locator('form:has(input[name="loadedStock"])').first();
  const generalForm = (p: typeof page) => p.locator('form:has(input[name="name"])').first();
  const save = (form: ReturnType<typeof variantForm>) => form.locator('button[type="submit"]').first().click();
  const price = await variantForm(page).locator('input[name="price"]').inputValue();
  const stock = Number(await variantForm(page).locator('input[name="stock"]').inputValue());
  const name = await generalForm(page).locator('input[name="name"]').inputValue();

  // The stock moves (as a sale does) while the form is open in the first tab.
  await other.locator('input[name="delta"]').first().fill('1');
  await save(other.locator('form:has(input[name="delta"])').first());
  await expect(other.locator('form:has(input[name="delta"])').first().getByRole('status')).toBeVisible();
  await variantForm(page).locator('input[name="price"]').fill(String(Number(price) + 1000));
  await variantForm(page).locator('input[name="compareAtPrice"]').fill('');
  await save(variantForm(page));
  await expect(variantForm(page).locator('input[name="stock"]')).toHaveValue(String(stock + 1));
  await expect(variantForm(page).locator('input[name="price"]')).toHaveValue(String(Number(price) + 1000));
  await expect(variantForm(page).getByRole('status')).toBeVisible();

  // Both tabs edit the name: the second save is refused, shows what was typed, and overwrites nothing.
  await generalForm(page).locator('input[name="name"]').fill(`${name} ${RUN}`);
  await save(generalForm(page));
  await expect(generalForm(page).getByRole('status')).toBeVisible();
  const path = await generalForm(page).locator('input[name="path"]').inputValue();
  await generalForm(other).locator('input[name="name"]').fill(`${name} دوم`);
  await generalForm(other).locator('input[name="path"]').fill(`${path}-refused`);
  await save(generalForm(other));
  await expect(generalForm(other).getByRole('alert')).toContainText('هم‌زمان');
  await expect(generalForm(other).getByRole('alert')).toContainText(`${name} دوم`);
  await axeCheck(other, 'conflict banner');
  await page.reload();
  await expect(generalForm(page).locator('input[name="path"]')).toHaveValue(path); // the refused save left the address alone too

  // Reload in the banner brings the stored name; then everything is put back.
  await generalForm(other).getByRole('alert').locator('button').click();
  await expect(generalForm(other).locator('input[name="name"]')).toHaveValue(`${name} ${RUN}`);
  await generalForm(other).locator('input[name="path"]').fill(path);
  await generalForm(other).locator('input[name="name"]').fill(name);
  await save(generalForm(other));
  await expect(generalForm(other).getByRole('status')).toBeVisible();
  await page.reload();
  await expect(generalForm(page).locator('input[name="name"]')).toHaveValue(name);
});

test('product list: checked products get one status, and are put back', async ({ page }) => {
  await login(page);
  const box = (id: string) => page.locator(`input[name="productId"][value="${id}"]`);
  const apply = async (status: string) => {
    await page.locator('select[name="status"]').last().selectOption(status);
    await page.getByRole('button', { name: 'اعمال', exact: true }).click();
  };

  await page.goto('/admin/products?status=published');
  await apply('archived');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('دست‌کم یک محصول');

  const ids = await page.locator('input[name="productId"]').evaluateAll((all) => all.slice(-2).map((i) => (i as HTMLInputElement).value));
  for (const id of ids) await box(id).check();
  await axeCheck(page, 'product list with checked rows');
  // No status chosen: refused, and the ticks stay.
  // The same message is still up from the first try, so wait for this answer.
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST').then((r) => r.finished()), apply('')]);
  await page.waitForTimeout(300);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('دست‌کم یک محصول');
  await expect(page.locator('input[name="productId"]:checked')).toHaveCount(2);
  await apply('archived');
  await expect(page.getByRole('status').filter({ hasText: 'وضعیت ۲ محصول تغییر کرد' })).toBeVisible();
  for (const id of ids) await expect(box(id)).toHaveCount(0);

  await page.goto('/admin/products');
  await page.getByRole('checkbox', { name: 'انتخاب همه' }).check();
  await expect(page.locator('input[name="productId"]:not(:checked)')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'انتخاب همه' }).uncheck();
  for (const id of ids) await box(id).check();
  await apply('published');
  await expect(page.getByRole('status').filter({ hasText: 'وضعیت ۲ محصول تغییر کرد' })).toBeVisible();
});
