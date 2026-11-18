// The 3D globe view of the pins (globe.gl + NASA's Blue Marble picture).
// The library is big, so it only loads the first time someone picks "Globe".
import { esc, fmtDay } from './util.js';
import { PIN_CATS, catOf, colorOf } from './pincats.js';

let g = null;
let el = null;
let loading = null;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadLib() {
  if (window.Globe) return Promise.resolve();
  if (!loading) {
    loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/globe.gl.min.js';
      s.onload = res;
      s.onerror = () => { loading = null; rej(new Error('globe failed to load')); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

const label = (p) => '<div class="globe-tip"><b style="color:' + colorOf(p) + '">●</b> <strong>' + esc(p.title) + '</strong><br>' +
  esc(PIN_CATS[catOf(p)].label + ' · ' + fmtDay(p.date)) + (p.note ? '<br><em>' + esc(p.note.slice(0, 120)) + '</em>' : '') + '</div>';

// Show the globe in `box`. handlers.onPin(id) for a pin tap, handlers.onPick({lat,lng}) for an empty spot.
export async function showGlobe(box, pins, handlers) {
  await loadLib();
  if (!g) {
    el = box;
    g = new window.Globe(box, { animateIn: !still })
      .globeImageUrl('media/earth-blue-marble.jpg')
      .backgroundColor('#04070f')
      .atmosphereColor('#7fb2ff')
      .atmosphereAltitude(0.18)
      .pointLat('lat').pointLng('lng')
      .pointColor(colorOf)
      .pointAltitude(0.07)
      .pointRadius(1.1)
      .pointsMerge(false)
      .pointLabel(label)
      .onPointClick((p) => handlers.onPin(p.id))
      .onGlobeClick((c) => handlers.onPick({ lat: c.lat, lng: c.lng }));
    const ctl = g.controls();
    ctl.autoRotate = !still;
    ctl.autoRotateSpeed = 0.35;
    ctl.addEventListener('start', () => { ctl.autoRotate = false; });
    g.pointOfView({ lat: 25, lng: -40, altitude: 2.3 }, 0);
  }
  resizeGlobe();
  drawGlobe(pins);
}

export function drawGlobe(pins) { if (g) g.pointsData(pins.slice()); }

export function resizeGlobe() {
  if (!g || !el || !el.clientWidth) return;
  g.width(el.clientWidth).height(el.clientHeight);
}
