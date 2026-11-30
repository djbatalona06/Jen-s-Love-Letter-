// The 3D Earth (globe.gl, drawn with three.js) for the pins.
// Looks: NASA Blue Marble by day and NASA Black Marble city lights by night, split by the REAL
// line between day and night (sun.js, updated every minute), a sun glint on the oceans, relief
// from NASA elevation data, an atmosphere glow, and stars behind.
// Zoom in close and handlers.onCloseUp() hands over to the flat Leaflet map at the same spot.
// The library is big, so it only loads the first time someone opens the Map tab.
import { esc, fmtDay } from './util.js';
import { PIN_CATS, catOf, colorOf } from './pincats.js';
import { sunPosition } from './sun.js';
import { now } from './clock.js';

let g = null;
let el = null;
let loading = null;
let handlers = {};
let rings = [];
let wanted = false;              // true while the globe is the thing on screen (see showGlobe)
let closeArmed = true;           // one hand-over per zoom-in; armed again after zooming back out
const CLOSE_UP = 0.3;            // altitude (in Earth radii above the ground) that hands over to the flat map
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

function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('missing ' + src));
    i.src = src;
  });
}

/* ---------- day, night and the ocean glint (a small change to the globe's own shader) ---------- */

const U = { sunDir: { value: new Float32Array([1, 0, 0]) }, nightMap: { value: null }, waterMap: { value: null } };

function aimSun() {
  if (!g) return;
  const s = sunPosition(now());
  const c = g.getCoords(s.lat, s.lng, 0);
  const len = Math.hypot(c.x, c.y, c.z) || 1;
  U.sunDir.value.set([c.x / len, c.y / len, c.z / len]);
}

const FRAG_HEAD = 'uniform sampler2D nightMap;\nuniform sampler2D waterMap;\nuniform vec3 sunDir;\n';
const FRAG_LIGHT = `
{
  vec3 sunV = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
  float facing = dot(normalize(vNormal), sunV);          // the ball itself: where day ends
  float dayAmt = smoothstep(-0.12, 0.22, facing);
  float lit = max(dot(normal, sunV), 0.0);                // with the relief: hills catch the light
  vec3 dayCol = diffuseColor.rgb * (0.06 + 1.1 * lit);
  vec3 lights = texture2D(nightMap, vMapUv).rgb;
  vec3 nightCol = pow(lights, vec3(1.25)) * 2.6 + diffuseColor.rgb * 0.03;
  float water = texture2D(waterMap, vMapUv).r;
  vec3 halfV = normalize(sunV + normalize(vViewPosition));
  float glint = pow(max(dot(normal, halfV), 0.0), 260.0) * water * dayAmt;
  float dusk = smoothstep(0.14, 0.0, abs(facing - 0.04));
  outgoingLight = mix(nightCol, dayCol, dayAmt) + vec3(1.0, 0.94, 0.82) * glint * 0.45 + vec3(0.5, 0.2, 0.05) * dusk * 0.04;
}
`;

// Only after the Blue Marble picture is on the globe (the shader needs its map coordinates).
// If anything here fails, the plain Blue Marble globe simply stays.
async function makeRealistic() {
  try {
    const mat = g.globeMaterial();
    const map = mat.map;
    if (!map) return;
    const [night, water] = await Promise.all([loadImage('media/earth-night.jpg'), loadImage('media/earth-water.png')]);
    const Tex = map.constructor;                       // three.js Texture, borrowed from the globe itself
    const nightTex = new Tex(night);
    nightTex.colorSpace = map.colorSpace;
    nightTex.anisotropy = map.anisotropy;
    nightTex.needsUpdate = true;
    const waterTex = new Tex(water);
    waterTex.needsUpdate = true;
    U.nightMap.value = nightTex;
    U.waterMap.value = waterTex;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U);
      shader.fragmentShader = FRAG_HEAD + shader.fragmentShader.replace('#include <opaque_fragment>', FRAG_LIGHT + '#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'our-book-earth-v1';
    mat.needsUpdate = true;
    aimSun();
    el.dataset.look = 'realistic';
  } catch (e) {
    el.dataset.look = 'plain';
  }
}

/* ---------- show it ---------- */

// Show the globe in `box`. h.onPin(id) for a pin tap, h.onPick({lat,lng}) for an empty spot,
// h.onCloseUp({lat,lng,altitude}) when someone zooms in close.
export async function showGlobe(box, pins, h) {
  handlers = h;
  wanted = true;
  await loadLib();
  if (!g) {
    el = box;
    g = new window.Globe(box, { animateIn: !still })
      .globeImageUrl('media/earth-blue-marble.jpg')
      .bumpImageUrl('media/earth-topology.png')
      .backgroundImageUrl('media/night-sky.jpg')
      .backgroundColor('#02040a')
      .showAtmosphere(true)
      .atmosphereColor('#7fb2ff')
      .atmosphereAltitude(0.2)
      .pointLat('lat').pointLng('lng')
      .pointColor(colorOf)
      .pointAltitude(0.06)
      .pointRadius(0.9)
      .pointsMerge(false)
      .pointLabel(label)
      .onPointClick((p) => { pulse(p); handlers.onPin(p.id); })
      .onGlobeClick((c) => handlers.onPick({ lat: c.lat, lng: c.lng }))
      .ringColor((r) => (t) => hexA(r.color, 1 - t))
      .ringMaxRadius(4.5)
      .ringPropagationSpeed(2.2)
      .ringRepeatPeriod(900)
      .onZoom(onZoom)
      .onGlobeReady(makeRealistic);
    try { g.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); } catch (e) { /* older renderer */ }
    const ctl = g.controls();
    ctl.autoRotate = !still;
    ctl.autoRotateSpeed = 0.3;
    ctl.addEventListener('start', () => { ctl.autoRotate = false; });
    // Start looking at the sunny side, with the evening line coming in on the right.
    const sun = sunPosition(now());
    g.pointOfView({ lat: 22, lng: sun.lng - 25, altitude: 2.3 }, 0);
    setInterval(aimSun, 60000);
  }
  // The big library takes a while on a slow phone. If the person already left (another tab,
  // or the flat map) while it loaded, keep the globe built but asleep: a hidden globe that
  // keeps drawing 60 times a second only drains the battery.
  if (!wanted) { g.pauseAnimation(); return; }
  resumeGlobe();
  resizeGlobe();
  drawGlobe(pins);
}

function onZoom(pov) {
  if (!pov) return;
  if (pov.altitude > CLOSE_UP * 1.8) closeArmed = true;
  if (closeArmed && pov.altitude < CLOSE_UP && handlers.onCloseUp) {
    closeArmed = false;
    handlers.onCloseUp({ lat: pov.lat, lng: pov.lng, altitude: pov.altitude });
  }
}

// '#D9667E' + alpha -> 'rgba(...)'
function hexA(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + Math.max(0, a).toFixed(3) + ')';
}

// A ring that spreads out from one pin for a few seconds.
export function pulse(p) {
  if (!g || !p) return;
  rings = [{ lat: p.lat, lng: p.lng, color: colorOf(p) }];
  g.ringsData(rings);
  clearTimeout(pulse.t);
  pulse.t = setTimeout(() => { rings = []; if (g) g.ringsData([]); }, 4500);
}

// Turn the camera to a place: a pin from the list, or back from the flat map.
export function flyTo(lat, lng, altitude = 1.3, ms = 1400) {
  if (!g) return;
  g.controls().autoRotate = false;
  closeArmed = false;            // armed again once the camera is well above the hand-over height
  g.pointOfView({ lat, lng, altitude }, still ? 0 : ms);
}

export function drawGlobe(pins) { if (g) g.pointsData(pins.slice()); }

export function resizeGlobe() {
  if (!g || !el || !el.clientWidth) return;
  g.width(el.clientWidth).height(el.clientHeight);
}

// No drawing while the globe is out of sight: saves the phone's battery.
export function pauseGlobe() { wanted = false; if (g) g.pauseAnimation(); }
function resumeGlobe() { if (g) g.resumeAnimation(); }
