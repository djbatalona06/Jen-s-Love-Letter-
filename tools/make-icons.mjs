// Draws the app icons (PNG) from site/icons/icon.svg with the browser Playwright already has.
// Run: node tools/make-icons.mjs   (needs Playwright: npm install --no-save playwright)
// "maskable" icons get extra margin, because Android may cut them into a circle or a squircle.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = readFileSync(new URL('../site/icons/icon.svg', import.meta.url), 'utf8');
const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const OUT = [
  ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['apple-touch-icon.png', 180, 1],
  ['maskable-512.png', 512, 0.8], ['favicon-32.png', 32, 1]
];
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, scale] of OUT) {
  await page.setViewportSize({ width: size, height: size });
  const pad = Math.round(size * (1 - scale) / 2);
  await page.setContent('<html><body style="margin:0;background:#365B48"><img src="' + url + '" style="display:block;margin:' + pad + 'px;width:' + (size - 2 * pad) + 'px;height:' + (size - 2 * pad) + 'px"></body></html>');
  await page.waitForFunction(() => document.images[0].complete);
  writeFileSync(new URL('../site/icons/' + name, import.meta.url), await page.screenshot({ omitBackground: false }));
  console.log('made site/icons/' + name);
}
await browser.close();
