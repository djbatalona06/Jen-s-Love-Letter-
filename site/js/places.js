// The Map tab: an offline dot map for pins, and the 195-country checklist.
import { $, $$, esc, uid, fmtDay, localISO, downscale, here, isImg, openDialog, toast } from './util.js';
import { S, save, replaceState } from './store.js';
import { COUNTRIES } from './countries.js';

export const countryCount = () => COUNTRIES.filter((c) => S.countries[c]).length;

export function buildGraticule() {
  let out = '';
  for (let lng = -150; lng <= 150; lng += 30) out += '<line class="grat" x1="' + (lng + 180) + '" y1="0" x2="' + (lng + 180) + '" y2="180"/>';
  for (let lat = -60; lat <= 60; lat += 30) out += '<line class="grat" x1="0" y1="' + (90 - lat) + '" x2="360" y2="' + (90 - lat) + '"/>';
  out += '<line class="grat eq" x1="0" y1="90" x2="360" y2="90"/>';
  $('#grat').innerHTML = out;
}

export function setMapTab(tab) {
  $('#map-places').hidden = tab !== 'places';
  $('#map-countries').hidden = tab !== 'countries';
  $$('[data-act=map-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
}

export function renderPins() {
  $('#pins').innerHTML = S.pins.map((p) =>
    '<circle class="pin-dot" data-act="pin-detail" data-id="' + esc(p.id) + '" cx="' + (p.lng + 180).toFixed(2) + '" cy="' + (90 - p.lat).toFixed(2) +
    '" r="2.8" tabindex="0" role="button" aria-label="' + esc(p.title) + '"><title>' + esc(p.title) + '</title></circle>').join('');
  const list = $('#pinList');
  list.innerHTML = S.pins.length
    ? S.pins.slice().sort((a, b) => b.date - a.date).map((p) =>
      '<button type="button" class="pin-row" data-act="pin-detail" data-id="' + esc(p.id) + '"><span aria-hidden="true">📍</span>' +
      '<span><strong>' + esc(p.title) + '</strong><span class="meta">' + esc(fmtDay(p.date)) + (p.note ? ' · ' + esc(p.note.slice(0, 60)) : '') + '</span></span></button>').join('')
    : '<p class="empty">No pins yet. Tap the map where you went together.</p>';
}

export function renderCountries() {
  const q = $('#country-q').value.trim().toLowerCase();
  $('#countryCount').textContent = countryCount() + ' of ' + COUNTRIES.length + ' visited';
  const list = COUNTRIES.filter((c) => c.toLowerCase().includes(q));
  $('#countryList').innerHTML = list.length
    ? list.map((c) => '<label class="check"><input type="checkbox" data-chg="country" data-name="' + esc(c) + '"' + (S.countries[c] ? ' checked' : '') + '><span>' + esc(c) + '</span></label>').join('')
    : '<p class="empty">No match.</p>';
}

export function toggleCountry(name, on) {
  if (on) S.countries[name] = true; else delete S.countries[name];
  save();
}

export function openPlaceForm(c) {
  const f = $('#place-form');
  f.reset();
  f.day.value = localISO(new Date());
  if (c) { f.lat.value = c.lat.toFixed(5); f.lng.value = c.lng.toFixed(5); }
  openDialog($('#d-place'));
}

export async function pinHere() {
  toast('Finding you…');
  try { const p = await here(); openPlaceForm({ lat: p.lat, lng: p.lng }); }
  catch (x) { toast('Location is off or was refused. You can still tap the map.'); }
}

export async function fillFormHere() {
  try { const p = await here(); const f = $('#place-form'); f.lat.value = p.lat.toFixed(5); f.lng.value = p.lng.toFixed(5); }
  catch (x) { toast('Location is off or was refused.'); }
}

export async function savePlace(e) {
  e.preventDefault();
  const f = e.target;
  const lat = +f.lat.value, lng = +f.lng.value;
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) { toast('Those coordinates are off the map.'); return; }
  let photo = null;
  if (f.photo.files[0]) { try { photo = await downscale(f.photo.files[0], 800); } catch (x) { /* ignore */ } }
  const p = { id: uid(), u: Date.now(), title: f.title.value.trim(), note: f.note.value.trim(), date: Date.parse(f.day.value + 'T12:00'), lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
  if (photo) p.photo = photo;
  S.pins.push(p);
  f.reset();
  $('#d-place').close();
  toast('Pinned.');
  save();
}

export function placeDetail(id) {
  const p = S.pins.find((x) => x.id === id);
  if (!p) return;
  const body = $('#pv-body');
  body.replaceChildren();
  const h = document.createElement('h2'); h.textContent = p.title;
  const m = document.createElement('p'); m.className = 'note'; m.textContent = fmtDay(p.date) + ' · ' + p.lat.toFixed(3) + ', ' + p.lng.toFixed(3);
  const n = document.createElement('p'); n.textContent = p.note || ''; n.style.whiteSpace = 'pre-wrap';
  body.append(h, m, n);
  if (p.photo && isImg(p.photo)) {
    const img = document.createElement('img'); img.src = p.photo; img.alt = ''; img.style.cssText = 'width:100%;border-radius:11px;margin-top:8px';
    body.appendChild(img);
  }
  const row = document.createElement('div'); row.className = 'row between'; row.style.marginTop = '16px';
  const del = document.createElement('button'); del.className = 'btn danger'; del.textContent = 'Delete pin';
  del.onclick = () => {
    if (!confirm('Delete this pin?')) return;
    replaceState({ ...S, pins: S.pins.filter((x) => x.id !== id) });
    $('#d-place-view').close();
    save();
  };
  const close = document.createElement('button'); close.className = 'btn'; close.textContent = 'Close';
  close.onclick = () => $('#d-place-view').close();
  row.append(del, close);
  body.appendChild(row);
  openDialog($('#d-place-view'));
}

// Click on the empty map = pin there.
export function onMapClick(e, svg) {
  if (e.target.closest('[data-act]')) return;
  const r = svg.getBoundingClientRect();
  openPlaceForm({ lat: 90 - (e.clientY - r.top) / r.height * 180, lng: (e.clientX - r.left) / r.width * 360 - 180 });
}
