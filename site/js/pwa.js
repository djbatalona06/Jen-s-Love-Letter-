// Makes Our Book an app you can put on your phone's home screen (a PWA).
//   - registers the service worker (sw.js), which keeps a copy so the book opens offline;
//   - when a new version is ready, shows "Refresh" (it never reloads by itself mid-letter);
//   - shows an "Install app" button: Android and Chrome get the real install prompt,
//     iPhone Safari gets the three steps (Share, then Add to Home Screen), and it hides once installed.
import { $, openDialog } from './util.js';

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferred = null;           // Android/Chrome's saved install prompt

function showUpdate(worker) {
  const bar = $('#updateBar');
  if (!bar) { worker.postMessage('skip-waiting'); return; }
  bar.hidden = false;
  $('#updateGo').onclick = () => { bar.hidden = true; worker.postMessage('skip-waiting'); };
}

async function register() {
  if (!('serviceWorker' in navigator)) return;
  let reg;
  try { reg = await navigator.serviceWorker.register('sw.js'); } catch (e) { return; }
  const hadController = !!navigator.serviceWorker.controller;
  if (reg.waiting && hadController) showUpdate(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    if (!w) return;
    w.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
    });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  // Look for a new version when the app comes back into view (phones keep apps open for days).
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}

function setupInstall() {
  const btn = $('#installBtn');
  if (!btn || installed()) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; deferred = null; });
  if (isIOS()) btn.hidden = false;
  btn.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      btn.hidden = true;
    } else {
      openDialog($('#d-install'));
    }
  });
}

register();
setupInstall();
