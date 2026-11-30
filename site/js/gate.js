// The PIN gate. Holds the letters key K in memory (and, for the admin, in this tab's
// sessionStorage). Gone when you press Lock. Letters, letters you write and sync need K.
//
// Admin: after one login on admin.html, this browser keeps K locked with the admin PIN
// (localStorage 'ob-admin-box'; the PIN itself is never stored). Typing the admin PIN in the
// normal PIN box then opens the book as admin, in any tab.
import { $, openDialog, toast } from './util.js';
import { unlockWithPin, openAdminKey, dayIndex, daysLeft, secondsUntilNextDay, unb64, b64 } from './crypto.js';
import { CONFIG } from './config.js';
import { now } from './clock.js';
import { miss, clear, waitLeft, waitText } from './lock.js';

const LOCK_KEY = 'ob-pin-tries';
const ADMIN_HAND_OFF = 'ob-admin-k';      // sessionStorage: K for this tab, admin only
export const ADMIN_BOX = 'ob-admin-box';  // localStorage: K locked with the admin PIN

let sealed = null;
let K = null;
let admin = false;          // true when the key came from the admin page (admin can open every letter)
const listeners = [];
export const onLockChange = (fn) => listeners.push(fn);
const ping = () => listeners.forEach((fn) => fn(!!K));

export const todayIndex = () => dayIndex(now(), CONFIG.tz);
export const getSealed = () => sealed;
export const hasKey = () => !!K;
export const isAdmin = () => admin && !!K;
export const currentKey = () => K;

function adminBox() {
  try { const t = localStorage.getItem(ADMIN_BOX); return t ? JSON.parse(t) : null; } catch (e) { return null; }
}
export const hasAdminBox = () => !!adminBox();

export async function loadSealed() {
  try {
    const r = await fetch('data/letters.sealed.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('missing');
    sealed = await r.json();
  } catch (e) {
    sealed = null;
  }
  // The admin page leaves the key here for this tab only, so the admin can read anything.
  try {
    const t = sessionStorage.getItem(ADMIN_HAND_OFF);
    if (t) { K = unb64(t); admin = true; }
  } catch (e) { /* no session storage */ }
  ping();
  return sealed;
}

// The admin page hands over the key after the admin logs in, so sync and publishing work there.
export function setKey(k, opts = {}) {
  K = k;
  admin = !!opts.admin;
  ping();
}

export function lockNow() {
  K = null;
  admin = false;
  try { sessionStorage.removeItem(ADMIN_HAND_OFF); } catch (e) { /* ignore */ }
  ping();
}

// Ask for the PIN if we do not have the key yet. Resolves K, or null if cancelled.
export function requireKey() {
  if (K) return Promise.resolve(K);
  if (!sealed) { toast('The letters are not sealed yet. Open the admin page first.'); return Promise.resolve(null); }
  const today = todayIndex();
  const box = adminBox();
  if (!box && (today < sealed.startDay || daysLeft(sealed, today) <= 0)) {
    toast('The PINs for today have run out. Ask the admin to seal the letters again.');
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const d = $('#d-gate'), form = $('#gate-form'), input = $('#gate-pin'), msg = $('#gate-msg'), btn = $('#gate-go');
    input.value = '';
    msg.textContent = '';
    btn.disabled = false;
    $('#gate-note').textContent = box
      ? 'Today\'s four digits, or your admin PIN (it opens every letter on this browser).'
      : 'Four digits. It changes every day, and only the admin has it.';

    const done = (val) => {
      form.removeEventListener('submit', onSubmit);
      d.removeEventListener('close', onClose);
      resolve(val);
    };
    const onClose = () => done(null);
    const onSubmit = async (ev) => {
      ev.preventDefault();
      const wait = waitLeft(LOCK_KEY);
      if (wait) { msg.textContent = 'Too many tries. Please wait ' + waitText(wait) + '.'; return; }
      btn.disabled = true;
      msg.textContent = 'Checking…';
      const pin = input.value.trim();
      let got = await unlockWithPin(sealed, pin, todayIndex(), 86400 - secondsUntilNextDay(now(), CONFIG.tz));
      let asAdmin = false;
      if (!got && box) {
        try { got = await openAdminKey(pin, box); asAdmin = true; } catch (e) { got = null; }
      }
      btn.disabled = false;
      if (got) {
        clear(LOCK_KEY);
        K = got;
        if (asAdmin) {
          admin = true;
          try { sessionStorage.setItem(ADMIN_HAND_OFF, b64(K)); } catch (e) { /* no session storage */ }
        }
        form.removeEventListener('submit', onSubmit);
        d.removeEventListener('close', onClose);
        d.close();
        ping();
        resolve(K);
      } else {
        const left = miss(LOCK_KEY);
        msg.textContent = left > 0
          ? 'That PIN does not open the letters. ' + left + (left === 1 ? ' try' : ' tries') + ' left.'
          : 'Too many tries. Please wait ' + waitText(waitLeft(LOCK_KEY)) + '.';
        input.select();
      }
    };
    form.addEventListener('submit', onSubmit);
    d.addEventListener('close', onClose);
    openDialog(d);
    input.focus();
  });
}
