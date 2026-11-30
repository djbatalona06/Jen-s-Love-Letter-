// Run with: node --test tools/test-*.mjs
// Uses a tiny iteration count so the tests are quick. Every PIN here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVault, openVault, pinForDay, sealLetters, unlockWithPin, readLetter, PIN_GRACE_SECONDS,
  dayIndex, secondsUntilNextDay, daysLeft, isValidAdminPin
} from '../site/js/crypto.js';

const ITER = 1000;
const TZ = 'America/New_York';
const plain = [
  { day: 1, title: 'One', quote: 'q1', body: ['hello there'], poem: ['a', 'b'] },
  { day: 2, title: 'Two', quote: 'q2', body: ['second'], poem: ['c'] }
];

test('admin PIN must be 4 to 8 digits', () => {
  assert.equal(isValidAdminPin('1234'), true);
  assert.equal(isValidAdminPin('12345678'), true);
  assert.equal(isValidAdminPin('123'), false);
  assert.equal(isValidAdminPin('123456789'), false);
  assert.equal(isValidAdminPin('12a4'), false);
});

test('vault opens with the right admin PIN and refuses the wrong one', async () => {
  const { vault, S, K } = await createVault('424242', ITER);
  const back = await openVault('424242', vault);
  assert.deepEqual(back.S, S);
  assert.deepEqual(back.K, K);
  await assert.rejects(() => openVault('424243', vault));
});

test('the rotating PIN is 4 digits, stable for a day, and changes day to day', async () => {
  const { S } = await createVault('424242', ITER);
  const a = await pinForDay(S, 20000);
  assert.match(a, /^\d{4}$/);
  assert.equal(a, await pinForDay(S, 20000));
  const seen = new Set();
  for (let d = 20000; d < 20030; d++) seen.add(await pinForDay(S, d));
  assert.ok(seen.size > 20, 'PINs should vary across days');
});

test('sealed letters: right PIN opens them, wrong PIN does not', async () => {
  const { S, K } = await createVault('424242', ITER);
  const today = dayIndex(new Date('2026-12-05T15:00:00Z'), TZ);
  const sealed = await sealLetters({ S, K, plain, startDay: today, count: 5, iter: ITER, tz: TZ, hello: 'Hi', signoff: 'Bye' });
  const pin = await pinForDay(S, today);
  const got = await unlockWithPin(sealed, pin, today);
  assert.deepEqual(got, K);
  const letter = await readLetter(got, sealed.letters[0]);
  assert.equal(letter.title, 'One');
  assert.deepEqual(letter.body, ['hello there']);
  const wrong = String((Number(pin) + 1) % 10000).padStart(4, '0');
  assert.equal(await unlockWithPin(sealed, wrong, today), null);
  assert.equal(await unlockWithPin(sealed, 'abcd', today), null);
});

test("yesterday's PIN works only for a few minutes after midnight, two days ago never", async () => {
  const { S, K } = await createVault('424242', ITER);
  const start = 20000;
  const sealed = await sealLetters({ S, K, plain, startDay: start, count: 10, iter: ITER, tz: TZ });
  const p3 = await pinForDay(S, start + 3);
  assert.deepEqual(await unlockWithPin(sealed, p3, start + 4, 60), K);                          // 00:01: grace
  assert.equal(await unlockWithPin(sealed, p3, start + 4, PIN_GRACE_SECONDS + 1), null);         // later that day: no
  assert.equal(await unlockWithPin(sealed, p3, start + 4), null);                                // time unknown: no
  assert.equal(await unlockWithPin(sealed, p3, start + 5, 60), null);                            // two days old: never
  const p4 = await pinForDay(S, start + 4);
  assert.deepEqual(await unlockWithPin(sealed, p4, start + 4, 80000), K);                        // today's own PIN, any time
});

test('outside the sealed window nothing opens, and daysLeft counts down', async () => {
  const { S, K } = await createVault('424242', ITER);
  const sealed = await sealLetters({ S, K, plain, startDay: 20000, count: 3, iter: ITER, tz: TZ });
  const p = await pinForDay(S, 20001);
  assert.equal(await unlockWithPin(sealed, p, 20010), null);
  assert.equal(daysLeft(sealed, 20001), 2);
});

test('a letter cannot be moved to a different day (its day is part of the lock)', async () => {
  const { S, K } = await createVault('424242', ITER);
  const sealed = await sealLetters({ S, K, plain, startDay: 20000, count: 2, iter: ITER, tz: TZ });
  const moved = { ...sealed.letters[0], day: 2 };
  await assert.rejects(() => readLetter(K, moved));
});

test('day index follows the time zone, and the countdown is sane', () => {
  const lateNight = new Date('2026-12-06T03:30:00Z'); // still Dec 5 in New York
  assert.equal(dayIndex(lateNight, TZ), dayIndex(new Date('2026-12-05T12:00:00Z'), TZ));
  assert.equal(dayIndex(lateNight, 'UTC') - dayIndex(lateNight, TZ), 1);
  const s = secondsUntilNextDay(new Date('2026-12-05T17:00:00Z'), TZ); // noon in NY
  assert.equal(s, 12 * 3600);
});

test('changing the admin PIN keeps the same S and K', async () => {
  const { packVault } = await import('../site/js/crypto.js');
  const { vault, S, K } = await createVault('111111', ITER);
  const first = await openVault('111111', vault);
  const next = await packVault(first.S, first.K, '222222', ITER);
  const again = await openVault('222222', next);
  assert.deepEqual(again.S, S);
  assert.deepEqual(again.K, K);
  await assert.rejects(() => openVault('111111', next));
});
