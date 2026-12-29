// Renders the brand PNGs from docs/brand/mark.svg and the bundled Estedad font. Run `node scripts/render-logo.mjs` in storefront/
// after changing the mark. The lettering is light: the logo is made for the header's dark primary color.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const storefront = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(storefront, '..');
const mark = fs.readFileSync(path.join(root, 'docs/brand/mark.svg'), 'utf8');
const font = fs.readFileSync(path.join(storefront, 'public/fonts/estedad/estedad-arabic-wght-normal.woff2')).toString('base64');
const assets = path.join(root, 'src/Infrastructure/Site/Assets');

const page = (body) => `<!doctype html><html dir="rtl"><style>
@font-face{font-family:Estedad;font-weight:100 900;src:url(data:font/woff2;base64,${font})}
*{margin:0;box-sizing:border-box}svg{display:block;flex:none}
.logo{display:flex;align-items:center;gap:22px;width:840px;height:192px;padding:0 8px;font:800 104px/1 Estedad;color:#fff;white-space:nowrap}
.logo svg{width:206px;height:178px}.logo b{font-weight:800;color:#ffcb5c}.logo span{padding-bottom:14px}
.icon{display:grid;place-items:center;width:512px;height:512px;background:linear-gradient(160deg,#63307a,#36113f)}.icon svg{width:430px;height:372px}
</style>${body}</html>`;

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  for (const [selector, body, targets] of [
    ['.logo', `<div class="logo">${mark}<span>قصر <b>روشنایی</b></span></div>`, [path.join(assets, 'logo.png'), path.join(root, 'docs/brand/logo.png'), path.join(storefront, 'public/brand/logo.png')]],
    ['.icon', `<div class="icon">${mark}</div>`, [path.join(assets, 'favicon-512.png')]],
  ]) {
    await tab.setContent(page(body));
    await tab.evaluate(() => document.fonts.ready);
    const png = await tab.locator(selector).screenshot({ omitBackground: true });
    for (const target of targets) fs.writeFileSync(target, png);
  }
} finally {
  await browser.close();
}
