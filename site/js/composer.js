// Letters you write yourselves. Words and photos are locked with the same key K as the
// advent letters, so they need the PIN. They can also wait for a date, a place or a goal.
import { $, $$, esc, uid, fmtDay, fmtWhen, fmtDist, distance, downscale, here, isImg, openDialog, toast, info } from './util.js';
import { S, save, replaceState } from './store.js';
import { requireKey, isAdmin } from './gate.js';
import { encryptJSON, decryptJSON } from './crypto.js';
import { reveal, el } from './reveal.js';

const now = () => Date.now();

function evalUnlock(L) {
  if (L.unlockedAt) return true;                 // once open, always open
  const r = L.rule || { type: 'none' };
  if (r.type === 'none') return true;
  if (r.type === 'date') return now() >= r.at;
  if (r.type === 'goal') { const g = S.goals.find((x) => x.id === r.goal); return !!(g && g.done); }
  return false;                                   // place: only the "I'm here" tap opens it
}

function ruleText(L) {
  const r = L.rule || { type: 'none' };
  if (r.type === 'date') return 'Opens on ' + fmtWhen(r.at);
  if (r.type === 'place') return 'Opens at ' + (r.placeName || 'a place') + ' (within ' + fmtDist(r.radius) + ')';
  if (r.type === 'goal') { const g = S.goals.find((x) => x.id === r.goal); return 'Opens when "' + (g ? g.name : 'a goal') + '" is done'; }
  return 'Opens with the PIN';
}

export function checkUnlocks() {
  const fresh = S.letters.filter((L) => !L.unlockedAt && evalUnlock(L));
  if (!fresh.length) return;
  fresh.forEach((L) => { L.unlockedAt = now(); });
  save();
  toast('A letter is ready to open.');
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('Our Book', { body: 'A letter is ready to open.' }); } catch (e) { /* not allowed here */ }
  }
}

function cardHTML(L) {
  const state = L.openedAt ? 'opened' : (evalUnlock(L) || isAdmin()) ? 'ready' : 'locked';
  const foot = L.openedAt ? 'Opened ' + fmtDay(L.openedAt) : state === 'ready' ? 'Open me →' : (L.hideRule ? 'Keep going.' : ruleText(L));
  return '<button type="button" class="env-card ' + state + '" data-act="open-own" data-id="' + esc(L.id) + '">' +
    '<span class="row"><span class="tag">WRITTEN ' + esc(fmtDay(L.created).toUpperCase()) + '</span><span class="tag">US</span></span>' +
    '<h3>' + (L.openedAt ? esc(L.title) : 'Sealed letter') + '</h3><span class="open-btn">' + esc(foot) + '</span></button>';
}

export function renderOwn() {
  const box = $('#ownList');
  const list = S.letters.slice().sort((a, b) => b.created - a.created);
  box.innerHTML = list.length ? list.map(cardHTML).join('') : '<p class="empty">No letters of your own yet. Write one, then choose when it may be opened.</p>';
}

export const archiveOwn = () => S.letters.filter((L) => L.openedAt).map((L) =>
  '<button type="button" class="chip" data-act="open-own" data-id="' + esc(L.id) + '">' + esc(L.title) + '</button>');

/* ---------- write ---------- */

function syncRuleFields() {
  const f = $('#letter-form');
  $$('[data-rule]', f).forEach((d) => { d.hidden = d.dataset.rule !== f.ruleType.value; });
}

export async function startComposer() {
  const K = await requireKey();
  if (!K) return;
  const f = $('#letter-form');
  f.reset();
  $('#goal-select').innerHTML = S.goals.length
    ? S.goals.map((g) => '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>').join('')
    : '<option value="">Add a goal in Us first</option>';
  $('#geo-status').textContent = 'No place set yet. Stand there and tap.';
  syncRuleFields();
  openDialog($('#d-letter'));
}

export async function saveLetter(e) {
  e.preventDefault();
  const f = e.target;
  const body = f.body.value.trim();
  if (!body) { f.body.focus(); return; }
  const type = f.ruleType.value;
  const rule = { type };
  if (type === 'date') {
    const t = Date.parse(f.when.value);
    if (!t) { toast('Pick a date and time.'); return; }
    rule.at = t;
  }
  if (type === 'place') {
    if (!f.plat.value) { toast('Stand at the place and tap "Use my location" first.'); return; }
    rule.placeName = f.placeName.value.trim() || 'a place';
    rule.lat = +f.plat.value; rule.lng = +f.plng.value; rule.radius = +f.radius.value;
  }
  if (type === 'goal') {
    if (!f.goal.value) { toast('Add a goal in Us first.'); return; }
    rule.goal = f.goal.value;
  }
  const K = await requireKey();
  if (!K) return;

  const photos = [];
  for (const file of Array.from(f.photos.files).slice(0, 8)) {
    try { photos.push(await downscale(file, 1024)); } catch (err) { /* skip a file the browser cannot read */ }
  }
  const L = {
    id: uid(), created: now(), u: now(), title: f.title.value.trim() || 'Untitled letter',
    rule, hideRule: f.hideRule.checked, nPhotos: photos.length,
    box: await encryptJSON(K, { body, photos })
  };
  if (evalUnlock(L)) L.unlockedAt = now();
  S.letters.push(L);
  f.reset();
  $('#d-letter').close();
  toast(type === 'none' ? 'Sealed. It opens with the PIN.' : 'Sealed. It waits for its moment.');
  save();
}

export function onRuleChange() { syncRuleFields(); }

export async function geoIntoLetter() {
  const st = $('#geo-status');
  st.textContent = 'Finding you…';
  try {
    const p = await here();
    const f = $('#letter-form');
    f.plat.value = p.lat.toFixed(6); f.plng.value = p.lng.toFixed(6);
    st.textContent = 'Place set (±' + Math.round(p.acc) + ' m).';
  } catch (x) { st.textContent = 'Location is off or was refused.'; }
}

/* ---------- open ---------- */

async function imHere(id) {
  const L = S.letters.find((x) => x.id === id);
  if (!L || L.rule.type !== 'place') return;
  try {
    const p = await here();
    const d = distance(p, L.rule);
    if (d <= L.rule.radius) {
      L.unlockedAt = now(); save();
      info({ title: 'You made it', text: 'The letter is ready. Find it under "Letters we wrote".' });
    } else toast('Not there yet. About ' + fmtDist(d) + ' away.');
  } catch (x) { toast('Location is off or was refused.'); }
}

export async function openOwn(id) {
  checkUnlocks();
  const L = S.letters.find((x) => x.id === id);
  if (!L) return;
  if (!evalUnlock(L) && !isAdmin()) {          // the admin may peek at any letter
    const actions = L.rule.type === 'place' ? [{ label: 'I’m here', kind: 'solid', run: () => imHere(L.id) }] : [];
    info({ title: 'Still sealed', text: L.hideRule ? 'Keep going. It opens when its time comes.' : ruleText(L), actions });
    return;
  }
  const K = await requireKey();
  if (!K) return;

  let data;
  try {
    if (L.box && L.box.salt) { toast('This letter used the old passphrase lock and cannot be opened here.'); return; }
    if (L.box) data = await decryptJSON(K, L.box);
    else {                                       // came in from the old book as plain text: lock it now
      data = { body: L.body || '', photos: L.photos || [] };
      L.box = await encryptJSON(K, data);
      L.body = undefined; L.photos = undefined; L.u = now();
    }
  } catch (e) { toast('That letter could not be unlocked.'); return; }

  reveal((sheet) => {
    sheet.append(el('p', 'day', 'WRITTEN ' + fmtDay(L.created).toUpperCase()), el('h3', null, L.title), el('p', null, data.body));
    (data.photos || []).forEach((src) => {
      if (!isImg(src)) return;
      const img = document.createElement('img');
      img.src = src; img.alt = '';
      sheet.appendChild(img);
    });
  }, {
    onDelete: () => {
      if (!confirm('Delete this letter for good? It will not disappear from another device until that device is merged again.')) return;
      replaceState({ ...S, letters: S.letters.filter((x) => x.id !== id) });
      $('#d-reveal').close();
      save();
    }
  });
  if (!L.openedAt && !isAdmin()) L.openedAt = now();   // an admin peek does not count as opened
  save();
}
