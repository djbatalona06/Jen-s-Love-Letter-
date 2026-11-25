// The admin page: choose the admin PIN, log in, see today's rotating PIN, seal the letters,
// and the Letter studio (studio.js): edit any letter and its card, live preview, publish.
import { $, toast } from './util.js';
import { CONFIG } from './config.js';
import { now } from './clock.js';
import {
  createVault, openVault, packVault, pinForDay, sealLetters, dayIndex,
  secondsUntilNextDay, daysLeft, isValidAdminPin, b64, packAdminKey
} from './crypto.js';
import { miss, clear, waitLeft, waitText } from './lock.js';
import { ADMIN_BOX, setKey, lockNow } from './gate.js';
import { load } from './store.js';
import { initSync } from './sync.js';
import { startStudio } from './studio.js';

const TRIES = 'ob-admin-tries';
let vault = null;        // the vault object (public file contents)
let keys = null;         // {S, K}, only after a successful login, only in memory
let sealedOut = null;    // last sealed result, ready to download
let timer = 0;
let decor = {};          // data/decor.json as deployed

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
  setKey(keys.K, { admin: true });          // sync (and publishing) can run on this page now
  $('#tomorrowPin').textContent = '';
  await drawPin();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  await drawSealStatus();
  await startStudio(keys.K, sealedOut || await fetchJSON('data/letters.sealed.json'), decor);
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
  await startStudio(keys.K, sealedOut, decor);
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

$('#logout').addEventListener('click', () => {
  keys = null;
  clearInterval(timer);
  lockNow();
  try { sessionStorage.removeItem('ob-admin-k'); } catch (e) { /* ignore */ }
  location.reload();
});

/* ---------- start ---------- */

(async function boot() {
  [vault, decor] = await Promise.all([fetchJSON('data/vault.json'), fetchJSON('data/decor.json')]);
  decor = decor || {};
  show(vault ? 'v-login' : 'v-setup');
  await load();             // this browser's copy of the book (the published edits live there)
  initSync();
})();
