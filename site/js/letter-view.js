// How an advent letter looks: its card in the grid, and the opened paper.
// Used by the book (letters.js) and by the admin's live preview (admin.js),
// so the preview is exactly what Jen sees.
import { esc } from './util.js';
import { decorFor, topperSVG, lookClasses, extrasHTML } from './decor.js';

const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

export const monthDay = (day) => 'DECEMBER ' + String(day).padStart(2, '0');

// One card. state: 'opened' | 'ready' | 'locked'. daysLeft: shown on a locked card.
export function cardMarkup(L, state, daysLeft = 0) {
  const foot = state === 'opened' ? '<span class="open-btn">Read again ' + ARROW + '</span>'
    : state === 'ready' ? '<span class="open-btn">Open me ' + ARROW + '</span>'
    : '<span class="lockline">' + LOCK + ' Opens in ' + daysLeft + (daysLeft === 1 ? ' day' : ' days') + '</span>';
  const d = decorFor(L.day);
  const cls = 'env-card fest ' + state + ' ' + lookClasses(d);
  return '<button type="button" class="' + cls + '" style="--tilt:' + d.tilt + 'deg" data-act="open-advent" data-day="' + L.day + '"' +
    (state === 'locked' ? ' aria-disabled="true"' : '') + '>' +
    '<span class="face">' + extrasHTML(d) + '<span class="row"><span class="tag">' + monthDay(L.day) + '</span><span class="tag">FOR YOU</span></span>' +
    '<span class="num" aria-hidden="true">' + L.day + '</span>' +
    '<h3>' + esc(L.title) + '</h3>' + foot + '</span>' +
    '<span class="topper" data-topper="' + esc(d.topper) + '">' + topperSVG(d.topper) + '</span></button>';
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// Fill the paper of an opened letter. data = {title, quote, body[], poem[]}, words = {hello, signoff}.
export function fillLetterSheet(sheet, data, words, day) {
  sheet.replaceChildren(
    el('p', 'day', monthDay(day) + ' · LETTER ' + day),
    el('h3', null, data.title),
    el('p', 'quote', '“' + data.quote + '”'),
    el('p', null, words.hello));
  data.body.forEach((t) => sheet.appendChild(el('p', null, t)));
  const poem = el('div', 'poem');
  data.poem.forEach((t) => poem.appendChild(el('p', null, t)));
  sheet.append(poem, el('p', 'signoff', words.signoff));
}
