// The book's saved data (letters you wrote, pins, countries, bucket, goals).
// IndexedDB first, localStorage as a fallback. Same shape as the old "Our Book".
import { isImg, toast } from './util.js';
import { PIN_CATS } from './pincats.js';

const DB = 'love-letter-book';
const blank = () => ({ letters: [], pins: [], countries: {}, bucket: [], goals: [] });

export const S = blank();                 // the live state; changed in place
const listeners = [];
let saveT = 0;

export const onChange = (fn) => listeners.push(fn);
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

export function sanitize(s) {
  const arr = (x) => (Array.isArray(x) ? x.filter((i) => i && typeof i === 'object' && typeof i.id === 'string') : []);
  const out = {
    letters: arr(s.letters), pins: arr(s.pins), bucket: arr(s.bucket), goals: arr(s.goals),
    countries: (s.countries && typeof s.countries === 'object') ? s.countries : {}
  };
  out.letters.forEach((L) => {
    if (Array.isArray(L.photos)) L.photos = L.photos.filter(isImg);
    if (!L.rule || typeof L.rule !== 'object') L.rule = { type: 'none' };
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

// Save soon, and tell every screen to redraw.
export function save() {
  emit();
  clearTimeout(saveT);
  saveT = setTimeout(() => writeStore(S), 120);
}

export async function load() {
  const stored = await readStore();
  replaceState(stored && typeof stored === 'object' ? sanitize(stored) : blank());
  emit();
}

/* ---------- backup: save and open a book file ---------- */

export function exportBook() {
  const blob = new Blob([JSON.stringify({ app: 'love-letter-book', v: 2, exported: new Date().toISOString(), state: S }, null, 2)],
    { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'our-book.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Newer edit wins; the earliest open/unlock time wins. Deletes do not travel.
export function mergeLists(a, b) {
  const m = new Map(a.map((x) => [x.id, x]));
  b.forEach((y) => {
    const x = m.get(y.id);
    if (!x) { m.set(y.id, y); return; }
    const merged = Object.assign({}, (y.u || 0) > (x.u || 0) ? y : x);
    ['unlockedAt', 'openedAt'].forEach((k) => {
      if (x[k] || y[k]) merged[k] = Math.min(x[k] || Infinity, y[k] || Infinity);
    });
    m.set(y.id, merged);
  });
  return Array.from(m.values());
}

export function importFile(file) {
  if (!file) return;
  file.text().then((txt) => {
    const parsed = JSON.parse(txt);
    if (!parsed || parsed.app !== 'love-letter-book' || !parsed.state) { toast('That file is not a book.'); return; }
    const other = sanitize(parsed.state);
    replaceState({
      letters: mergeLists(S.letters, other.letters),
      pins: mergeLists(S.pins, other.pins),
      bucket: mergeLists(S.bucket, other.bucket),
      goals: mergeLists(S.goals, other.goals),
      countries: Object.assign({}, other.countries, S.countries)
    });
    toast('Book merged.');
    save();
  }).catch(() => toast('Could not read that file.'));
}
