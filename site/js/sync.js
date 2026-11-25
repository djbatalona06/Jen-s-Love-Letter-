// Keeps the two phones in step through the site's own little server (/api/sync, a
// Cloudflare Worker with a D1 database). Replaces the old "Save our book / Open a book" files.
//
// In plain words:
//   - One phone makes a link code; the other types it. The code says WHICH book on the server.
//   - Every pin, note, bucket item, country, letter you wrote and "opened" mark is locked with a
//     key made from the letters key K before it leaves the phone. The server sees scrambled text.
//   - The sync keys are made from K. After the first unlock, this phone keeps them (sync-only:
//     they open the synced items but can never give back K or open a letter), so from then on
//     sync runs the moment the app opens, before anyone types a PIN.
//   - It runs at start, a moment after every change, when the page comes back into view, on
//     unlock, and once a minute while the page is open (so published letter edits arrive soon).
import { $, toast, openDialog } from './util.js';
import { S, save, onSaved, replaceState, sanitize, kvGet, kvPut, kvDel } from './store.js';
import { currentKey, onLockChange, requireKey } from './gate.js';
import { syncToken, syncKeys, itemKey, sealItem, openItem } from './crypto.js';
import { applyIncoming, localPayloads, KINDS } from './merge.js';

const CODE_KEY = 'ob-sync-code';
const STATE_KEY = 'ob-sync-state';
const KEYS_KV = 'sync-keys';       // IndexedDB: this phone's sync-only keys (CryptoKey objects)
const API = 'api/sync';
const MAX_BLOB = 1900000;          // the database keeps up to 2 MB per item
const MAX_BATCH = 3000000;         // send at most ~3 MB per request
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // no I, L, O, U: easy to read aloud

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  drop(k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } }
};
const freshState = () => ({ rev: 0, sent: {}, at: 0 });

let code = store.get(CODE_KEY) || '';
let st = (() => { try { return Object.assign(freshState(), JSON.parse(store.get(STATE_KEY) || '{}')); } catch (e) { return freshState(); } })();
let running = null;
let again = false;
let timer = 0;
let problem = '';
let cached = null;                 // { K, keys } so the sync keys are made once per unlock
let saved;                         // the kept sync-only keys: undefined = not looked yet, null = none

const keep = () => store.set(STATE_KEY, JSON.stringify(st));

// A short fingerprint of an item, to know whether the server already has this exact version.
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + '.' + str.length.toString(36);
}

/* ---------- link codes ---------- */

export function makeCode() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const s = Array.from(b, (x) => ALPHA[x & 31]).join('');
  return s.match(/.{4}/g).join('-');
}

// Forgive the usual typing slips: lower case, spaces, O for 0, I or L for 1.
export function normalizeCode(t) {
  const s = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 16 || [...s].some((c) => !ALPHA.includes(c))) return null;
  return s.match(/.{4}/g).join('-');
}

/* ---------- the sync itself ---------- */

const isKeys = (k) => !!k && typeof k === 'object' && k.enc instanceof CryptoKey && k.mac instanceof CryptoKey;

async function keysNow() {
  const K = currentKey();
  if (K) {
    if (!cached || cached.K !== K) {
      cached = { K, keys: await syncKeys(K) };
      saved = cached.keys;
      kvPut(KEYS_KV, cached.keys);                  // keep them for the next time the app opens
    }
    return cached.keys;
  }
  if (saved === undefined) { const k = await kvGet(KEYS_KV); saved = isKeys(k) ? k : null; }
  return saved;
}

// True when sync can run without the PIN (this phone kept its sync-only keys).
export const canSyncLocked = () => !!saved;

async function post(token, body) {
  const r = await fetch(API, {
    method: 'POST', cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('server said ' + r.status);
  return r.json();
}

function heldNow(kind, id) {
  const x = S[KINDS[kind]].find((i) => i.id === id);
  if (x) return x;
  const t = S.gone[kind + ':' + id];
  return t ? { deleted: true, u: t } : null;
}

async function run() {
  problem = '';
  if (!code) return;
  const keys = await keysNow();
  if (!keys) return;
  const token = await syncToken(code);
  setStatus('Syncing…');

  // 1. Bring in what the other phone sent since last time.
  let changed = false, unreadable = 0;
  for (let more = true; more;) {
    const res = await post(token, { since: st.rev, pull: true, push: [] });
    for (const it of res.items) {
      let v;
      try { v = await openItem(keys, it.key, it.blob); } catch (e) { unreadable++; continue; }
      if (!v || !KINDS[v.k] || typeof v.id !== 'string' || await itemKey(keys, v.k, v.id) !== it.key) { unreadable++; continue; }
      const before = JSON.stringify(heldNow(v.k, v.id));
      const now = applyIncoming(S, v.k, v.id, v.p);
      if (!now) { unreadable++; continue; }
      const nowJ = JSON.stringify(now);
      if (nowJ !== before) changed = true;
      // Same as the server's copy: nothing to send back. Different: this phone knows better.
      if (nowJ === JSON.stringify(v.p)) st.sent[it.key] = hash(nowJ); else delete st.sent[it.key];
    }
    if (res.items.length) st.rev = Math.max(st.rev, res.last);
    more = !!res.more;
  }
  if (changed) { replaceState(sanitize(S)); save(true); }

  // 2. Send what the server does not have yet.
  const out = [];
  let tooBig = 0;
  for (const { kind, id, payload } of localPayloads(S)) {
    const key = await itemKey(keys, kind, id);
    const h = hash(JSON.stringify(payload));
    if (st.sent[key] === h) continue;
    const blob = await sealItem(keys, key, { k: kind, id, p: payload });
    if (blob.length > MAX_BLOB) { tooBig++; continue; }
    out.push({ key, u: payload.u || 0, blob, h });
  }
  while (out.length) {
    const batch = [];
    let size = 0;
    while (out.length && (!batch.length || size + out[0].blob.length < MAX_BATCH)) { size += out[0].blob.length; batch.push(out.shift()); }
    await post(token, { since: st.rev, pull: false, push: batch.map(({ key, u, blob }) => ({ key, u, blob })) });
    batch.forEach((b) => { st.sent[b.key] = b.h; });
    keep();
  }
  st.at = Date.now();
  keep();
  if (unreadable) problem = unreadable + ' thing(s) from the other phone could not be read.';
  else if (tooBig) problem = tooBig + ' letter(s) have too many photos to sync.';
}

export function syncNow() {
  if (running) { again = true; return running; }
  running = run()
    .catch(() => { problem = navigator.onLine === false ? 'Offline. Sync will try again.' : 'Sync failed. It will try again.'; })
    .finally(() => {
      running = null;
      setStatus();
      if (again) { again = false; schedule(400); }
    });
  return running;
}

function schedule(ms = 1500) {
  clearTimeout(timer);
  timer = setTimeout(syncNow, ms);
}

/* ---------- what the header says ---------- */

function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  return h < 24 ? h + (h === 1 ? ' hour ago' : ' hours ago') : new Date(t).toLocaleDateString();
}

function setStatus(text) {
  const el = $('#syncStatus');
  if (!el) return;
  el.textContent = text
    || (!code ? 'Sync is off'
      : !currentKey() && !saved ? 'Sync waits for the PIN'
        : problem || (st.at ? 'Synced ' + ago(st.at) : 'Not synced yet'));
  const d = $('#sync-detail');
  if (d) d.textContent = el.textContent + '.';
}

/* ---------- the "Keep both phones in step" dialog ---------- */

function drawDialog() {
  if (!$('#sync-off')) { setStatus(); return; }      // a page without the sync dialog
  $('#sync-off').hidden = !!code;
  $('#sync-on').hidden = !code;
  $('#sync-code').textContent = code;
  setStatus();
}

function link(newCode) {
  code = newCode;
  store.set(CODE_KEY, code);
  st = freshState();
  keep();
  drawDialog();
  if (currentKey()) syncNow();
  else toast('Linked. Sync starts once the book is unlocked with the PIN.');
}

export const isLinked = () => !!code;
export const linkCode = () => code;
export const lastSynced = () => st.at;
export const syncProblem = () => problem;

export function openSync() { drawDialog(); openDialog($('#d-sync')); }
export function makeLink() { link(makeCode()); }

export function submitLink(e) {
  e.preventDefault();
  const c = normalizeCode($('#sync-input').value);
  if (!c) { toast('That code does not look right. It has 16 letters and numbers.'); return; }
  $('#sync-input').value = '';
  link(c);
}

export function unlink() {
  if (!confirm('Unlink this phone? Nothing is deleted; it just stops syncing.')) return;
  code = '';
  store.drop(CODE_KEY);
  store.drop(STATE_KEY);
  st = freshState();
  saved = null;
  cached = null;
  kvDel(KEYS_KV);
  drawDialog();
}

// Link this browser with a code typed somewhere other than the sync dialog (the admin page).
export function linkWith(text) {
  const c = normalizeCode(text);
  if (!c) return false;
  link(c);
  return true;
}

export async function syncButton() {
  if (!currentKey() && !(await requireKey())) return;
  await syncNow();
  toast(problem || 'Synced.');
}

export function initSync() {
  onSaved((fromSync) => { if (!fromSync) schedule(); });
  onLockChange((open) => { if (open) syncNow(); else setStatus(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  window.addEventListener('focus', () => syncNow());
  window.addEventListener('online', () => syncNow());
  setInterval(() => setStatus(), 30000);
  setInterval(() => { if (!document.hidden) syncNow(); }, 60000);
  setStatus();
  syncNow();                       // at start: works before the PIN once this phone kept its keys
}
