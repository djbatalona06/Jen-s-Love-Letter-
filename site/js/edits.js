// Letter edits the admin published from the Letter studio (admin.html). They travel to the
// other phone through sync, so a change shows up without a new deploy.
// Pure functions, no page code, so the Node tests can check them.
//
// One edit per letter:   { id: 'day-5', day: 5, entry: {day, title, iv, ct}, look: {...}, u }
//   entry = the letter sealed again with the letters key K (same shape as letters.sealed.json);
//   look  = the card's topper, shape, color and extras (same shape as decor.json).
// One edit for the words around every letter:  { id: 'words', hello, signoff, u }
import { cleanDecor } from './decor.js';
import { CONFIG } from './config.js';

const str = (x, max) => typeof x === 'string' && x.length <= max;

// Make one edit safe to use, or null if it is not an edit at all.
export function cleanEdit(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string') return null;
  const u = typeof e.u === 'number' && isFinite(e.u) ? e.u : 0;
  if (e.id === 'words') {
    const out = { id: 'words', u };
    if (str(e.hello, 200)) out.hello = e.hello;
    if (str(e.signoff, 200)) out.signoff = e.signoff;
    return out;
  }
  const m = /^day-(\d{1,2})$/.exec(e.id);
  if (!m) return null;
  const day = Number(m[1]);
  if (day < 1 || day > 31 || e.day !== day) return null;
  const out = { id: e.id, day, u };
  const en = e.entry;
  if (en && en.day === day && str(en.title, 200) && str(en.iv, 64) && str(en.ct, 200000)) {
    out.entry = { day, title: en.title, iv: en.iv, ct: en.ct };
  }
  if (e.look && typeof e.look === 'object') {
    const look = cleanDecor({ [day]: e.look })[day];
    if (look && Object.keys(look).length) out.look = look;
  }
  return out.entry || out.look ? out : null;
}

export const editFor = (edits, day) => (edits || []).find((e) => e.id === 'day-' + day) || null;

// The letter to show for one day: the published edit if there is one, else the sealed file's.
export function entryFor(sealed, edits, day) {
  const e = editFor(edits, day);
  if (e && e.entry) return e.entry;
  return sealed && Array.isArray(sealed.letters) ? sealed.letters.find((L) => L.day === day) || null : null;
}

// Every advent letter, each one in its newest published version.
export function lettersFor(sealed, edits) {
  if (!sealed || !Array.isArray(sealed.letters)) return [];
  return sealed.letters.map((L) => entryFor(sealed, edits, L.day));
}

// The greeting above every letter and the sign-off below it.
export function wordsFor(sealed, edits) {
  const w = (edits || []).find((e) => e.id === 'words') || {};
  return {
    hello: w.hello || (sealed && sealed.hello) || 'My dearest ' + CONFIG.recipient + ',',
    signoff: w.signoff || (sealed && sealed.signoff) || 'Forever yours,\n' + CONFIG.from
  };
}

// decor.json with the published card looks laid on top.
export function looksWithEdits(base, edits) {
  const out = cleanDecor(base);
  (edits || []).forEach((e) => { if (e.look && e.day) out[e.day] = e.look; });
  return out;
}
