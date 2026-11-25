// Checks for the two-phone sync, the admin's remembered key, editing one letter, and the
// card looks file. No browser needed. Run with: node --test tools/test-*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = new URL('https://example.test/');

const { mergeItem, mergeLists, removeItem, applyIncoming, localPayloads } = await import('../site/js/merge.js');
const { sanitize } = await import('../site/js/store.js');
const { cleanDecor, setDecor, decorFor, lookClasses, extrasHTML, topperSVG, TOPPER_NAMES } = await import('../site/js/decor.js');
const C = await import('../site/js/crypto.js');
const { handleSync, memoryStore } = await import('../worker/sync-core.js');

const book = () => sanitize({});

/* ---------- merging two copies ---------- */

test('the newer edit wins, and the earliest "opened" time is kept', () => {
  const a = { id: 'x', u: 10, note: 'old', openedAt: 500 };
  const b = { id: 'x', u: 20, note: 'new', openedAt: 900 };
  const m = mergeItem(a, b);
  assert.equal(m.note, 'new');
  assert.equal(m.openedAt, 500);
  assert.equal(m.u, 20);
  assert.deepEqual(mergeItem(b, a), m);                       // same answer either way round
  assert.equal(mergeLists([a], [{ id: 'y', u: 1 }]).length, 2);
});

test('a delete travels to the other phone (tombstones)', () => {
  const phoneA = book(), phoneB = book();
  const pin = { id: 'p1', u: 100, title: 'Dinner', lat: 1, lng: 2 };
  phoneA.pins.push({ ...pin });
  phoneB.pins.push({ ...pin });
  removeItem(phoneA, 'pin', 'p1', 200);
  assert.equal(phoneA.pins.length, 0);
  const sent = localPayloads(phoneA).find((x) => x.kind === 'pin' && x.id === 'p1');
  assert.deepEqual(sent.payload, { deleted: true, u: 200 });
  applyIncoming(phoneB, 'pin', 'p1', sent.payload);
  assert.equal(phoneB.pins.length, 0, 'phone B deleted it too');
  assert.equal(phoneB.gone['pin:p1'], 200);
  // the old copy arriving late does not bring it back
  applyIncoming(phoneB, 'pin', 'p1', pin);
  assert.equal(phoneB.pins.length, 0);
});

test('adding it again after a delete brings it back on both phones', () => {
  const s = book();
  removeItem(s, 'country', 'Japan', 100);
  applyIncoming(s, 'country', 'Japan', { id: 'Japan', u: 300 });
  assert.equal(s.countries.length, 1);
  assert.equal(s.gone['country:Japan'], undefined);
  // and a re-add made HERE survives an older delete arriving
  const held = applyIncoming(s, 'country', 'Japan', { deleted: true, u: 200 });
  assert.equal(held.id, 'Japan');
  assert.equal(s.countries.length, 1);
});

test('opened advent letters merge to one, with the first opening time', () => {
  const s = book();
  s.reads.push({ id: 'day-5', day: 5, openedAt: 2000, u: 2000 });
  applyIncoming(s, 'read', 'day-5', { id: 'day-5', day: 5, openedAt: 1000, u: 1000 });
  assert.equal(s.reads.length, 1);
  assert.equal(s.reads[0].openedAt, 1000);
});

/* ---------- old saved data ---------- */

test('letters that waited on a goal now open with the PIN; goals are dropped', () => {
  const out = sanitize({ goals: [{ id: 'g', name: 'TEAS' }], letters: [{ id: 'L', rule: { type: 'goal', goal: 'g' } }, { id: 'M', rule: { type: 'date', at: 5 } }] });
  assert.equal(out.letters[0].rule.type, 'none');
  assert.equal(out.letters[1].rule.type, 'date');
  assert.equal('goals' in out, false);
});

test('the old countries map becomes a list', () => {
  const out = sanitize({ countries: { Japan: true, Peru: true, Chad: false } });
  assert.deepEqual(out.countries.map((c) => c.id).sort(), ['Japan', 'Peru']);
});

/* ---------- the sync server ---------- */

const call = (store, token, body) => handleSync(new Request('https://x/api/sync', {
  method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body)
}), store).then((r) => r.json().then((j) => ({ status: r.status, ...j })));

test('the server refuses requests without a link token', async () => {
  const r = await handleSync(new Request('https://x/api/sync', { method: 'POST', body: '{}' }), memoryStore());
  assert.equal(r.status, 401);
});

test('two phones sync a pin and an opened letter, and the server only sees scrambled text', async () => {
  const store = memoryStore();
  const K = crypto.getRandomValues(new Uint8Array(32));
  const keys = await C.syncKeys(K);
  const token = await C.syncToken('ABCD-EFGH-JKMN-PQRS');

  // phone A
  const A = book();
  A.pins.push({ id: 'p1', u: 10, title: 'SECRET PLACE', note: 'red door', lat: 1, lng: 2 });
  A.reads.push({ id: 'day-1', day: 1, openedAt: 10, u: 10 });
  const push = [];
  for (const { kind, id, payload } of localPayloads(A)) {
    const key = await C.itemKey(keys, kind, id);
    push.push({ key, u: payload.u, blob: await C.sealItem(keys, key, { k: kind, id, p: payload }) });
  }
  assert.equal((await call(store, token, { since: 0, pull: false, push })).status, 200);
  assert.ok(!JSON.stringify(push).includes('SECRET'), 'plain text reached the server');
  assert.ok(!JSON.stringify(push).includes('day-1'), 'item names reached the server');

  // phone B, same K, same code
  const B = book();
  const res = await call(store, token, { since: 0, pull: true, push: [] });
  assert.equal(res.items.length, 2);
  for (const it of res.items) {
    const v = await C.openItem(keys, it.key, it.blob);
    assert.equal(await C.itemKey(keys, v.k, v.id), it.key);
    applyIncoming(B, v.k, v.id, v.p);
  }
  assert.equal(B.pins[0].title, 'SECRET PLACE');
  assert.equal(B.reads[0].day, 1);

  // nothing new since then
  assert.equal((await call(store, token, { since: res.last, pull: true, push: [] })).items.length, 0);
  // a different link code sees an empty book
  assert.equal((await call(store, await C.syncToken('ZZZZ-ZZZZ-ZZZZ-ZZZZ'), { since: 0 })).items.length, 0);
  // a different K cannot read the items
  const other = await C.syncKeys(crypto.getRandomValues(new Uint8Array(32)));
  await assert.rejects(() => C.openItem(other, res.items[0].key, res.items[0].blob));
});

test('the server keeps the newest copy when an older one arrives late', async () => {
  const store = memoryStore();
  const token = 'a'.repeat(64), key = 'b'.repeat(64);
  await call(store, token, { pull: false, push: [{ key, u: 20, blob: 'new' }] });
  await call(store, token, { pull: false, push: [{ key, u: 10, blob: 'old' }] });
  const r = await call(store, token, { since: 0 });
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].blob, 'new');
});

/* ---------- admin: remembered key and one-letter edits ---------- */

test('the admin key opens with the admin PIN only', async () => {
  const K = crypto.getRandomValues(new Uint8Array(32));
  const box = await C.packAdminKey(K, '482913', 1000);
  assert.ok(!JSON.stringify(box).includes('482913'));
  assert.deepEqual(await C.openAdminKey('482913', box), K);
  await assert.rejects(() => C.openAdminKey('482914', box));
});

test('editing one letter changes only that letter; the PINs still open it', async () => {
  const { S, K } = await C.createVault('424242', 1000);
  const plain = [1, 2, 3].map((d) => ({ day: d, title: 'T' + d, quote: 'q', body: ['b' + d], poem: ['p'] }));
  const sealed = await C.sealLetters({ S, K, plain, startDay: 20000, count: 3, iter: 1000, tz: 'America/New_York' });
  const copy = JSON.parse(JSON.stringify(sealed));
  copy.letters[1] = await C.sealOneLetter(K, 2, { title: 'New', quote: 'nq', body: ['changed'], poem: ['x'] });
  assert.deepEqual(copy.wraps, sealed.wraps);
  assert.deepEqual(copy.letters[0], sealed.letters[0]);
  assert.deepEqual(copy.letters[2], sealed.letters[2]);
  const K2 = await C.unlockWithPin(copy, await C.pinForDay(S, 20001), 20001);
  const back = await C.readLetter(K2, copy.letters[1]);
  assert.equal(back.title, 'New');
  assert.deepEqual(back.body, ['changed']);
});

/* ---------- card looks (decor.json) ---------- */

test('a bad decor.json never breaks the cards', () => {
  const out = cleanDecor({ 7: { topper: 'santa-hat', shape: 'gingerbread-house', color: 'cocoa', extras: ['snowflake', 'nope'] },
    8: { topper: '<script>', shape: 'blob', color: 'neon' }, 99: { topper: 'bell' }, x: 1 });
  assert.deepEqual(out[7], { topper: 'santa-hat', shape: 'gingerbread-house', color: 'cocoa', extras: ['snow'] });
  assert.deepEqual(out[8], { topper: 'star', shape: 'card' });
  assert.equal(out[99], undefined);
  assert.deepEqual(cleanDecor('not json'), {});
  assert.deepEqual(cleanDecor([1, 2]), {});
});

test('an override changes only what it names; the rest stays the usual look', () => {
  const usual = decorFor(7);
  setDecor({ 7: { topper: 'santa-hat', shape: 'gingerbread-house', extras: ['snow', 'star'] } });
  const d = decorFor(7);
  assert.equal(d.topper, 'santa-hat');
  assert.equal(d.shape, 'gingerbread-house');
  assert.equal(d.color, usual.color);
  assert.match(lookClasses(d), /s-gingerbread-house/);
  assert.match(extrasHTML(d), /ex-snow[\s\S]*ex-star/);
  setDecor({});
  assert.deepEqual(decorFor(7), usual);
});

test('every topper is a real 64x64 drawing', () => {
  ['santa-hat', 'stocking', 'bell', 'elf-hat', 'beanie', 'reindeer'].forEach((t) => assert.ok(TOPPER_NAMES.includes(t), t));
  TOPPER_NAMES.forEach((t) => assert.match(topperSVG(t), /^<svg[^>]+viewBox="0 0 64 64"[\s\S]*<\/svg>$/));
});

test('the decor.json in the repo is clean, and every look it uses exists in the CSS', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = JSON.parse(readFileSync(new URL('../site/data/decor.json', import.meta.url), 'utf8'));
  assert.deepEqual(cleanDecor(raw), cleanDecor(JSON.parse(JSON.stringify(cleanDecor(raw)))));
  Object.entries(raw).forEach(([day, v]) => assert.deepEqual(cleanDecor({ [day]: v })[day], v, 'day ' + day + ' has a typo'));
  const css = readFileSync(new URL('../site/css/letters.css', import.meta.url), 'utf8');
  setDecor(raw);
  for (let day = 1; day <= 24; day++) {
    const d = decorFor(day);
    assert.ok(css.includes('.s-' + d.shape + ' '), 'no CSS for shape ' + d.shape);
    assert.ok(css.includes('.x-' + d.color + ' '), 'no CSS for color ' + d.color);
    d.extras.forEach((x) => assert.ok(css.includes('.ex-' + x), 'no CSS for extra ' + x));
  }
  setDecor({});
});

/* ---------- published letter edits and the phone's sync-only keys ---------- */

test('a published letter edit travels, the newer one wins, and "back to the original" travels too', () => {
  const admin = book(), jen = book();
  const v1 = { id: 'day-9', day: 9, u: 100, entry: { day: 9, title: 'One', iv: 'a', ct: 'b' } };
  admin.edits.push(v1);
  const sent = localPayloads(admin).find((x) => x.kind === 'edit');
  assert.ok(sent, 'edits are synced');
  applyIncoming(jen, 'edit', 'day-9', sent.payload);
  assert.equal(jen.edits[0].entry.title, 'One');
  applyIncoming(jen, 'edit', 'day-9', { ...v1, u: 50, entry: { ...v1.entry, title: 'Older' } });
  assert.equal(jen.edits[0].entry.title, 'One', 'an older edit arriving late does not win');
  removeItem(admin, 'edit', 'day-9', 200);
  applyIncoming(jen, 'edit', 'day-9', localPayloads(admin).find((x) => x.kind === 'edit').payload);
  assert.equal(jen.edits.length, 0);
});

test('the sync-only keys a phone keeps can never be read out, and cannot open a letter', async () => {
  const { S, K } = await C.createVault('424242', 1000);
  const sealed = await C.sealLetters({ S, K, plain: [{ day: 1, title: 'T', quote: 'q', body: ['SECRET'], poem: ['p'] }], startDay: 20000, count: 2, iter: 1000, tz: 'America/New_York' });
  const keys = await C.syncKeys(K);
  assert.equal(keys.enc.extractable, false);
  assert.equal(keys.mac.extractable, false);
  // the letter is locked with K itself; the sync key is a different key made one way from K
  const raw = await crypto.subtle.exportKey('raw', await crypto.subtle.importKey('raw', K, 'AES-GCM', true, ['decrypt']));
  assert.equal(new Uint8Array(raw).length, 32);
  await assert.rejects(() => crypto.subtle.decrypt({ name: 'AES-GCM', iv: C.unb64(sealed.letters[0].iv), additionalData: new TextEncoder().encode('letter|1') }, keys.enc, C.unb64(sealed.letters[0].ct)));
});
