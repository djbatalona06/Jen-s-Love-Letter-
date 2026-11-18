// Renders the spinning Earth video for the Map page: site/media/earth.mp4 + earth-poster.jpg.
// One full turn, so the loop has no seam. Uses NASA's Blue Marble picture (public domain).
//
// Run (needs ffmpeg, Playwright, and three.js from npm):
//   npm pack three@0.170.0 && tar xzf three-0.170.0.tgz      # gives package/build/three.module.min.js
//   node tools/render-earth.mjs package/build/three.module.min.js
import http from 'node:http';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const THREE = resolve(process.argv[2] || 'package/build/three.module.min.js');
const TEXTURE = resolve('site/media/earth-blue-marble.jpg');
const OUT = resolve('site/media');
const W = 1280, H = 560, FRAMES = 360, FPS = 30;     // 12 seconds per turn

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:#04070f;overflow:hidden}</style>
<script type="importmap">{"imports":{"three":"/three.js"}}</script>
<script type="module">
import * as T from 'three';
const W = ${W}, H = ${H};
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H); r.setPixelRatio(1);
r.outputColorSpace = T.SRGBColorSpace;
document.body.appendChild(r.domElement);
const scene = new T.Scene();
scene.background = new T.Color('#04070f');
const cam = new T.PerspectiveCamera(30, W / H, 0.1, 100);
cam.position.set(0, 0, 4.4);

// stars: fixed seed so every frame has the same sky
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sp = []; for (let i = 0; i < 1400; i++) { const z = -20 - rnd() * 20; sp.push((rnd() - .5) * 60, (rnd() - .5) * 26, z); }
const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xdfe8ff, size: 0.06, sizeAttenuation: true, transparent: true, opacity: .8 })));

const tilt = new T.Group(); tilt.rotation.z = 23.4 * Math.PI / 180; tilt.rotation.x = 0.18; scene.add(tilt);
const tex = await new T.TextureLoader().loadAsync('/earth.jpg');
tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
const earth = new T.Mesh(new T.SphereGeometry(1, 128, 128),
  new T.MeshPhongMaterial({ map: tex, specular: new T.Color(0x333333), shininess: 14 }));
tilt.add(earth);

// thin blue atmosphere (glow at the edge only)
const glow = new T.Mesh(new T.SphereGeometry(1.06, 96, 96), new T.ShaderMaterial({
  transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
  vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec3 n; void main(){ float i = pow(0.72 - dot(n, vec3(0,0,1.0)), 3.0); gl_FragColor = vec4(0.35,0.62,1.0,1.0) * i * 1.6; }'
}));
scene.add(glow);

scene.add(new T.AmbientLight(0xffffff, 0.55));
const sun = new T.DirectionalLight(0xfff6e8, 2.4); sun.position.set(-4, 1.6, 3.2); scene.add(sun);

window.renderAt = (i) => { earth.rotation.y = i / ${FRAMES} * Math.PI * 2; r.render(scene, cam); };
window.ready = true;
</script>`;

const server = http.createServer((req, res) => {
  if (req.url === '/three.js') { res.setHeader('content-type', 'text/javascript'); return res.end(readFileSync(THREE)); }
  if (req.url === '/earth.jpg') { res.setHeader('content-type', 'image/jpeg'); return res.end(readFileSync(TEXTURE)); }
  res.setHeader('content-type', 'text/html'); res.end(PAGE);
}).listen(0);
const port = server.address().port;

const frames = join(tmpdir(), 'earth-frames');
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto('http://localhost:' + port + '/');
await page.waitForFunction('window.ready === true', null, { timeout: 60000 });
for (let i = 0; i < FRAMES; i++) {
  await page.evaluate((n) => window.renderAt(n), i);
  await page.locator('canvas').screenshot({ path: join(frames, String(i).padStart(4, '0') + '.png') });
  if (i % 60 === 0) console.log('frame', i, '/', FRAMES);
}
await browser.close();
server.close();

execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, '%04d.png'),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
  join(OUT, 'earth.mp4')], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(frames, '0000.png'), '-q:v', '4', join(OUT, 'earth-poster.jpg')], { stdio: 'inherit' });
rmSync(frames, { recursive: true, force: true });
console.log('Wrote site/media/earth.mp4 and site/media/earth-poster.jpg');
