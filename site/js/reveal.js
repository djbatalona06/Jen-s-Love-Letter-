// The full-screen reveal: a sealed envelope, tap to break the seal, then the paper.
// Used by the advent letters and by letters you write.
import { $, openDialog } from './util.js';

let onDelete = null;

// build(sheetElement) fills the paper. opts.onDelete shows a Delete button.
// opts.theme = { tint, seal } colors the envelope and the wax seal (advent letters).
export function reveal(build, opts = {}) {
  const env = $('#rv-env'), sheet = $('#rv-sheet');
  env.style.setProperty('--env', (opts.theme && opts.theme.tint) || 'var(--pink)');
  env.style.setProperty('--seal', (opts.theme && opts.theme.seal) || 'var(--sage)');
  delete env.dataset.opening;
  env.hidden = false;
  env.style.opacity = '1';
  env.style.transform = '';
  sheet.hidden = true;
  $('#rv-foot').hidden = true;
  sheet.replaceChildren();
  build(sheet);
  onDelete = opts.onDelete || null;
  $('#rv-delete').hidden = !onDelete;
  openDialog($('#d-reveal'));
  env.focus();
}

export function breakSeal() {
  const env = $('#rv-env');
  if (env.dataset.opening) return;
  env.dataset.opening = '1';
  env.style.transform = 'translateY(-30px) scale(1.04)';
  setTimeout(() => {
    env.style.opacity = '0';
    setTimeout(() => {
      env.hidden = true;
      $('#rv-sheet').hidden = false;
      $('#rv-foot').hidden = false;
      $('#rv-sheet').scrollIntoView({ block: 'start' });
    }, 800);
  }, 620);
}

export function deleteFromReveal() {
  if (onDelete) onDelete();
}

// Small DOM builder for the paper: p('text', 'class').
export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
