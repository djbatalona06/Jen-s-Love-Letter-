// The Bucket tab: ideas to do together, filters, and the date roulette.
import { $, $$, esc, uid, rand, openDialog, toast } from './util.js';
import { S, save, replaceState } from './store.js';
import { todaysIdea } from './ideas.js';

export const CAT = { date: 'Date idea', trip: 'Trip', country: 'Country', other: 'Other' };
let cat = 'all';
let wheelId = null;
let spinning = false;

const pool = () => S.bucket.filter((b) => !b.done && (cat === 'all' || b.cat === cat));

export function setCat(c) { cat = c; renderBucket(); }

export function renderBucket() {
  $$('#tab-bucket [data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
  $('#spin-btn').disabled = pool().length === 0;
  const items = S.bucket.filter((b) => cat === 'all' || b.cat === cat);
  const box = $('#bucketList');
  if (!items.length) { box.innerHTML = '<li class="empty">Nothing here yet. Add the first idea above.</li>'; return; }
  const open = items.filter((b) => !b.done).sort((a, b) => a.created - b.created);
  const done = items.filter((b) => b.done).sort((a, b) => b.u - a.u);
  const row = (b) => '<li class="item' + (b.done ? ' done' : '') + '">' +
    '<input type="checkbox" data-chg="bucket-done" data-id="' + esc(b.id) + '"' + (b.done ? ' checked' : '') + ' aria-label="Done: ' + esc(b.text) + '">' +
    '<span class="dot ' + esc(b.cat) + '" title="' + esc(CAT[b.cat] || 'Other') + '"></span>' +
    '<span class="t">' + esc(b.text) + '</span>' +
    '<button type="button" class="x" data-act="bucket-del" data-id="' + esc(b.id) + '" aria-label="Delete ' + esc(b.text) + '">✕</button></li>';
  box.innerHTML = open.map(row).join('') + (done.length ? '<li class="label">DONE</li>' + done.map(row).join('') : '');
}

export function addItem(e) {
  e.preventDefault();
  const f = e.target;
  const text = f.text.value.trim();
  if (!text) return;
  S.bucket.push({ id: uid(), created: Date.now(), u: Date.now(), text, cat: f.cat.value, done: false });
  f.text.value = '';
  save();
}

export function toggleDone(id, on) {
  const b = S.bucket.find((x) => x.id === id);
  if (b) { b.done = on; b.u = Date.now(); save(); }
}

export function removeItem(id) {
  if (!confirm('Remove this from the list?')) return;
  replaceState({ ...S, bucket: S.bucket.filter((b) => b.id !== id) });
  save();
}

export function spin() {
  if (spinning) return;
  const p = pool();
  if (!p.length) { toast('Nothing left to spin here. Add an idea or untick one.'); return; }
  spinning = true;
  const d = $('#d-wheel'), name = $('#wheel-name'), acts = $('#wheel-actions');
  acts.hidden = true;
  name.classList.remove('landed');
  openDialog(d);
  const winner = p[rand(p.length)];
  const steps = 26 + rand(10);
  let i = 0;
  const tick = () => {
    if (i >= steps) {
      name.textContent = winner.text;
      name.classList.add('landed');
      acts.hidden = false;
      wheelId = winner.id;
      spinning = false;
      return;
    }
    name.textContent = p[rand(p.length)].text;
    i++;
    const t = i / steps;
    setTimeout(tick, 45 + t * t * 280);
  };
  tick();
}

export function wheelDone() {
  const b = S.bucket.find((x) => x.id === wheelId);
  if (b) { b.done = true; b.u = Date.now(); }
  $('#d-wheel').close();
  toast('Done. Nice.');
  save();
}

/* ---------- today's date idea ---------- */

const ideaSaved = (t) => S.bucket.some((b) => b.text === t);

export function renderIdea() {
  const t = todaysIdea();
  $('#idea-text').textContent = t;
  const btn = $('#idea-save'), saved = ideaSaved(t);
  btn.disabled = saved;
  btn.textContent = saved ? 'In our bucket ✓' : 'Save to our bucket';
}

export function saveIdea() {
  const t = todaysIdea();
  if (ideaSaved(t)) return;
  S.bucket.push({ id: uid(), created: Date.now(), u: Date.now(), text: t, cat: 'date', done: false });
  toast('Saved to the bucket.');
  save();
}
