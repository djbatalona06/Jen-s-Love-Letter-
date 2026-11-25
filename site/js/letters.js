// The advent letters: 24 cards, a date lock, and the PIN. Words are sealed, so nothing
// readable is on the page until the right PIN opens them.
import { $, esc, toast } from './util.js';
import { CONFIG } from './config.js';
import { now, previewAll } from './clock.js';
import { readLetter } from './crypto.js';
import { getSealed, requireKey, todayIndex, isAdmin, hasKey, hasAdminBox } from './gate.js';
import { reveal } from './reveal.js';
import { themeFor } from './decor.js';
import { S, save } from './store.js';
import { entryFor, lettersFor, wordsFor } from './edits.js';
import { cardMarkup, fillLetterSheet } from './letter-view.js';

let filter = 'all';

// Which letters were opened lives in the book (S.reads), so it syncs to the other phone.
const isRead = (day) => S.reads.some((r) => r.day === day);

// Letter N unlocks on December N (midnight, in the site's time zone) and then stays open.
// The admin (logged in on admin.html, same tab) can open every letter any day.
const decIndex = (day) => Math.round(Date.UTC(CONFIG.year, 11, day) / 86400000);
export const isUnlocked = (day) => previewAll || isAdmin() || todayIndex() >= decIndex(day);
const daysUntil = (day) => decIndex(day) - todayIndex();

function cardHTML(L) {
  const state = isRead(L.day) ? 'opened' : isUnlocked(L.day) ? 'ready' : 'locked';
  return cardMarkup(L, state, daysUntil(L.day));
}

export function renderAdvent() {
  const sealed = getSealed();
  const grid = $('#grid');
  $('#sealedMissing').hidden = !!sealed;
  if (!sealed) { grid.innerHTML = ''; }
  else {
    const list = lettersFor(sealed, S.edits).filter((L) => filter === 'all' || (isUnlocked(L.day) && !isRead(L.day)));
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
  return lettersFor(sealed, S.edits).filter((L) => isRead(L.day))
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
  const entry = entryFor(sealed, S.edits, day);
  if (!entry) return;
  const K = await requireKey();
  if (!K) return;
  let data;
  try { data = await readLetter(K, entry); }
  catch (e) { toast('That letter could not be unlocked. Ask the admin to seal them again.'); return; }

  reveal((sheet) => fillLetterSheet(sheet, data, wordsFor(sealed, S.edits), day), { theme: themeFor(day) });

  if (!isRead(day) && !isAdmin()) {                                   // admin peeks do not count
    S.reads.push({ id: 'day-' + day, day, openedAt: Date.now(), u: Date.now() });
    save();
  }
  renderAdvent();
}
