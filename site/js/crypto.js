// All the locking maths. Pure functions, no page code, so the same file runs in the
// browser and in the Node tests. Built on the Web Crypto API only (no libraries).
//
// How the lock works, in plain words:
//   K  = one random key that encrypts every letter.
//   S  = one random secret that makes the rotating PIN.
//   Vault  = {S, K} locked with the admin's personal PIN.
//   Wrap   = K locked with the rotating PIN of one particular day (one wrap per day).
// Whoever types today's rotating PIN can unwrap K and read letters. The admin PIN
// opens the vault, which also shows today's rotating PIN to hand out.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = globalThis.crypto.subtle;

export const DEFAULT_ITER = 250000;

export function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
export function unb64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const rnd = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---------- building blocks ----------

async function keyFromPin(pin, salt, iter) {
  const base = await subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const keyFromBytes = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function seal(key, bytes, aad) {
  const iv = rnd(12);
  const params = { name: 'AES-GCM', iv };
  if (aad) params.additionalData = enc.encode(aad);
  const ct = new Uint8Array(await subtle.encrypt(params, key, bytes));
  return { iv: b64(iv), ct: b64(ct) };
}

async function unseal(key, box, aad) {
  const params = { name: 'AES-GCM', iv: unb64(box.iv) };
  if (aad) params.additionalData = enc.encode(aad);
  return new Uint8Array(await subtle.decrypt(params, key, unb64(box.ct)));
}

// Encrypt or decrypt a JSON value with the shared letters key K (raw bytes).
export async function encryptJSON(K, value) {
  return seal(await keyFromBytes(K), enc.encode(JSON.stringify(value)));
}
export async function decryptJSON(K, box) {
  return JSON.parse(dec.decode(await unseal(await keyFromBytes(K), box)));
}

// ---------- days and the rotating PIN ----------

// Whole days since 1970 in the given time zone, so every device agrees on "today".
export function dayIndex(date, tz) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// Seconds until the rotating PIN changes (the next midnight in that time zone).
export function secondsUntilNextDay(date, tz) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return 86400 - (get('hour') * 3600 + get('minute') * 60 + get('second'));
}

// The 4-digit PIN for one day. Same secret + same day always gives the same PIN.
export async function pinForDay(S, d) {
  const key = await subtle.importKey('raw', S, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await subtle.sign('HMAC', key, enc.encode('pin|' + d)));
  const n = new DataView(mac.buffer).getUint32(0) % 10000;
  return String(n).padStart(4, '0');
}

// ---------- the admin vault ----------

export function isValidAdminPin(pin) {
  return /^\d{4,8}$/.test(String(pin));
}

// Lock an existing {S, K} under an admin PIN (also used to change the admin PIN).
export async function packVault(S, K, adminPin, iter = DEFAULT_ITER) {
  if (!isValidAdminPin(adminPin)) throw new Error('Admin PIN must be 4 to 8 digits.');
  const salt = rnd(16);
  const key = await keyFromPin(adminPin, salt, iter);
  const box = await seal(key, enc.encode(JSON.stringify({ S: b64(S), K: b64(K) })), 'vault');
  return { v: 1, iter, salt: b64(salt), ...box };
}

export async function createVault(adminPin, iter = DEFAULT_ITER) {
  const S = rnd(32);
  const K = rnd(32);
  return { vault: await packVault(S, K, adminPin, iter), S, K };
}

// Throws when the PIN is wrong (the AES-GCM check fails).
export async function openVault(adminPin, vault) {
  const key = await keyFromPin(adminPin, unb64(vault.salt), vault.iter);
  const data = JSON.parse(dec.decode(await unseal(key, vault, 'vault')));
  return { S: unb64(data.S), K: unb64(data.K) };
}

// ---------- sealing the letters ----------

// plain: [{day, title, quote, body[], poem[]}]. Produces the public file.
// One wrap per day for `count` days starting at `startDay`. onProgress(done, total).
export async function sealLetters({ S, K, plain, startDay, count = 730, iter = DEFAULT_ITER, tz, hello, signoff, onProgress }) {
  const letters = [];
  for (const L of plain) letters.push(await sealOneLetter(K, L.day, L));
  const wraps = [];
  for (let i = 0; i < count; i++) {
    const d = startDay + i;
    const pin = await pinForDay(S, d);
    const salt = rnd(16);
    const wrapKey = await keyFromPin(pin, salt, iter);
    const box = await seal(wrapKey, K, 'wrap|' + d);
    wraps.push({ s: b64(salt), ...box });
    if (onProgress && (i % 10 === 9 || i === count - 1)) onProgress(i + 1, count);
  }
  return { v: 1, iter, tz, startDay, count, hello, signoff, letters, wraps };
}

// Seal one advent letter with K. Used by the admin letter editor: K does not change, so
// the day wraps stay valid and only this one entry of letters.sealed.json is replaced.
export async function sealOneLetter(K, day, L) {
  const box = await seal(await keyFromBytes(K), enc.encode(JSON.stringify({ quote: L.quote, body: L.body, poem: L.poem })), 'letter|' + day);
  return { day, title: L.title, ...box };
}

// Yesterday's PIN keeps working for this long after midnight, so a PIN handed out late in
// the evening does not die while it is being typed. After that only today's PIN opens.
export const PIN_GRACE_SECONDS = 15 * 60;

// Try the typed PIN against today's wrap, and in the first minutes after midnight also
// yesterday's. secondsIntoDay = how long ago today began (leave it out for "today only").
// Returns K bytes, or null.
export async function unlockWithPin(sealed, pin, today, secondsIntoDay = Infinity) {
  if (!/^\d{4}$/.test(String(pin))) return null;
  const days = secondsIntoDay < PIN_GRACE_SECONDS ? [today, today - 1] : [today];
  for (const d of days) {
    const i = d - sealed.startDay;
    if (i < 0 || i >= sealed.count) continue;
    const w = sealed.wraps[i];
    try {
      const key = await keyFromPin(pin, unb64(w.s), sealed.iter);
      return await unseal(key, w, 'wrap|' + d);
    } catch (e) { /* wrong PIN for this day, try the next */ }
  }
  return null;
}

export async function readLetter(K, entry) {
  const key = await keyFromBytes(K);
  const body = JSON.parse(dec.decode(await unseal(key, entry, 'letter|' + entry.day)));
  return { day: entry.day, title: entry.title, ...body };
}

// How many days of rotating PINs are still sealed after `today`.
export function daysLeft(sealed, today) {
  return sealed.startDay + sealed.count - today;
}

// ---------- the admin's remembered key (this browser only) ----------

// K locked with the admin PIN, so the admin can unlock the book in any tab of this browser
// by typing the admin PIN. The PIN itself is never stored. Same strength as vault.json.
export async function packAdminKey(K, adminPin, iter = DEFAULT_ITER) {
  if (!isValidAdminPin(adminPin)) throw new Error('Admin PIN must be 4 to 8 digits.');
  const salt = rnd(16);
  const box = await seal(await keyFromPin(adminPin, salt, iter), K, 'admin-key');
  return { v: 1, iter, salt: b64(salt), ...box };
}

// Throws when the PIN is wrong.
export async function openAdminKey(adminPin, box) {
  return unseal(await keyFromPin(adminPin, unb64(box.salt), box.iter), box, 'admin-key');
}

// ---------- sync between the two devices ----------

// The link code decides WHERE the book lives on the server (a hash of it is the password).
// K decides who can READ it: every item is encrypted with a key made from K, so the server
// only ever holds scrambled text.
export async function syncToken(code) {
  return hex(new Uint8Array(await subtle.digest('SHA-256', enc.encode('auth|' + code))));
}

export async function syncKeys(K) {
  const base = await subtle.importKey('raw', K, 'HKDF', false, ['deriveKey']);
  const hk = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('our-book-sync'), info: enc.encode(info) });
  return {
    enc: await subtle.deriveKey(hk('sync-enc'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    mac: await subtle.deriveKey(hk('sync-mac'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
  };
}

// The server-side name of one item: a keyed hash, so not even "which country" leaks.
export async function itemKey(keys, kind, id) {
  return hex(new Uint8Array(await subtle.sign('HMAC', keys.mac, enc.encode(kind + '|' + id))));
}

export async function sealItem(keys, key, value) {
  return JSON.stringify(await seal(keys.enc, enc.encode(JSON.stringify(value)), key));
}

export async function openItem(keys, key, blob) {
  return JSON.parse(dec.decode(await unseal(keys.enc, JSON.parse(blob), key)));
}

function hex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}
