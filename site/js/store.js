// The book's saved data (letters you wrote, pins, countries, bucket, which advent letters
// were opened). IndexedDB first, localStorage as a fallback. sync.js keeps two devices in step.
import { isImg, toast } from './util.js';
import { PIN_CATS } from './pincats.js';
import { removeItem } from './merge.js';
import { cleanEdit } from './edits.js';

const DB = 'love-letter-book';
const OLD_READ = 'jen-advent-read';       // where "opened" advent letters lived before sync
// countries: [{id: name, u}]. reads: [{id: 'day-5', day: 5, openedAt, u}]. gone: tombstones.
// edits: letters the admin changed and published (see edits.js).
const blank = () => ({ letters: [], pins: [], countries: [], bucket: [], reads: [], edits: [], gone: {} });

export const S = blank();                 // the live state; changed in place
const listeners = [];
const savedListeners = [];
let saveT = 0;

export const onChange = (fn) => listeners.push(fn);
export const onSaved = (fn) => savedListeners.push(fn);   // fn(fromSync)
const emit = () => listeners.forEach((fn) => fn());

let dbp = null;
function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

// Small extra values next to the book, e.g. the phone's sync-only keys. A CryptoKey can be
// saved here as it is (IndexedDB keeps it without ever showing its bytes). No localStorage fallback.
export function kvGet(key) {
  return openDB().then((db) => new Promise((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get(key);
    q.onsuccess = () => res(q.result === undefined ? null : q.result);
    q.onerror = () => rej(q.error);
  })).catch(() => null);
}
function kvWrite(key, val, del) {
  return openDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction('kv', 'readwrite');
    if (del) tx.objectStore('kv').delete(key); else tx.objectStore('kv').put(val, key);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  })).catch(() => false);
}
export const kvPut = (key, val) => kvWrite(key, val, false);
export const kvDel = (key) => kvWrite(key, null, true);

function readStore() {
  return openDB().then((db) => new Promise((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get('book');
    q.onsuccess = () => res(q.result || null);
    q.onerror = () => rej(q.error);
  })).catch(() => {
    try { const t = localStorage.getItem(DB); return t ? JSON.parse(t) : null; } catch (e) { return null; }
  });
}

function writeStore(obj) {
  return openDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(obj, 'book');
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  })).catch(() => {
    try { localStorage.setItem(DB, JSON.stringify(obj)); } catch (e) { toast('Could not save. The device may be out of space.'); }
  });
}

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : 0);

export function sanitize(s) {
  s = s && typeof s === 'object' ? s : {};
  const arr = (x) => (Array.isArray(x) ? x.filter((i) => i && typeof i === 'object' && typeof i.id === 'string') : []);
  const out = {
    letters: arr(s.letters), pins: arr(s.pins), bucket: arr(s.bucket),
    reads: arr(s.reads).filter((r) => Number.isInteger(r.day) && r.day >= 1 && r.day <= 31),
    edits: arr(s.edits).map(cleanEdit).filter(Boolean),
    countries: [], gone: {}
  };
  // countries used to be {name: true}; now a list, so a "not visited any more" can sync too
  if (Array.isArray(s.countries)) out.countries = arr(s.countries);
  else if (s.countries && typeof s.countries === 'object') out.countries = Object.keys(s.countries).filter((k) => s.countries[k]).map((id) => ({ id, u: 0 }));
  if (s.gone && typeof s.gone === 'object') Object.keys(s.gone).forEach((k) => { if (/^[a-z]+:/.test(k)) out.gone[k] = num(s.gone[k]); });
  out.letters.forEach((L) => {
    if (Array.isArray(L.photos)) L.photos = L.photos.filter(isImg);
    if (!L.rule || typeof L.rule !== 'object') L.rule = { type: 'none' };
    if (L.rule.type === 'goal') L.rule = { type: 'none' };      // goals are gone: these now open with the PIN
  });
  out.pins.forEach((p) => {
    if (p.photo && !isImg(p.photo)) delete p.photo;
    if (p.cat !== undefined && !PIN_CATS[p.cat]) delete p.cat;     // unknown color: falls back to Date night
  });
  return out;
}

export function replaceState(next) {
  Object.keys(S).forEach((k) => delete S[k]);
  Object.assign(S, next);
}

// Save soon, and tell every screen to redraw. fromSync: the change came from the other device.
export function save(fromSync = false) {
  emit();
  savedListeners.forEach((fn) => fn(fromSync));
  clearTimeout(saveT);
  saveT = setTimeout(() => writeStore(S), 120);
}

// Delete something in a way that also deletes it on the other device.
export function remove(kind, id) {
  removeItem(S, kind, id);
  save();
}

export async function load() {
  const stored = await readStore();
  replaceState(sanitize(stored));
  // Opened advent letters used to be kept apart, on this device only. Move them into the book.
  try {
    const old = JSON.parse(localStorage.getItem(OLD_READ) || '[]');
    if (Array.isArray(old) && old.length) {
      old.filter((d) => Number.isInteger(d) && !S.reads.some((r) => r.day === d))
        .forEach((d) => S.reads.push({ id: 'day-' + d, day: d, openedAt: Date.now(), u: Date.now() }));
      await writeStore(S);
      localStorage.removeItem(OLD_READ);
    }
  } catch (e) { /* storage blocked: nothing to move */ }
  emit();
}
