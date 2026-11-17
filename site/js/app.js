// Wires everything together: tabs, clicks, forms, and the first load.
import { $, $$, toast } from './util.js';
import { load, onChange, exportBook, importFile } from './store.js';
import { loadSealed, lockNow, onLockChange, hasKey } from './gate.js';
import { renderAdvent, setFilter, archiveAdvent, openAdvent } from './letters.js';
import { renderOwn, archiveOwn, startComposer, saveLetter, onRuleChange, geoIntoLetter, openOwn, checkUnlocks } from './composer.js';
import { buildGraticule, setMapTab, renderPins, renderCountries, toggleCountry, pinHere, fillFormHere, savePlace, placeDetail, onMapClick } from './places.js';
import { renderBucket, setCat, addItem, toggleDone, removeItem, spin, wheelDone } from './bucket.js';
import { renderUs, addGoal, toggleGoal, deleteGoal, askNotifications, setSnow, restoreSnow, snowIsOn, primeAchievements, announceAchievements } from './us.js';
import { breakSeal, deleteFromReveal } from './reveal.js';

/* ---------- drawing ---------- */

function renderArchive() {
  const items = archiveAdvent().concat(archiveOwn());
  $('#archiveCount').textContent = items.length + (items.length === 1 ? ' letter to return to' : ' letters to return to');
  $('#archiveList').innerHTML = items.join('');
}

function render() {
  renderAdvent();
  renderOwn();
  renderArchive();
  renderPins();
  renderCountries();
  renderBucket();
  renderUs();
  announceAchievements();
}

function renderLock(open) {
  $('#lockStatus').textContent = open ? 'Unlocked for this visit' : 'Locked';
  $('#lockBtn').hidden = !open;
}

/* ---------- tabs ---------- */

function showTab(name) {
  $$('.panel').forEach((p) => { p.hidden = p.id !== 'tab-' + name; });
  $$('.tab').forEach((t) => {
    if (t.dataset.tab === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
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
  'pin-here': () => pinHere(),
  'pin-here-form': () => fillFormHere(),
  'pin-detail': (t) => placeDetail(t.dataset.id),
  'bucket-del': (t) => removeItem(t.dataset.id),
  'spin': () => spin(),
  'wheel-done': () => wheelDone(),
  'wheel-again': () => { $('#d-wheel').close(); spin(); },
  'goal-del': (t) => deleteGoal(t.dataset.id),
  'export': () => exportBook(),
  'import-open': () => $('#f-import').click(),
  'notif': () => askNotifications(),
  'snow': () => setSnow(!snowIsOn())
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
  if (t.id === 'f-import') { importFile(t.files[0]); t.value = ''; return; }
  if (t.name === 'ruleType') { onRuleChange(); return; }
  const k = t.dataset.chg;
  if (k === 'country') toggleCountry(t.dataset.name, t.checked);
  else if (k === 'bucket-done') toggleDone(t.dataset.id, t.checked);
  else if (k === 'goal-done') toggleGoal(t.dataset.id, t.checked);
});

document.addEventListener('input', (e) => { if (e.target.id === 'country-q') renderCountries(); });

$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
$('#map').addEventListener('click', (e) => onMapClick(e, $('#map')));
$('#letter-form').addEventListener('submit', saveLetter);
$('#place-form').addEventListener('submit', savePlace);
$('#bucket-form').addEventListener('submit', addItem);
$('#goal-form').addEventListener('submit', addGoal);
$('#lockBtn').addEventListener('click', () => { lockNow(); toast('Locked again.'); });
onLockChange(renderLock);
onChange(render);

/* ---------- start ---------- */

(async function boot() {
  restoreSnow();
  buildGraticule();
  setMapTab('places');
  await load();
  primeAchievements();
  await loadSealed();
  renderLock(hasKey());
  render();
  checkUnlocks();
  setInterval(() => { checkUnlocks(); renderAdvent(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUnlocks(); renderAdvent(); } });
})();
