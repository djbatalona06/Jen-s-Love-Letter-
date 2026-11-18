// Opens the REAL website in a robot browser and checks that everything works there:
// letters, the map (with real map tiles), the Earth video, the globe, today's idea, admin page.
// Run: node tools/check-live.mjs [url]     (default: the live site)
// Needs Playwright. It only reads the site; it never logs in or changes anything.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'https://jen-s-love-letter.batalona06.workers.dev').replace(/\/$/, '');
const isLocal = /localhost|127\.0\.0\.1/.test(BASE);
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]); }
};
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
page.setDefaultTimeout(20000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await check('home page loads with its safety headers', async () => {
  const r = await page.goto(BASE + '/');
  must(r.ok(), 'status ' + r.status());
  const h = r.headers();
  if (!isLocal) {
    must(h['x-content-type-options'] === 'nosniff', 'missing nosniff header');
    must(/noindex/.test(h['x-robots-tag'] || ''), 'missing noindex header');
  }
});

await check('24 sealed letters show, each with its own topper', async () => {
  await page.waitForSelector('#grid .env-card.fest');
  must(await page.locator('#grid .env-card.fest').count() === 24, 'not 24 cards');
  must(await page.locator('#grid .fest .topper svg').count() === 24, 'some toppers are missing');
  must(!(await page.isVisible('#sealedMissing')), 'the page says the letters are not sealed');
});

await check('Map: the Earth video plays', async () => {
  await page.click('.tabs:not(.phone) [data-tab=map]');
  await page.waitForFunction(() => { const v = document.querySelector('#earth'); return v && v.readyState >= 2; });
});

await check('Map: Leaflet draws real map tiles', async () => {
  await page.waitForSelector('#map.leaflet-container');
  if (isLocal) return;                                   // tiles come from the internet; skip on a local copy
  await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')]
    .some((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
});

await check('Map: the color legend shows all 5 pin kinds', async () => {
  must(await page.locator('#legend .legend-chip').count() === 5, 'legend is not 5 chips');
});

await check('Map: the 3D globe loads', async () => {
  await page.click('[data-act=map-view][data-view=globe]');
  await page.waitForSelector('#globe canvas', { timeout: 30000 });
});

await check("Bucket: today's date idea is there", async () => {
  await page.click('.tabs:not(.phone) [data-tab=bucket]');
  must((await page.locator('#idea-text').innerText()).trim().length > 15, 'no idea shown');
});

await check('admin page offers the login (the vault is published)', async () => {
  await page.goto(BASE + '/admin.html');
  await page.waitForSelector('#v-login:not([hidden])');
});

await check('big files are cached; letter data is always fresh', async () => {
  const media = await page.request.get(BASE + '/media/earth.mp4', { headers: { Range: 'bytes=0-15' } });
  must(media.ok(), 'earth.mp4 status ' + media.status());
  const data = await page.request.get(BASE + '/data/letters.sealed.json');
  must(data.ok(), 'letters.sealed.json status ' + data.status());
  if (!isLocal) {
    must(/max-age=\d+/.test(media.headers()['cache-control'] || ''), 'earth.mp4 is not cached');
    must(/no-cache/.test(data.headers()['cache-control'] || ''), 'letter data may be stale');
  }
});

await check('no JavaScript errors anywhere', async () => { must(!errors.length, errors.join(' | ')); });

await browser.close();
console.log(failed ? '\n' + failed + ' check(s) failed on ' + BASE : '\nall checks passed on ' + BASE);
process.exit(failed ? 1 : 0);
