// Fast checks of the site's pieces, no browser needed. Run with: node --test tools/test-*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';

// clock.js reads the page address when it loads, so give Node a pretend one.
globalThis.location = new URL('https://example.test/');

const { IDEAS, todaysIdea } = await import('../site/js/ideas.js');
const { dayIndex } = await import('../site/js/crypto.js');
const { decorFor, topperSVG, themeFor } = await import('../site/js/decor.js');
const { PIN_CATS, catOf, colorOf } = await import('../site/js/pincats.js');
const { sanitize } = await import('../site/js/store.js');

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const TZ = 'America/New_York';

/* ---------- daily date ideas ---------- */

test('there are 365 date ideas, all different, none empty', () => {
  assert.equal(IDEAS.length, 365);
  assert.equal(new Set(IDEAS).size, 365);
  IDEAS.forEach((t) => assert.ok(t.trim().length > 15, 'too short: ' + t));
});

test("today's idea is picked by the date, so both phones agree", () => {
  assert.equal(todaysIdea(), IDEAS[dayIndex(new Date(), TZ) % IDEAS.length]);
});

test('a whole year of days shows every idea exactly once', () => {
  const start = dayIndex(new Date('2026-12-01T17:00:00Z'), TZ);
  const seen = new Set();
  for (let d = start; d < start + 365; d++) seen.add(IDEAS[d % IDEAS.length]);
  assert.equal(seen.size, 365);
});

/* ---------- festive letter cards ---------- */

test('every one of the 24 letters has a look, and every look exists in the CSS', () => {
  const css = read('site/css/letters.css'), tokens = read('site/css/tokens.css');
  for (let day = 1; day <= 24; day++) {
    const d = decorFor(day);
    assert.ok(css.includes('.x-' + d.color + ' '), 'day ' + day + ': no CSS for color ' + d.color);
    assert.ok(tokens.includes('--x-' + d.color + '-bg'), 'day ' + day + ': no color token ' + d.color);
    assert.ok(tokens.includes('--x-' + d.color + '-tint'), 'day ' + day + ': no envelope tint ' + d.color);
    assert.ok(css.includes('.s-' + d.shape + ' '), 'day ' + day + ': no CSS for shape ' + d.shape);
    assert.ok(css.includes('.p-' + d.pos + ' '), 'day ' + day + ': no CSS for spot ' + d.pos);
    if (d.size) assert.ok(css.includes('.z-' + d.size), 'day ' + day + ': no CSS for size ' + d.size);
    assert.ok(Math.abs(d.tilt) <= 3, 'day ' + day + ': tilt too big');
    assert.match(themeFor(day).seal, /^var\(--x-/);
  }
});

test('every topper the letters use is a real drawing', () => {
  const used = new Set(Array.from({ length: 24 }, (_, i) => decorFor(i + 1).topper));
  const fallback = topperSVG('no-such-topper');
  used.forEach((name) => {
    const svg = topperSVG(name);
    assert.match(svg, /^<svg[^>]+viewBox="0 0 64 64"[\s\S]*<\/svg>$/);
    if (name !== 'star') assert.notEqual(svg, fallback, name + ' is missing and fell back to the star');
  });
  assert.ok(used.size >= 12, 'only ' + used.size + ' different toppers');
});

test('the cards are not all the same', () => {
  const all = Array.from({ length: 24 }, (_, i) => decorFor(i + 1));
  assert.ok(new Set(all.map((d) => d.color)).size >= 6);
  assert.ok(new Set(all.map((d) => d.shape)).size >= 5);
  assert.ok(new Set(all.map((d) => d.size)).size >= 3);
});

/* ---------- pin colors ---------- */

test('pin colors: every kind has a label and a real color; unknown kinds fall back to Date night', () => {
  Object.values(PIN_CATS).forEach((c) => { assert.ok(c.label); assert.match(c.color, /^#[0-9A-Fa-f]{6}$/); });
  assert.equal(catOf({ cat: 'trip' }), 'trip');
  assert.equal(catOf({}), 'date');
  assert.equal(catOf({ cat: 'nope' }), 'date');
  assert.equal(colorOf({ cat: 'first' }), PIN_CATS.first.color);
});

test('saved data keeps good pin colors and drops broken ones', () => {
  const out = sanitize({ pins: [
    { id: 'a', cat: 'home', lat: 1, lng: 2 },
    { id: 'b', cat: '<script>', lat: 1, lng: 2 },
    { id: 'c', lat: 1, lng: 2 }
  ] });
  assert.equal(out.pins[0].cat, 'home');
  assert.equal('cat' in out.pins[1], false);
  assert.equal('cat' in out.pins[2], false);
});

/* ---------- the files the pages need are really there ---------- */

test('every local file the pages link to exists', () => {
  for (const page of ['site/index.html', 'site/admin.html']) {
    const html = read(page);
    const refs = [...html.matchAll(/(?:src|href|poster)="([^"#:]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length > 3, page + ' links almost nothing');
    refs.forEach((r) => assert.ok(existsSync(new URL('../site/' + r, import.meta.url)), page + ' links a missing file: ' + r));
  }
  ['site/vendor/globe.gl.min.js', 'site/media/earth-blue-marble.jpg', 'site/vendor/leaflet/images/marker-icon.png']
    .forEach((f) => assert.ok(existsSync(new URL('../' + f, import.meta.url)), 'missing ' + f));
});

test('the Earth video is a real, small MP4', () => {
  const f = new URL('../site/media/earth.mp4', import.meta.url);
  const head = readFileSync(f).subarray(4, 8).toString('latin1');
  assert.equal(head, 'ftyp');
  assert.ok(statSync(f).size < 5 * 1024 * 1024, 'video is over 5 MB');
});

test('map tiles are allowed to say which site asked for them (OpenStreetMap needs that)', () => {
  assert.match(read('site/_headers'), /Referrer-Policy: no-referrer/);
  assert.match(read('site/js/places.js'), /referrerPolicy: 'strict-origin-when-cross-origin'/);
});

/* ---------- the installable app (PWA) ---------- */

const pngSize = (p) => { const b = readFileSync(new URL('../site/' + p, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('the app manifest is valid and its icons exist at the sizes it says', () => {
  const m = JSON.parse(read('site/manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'no maskable icon');
  m.icons.forEach((i) => {
    const [w, h] = pngSize(i.src);
    assert.equal(w + 'x' + h, i.sizes, i.src);
  });
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), [180, 180]);
  ['index.html', 'admin.html'].forEach((f) => {
    const html = read('site/' + f);
    assert.match(html, /rel="manifest"/, f);
    assert.match(html, /rel="apple-touch-icon"/, f);
    assert.match(html, /js\/pwa\.js/, f);
  });
});

test('the service worker saves every page, script and style for offline, and they all exist', () => {
  const sw = read('site/sw.js');
  const list = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  list.filter((u) => u !== './').forEach((u) => assert.ok(existsSync(new URL('../site/' + u, import.meta.url)), 'missing ' + u));
  readdirSync(new URL('../site/js/', import.meta.url)).forEach((f) => assert.ok(list.includes('js/' + f), 'sw.js does not save js/' + f));
  readdirSync(new URL('../site/css/', import.meta.url)).forEach((f) => assert.ok(list.includes('css/' + f), 'sw.js does not save css/' + f));
  assert.match(sw, /startsWith\('\/api\/'\)\) return/, 'sync must never be cached');
  assert.match(read('site/_headers'), /\/sw\.js\s+Cache-Control: no-cache/);
});

/* ---------- the Earth: where the sun is ---------- */

test('the sun is over the Tropic of Cancer in June and Capricorn in December, near 0° at noon UTC', async () => {
  const { sunPosition } = await import('../site/js/sun.js');
  const june = sunPosition(new Date('2026-06-21T12:00:00Z'));
  const dec = sunPosition(new Date('2026-12-21T12:00:00Z'));
  assert.ok(Math.abs(june.lat - 23.44) < 0.2, 'june ' + june.lat);
  assert.ok(Math.abs(dec.lat + 23.44) < 0.2, 'dec ' + dec.lat);
  assert.ok(Math.abs(june.lng) < 1.5 && Math.abs(dec.lng) < 1.5);
  const evening = sunPosition(new Date('2026-12-21T18:00:00Z'));               // 6 hours later: 90° further west
  assert.ok(Math.abs(evening.lng + 90) < 1.5, 'evening ' + evening.lng);
  assert.ok(Math.abs(sunPosition(new Date('2026-03-20T12:00:00Z')).lat) < 0.6);  // equinox
});

/* ---------- letters the admin published ---------- */

test('published edits are checked: good ones kept, bad ones dropped, and they win over the sealed file', async () => {
  const { entryFor, wordsFor, looksWithEdits, lettersFor } = await import('../site/js/edits.js');
  const good = { id: 'day-3', day: 3, u: 5, entry: { day: 3, title: 'New', iv: 'aaa', ct: 'bbb' }, look: { topper: 'bell', shape: 'tag', color: 'gold', extras: ['snow'] } };
  const out = sanitize({ edits: [good,
    { id: 'day-4', day: 5, entry: { day: 4, title: 'x', iv: 'a', ct: 'b' } },            // day does not match
    { id: 'day-6', day: 6, entry: { day: 6, title: 7, iv: 'a', ct: 'b' } },               // no usable entry or look
    { id: 'nonsense' }, { id: 'words', hello: 'Hi love,', signoff: 42 }, 'junk'] });
  assert.equal(out.edits.length, 2);
  assert.deepEqual(out.edits[0], good);
  assert.deepEqual(out.edits[1], { id: 'words', u: 0, hello: 'Hi love,' });
  const sealed = { hello: 'My dearest Jen,', signoff: 'Yours', letters: [3, 4].map((d) => ({ day: d, title: 'T' + d, iv: 'i', ct: 'c' })) };
  assert.equal(entryFor(sealed, out.edits, 3).title, 'New');
  assert.equal(entryFor(sealed, out.edits, 4).title, 'T4');
  assert.deepEqual(lettersFor(sealed, out.edits).map((L) => L.title), ['New', 'T4']);
  assert.deepEqual(wordsFor(sealed, out.edits), { hello: 'Hi love,', signoff: 'Yours' });
  assert.equal(looksWithEdits({ 3: { topper: 'star' }, 7: { topper: 'santa-hat' } }, out.edits)[3].topper, 'bell');
  assert.equal(looksWithEdits({ 7: { topper: 'santa-hat' } }, out.edits)[7].topper, 'santa-hat');
});
