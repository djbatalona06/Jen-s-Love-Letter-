// End-to-end check in a real browser. Run: npm run e2e   (GitHub runs it on every pull request)
//
// What each promise is proved by (step names below):
//   djbatalona06/Jen-s-Love-Letter- PR #10
//     admin remembered in a new tab ........ "admin stays remembered in a NEW tab"
//     admin opens any letter early .......... "admin opens any letter before its December day"
//     globe first ........................... "phone 390px" (globe tap) and "the Earth"
//     two-phone sync ........................ "two phones stay in sync"
//     card looks ............................ "card looks" and "festive cards"
//     letter edit ........................... "Letter studio" (replaced the old editor)
//   djbatalona06/Jen-s-Love-Letter- PR #11
//     installable app, opens offline ........ "installable app"
//     realistic Earth, hand-off to the map,
//     NASA map looks ........................ "the Earth"  (real NASA tiles: tools/check-live.mjs)
//     Letter studio: live preview, publish,
//     any date, back to the original ........ "Letter studio"
//     sync on boot, before the PIN .......... "Letter studio" (Jen's phone reloads locked)
//
// It serves site/ locally and swaps in a TEST vault + TEST letters (made on the fly, never
// written to disk), so no real PIN or real letter is involved. /api/sync runs the real sync
// rules (worker/sync-core.js) on a pretend in-memory database.
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createVault, sealLetters, pinForDay, dayIndex, readLetter } from '../site/js/crypto.js';
import { handleSync, memoryStore } from '../worker/sync-core.js';

import { chromium } from './need-playwright.mjs';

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

const MIME = { '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png' };
let serveFixtures = true;
let serverDown = false;                             // true = like having no internet at all
let vaultStatus = 0;                                // e.g. 503 = the vault file fails to load (a server hiccup)
const syncStore = memoryStore();
const server = http.createServer(async (req, res) => {
  if (serverDown) { req.socket.destroy(); return; }
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/sync') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await handleSync(new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), syncStore);
    res.statusCode = r.status;
    res.setHeader('content-type', 'application/json');
    return res.end(await r.text());
  }
  if (url.pathname === '/data/vault.json' && vaultStatus) { res.statusCode = vaultStatus; return res.end('server trouble'); }
  if (url.pathname === '/data/vault.json' && serveFixtures) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(vault)); }
  if (url.pathname === '/data/letters.sealed.json' && serveFixtures) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(sealed)); }
  // "No vault yet" must mean no vault, even though the real one is committed in site/data/.
  if (!serveFixtures && url.pathname.startsWith('/data/') && !url.pathname.endsWith('decor.json')) { res.statusCode = 404; return res.end('not found'); }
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
let contexts = [];                                  // closed after each step, so old globes stop spinning
const step = async (name, fn) => {
  if (process.env.ONLY && !process.env.ONLY.split("|").some((w) => name.includes(w))) return;   // ONLY="words|other words" runs only those steps
  try { await fn(); console.log('ok   ' + name); }
  catch (e) {
    failed++;
    console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 12).join('\n     '));
    await explain();
  }
  finally { await Promise.all(contexts.map((c) => c.close().catch(() => {}))); contexts = []; }
};
// After a failure: what each open page looked like, printed in the log (GitHub may have no room
// to keep screenshots, and a log line is enough to see what went wrong).
async function explain() {
  for (const c of contexts) {
    for (const p of c.pages()) {
      const s = await p.evaluate(() => {
        const q = (sel) => document.querySelector(sel);
        return {
          url: location.pathname + location.search,
          dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id),
          envelope: q('#rv-env') ? { hidden: q('#rv-env').hidden, opening: q('#rv-env').dataset.opening || null } : null,
          letterHidden: q('#rv-sheet') ? q('#rv-sheet').hidden : null,
          toast: q('#toast') ? q('#toast').textContent : null,
          lock: q('#lockStatus') ? q('#lockStatus').textContent : null,
          offlineHelper: !!(navigator.serviceWorker && navigator.serviceWorker.controller)
        };
      }).catch((x) => ({ error: String(x.message).slice(0, 120) }));
      console.log('     page: ' + JSON.stringify(s));
    }
  }
}

const newPage = async (viewport = { width: 1280, height: 900 }, ctx = null) => {
  ctx = ctx || await browser.newContext({ viewport });
  if (!contexts.includes(ctx)) contexts.push(ctx);
  ctx.setDefaultTimeout(8000);
  // offline-safe. On the context, so requests the service worker makes are caught too.
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|tile\.openstreetmap\.org|tiles\.maps\.eox\.at|gibs\.earthdata\.nasa\.gov/, (r) => r.abort());
  const page = await ctx.newPage();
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

await step('a server hiccup on the vault file never offers to make a NEW vault; Try again recovers', async () => {
  vaultStatus = 503;
  const page = await newPage();
  try {
    await page.goto(base + '/admin.html');
    await page.waitForSelector('#v-error:not([hidden])');
    assert.ok(await page.locator('#v-setup').isHidden(), 'the setup form was offered during a server hiccup');
    assert.ok(await page.locator('#v-login').isHidden());
  } finally { vaultStatus = 0; }                   // the server is fine again
  await page.click('#retry-vault');
  await page.waitForSelector('#v-login:not([hidden])');
  assert.ok(await page.locator('#v-error').isHidden());
});

await step('admin: the PIN on screen follows midnight, even when the tab slept through it', async () => {
  const page = await newPage();
  const evening = new Date('2026-12-05T04:59:20Z');            // 23:59:20 on 4 Dec in New York
  await page.clock.install({ time: evening });
  await page.goto(base + '/admin.html');
  await page.fill('#login-pin', ADMIN_PIN);
  await page.click('#login-go');
  await page.waitForSelector('#v-panel:not([hidden])');
  const d = dayIndex(evening, TZ);
  await page.waitForFunction((p) => document.querySelector('#todayPin').textContent === p, await pinForDay(S, d));
  // Background tabs get their timers late. Freeze, then jump past midnight: the timers run once, late.
  await page.clock.pauseAt(new Date('2026-12-05T04:59:40Z'));
  await page.clock.fastForward(60000);
  await page.waitForFunction((p) => document.querySelector('#todayPin').textContent === p, await pinForDay(S, d + 1));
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

await step('bucket, pin and country still work; the Us page is gone', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.tabs:not(.phone) [data-tab=bucket]');
  await page.fill('#bucket-form [name=text]', 'Picnic at dusk');
  await page.click('#bucket-form button[type=submit]');
  await page.waitForSelector('#bucketList .item');
  assert.equal(await page.locator('[data-tab=us], #tab-us, #goal-form, [data-act=export]').count(), 0);
  await page.click('.tabs:not(.phone) [data-tab=map]');
  await page.waitForSelector('#globe canvas', { timeout: 20000 });                         // the globe comes first
  assert.equal(await page.locator('#map').isVisible(), false);
  await page.click('[data-act=map-tab][data-tab=countries]');
  await page.check('input[data-name="Japan"]');
  assert.match(await page.locator('#countryCount').innerText(), /^1 of 195/);
  await page.click('[data-act=map-tab][data-tab=places]');
  await page.click('[data-act=map-view][data-view=flat]');
  await page.waitForSelector('#map.leaflet-container');
  assert.equal(await page.locator('#baseSeg').isVisible(), true);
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

  // satellite pictures, with their credit, and back to the street map
  await page.click('[data-act=map-base][data-base=satellite]');
  await page.waitForSelector('#map img.leaflet-tile[src*="tiles.maps.eox.at"]', { state: 'attached' });
  assert.match(await page.locator('.leaflet-control-attribution').innerText(), /Sentinel-2 cloudless/);
  await page.click('[data-act=map-base][data-base=street]');
  await page.waitForSelector('#map img.leaflet-tile[src*="openstreetmap"]', { state: 'attached' });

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

await step('admin stays remembered in a NEW tab: the admin PIN opens a date-locked letter', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adminTab = await newPage(undefined, ctx);
  await adminTab.goto(base + '/admin.html?date=' + FAKE);
  await adminTab.fill('#login-pin', ADMIN_PIN);
  await adminTab.click('#login-go');
  await adminTab.waitForSelector('#v-panel:not([hidden])');
  const stored = await adminTab.evaluate(() => localStorage.getItem('ob-admin-box'));
  assert.ok(stored && !stored.includes(ADMIN_PIN), 'the admin PIN itself must never be stored');
  const tab = await newPage(undefined, ctx);                          // a new tab: no session key
  await tab.goto(base + '/?date=' + FAKE);
  await tab.waitForSelector('.env-card');
  assert.equal(await tab.locator('#adminBanner').isVisible(), false);
  await tab.click('.env-card[data-day="20"]', { force: true });
  await tab.waitForSelector('#d-gate[open]');
  await tab.fill('#gate-pin', ADMIN_PIN);
  await tab.click('#gate-go');
  await tab.waitForSelector('#d-reveal[open]');
  await tab.click('#rv-env');
  await tab.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
  assert.match(await tab.locator('#rv-sheet').innerText(), /SECRET BODY 20/);
  await tab.click('#d-reveal .rv-foot [data-act=close-dialog]');
  assert.equal(await tab.locator('#adminBanner').isVisible(), true);
  assert.equal(await tab.locator('.env-card.locked').count(), 0);
  assert.equal(await tab.locator('#counter').innerText(), '0 / 24 opened');           // a peek is not "read"
  await tab.click('#lockBtn');
  assert.equal(await tab.locator('.env-card.locked').count(), 19);
});

await step('Letter studio: the preview follows the typing, Publish reaches Jen with no deploy, even while her book is locked', async () => {
  const admin = await newPage();
  admin.on('dialog', (d) => d.accept());
  await admin.goto(base + '/admin.html?date=' + FAKE);
  await admin.fill('#login-pin', ADMIN_PIN);
  await admin.click('#login-go');
  await admin.waitForSelector('#st-body:not([hidden])');
  // every letter can be edited, even one 15 days away
  await admin.selectOption('#ed-day', '20');
  assert.equal(await admin.inputValue('#ed-body'), 'SECRET BODY 20');
  assert.match(await admin.locator('#ed-day option:checked').innerText(), /opens Dec 20, in 15 days/);
  // live preview: card, then the opened letter, change while typing
  await admin.fill('#ed-title', 'Live title');
  await admin.waitForFunction(() => document.querySelector('#lk-preview h3').textContent === 'Live title');
  assert.match(await admin.locator('#lk-preview .env-card').getAttribute('class'), /locked/);   // as Jen on Dec 5
  await admin.click('[data-pv=letter]');
  await admin.fill('#ed-body', 'FIRST LIVE\n\nSECOND LIVE');
  await admin.waitForFunction(() => /FIRST LIVE[\s\S]*SECOND LIVE/.test(document.querySelector('#pv-sheet').textContent));
  await admin.click('[data-pv=card]');
  await admin.selectOption('#lk-shape', 'gingerbread-house');
  await admin.waitForFunction(() => /s-gingerbread-house/.test(document.querySelector('#lk-preview .env-card').className));
  await admin.selectOption('#st-when', '20');
  await admin.waitForFunction(() => /\bready\b/.test(document.querySelector('#lk-preview .env-card').className));
  assert.match(await admin.locator('#st-badge').innerText(), /Not published/);
  // publishing asks for a link first
  await admin.click('#st-publish');
  await admin.waitForSelector('#st-link:not([hidden])');
  await admin.click('#st-link-new');
  const code = (await admin.locator('#st-linked').innerText()).match(/[0-9A-Z]{4}(-[0-9A-Z]{4}){3}/)[0];
  await admin.click('#st-publish');
  await admin.waitForFunction(() => /Published/.test(document.querySelector('#ed-msg').textContent));
  await admin.selectOption('#ed-day', '3');
  await admin.fill('#ed-body', 'DEC THREE EDITED');
  await admin.click('#st-publish');
  await admin.waitForFunction(() => /Published/.test(document.querySelector('#ed-msg').textContent));
  await admin.screenshot({ path: OUT + '/desktop-studio.png', fullPage: true });
  assert.ok(!/LIVE|EDITED|Live title/.test(JSON.stringify(syncStore.dump())), 'plain text on the server');

  // Jen's phone: link, unlock once, and the edits are there
  const jen = await newPage({ width: 390, height: 844 });
  await jen.goto(base + '/?date=' + FAKE);
  await jen.click('#syncStatus');
  await jen.fill('#sync-input', code);
  await jen.click('#sync-form button[type=submit]');
  await jen.click('#d-sync [data-act=close-dialog]');
  await jen.click('.env-card[data-day="1"]');
  await jen.fill('#gate-pin', todayPin);
  await jen.click('#gate-go');
  await jen.waitForSelector('#d-reveal[open]');
  await jen.click('#d-reveal .rv-close');
  await jen.waitForFunction(() => document.querySelector('.env-card[data-day="20"] h3').textContent === 'Live title', null, { timeout: 15000 });
  assert.match(await jen.locator('.env-card[data-day="20"]').getAttribute('class'), /s-gingerbread-house/);
  assert.match(await jen.locator('.env-card[data-day="20"]').getAttribute('class'), /locked/);   // the date lock still holds
  await jen.click('.env-card[data-day="3"]');
  await jen.waitForSelector('#d-reveal[open]');
  await jen.click('#rv-env');
  await jen.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
  assert.match(await jen.locator('#rv-sheet').innerText(), /DEC THREE EDITED/);
  await jen.click('#d-reveal .rv-close');

  // boot sync: Jen's phone opens again, LOCKED, and still picks up a change from the admin
  await jen.reload();
  await jen.waitForSelector('.env-card[data-day="20"]');
  assert.equal(await jen.locator('#lockStatus').innerText(), 'Locked');
  assert.doesNotMatch(await jen.locator('#syncStatus').innerText(), /waits for the PIN/);
  await admin.selectOption('#ed-day', '20');
  await admin.click('#st-original');
  await admin.waitForFunction(() => /original/i.test(document.querySelector('#st-badge').textContent));
  for (let i = 0; i < 15 && await jen.locator('.env-card[data-day="20"] h3').innerText() !== 'Test title 20'; i++) {
    await jen.evaluate(() => window.dispatchEvent(new Event('focus')));
    await jen.waitForTimeout(700);
  }
  assert.equal(await jen.locator('.env-card[data-day="20"] h3').innerText(), 'Test title 20');

  // "make it permanent": the files carry the published edits, and only those letters change
  const [dl] = await Promise.all([admin.waitForEvent('download'), admin.click('#st-dl-sealed')]);
  const out = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  assert.deepEqual(out.wraps, sealed.wraps);
  assert.deepEqual(out.letters[0], sealed.letters[0]);
  assert.deepEqual(out.letters[19], sealed.letters[19]);                                // back to the original
  assert.deepEqual((await readLetter(K, out.letters[2])).body, ['DEC THREE EDITED']);
  assert.ok(!JSON.stringify(out).includes('EDITED'));
  const [dl2] = await Promise.all([admin.waitForEvent('download'), admin.click('#st-dl-decor')]);
  const looks = JSON.parse(readFileSync(await dl2.path(), 'utf8'));
  assert.equal(looks[7].topper, 'santa-hat');                                           // decor.json kept
});

await step('card looks: decor.json puts a Santa hat on a gingerbread house for day 7', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.waitForSelector('.env-card[data-day="7"]');
  const card = page.locator('.env-card[data-day="7"]');
  assert.match(await card.getAttribute('class'), /s-gingerbread-house/);
  assert.match(await card.getAttribute('class'), /e-snow/);
  assert.equal(await card.locator('.topper').getAttribute('data-topper'), 'santa-hat');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: OUT + '/desktop-decor.png' });
});

// Wait until the pretend server holds at least n items (sync runs a moment after each change).
// Counted from `held0`, what the server held before the step began (earlier steps sync too).
let held0 = 0;
async function serverHolds(n) {
  n += held0;
  for (let i = 0; i < 100 && syncStore.dump().length < n; i++) await new Promise((r) => setTimeout(r, 200));
  assert.ok(syncStore.dump().length >= n, 'the server holds ' + syncStore.dump().length + ' items, wanted ' + n);
}

await step('two phones stay in sync: a pin and an opened letter travel, scrambled on the server', async () => {
  held0 = syncStore.dump().length;
  const a = await newPage({ width: 390, height: 844 });
  await a.goto(base + '/?date=' + FAKE);
  await a.click('#syncStatus');
  await a.click('[data-act=sync-make]');
  const code = (await a.locator('#sync-code').innerText()).trim();
  assert.match(code, /^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  await a.click('#d-sync [data-act=close-dialog]');
  await a.click('.env-card[data-day="1"]');
  await a.fill('#gate-pin', todayPin);
  await a.click('#gate-go');
  await a.waitForSelector('#d-reveal[open]');
  await a.click('#d-reveal .rv-close');
  await a.click('.tabs.phone [data-tab=map]');
  await a.click('[data-act=map-view][data-view=flat]');
  await a.waitForSelector('#map.leaflet-container');
  await a.locator('#map').click({ position: { x: 180, y: 160 } });
  await a.fill('#place-form [name=title]', 'SYNCED PLACE');
  await a.fill('#place-form [name=note]', 'from phone A');
  await a.click('#place-form button[type=submit]');
  await serverHolds(2);                                               // phone A's opened letter + pin are up

  const b = await newPage({ width: 390, height: 844 });
  await b.goto(base + '/?date=' + FAKE);
  await b.click('#syncStatus');
  await b.fill('#sync-input', code.toLowerCase().replace(/-/g, ' '));   // forgiving typing
  await b.click('#sync-form button[type=submit]');
  await b.waitForSelector('#sync-on:not([hidden])');
  await b.click('#d-sync [data-act=close-dialog]');
  assert.match(await b.locator('#syncStatus').innerText(), /waits for the PIN/);
  await b.click('.env-card[data-day="2"]');
  await b.fill('#gate-pin', todayPin);
  await b.click('#gate-go');
  await b.waitForSelector('#d-reveal[open]');
  await b.click('#d-reveal .rv-close');
  await b.waitForFunction(() => document.querySelector('#counter').textContent === '2 / 24 opened', null, { timeout: 15000 });
  await b.click('.tabs.phone [data-tab=map]');
  await b.waitForSelector('#pinList .pin-row');
  assert.match(await b.locator('#pinList').innerText(), /SYNCED PLACE/);
  assert.match(await b.locator('#pinList').innerText(), /from phone A/);
  await b.screenshot({ path: OUT + '/phone-synced.png', timeout: 30000 });

  // and back: phone A learns that letter 2 was opened on phone B
  await serverHolds(3);                                               // + phone B's opened letter
  const countA = () => a.evaluate(() => document.querySelector('#counter').textContent);
  for (let i = 0; i < 20 && await countA() !== '2 / 24 opened'; i++) {
    await a.evaluate(() => window.dispatchEvent(new Event('focus')));  // coming back to the page syncs
    await a.waitForTimeout(800);
  }
  assert.equal(await countA(), '2 / 24 opened');

  // nothing readable on the server
  const dump = JSON.stringify(syncStore.dump());
  assert.ok(dump.length > 1000, 'the server holds nothing');
  assert.ok(!/SYNCED PLACE|from phone A|day-2|DEC THREE|Live title/.test(dump), 'plain text on the server');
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
  let page = await newPage({ width: 390, height: 844 });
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
  await page.fill('#login-pin', ADMIN_PIN);
  await page.click('#login-go');
  await page.waitForSelector('#st-body:not([hidden])');
  const aw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(aw, 0, 'admin page scrolls sideways');
  await page.screenshot({ path: OUT + '/phone-admin.png', fullPage: true });

  // the globe on a touch-screen phone: it draws, and a finger tap on the Earth opens "Pin a place"
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page = await newPage(undefined, touch);
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.tabs.phone [data-tab=map]');
  await page.waitForSelector('#globe canvas', { timeout: 20000 });
  await page.locator('#globe').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));                 // clear of the bottom tab bar
  await page.waitForTimeout(2500);
  const box = await page.locator('#globe').boundingBox();
  assert.ok(box.width > 300 && box.height > 300, 'globe too small');
  // A real finger stays down for about a tenth of a second; the globe needs a frame in between
  // to see what is under it. (Playwright's tap() lifts in the same instant.)
  const cdp = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (let i = 0; i < 3 && !(await page.locator('#d-place[open]').count()); i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(1000);
  }
  await page.waitForSelector('#d-place[open]', { timeout: 8000 });
  assert.notEqual(await page.inputValue('#place-form [name=lat]'), '');
  const mw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(mw, 0, 'map tab scrolls sideways');
  await page.screenshot({ path: OUT + '/phone-globe-pin.png', timeout: 30000 });
});

await step('installable app: manifest, service worker, and the book opens with NO internet', async () => {
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(base + '/?date=' + FAKE);
  const m = await page.evaluate(() => fetch('manifest.webmanifest').then((r) => r.json()));
  assert.equal(m.display, 'standalone');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  serverDown = true;
  try {
    await page.reload();
    await page.waitForSelector('.env-card', { timeout: 15000 });
    assert.equal(await page.locator('.env-card').count(), 24);
    await page.click('.env-card[data-day="1"]');                       // letters still open with the PIN, offline
    await page.fill('#gate-pin', todayPin);
    await page.click('#gate-go');
    await page.waitForSelector('#d-reveal[open]');
    await page.click('#rv-env');
    await page.waitForSelector('#rv-sheet:not([hidden])', { timeout: 5000 });
    assert.match(await page.locator('#rv-sheet').innerText(), /SECRET BODY 1/);
    await page.screenshot({ path: OUT + '/phone-offline.png' });
  } finally { serverDown = false; }
});

await step('the Earth: realistic look, zooming in hands over to the flat map, and back to the globe', async () => {
  const page = await newPage();
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.tabs:not(.phone) [data-tab=map]');
  await page.waitForSelector('#globe canvas', { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('#globe').dataset.look, null, { timeout: 20000 });
  assert.equal(await page.locator('#globe').getAttribute('data-look'), 'realistic');
  await page.locator('#globe').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.locator('#globe').screenshot({ path: OUT + '/desktop-earth.png' });
  const box = await page.locator('#globe').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 60 && await page.locator('#map').isHidden(); i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(100); }
  await page.waitForSelector('#map.leaflet-container');
  assert.ok(await page.locator('#toGlobe').isVisible(), 'no way back to the globe');
  assert.equal(await page.locator('[data-act=map-base][data-base=satellite]').getAttribute('aria-pressed'), 'true');
  assert.ok(await page.evaluate(() => document.querySelectorAll('#map .leaflet-tile-container').length > 0));
  await page.click('[data-act=map-base][data-base=nasa]');
  await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')].some((i) => i.src.includes('gibs.earthdata.nasa.gov')));
  await page.click('#toGlobe');
  await page.waitForSelector('#globe:not([hidden])');
  assert.ok(await page.locator('#map').isHidden());
});

await step('the globe stops drawing when you leave the Map tab, even if it was still loading', async () => {
  const page = await newPage({ width: 390, height: 844 });
  // The globe library arrives late (a slow phone), after the person has already left the Map tab.
  await page.context().route('**/vendor/globe.gl.min.js', async (r) => { await new Promise((x) => setTimeout(x, 1500)); r.continue(); });
  await page.addInitScript(() => {
    window.__draws = 0;
    for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      for (const fn of ['drawElements', 'drawArrays']) {
        const orig = C.prototype[fn];
        C.prototype[fn] = function (...a) { window.__draws++; return orig.apply(this, a); };
      }
    }
  });
  await page.goto(base + '/?date=' + FAKE);
  await page.click('.tabs.phone [data-tab=map]');
  await page.click('.tabs.phone [data-tab=bucket]');                   // leave at once; the library is still on its way
  await page.waitForFunction(() => window.__draws === 0 && !!window.Globe, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);                                     // library has arrived by now
  const before = await page.evaluate(() => window.__draws);
  await page.waitForTimeout(2000);
  const drawn = (await page.evaluate(() => window.__draws)) - before;
  assert.equal(drawn, 0, 'the hidden globe kept drawing: ' + drawn + ' draw calls in 2 seconds');
  // and it wakes up again when the person comes back
  await page.click('.tabs.phone [data-tab=map]');
  await page.waitForFunction(() => window.__draws > 0, null, { timeout: 15000 });
});

await browser.close();
server.close();
console.log(failed ? '\n' + failed + ' step(s) failed' : '\nall steps passed; screenshots in ' + OUT);
process.exit(failed ? 1 : 0);
