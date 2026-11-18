// The Map tab: a real map (Leaflet) or a 3D globe for pins, plus the 195-country checklist.
// Pins are color-coded by kind (see pincats.js) and each one can carry a note.
import { $, $$, esc, uid, fmtDay, localISO, downscale, here, isImg, openDialog, toast } from './util.js';
import { S, save, replaceState } from './store.js';
import { COUNTRIES } from './countries.js';
import { PIN_CATS, catOf, colorOf } from './pincats.js';
import { showGlobe, drawGlobe, resizeGlobe } from './globe.js';

export const countryCount = () => COUNTRIES.filter((c) => S.countries[c]).length;

let map = null;            // the Leaflet map, made the first time the Map tab opens
let layer = null;          // the group that holds the pin markers
let view = 'flat';         // 'flat' or 'globe'
const hiddenCats = new Set();

const visiblePins = () => S.pins.filter((p) => !hiddenCats.has(catOf(p)));

/* ---------- the two sub-tabs and the two views ---------- */

export function setMapTab(tab) {
  $('#map-places').hidden = tab !== 'places';
  $('#map-countries').hidden = tab !== 'countries';
  $$('[data-act=map-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
  if (tab === 'places') onMapShown();
}

export function setMapView(v) {
  view = v;
  $$('[data-act=map-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  $('#map').hidden = v !== 'flat';
  $('#globe').hidden = v !== 'globe';
  $('#map-hint').textContent = v === 'flat' ? 'or tap the map to pin somewhere else' : 'or tap the globe to pin somewhere else';
  onMapShown();
}

// Leaflet cannot measure itself while hidden, so build it (or re-measure) once it is visible.
export function onMapShown() {
  if ($('#tab-map').hidden || $('#map-places').hidden) return;
  if (view === 'flat') {
    if (!map) initMap(); else map.invalidateSize();
  } else {
    showGlobe($('#globe'), visiblePins(), { onPin: placeDetail, onPick: openPlaceForm })
      .catch(() => { toast('The globe could not load here. Showing the flat map.'); setMapView('flat'); });
  }
}

export function onResize() {
  if (map) map.invalidateSize();
  resizeGlobe();
}

function initMap() {
  if (!window.L) { $('#map').innerHTML = '<p class="empty">The map could not load.</p>'; return; }
  map = window.L.map('map', { worldCopyJump: true, minZoom: 2, zoomControl: true }).setView([25, 0], 2);
  window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    // The site sends no Referer by default (_headers), but OpenStreetMap's tile servers
    // require one, so the tiles alone send the site's address (never the full page path).
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  layer = window.L.layerGroup().addTo(map);
  map.on('click', (e) => openPlaceForm({ lat: e.latlng.lat, lng: e.latlng.wrap().lng }));
  drawMarkers();
  if (S.pins.length) map.fitBounds(window.L.latLngBounds(S.pins.map((p) => [p.lat, p.lng])).pad(0.3), { maxZoom: 6 });
}

function popupHTML(p) {
  return '<div class="pop"><span class="pop-kind" style="--c:' + colorOf(p) + '">' + esc(PIN_CATS[catOf(p)].label) + '</span>' +
    '<strong>' + esc(p.title) + '</strong><span class="meta">' + esc(fmtDay(p.date)) + '</span>' +
    (p.note ? '<span class="pop-note">' + esc(p.note.slice(0, 160)) + (p.note.length > 160 ? '…' : '') + '</span>' : '') +
    '<button type="button" class="btn small" data-act="pin-detail" data-id="' + esc(p.id) + '">Open</button></div>';
}

function drawMarkers() {
  if (!layer) return;
  layer.clearLayers();
  visiblePins().forEach((p) => {
    window.L.circleMarker([p.lat, p.lng], {
      radius: 9, color: '#fff', weight: 2, fillColor: colorOf(p), fillOpacity: 0.95, bubblingMouseEvents: false
    }).bindPopup(popupHTML(p)).bindTooltip(p.title).addTo(layer);
  });
}

/* ---------- drawing ---------- */

function renderLegend() {
  $('#legend').innerHTML = Object.entries(PIN_CATS).map(([k, c]) => {
    const n = S.pins.filter((p) => catOf(p) === k).length;
    return '<button type="button" class="chip legend-chip" data-act="pin-cat" data-cat="' + k + '" aria-pressed="' + !hiddenCats.has(k) +
      '" style="--c:' + c.color + '"><span class="swatch" aria-hidden="true"></span>' + esc(c.label) + ' <span class="n">' + n + '</span></button>';
  }).join('');
}

export function toggleCat(k) {
  if (hiddenCats.has(k)) hiddenCats.delete(k); else hiddenCats.add(k);
  renderPins();
}

export function renderPins() {
  renderLegend();
  drawMarkers();
  if (view === 'globe') drawGlobe(visiblePins());
  const list = $('#pinList');
  const pins = visiblePins();
  list.innerHTML = pins.length
    ? pins.slice().sort((a, b) => b.date - a.date).map((p) =>
      '<button type="button" class="pin-row" data-act="pin-detail" data-id="' + esc(p.id) + '">' +
      '<span class="swatch" style="--c:' + colorOf(p) + '" title="' + esc(PIN_CATS[catOf(p)].label) + '"></span>' +
      '<span><strong>' + esc(p.title) + '</strong><span class="meta">' + esc(PIN_CATS[catOf(p)].label) + ' · ' + esc(fmtDay(p.date)) +
      (p.note ? ' · ' + esc(p.note.slice(0, 60)) : '') + '</span></span></button>').join('')
    : S.pins.length ? '<p class="empty">All the pins are hidden. Tap a color above to show it again.</p>'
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

/* ---------- adding a pin ---------- */

const catOptions = (sel) => Object.entries(PIN_CATS).map(([k, c]) =>
  '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(c.label) + '</option>').join('');

export function fillCatSelect() { $('#place-form').cat.innerHTML = catOptions('date'); }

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
  const p = { id: uid(), u: Date.now(), title: f.title.value.trim(), note: f.note.value.trim(), cat: PIN_CATS[f.cat.value] ? f.cat.value : 'date',
    date: Date.parse(f.day.value + 'T12:00'), lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
  if (photo) p.photo = photo;
  S.pins.push(p);
  hiddenCats.delete(p.cat);
  f.reset();
  $('#d-place').close();
  if (map) map.closePopup();
  toast('Pinned.');
  save();
}

/* ---------- one pin: read it, change its note or color, or delete it ---------- */

export function placeDetail(id) {
  const p = S.pins.find((x) => x.id === id);
  if (!p) return;
  if (map) map.closePopup();
  const body = $('#pv-body');
  body.innerHTML =
    '<div class="row between"><h2></h2><button type="button" class="btn small" data-act="close-dialog" aria-label="Close">✕</button></div>' +
    '<p class="note"></p>' +
    '<form id="pv-form" autocomplete="off">' +
    '<label class="field"><span>Kind (the pin color)</span><select name="cat">' + catOptions(catOf(p)) + '</select></label>' +
    '<label class="field"><span>Note</span><textarea name="note" maxlength="500" placeholder="What made it good"></textarea></label>' +
    '<div class="photo"></div>' +
    '<div class="row between" style="margin-top:16px"><button type="button" class="btn danger" id="pv-del">Delete pin</button>' +
    '<button type="submit" class="btn solid">Save</button></div></form>';
  $('h2', body).textContent = p.title;
  $('.note', body).textContent = fmtDay(p.date) + ' · ' + p.lat.toFixed(3) + ', ' + p.lng.toFixed(3);
  const f = $('#pv-form');
  f.note.value = p.note || '';
  if (p.photo && isImg(p.photo)) {
    const img = document.createElement('img'); img.src = p.photo; img.alt = ''; img.style.cssText = 'width:100%;border-radius:11px;margin-top:8px';
    $('.photo', body).appendChild(img);
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    p.note = f.note.value.trim();
    p.cat = PIN_CATS[f.cat.value] ? f.cat.value : 'date';
    p.u = Date.now();
    hiddenCats.delete(p.cat);
    $('#d-place-view').close();
    toast('Saved.');
    save();
  };
  $('#pv-del').onclick = () => {
    if (!confirm('Delete this pin?')) return;
    replaceState({ ...S, pins: S.pins.filter((x) => x.id !== id) });
    $('#d-place-view').close();
    save();
  };
  openDialog($('#d-place-view'));
}
