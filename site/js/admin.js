// The admin page: choose the admin PIN, log in, see today's rotating PIN, seal the letters,
// edit one letter's words, and choose each card's look (data/decor.json).
import { $, esc, toast } from './util.js';
import { CONFIG } from './config.js';
import { now } from './clock.js';
import {
  createVault, openVault, packVault, pinForDay, sealLetters, dayIndex,
  secondsUntilNextDay, daysLeft, isValidAdminPin, b64, packAdminKey, readLetter, sealOneLetter
} from './crypto.js';
import { miss, clear, waitLeft, waitText } from './lock.js';
import { ADMIN_BOX } from './gate.js';
import { decorFor, setDecor, cleanDecor, lookClasses, extrasHTML, topperSVG, TOPPER_NAMES, SHAPES, COLORS, EXTRAS } from './decor.js';

const TRIES = 'ob-admin-tries';
let vault = null;        // the vault object (public file contents)
let keys = null;         // {S, K}, only after a successful login, only in memory
let sealedOut = null;    // last sealed result, ready to download
let timer = 0;
let working = null;      // the letters file the editor changes (a copy; downloaded when done)
let plainCache = {};     // day -> {title, quote, body, poem}, only in memory
let looks = {};          // decor.json being edited

// Remember the admin on this browser: K locked with the admin PIN (never the PIN itself).
async function rememberAdmin(K, pin) {
  try { localStorage.setItem(ADMIN_BOX, JSON.stringify(await packAdminKey(K, pin))); } catch (e) { /* storage blocked */ }
}

const show = (id) => ['v-setup', 'v-login', 'v-panel'].forEach((v) => { $('#' + v).hidden = v !== id; });
const today = () => dayIndex(now(), CONFIG.tz);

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

async function fetchJSON(path) {
  try {
    const r = await fetch(path, { cache: 'no-cache' });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}

/* ---------- setup and login ---------- */

$('#setup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('#setup-pin').value, b = $('#setup-pin2').value, msg = $('#setup-msg');
  if (!isValidAdminPin(a)) { msg.textContent = 'Use 4 to 8 digits.'; return; }
  if (a !== b) { msg.textContent = 'The two PINs do not match.'; return; }
  msg.textContent = 'Creating…';
  const made = await createVault(a);
  vault = made.vault;
  keys = { S: made.S, K: made.K };
  await rememberAdmin(made.K, a);
  $('#setup-pin').value = $('#setup-pin2').value = '';
  msg.textContent = '';
  await enterPanel();
  toast('Vault created. Seal the letters next.');
});

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#login-msg'), btn = $('#login-go');
  const wait = waitLeft(TRIES);
  if (wait) { msg.textContent = 'Too many tries. Please wait ' + waitText(wait) + '.'; return; }
  btn.disabled = true;
  msg.textContent = 'Checking…';
  try {
    const pin = $('#login-pin').value;
    keys = await openVault(pin, vault);
    await rememberAdmin(keys.K, pin);
    clear(TRIES);
    $('#login-pin').value = '';
    msg.textContent = '';
    await enterPanel();
  } catch (err) {
    const left = miss(TRIES);
    msg.textContent = left > 0 ? 'That is not the admin PIN. ' + left + ' tries left.' : 'Too many tries. Please wait ' + waitText(waitLeft(TRIES)) + '.';
  }
  btn.disabled = false;
});

/* ---------- panel ---------- */

async function enterPanel() {
  show('v-panel');
  // Hand the letters key to the reader for this tab only, so the admin can read anything.
  try { sessionStorage.setItem('ob-admin-k', b64(keys.K)); } catch (e) { /* no session storage */ }
  $('#tomorrowPin').textContent = '';
  await drawPin();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  await drawSealStatus();
  await loadEditor(sealedOut || await fetchJSON('data/letters.sealed.json'));
}

async function drawPin() {
  $('#todayPin').textContent = await pinForDay(keys.S, today());
  tick();
}

function tick() {
  const s = secondsUntilNextDay(now(), CONFIG.tz);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  $('#pinCountdown').textContent = 'Changes in ' + h + 'h ' + String(m).padStart(2, '0') + 'm ' + String(sec).padStart(2, '0') + 's (midnight, ' + CONFIG.tz.replace('_', ' ') + ').';
  if (s >= 86399) drawPin();      // a new day began
}

$('#copyPin').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#todayPin').textContent); toast('Copied.'); }
  catch (e) { toast('Could not copy. Select the number instead.'); }
});

$('#showTomorrow').addEventListener('click', async () => {
  $('#tomorrowPin').textContent = 'Tomorrow: ' + await pinForDay(keys.S, today() + 1);
});

async function drawSealStatus() {
  const sealed = await fetchJSON('data/letters.sealed.json');
  const el = $('#sealStatus');
  if (!sealed) { el.textContent = 'No sealed letters are published yet. Choose your letters file below and seal them.'; return; }
  const left = daysLeft(sealed, today());
  el.textContent = sealed.letters.length + ' letters are sealed. PINs are covered for ' + Math.max(0, left) + ' more days.' +
    (left < 60 ? ' That is getting short: seal again soon.' : '');
}

$('#sealGo').addEventListener('click', async () => {
  const file = $('#plainFile').files[0], msg = $('#sealMsg'), bar = $('#sealBar');
  if (!file) { msg.textContent = 'Choose your letters file first.'; return; }
  let plain;
  try {
    const j = JSON.parse(await file.text());
    plain = Array.isArray(j) ? j : j.letters;
    const ok = Array.isArray(plain) && plain.length > 0 && plain.every((L) =>
      Number.isInteger(L.day) && typeof L.title === 'string' && typeof L.quote === 'string' && Array.isArray(L.body) && Array.isArray(L.poem));
    if (!ok) throw new Error('shape');
  } catch (e) { msg.textContent = 'That file is not a letters file (needs day, title, quote, body, poem).'; return; }

  const count = Math.max(30, Math.min(1500, Number($('#sealDays').value) || 730));
  $('#sealGo').disabled = true;
  bar.hidden = false; bar.value = 0;
  msg.textContent = 'Sealing. This takes a minute; please keep this page open.';
  sealedOut = await sealLetters({
    S: keys.S, K: keys.K, plain, startDay: today(), count, tz: CONFIG.tz,
    hello: 'My dearest ' + CONFIG.recipient + ',', signoff: 'Forever yours,\n' + CONFIG.from,
    onProgress: (done, total) => { bar.value = Math.round(done / total * 100); }
  });
  bar.hidden = true;
  $('#sealGo').disabled = false;
  $('#sealOut').hidden = false;
  msg.textContent = 'Sealed ' + plain.length + ' letters for ' + count + ' days. Download both files below.';
  await loadEditor(sealedOut);
});

$('#dlSealed').addEventListener('click', () => sealedOut && download('letters.sealed.json', sealedOut));
$('#dlVault').addEventListener('click', () => download('vault.json', vault));

$('#change-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pin = $('#newPin').value, msg = $('#change-msg');
  if (!isValidAdminPin(pin)) { msg.textContent = 'Use 4 to 8 digits.'; return; }
  vault = await packVault(keys.S, keys.K, pin);
  $('#newPin').value = '';
  download('vault.json', vault);
  msg.textContent = 'New vault.json downloaded. Replace site/data/vault.json with it and deploy.';
});

$('#forget').addEventListener('click', () => {
  try { localStorage.removeItem(ADMIN_BOX); sessionStorage.removeItem('ob-admin-k'); } catch (e) { /* ignore */ }
  toast('This browser no longer remembers you. The admin PIN box in the book is gone.');
});

/* ---------- edit one letter's words ---------- */

const linesOf = (t, sep) => t.split(sep).map((x) => x.trim()).filter(Boolean);

async function loadEditor(file) {
  const st = $('#ed-status');
  plainCache = {};
  if (!file || !Array.isArray(file.letters) || !file.letters.length) { st.textContent = 'No sealed letters to edit yet.'; $('#ed-form').hidden = true; return; }
  working = JSON.parse(JSON.stringify(file));
  let bad = 0;
  for (const entry of working.letters) {
    try { plainCache[entry.day] = await readLetter(keys.K, entry); } catch (e) { bad++; }
  }
  if (bad) { st.textContent = bad + ' letter(s) could not be opened with this vault. Seal them again first.'; $('#ed-form').hidden = true; return; }
  st.textContent = 'Pick a letter, change the words, press Save. Nothing is published until you deploy the downloaded file.';
  $('#ed-day').innerHTML = working.letters.map((L) => '<option value="' + L.day + '">' + L.day + ' · ' + esc(L.title) + '</option>').join('');
  $('#ed-form').hidden = false;
  $('#ed-dl').disabled = true;
  fillEditor();
}

function fillEditor() {
  const L = plainCache[Number($('#ed-day').value)];
  if (!L) return;
  $('#ed-title').value = L.title;
  $('#ed-quote').value = L.quote;
  $('#ed-body').value = L.body.join('\n\n');
  $('#ed-poem').value = L.poem.join('\n');
  $('#ed-msg').textContent = '';
}

$('#ed-day').addEventListener('change', fillEditor);

$('#ed-save').addEventListener('click', async () => {
  const day = Number($('#ed-day').value), msg = $('#ed-msg');
  const L = {
    title: $('#ed-title').value.trim() || 'Letter ' + day,
    quote: $('#ed-quote').value.trim(),
    body: linesOf($('#ed-body').value, /\n\s*\n/),
    poem: linesOf($('#ed-poem').value, /\n/)
  };
  if (!L.body.length) { msg.textContent = 'The letter needs some words.'; return; }
  const i = working.letters.findIndex((x) => x.day === day);
  working.letters[i] = await sealOneLetter(keys.K, day, L);
  plainCache[day] = { day, ...L };
  $('#ed-day').options[$('#ed-day').selectedIndex].textContent = day + ' · ' + L.title;
  $('#ed-dl').disabled = false;
  msg.textContent = 'Letter ' + day + ' sealed again. Download the file when you are done.';
});

$('#ed-dl').addEventListener('click', () => working && download('letters.sealed.json', working));

/* ---------- card looks (data/decor.json) ---------- */

const opt = (v, label, sel) => '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(label) + '</option>';
const nice = (s) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
let titles = {};

function drawPreview() {
  const day = Number($('#lk-day').value), d = decorFor(day);
  $('#lk-preview').innerHTML = '<div class="env-card fest ready ' + lookClasses(d) + '" style="--tilt:' + d.tilt + 'deg">' +
    '<span class="face">' + extrasHTML(d) + '<span class="row"><span class="tag">DECEMBER ' + String(day).padStart(2, '0') + '</span><span class="tag">FOR YOU</span></span>' +
    '<span class="num" aria-hidden="true">' + day + '</span><h3>' + esc(titles[day] || 'Letter ' + day) + '</h3>' +
    '<span class="open-btn">Open me</span></span><span class="topper" data-topper="' + esc(d.topper) + '">' + topperSVG(d.topper) + '</span></div>';
}

function fillLooks() {
  const d = decorFor(Number($('#lk-day').value));
  $('#lk-topper').innerHTML = TOPPER_NAMES.map((t) => opt(t, nice(t), d.topper)).join('');
  $('#lk-shape').innerHTML = SHAPES.map((t) => opt(t, nice(t), d.shape)).join('');
  $('#lk-color').innerHTML = COLORS.map((t) => opt(t, nice(t), d.color)).join('');
  $('#lk-extras').innerHTML = Object.entries(EXTRAS).map(([k, label]) =>
    '<label class="check"><input type="checkbox" value="' + k + '"' + (d.extras.includes(k) ? ' checked' : '') + '> ' + esc(label) + '</label>').join('');
  drawPreview();
}

function pickLook() {
  const day = Number($('#lk-day').value);
  looks[day] = {
    topper: $('#lk-topper').value, shape: $('#lk-shape').value, color: $('#lk-color').value,
    extras: [...$('#lk-extras').querySelectorAll('input:checked')].map((i) => i.value)
  };
  setDecor(looks);
  drawPreview();
}

['#lk-topper', '#lk-shape', '#lk-color', '#lk-extras'].forEach((s) => $(s).addEventListener('change', pickLook));
$('#lk-day').addEventListener('change', fillLooks);
$('#lk-reset').addEventListener('click', () => { delete looks[Number($('#lk-day').value)]; setDecor(looks); fillLooks(); });
$('#lk-dl').addEventListener('click', () => download('decor.json', looks));

async function bootLooks() {
  looks = cleanDecor(await fetchJSON('data/decor.json'));
  setDecor(looks);
  const sealed = await fetchJSON('data/letters.sealed.json');
  (sealed && sealed.letters || []).forEach((L) => { titles[L.day] = L.title; });
  $('#lk-day').innerHTML = Array.from({ length: CONFIG.total }, (_, i) => opt(String(i + 1), String(i + 1) + (titles[i + 1] ? ' · ' + titles[i + 1] : ''), '7')).join('');
  fillLooks();
}

$('#logout').addEventListener('click', () => {
  keys = null;
  clearInterval(timer);
  try { sessionStorage.removeItem('ob-admin-k'); } catch (e) { /* ignore */ }
  location.reload();
});

/* ---------- start ---------- */

(async function boot() {
  vault = await fetchJSON('data/vault.json');
  show(vault ? 'v-login' : 'v-setup');
  await bootLooks();
})();
