// Guest checkout in the browser: add to cart, change the quantity, place the order with an address, land on the order page
// (token in the URL, no-referrer, noindex), and see a validation error in Persian for a bad mobile number.
import { expect, test } from './fixtures';
import { ADMIN_PASS, api, axeCheck, BASE, check, login, RUN, shot } from './helpers';

const cityFee = 81_234;
const shippingTest = test.extend<{ cityShippingRule: void }>({
  cityShippingRule: async ({ browser }, use) => {
    const staff = await browser.newPage({ baseURL: BASE });
    try {
      await login(staff);
      await staff.goto('/admin/settings');
      const rules = staff.locator('textarea[name="shippingRules"]');
      const threshold = staff.locator('input[name="freeShippingThreshold"]');
      const cardEnabled = staff.locator('input[name="cardToCardEnabled"]');
      const cardNumber = staff.locator('input[name="cardNumber"]');
      const cardHolder = staff.locator('input[name="cardHolderName"]');
      const original = {
        rules: await rules.inputValue(),
        threshold: await threshold.inputValue(),
        cardEnabled: await cardEnabled.isChecked(),
        cardNumber: await cardNumber.inputValue(),
        cardHolder: await cardHolder.inputValue(),
      };
      const save = async (settings: typeof original) => {
        const rowVersion = staff.locator('input[name="rowVersion"]');
        const originalVersion = await rowVersion.inputValue();
        await rules.fill(settings.rules);
        await threshold.fill(settings.threshold);
        await cardEnabled.setChecked(settings.cardEnabled);
        await cardNumber.fill(settings.cardNumber);
        await cardHolder.fill(settings.cardHolder);
        await staff.locator('input[name="currentPassword"]').fill(ADMIN_PASS);
        await staff.locator('form:has(textarea[name="shippingRules"]) button[type="submit"]').click();
        await expect(rowVersion).not.toHaveValue(originalVersion);
      };
      await save({
        rules: `تهران|تهران|${cityFee}|دو روز کاری`,
        threshold: '',
        cardEnabled: true,
        cardNumber: '6037991234567893',
        cardHolder: 'دارنده آزمایشی',
      });
      try {
        await use();
      } finally {
        await save(original);
      }
    } finally {
      await staff.close();
    }
  },
});

shippingTest('guest checkout: city shipping quote, validation, order page', async ({ page, cityShippingRule: _ }) => {
  const products = (await api('/catalog/products?pageSize=60')).items;
  // Not a product an earlier import test left behind: it has a single unit, so + is rightly disabled.
  const product = products.find((p: any) => p.inStock && !p.slug.startsWith('import-'));
  expect(product, 'an in-stock sample product').toBeTruthy();

  await page.goto(product.path);
  await expect(page.locator('h1')).toContainText(product.name.slice(0, 6));
  await page.getByRole('button', { name: 'افزودن به سبد' }).click();
  await page.waitForURL(/\/cart/);
  check('the cart lists the product', (await page.locator('main').innerText()).includes(product.name.slice(0, 6)));
  await shot(page, 'cart');
  await axeCheck(page, '/cart with an item');

  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the cart fits a phone').toBeLessThanOrEqual(375);
  await page.setViewportSize(desktop);

  // − and + change the quantity in one press; typing a number still works.
  const quantity = page.locator('input[name="quantity"][inputmode]').first();
  await expect(page.getByRole('button', { name: 'کم کردن تعداد' }).first()).toBeDisabled();
  await page.getByRole('button', { name: 'زیاد کردن تعداد' }).first().click();
  await expect(quantity).toHaveValue('2');
  await page.getByRole('button', { name: 'کم کردن تعداد' }).first().click();
  await expect(quantity).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'کم کردن تعداد' }).first(), 'the button that turned itself off keeps the keyboard focus').toBeFocused();
  await quantity.fill('2');
  await quantity.press('Enter');
  await expect(page.getByRole('button', { name: 'کم کردن تعداد' }).first()).toBeEnabled();
  await quantity.fill('1');
  await page.getByRole('button', { name: 'به‌روزرسانی' }).first().click();
  await expect(page.getByRole('button', { name: 'کم کردن تعداد' }).first()).toBeDisabled();

  await page.getByRole('link', { name: 'ثبت سفارش' }).first().click();
  await page.waitForURL(/\/checkout/);
  await expect(page.locator('input[name="mobile"]')).toBeVisible();
  await axeCheck(page, '/checkout');

  // A bad mobile number is refused with a Persian message and the form keeps what was typed.
  await page.fill('input[name="fullName"]', `خریدار آزمایشی ${RUN}`);
  await page.fill('input[name="mobile"]', '123');
  await page.fill('input[name="province"]', 'تهران');
  await page.fill('input[name="city"]', 'تهران');
  await page.fill('textarea[name="address"]', 'خیابان آزمایش، پلاک ۱');
  await page.fill('input[name="postalCode"]', '1234567890');
  await page.locator('input[name="paymentMethod"][value="cardToCard"]').check({ timeout: 10_000 });
  await expect(page.locator('input[name="quotedShippingFee"]')).toHaveValue(String(cityFee));
  await page.locator('form button[type="submit"]').last().click();
  await page.waitForLoadState('networkidle');
  const error = await page.locator('.ui-error').first().innerText();
  check('a bad mobile number gets a Persian error', /[؀-ۿ]/.test(error), error);
  expect(await page.inputValue('input[name="fullName"]'), 'typed values are kept').toBe(`خریدار آزمایشی ${RUN}`);
  await shot(page, 'checkout-error');
  await axeCheck(page, '/checkout with an error');

  await page.fill('input[name="mobile"]', '09123456789');
  await Promise.all([page.waitForURL(/\/order\//), page.locator('form button[type="submit"]').last().click()]);
  const url = new URL(page.url());
  check('the order page address carries a token', url.pathname.split('/').pop()!.length >= 16, url.pathname);
  await expect(page.locator('main')).toContainText('سفارش شما ثبت شد');
  await expect(page.locator('main')).toContainText('۸۱٬۲۳۴');
  expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '', 'order page is noindex').toContain('noindex');
  await shot(page, 'order-placed');
  // The token URL must also render correctly on a direct visit after checkout.
  await page.reload();
  await axeCheck(page, '/order/<token>');

  // The cart is empty again after the order.
  await page.goto('/cart');
  await expect(page.locator('main')).toContainText('سبد خرید شما خالی است');
});

test.describe('checkout without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('validates shipping and places pickup without an address', async ({ browser, page }) => {
    const products = (await api('/catalog/products?pageSize=60')).items;
    const product = products.find((p: { inStock: boolean }) => p.inStock);
    expect(product, 'an in-stock sample product').toBeTruthy();

    await page.goto(product.path);
    await page.getByRole('button', { name: 'افزودن به سبد' }).click();
    await page.waitForURL(/\/cart/);
    await page.goto('/checkout');
    await page.locator('input[name="fullName"]').fill(`خریدار آزمایشی ${RUN}`);
    const mobile = `09${Date.now().toString().slice(-9)}`;
    await page.locator('input[name="mobile"]').fill(mobile);
    await page.locator('input[name="paymentMethod"]').first().check();
    const submit = page.locator('form button[type="submit"]').last();

    await submit.click();
    await expect(page.locator('input[name="province"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('textarea[name="address"]')).toHaveAttribute('aria-invalid', 'true');

    await page.locator('input[name="fulfillmentMethod"][value="pickup"]').check();
    await Promise.all([page.waitForURL(/\/order\//), submit.click()]);
    await expect(page.locator('main')).toContainText('تحویل در فروشگاه');

    // Release stock and the shared unpaid-order slot for later checkout scenarios.
    const staff = await browser.newPage({ baseURL: BASE, javaScriptEnabled: true });
    try {
      await login(staff);
      await staff.goto(`/admin/orders?q=${mobile}`);
      await staff.getByRole('row').filter({ hasText: mobile }).getByRole('link').first().click();
      await staff.getByRole('button', { name: 'لغو سفارش', exact: true }).click();
      const dialog = staff.getByRole('dialog');
      await dialog.getByRole('button', { name: 'لغو سفارش را تأیید می‌کنم' }).click();
      await expect(staff.getByRole('button', { name: 'لغو سفارش', exact: true })).toHaveCount(0);
    } finally {
      await staff.close();
    }
  });
});
