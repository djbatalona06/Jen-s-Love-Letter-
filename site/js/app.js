// Wires everything together: tabs, clicks, forms, and the first load.
import { $, $$, toast } from './util.js';
import { load, onChange, S } from './store.js';
import { loadSealed, lockNow, onLockChange, hasKey, isAdmin } from './gate.js';
import { renderAdvent, setFilter, archiveAdvent, openAdvent } from './letters.js';
import { renderOwn, archiveOwn, startComposer, saveLetter, onRuleChange, geoIntoLetter, openOwn, checkUnlocks } from './composer.js';
import { setMapTab, setMapView, setBase, onMapShown, onMapHidden, onResize, toggleCat, fillCatSelect, renderPins, renderCountries, toggleCountry, pinHere, fillFormHere, savePlace, placeDetail } from './places.js';
import { renderBucket, renderIdea, saveIdea, setCat, addItem, toggleDone, removeItem, spin, wheelDone } from './bucket.js';
import { initSync, openSync, makeLink, submitLink, unlink, syncButton } from './sync.js';
import { setDecor } from './decor.js';
import { looksWithEdits } from './edits.js';
import { breakSeal, deleteFromReveal } from './reveal.js';

/* ---------- drawing ---------- */

function renderArchive() {
  const items = archiveAdvent().concat(archiveOwn());
  $('#archiveCount').textContent = items.length + (items.length === 1 ? ' letter to return to' : ' letters to return to');
  $('#archiveList').innerHTML = items.join('');
}

let baseDecor = {};       // data/decor.json; published card looks from the admin go on top

function render() {
  setDecor(looksWithEdits(baseDecor, S.edits));
  renderAdvent();
  renderOwn();
  renderArchive();
  renderPins();
  renderCountries();
  renderBucket();
  renderIdea();
}

function renderLock(open) {
  $('#lockStatus').textContent = open ? (isAdmin() ? 'Admin: everything unlocked' : 'Unlocked for this visit') : 'Locked';
  $('#lockBtn').hidden = !open;
  $('#adminBanner').hidden = !isAdmin();
  renderAdvent();
  renderOwn();
}

/* ---------- tabs ---------- */

function showTab(name) {
  $$('.panel').forEach((p) => { p.hidden = p.id !== 'tab-' + name; });
  $$('.tab').forEach((t) => {
    if (t.dataset.tab === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  playEarth(name === 'map');
  if (name === 'map') onMapShown(); else onMapHidden();
}

// The spinning Earth video plays only while the Map tab is open, and never for
// people who asked their device for less motion.
const stillMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function playEarth(on) {
  const v = $('#earth');
  if (!v) return;
  if (on && !stillMotion) v.play().catch(() => { /* autoplay blocked: the poster stays */ });
  else v.pause();
}

/* ---------- events ---------- */

const actions = {
  'open-advent': (t) => openAdvent(Number(t.dataset.day)),
  'open-own': (t) => openOwn(t.dataset.id),
  'new-letter': () => startComposer(),
  'geo-letter': () => geoIntoLetter(),
  'break-seal': () => breakSeal(),
  'delete-letter': () => deleteFromReveal(),
  'close-dialog': (t) => { const d = t.closest('dialog'); if (d) d.close(); },
  'map-tab': (t) => setMapTab(t.dataset.tab),
  'map-view': (t) => setMapView(t.dataset.view),
  'map-base': (t) => setBase(t.dataset.base),
  'pin-cat': (t) => toggleCat(t.dataset.cat),
  'idea-save': () => saveIdea(),
  'pin-here': () => pinHere(),
  'pin-here-form': () => fillFormHere(),
  'pin-detail': (t) => placeDetail(t.dataset.id),
  'bucket-del': (t) => removeItem(t.dataset.id),
  'spin': () => spin(),
  'wheel-done': () => wheelDone(),
  'wheel-again': () => { $('#d-wheel').close(); spin(); },
  'sync-open': () => openSync(),
  'sync-make': () => makeLink(),
  'sync-now': () => syncButton(),
  'sync-unlink': () => unlink()
};

document.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab[data-tab]');
  if (tab) { showTab(tab.dataset.tab); return; }
  const f = e.target.closest('[data-filter]');
  if (f) { setFilter(f.dataset.filter); return; }
  const c = e.target.closest('#tab-bucket [data-cat]');
  if (c && c.tagName === 'BUTTON') { setCat(c.dataset.cat); return; }
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const fn = actions[t.dataset.act];
  if (fn) fn(t);
});

// Enter or Space on the envelope and the map pins does what a click does.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target.closest && e.target.closest('[data-act]');
  if (!t || ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(t.tagName)) return;
  const fn = actions[t.dataset.act];
  if (fn) { e.preventDefault(); fn(t); }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'ruleType') { onRuleChange(); return; }
  const k = t.dataset.chg;
  if (k === 'country') toggleCountry(t.dataset.name, t.checked);
  else if (k === 'bucket-done') toggleDone(t.dataset.id, t.checked);
});

document.addEventListener('input', (e) => { if (e.target.id === 'country-q') renderCountries(); });

$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
$('#letter-form').addEventListener('submit', saveLetter);
$('#place-form').addEventListener('submit', savePlace);
$('#bucket-form').addEventListener('submit', addItem);
$('#sync-form').addEventListener('submit', submitLink);
$('#lockBtn').addEventListener('click', () => { lockNow(); toast('Locked again.'); });
onLockChange(renderLock);
window.addEventListener('resize', onResize);
onChange(render);

/* ---------- start ---------- */

// The card looks the admin chose (data/decor.json). Missing or broken: the usual looks.
async function loadDecor() {
  try {
    const r = await fetch('data/decor.json', { cache: 'no-cache' });
    if (r.ok) baseDecor = await r.json();
  } catch (e) { /* keep the usual looks */ }
}

(async function boot() {
  fillCatSelect();
  setMapTab('places');
  await Promise.all([load(), loadDecor()]);
  initSync();
  await loadSealed();
  renderLock(hasKey());
  render();
  const start = location.hash.slice(1);                 // app shortcuts open #map or #bucket
  if (['letters', 'map', 'bucket'].includes(start)) showTab(start);
  checkUnlocks();
  setInterval(() => { checkUnlocks(); renderAdvent(); renderIdea(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUnlocks(); renderAdvent(); renderIdea(); } });
})();
