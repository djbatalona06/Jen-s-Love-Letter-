// Run against a FRESH local server:  rm -rf .wrangler/state && npm run dev   then   node test/smoke.mjs
import assert from 'node:assert/strict';
const BASE = process.env.BASE || 'http://localhost:8788';
const JEN = 'jen@example.test', PAL = 'partner@example.test';
const call = async (who, method, path, body, extra = {}) => {
  const res = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { 'x-tz': 'UTC', 'x-ob': '1', 'content-type': 'application/json', ...(who && { 'x-dev-user': who }), ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
};
const NOV17 = { 'x-now': '2026-11-17T12:00:00Z' }, DEC1 = { 'x-now': '2026-12-01T09:00:00Z' };

// sign-in
assert.equal((await call(null, 'GET', 'me')).status, 401);
assert.equal((await call('stranger@example.test', 'GET', 'me')).status, 401);
assert.equal((await call(JEN, 'GET', 'me')).data.name, 'Jen');

// letters: Nov 17 -> everything sealed, no words leak, nothing opens
let r = await call(JEN, 'GET', 'letters', null, NOV17);
assert.equal(r.data.length, 24);
assert.ok(r.data.every((l) => l.state === 'locked' && l.body === null));
assert.equal(r.data[0].opensInDays, 14);
assert.equal((await call(JEN, 'POST', 'letters/1/open', null, NOV17)).status, 403);
// Dec 1 -> only door 1
r = await call(JEN, 'GET', 'letters', null, DEC1);
assert.deepEqual(r.data.filter((l) => l.state === 'ready').map((l) => l.day), [1]);
assert.equal((await call(JEN, 'POST', 'letters/2/open', null, DEC1)).status, 403);
r = await call(JEN, 'POST', 'letters/1/open', null, DEC1);
assert.equal(r.status, 200); assert.equal(r.data.body, '[Letter for Dec 1: Ember]');
assert.equal((await call(PAL, 'GET', 'letters', null, NOV17)).data[0].state, 'opened'); // shared book

// bucket: authored, partner can tick done but not edit/delete
r = await call(JEN, 'POST', 'bucket', { title: 'Sunrise hike', category: 'dates' });
assert.equal(r.status, 201); assert.equal(r.data.author, 'Jen');
const id = r.data.id;
assert.equal((await call(JEN, 'POST', 'bucket', { title: 'x', category: 'nope' })).status, 400);
assert.equal((await call(PAL, 'PATCH', `bucket/${id}`, { title: 'hijack' })).status, 403);
assert.equal((await call(PAL, 'DELETE', `bucket/${id}`)).status, 403);
assert.equal((await call(PAL, 'PATCH', `bucket/${id}`, { done: true })).data.done, true);
await call(PAL, 'POST', 'bucket', { title: 'Learn to dance', category: 'goals' });
r = await call(JEN, 'GET', 'bucket');
assert.equal(r.data.at(-1).title, 'Sunrise hike'); // done goes to the bottom
assert.equal((await call(JEN, 'DELETE', `bucket/${id}`)).status, 200);
assert.equal((await fetch(`${BASE}/api/bucket`, { method: 'POST', headers: { 'x-dev-user': JEN, 'content-type': 'text/plain' }, body: '{}' })).status, 400); // no x-ob header

// map: pin made on button press, partner joins with it
assert.deepEqual(await call(PAL, 'GET', 'map').then((x) => x.data), { member: false, canCreate: true, hasMap: false });
const pin = (await call(JEN, 'POST', 'map/pin')).data.pin;
assert.match(pin, /^\d{4}$/);
assert.equal((await call(PAL, 'GET', 'map')).data.member, false);
assert.equal((await call(PAL, 'POST', 'map/pin')).status, 403);          // can't take over
assert.equal((await call(PAL, 'POST', 'map/shapes', { points: [], color: '#112233' })).status, 403);
const wrong = pin === '0000' ? '1111' : '0000';
assert.equal((await call(PAL, 'POST', 'map/join', { pin: wrong })).status, 403);
assert.equal((await call(PAL, 'POST', 'map/join', { pin })).status, 200);
const tri = [[40, -74], [40.1, -74], [40.1, -73.9]];
assert.equal((await call(JEN, 'POST', 'map/shapes', { points: [[1, 2]], color: '#112233' })).status, 400);
assert.equal((await call(JEN, 'POST', 'map/shapes', { points: tri, color: 'red' })).status, 400);
r = await call(JEN, 'POST', 'map/shapes', { points: tri, color: '#7C9970', label: 'First date' });
assert.equal(r.status, 201);
const sid = r.data.id;
r = await call(PAL, 'GET', 'map');
assert.equal(r.data.shapes[0].author, 'Jen'); assert.equal(r.data.pin, pin);
assert.equal((await call(PAL, 'DELETE', `map/shapes/${sid}`)).status, 403);
assert.equal((await call(JEN, 'DELETE', `map/shapes/${sid}`)).status, 200);
// guessing is slowed down: 5 misses, then even the right pin waits
for (let i = 0; i < 5; i++) await call(PAL, 'POST', 'map/join', { pin: wrong });
assert.equal((await call(PAL, 'POST', 'map/join', { pin })).status, 429);

// save stamp
assert.ok((await call(JEN, 'POST', 'save')).data.savedAt);
console.log('smoke ok');
