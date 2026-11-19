// The advent letters: 24 cards, a date lock, and the PIN. Words are sealed, so nothing
// readable is on the page until the right PIN opens them.
import { $, esc, toast } from './util.js';
import { CONFIG } from './config.js';
import { now, previewAll } from './clock.js';
import { readLetter, dayIndex } from './crypto.js';
import { getSealed, requireKey, todayIndex, isAdmin, hasKey, hasAdminBox } from './gate.js';
import { reveal, el } from './reveal.js';
import { decorFor, topperSVG, themeFor, lookClasses, extrasHTML } from './decor.js';
import { S, save } from './store.js';

let filter = 'all';

// Which letters were opened lives in the book (S.reads), so it syncs to the other phone.
const isRead = (day) => S.reads.some((r) => r.day === day);

// Letter N unlocks on December N (midnight, in the site's time zone) and then stays open.
// The admin (logged in on admin.html, same tab) can open every letter any day.
const decIndex = (day) => Math.round(Date.UTC(CONFIG.year, 11, day) / 86400000);
export const isUnlocked = (day) => previewAll || isAdmin() || todayIndex() >= decIndex(day);
const daysUntil = (day) => decIndex(day) - todayIndex();

const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

const monthDay = (day) => 'DECEMBER ' + String(day).padStart(2, '0');

function cardHTML(L) {
  const opened = isRead(L.day);
  const open = isUnlocked(L.day);
  const state = opened ? 'opened' : open ? 'ready' : 'locked';
  const n = daysUntil(L.day);
  const foot = opened ? '<span class="open-btn">Read again ' + ARROW + '</span>'
    : open ? '<span class="open-btn">Open me ' + ARROW + '</span>'
    : '<span class="lockline">' + LOCK + ' Opens in ' + n + (n === 1 ? ' day' : ' days') + '</span>';
  const d = decorFor(L.day);
  const cls = 'env-card fest ' + state + ' ' + lookClasses(d);
  return '<button type="button" class="' + cls + '" style="--tilt:' + d.tilt + 'deg" data-act="open-advent" data-day="' + L.day + '"' +
    (open ? '' : ' aria-disabled="true"') + '>' +
    '<span class="face">' + extrasHTML(d) + '<span class="row"><span class="tag">' + monthDay(L.day) + '</span><span class="tag">FOR YOU</span></span>' +
    '<span class="num" aria-hidden="true">' + L.day + '</span>' +
    '<h3>' + esc(L.title) + '</h3>' + foot + '</span>' +
    '<span class="topper" data-topper="' + esc(d.topper) + '">' + topperSVG(d.topper) + '</span></button>';
}

export function renderAdvent() {
  const sealed = getSealed();
  const grid = $('#grid');
  $('#sealedMissing').hidden = !!sealed;
  if (!sealed) { grid.innerHTML = ''; }
  else {
    const list = sealed.letters.filter((L) => filter === 'all' || (isUnlocked(L.day) && !isRead(L.day)));
    grid.innerHTML = list.length ? list.map(cardHTML).join('') : '<p class="empty">Nothing is ready yet. Soon.</p>';
  }
  const total = sealed ? sealed.letters.length : CONFIG.total;
  const n = sealed ? sealed.letters.filter((L) => isRead(L.day)).length : 0;
  $('#counter').textContent = n + ' / ' + total + ' opened';
}

export function setFilter(f) {
  filter = f;
  document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === f)));
  renderAdvent();
}

export function archiveAdvent() {
  const sealed = getSealed();
  if (!sealed) return [];
  return sealed.letters.filter((L) => isRead(L.day))
    .map((L) => '<button type="button" class="chip" data-act="open-advent" data-day="' + L.day + '">Dec ' + L.day + ' · ' + esc(L.title) + '</button>');
}

export async function openAdvent(day) {
  const sealed = getSealed();
  if (!sealed) return;
  const card = document.querySelector('.env-card[data-day="' + day + '"]');
  // On the admin's own browser a date-locked letter asks for the PIN: the admin PIN opens it.
  if (!isUnlocked(day) && hasAdminBox() && !hasKey()) await requireKey();
  if (!isUnlocked(day)) {
    const n = daysUntil(day);
    toast('Letter ' + day + ' opens in ' + n + (n === 1 ? ' day.' : ' days.'));
    if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
    return;
  }
  const entry = sealed.letters.find((L) => L.day === day);
  if (!entry) return;
  const K = await requireKey();
  if (!K) return;
  let data;
  try { data = await readLetter(K, entry); }
  catch (e) { toast('That letter could not be unlocked. Ask the admin to seal them again.'); return; }

  reveal((sheet) => {
    sheet.append(
      el('p', 'day', monthDay(day) + ' · LETTER ' + day),
      el('h3', null, data.title),
      el('p', 'quote', '“' + data.quote + '”'),
      el('p', null, sealed.hello || 'My dearest ' + CONFIG.recipient + ','));
    data.body.forEach((t) => sheet.appendChild(el('p', null, t)));
    const poem = el('div', 'poem');
    data.poem.forEach((t) => poem.appendChild(el('p', null, t)));
    sheet.append(poem, el('p', 'signoff', sealed.signoff || 'Forever yours,\n' + CONFIG.from));
  }, { theme: themeFor(day) });

  if (!isRead(day) && !isAdmin()) {                                   // admin peeks do not count
    S.reads.push({ id: 'day-' + day, day, openedAt: Date.now(), u: Date.now() });
    save();
  }
  renderAdvent();
}
