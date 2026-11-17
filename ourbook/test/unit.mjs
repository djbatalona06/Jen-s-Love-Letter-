// Run: node test/unit.mjs  — checks the date lock and the sign-in token check.
import assert from 'node:assert/strict';
import { isUnlocked, daysUntil } from '../src/time.js';
import { verifyJwt } from '../src/auth.js';

const at = (s) => new Date(s);
// Nov 17, 2026: all 24 locked, Dec 1 is 14 days away.
for (let d = 1; d <= 24; d++) assert.equal(isUnlocked(d, at('2026-11-17T12:00:00Z'), 'UTC'), false);
assert.equal(daysUntil(1, at('2026-11-17T12:00:00Z'), 'UTC'), 14);
// Dec 1 and Dec 2: only matching doors open.
assert.equal(isUnlocked(1, at('2026-12-01T00:00:00Z'), 'UTC'), true);
assert.equal(isUnlocked(2, at('2026-12-01T23:59:00Z'), 'UTC'), false);
assert.equal(isUnlocked(2, at('2026-12-02T00:00:00Z'), 'UTC'), true);
// Local midnight: 23:30 UTC Nov 30 is already Dec 1 in Tokyo, still Nov 30 in LA.
assert.equal(isUnlocked(1, at('2026-11-30T23:30:00Z'), 'Asia/Tokyo'), true);
assert.equal(isUnlocked(1, at('2026-11-30T23:30:00Z'), 'America/Los_Angeles'), false);
// After Dec 31 everything stays open.
assert.equal(isUnlocked(24, at('2027-02-01T00:00:00Z'), 'UTC'), true);

// Sign-in token: build one with a throwaway key, then tamper with it.
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1' };
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const make = async (claims) => {
  const head = enc({ alg: 'RS256', kid: 'k1' }), pay = enc(claims);
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(`${head}.${pay}`))).toString('base64url');
  return `${head}.${pay}.${sig}`;
};
const ctx = { jwks: { keys: [jwk] }, aud: 'AUD', iss: 'https://team.example', now: 1000 };
const good = { aud: ['AUD'], iss: 'https://team.example', exp: 2, email: 'a@b.c' };
assert.equal((await verifyJwt(await make(good), ctx)).email, 'a@b.c');
await assert.rejects(verifyJwt(await make({ ...good, aud: ['OTHER'] }), ctx));
await assert.rejects(verifyJwt(await make({ ...good, exp: 0 }), ctx));
const t = await make(good); const [h, p, s] = t.split('.');
await assert.rejects(verifyJwt(`${h}.${enc({ ...good, email: 'evil@x.y' })}.${s}`, ctx)); // changed payload
console.log('unit ok');
