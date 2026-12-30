// Renders the home page's hero film to WebP frames. Run from an empty folder that has `three` installed
// (npm i three@0.188): the shop itself does not depend on it.
//   node <repo>/storefront/scripts/film/render.mjs <out>/wide 1920 1080 1440 97
//   node <repo>/storefront/scripts/film/render.mjs <out>/tall 810 1440 600 65
// Put new frames in a new public/home/film-N folder and update HeroFilm.tsx and next.config.ts: browsers cache them for a year.
import http from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const [out, width, height, outWidth, count] = process.argv.slice(2).map((value, i) => (i === 0 ? value : Number(value)));
if (!out || !(count > 1)) throw new Error('usage: render.mjs <out> <width> <height> <output width> <frames>');
mkdirSync(out, { recursive: true });

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = pathname === '/' ? new URL('./scene.html', import.meta.url) : path.join(process.cwd(), pathname);
  try {
    response.setHeader('content-type', pathname === '/' ? 'text/html' : 'text/javascript');
    response.end(readFileSync(file));
  } catch {
    response.statusCode = 404;
    response.end();
  }
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?w=${width}&h=${height}`);
await page.waitForFunction('window.ready', null, { timeout: 60_000 });
let bytes = 0;
for (let i = 0; i < count; i++) {
  const png = await page.evaluate((t) => { window.draw(t); return document.getElementById('c').toDataURL('image/png'); }, i / (count - 1));
  const frame = await sharp(Buffer.from(png.split(',')[1], 'base64')).resize(outWidth).webp({ quality: 48, effort: 6, smartSubsample: true }).toBuffer();
  bytes += frame.length;
  writeFileSync(path.join(out, `${String(i).padStart(3, '0')}.webp`), frame);
}
console.log(`${count} frames, ${Math.round(bytes / 1024)} KB`);
await browser.close();
server.close();
