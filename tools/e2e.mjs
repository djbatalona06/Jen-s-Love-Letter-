// End-to-end check in a real browser. Run: node tools/e2e.mjs
// It serves site/ locally and swaps in a TEST vault + TEST letters (made on the fly, never
// written to disk), so no real PIN or real letter is involved.
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createVault, sealLetters, pinForDay, dayIndex } from '../site/js/crypto.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = resolve('site');
const TZ = 'America/New_York';
const ADMIN_PIN = '482913';                     // test-only
const FAKE = '2026-12-05';                      // "today" in the test
const today = dayIndex(new Date(FAKE + 'T17:00:00Z'), TZ);
const OUT = process.env.SHOTS || '/tmp/ob-shots';
mkdirSync(OUT, { recursive: true });

const plain = Array.from({ length: 24 }, (_, i) => ({
  day: i + 1, title: 'Test title ' + (i + 1), quote: 'Test quote ' + (i + 1),
  body: ['SECRET BODY ' + (i + 1)], poem: ['test poem line']
}));
const { vault, S, K } = await createVault(ADMIN_PIN, 2000);
const sealed = await sealLetters({ S, K, plain, startDay: today - 2, count: 40, iter: 2000, tz: TZ, hello: 'My dearest Test,', signoff: 'Forever yours,\nTest' });
const todayPin = await pinForDay(S, today);
const wrongPin = String((Number(todayPin) + 1) % 10000).padStart(4, '0');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png' };
let serveFixtures = true;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/data/vault.json' && serveFixtures) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(vault)); }
  if (url.pathname === '/data/letters.sealed.json' && serveFixtures) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(sealed)); }
  // "No vault yet" must mean no vault, even though the real one is committed in site/data/.
  if (!serveFixtures && url.pathname.startsWith('/data/')) { res.statusCode = 404; return res.end('not found'); }
  const file = join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', MIME[extname(file)] || 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;

// SwiftShader gives headless Chromium WebGL, so the 3D globe can be tested too.
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const step = async (name, fn) => {
  try { await fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 12).join('\n     ')); }
};
const newPage = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport });
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com|tile\.openstreetmap\.org/, (r) => r.abort());   // offline-safe
  page.on('pageerror', (e) => { throw e; });
  return page;
};

await step('letters page: 5 ready, the rest locked, no secret text in the page or the files', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.waitForSelector('.env-card');
  assert.equal(await page.locator('.env-card.ready').count(), 5);
  assert.equal(await page.locator('.env-card.locked').count(), 19);
  assert.ok(!(await page.content()).includes('SECRET BODY'));
  assert.ok(!JSON.stringify(sealed).includes('SECRET BODY'));
  await page.screenshot({ path: OUT + '/desktop-letters.png', fullPage: false });
});

await step('a locked date shakes and does not ask for a PIN', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.env-card[data-day="6"]', { force: true });   // aria-disabled, but still tappable
  assert.equal(await page.locator('#d-gate[open]').count(), 0);
  assert.match(await page.locator('#toast').innerText(), /opens in 1 day/i);
});

await step('wrong PIN is refused, right PIN opens the letter', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.env-card[data-day="1"]');
  await page.fill('#gate-pin', wrongPin);
  await page.click('#gate-go');
  await page.waitForFunction(() => /does not open/.test(document.querySelector('#gate-msg').textContent));
  await page.fill('#gate-pin', todayPin);
  await page.click('#gate-go');
  await page.waitForSelector('#d-reveal[open]');
  await page.click('#rv-env');
  await page.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
  assert.match(await page.locator('#rv-sheet').innerText(), /SECRET BODY 1/);
  await page.screenshot({ path: OUT + '/desktop-letter-open.png' });
  await page.click('#d-reveal .rv-foot [data-act=close-dialog]');
  await page.click('.env-card[data-day="2"]');                       // key is remembered: no second PIN prompt
  await page.waitForSelector('#d-reveal[open]');
  assert.equal(await page.locator('#d-gate[open]').count(), 0);
  assert.equal(await page.locator('#counter').innerText(), '2 / 24 opened');
});

await step('five wrong PINs trigger the wait', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.env-card[data-day="1"]');
  for (let i = 0; i < 5; i++) { await page.fill('#gate-pin', wrongPin); await page.click('#gate-go'); await page.waitForTimeout(150); }
  await page.waitForFunction(() => /Too many tries/.test(document.querySelector('#gate-msg').textContent));
});

await step('admin: wrong PIN refused, right PIN shows the same rotating PIN, reader opens without a PIN', async () => {
  const page = await newPage();
  await page.goto(base + '/admin.html?date=' + FAKE);
  await page.fill('#login-pin', '000000');
  await page.click('#login-go');
  await page.waitForFunction(() => /not the admin PIN/.test(document.querySelector('#login-msg').textContent));
  await page.fill('#login-pin', ADMIN_PIN);
  await page.click('#login-go');
  await page.waitForSelector('#v-panel:not([hidden])');
  await page.waitForFunction(() => /^\d{4}$/.test(document.querySelector('#todayPin').textContent));
  assert.equal(await page.locator('#todayPin').innerText(), todayPin);
  await page.screenshot({ path: OUT + '/desktop-admin.png' });
  await page.click('#openReader');
  await page.waitForSelector('.env-card');
  await page.goto(base + '/?date=' + FAKE);                            // same tab session keeps the admin key
  await page.click('.env-card[data-day="3"]');
  await page.waitForSelector('#d-reveal[open]');
  assert.equal(await page.locator('#d-gate[open]').count(), 0);
});

await step('first run: with no vault the admin page offers the setup form', async () => {
  serveFixtures = false;
  const page = await newPage();
  try {
    await page.goto(base + '/admin.html');
    await page.waitForSelector('#v-setup:not([hidden])');
    await page.fill('#setup-pin', '123456');
    await page.fill('#setup-pin2', '654321');
    await page.click('#setup-form button');
    assert.match(await page.locator('#setup-msg').innerText(), /do not match/);
  } finally { serveFixtures = true; }             // never leave the test vault switched off
});

await step('admin seals a letters file and the download opens with a fresh PIN', async () => {
  const page = await newPage();
  await page.goto(base + '/admin.html?date=' + FAKE);
  await page.fill('#login-pin', ADMIN_PIN);
  await page.click('#login-go');
  await page.waitForSelector('#v-panel:not([hidden])');
  const tmp = '/tmp/ob-plain-test.json';
  (await import('node:fs')).writeFileSync(tmp, JSON.stringify(plain.slice(0, 3)));
  await page.setInputFiles('#plainFile', tmp);
  await page.fill('#sealDays', '30');
  await page.click('#sealGo');
  await page.waitForSelector('#sealOut:not([hidden])', { timeout: 120000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dlSealed')]);
  const out = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  assert.equal(out.letters.length, 3);
  assert.equal(out.count, 30);
  assert.ok(!JSON.stringify(out).includes('SECRET BODY'));
});

await step('writing a letter needs the PIN, is stored locked, and opens again with the PIN', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('[data-act=new-letter]');
  await page.fill('#gate-pin', todayPin);
  await page.click('#gate-go');
  await page.waitForSelector('#d-letter[open]');
  await page.fill('#letter-form [name=title]', 'Our own');
  await page.fill('#letter-form [name=body]', 'PRIVATE OWN WORDS');
  await page.click('#letter-form button[type=submit]');
  await page.waitForSelector('#ownList .env-card.ready');
  await page.waitForTimeout(500);                                      // the save is debounced
  const stored = await page.evaluate(async () => {
    const db = await new Promise((res) => { const r = indexedDB.open('love-letter-book', 1); r.onsuccess = () => res(r.result); });
    return new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get('book'); q.onsuccess = () => res(JSON.stringify(q.result)); });
  });
  assert.ok(!stored.includes('PRIVATE OWN WORDS'), 'letter text must not be stored in plain text');
  await page.reload();
  await page.waitForSelector('#ownList .env-card.ready');
  await page.click('#ownList .env-card');
  await page.fill('#gate-pin', todayPin);                              // reload dropped the key
  await page.click('#gate-go');
  await page.waitForSelector('#d-reveal[open]');
  await page.click('#rv-env');
  await page.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
  assert.match(await page.locator('#rv-sheet').innerText(), /PRIVATE OWN WORDS/);
});

await step('bucket, goal, pin and country still work', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.tabs:not(.phone) [data-tab=bucket]');
  await page.fill('#bucket-form [name=text]', 'Picnic at dusk');
  await page.click('#bucket-form button[type=submit]');
  await page.waitForSelector('#bucketList .item');
  await page.click('.tabs:not(.phone) [data-tab=us]');
  await page.fill('#goal-form [name=name]', 'Passed TEAS');
  await page.click('#goal-form button[type=submit]');
  await page.waitForSelector('#goalList .item');
  await page.click('.tabs:not(.phone) [data-tab=map]');
  await page.click('[data-act=map-tab][data-tab=countries]');
  await page.check('input[data-name="Japan"]');
  assert.match(await page.locator('#countryCount').innerText(), /^1 of 195/);
  await page.click('[data-act=map-tab][data-tab=places]');
  await page.waitForSelector('#map.leaflet-container');
  await page.locator('#map').click({ position: { x: 400, y: 200 } });
  await page.fill('#place-form [name=title]', 'First dinner');
  await page.selectOption('#place-form [name=cat]', 'trip');
  await page.fill('#place-form [name=note]', 'The tiny place with the red door');
  await page.click('#place-form button[type=submit]');
  await page.waitForSelector('#pinList .pin-row');
  await page.waitForSelector('#map path.leaflet-interactive[fill="#4F8FC0"]');          // a blue "Trip" pin
  assert.match(await page.locator('#legend [data-cat=trip]').innerText(), /Trip\s*1/);
  await page.screenshot({ path: OUT + '/desktop-map.png' });

  // change the note and the color from the pin's own page
  await page.click('#pinList .pin-row');
  await page.selectOption('#pv-form [name=cat]', 'first');
  await page.fill('#pv-form [name=note]', 'Changed my mind: it was the green door');
  await page.click('#pv-form button[type=submit]');
  await page.waitForSelector('#map path.leaflet-interactive[fill="#D9A62E"]');          // now a gold "A first" pin
  assert.match(await page.locator('#pinList').innerText(), /green door/);

  // the legend hides and shows a color
  await page.click('#legend [data-cat=first]');
  assert.equal(await page.locator('#map path.leaflet-interactive').count(), 0);
  await page.click('#legend [data-cat=first]');
  assert.equal(await page.locator('#map path.leaflet-interactive').count(), 1);

  // the spinning Earth video and the 3D globe
  assert.equal(await page.locator('video#earth[poster="media/earth-poster.jpg"]').count(), 1);
  await page.click('[data-act=map-view][data-view=globe]');
  await page.waitForSelector('#globe canvas', { timeout: 20000 });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('#globe').isVisible(), true);
  await page.screenshot({ path: OUT + '/desktop-globe.png' });
  await page.click('[data-act=map-view][data-view=flat]');
  assert.equal(await page.locator('#map').isVisible(), true);
});

await step('a new date idea every day, the same on every device, and it saves to the bucket', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=2026-12-05');
  await page.click('.tabs:not(.phone) [data-tab=bucket]');
  const a = await page.locator('#idea-text').innerText();
  assert.ok(a.length > 20);
  await page.click('#idea-save');
  await page.waitForSelector('#idea-save:disabled');
  assert.match(await page.locator('#bucketList').innerText(), new RegExp(a.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  await page.screenshot({ path: OUT + '/desktop-bucket.png' });
  const other = await newPage();
  await other.goto(base + '/?date=2026-12-05');
  assert.equal(await other.locator('#idea-text').innerText(), a);                       // same day, same idea
  await other.goto(base + '/?date=2026-12-06');
  assert.notEqual(await other.locator('#idea-text').innerText(), a);                    // next day, new idea
});

await step('festive cards: many colors and shapes, each with a little topper', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.waitForSelector('.env-card.fest');
  assert.equal(await page.locator('#grid .env-card.fest .topper svg').count(), 24);
  const looks = await page.$$eval('#grid .fest', (els) => ({
    colors: new Set(els.map((e) => [...e.classList].find((c) => c.startsWith('x-')))).size,
    shapes: new Set(els.map((e) => [...e.classList].find((c) => c.startsWith('s-')))).size,
    sizes: new Set(els.map((e) => e.getBoundingClientRect().width.toFixed(0))).size
  }));
  assert.ok(looks.colors >= 6, 'colors ' + looks.colors);
  assert.ok(looks.shapes >= 5, 'shapes ' + looks.shapes);
  assert.ok(looks.sizes >= 2, 'sizes ' + looks.sizes);
  await page.screenshot({ path: OUT + '/desktop-letters-full.png', fullPage: true });
});

await step('admin opens any letter before its December day; "Lock again" brings the date lock back', async () => {
  const page = await newPage();
  await page.goto(base + '/admin.html?date=' + FAKE);
  await page.fill('#login-pin', ADMIN_PIN);
  await page.click('#login-go');
  await page.waitForSelector('#v-panel:not([hidden])');
  await page.goto(base + '/?date=' + FAKE);                            // Dec 5: letter 24 is weeks away
  await page.waitForSelector('#adminBanner:not([hidden])');
  assert.equal(await page.locator('.env-card.locked').count(), 0);
  await page.click('.env-card[data-day="24"]');
  await page.waitForSelector('#d-reveal[open]');
  assert.equal(await page.locator('#d-gate[open]').count(), 0);
  await page.click('#rv-env');
  await page.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
  assert.match(await page.locator('#rv-sheet').innerText(), /SECRET BODY 24/);
  await page.click('#d-reveal .rv-foot [data-act=close-dialog]');
  assert.equal(await page.locator('#counter').innerText(), '0 / 24 opened');            // an admin peek is not "read"
  await page.click('#lockBtn');
  await page.waitForSelector('#adminBanner[hidden]', { state: 'attached' });
  assert.equal(await page.locator('.env-card.locked').count(), 19);
});

await step('phone 390px: no sideways scroll, bottom tab bar, one column', async () => {
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(base + '/?date=' + FAKE);
  await page.waitForSelector('.env-card');
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    tabs: getComputedStyle(document.querySelector('.tabs.phone')).position,
    top: getComputedStyle(document.querySelector('.tabs:not(.phone)')).display,
    cols: getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length
  }));
  assert.equal(m.sw, m.cw);
  assert.equal(m.tabs, 'fixed');
  assert.equal(m.top, 'none');
  assert.equal(m.cols, 1);
  await page.screenshot({ path: OUT + '/phone-letters.png' });
  await page.goto(base + '/admin.html?date=' + FAKE);
  await page.waitForSelector('#v-login:not([hidden])');
  const aw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(aw, 0);
});

await browser.close();
server.close();
console.log(failed ? '\n' + failed + ' step(s) failed' : '\nall steps passed; screenshots in ' + OUT);
process.exit(failed ? 1 : 0);
