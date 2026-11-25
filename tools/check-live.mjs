// Opens the REAL website in a robot browser and checks that everything works there:
// letters, the globe, the map (street, satellite and NASA tiles), the Earth video, today's idea,
// the installable app, the sync server, the admin page.
// First it checks that the live site is THIS commit: the files Cloudflare serves must be the
// same as the ones in site/. If not, the deploy did not happen (or not yet).
// Run: npm run check-live                      (the live site)
//      node tools/check-live.mjs [url]         (another copy, e.g. http://localhost:8080)
//      node tools/check-live.mjs --wait 600    (wait up to 600 s for Cloudflare to deploy; used by GitHub)
// Needs `npm install` once. It only reads the site; it never logs in or changes anything.
import { readFileSync } from 'node:fs';
import { chromium } from './need-playwright.mjs';

const args = process.argv.slice(2);
const w = args.indexOf('--wait');
const WAIT = w >= 0 ? Number(args[w + 1]) || 600 : 0;        // seconds to wait for a deploy
const urlArg = args.find((a, i) => !a.startsWith('--') && (w < 0 || i !== w + 1));
const BASE = (urlArg || 'https://jen-s-love-letter.batalona06.workers.dev').replace(/\/$/, '');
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

// Files Cloudflare serves exactly as they are in the repo (no HTML: a host may add to it).
const SAME = ['sw.js', 'manifest.webmanifest', 'js/app.js', 'js/globe.js', 'js/studio.js', 'js/sync.js', 'css/places.css', 'data/letters.sealed.json'];
const text = (buf) => buf.toString('utf8').replace(/\r\n/g, '\n');        // Windows line endings count as the same

async function differentFiles() {
  const out = [];
  for (const f of SAME) {
    const mine = text(readFileSync(new URL('../site/' + f, import.meta.url)));
    const r = await page.request.get(BASE + '/' + f + '?fresh=' + Date.now(), { headers: { 'cache-control': 'no-cache' } }).catch(() => null);
    if (!r || !r.ok()) { out.push(f + ' (' + (r ? r.status() : 'no answer') + ')'); continue; }
    if (text(await r.body()) !== mine) out.push(f);
  }
  return out;
}

await check('the live site is this commit (the newest build is deployed)', async () => {
  const until = Date.now() + WAIT * 1000;
  let diff = await differentFiles();
  while (diff.length && Date.now() < until) {
    console.log('     waiting for Cloudflare to deploy; still different: ' + diff.join(', '));
    await new Promise((r) => setTimeout(r, 30000));
    diff = await differentFiles();
  }
  must(!diff.length, 'the live site is NOT this commit. Different: ' + diff.join(', ') +
    '. Cloudflare did not deploy it (see README, "Deploy"), or you have changes not pushed yet.');
});

await check('home page loads with its safety headers', async () => {
  const r = await page.goto(BASE + '/');
  must(r.ok(), 'status ' + r.status());
  const h = r.headers();
  if (!isLocal) {
    must(h['x-content-type-options'] === 'nosniff', 'missing nosniff header');
    must(/noindex/.test(h['x-robots-tag'] || ''), 'missing noindex header');
  }
});

await check('this is the newest build (Map, idea card, sync; no Us tab)', async () => {
  const html = await page.content();
  ['id="idea-text"', 'id="globe"', 'id="earth"', 'id="syncStatus"', 'data-act="map-base"', 'rel="manifest"', 'id="toGlobe"'].forEach((k) =>
    must(html.includes(k), 'missing ' + k + ': Cloudflare is serving an OLD build (see README, "Deploy")'));
  must(!html.includes('data-tab="us"'), 'the Us tab is still there: Cloudflare is serving an OLD build');
  const js = await (await page.request.get(BASE + '/js/bucket.js')).text();
  must(js.includes('todaysIdea'), 'bucket.js is old');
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

await check('Map: the 3D globe comes first', async () => {
  await page.waitForSelector('#globe canvas', { timeout: 30000 });
  must(!(await page.isVisible('#map')), 'the flat map shows first');
});

await check('Map: Leaflet draws real street tiles, then satellite tiles', async () => {
  await page.click('[data-act=map-view][data-view=flat]');
  await page.waitForSelector('#map.leaflet-container');
  if (isLocal) {                                         // tiles come from the internet; just flip the toggle locally
    await page.click('[data-act=map-base][data-base=satellite]');
    await page.waitForSelector('#map img.leaflet-tile[src*="eox.at"]', { state: 'attached' });
    await page.click('[data-act=map-base][data-base=street]');
    return;
  }
  await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')]
    .some((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
  await page.click('[data-act=map-base][data-base=satellite]');
  await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')]
    .some((i) => /eox\.at/.test(i.src) && i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
  await page.click('[data-act=map-base][data-base=street]');
});

await check('Map: the three NASA map looks load (GIBS)', async () => {
  for (const b of ['nasa', 'night', 'today']) {
    await page.click('[data-act=map-base][data-base=' + b + ']');
    if (isLocal) { await page.waitForSelector('#map img.leaflet-tile[src*="gibs.earthdata.nasa.gov"]', { state: 'attached' }); continue; }
    await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')]
      .some((i) => /gibs\.earthdata/.test(i.src) && i.complete && i.naturalWidth > 0), null, { timeout: 30000 })
      .catch(() => { throw new Error('NASA "' + b + '" tiles did not load (see README, "NASA map looks")'); });
  }
  await page.click('[data-act=map-base][data-base=street]');
});

await check('Map: the color legend shows all 5 pin kinds', async () => {
  must(await page.locator('#legend .legend-chip').count() === 5, 'legend is not 5 chips');
});

await check('Map: back to the globe, and it has the realistic day-and-night look', async () => {
  await page.click('[data-act=map-view][data-view=globe]');
  must(await page.isVisible('#globe canvas'), 'globe did not come back');
  await page.waitForFunction(() => document.querySelector('#globe').dataset.look, null, { timeout: 30000 });
  must(await page.getAttribute('#globe', 'data-look') === 'realistic', 'the globe fell back to the plain look');
});

await check('installable app: manifest, icons and the offline helper (service worker)', async () => {
  const m = await (await page.request.get(BASE + '/manifest.webmanifest')).json();
  must(m.display === 'standalone', 'manifest is not standalone');
  for (const i of m.icons) must((await page.request.get(BASE + '/' + i.src)).ok(), 'missing icon ' + i.src);
  must(await page.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active)), 'no service worker');
  const sw = await page.request.get(BASE + '/sw.js');
  must(sw.ok(), 'sw.js status ' + sw.status());
  if (!isLocal) must(/no-cache/.test(sw.headers()['cache-control'] || ''), 'sw.js may be cached: updates would be slow');
});

await check("Bucket: today's date idea is there", async () => {
  await page.click('.tabs:not(.phone) [data-tab=bucket]');
  must((await page.locator('#idea-text').innerText()).trim().length > 15, 'no idea shown');
});

await check('the sync server answers (and refuses a request with no link code)', async () => {
  const r = await page.request.post(BASE + '/api/sync', { data: {} });
  must(r.status() === 401, 'expected 401, got ' + r.status() + (r.status() === 404 ? ': the Worker or its route is missing' : ''));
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
