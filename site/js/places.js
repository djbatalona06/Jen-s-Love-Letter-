// The Map tab: a 3D Earth (the main view) and a flat Leaflet map for pins, plus the 195-country
// checklist. Pins are color-coded by kind (pincats.js) and carry a note.
// Zoom in close on the globe and it hands over to the flat map at the same spot; zoom the flat
// map all the way out (or tap "Back to the globe") and the globe comes back, facing that spot.
// Flat map pictures: OpenStreetMap streets, EOX satellite, and three from NASA (GIBS).
import { $, $$, esc, uid, fmtDay, localISO, downscale, here, isImg, openDialog, toast } from './util.js';
import { S, save, remove } from './store.js';
import { COUNTRIES } from './countries.js';
import { PIN_CATS, catOf, colorOf } from './pincats.js';
import { showGlobe, drawGlobe, resizeGlobe, flyTo, pulse, pauseGlobe } from './globe.js';

const visited = () => new Set(S.countries.map((c) => c.id));
export const countryCount = () => { const v = visited(); return COUNTRIES.filter((c) => v.has(c)).length; };

let map = null;            // the Leaflet map, made the first time the flat view opens
let layer = null;          // the group that holds the pin markers
let view = 'globe';        // 'globe' (the main view) or 'flat'
let base = 'street';       // flat map look: one of BASES
const tiles = {};          // the Leaflet tile layers, made once each
let handedOff = false;     // the flat map came from zooming in on the globe
const BASES = ['street', 'satellite', 'nasa', 'night', 'today'];
const hiddenCats = new Set();

const visiblePins = () => S.pins.filter((p) => !hiddenCats.has(catOf(p)));

/* ---------- the two sub-tabs and the two views ---------- */

export function setMapTab(tab) {
  $('#map-places').hidden = tab !== 'places';
  $('#map-countries').hidden = tab !== 'countries';
  $$('[data-act=map-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
  if (tab === 'places') onMapShown();
}

// at = {lat, lng, zoom}: where the newly shown view should look (the hand-over between views).
export function setMapView(v, at) {
  if (v === 'globe' && view === 'flat' && map && !at) {
    const c = map.getCenter();
    at = { lat: c.lat, lng: c.wrap().lng };
  }
  if (v !== 'flat') handedOff = false;
  view = v;
  $$('[data-act=map-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  $('#map').hidden = v !== 'flat';
  $('#globe').hidden = v !== 'globe';
  $('#baseSeg').hidden = v !== 'flat';
  $('#toGlobe').hidden = v !== 'flat';
  $('#map-hint').textContent = v === 'flat' ? 'or tap the map to pin somewhere else' : 'or tap the globe to pin somewhere else (zoom in close for the flat map)';
  const box = $(v === 'flat' ? '#map' : '#globe');
  box.classList.remove('fade-in'); void box.offsetWidth; box.classList.add('fade-in');
  if (v !== 'globe') pauseGlobe();                     // showGlobe() starts it again
  onMapShown();
  if (!at) return;
  if (v === 'flat' && map) map.setView([at.lat, at.lng], at.zoom || 5, { animate: false });
  if (v === 'globe') flyTo(at.lat, at.lng, 1.6, 1200);
}

// Zoomed in close on the globe: the flat map takes over at the same spot.
function closeUp(c) {
  const zoom = Math.max(4, Math.min(8, Math.round(Math.log2(2.5 / Math.max(c.altitude, 0.02))) + 3));
  if (!map) pendingView = { lat: c.lat, lng: c.lng, zoom };
  setMapView('flat', { lat: c.lat, lng: c.lng, zoom });
  handedOff = true;
  if (base === 'street') setBase('satellite');          // from space to the ground: the photo look first
  toast('Closer up on the flat map. Zoom out all the way to go back to the globe.');
}
let pendingView = null;

// The Map tab was left: stop drawing the globe.
export function onMapHidden() { pauseGlobe(); }

// Leaflet cannot measure itself while hidden, so build it (or re-measure) once it is visible.
export function onMapShown() {
  if ($('#tab-map').hidden || $('#map-places').hidden) return;
  if (view === 'flat') {
    if (!map) initMap(); else map.invalidateSize();
  } else {
    showGlobe($('#globe'), visiblePins(), { onPin: placeDetail, onPick: openPlaceForm, onCloseUp: closeUp })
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
  tiles.street = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    // The site sends no Referer by default (_headers), but OpenStreetMap's tile servers
    // require one, so the tiles alone send the site's address (never the full page path).
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOrigin: 'anonymous',      // a readable answer, so the app can keep tiles for offline (sw.js)
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  // Satellite: EOX Sentinel-2 cloudless 2024. Free for non-commercial sites (CC BY-NC-SA 4.0)
  // as long as this credit is shown. Sharp to about street level, then Leaflet enlarges it.
  tiles.satellite = window.L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', {
    maxZoom: 19, maxNativeZoom: 14,
    attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless - https://s2maps.eu</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)'
  });
  // NASA pictures of the whole Earth (GIBS: free, no key, public domain). Sharp to about a
  // country, then Leaflet enlarges them. They need the internet; offline, only tiles seen before show.
  const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/';
  const nasa = 'Imagery: <a href="https://earthdata.nasa.gov/gibs">NASA EOSDIS GIBS</a>';
  tiles.nasa = window.L.tileLayer(GIBS + 'BlueMarble_ShadedRelief_Bathymetry/default//GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg', {
    maxZoom: 19, maxNativeZoom: 8, crossOrigin: 'anonymous', attribution: nasa + ' · Blue Marble'
  });
  tiles.night = window.L.tileLayer(GIBS + 'VIIRS_CityLights_2012/default//GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg', {
    maxZoom: 19, maxNativeZoom: 8, crossOrigin: 'anonymous', attribution: nasa + ' · Earth at night'
  });
  tiles.today = window.L.tileLayer(GIBS + 'MODIS_Terra_CorrectedReflectance_TrueColor/default/' + yesterday() + '/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg', {
    maxZoom: 19, maxNativeZoom: 9, crossOrigin: 'anonymous', attribution: nasa + ' · Terra satellite, ' + yesterday()
  });
  Object.entries(tiles).forEach(([k, t]) => {
    let bad = 0;
    t.on('tileerror', () => { if (++bad === 6 && base === k) toast('These map pictures are not loading right now. Try another look.'); });
  });
  tiles[base].addTo(map);
  layer = window.L.layerGroup().addTo(map);
  map.on('click', (e) => openPlaceForm({ lat: e.latlng.lat, lng: e.latlng.wrap().lng }));
  // Zoomed all the way out after coming down from the globe: back up to the globe.
  map.on('zoomend', () => { if (handedOff && view === 'flat' && map.getZoom() <= 2) setMapView('globe'); });
  drawMarkers();
  if (pendingView) { map.setView([pendingView.lat, pendingView.lng], pendingView.zoom, { animate: false }); pendingView = null; }
  else if (S.pins.length) map.fitBounds(window.L.latLngBounds(S.pins.map((p) => [p.lat, p.lng])).pad(0.3), { maxZoom: 6 });
}

// The newest whole-Earth satellite picture is from yesterday (UTC), so it is always complete.
function yesterday() {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

// Street map or satellite pictures on the flat map.
export function setBase(b) {
  const next = BASES.includes(b) ? b : 'street';
  if (map && next !== base) { map.removeLayer(tiles[base]); tiles[next].addTo(map); }
  base = next;
  $$('[data-act=map-base]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.base === base)));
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
  const v = visited();
  $('#countryList').innerHTML = list.length
    ? list.map((c) => '<label class="check"><input type="checkbox" data-chg="country" data-name="' + esc(c) + '"' + (v.has(c) ? ' checked' : '') + '><span>' + esc(c) + '</span></label>').join('')
    : '<p class="empty">No match.</p>';
}

export function toggleCountry(name, on) {
  if (!on) { remove('country', name); return; }
  if (!S.countries.some((c) => c.id === name)) S.countries.push({ id: name, u: Date.now() });
  delete S.gone['country:' + name];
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
  setTimeout(() => pulse(p), 300);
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
  if (view === 'globe') { flyTo(p.lat, p.lng, 1.2); pulse(p); }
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
    $('#d-place-view').close();
    remove('pin', id);
  };
  openDialog($('#d-place-view'));
}
