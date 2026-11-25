// The admin's Letter studio (admin.html): change any advent letter, any day, and see it
// exactly as Jen will (card, envelope, opened letter) while typing. "Publish" seals the letter
// again with the letters key K and sends it through sync, so no new deploy is needed.
//
// Three copies of each letter live here, only in memory:
//   original  = what letters.sealed.json says
//   published = what Jen's phone shows now (original, or the published edit on top)
//   draft     = what is in the boxes right now
import { $, $$, esc, toast } from './util.js';
import { CONFIG } from './config.js';
import { now } from './clock.js';
import { readLetter, sealOneLetter, dayIndex } from './crypto.js';
import { S, save, remove, onChange } from './store.js';
import { decorFor, setDecor, themeFor, TOPPER_NAMES, SHAPES, COLORS, EXTRAS } from './decor.js';
import { editFor, entryFor, wordsFor, looksWithEdits } from './edits.js';
import { cardMarkup, fillLetterSheet } from './letter-view.js';
import { isLinked, linkWith, makeLink, linkCode, syncNow } from './sync.js';

let K = null;
let sealed = null;
let baseDecor = {};
let day = 1;
let pv = 'card';
let started = false;
const original = {};     // day -> {title, quote, body, poem}
const baseLook = {};     // day -> {topper, shape, color, extras} from decor.json
const published = {};    // day -> {letter, look}
const drafts = {};       // day -> {letter, look}
let pubWords = { hello: '', signoff: '' };
let draftWords = null;
const opened = new Map(); // ct -> decrypted letter, so a published edit is opened once

const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pickLook = (d) => ({ topper: d.topper, shape: d.shape, color: d.color, extras: d.extras.slice() });
// Text in the boxes -> lists. Empty lines inside a poem (between verses) are kept.
const trimEnds = (a) => { while (a.length && !a[0]) a.shift(); while (a.length && !a[a.length - 1]) a.pop(); return a; };
const paragraphs = (t) => t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
const poemLines = (t) => trimEnds(t.split('\n').map((x) => x.trim()));
// A letter in the same shape the boxes give back, so "changed?" compares like with like.
const plainOf = (L, d) => ({
  title: String(L.title || '').trim() || 'Letter ' + d,
  quote: String(L.quote || '').trim(),
  body: paragraphs((L.body || []).join('\n\n')),
  poem: poemLines((L.poem || []).join('\n'))
});
const days = () => (sealed ? sealed.letters.map((L) => L.day) : []);
const decIndex = (d) => Math.round(Date.UTC(CONFIG.year, 11, d) / 86400000);
const opt = (v, label, sel) => '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(label) + '</option>';
const nice = (s) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

const draftOf = (d) => drafts[d] || published[d];
const dirty = (d) => !!drafts[d] && !same(drafts[d], published[d]);
const wordsDirty = () => !!draftWords && !same(draftWords, pubWords);
const anyDirty = () => days().some(dirty) || wordsDirty();

/* ---------- start ---------- */

// keyK: the letters key (after the admin logged in). file: letters.sealed.json. decor: data/decor.json.
export async function startStudio(keyK, file, decor) {
  K = keyK;
  sealed = file;
  baseDecor = decor || {};
  const st = $('#st-status');
  if (!sealed || !Array.isArray(sealed.letters) || !sealed.letters.length) {
    st.textContent = 'No sealed letters to edit yet. Seal them below first.';
    $('#st-body').hidden = true;
    return;
  }
  setDecor(baseDecor);
  Object.keys(original).forEach((k) => delete original[k]);
  let bad = 0;
  for (const entry of sealed.letters) {
    baseLook[entry.day] = pickLook(decorFor(entry.day));
    try { original[entry.day] = plainOf(await readLetter(K, entry), entry.day); } catch (e) { bad++; }
  }
  if (bad) { st.textContent = bad + ' letter(s) could not be opened with this vault. Seal them again first.'; $('#st-body').hidden = true; return; }
  if (!days().includes(day)) day = days()[0];
  await refreshPublished();
  st.textContent = 'Pick a letter and type. The preview on the right changes as you type. Nothing reaches Jen until you press Publish.';
  $('#st-body').hidden = false;
  if (!started) wire();
  started = true;
  fillChoices();
  fillFields();
  drawLink();
}

// What Jen's phone shows now. Keeps any unsaved typing; a draft that matched the old
// published version follows the new one (for example an edit that came in from sync).
async function refreshPublished() {
  for (const d of days()) {
    const e = editFor(S.edits, d);
    let letter = original[d];
    if (e && e.entry) {
      if (!opened.has(e.entry.ct)) {
        try { opened.set(e.entry.ct, plainOf(await readLetter(K, e.entry), d)); } catch (x) { opened.set(e.entry.ct, null); }
      }
      letter = opened.get(e.entry.ct) || original[d];
    }
    const look = e && e.look ? Object.assign({}, baseLook[d], e.look) : baseLook[d];
    const next = { letter, look };
    if (drafts[d] && same(drafts[d], published[d])) delete drafts[d];
    published[d] = next;
  }
  const w = wordsFor(sealed, S.edits);
  if (draftWords && same(draftWords, pubWords)) draftWords = null;
  pubWords = { hello: w.hello, signoff: w.signoff };
}

/* ---------- the boxes ---------- */

function dayLabel(d) {
  const left = decIndex(d) - dayIndex(now(), CONFIG.tz);
  const when = left <= 0 ? 'open now' : 'opens Dec ' + d + ', in ' + left + (left === 1 ? ' day' : ' days');
  const mark = dirty(d) ? ' · not published' : editFor(S.edits, d) ? ' · edited' : '';
  return d + ' · ' + draftOf(d).letter.title + ' (' + when + ')' + mark;
}

function fillChoices() {
  $('#ed-day').innerHTML = days().map((d) => opt(d, dayLabel(d), day)).join('');
  const today = dayIndex(now(), CONFIG.tz);
  const dec = Math.min(25, Math.max(0, today - decIndex(1) + 1));
  $('#st-when').innerHTML = opt('0', 'Before December', dec) +
    Array.from({ length: 25 }, (_, i) => opt(String(i + 1), 'December ' + (i + 1) + (i + 1 === dec ? ' (today)' : ''), dec)).join('');
}

function fillFields() {
  const { letter, look } = draftOf(day);
  $('#ed-title').value = letter.title;
  $('#ed-quote').value = letter.quote;
  $('#ed-body').value = letter.body.join('\n\n');
  $('#ed-poem').value = letter.poem.join('\n');
  $('#lk-topper').innerHTML = TOPPER_NAMES.map((t) => opt(t, nice(t), look.topper)).join('');
  $('#lk-shape').innerHTML = SHAPES.map((t) => opt(t, nice(t), look.shape)).join('');
  $('#lk-color').innerHTML = COLORS.map((t) => opt(t, nice(t), look.color)).join('');
  $('#lk-extras').innerHTML = Object.entries(EXTRAS).map(([k, label]) =>
    '<label class="check"><input type="checkbox" value="' + k + '"' + (look.extras.includes(k) ? ' checked' : '') + '> ' + esc(label) + '</label>').join('');
  const w = draftWords || pubWords;
  $('#st-hello').value = w.hello;
  $('#st-signoff').value = w.signoff;
  $('#ed-msg').textContent = '';
  drawSoon();
}

// Everything in the boxes becomes this day's draft.
function readFields() {
  drafts[day] = {
    letter: {
      title: $('#ed-title').value.trim() || 'Letter ' + day,
      quote: $('#ed-quote').value.trim(),
      body: paragraphs($('#ed-body').value),
      poem: poemLines($('#ed-poem').value)
    },
    look: {
      topper: $('#lk-topper').value, shape: $('#lk-shape').value, color: $('#lk-color').value,
      extras: $$('#lk-extras input:checked').map((i) => i.value)
    }
  };
  draftWords = { hello: $('#st-hello').value.trim() || pubWords.hello, signoff: $('#st-signoff').value.trim() || pubWords.signoff };
  drawSoon();
}

/* ---------- the live preview ---------- */

let frame = 0;
function drawSoon() {
  if (frame) return;
  frame = requestAnimationFrame(() => { frame = 0; draw(); });
}

function draw() {
  const { letter } = draftOf(day);
  // Every card look the preview might show: published looks, then today's typing on top.
  const looks = looksWithEdits(baseDecor, S.edits);
  days().forEach((d) => { if (drafts[d]) looks[d] = drafts[d].look; });
  setDecor(looks);

  const jen = Number($('#st-when').value) || 0;
  const unlocked = jen >= day;
  const state = !unlocked ? 'locked' : $('#st-opened').checked ? 'opened' : 'ready';
  $('#lk-preview').innerHTML = cardMarkup({ day, title: letter.title }, state, day - jen);

  const theme = themeFor(day);
  $('#pv-env').style.setProperty('--env', theme.tint);
  $('#pv-env').style.setProperty('--seal', theme.seal);
  fillLetterSheet($('#pv-sheet'), letter, draftWords || pubWords, day);

  $('#pv-frame').classList.toggle('phone', $('#st-phone').checked);
  $$('[data-pv]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pv === pv)));
  $$('[data-pv-panel]').forEach((p) => { p.hidden = p.dataset.pvPanel !== pv; });

  const badge = $('#st-badge');
  const changed = dirty(day) || wordsDirty();
  badge.textContent = changed ? 'Not published yet' : editFor(S.edits, day) ? 'Published edit: this is what Jen sees' : 'The original letter';
  badge.dataset.state = changed ? 'dirty' : editFor(S.edits, day) ? 'edited' : 'original';
  const o = $('#ed-day').selectedOptions[0];
  if (o) o.textContent = dayLabel(day);
}

/* ---------- publish, undo, back to the original ---------- */

async function publish() {
  const msg = $('#ed-msg');
  if (!isLinked()) { drawLink(); msg.textContent = 'Link this browser first (above), then publish.'; return; }
  readFields();
  const d = drafts[day];
  if (!d.letter.body.length) { msg.textContent = 'The letter needs some words.'; return; }
  const btn = $('#st-publish');
  btn.disabled = true;
  msg.textContent = 'Sealing and sending…';
  try {
    const u = Date.now();
    const item = { id: 'day-' + day, day, entry: await sealOneLetter(K, day, d.letter), look: d.look, u };
    upsert(item);
    opened.set(item.entry.ct, clone(d.letter));
    if (wordsDirty()) upsert({ id: 'words', hello: draftWords.hello, signoff: draftWords.signoff, u });
    published[day] = clone(d);
    delete drafts[day];
    if (draftWords) { pubWords = clone(draftWords); draftWords = null; }
    save();
    await syncNow();
    msg.textContent = 'Published. Jen\'s phone shows it the next time it syncs (within a minute while the book is open).';
  } catch (e) {
    msg.textContent = 'Could not publish: ' + (e && e.message || e) + '. Try again.';
  }
  btn.disabled = false;
  drawSoon();
}

function upsert(item) {
  const i = S.edits.findIndex((e) => e.id === item.id);
  if (i >= 0) S.edits[i] = item; else S.edits.push(item);
  delete S.gone['edit:' + item.id];
}

function undo() {
  delete drafts[day];
  draftWords = null;
  fillFields();
  toast('Back to what Jen sees now.');
}

function backToOriginal() {
  if (!confirm('Put letter ' + day + ' back to the original words and look, on Jen\'s phone too?')) return;
  if (editFor(S.edits, day)) remove('edit', 'day-' + day);
  published[day] = { letter: clone(original[day]), look: clone(baseLook[day]) };
  delete drafts[day];
  fillFields();
  syncNow();
  toast('Letter ' + day + ' is the original again.');
}

/* ---------- link this browser to the shared book ---------- */

function drawLink() {
  const linked = isLinked();
  $('#st-link').hidden = linked;
  $('#st-linked').hidden = !linked;
  if (linked) $('#st-linked').textContent = 'Linked to Jen\'s book with code ' + linkCode() + '. Publishing sends letters there.';
}

/* ---------- downloads ---------- */

function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// The sealed letters file with every published edit baked in.
export function permanentSealed() {
  const out = clone(sealed);
  out.letters = out.letters.map((L) => clone(entryFor(sealed, S.edits, L.day)));
  const w = wordsFor(sealed, S.edits);
  out.hello = w.hello;
  out.signoff = w.signoff;
  return out;
}

function clearEdits() {
  if (!S.edits.length) { toast('There are no published edits.'); return; }
  if (!confirm('Clear every published edit? Only do this after the downloaded files are deployed, or Jen sees the old letters again.')) return;
  S.edits.slice().forEach((e) => remove('edit', e.id));
  syncNow();
  toast('Published edits cleared.');
}

/* ---------- events ---------- */

function wire() {
  $('#ed-day').addEventListener('change', () => { readFields(); day = Number($('#ed-day').value); fillFields(); });
  ['#ed-title', '#ed-quote', '#ed-body', '#ed-poem', '#st-hello', '#st-signoff'].forEach((s) => $(s).addEventListener('input', readFields));
  ['#lk-topper', '#lk-shape', '#lk-color', '#lk-extras'].forEach((s) => $(s).addEventListener('change', readFields));
  ['#st-when', '#st-opened', '#st-phone'].forEach((s) => $(s).addEventListener('change', drawSoon));
  $$('[data-pv]').forEach((b) => b.addEventListener('click', () => { pv = b.dataset.pv; drawSoon(); }));
  $('#st-publish').addEventListener('click', publish);
  $('#st-undo').addEventListener('click', undo);
  $('#st-original').addEventListener('click', backToOriginal);
  $('#st-dl-sealed').addEventListener('click', () => sealed && download('letters.sealed.json', permanentSealed()));
  $('#st-dl-decor').addEventListener('click', () => download('decor.json', looksWithEdits(baseDecor, S.edits)));
  $('#st-clear').addEventListener('click', clearEdits);
  $('#st-link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!linkWith($('#st-link-code').value)) { toast('That code does not look right. It has 16 letters and numbers.'); return; }
    $('#st-link-code').value = '';
    drawLink();
  });
  $('#st-link-new').addEventListener('click', () => {
    makeLink();
    drawLink();
    toast('New code made. Type it on Jen\'s phone (Sync, at the top of the book).');
  });
  window.addEventListener('beforeunload', (e) => { if (anyDirty()) { e.preventDefault(); e.returnValue = ''; } });
  // An edit that arrived from sync (or a change on the other tab) updates the studio.
  onChange(async () => {
    if (!K || !sealed) return;
    await refreshPublished();
    drawLink();
    if (!dirty(day)) fillFields(); else drawSoon();
  });
}
