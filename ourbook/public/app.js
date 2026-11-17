'use strict';
// Our Book: three tabs (Letters, Map, Bucket). The server keeps every rule; this page only shows things.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Builds elements with textContent only, so nothing anyone types can run as code.
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false));
  return n;
};

// Local-only test switches (the server ignores them on the real site): ?now=2026-12-02  ?as=name@example.test
const qs = new URLSearchParams(location.search);
for (const k of ['now', 'as']) if (qs.get(k)) try { sessionStorage.setItem(k, qs.get(k)); } catch {}
const dev = (k) => { try { return qs.get(k) || sessionStorage.getItem(k); } catch { return qs.get(k); } };

async function api(path, method = 'GET', body) {
  const headers = { 'x-tz': Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
  if (method !== 'GET') headers['x-ob'] = '1';
  if (body) headers['content-type'] = 'application/json';
  if (dev('now')) headers['x-now'] = new Date(dev('now')).toISOString();
  if (dev('as')) headers['x-dev-user'] = dev('as');
  const res = await fetch('/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status, data });
  return data;
}
const say = (id, text, bad) => { const n = $(id); n.textContent = text || ''; n.classList.toggle('err', !!bad); };
const ICON = {
  env: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
};
const icon = (k) => { const s = el('span'); s.innerHTML = ICON[k]; return s.firstChild; }; // constant strings only

let me = null;

// ---------- tabs ----------
function show(tab) {
  if (!['letters', 'map', 'bucket'].includes(tab)) tab = 'letters';
  $$('.tab').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $$('.panel').forEach((p) => (p.hidden = p.id !== 'tab-' + tab));
  if (tab === 'map') loadMap();
  if (tab === 'bucket') loadBucket();
}
$$('.tab').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
addEventListener('hashchange', () => show(location.hash.slice(1)));

// ---------- letters ----------
let letters = [], filter = 'all';
const pad = (n) => String(n).padStart(2, '0');
async function loadLetters() {
  letters = await api('letters');
  renderLetters();
}
function renderLetters() {
  const opened = letters.filter((l) => l.state === 'opened');
  $('#counter').textContent = `${opened.length} / 24 opened`;
  const list = filter === 'ready' ? letters.filter((l) => l.state === 'ready') : letters;
  $('#grid').replaceChildren(...list.map(card));
  $('#archiveCount').textContent = `${opened.length} ${opened.length === 1 ? 'letter' : 'letters'} to return to`;
  $('#archiveList').replaceChildren(...opened.map((l) => el('button', { class: 'chip', type: 'button', onclick: () => read(l.day) }, `Dec ${l.day} · ${l.title}`)));
}
function card(l) {
  const when = `DECEMBER ${pad(l.day)}`;
  const foot = l.state === 'locked'
    ? el('div', { class: 'lockline' }, icon('lock'), `Opens in ${l.opensInDays} ${l.opensInDays === 1 ? 'day' : 'days'}`)
    : el('button', { class: 'btn open-btn', type: 'button', onclick: () => read(l.day) }, icon('env'), l.state === 'ready' ? 'OPEN ME' : 'Read again');
  return el('article', { class: `card env ${l.state}` },
    el('div', { class: 'row' }, el('span', { class: 'meta' }, when), el('span', { class: 'tag' }, 'FOR YOU')),
    el('h3', {}, l.title), foot);
}
async function read(day) {
  try {
    const r = await api(`letters/${day}/open`, 'POST'); // the server decides; a sealed letter answers 403
    $('#letterDate').textContent = `DECEMBER ${pad(day)}`;
    $('#letterTitle').textContent = r.title;
    $('#letterBody').textContent = r.body;
    $('#letterDialog').showModal();
    await loadLetters();
  } catch (e) { notice(e.status === 403 ? `Not yet. Come back in ${e.data.opensInDays} days.` : e.message); await loadLetters().catch(() => {}); }
}
$$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
  filter = b.dataset.filter;
  $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  renderLetters();
}));

// ---------- bucket ----------
let bucket = [], cat = 'all', editing = null;
const CAT_COLOR = { ideas: 'var(--butter)', places: 'var(--blue)', dates: 'var(--pink)', goals: 'var(--sage-tint)' };
async function loadBucket() {
  try { bucket = await api('bucket'); renderBucket(); } catch (e) { say('#bucketMsg', e.message, true); }
}
function renderBucket() {
  const items = bucket.filter((b) => cat === 'all' || b.category === cat); // server already puts done ones last
  $('#bucketList').replaceChildren(...items.map((b) => {
    const mine = b.authorEmail === me.email;
    return el('li', { class: `card item ${b.done ? 'done' : ''}` },
      el('input', { type: 'checkbox', checked: b.done, 'aria-label': `Done: ${b.title}`, onchange: (e) => patch(b.id, { done: e.target.checked }) }),
      el('span', { class: 'dot', style: `background:${CAT_COLOR[b.category]}`, title: b.category }),
      el('div', { class: 'grow' }, el('div', { class: 't' }, b.title), b.note && el('div', {}, b.note), el('div', { class: 'by' }, `${b.category} · added by ${b.author}`)),
      mine && el('button', { class: 'btn small', type: 'button', onclick: () => startEdit(b) }, 'Edit'),
      mine && el('button', { class: 'btn small', type: 'button', onclick: () => remove(b.id) }, 'Delete'));
  }));
}
async function patch(id, data) { try { await api(`bucket/${id}`, 'PATCH', data); await loadBucket(); } catch (e) { say('#bucketMsg', e.message, true); loadBucket(); } }
async function remove(id) { try { await api(`bucket/${id}`, 'DELETE'); await loadBucket(); } catch (e) { say('#bucketMsg', e.message, true); } }
function startEdit(b) {
  editing = b.id; $('#bTitle').value = b.title; $('#bNote').value = b.note; $('#bCat').value = b.category;
  $('#bSubmit').textContent = 'Save'; $('#bCancel').hidden = false; $('#bTitle').focus();
}
function endEdit() { editing = null; $('#bucketForm').reset(); $('#bSubmit').textContent = 'Add'; $('#bCancel').hidden = true; }
$('#bCancel').addEventListener('click', endEdit);
$('#bucketForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = { title: $('#bTitle').value, note: $('#bNote').value, category: $('#bCat').value };
  try { await (editing ? api(`bucket/${editing}`, 'PATCH', data) : api('bucket', 'POST', data)); endEdit(); say('#bucketMsg', ''); await loadBucket(); }
  catch (err) { say('#bucketMsg', err.message, true); }
});
$$('[data-cat]').forEach((b) => b.addEventListener('click', () => {
  cat = b.dataset.cat; $$('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderBucket();
}));

// ---------- map ----------
let map, layer, draft = null, drawing = false;
function ensureMap() {
  if (map) return map.invalidateSize();
  map = L.map('map').setView([20, 0], 2);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on('click', (e) => { if (!drawing) return; draft.push([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); drawDraft(); });
}
let draftLayer;
function drawDraft() {
  draftLayer?.remove();
  if (draft.length) draftLayer = L.polygon(draft, { color: $('#shapeColor').value, dashArray: '6' }).addTo(map);
}
function setDrawing(on) {
  drawing = on; draft = on ? [] : null; draftLayer?.remove();
  $('#drawBtn').hidden = on; $('#finishBtn').hidden = !on; $('#cancelBtn').hidden = !on; $('#drawHint').hidden = !on;
  $('#map').style.cursor = on ? 'crosshair' : '';
}
async function loadMap() {
  try {
    const m = await api('map');
    $('#mapGate').hidden = m.member; $('#mapBody').hidden = !m.member;
    if (!m.member) {
      $('#gateText').textContent = m.canCreate ? 'Press the button to make a 4-digit pin. Share it, and the two of you will see the same map.' : 'This map already has a pin. Ask for it and enter it below.';
      $('#makePin').hidden = !m.canCreate;
      return;
    }
    $('#pinValue').textContent = m.pin ?? '----';
    ensureMap();
    layer.clearLayers();
    const bounds = [];
    m.shapes.forEach((s) => {
      const p = L.polygon(s.points, { color: s.color, fillOpacity: .3 }).addTo(layer);
      p.bindTooltip(`${s.label || 'Outline'} · ${s.author}`);
      bounds.push(...s.points);
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
    $('#shapeList').replaceChildren(...m.shapes.map((s) => el('li', { class: 'card item' },
      el('span', { class: 'dot', style: `background:${s.color}` }),
      el('div', { class: 'grow' }, el('div', { class: 't' }, s.label || 'Outline'), el('div', { class: 'by' }, `added by ${s.author}`)),
      s.authorEmail === me.email && el('button', { class: 'btn small', type: 'button', onclick: async () => { try { await api(`map/shapes/${s.id}`, 'DELETE'); loadMap(); } catch (e) { say('#mapMsg', e.message, true); } } }, 'Remove'))));
  } catch (e) { say('#gateMsg', e.message, true); }
}
$('#makePin').addEventListener('click', async () => { try { await api('map/pin', 'POST'); await loadMap(); } catch (e) { say('#gateMsg', e.message, true); } });
$('#newPin').addEventListener('click', async () => { try { const r = await api('map/pin', 'POST'); $('#pinValue').textContent = r.pin; } catch (e) { say('#mapMsg', e.message, true); } });
$('#joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('map/join', 'POST', { pin: $('#joinPin').value }); say('#gateMsg', ''); await loadMap(); } catch (err) { say('#gateMsg', err.message, true); }
});
$('#drawBtn').addEventListener('click', () => setDrawing(true));
$('#cancelBtn').addEventListener('click', () => setDrawing(false));
$('#shapeColor').addEventListener('input', () => draft && drawDraft());
$('#finishBtn').addEventListener('click', async () => {
  if (draft.length < 3) return say('#mapMsg', 'Tap at least three corners.', true);
  try {
    await api('map/shapes', 'POST', { points: draft, color: $('#shapeColor').value, label: $('#shapeLabel').value });
    setDrawing(false); $('#shapeLabel').value = ''; say('#mapMsg', ''); loadMap();
  } catch (e) { say('#mapMsg', e.message, true); }
});

// ---------- save + start ----------
function notice(text) { const n = $('#notice'); n.textContent = text || ''; n.hidden = !text; }
$('#saveBtn').addEventListener('click', async () => {
  try {
    const r = await api('save', 'POST');
    $('#saveStatus').textContent = 'Saved to the cloud';
    $('#saveStatus').title = `Last saved ${new Date(r.savedAt).toLocaleString()}`;
    await Promise.all([loadLetters(), loadBucket()]); // pull the latest from the cloud too
    if (!$('#tab-map').hidden) loadMap();
  } catch (e) { $('#saveStatus').textContent = "Couldn't reach the cloud"; }
});
(async () => {
  try {
    me = await api('me');
    if (me.savedAt) $('#saveStatus').title = `Last saved ${new Date(me.savedAt).toLocaleString()}`;
    await loadLetters();
    show(location.hash.slice(1));
  } catch (e) {
    notice(e.status === 401 ? 'Please sign in to open our book.' : e.message);
  }
})();
