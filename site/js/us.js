// The Us tab: goals, achievements, notifications, and the optional snow.
import { $, esc, uid, toast } from './util.js';
import { S, save, replaceState } from './store.js';
import { countryCount } from './places.js';
import { readCount } from './letters.js';

// Worked out every time, never stored, so a stored flag can never fall out of step.
const ACH = [
  { id: 'first-page', name: 'First page', desc: 'Write your first letter.', goal: 1, get: (s) => s.letters },
  { id: 'sealed-three', name: 'Sealed three', desc: 'Write three letters.', goal: 3, get: (s) => s.letters },
  { id: 'broken-seal', name: 'Broken seal', desc: 'Open a letter.', goal: 1, get: (s) => s.opened },
  { id: 'half-advent', name: 'Halfway there', desc: 'Open twelve advent letters.', goal: 12, get: (s) => s.advent },
  { id: 'pin-drop', name: 'Pin drop', desc: 'Pin your first place.', goal: 1, get: (s) => s.pins },
  { id: 'cartographer', name: 'Cartographer', desc: 'Pin five places.', goal: 5, get: (s) => s.pins },
  { id: 'passport', name: 'Passport', desc: 'Visit five countries.', goal: 5, get: (s) => s.countries },
  { id: 'globetrotter', name: 'Globetrotter', desc: 'Visit fifteen countries.', goal: 15, get: (s) => s.countries },
  { id: 'around-the-world', name: 'Around the world', desc: 'Visit fifty countries.', goal: 50, get: (s) => s.countries },
  { id: 'date-night', name: 'Date night', desc: 'Finish five date ideas.', goal: 5, get: (s) => s.dateDone },
  { id: 'first-trip', name: 'First trip', desc: 'Finish a trip from the list.', goal: 1, get: (s) => s.tripDone },
  { id: 'goal-getter', name: 'Goal getter', desc: 'Tick off a goal.', goal: 1, get: (s) => s.goalsDone },
  { id: 'shutterbug', name: 'Shutterbug', desc: 'Keep ten photos in the book.', goal: 10, get: (s) => s.photos }
];

function stats() {
  const done = S.bucket.filter((b) => b.done);
  const photos = S.letters.reduce((n, L) => n + (L.nPhotos || 0), 0) + S.pins.reduce((n, p) => n + (p.photo ? 1 : 0), 0);
  return {
    letters: S.letters.length,
    opened: S.letters.filter((L) => L.openedAt).length + readCount(),
    advent: readCount(),
    pins: S.pins.length,
    countries: countryCount(),
    dateDone: done.filter((b) => b.cat === 'date').length,
    tripDone: done.filter((b) => b.cat === 'trip').length,
    goalsDone: S.goals.filter((g) => g.done).length,
    photos
  };
}

const earned = () => { const s = stats(); return new Set(ACH.filter((a) => a.get(s) >= a.goal).map((a) => a.id)); };
let last = new Set();
export const primeAchievements = () => { last = earned(); };

// Call after every save: toast any achievement that just unlocked.
export function announceAchievements() {
  const now = earned();
  const fresh = ACH.filter((a) => now.has(a.id) && !last.has(a.id));
  last = now;
  if (fresh.length) toast('Achievement unlocked: ' + fresh.map((a) => a.name).join(', '));
}

export function renderUs() {
  $('#goalList').innerHTML = S.goals.length ? S.goals.map((g) =>
    '<li class="item' + (g.done ? ' done' : '') + '">' +
    '<input type="checkbox" data-chg="goal-done" data-id="' + esc(g.id) + '"' + (g.done ? ' checked' : '') + ' aria-label="Done: ' + esc(g.name) + '">' +
    '<span class="t">' + esc(g.name) + '</span>' +
    '<button type="button" class="x" data-act="goal-del" data-id="' + esc(g.id) + '" aria-label="Remove ' + esc(g.name) + '">✕</button></li>').join('')
    : '<li class="empty">No goals yet.</li>';

  const s = stats();
  $('#achList').innerHTML = ACH.map((a) => {
    const v = a.get(s), done = v >= a.goal, pct = Math.min(100, Math.round(v / a.goal * 100));
    return '<div class="card' + (done ? ' done' : '') + '"><div class="row between"><strong>' + (done ? '✓ ' : '') + esc(a.name) + '</strong>' +
      '<span class="meta">' + Math.min(v, a.goal) + ' of ' + a.goal + '</span></div><div class="note">' + esc(a.desc) + '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
  }).join('');

  const st = $('#notif-status');
  st.textContent = !('Notification' in window) ? 'This browser cannot show notifications.'
    : Notification.permission === 'granted' ? 'Unlock alerts are on.'
    : Notification.permission === 'denied' ? 'Unlock alerts are blocked in this browser’s settings.'
    : 'Unlock alerts are off. They arrive only while the page is open.';
}

export function addGoal(e) {
  e.preventDefault();
  const f = e.target;
  const name = f.name.value.trim();
  if (!name) return;
  S.goals.push({ id: uid(), u: Date.now(), name, done: false });
  f.reset();
  save();
}

export function toggleGoal(id, on) {
  const g = S.goals.find((x) => x.id === id);
  if (g) { g.done = on; g.u = Date.now(); save(); }
}

export function deleteGoal(id) {
  if (S.letters.some((L) => L.rule && L.rule.goal === id && !L.openedAt)) { toast('A sealed letter is waiting on this goal, so it stays.'); return; }
  replaceState({ ...S, goals: S.goals.filter((g) => g.id !== id) });
  save();
}

export function askNotifications() {
  if (!('Notification' in window)) { toast('This browser cannot show notifications.'); return; }
  Notification.requestPermission().then(renderUs);
}

/* ---------- snow (off by default; skipped for people who prefer less motion) ---------- */

const SNOW_KEY = 'ob-snow';
export function setSnow(on) {
  const box = $('#snow');
  box.replaceChildren();
  if (on) {
    for (let i = 0; i < 36; i++) {
      const f = document.createElement('i');
      f.style.left = Math.random() * 100 + '%';
      f.style.animationDuration = 8 + Math.random() * 10 + 's';
      f.style.animationDelay = -Math.random() * 14 + 's';
      f.style.opacity = String(0.4 + Math.random() * 0.5);
      box.appendChild(f);
    }
  }
  const b = $('#snow-btn');
  b.setAttribute('aria-pressed', String(on));
  b.textContent = 'Snow: ' + (on ? 'on' : 'off');
  try { localStorage.setItem(SNOW_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
}
export function restoreSnow() {
  let on = false;
  try { on = localStorage.getItem(SNOW_KEY) === '1'; } catch (e) { /* ignore */ }
  setSnow(on);
}
export const snowIsOn = () => $('#snow-btn').getAttribute('aria-pressed') === 'true';
