// Zoutvoet-eiland — 3D-avonturenspel (three.js)
import * as THREE from 'three';
import * as online from './online.js';
import { mergeGeometries as _merge } from 'three/addons/utils/BufferGeometryUtils.js';
const mergeGeometries = gs => _merge(gs.map(g => g.index ? g.toNonIndexed() : g));

const $ = id => document.getElementById(id);
const mobiel = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (mobiel) document.body.classList.add('mobiel');
const klem = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const glad = (a, b, v) => { const t = klem((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hoekLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }

// ---------- ruis & hoogtekaart ----------
function hash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vruis(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, y) { let s = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < 5; o++) { s += a * vruis(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }

const EILANDJE = { x: 235, z: 175 };
const VT_HEUVEL = { x: 48, z: -42 };
// extra eilanden: allemaal buiten het gebied van het hoofdeiland, zodat bestaande plekken niet verschuiven
const EILANDEN = [
  { naam: 'Palmeiland', x: -262, z: -40, rx: 38, rz: 30, H: 5, soort: 'palm' },
  { naam: 'Rotseiland', x: 40, z: -262, rx: 42, rz: 40, H: 26, soort: 'rots' },
  { naam: 'Vulkaaneiland', x: 195, z: -262, rx: 32, rz: 32, H: 30, soort: 'vulkaan' },
  { naam: 'Woudeiland', x: -262, z: 205, rx: 50, rz: 45, H: 15, soort: 'bos' },
  { naam: 'Lange Zandbank', x: 340, z: -60, rx: 16, rz: 58, H: 2.6, soort: 'zand' },
];
function hoogte(x, z) {
  const d = Math.hypot(x, z * 1.25);
  const m = 1 - d / 135;
  const n = fbm(x * 0.012 + 3.1, z * 0.012 - 1.7);
  let h = m * 20 + (n - 0.5) * 18 * klem(m + 0.35, 0, 1);
  h += 15 * Math.exp(-((x - VT_HEUVEL.x) ** 2 + (z - VT_HEUVEL.z) ** 2) / 700);
  const di = Math.hypot(x - EILANDJE.x, z - EILANDJE.z);
  const hi = (1 - di / 34) * 7 + (fbm(x * 0.05, z * 0.05) - 0.5) * 2;
  h = Math.max(h, hi);
  for (const e of EILANDEN) {
    const di = Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);
    if (di > 1.6) continue;
    const f = 1 - di; let he;
    if (f > 0) {
      const n = fbm(x * 0.04 + e.x, z * 0.04 + e.z);
      if (e.soort === 'vulkaan') { he = e.H * Math.pow(f, 1.3) + (n - 0.5) * 3; if (di < 0.16) he -= (0.16 - di) * 60; }
      else if (e.soort === 'rots') he = e.H * f * (0.55 + n * 0.9) + Math.abs(n - 0.5) * 10 * f;
      else he = e.H * Math.sqrt(f) * (0.8 + n * 0.4);
      he += 0.4;
    } else he = f * 30; // steil naar diep water: zwemmen gaat niet, varen wel
    if (he > h) h = he;
  }
  if (h > 0 && h < 4) h = h * (0.35 + 0.65 * h / 4); // vlakker strand
  return Math.max(h, -12);
}
function golf(x, z, t) { // zelfde formule als de watershader (lokaal: p = (x, -z))
  const px = x, py = -z;
  return Math.sin(px * 0.15 + t * 1.2) * 0.25 + Math.sin(py * 0.21 + t * 0.9) * 0.2 + Math.sin((px + py) * 0.35 + t * 1.7) * 0.08;
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261128);

// ---------- renderer & scène ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobiel, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobiel ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe3f0, 90, 560);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2500);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const zon = new THREE.DirectionalLight(0xffffff, 2.6);
zon.castShadow = true;
const SM = mobiel ? 1024 : 2048;
zon.shadow.mapSize.set(SM, SM);
Object.assign(zon.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 320 });
zon.shadow.bias = -0.0006; zon.shadow.normalBias = 0.04;
scene.add(zon, zon.target);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b5a3a, 1.1);
scene.add(hemi);

// lucht
const luchtUni = { boven: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, zonDir: { value: new THREE.Vector3() }, zonKleur: { value: new THREE.Color() } };
const lucht = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
  uniforms: luchtUni, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform vec3 boven, horizon, zonDir, zonKleur; varying vec3 vDir;
    void main(){ vec3 d = normalize(vDir); float y = d.y;
      vec3 c = mix(horizon, boven, pow(clamp(y,0.0,1.0), 0.55));
      if (y < 0.0) c = mix(horizon, horizon*0.7, clamp(-y*4.0,0.0,1.0));
      float s = max(dot(d, zonDir), 0.0);
      c += zonKleur * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}));
lucht.renderOrder = -1;
scene.add(lucht);
const sterGeo = new THREE.BufferGeometry(); {
  const p = []; for (let i = 0; i < 1600; i++) { const u = R() * 2 - 1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u); if (u < 0.05) continue; p.push(r * Math.cos(th) * 1400, u * 1400, r * Math.sin(th) * 1400); }
  sterGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const sterMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const sterren = new THREE.Points(sterGeo, sterMat); scene.add(sterren);
const maan = new THREE.Mesh(new THREE.SphereGeometry(30, 20, 12), new THREE.MeshBasicMaterial({ color: 0xf2f0e0, fog: false, transparent: true }));
scene.add(maan);

// ---------- terrein ----------
const T_MIDDEN = { x: 60, z: 40 }, T_GROOTTE = 500, T_SEG = 250;
function maakTerrein(cx, cz, grootte, seg) {
  const g = new THREE.PlaneGeometry(grootte, grootte, seg, seg);
  g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
  const pos = g.attributes.position, kl = [], c = new THREE.Color();
  const zand = new THREE.Color(0xead79f), natZand = new THREE.Color(0xb59f6e), gras1 = new THREE.Color(0x76b34c), gras2 = new THREE.Color(0x4a8a37), rots = new THREE.Color(0x8b8578), diep = new THREE.Color(0x5d7f78);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = hoogte(x, z);
    pos.setY(i, h);
    const helling = Math.hypot(hoogte(x + 1, z) - hoogte(x - 1, z), hoogte(x, z + 1) - hoogte(x, z - 1)) / 2;
    const n = fbm(x * 0.08, z * 0.08);
    if (h < -0.4) c.copy(natZand).lerp(diep, glad(-0.4, -7, h));
    else if (h < 1.6 + n * 0.8) c.copy(zand).lerp(natZand, glad(0.3, -0.4, h));
    else if (helling > 0.85 || h > 24) c.copy(rots).multiplyScalar(0.85 + n * 0.3);
    else { c.copy(gras1).lerp(gras2, klem(n * 1.4 - 0.2 + h / 40, 0, 1)); if (h < 2.6) c.lerp(zand, glad(2.6, 1.6, h) * 0.6); }
    kl.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(kl, 3));
  g.computeVertexNormals();
  const terrein = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  terrein.receiveShadow = true;
  scene.add(terrein);
}
maakTerrein(T_MIDDEN.x, T_MIDDEN.z, T_GROOTTE, T_SEG);
for (const e of EILANDEN) { const gr = Math.ceil(Math.max(e.rx, e.rz) * 2.5); maakTerrein(e.x, e.z, gr, Math.round(gr / 2)); }
{ const zb = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x3a6660, roughness: 1 })); zb.rotation.x = -Math.PI / 2; zb.position.y = -12.3; scene.add(zb); }

// ---------- water ----------
const waterUni = { uTijd: { value: 0 } };
const waterMat = new THREE.MeshStandardMaterial({ color: 0x1f86ad, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.84 });
waterMat.onBeforeCompile = sh => {
  sh.uniforms.uTijd = waterUni.uTijd;
  sh.vertexShader = 'uniform float uTijd;\n' + sh.vertexShader
    .replace('#include <beginnormal_vertex>', `vec2 pw = (modelMatrix * vec4(position,1.0)).xz * vec2(1.0,-1.0);
      float dx = cos(pw.x*0.15+uTijd*1.2)*0.0375 + cos((pw.x+pw.y)*0.35+uTijd*1.7)*0.028;
      float dy = cos(pw.y*0.21+uTijd*0.9)*0.042 + cos((pw.x+pw.y)*0.35+uTijd*1.7)*0.028;
      vec3 objectNormal = normalize(vec3(-dx, -dy, 1.0));`)
    .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
      transformed.z += sin(pw.x*0.15+uTijd*1.2)*0.25 + sin(pw.y*0.21+uTijd*0.9)*0.2 + sin((pw.x+pw.y)*0.35+uTijd*1.7)*0.08;`);
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 220, 220), waterMat);
water.rotation.x = -Math.PI / 2;
water.receiveShadow = true;
scene.add(water);

// ---------- hulpjes ----------
const matCache = {};
const M = (kleur, extra = {}) => { const k = kleur + JSON.stringify(extra); return matCache[k] ||= new THREE.MeshStandardMaterial({ color: kleur, roughness: 0.85, ...extra }); };
function mesh(geo, mat, x = 0, y = 0, z = 0, schaduw = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = schaduw; m.receiveShadow = true; return m; }
function kleur(geo, hex) { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }
const botsers = []; // {x,z,r}
const camObstakels = []; // objecten waar de camera niet doorheen mag
const vrijeZones = [];
const isVrij = (x, z) => vrijeZones.every(v => Math.hypot(x - v.x, z - v.z) > v.r);
function helling(x, z) { return Math.hypot(hoogte(x + 1, z) - hoogte(x - 1, z), hoogte(x, z + 1) - hoogte(x, z - 1)) / 2; }
function zoekPlek(hmin, hmax, { maxHelling = 0.6, gebied = 'land', ver = [] } = {}) {
  for (let i = 0; i < 4000; i++) {
    let x, z;
    if (gebied === 'eilandje') { const a = R() * 6.283, r = R() * 28; x = EILANDJE.x + Math.cos(a) * r; z = EILANDJE.z + Math.sin(a) * r; }
    else { x = -140 + R() * 280; z = -115 + R() * 230; }
    const h = hoogte(x, z);
    if (h < hmin || h > hmax || helling(x, z) > maxHelling || !isVrij(x, z)) continue;
    if (ver.some(v => Math.hypot(x - v.x, z - v.z) < v.r)) continue;
    return new THREE.Vector3(x, h, z);
  }
  return null;
}
// gloed-sprite voor vindbare voorwerpen
const gloedTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,245,200,1)'); gr.addColorStop(0.25, 'rgba(255,220,130,.6)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function gloed(schaal = 1.4) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloedTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(schaal); return s; }

// ---------- belangrijke plekken ----------
// vuurtoren op de top van de heuvel
let vt = { x: VT_HEUVEL.x, z: VT_HEUVEL.z, h: -99 };
for (let dx = -25; dx <= 25; dx += 1) for (let dz = -25; dz <= 25; dz += 1) { const x = VT_HEUVEL.x + dx, z = VT_HEUVEL.z + dz, h = hoogte(x, z); if (h > vt.h) vt = { x, z, h }; }
vrijeZones.push({ x: vt.x, z: vt.z, r: 22 });
// strand met het wrak, aan de kant van het eilandje
const strandHoek = Math.atan2(EILANDJE.z, EILANDJE.x * 1.0);
let wrakPos, spelerStart, bootWater;
{
  const dx = Math.cos(strandHoek), dz = Math.sin(strandHoek);
  let r = 220; while (r > 0 && hoogte(dx * r, dz * r) < -0.6) r -= 0.5;
  wrakPos = new THREE.Vector3(dx * (r - 1.5), 0, dz * (r - 1.5));
  let rs = r; while (rs > 0 && hoogte(dx * rs, dz * rs) < 1.4) rs -= 0.5;
  spelerStart = new THREE.Vector3(dx * (rs - 2) - dz * 4, 0, dz * (rs - 2) + dx * 4);
  let rw = r; while (hoogte(dx * rw, dz * rw) > -1.6 && rw < 300) rw += 0.5;
  bootWater = new THREE.Vector3(dx * (rw + 3), 0, dz * (rw + 3));
  vrijeZones.push({ x: wrakPos.x, z: wrakPos.z, r: 14 });
}
// ruïne op een heuvel
const ruine = zoekPlek(7, 15, { maxHelling: 0.35, ver: [{ x: vt.x, z: vt.z, r: 60 }, { x: wrakPos.x, z: wrakPos.z, r: 50 }] }) || new THREE.Vector3(-50, hoogte(-50, 20), 20);
vrijeZones.push({ x: ruine.x, z: ruine.z, r: 10 });
// schatplek op het eilandje
let schatPos = { x: EILANDJE.x, z: EILANDJE.z, h: -99 };
for (let a = 0; a < 6.28; a += 0.4) for (let r = 0; r < 12; r += 2) { const x = EILANDJE.x + Math.cos(a) * r, z = EILANDJE.z + Math.sin(a) * r, h = hoogte(x, z); if (h > schatPos.h && helling(x, z) < 0.5) schatPos = { x, z, h }; }
vrijeZones.push({ x: schatPos.x, z: schatPos.z, r: 5 });

// ---------- vuurtoren, huisje, kampvuur ----------
const vuurtoren = new THREE.Group();
{
  const basisY = hoogte(vt.x, vt.z) - 0.5;
  vuurtoren.position.set(vt.x, basisY, vt.z);
  const lagen = 6, hoogteT = 15;
  for (let i = 0; i < lagen; i++) {
    const r0 = 2.6 - i * 0.22, r1 = 2.6 - (i + 1) * 0.22;
    vuurtoren.add(mesh(new THREE.CylinderGeometry(r1, r0, hoogteT / lagen, 20), M(i % 2 ? 0xc8352e : 0xf4f1ea), 0, (i + 0.5) * hoogteT / lagen, 0));
  }
  vuurtoren.add(mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.3, 20), M(0x2f3a40), 0, hoogteT + 0.15, 0));
  vuurtoren.add(mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.8, 12), M(0xfff1b0, { emissive: 0xffd870, emissiveIntensity: 0.2, transparent: true, opacity: 0.85 }), 0, hoogteT + 1.2, 0));
  vuurtoren.add(mesh(new THREE.ConeGeometry(1.6, 1.6, 12), M(0xc8352e), 0, hoogteT + 2.9, 0));
  vuurtoren.add(mesh(new THREE.BoxGeometry(1.1, 2, 0.3), M(0x4a3020), 0, 1, 2.55));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; vuurtoren.add(mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), M(0x2f3a40), Math.cos(a) * 1.9, hoogteT + 0.65, Math.sin(a) * 1.9)); }
  scene.add(vuurtoren);
  camObstakels.push(...vuurtoren.children);
  botsers.push({ x: vt.x, z: vt.z, r: 2.9 });
}
const lamp = new THREE.Group(); lamp.position.set(vt.x, vuurtoren.position.y + 16.2, vt.z); scene.add(lamp);
const bundelMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
for (const k of [1, -1]) { const g = new THREE.CylinderGeometry(0.4, 9, 110, 20, 1, true); g.translate(0, 55, 0); g.rotateZ(-Math.PI / 2 * k); const b = new THREE.Mesh(g, bundelMat); lamp.add(b); }
const lampLicht = new THREE.PointLight(0xffe2a0, 0, 80, 1.2); lamp.add(lampLicht);

const huisPos = new THREE.Vector3(vt.x - 11, 0, vt.z + 8); huisPos.y = Math.min(hoogte(huisPos.x - 2, huisPos.z - 2), hoogte(huisPos.x + 2, huisPos.z + 2), hoogte(huisPos.x, huisPos.z)) - 0.2;
{
  const g = new THREE.Group(); g.position.copy(huisPos); g.rotation.y = 0.5;
  g.add(mesh(new THREE.BoxGeometry(5, 3, 4), M(0xd8c7a3), 0, 1.5, 0));
  const dg = new THREE.CylinderGeometry(3.2, 3.2, 5.8, 3, 1); dg.rotateX(-Math.PI / 2); dg.rotateY(Math.PI / 2); const dak = mesh(dg, M(0x7a3b2a, { flatShading: true })); dak.scale.set(1, 0.6, 0.78); dak.position.y = 3 + 0.96; g.add(dak);
  g.add(mesh(new THREE.BoxGeometry(1, 1.9, 0.1), M(0x5a3a22), 0.8, 0.95, 2.02));
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), M(0x9fd3e6, { emissive: 0xffc860, emissiveIntensity: 0 }), -1.3, 1.8, 2.02));
  g.add(mesh(new THREE.BoxGeometry(0.5, 1.5, 0.5), M(0x777777), 1.6, 5, -0.8));
  scene.add(g); g.userData.raam = g.children[3]; camObstakels.push(...g.children);
  botsers.push({ x: huisPos.x, z: huisPos.z, r: 3.3 });
  vrijeZones.push({ x: huisPos.x, z: huisPos.z, r: 8 });
  var huis = g;
}
const vuurPos = new THREE.Vector3(vt.x - 6, 0, vt.z + 13); vuurPos.y = hoogte(vuurPos.x, vuurPos.z);
const vlammen = [];
{
  const g = new THREE.Group(); g.position.copy(vuurPos);
  for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 6), M(0x5b3a1e)); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 4; l.position.y = 0.15; g.add(l); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.add(mesh(new THREE.DodecahedronGeometry(0.22, 0), M(0x888888), Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8)); }
  for (const [s, k] of [[0.45, 0xff6a1a], [0.3, 0xffc23a]]) { const v = new THREE.Mesh(new THREE.ConeGeometry(s, s * 3, 7), new THREE.MeshBasicMaterial({ color: k, transparent: true, opacity: 0.9 })); v.position.y = s * 1.5 + 0.1; g.add(v); vlammen.push(v); }
  const pl = new THREE.PointLight(0xff8a3a, 14, 22, 1.4); pl.position.y = 1.2; g.add(pl); g.userData.licht = pl;
  scene.add(g); var kampvuur = g;
  botsers.push({ x: vuurPos.x, z: vuurPos.z, r: 1 });
  for (const [ox, oz, ry] of [[1.8, 0.6, 0.3], [-1.6, 1.2, -0.6]]) { const b = mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.8, 8), M(0x6b4423)); b.rotation.z = Math.PI / 2; b.rotation.y = ry; b.position.set(vuurPos.x + ox, hoogte(vuurPos.x + ox, vuurPos.z + oz) + 0.25, vuurPos.z + oz); scene.add(b); }
}
vrijeZones.push({ x: vuurPos.x, z: vuurPos.z, r: 5 });
// pad van stenen tussen huisje en vuurtoren
for (let i = 0; i < 12; i++) { const t = i / 11, x = lerp(huisPos.x, vt.x, t) + Math.sin(i) * 0.6, z = lerp(huisPos.z, vt.z, t) + 2 * Math.sin(t * 3.14); const s = mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.12, 7), M(0xa49e8e), x, hoogte(x, z) + 0.02, z, false); scene.add(s); }

// ruïne
{
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = ruine.x + Math.cos(a) * 6, z = ruine.z + Math.sin(a) * 6, y = hoogte(x, z);
    if (i === 3 || i === 6) { const p = mesh(new THREE.BoxGeometry(0.9, 0.9, 4), M(0xb9b0a0)); p.position.set(x, y + 0.3, z); p.rotation.y = a; p.rotation.x = 0.1; scene.add(p); continue; }
    const h = 2 + R() * 3; const p = mesh(new THREE.BoxGeometry(0.9, h, 0.9), M(0xc2b9a7)); p.position.set(x, y + h / 2 - 0.2, z); p.rotation.y = a; scene.add(p);
    if (i % 2 === 0) { const kap = mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), M(0xb0a796)); kap.position.set(x, y + h - 0.05, z); scene.add(kap); }
    botsers.push({ x, z, r: 0.8 });
  }
  const vloer = mesh(new THREE.CylinderGeometry(7, 7.3, 0.4, 16), M(0xa8a090), ruine.x, ruine.y - 0.05, ruine.z, false); scene.add(vloer);
}

// ---------- bomen, stenen, gras ----------
function palmGeo() {
  const delen = [];
  const stam = new THREE.CylinderGeometry(0.16, 0.28, 5.2, 6, 5);
  const p = stam.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 2.6; p.setX(i, p.getX(i) + (y / 5.2) ** 2 * 0.9); }
  stam.translate(0, 2.6, 0); delen.push(kleur(stam, 0x8a6a45));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.BoxGeometry(0.7, 0.05, 3.2, 1, 1, 3); const bp = b.attributes.position;
    for (let j = 0; j < bp.count; j++) { const z = bp.getZ(j) + 1.6; bp.setY(j, bp.getY(j) - (z / 3.2) ** 2 * 1.1); bp.setX(j, bp.getX(j) * (1 - z / 4)); }
    b.translate(0, 0, 1.6); b.rotateX(-0.25); b.rotateY(i / 7 * Math.PI * 2 + 0.3); b.translate(0.9, 5.2, 0);
    delen.push(kleur(b, i % 2 ? 0x3f8f3a : 0x4fa340));
  }
  for (let i = 0; i < 3; i++) { const k = new THREE.SphereGeometry(0.2, 6, 4); k.translate(0.9 + Math.cos(i * 2) * 0.25, 4.95, Math.sin(i * 2) * 0.25); delen.push(kleur(k, 0x5b4022)); }
  return mergeGeometries(delen);
}
function loofboomGeo() {
  const stam = new THREE.CylinderGeometry(0.25, 0.4, 3.5, 6); stam.translate(0, 1.75, 0);
  const k1 = new THREE.IcosahedronGeometry(2.1, 0); k1.translate(0, 4.3, 0);
  const k2 = new THREE.IcosahedronGeometry(1.5, 0); k2.translate(0.9, 5.4, 0.4);
  const k3 = new THREE.IcosahedronGeometry(1.4, 0); k3.translate(-0.9, 5.0, -0.5);
  return mergeGeometries([kleur(stam, 0x6e4c2c), kleur(k1, 0x5c9a3c), kleur(k2, 0x6aab45), kleur(k3, 0x4f8c36)]);
}
function denGeo() {
  const stam = new THREE.CylinderGeometry(0.2, 0.32, 2, 6); stam.translate(0, 1, 0);
  const d = [kleur(stam, 0x5e4026)];
  [[2.3, 2.6, 2.2], [1.8, 2.3, 3.6], [1.2, 2, 4.9]].forEach(([r, h, y]) => { const c = new THREE.ConeGeometry(r, h, 7); c.translate(0, y, 0); d.push(kleur(c, 0x2f6b3a)); });
  return mergeGeometries(d);
}
const boomMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
function plantBomen(geo, n, kies, rnd = R) {
  const plekken = [];
  for (let i = 0; i < n * 8 && plekken.length < n; i++) { const p = kies(); if (p) plekken.push(p); }
  const im = new THREE.InstancedMesh(geo, boomMat, plekken.length);
  im.castShadow = true; im.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  plekken.forEach((p, i) => {
    const sc = 0.75 + rnd() * 0.6;
    e.set((rnd() - 0.5) * 0.12, rnd() * 6.28, (rnd() - 0.5) * 0.12); q.setFromEuler(e); s.setScalar(sc);
    m.compose(new THREE.Vector3(p.x, p.y - 0.15, p.z), q, s); im.setMatrixAt(i, m);
    c.setHSL(0, 0, 0.85 + rnd() * 0.3); im.setColorAt(i, c);
    botsers.push({ x: p.x, z: p.z, r: 0.5 * sc + 0.2 });
    vrijeZones.push({ x: p.x, z: p.z, r: 1.2 });
  });
  scene.add(im); camObstakels.push(im);
}
plantBomen(palmGeo(), 70, () => zoekPlek(1.3, 4.5, { maxHelling: 0.5 }));
plantBomen(palmGeo(), 7, () => zoekPlek(0.9, 3.5, { gebied: 'eilandje', maxHelling: 0.6 }));
plantBomen(loofboomGeo(), 110, () => zoekPlek(4.5, 17, { maxHelling: 0.7 }));
plantBomen(denGeo(), 70, () => zoekPlek(12, 40, { maxHelling: 0.8 }));
{ // stenen
  const geo = new THREE.DodecahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ color: 0x9a948a, flatShading: true, roughness: 1 });
  const n = 90, im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = im.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0;
  for (let i = 0; i < n; i++) {
    const p = zoekPlek(-0.5, 30, { maxHelling: 1.5, gebied: i < 8 ? 'eilandje' : 'land' }); if (!p) continue;
    const sc = 0.3 + R() ** 2 * 1.6;
    e.set(R() * 3, R() * 3, R() * 3); q.setFromEuler(e);
    m.compose(new THREE.Vector3(p.x, p.y + sc * 0.2, p.z), q, new THREE.Vector3(sc * (1 + R() * 0.5), sc * 0.7, sc)); im.setMatrixAt(k++, m);
    if (sc > 0.7) botsers.push({ x: p.x, z: p.z, r: sc * 0.9 });
  }
  im.count = k; scene.add(im);
}
{ // grasplukjes en bloemen
  const gm = new THREE.InstancedMesh(new THREE.ConeGeometry(0.1, 0.7, 3), new THREE.MeshStandardMaterial({ color: 0x5f9c3c, roughness: 1 }), 2600);
  const bm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 500);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); let gi = 0, bi = 0;
  const bloemKl = [0xffffff, 0xffd84a, 0xe9579b, 0x9b7ff0, 0xff7a3d];
  for (let i = 0; i < 30000 && (gi < 2600 || bi < 500); i++) {
    const x = -140 + R() * 280, z = -115 + R() * 230, h = hoogte(x, z);
    if (h < 2.6 || h > 22 || helling(x, z) > 0.8) continue;
    if (gi < 2600 && R() < 0.85) { e.set((R() - 0.5) * 0.5, R() * 3, (R() - 0.5) * 0.5); q.setFromEuler(e); m.compose(new THREE.Vector3(x, h + 0.25, z), q, new THREE.Vector3(1, 0.6 + R() * 0.8, 1)); gm.setMatrixAt(gi, m); c.setHSL(0.25 + R() * 0.06, 0.5, 0.32 + R() * 0.12); gm.setColorAt(gi++, c); }
    else if (bi < 500) { m.makeTranslation(x, h + 0.22, z); bm.setMatrixAt(bi, m); bm.setColorAt(bi++, c.set(bloemKl[(R() * bloemKl.length) | 0])); }
  }
  gm.count = gi; bm.count = bi; gm.receiveShadow = true; scene.add(gm, bm);
}

// ---------- poppetjes ----------
function maakPoppetje(k) {
  const g = new THREE.Group(), u = {};
  u.lijf = mesh(new THREE.BoxGeometry(0.72, 0.8, 0.42), M(k.shirt), 0, 1.17, 0); g.add(u.lijf);
  if (k.streep) for (const y of [0.95, 1.2, 1.45]) g.add(mesh(new THREE.BoxGeometry(0.73, 0.07, 0.43), M(k.streep), 0, y, 0));
  u.hoofd = new THREE.Group(); u.hoofd.position.y = 1.82; g.add(u.hoofd);
  u.hoofd.add(mesh(new THREE.SphereGeometry(0.29, 18, 14), M(k.huid)));
  for (const s of [-1, 1]) u.hoofd.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), M(0x1a1a1a), s * 0.1, 0.04, 0.26, false));
  u.hoofd.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), M(k.huid), 0, -0.03, 0.29, false));
  if (k.baard) { u.hoofd.add(mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), M(k.baard), 0, -0.02, 0.05)); }
  if (k.hoed === 'zuidwester') { u.hoofd.add(mesh(new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M(k.hoedKl), 0, 0.06, 0)); const rand = mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.05, 18), M(k.hoedKl), 0, 0.06, -0.06); rand.rotation.x = -0.15; u.hoofd.add(rand); }
  else if (k.hoed === 'pet') { u.hoofd.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 16), M(k.hoedKl), 0, 0.2, 0)); u.hoofd.add(mesh(new THREE.BoxGeometry(0.4, 0.04, 0.25), M(0x111111), 0, 0.12, 0.3)); }
  const lid = (x, y, l, w, kl) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); piv.add(mesh(new THREE.BoxGeometry(w, l, w), M(kl), 0, -l / 2, 0)); g.add(piv); return piv; };
  u.armL = lid(0.47, 1.52, 0.68, 0.2, k.shirt); u.armR = lid(-0.47, 1.52, 0.68, 0.2, k.shirt);
  for (const a of [u.armL, u.armR]) a.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), M(k.huid), 0, -0.72, 0));
  u.beenL = lid(0.18, 0.78, 0.74, 0.25, k.broek); u.beenR = lid(-0.18, 0.78, 0.74, 0.25, k.broek);
  for (const b of [u.beenL, u.beenR]) b.add(mesh(new THREE.BoxGeometry(0.27, 0.14, 0.38), M(k.schoen || 0x3a2a1a), 0, -0.72, 0.06));
  g.userData = u;
  return g;
}
function animeer(p, fase, mate, stand = 'lopen') {
  const u = p.userData;
  if (stand === 'zitten') { u.beenL.rotation.x = u.beenR.rotation.x = -1.4; u.armL.rotation.x = u.armR.rotation.x = -0.6; u.armL.rotation.z = u.armR.rotation.z = 0; u.lijf.position.y = 1.17; return; }
  if (stand === 'zwemmen') { const s = Math.sin(fase); u.armL.rotation.x = -2.6 + s * 0.9; u.armR.rotation.x = -2.6 - s * 0.9; u.beenL.rotation.x = s * 0.5; u.beenR.rotation.x = -s * 0.5; u.armL.rotation.z = u.armR.rotation.z = 0; return; }
  if (stand === 'graven') { const s = Math.sin(fase * 1.5); u.armL.rotation.x = u.armR.rotation.x = -1.2 + s * 0.7; u.beenL.rotation.x = u.beenR.rotation.x = 0; return; }
  if (stand === 'lucht') { u.armL.rotation.x = u.armR.rotation.x = -0.4; u.armL.rotation.z = -0.5; u.armR.rotation.z = 0.5; u.beenL.rotation.x = -0.5; u.beenR.rotation.x = 0.2; return; }
  const s = Math.sin(fase) * mate;
  u.beenL.rotation.x = s * 0.8; u.beenR.rotation.x = -s * 0.8;
  u.armL.rotation.x = -s * 0.7; u.armR.rotation.x = s * 0.7;
  u.armL.rotation.z = lerp(-0.06, 0, mate); u.armR.rotation.z = lerp(0.06, 0, mate);
  u.lijf.position.y = 1.17 + Math.abs(Math.cos(fase)) * 0.06 * mate;
}
const speler = maakPoppetje({ shirt: 0x2f6fb5, streep: 0xf2f2f2, broek: 0x3c4a5e, huid: 0xf0c8a0, hoed: 'zuidwester', hoedKl: 0xf2c230 });
scene.add(speler);
const joost = maakPoppetje({ shirt: 0x24384f, broek: 0x3d3a34, huid: 0xe6b894, baard: 0xeeeeee, hoed: 'pet', hoedKl: 0x1b2533 });
const joostPos = new THREE.Vector3(vuurPos.x + 2.2, 0, vuurPos.z - 1.6); joostPos.y = hoogte(joostPos.x, joostPos.z);
joost.position.copy(joostPos); scene.add(joost);
botsers.push({ x: joostPos.x, z: joostPos.z, r: 0.6 });
const vraagteken = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.font = 'bold 110px system-ui'; g.textAlign = 'center'; g.fillStyle = '#ffd27a'; g.strokeStyle = '#3a2600'; g.lineWidth = 8; g.strokeText('!', 64, 105); g.fillText('!', 64, 105); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.setScalar(0.9); s.position.y = 2.75; return s; })();
joost.add(vraagteken);

// ---------- boot ----------
function maakBoot() {
  const g = new THREE.Group(), u = {};
  const romp = new THREE.BoxGeometry(2.4, 1.1, 6.2, 4, 2, 10);
  const pinch = geo => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); let f = 1; if (z > 0.6) f = 1 - ((z - 0.6) / 2.5) ** 1.6 * 0.92; if (z < -2.4) f *= 0.9; if (y < 0) f *= 0.72; p.setX(i, p.getX(i) * f); if (y < 0 && Math.abs(z) < 2.6) p.setY(i, y - 0.15 * (1 - Math.abs(z) / 2.6)); } geo.computeVertexNormals(); return geo; };
  u.romp = mesh(pinch(romp), M(0xf4f1ea), 0, 0.45, 0); g.add(u.romp);
  g.add(mesh(pinch(new THREE.BoxGeometry(2.46, 0.16, 6.26, 4, 1, 10)), M(0x1f5f99), 0, 0.72, 0));
  g.add(mesh(pinch(new THREE.BoxGeometry(2.1, 0.08, 5.8, 4, 1, 10)), M(0xb98a55), 0, 0.98, 0));
  g.add(mesh(new THREE.BoxGeometry(1.4, 0.55, 1.5), M(0xe9e4d8), 0, 1.25, -1.2));
  u.mast = new THREE.Group(); u.mast.position.set(0, 1, 0.7); g.add(u.mast);
  u.mast.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 6.5, 8), M(0xcfc8b8), 0, 3.25, 0));
  u.giek = mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), M(0xcfc8b8), 0, 0.8, -1.5); u.giek.rotation.x = Math.PI / 2; u.mast.add(u.giek);
  const vorm = new THREE.Shape(); vorm.moveTo(0, 0.85); vorm.lineTo(0, 6.2); vorm.quadraticCurveTo(-1.2, 3.2, -2.9, 0.85); vorm.lineTo(0, 0.85);
  const zg = new THREE.ShapeGeometry(vorm, 8); zg.rotateY(-Math.PI / 2);
  u.zeil = mesh(zg, M(0xfbf7ee, { side: THREE.DoubleSide, roughness: 0.95 })); u.mast.add(u.zeil);
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.9, 0.7), M(0x8a6a45), 0, 0.3, -3.25));
  // gaten in de romp (wrak)
  u.gaten = [];
  for (const [x, y, z] of [[1.05, 0.5, 0.4], [-1.0, 0.45, -0.8], [0.95, 0.55, -1.9]]) { const gat = mesh(new THREE.CircleGeometry(0.32, 7), new THREE.MeshBasicMaterial({ color: 0x2a1b10 }), x * 1.02, y, z, false); gat.rotation.y = Math.sign(x) * Math.PI / 2; g.add(gat); u.gaten.push(gat); }
  g.userData = u; return g;
}
const boot = maakBoot(); scene.add(boot);
function zetBootStaat() {
  const u = boot.userData;
  if (S.boot) { u.zeil.visible = true; u.mast.rotation.set(0, 0, 0); u.mast.scale.y = 1; u.gaten.forEach(g => g.visible = false); }
  else { u.zeil.visible = false; u.mast.rotation.set(0.15, 0, 0.9); u.mast.scale.y = 0.55; u.gaten.forEach(g => g.visible = true); }
}

// ---------- verzamelbare voorwerpen ----------
const items = []; // {id, soort, obj, gloed, pos}
function maakKist() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), M(0x7a4a24), 0, 0.35, 0));
  for (const x of [-0.5, 0.5]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.72, 0.82), M(0xd6a84a, { metalness: 0.6, roughness: 0.4 }), x, 0.35, 0));
  const deksel = new THREE.Group(); deksel.position.set(0, 0.7, -0.4); g.add(deksel);
  const dg = new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12, 1, false, 0, Math.PI); dg.rotateZ(Math.PI / 2); dg.translate(0, 0, 0.4);
  deksel.add(mesh(dg, M(0x8a5530)));
  deksel.add(mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), M(0xd6a84a, { metalness: 0.6, roughness: 0.4 }), 0, 0, 0.82));
  g.userData.deksel = deksel; return g;
}
const schelpGeo = (() => { const g = new THREE.ConeGeometry(0.22, 0.32, 9, 1); g.rotateX(Math.PI / 2); g.scale(1, 0.55, 1); return g; })();
const schelpKl = [0xf7c6c7, 0xfbe3c4, 0xf2a5a0, 0xe8d8f5, 0xffffff];
function voegItem(id, soort, pos, obj, glSchaal = 1.4) {
  obj.position.copy(pos); scene.add(obj);
  const gl = gloed(glSchaal); gl.position.copy(pos); gl.position.y += 0.5; scene.add(gl);
  items.push({ id, soort, obj, gloed: gl, pos: pos.clone(), basisY: obj.position.y });
}
const plankPlekken = [];
for (let i = 0; i < 3; i++) {
  const p = zoekPlek(0.4, 2.2, { maxHelling: 0.4, ver: [{ x: wrakPos.x, z: wrakPos.z, r: 45 }, ...plankPlekken.map(q => ({ x: q.x, z: q.z, r: 70 }))] }) || zoekPlek(0.4, 2.5, { maxHelling: 0.6 });
  plankPlekken.push(p);
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.12, 0.42), M(0x9b7448), 0, 0.08, 0));
  g.add(mesh(new THREE.BoxGeometry(1.7, 0.1, 0.36), M(0x8a6339), 0.2, 0.2, 0.18)); g.children[1].rotation.y = 0.35;
  g.rotation.y = R() * 6.28;
  voegItem('plank' + i, 'plank', new THREE.Vector3(p.x, hoogte(p.x, p.z) + 0.02, p.z), g, 2.2);
}
for (let i = 0; i < 20; i++) {
  const p = i < 3 ? zoekPlek(0.2, 2, { gebied: 'eilandje', maxHelling: 0.8 }) : zoekPlek(0.2, 2.4, { maxHelling: 0.8 });
  if (!p) continue;
  const s = mesh(schelpGeo, M(schelpKl[i % schelpKl.length], { roughness: 0.4 }), 0, 0, 0); s.rotation.y = R() * 6.28;
  voegItem('schelp' + i, 'schelp', new THREE.Vector3(p.x, hoogte(p.x, p.z) + 0.08, p.z), s, 1.1);
}
const touwKist = maakKist(); touwKist.rotation.y = R() * 6.28;
voegItem('touwkist', 'kist', new THREE.Vector3(ruine.x, ruine.y + 0.15, ruine.z), touwKist, 2.4);
// schatplek
const kruis = new THREE.Group();
for (const r of [0.785, -0.785]) { const b = mesh(new THREE.BoxGeometry(2, 0.05, 0.35), M(0xc8302a, { emissive: 0x5a0a08 }), 0, 0, 0, false); b.rotation.y = r; kruis.add(b); }
kruis.position.set(schatPos.x, hoogte(schatPos.x, schatPos.z) + 0.06, schatPos.z); scene.add(kruis);
const schatKist = maakKist(); schatKist.scale.setScalar(1.2); schatKist.visible = false; scene.add(schatKist);
const goud = new THREE.Group(); for (let i = 0; i < 14; i++) goud.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10), M(0xffcc33, { metalness: 0.9, roughness: 0.25, emissive: 0x553300 }), (R() - 0.5) * 0.8, 0.55 + R() * 0.15, (R() - 0.5) * 0.45, false)); schatKist.add(goud); goud.visible = false;
const schatLicht = new THREE.PointLight(0xffc040, 0, 14, 1.5); schatLicht.position.y = 1.4; schatKist.add(schatLicht);

// meeuwen
const meeuwen = [];
{
  const vleugel = new THREE.BoxGeometry(1.1, 0.04, 0.35); vleugel.translate(0.55, 0, 0);
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CapsuleGeometry(0.12, 0.5, 3, 6), M(0xf6f6f6), 0, 0, 0, false)); g.children[0].rotation.x = Math.PI / 2;
    const l = mesh(vleugel, M(0xe8e8e8), 0.08, 0, 0, false), r = mesh(vleugel, M(0xe8e8e8), -0.08, 0, 0, false); r.scale.x = -1;
    g.add(l, r); g.userData = { l, r, cx: (R() - 0.5) * 200, cz: (R() - 0.5) * 160, rad: 20 + R() * 40, h: 25 + R() * 20, v: (0.15 + R() * 0.15) * (R() < 0.5 ? 1 : -1), f: R() * 6 };
    scene.add(g); meeuwen.push(g);
  }
}

// ---------- nieuwe eilanden aankleden ----------
const R2 = rng(4242);
function zoekPlekE(e, hmin, hmax, maxHelling = 0.7) {
  for (let i = 0; i < 3000; i++) {
    const a = R2() * 6.283, rr = Math.sqrt(R2()), x = e.x + Math.cos(a) * rr * e.rx, z = e.z + Math.sin(a) * rr * e.rz, h = hoogte(x, z);
    if (h < hmin || h > hmax || helling(x, z) > maxHelling || !isVrij(x, z)) continue;
    return new THREE.Vector3(x, h, z);
  }
  return null;
}
const [E_PALM, E_ROTS, E_VULK, E_WOUD, E_ZAND] = EILANDEN;
{
  const pg = palmGeo(), lg = loofboomGeo(), dg = denGeo();
  plantBomen(pg, 28, () => zoekPlekE(E_PALM, 0.8, 6), R2);
  plantBomen(pg, 10, () => zoekPlekE(E_WOUD, 0.8, 3.5), R2);
  plantBomen(lg, 70, () => zoekPlekE(E_WOUD, 3, 18), R2);
  plantBomen(dg, 30, () => zoekPlekE(E_WOUD, 8, 30), R2);
  plantBomen(dg, 22, () => zoekPlekE(E_ROTS, 4, 22, 0.9), R2);
  plantBomen(pg, 8, () => zoekPlekE(E_VULK, 0.8, 4), R2);
  plantBomen(pg, 5, () => zoekPlekE(E_ZAND, 0.6, 3), R2);
  // stenen
  const plan = [[E_ROTS, 40, 0x8f8a80], [E_VULK, 24, 0x4a4440], [E_PALM, 5, 0x9a948a], [E_WOUD, 8, 0x9a948a], [E_ZAND, 4, 0xb0a890]];
  for (const [e, n, k] of plan) {
    const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: k, flatShading: true, roughness: 1 }), n);
    im.castShadow = im.receiveShadow = true; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(); let c = 0;
    for (let i = 0; i < n; i++) { const p = zoekPlekE(e, -0.5, 40, 2); if (!p) continue; const sc = 0.4 + R2() ** 2 * (e === E_ROTS ? 2.6 : 1.4); eu.set(R2() * 3, R2() * 3, R2() * 3); q.setFromEuler(eu); m.compose(new THREE.Vector3(p.x, p.y + sc * 0.2, p.z), q, new THREE.Vector3(sc * (1 + R2() * 0.5), sc * 0.75, sc)); im.setMatrixAt(c++, m); if (sc > 0.7) botsers.push({ x: p.x, z: p.z, r: sc * 0.9 }); }
    im.count = c; scene.add(im);
  }
  // gras
  const gm = new THREE.InstancedMesh(new THREE.ConeGeometry(0.1, 0.7, 3), new THREE.MeshStandardMaterial({ color: 0x5f9c3c, roughness: 1 }), 1400);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), c = new THREE.Color(); let gi = 0;
  for (const e of [E_WOUD, E_PALM, E_ROTS]) for (let i = 0; i < 2500 && gi < 1400; i++) {
    const a = R2() * 6.283, rr = Math.sqrt(R2()), x = e.x + Math.cos(a) * rr * e.rx, z = e.z + Math.sin(a) * rr * e.rz, h = hoogte(x, z);
    if (h < 2.6 || h > 22 || helling(x, z) > 0.8 || R2() < 0.4) continue;
    eu.set((R2() - 0.5) * 0.5, R2() * 3, (R2() - 0.5) * 0.5); q.setFromEuler(eu); m.compose(new THREE.Vector3(x, h + 0.25, z), q, new THREE.Vector3(1, 0.6 + R2() * 0.8, 1)); gm.setMatrixAt(gi, m); c.setHSL(0.25 + R2() * 0.06, 0.5, 0.32 + R2() * 0.12); gm.setColorAt(gi++, c);
  }
  gm.count = gi; scene.add(gm);
}
// rook uit de vulkaan
const rookTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(210,210,210,.9)'); gr.addColorStop(1, 'rgba(200,200,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const rookBasis = new THREE.Vector3(E_VULK.x, hoogte(E_VULK.x + E_VULK.rx * 0.16, E_VULK.z) + 1, E_VULK.z);
const rook = [];
for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: rookTex, transparent: true, depthWrite: false })); s.userData.f = i / 10; scene.add(s); rook.push(s); }
// flessenpost: één per nieuw eiland
const FLESTEKSTEN = [
  'Dag 12. Alleen kokosnoten. Kapitein Zoutvoet liet me hier achter omdat mijn koffie te slap was. Als iemand dit vindt: neem koffie mee. Sterke. — Kok Pieter',
  'Wie de rotsen beklimt, ziet bij helder weer alle eilanden tegelijk. Joost zegt dat je zijn vuurtoren herkent aan één flits per paar tellen. Ik tel er twee. Ik vertrouw Joost niet.',
  'De berg rookt weer. Zoutvoet beweerde dat hij er ooit een ei op bakte. Ik heb het geprobeerd. Het ei won.',
  'In dit bos groeit het beste hout van de hele archipel. Prima voor huizen en steigers, mocht je ooit een eigen haven willen bouwen. Druk op B, zeggen ze. Geen idee wat dat betekent.',
  'Bij laag water loop je hier kilometers droog. Bij hoog water: neem een boot. Groet, een zeer natte zeeman.',
];
EILANDEN.forEach((e, i) => {
  const p = zoekPlekE(e, 0.3, 2.2, 0.8) || zoekPlekE(e, 0.2, 8, 1.5); if (!p) return;
  const g = new THREE.Group(), glasM = M(0x3f9a5a, { transparent: true, opacity: 0.75, roughness: 0.15 });
  const deel = (geo, mat, x) => { const m = mesh(geo, mat, x, 0.12, 0); m.rotation.z = Math.PI / 2; g.add(m); };
  deel(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 10), glasM, 0); deel(new THREE.CylinderGeometry(0.05, 0.08, 0.16, 8), glasM, 0.28);
  deel(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), M(0xb08850), 0.38); deel(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), M(0xf3ead2), 0);
  g.rotation.y = R2() * 6.28;
  voegItem('fles' + i, 'fles', new THREE.Vector3(p.x, p.y + 0.02, p.z), g, 1.8);
});

// ---------- spelstaat ----------
const OPSLAG = 'zoutvoet-eiland-v1';
const S = { fase: 0, gepakt: [], touw: false, kaart: false, zeil: false, boot: false, schat: false, tijd: 0.3, speeltijd: 0, pos: null, inBoot: false, bootPos: null, bootRicht: 0 };
const telPlanken = () => S.gepakt.filter(i => i.startsWith('plank')).length;
const telSchelpen = () => S.gepakt.filter(i => i.startsWith('schelp')).length;
const telFlessen = () => S.gepakt.filter(i => i.startsWith('fles')).length;
const totaalFlessen = items.filter(i => i.soort === 'fles').length;
const totaalSchelpen = items.filter(i => i.soort === 'schelp').length;
const alleOnderdelen = () => telPlanken() >= 3 && S.touw && S.zeil;
let gebruiker = null, mijnNaam = 'Zeeman';
const opslagSleutel = () => OPSLAG + (gebruiker ? '-' + gebruiker.uid : '');
function bewaar() {
  if (!spelBezig) return;
  S.pos = [speler.position.x, speler.position.y, speler.position.z]; S.bootPos = [boot.position.x, boot.position.z]; S.bootRicht = bootRicht; S.bewaardOp = Date.now();
  try { localStorage.setItem(opslagSleutel(), JSON.stringify(S)); } catch { }
  if (gebruiker) online.bewaarOpslag(S);
}
let bewaard = null;

// ---------- geluid ----------
let ac = null, geluidAan = localStorage.getItem('zoutvoet-geluid') !== 'uit', golfGain = null, hoofdGain = null;
function startGeluid() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    hoofdGain = ac.createGain(); hoofdGain.gain.value = geluidAan ? 1 : 0; hoofdGain.connect(ac.destination);
    const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    golfGain = ac.createGain(); golfGain.gain.value = 0.15;
    src.connect(lp).connect(golfGain).connect(hoofdGain); src.start();
  } catch { ac = null; }
}
function piep(noten, type = 'sine', duur = 0.12, vol = 0.18) {
  if (!ac) return; const t0 = ac.currentTime;
  noten.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; const t = t0 + i * duur * 0.8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + duur * 2.2); o.connect(g).connect(hoofdGain); o.start(t); o.stop(t + duur * 2.4); });
}
const geluid = {
  schelp: () => piep([880, 1320], 'sine', 0.08, 0.14),
  pak: () => piep([523, 659, 784], 'triangle', 0.1, 0.18),
  kist: () => piep([392, 494, 587, 784], 'triangle', 0.12, 0.2),
  klaar: () => piep([523, 659, 784, 1047, 784, 1047], 'triangle', 0.14, 0.2),
  spring: () => piep([300, 420], 'sine', 0.05, 0.06),
  plons: () => piep([180, 120], 'sine', 0.1, 0.12),
  hamer: () => piep([200, 200, 200], 'square', 0.07, 0.07),
  schat: () => piep([523, 659, 784, 1047, 1319, 1568, 2093], 'triangle', 0.13, 0.22),
};
$('b-geluid').onclick = () => { geluidAan = !geluidAan; localStorage.setItem('zoutvoet-geluid', geluidAan ? 'aan' : 'uit'); $('b-geluid').textContent = geluidAan ? '🔊' : '🔇'; if (hoofdGain) hoofdGain.gain.value = geluidAan ? 1 : 0; };
$('b-geluid').textContent = geluidAan ? '🔊' : '🔇';

// ---------- interface ----------
function melding(t) { const d = document.createElement('div'); d.className = 'melding paneel'; d.textContent = t; $('meldingen').appendChild(d); setTimeout(() => d.remove(), 3300); }
let gesprekRij = [], gesprekKlaar = null;
function praat(regels, klaar) { gesprekRij = regels.slice(); gesprekKlaar = klaar || null; volgendeRegel(); }
function volgendeRegel() {
  if (!gesprekRij.length) { $('gesprek').style.display = 'none'; const k = gesprekKlaar; gesprekKlaar = null; if (k) k(); return; }
  const [wie, wat] = gesprekRij.shift();
  $('gesprek').querySelector('.wie').textContent = wie; $('gesprek').querySelector('.wat').textContent = wat;
  $('gesprek').style.display = 'block';
}
const inGesprek = () => $('gesprek').style.display === 'block';
$('gesprek').addEventListener('pointerdown', e => { e.stopPropagation(); volgendeRegel(); });

function werkUI() {
  const pl = telPlanken(), sc = telSchelpen();
  $('v-plank').classList.toggle('heb', pl > 0); $('v-plank').querySelector('span').textContent = `${pl}/3 planken`;
  $('v-touw').classList.toggle('heb', S.touw); $('v-zeil').classList.toggle('heb', S.zeil); $('v-kaart').classList.toggle('heb', S.kaart);
  $('v-fles').classList.toggle('heb', telFlessen() > 0); $('v-fles').querySelector('span').textContent = `${telFlessen()}/${totaalFlessen} post`;
  $('v-schelp').classList.toggle('heb', sc > 0); $('v-schelp').querySelector('span').textContent = `${sc}/${totaalSchelpen}`;
  let tekst, lijst = [];
  if (S.fase === 0) tekst = 'Je bent gestrand. Op de heuvel staat een vuurtoren: misschien woont daar iemand die kan helpen.';
  else if (!S.boot) {
    tekst = alleOnderdelen() ? 'Je hebt alles! Ga terug naar je boot op het strand en repareer hem.' : 'Verzamel wat je nodig hebt om je boot te repareren.';
    lijst = [[`3 planken (strandgoed) — ${pl}/3`, pl >= 3], ['Touw uit de kist bij de ruïne', S.touw], [`Zeil van Joost: breng 8 schelpen — ${Math.min(sc, 8)}/8`, S.zeil], ['Repareer de boot', false]];
  } else if (!S.schat) { tekst = 'Vaar met je boot naar het eilandje in het noordoosten en zoek het rode kruis van de schatkaart.'; lijst = [['Boot gerepareerd', true], ['Naar het eilandje varen', false], ['Graaf bij het kruis', false]]; }
  else { tekst = `De schat is gevonden! Bouw je eigen plekje (B), verken de andere eilanden en vind de flessenpost (${telFlessen()}/${totaalFlessen}) en alle schelpen (${sc}/${totaalSchelpen}).`; }
  $('opdr-tekst').textContent = tekst;
  $('opdr-lijst').innerHTML = lijst.map(([t, af]) => `<li class="${af ? 'af' : ''}">${t}</li>`).join('');
  vraagteken.visible = S.fase === 0 || (!S.zeil && sc >= 8);
  kruis.visible = S.kaart && !S.schat;
}
$('opdracht').addEventListener('pointerdown', () => $('opdracht').classList.toggle('open'));
$('opdracht').style.pointerEvents = 'auto';

// minikaart
const kaartBasis = document.createElement('canvas'); kaartBasis.width = kaartBasis.height = 440;
const K_MIN = { x: -345, z: -335 }, K_GROOT = 770;
{
  const g = kaartBasis.getContext('2d'), img = g.createImageData(440, 440);
  for (let j = 0; j < 440; j++) for (let i = 0; i < 440; i++) {
    const x = K_MIN.x + i / 440 * K_GROOT, z = K_MIN.z + j / 440 * K_GROOT, h = hoogte(x, z);
    let c;
    if (h < 0) { const d = klem(-h / 10, 0, 1); c = [lerp(80, 25, d), lerp(170, 90, d), lerp(200, 150, d)]; }
    else if (h < 1.8) c = [232, 214, 160];
    else if (h > 24) c = [150, 145, 135];
    else { const t = h / 24; c = [lerp(110, 60, t), lerp(175, 120, t), lerp(80, 60, t)]; }
    const k = (j * 440 + i) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
const kaartCtx = $('kaartje').getContext('2d');
const naarKaart = (x, z) => [(x - K_MIN.x) / K_GROOT * 440, (z - K_MIN.z) / K_GROOT * 440];
function tekenKaart() {
  const g = kaartCtx, groot = $('kaartje').classList.contains('groot');
  g.save(); g.clearRect(0, 0, 440, 440);
  const [px, pz] = naarKaart(speler.position.x, speler.position.z);
  const zoom = groot ? 1 : 3.4;
  g.translate(220, 220); g.scale(zoom, zoom); g.translate(groot ? -220 : -px, groot ? -220 : -pz);
  g.fillStyle = '#195a96'; g.fillRect(-600, -600, 1640, 1640);
  g.drawImage(kaartBasis, 0, 0);
  const stip = (x, z, kl, r = 5, tekst) => { const [a, b] = naarKaart(x, z); g.beginPath(); g.arc(a, b, r / zoom * 1.6, 0, 6.29); g.fillStyle = kl; g.fill(); g.lineWidth = 1.5 / zoom * 1.6; g.strokeStyle = '#0008'; g.stroke(); if (tekst && groot) { g.font = `600 ${13}px system-ui`; g.fillStyle = '#fff'; g.strokeStyle = '#000a'; g.lineWidth = 3; g.strokeText(tekst, a + 9, b + 4); g.fillText(tekst, a + 9, b + 4); } };
  stip(vt.x, vt.z, '#ff5a4a', 5, 'Vuurtoren');
  if (groot) for (const e of [...EILANDEN, { naam: 'Zoutvoet-eiland', x: 0, z: 100, rz: 0 }, ...(S.kaart ? [{ naam: 'Schateilandje', x: EILANDJE.x, z: EILANDJE.z, rz: 34 }] : [])]) {
    const [a, b] = naarKaart(e.x, e.z + (e.rz || 0) + 6); g.font = 'italic 600 13px Georgia,serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#0009'; g.fillStyle = '#ffe9b0'; g.strokeText(e.naam, a, b + 10); g.fillText(e.naam, a, b + 10); g.textAlign = 'left';
  }
  for (const gb of gebouwen.values()) { const [a, b] = naarKaart(gb.voetW.cx, gb.voetW.cz); g.fillStyle = gb.d.s === 'steiger' ? '#8a6339' : '#e0a060'; g.fillRect(a - 2.2 / zoom * 1.6, b - 2.2 / zoom * 1.6, 4.4 / zoom * 1.6, 4.4 / zoom * 1.6); }
  if (S.fase > 0 && !S.touw) stip(ruine.x, ruine.z, '#ffd27a', 5, 'Ruïne (touw)');
  if (S.kaart && !S.schat) { const [a, b] = naarKaart(schatPos.x, schatPos.z), r = 7 / zoom * 1.6; g.strokeStyle = '#e02020'; g.lineWidth = 3 / zoom * 1.6; g.beginPath(); g.moveTo(a - r, b - r); g.lineTo(a + r, b + r); g.moveTo(a + r, b - r); g.lineTo(a - r, b + r); g.stroke(); }
  stip(boot.position.x, boot.position.z, '#ffffff', 4, S.boot ? 'Boot' : 'Wrak');
  for (const o of anderen.values()) stip(o.pop.position.x, o.pop.position.z, o.kleurCss, 4.5, o.naam);
  // speler
  const [a, b] = naarKaart(speler.position.x, speler.position.z), rr = 1 / zoom * 1.6;
  g.translate(a, b); g.rotate(-kijkRicht() + Math.PI);
  g.beginPath(); g.moveTo(0, -9 * rr); g.lineTo(6 * rr, 7 * rr); g.lineTo(0, 3 * rr); g.lineTo(-6 * rr, 7 * rr); g.closePath();
  g.fillStyle = '#ffd27a'; g.fill(); g.strokeStyle = '#3a2600'; g.lineWidth = 1.5 * rr; g.stroke();
  g.restore();
}
$('kaartje').addEventListener('pointerdown', e => { e.stopPropagation(); $('kaartje').classList.toggle('groot'); });

// ---------- invoer ----------
const toets = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyT' && spelBezig && chatActief && !inGesprek()) { e.preventDefault(); openChat(); return; }
  if (e.repeat && (e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); return; }
  toets[e.code] = true;
  if (!spelBezig) return;
  if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') { e.preventDefault(); actie(); }
  if (e.code === 'Space') { e.preventDefault(); if (inGesprek()) volgendeRegel(); else springVraag = true; }
  if (e.code === 'KeyM') $('kaartje').classList.toggle('groot');
  if (e.code === 'KeyB') { if (bouwModus) stopBouwModus(); else if ($('bouwmenu').style.display === 'block') sluitBouwmenu(); else openBouwmenu(); }
  if (e.code === 'KeyR' && bouwModus && !bouwModus.afbreken) bouwModus.extra += (e.shiftKey ? -1 : 1) * Math.PI / 4;
  if (e.code === 'Escape') { stopBouwModus(); sluitBouwmenu(); }
  if (e.code === 'KeyH') toonHulp();
});
addEventListener('keyup', e => { toets[e.code] = false; });
addEventListener('blur', () => { for (const k in toets) toets[k] = false; });
let camYaw = 0, camPitch = 0.32, camAfstand = 9, camDoelAfstand = 9, springVraag = false;
const stok = { id: null, x0: 0, y0: 0, x: 0, y: 0 }, sleep = { id: null, x: 0, y: 0 };
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.focus();
  if (inGesprek()) { volgendeRegel(); return; }
  if (mobiel && e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && stok.id === null) {
    Object.assign(stok, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    const s = $('stok'); s.style.display = 'block'; s.style.left = (e.clientX - 60) + 'px'; s.style.top = (e.clientY - 60) + 'px'; $('knop-stok').style.transform = '';
  } else if (sleep.id === null) { Object.assign(sleep, { id: e.pointerId, x: e.clientX, y: e.clientY }); }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stok.id) {
    let dx = e.clientX - stok.x0, dy = e.clientY - stok.y0; const l = Math.hypot(dx, dy), max = 55;
    if (l > max) { dx *= max / l; dy *= max / l; }
    stok.x = dx / max; stok.y = dy / max; $('knop-stok').style.transform = `translate(${dx}px,${dy}px)`;
  } else if (e.pointerId === sleep.id) {
    const f = e.pointerType === 'mouse' ? 0.005 : 0.008;
    camYaw -= (e.clientX - sleep.x) * f; camPitch = klem(camPitch + (e.clientY - sleep.y) * f, -0.25, 1.3);
    sleep.x = e.clientX; sleep.y = e.clientY;
  }
});
const losLaten = e => { if (e.pointerId === stok.id) { stok.id = null; stok.x = stok.y = 0; $('stok').style.display = 'none'; } if (e.pointerId === sleep.id) sleep.id = null; };
canvas.addEventListener('pointerup', losLaten); canvas.addEventListener('pointercancel', losLaten);
canvas.addEventListener('wheel', e => { e.preventDefault(); camDoelAfstand = klem(camDoelAfstand * (1 + Math.sign(e.deltaY) * 0.12), 3.5, 26); }, { passive: false });
$('t-actie').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (inGesprek()) volgendeRegel(); else actie(); });
$('t-spring').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (inGesprek()) volgendeRegel(); else springVraag = true; });
$('b-hulp').onclick = () => toonHulp();
function toonHulp() { praat(mobiel ? [['Besturing', 'Sleep links op het scherm om te lopen (ver duwen = rennen) en rechts om de camera te draaien. Met ✋ pak je dingen op, praat je en ga je aan boord. Met 🔨 bouw je een huisje, haven en meer.'], ['Besturing', 'Tik op het kaartje rechtsboven voor de grote kaart. Je voortgang wordt automatisch bewaard.']] : [['Besturing', 'WASD of pijltjes: lopen · Shift: rennen · Spatie: springen · E: oppakken, praten, aan boord gaan · B: bouwen (R draait).'], ['Besturing', 'Sleep met de muis om de camera te draaien, scroll om te zoomen. M: grote kaart · T: chatten. Je voortgang wordt automatisch bewaard.']]); }

// ---------- speler & camera ----------
let animStaat = 0, spelerV = 0;
let snelheid = new THREE.Vector3(), opGrond = true, loopFase = 0, kijkHoek = 0, inBoot = false, bootRicht = 0, bootSnelheid = 0, graven = 0, zwemt = false;
const kijkRicht = () => inBoot ? bootRicht : kijkHoek;
function zetSpelerOp(x, z) { speler.position.set(x, Math.max(grondOp(x, z, 1e9), -0.9), z); snelheid.set(0, 0, 0); }

function invoerVector() {
  let x = 0, y = 0;
  if (toets.KeyW || toets.ArrowUp || toets.KeyZ) y += 1;
  if (toets.KeyS || toets.ArrowDown) y -= 1;
  if (toets.KeyA || toets.ArrowLeft || toets.KeyQ) x -= 1;
  if (toets.KeyD || toets.ArrowRight) x += 1;
  let ren = toets.ShiftLeft || toets.ShiftRight;
  if (stok.id !== null) { x = stok.x; y = -stok.y; ren = Math.hypot(x, y) > 0.92; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x, y, ren };
}

function botsing(p) {
  for (const b of botsers) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), r = b.r + 0.35;
    if (d < r && d > 0.0001) { p.x = b.x + dx / d * r; p.z = b.z + dz / d * r; }
  }
  for (const r of rechthoeken) {
    if (p.y > r.top) continue;
    const dx = p.x - r.cx, dz = p.z - r.cz, hw = r.hw + 0.28, hl = r.hl + 0.28;
    let lx = dx * r.c - dz * r.s, lz = dx * r.s + dz * r.c;
    if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
      if (hw - Math.abs(lx) < hl - Math.abs(lz)) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz || 1) * hl;
      p.x = r.cx + lx * r.c + lz * r.s; p.z = r.cz - lx * r.s + lz * r.c;
    }
  }
}

function updateSpeler(dt, t) {
  if (inBoot) return updateBoot(dt, t);
  if (zit) {
    const iv = invoerVector();
    if (Math.hypot(iv.x, iv.y) > 0.2 || springVraag) { const zz = zit; zit = null; springVraag = false; zetSpelerOp(zz.x + Math.sin(zz.r) * 0.95, zz.z + Math.cos(zz.r) * 0.95); }
    else { speler.position.set(zit.x, zit.y, zit.z); speler.rotation.set(0, zit.r, 0); kijkHoek = zit.r; animeer(speler, 0, 0, 'zitten'); animStaat = 5; spelerV = 0; return; }
  }
  const inv = inGesprek() || graven > 0 ? { x: 0, y: 0, ren: false } : invoerVector();
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let mx = fx * inv.y + rx * inv.x, mz = fz * inv.y + rz * inv.x;
  const grond = grondOp(speler.position.x, speler.position.z, speler.position.y);
  zwemt = grond < -1.05;
  const max = zwemt ? 3.2 : inv.ren ? 9 : 4.8, l = Math.hypot(mx, mz);
  const doel = new THREE.Vector3(mx * max, 0, mz * max);
  const acc = opGrond || zwemt ? 12 : 3;
  snelheid.x = lerp(snelheid.x, doel.x, 1 - Math.exp(-acc * dt));
  snelheid.z = lerp(snelheid.z, doel.z, 1 - Math.exp(-acc * dt));
  if (l > 0.05) kijkHoek = hoekLerp(kijkHoek, Math.atan2(mx, mz), 1 - Math.exp(-12 * dt));
  const nieuw = speler.position.clone().addScaledVector(snelheid, dt);
  botsing(nieuw);
  // te diep water: stroming duwt terug
  if (grondOp(nieuw.x, nieuw.z, speler.position.y, 2.6) < -8.5) { nieuw.x = speler.position.x; nieuw.z = speler.position.z; snelheid.multiplyScalar(-0.3); if (!S.boot) melding('Te diep en de stroming is te sterk. Je hebt een boot nodig!'); else melding('Te diep om te zwemmen. Pak je boot!'); }
  speler.position.x = nieuw.x; speler.position.z = nieuw.z;
  const g2 = grondOp(speler.position.x, speler.position.z, speler.position.y, zwemt ? 2.6 : 0.65); // vanuit het water kun je op een steiger klimmen
  if (springVraag && opGrond && !zwemt) { snelheid.y = 7.5; opGrond = false; geluid.spring(); }
  springVraag = false;
  const wasZwem = zwemt; zwemt = g2 < -1.05;
  if (zwemt) {
    const opp = golf(speler.position.x, speler.position.z, t) - 1.35;
    speler.position.y = lerp(speler.position.y, opp, 1 - Math.exp(-8 * dt)); snelheid.y = 0; opGrond = false;
    if (!wasZwem) geluid.plons();
  } else {
    snelheid.y -= 22 * dt; speler.position.y += snelheid.y * dt;
    if (speler.position.y <= g2) { speler.position.y = g2; snelheid.y = 0; opGrond = true; }
    else if (opGrond && speler.position.y - g2 < 0.6 && snelheid.y <= 0) { speler.position.y = g2; } // trap af lopen
    else opGrond = false;
  }
  speler.rotation.set(0, kijkHoek, 0);
  const hor = Math.hypot(snelheid.x, snelheid.z);
  loopFase += dt * (zwemt ? 4 : 2.2 + hor * 1.35);
  animStaat = graven > 0 ? 4 : zwemt ? 1 : !opGrond ? 2 : 0; spelerV = hor;
  if (graven > 0) animeer(speler, t * 8, 1, 'graven');
  else if (zwemt) { animeer(speler, loopFase, 1, 'zwemmen'); speler.rotation.x = hor > 0.5 ? 0.9 : 0.2; }
  else if (!opGrond) animeer(speler, loopFase, 1, 'lucht');
  else animeer(speler, loopFase, klem(hor / 4.8, 0, 1));
}

function landInBuurt(p, maxR = 22) {
  let best = null;
  for (const pl of platforms) { // eerst: een steiger in de buurt
    if (!pl.steiger) continue;
    const dx = p.x - pl.cx, dz = p.z - pl.cz;
    const lx = klem(dx * pl.c - dz * pl.s, -pl.hw + 0.4, pl.hw - 0.4), lz = klem(dx * pl.s + dz * pl.c, -pl.hl + 0.4, pl.hl - 0.4);
    const x = pl.cx + lx * pl.c + lz * pl.s, z = pl.cz - lx * pl.s + lz * pl.c, d = Math.hypot(x - p.x, z - p.z);
    if (d < 9 && (!best || d < best.r)) best = { x, z, r: d, steiger: true };
  }
  if (best) return best;
  for (let r = 2.5; r <= maxR; r += 1) for (let a = 0; a < 6.28; a += 0.2) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, h = hoogte(x, z); if (h > 0.25 && h < 5 && helling(x, z) < 0.8) { if (!best || r < best.r) best = { x, z, r }; } if (best) return best; }
  return best;
}
function updateBoot(dt, t) {
  animStaat = 3; spelerV = 0;
  const inv = inGesprek() ? { x: 0, y: 0 } : invoerVector();
  bootSnelheid = lerp(bootSnelheid, inv.y * (inv.y > 0 ? 15 : 4), 1 - Math.exp(-1.2 * dt));
  bootRicht -= inv.x * dt * (0.5 + Math.min(Math.abs(bootSnelheid), 8) * 0.12) * Math.sign(bootSnelheid || 1);
  const nx = boot.position.x + Math.sin(bootRicht) * bootSnelheid * dt, nz = boot.position.z + Math.cos(bootRicht) * bootSnelheid * dt;
  const voor = { x: nx + Math.sin(bootRicht) * 2.5 * Math.sign(bootSnelheid || 1), z: nz + Math.cos(bootRicht) * 2.5 * Math.sign(bootSnelheid || 1) };
  if (hoogte(voor.x, voor.z) < -0.5 && Math.hypot(nx - 60, nz - 40) < 650 && !platforms.some(pl => pl.steiger && (inRect(pl, voor.x, voor.z, 0.6) || inRect(pl, nx, nz, 1)))) { boot.position.x = nx; boot.position.z = nz; }
  else { if (Math.abs(bootSnelheid) > 3) { geluid.plons(); } bootSnelheid *= -0.2; }
  updateBootDrijven(t);
  boot.rotation.z += -inv.x * Math.min(bootSnelheid, 10) * 0.012;
  speler.position.copy(boot.position).add(new THREE.Vector3(Math.sin(bootRicht) * -1.6, 0.4, Math.cos(bootRicht) * -1.6));
  speler.rotation.set(boot.rotation.x, bootRicht, boot.rotation.z); animeer(speler, 0, 0, 'zitten');
  boot.userData.mast.rotation.y = Math.sin(t * 0.7) * 0.15 + inv.x * 0.3;
  if (golfGain) golfGain.gain.value = 0.2 + Math.min(Math.abs(bootSnelheid), 15) * 0.015;
}
function updateBootDrijven(t) {
  const x = boot.position.x, z = boot.position.z;
  if (!S.boot) { boot.position.y = Math.max(hoogte(x, z), -0.6) - 0.15; boot.rotation.set(0.06, bootRicht, 0.32); return; }
  const fx = Math.sin(bootRicht), fz = Math.cos(bootRicht);
  const hv = golf(x + fx * 2.5, z + fz * 2.5, t), ha = golf(x - fx * 2.5, z - fz * 2.5, t), hl = golf(x + fz, z - fx, t), hr = golf(x - fz, z + fx, t);
  boot.position.y = (hv + ha) / 2 - 0.35;
  boot.rotation.set(Math.atan2(ha - hv, 5), bootRicht, Math.atan2(hl - hr, 2) * 0.8 + boot.rotation.z * 0);
}

const camDoel = new THREE.Vector3(), camPos = new THREE.Vector3(), camRichting = new THREE.Vector3(), camRay = new THREE.Raycaster();
function updateCamera(dt) {
  if (inBoot && Math.abs(bootSnelheid) > 1 && sleep.id === null) camYaw = hoekLerp(camYaw, bootRicht + Math.PI, 1 - Math.exp(-1.2 * dt));
  if (binnenHuis && sleep.id === null) camPitch = lerp(camPitch, Math.max(camPitch, 0.95), 1 - Math.exp(-3 * dt)); // binnen: van bovenaf in het huisje kijken
  camAfstand = lerp(camAfstand, inBoot ? Math.max(camDoelAfstand, 13) : binnenHuis ? Math.min(camDoelAfstand, 7) : camDoelAfstand, 1 - Math.exp(-5 * dt));
  camDoel.lerp(new THREE.Vector3(speler.position.x, speler.position.y + (inBoot ? 2.2 : 1.6), speler.position.z), 1 - Math.exp(-14 * dt));
  const cp = Math.cos(camPitch);
  camPos.set(camDoel.x + Math.sin(camYaw) * cp * camAfstand, camDoel.y + Math.sin(camPitch) * camAfstand, camDoel.z + Math.cos(camYaw) * cp * camAfstand);
  // bomen en gebouwen tussen camera en speler: camera naar voren
  camRichting.subVectors(camPos, camDoel); const afst = camRichting.length(); camRichting.divideScalar(afst);
  camRay.set(camDoel, camRichting); camRay.far = afst;
  const raak = camRay.intersectObjects(camObstakels, false)[0];
  if (raak) camPos.copy(camDoel).addScaledVector(camRichting, Math.max(raak.distance - 0.4, 1.5));
  const minY = Math.max(hoogte(camPos.x, camPos.z) + 0.7, 0.6);
  if (camPos.y < minY) camPos.y = minY;
  camera.position.copy(camPos); camera.lookAt(camDoel);
}

// ---------- interactie ----------
let huidigDoel = null, landCache = { t: 0, x: 0, z: 0, land: null };
function zoekDoel() {
  const p = speler.position;
  const opties = [];
  if (inBoot) { // zoeken kost wat rekenwerk: hooguit 4× per seconde, en alleen als de boot een stuk is opgeschoven
    const nu = performance.now();
    if (nu - landCache.t > 250 || Math.hypot(boot.position.x - landCache.x, boot.position.z - landCache.z) > 1.5) landCache = { t: nu, x: boot.position.x, z: boot.position.z, land: landInBuurt(boot.position) };
    const land = landCache.land; return land ? { d: 0, tekst: 'Aan land gaan', doe: () => uitBoot(land) } : null;
  }
  for (const it of items) { if (S.gepakt.includes(it.id)) continue; const d = p.distanceTo(it.obj.position); const r = it.soort === 'kist' ? 2.6 : 2.2; if (d < r) opties.push({ d, tekst: it.soort === 'kist' ? 'Kist openen' : it.soort === 'plank' ? 'Plank oppakken' : it.soort === 'fles' ? 'Flessenpost oppakken' : 'Schelp oppakken', doe: () => pakOp(it) }); }
  for (const gb of gebouwen.values()) for (const a of gb.actiesW) { const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < a.r) opties.push({ d, tekst: a.tekst, doe: a.doe }); }
  const dj = p.distanceTo(joost.position); if (dj < 3.4) opties.push({ d: dj, tekst: 'Praat met Joost', doe: praatMetJoost });
  const db = Math.hypot(p.x - boot.position.x, p.z - boot.position.z);
  if (db < 7.5) opties.push({ d: db, tekst: S.boot ? 'Aan boord gaan' : 'Boot repareren', doe: S.boot ? inDeBoot : repareer });
  const ds = Math.hypot(p.x - schatPos.x, p.z - schatPos.z);
  if (S.kaart && !S.schat && ds < 2.4) opties.push({ d: ds, tekst: 'Graven naar de schat', doe: graaf });
  opties.sort((a, b) => a.d - b.d);
  return opties[0] || null;
}
function actie() { if (inGesprek()) return volgendeRegel(); if (bouwModus) return bouwActie(); if (graven > 0) return; landCache.t = 0; huidigDoel = zoekDoel(); if (huidigDoel) huidigDoel.doe(); }
const vliegers = [];
function pakOp(it) {
  S.gepakt.push(it.id); it.gloed.visible = false;
  if (it.soort === 'kist') {
    geluid.kist(); vliegers.push({ obj: it.obj, deksel: true, t: 0 });
    S.touw = true; S.kaart = true;
    praat([['Kist', 'Je opent de oude kist… Er ligt een stevige rol scheepstouw in. Perfect voor je boot!'], ['Kist', 'Onder het touw ligt een vergeelde kaart met een rood kruis op een klein eilandje in het noordoosten. De schat van kapitein Zoutvoet?']], () => { werkUI(); bewaar(); });
    melding('🪢 Touw en 🗺️ schatkaart gevonden');
  } else {
    vliegers.push({ obj: it.obj, t: 0 });
    if (it.soort === 'fles') leesFles(it);
    else if (it.soort === 'plank') { geluid.pak(); melding(`🪵 Plank gevonden (${telPlanken()}/3)`); if (telPlanken() === 3) setTimeout(() => melding('Alle planken verzameld!'), 700); }
    else { geluid.schelp(); const n = telSchelpen(); melding(`🐚 Schelp ${n}/${totaalSchelpen}`); if (n === 8 && !S.zeil && S.fase > 0) setTimeout(() => melding('8 schelpen! Breng ze naar Joost.'), 700); if (n === totaalSchelpen) setTimeout(() => { melding('Alle schelpen gevonden! 🎉'); geluid.klaar(); }, 800); }
  }
  werkUI(); bewaar();
}
function leesFles(it) {
  geluid.kist(); const n = telFlessen();
  melding(`🍾 Flessenpost ${n}/${totaalFlessen}`);
  praat([['Flessenpost', FLESTEKSTEN[+it.id.slice(4)] || '…']], () => { if (n === totaalFlessen) { melding('🍾 Alle flessenpost gevonden!'); geluid.klaar(); } });
}
function praatMetJoost() {
  const sc = telSchelpen();
  joost.userData.kijk = true;
  if (S.fase === 0) {
    praat([
      ['Joost', 'Zo! Een schipbreukeling. Die storm van vannacht was niet mals, hè?'],
      ['Joost', 'Ik ben Joost, ik pas hier al veertig jaar op de vuurtoren. Je boot ligt op het strand, zeg je? Dan heb je drie dingen nodig.'],
      ['Joost', 'Planken om de gaten te dichten. Het tij spoelt vaak hout aan op de stranden rond het eiland. Drie moet genoeg zijn.'],
      ['Joost', 'Touw ligt nog in een oude kist bij de ruïne op de heuvel. Ik heb hem op je kaart aangegeven.'],
      ['Joost', 'En een zeil… daar heb ik er nog één van. Maar ik verzamel schelpen. Breng me er acht, dan is het zeil van jou.'],
    ], () => { S.fase = 1; werkUI(); bewaar(); melding('Nieuwe opdracht: repareer je boot'); });
    if (sc >= 8) gesprekRij.push(['Joost', 'Wacht eens… je hebt al genoeg schelpen bij je! Praat nog even met me.']);
  } else if (!S.zeil && sc >= 8) {
    praat([['Joost', `Kijk eens aan, ${sc} schelpen! Wat een prachtige.`], ['Joost', 'Een afspraak is een afspraak. Hier is mijn oude zeil. Gelapt, maar het houdt de wind nog prima vast.']], () => { S.zeil = true; geluid.pak(); melding('⛵ Zeil gekregen'); werkUI(); bewaar(); });
  } else if (!S.zeil) praat([['Joost', `Nog ${8 - sc} schelpen, dan krijg je het zeil. Kijk goed langs de waterlijn, ze glinsteren in het zonlicht.`]]);
  else if (!S.boot) praat([['Joost', alleOnderdelen() ? 'Je hebt alles! Snel naar je boot, voordat het tij keert.' : `Planken: ${telPlanken()} van 3. ${S.touw ? 'Touw heb je.' : 'Het touw ligt bij de ruïne.'} Zet hem op!`]]);
  else if (!S.schat) praat([['Joost', 'Een schatkaart, zeg je? Dan moet het het eilandje in het noordoosten zijn. Kapitein Zoutvoet verstopte daar altijd van alles.'], ['Joost', 'Vaar rustig en blijf uit de branding: met W en S geef je gas, met A en D stuur je.']]);
  else praat([['Joost', 'De schat van Zoutvoet! Dat ik dat nog mag meemaken. Kom gerust terug als het donker is: dan is mijn vuurtoren op zijn mooist.']]);
}
function repareer() {
  if (!alleOnderdelen()) {
    const mist = []; if (telPlanken() < 3) mist.push(`${3 - telPlanken()} plank${3 - telPlanken() > 1 ? 'en' : ''}`); if (!S.touw) mist.push('touw'); if (!S.zeil) mist.push('een zeil');
    praat([['Je boot', S.fase === 0 ? 'Er zitten gaten in de romp en de mast is gebroken. Alleen ga je dit niet redden. Is er iemand op het eiland?' : `De romp lekt en de mast hangt scheef. Je hebt nog nodig: ${mist.join(', ')}.`]]);
    return;
  }
  geluid.hamer(); setTimeout(geluid.hamer, 450); setTimeout(geluid.hamer, 900);
  praat([['Je boot', 'Je timmert de planken over de gaten, zet de mast recht met het touw en hijst het zeil van Joost…'], ['Je boot', 'Klaar! Je boot is weer zeewaardig. Duw hem het water in en vaar naar het eilandje van de schatkaart.']], () => {
    S.boot = true; boot.position.set(bootWater.x, 0, bootWater.z); zetBootStaat(); geluid.klaar(); werkUI(); bewaar();
    melding('⛵ Boot gerepareerd!');
  });
}
function inDeBoot() { inBoot = true; S.inBoot = true; bootSnelheid = 0; melding(mobiel ? 'Duw de stok vooruit om te varen' : 'W/S: gas · A/D: sturen · E: aan land'); bewaar(); }
function uitBoot(land) { melding(land.steiger ? '⚓ Aangelegd aan de steiger' : 'Je waadt aan land'); inBoot = false; S.inBoot = false; zetSpelerOp(land.x, land.z); speler.rotation.set(0, kijkHoek, 0); bootSnelheid = 0; if (golfGain) golfGain.gain.value = 0.15; bewaar(); }
function graaf() {
  graven = 2.2; geluid.hamer();
  zandDeeltjes(2.2);
  setTimeout(() => {
    graven = 0; S.schat = true;
    schatKist.position.set(schatPos.x, hoogte(schatPos.x, schatPos.z) - 1, schatPos.z); schatKist.rotation.y = kijkHoek + Math.PI; schatKist.visible = true;
    vliegers.push({ obj: schatKist, schat: true, t: 0 });
    geluid.schat(); werkUI(); bewaar();
    setTimeout(() => {
      const m = Math.floor(S.speeltijd / 60), s = Math.floor(S.speeltijd % 60);
      $('score').textContent = `Speeltijd: ${m} min ${s} s · schelpen: ${telSchelpen()}/${totaalSchelpen}`;
      $('gewonnen').style.display = 'flex';
    }, 2600);
  }, 2200);
}
$('b-verder').onclick = () => { $('gewonnen').style.display = 'none'; };

// deeltjes
const deeltjes = [];
const deeltjeGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
function zandDeeltjes(duur) { const eind = klok.elapsedTime + duur; deeltjes.push({ bron: true, eind }); }
function maakDeeltje(pos, kl, v) { const m = new THREE.Mesh(deeltjeGeo, M(kl)); m.position.copy(pos); scene.add(m); deeltjes.push({ m, v, leven: 1.2 }); }

// ---------- dag & nacht ----------
const kl = { dagBoven: new THREE.Color(0x3d8fd6), dagHor: new THREE.Color(0xbfe3f0), roodHor: new THREE.Color(0xf2a65e), roodBoven: new THREE.Color(0x4a6aa8), nachtBoven: new THREE.Color(0x050b1c), nachtHor: new THREE.Color(0x13233d) };
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
let nacht = 0;
function updateDag(dt) {
  S.tijd = (S.tijd + dt / 480) % 1; // 8 minuten per dag
  const a = (S.tijd - 0.25) * Math.PI * 2, hoog = Math.sin(a);
  const zd = new THREE.Vector3(Math.cos(a) * 0.85, hoog, 0.45).normalize();
  const dag = glad(-0.12, 0.25, hoog), rood = glad(0.45, 0.0, Math.abs(hoog)) * glad(-0.2, 0.05, hoog);
  nacht = 1 - glad(-0.2, 0.08, hoog);
  const boven = tmpC.copy(kl.nachtBoven).lerp(kl.dagBoven, dag).lerp(kl.roodBoven, rood * 0.5);
  const hor = tmpC2.copy(kl.nachtHor).lerp(kl.dagHor, dag).lerp(kl.roodHor, rood * 0.8);
  luchtUni.boven.value.copy(boven); luchtUni.horizon.value.copy(hor); luchtUni.zonDir.value.copy(zd);
  luchtUni.zonKleur.value.setRGB(1, 0.85 - rood * 0.3, 0.6 - rood * 0.3).multiplyScalar(glad(-0.1, 0.05, hoog));
  scene.fog.color.copy(hor);
  const licht = hoog > -0.02 ? zd : zd.clone().negate();
  zon.position.copy(speler.position).addScaledVector(licht, 150); zon.target.position.copy(speler.position);
  if (hoog > -0.02) { zon.intensity = 2.8 * glad(-0.02, 0.2, hoog); zon.color.setRGB(1, 0.9 - rood * 0.35, 0.8 - rood * 0.45); }
  else { zon.intensity = 0.55 * glad(0.0, 0.25, -hoog); zon.color.setRGB(0.6, 0.7, 1); }
  hemi.intensity = 0.35 + dag * 0.85; hemi.color.setRGB(lerp(0.35, 0.82, dag), lerp(0.42, 0.9, dag), lerp(0.7, 1, dag));
  renderer.toneMappingExposure = lerp(0.9, 1.0, dag);
  sterMat.opacity = nacht * 0.9; sterren.rotation.y += dt * 0.005;
  maan.position.copy(camera.position).addScaledVector(zd, -1300); maan.material.opacity = nacht;
  lucht.position.copy(camera.position); sterren.position.copy(camera.position);
  waterMat.color.setRGB(lerp(0.04, 0.12, dag), lerp(0.1, 0.52, dag), lerp(0.2, 0.68, dag));
  bundelMat.opacity = nacht * 0.13; lampLicht.intensity = nacht * 60;
  vuurtoren.children[7].material.emissiveIntensity = 0.2 + nacht * 3;
  huis.userData.raam.material.emissiveIntensity = nacht * 2.5;
  raamMat.emissiveIntensity = nacht * 2.2; lampMat.emissiveIntensity = 0.3 + nacht * 3;
  for (const s of nachtGloed) s.material.opacity = s.userData.altijd ? 0.35 + nacht * 0.65 : nacht * 0.9;
  const uur = (S.tijd * 24 + 24) % 24; $('klok').textContent = `${hoog > 0 ? '☀️' : '🌙'} ${String(Math.floor(uur)).padStart(2, '0')}:${String(Math.floor(uur % 1 * 60)).padStart(2, '0')}`;
}

// ---------- andere spelers ----------
const anderen = new Map(); // uid -> {pop, label, ballon, boot, doel, naam, fase, laatst}
let chatActief = false;
function tekstSprite(tekst, { grootte = 0.5, achter = 'rgba(10,30,42,.72)', kleur = '#fff', max = 30 } = {}) {
  const t = tekst.length > max ? tekst.slice(0, max - 1) + '…' : tekst;
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = '600 40px system-ui,sans-serif';
  g.font = f; const w = Math.ceil(g.measureText(t).width) + 36; c.width = w; c.height = 64;
  g.font = f; g.fillStyle = achter; g.beginPath(); g.roundRect(0, 0, w, 64, 22); g.fill();
  g.fillStyle = kleur; g.textBaseline = 'middle'; g.fillText(t, 18, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  s.scale.set(w / 64 * grootte, grootte, 1); return s;
}
function zetBallon(houder, tekst) {
  if (houder.userData.ballon) { houder.remove(houder.userData.ballon); houder.userData.ballon.material.map.dispose(); }
  const b = tekstSprite(tekst, { grootte: 0.42, achter: 'rgba(255,250,235,.95)', kleur: '#1d2a30', max: 60 });
  b.position.y = 3.25; houder.add(b); houder.userData.ballon = b; houder.userData.ballonTot = klok.elapsedTime + 7;
}
function kleurVan(uid) { let h = 0; for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
function maakAnder(uid, d) {
  const h = kleurVan(uid), shirt = new THREE.Color().setHSL((h % 360) / 360, 0.6, 0.45);
  const huiden = [0xf0c8a0, 0xd9a47a, 0xa8754f, 0x7a4f32, 0xf5d5b8], hoeden = [0xf2c230, 0xd8462f, 0x2c7a4b, 0x3a6fd8, 0xffffff, 0x8b5a2b];
  const pop = maakPoppetje({ shirt: shirt.getHex(), streep: 0xf2f2f2, broek: 0x3c4a5e, huid: huiden[h % huiden.length], hoed: (h >>> 3) % 3 === 0 ? 'pet' : 'zuidwester', hoedKl: hoeden[(h >>> 5) % hoeden.length] });
  const label = tekstSprite(d.naam || 'Zeeman'); label.position.y = 2.7; pop.add(label);
  pop.position.set(d.x, d.y, d.z); scene.add(pop);
  const b = maakBoot(); b.userData.zeil.visible = true; b.userData.gaten.forEach(g => g.visible = false); b.visible = false; scene.add(b);
  const o = { pop, label, boot: b, doel: d, naam: d.naam || 'Zeeman', fase: 0, laatst: performance.now(), kleurCss: '#' + shirt.getHexString() };
  anderen.set(uid, o); werkOnline();
  if (spelBezig) melding(`👋 ${o.naam} is op het eiland`);
  return o;
}
function opSpeler(uid, d) {
  if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
  if (d.t && Date.now() - d.t > 120000) return; // achtergebleven (vastgelopen browser)
  const o = anderen.get(uid) || maakAnder(uid, d);
  if (d.naam && d.naam !== o.naam) { o.naam = d.naam; o.pop.remove(o.label); o.label = tekstSprite(d.naam); o.label.position.y = 2.7; o.pop.add(o.label); }
  o.doel = d; o.laatst = performance.now();
}
function opWeg(uid) {
  const o = anderen.get(uid); if (!o) return;
  scene.remove(o.pop, o.boot); anderen.delete(uid); werkOnline();
  if (spelBezig) melding(`${o.naam} heeft het eiland verlaten`);
}
function updateAnderen(dt, t) {
  const nu = performance.now();
  for (const [uid, o] of anderen) {
    if (nu - o.laatst > 25000) { opWeg(uid); continue; } // geen hartslag meer
    const d = o.doel, k = 1 - Math.exp(-9 * dt), p = o.pop.position;
    if (p.distanceTo(new THREE.Vector3(d.x, d.y, d.z)) > 30) p.set(d.x, d.y, d.z); else p.lerp(new THREE.Vector3(d.x, d.y, d.z), k);
    o.pop.rotation.y = hoekLerp(o.pop.rotation.y, d.r || 0, k);
    const v = d.v || 0;
    o.fase += dt * (d.a === 1 ? 4 : 2.2 + v * 1.35);
    o.pop.rotation.x = d.a === 1 ? (v > 0.5 ? 0.9 : 0.2) : 0;
    if (d.a === 3 && typeof d.bx === 'number') {
      o.boot.visible = true;
      o.boot.position.x = lerp(o.boot.position.x, d.bx, o.bootGezien ? k : 1); o.boot.position.z = lerp(o.boot.position.z, d.bz, o.bootGezien ? k : 1); o.bootGezien = true;
      o.boot.position.y = golf(o.boot.position.x, o.boot.position.z, t) - 0.35;
      o.boot.rotation.set(0, hoekLerp(o.boot.rotation.y, d.br || 0, k), 0);
      o.boot.userData.mast.rotation.y = Math.sin(t * 0.7) * 0.15;
      animeer(o.pop, 0, 0, 'zitten');
    } else {
      o.boot.visible = false; o.bootGezien = false;
      if (d.a === 5) animeer(o.pop, 0, 0, 'zitten');
      else animeer(o.pop, o.fase, klem(v / 4.8, 0, 1), d.a === 1 ? 'zwemmen' : d.a === 2 ? 'lucht' : d.a === 4 ? 'graven' : 'lopen');
    }
    const ballon = o.pop.userData.ballon; if (ballon) ballon.visible = t < o.pop.userData.ballonTot;
  }
  const mb = speler.userData.ballon; if (mb) mb.visible = t < speler.userData.ballonTot;
}
let stuurTimer = 0, hartslag = 0, laatstGestuurd = '';
function stuurPositie(dt) {
  if (!chatActief) return;
  stuurTimer -= dt; hartslag -= dt; if (stuurTimer > 0) return; stuurTimer = 0.15;
  const r2 = v => Math.round(v * 100) / 100;
  const d = { naam: mijnNaam, x: r2(speler.position.x), y: r2(speler.position.y), z: r2(speler.position.z), r: r2(speler.rotation.y), a: animStaat, v: Math.round(spelerV * 10) / 10 };
  if (inBoot) { d.bx = r2(boot.position.x); d.bz = r2(boot.position.z); d.br = r2(bootRicht); }
  const sleutel = JSON.stringify(d);
  if (sleutel === laatstGestuurd && hartslag > 0) return;
  laatstGestuurd = sleutel; hartslag = 5; online.stuur(d);
}
function werkOnline() {
  $('online').textContent = `👥 ${anderen.size + 1}`;
  $('online').title = [mijnNaam + ' (jij)', ...[...anderen.values()].map(o => o.naam)].join('\n');
}
$('online').addEventListener('pointerdown', e => { e.stopPropagation(); praat([['Op het eiland', [mijnNaam + ' (jij)', ...[...anderen.values()].map(o => o.naam)].join(' · ')]]); });
function openChat() { $('chatvak').style.display = 'flex'; $('chatin').value = ''; $('chatin').focus(); for (const k in toets) toets[k] = false; }
function sluitChat() { $('chatvak').style.display = 'none'; $('chatin').blur(); canvas.focus(); }
$('chatvak').addEventListener('submit', e => { e.preventDefault(); const t = $('chatin').value.trim(); if (t) online.chat(mijnNaam, t); sluitChat(); });
$('chatin').addEventListener('keydown', e => { if (e.key === 'Escape') sluitChat(); e.stopPropagation(); });
$('b-chat').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); openChat(); });
function opChat(m) {
  if (!m || typeof m.tekst !== 'string') return;
  melding(`💬 ${m.naam}: ${m.tekst}`);
  const houder = gebruiker && m.uid === gebruiker.uid ? speler : anderen.get(m.uid)?.pop;
  if (houder) zetBallon(houder, m.tekst);
  piep([660, 880], 'sine', 0.06, 0.08);
}

// ---------- bouwen ----------
const platforms = [], rechthoeken = []; // beloopbare vlakken en muren (rechthoeken in de wereld)
const gebouwen = new Map(); // id -> gebouw
let binnenHuis = false, zit = null, bouwModus = null, bouwOnline = false, ontdekTimer = 1;
const vlaggen = [], bouwVlammen = [], nachtGloed = [];
const raamMat = new THREE.MeshStandardMaterial({ color: 0x9fd3e6, emissive: 0xffc860, emissiveIntensity: 0, roughness: 0.3 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffd27a, emissiveIntensity: 0.3 });
const ghostOk = new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.45, depthWrite: false });
const ghostFout = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.45, depthWrite: false });
const mijnUid = () => gebruiker?.uid || 'lokaal';
function inRect(r, x, z, marge = 0) { const dx = x - r.cx, dz = z - r.cz; return Math.abs(dx * r.c - dz * r.s) <= r.hw + marge && Math.abs(dx * r.s + dz * r.c) <= r.hl + marge; }
function grondOp(x, z, y, klim = 0.65) { let g = hoogte(x, z); for (const p of platforms) if (p.y > g && p.y <= y + klim && inRect(p, x, z)) g = p.y; return g; }
function bordje(tekst, breedte = 1.8) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d');
  g.fillStyle = '#6b4a2b'; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#3d2814'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 102);
  let f = 52; g.font = `600 ${f}px Georgia,serif`; while (g.measureText(tekst).width > 470 && f > 20) { f -= 2; g.font = `600 ${f}px Georgia,serif`; }
  g.fillStyle = '#f6e7c4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tekst, 256, 60);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(breedte, breedte * 112 / 512), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
}
const eigenKleur = d => new THREE.Color().setHSL((kleurVan(d.uid || 'x') % 360) / 360, 0.55, 0.45).getHex();
function nieuwB() { return { groep: new THREE.Group(), rects: [], cirkels: [], plats: [], acties: [], camDelen: [], gloeiers: [], vlaggen: [], vlammen: [], dak: null }; }
function voegToe(B, m, cam = false) { B.groep.add(m); if (cam) B.camDelen.push(m); return m; }
function lampGloed(groep, x, y, z, schaal = 1.6) { const s = gloed(schaal); s.position.set(x, y, z); s.material.opacity = 0; groep.add(s); return s; }

function maakHuis(d, ghost) {
  const B = nieuwB(), g = B.groep, H = 2.8, F = 0.12, eigen = eigenKleur(d);
  const muur = M(0xeadfc6), hout = M(0x9b7448), steen = M(0x9c9488), kozijn = M(eigen);
  voegToe(B, mesh(new THREE.BoxGeometry(6.4, 3, 5.4), steen, 0, -1.49, 0));
  voegToe(B, mesh(new THREE.BoxGeometry(6, F, 5), hout, 0, F / 2, 0));
  B.plats.push({ lx: 0, lz: 0, hw: 3, hl: 2.5, y: F });
  for (const [w, l, x, z] of [[6, 0.2, 0, -2.4], [0.2, 5, 2.9, 0], [0.2, 5, -2.9, 0], [2.4, 0.2, -1.8, 2.4], [2.4, 0.2, 1.8, 2.4]]) {
    voegToe(B, mesh(new THREE.BoxGeometry(w, H, l), muur, x, F + H / 2, z), true); B.rects.push({ lx: x, lz: z, hw: w / 2, hl: l / 2, top: 3 });
  }
  voegToe(B, mesh(new THREE.BoxGeometry(1.2, 0.7, 0.2), muur, 0, F + H - 0.35, 2.4), true);
  for (const [x, z, ry] of [[2.96, 0, Math.PI / 2], [-2.96, 0, Math.PI / 2], [-1.5, -2.46, 0], [1.5, -2.46, 0]]) {
    const r = mesh(new THREE.BoxGeometry(1, 0.8, 0.06), raamMat, x, 1.7, z, false); r.rotation.y = ry; g.add(r);
    for (const k of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(0.42, 0.85, 0.05), kozijn, ry ? x + Math.sign(x) * 0.03 : x + k * 0.75, 1.7, ry ? z + k * 0.75 : z + Math.sign(z) * 0.03, false); l.rotation.y = ry; g.add(l); }
  }
  const scharnier = new THREE.Group(); scharnier.position.set(-0.6, F, 2.5); scharnier.rotation.y = -1.25; g.add(scharnier);
  scharnier.add(mesh(new THREE.BoxGeometry(1.15, 2.05, 0.07), kozijn, 0.58, 1.03, 0));
  const dg = new THREE.CylinderGeometry(3.6, 3.6, 6.9, 3, 1); dg.rotateX(-Math.PI / 2); dg.rotateY(Math.PI / 2);
  const dak = new THREE.Group(), dm = mesh(dg, M(0x8a3b2a, { flatShading: true })); dm.scale.set(1, 0.6, 0.95); dak.add(dm);
  dak.add(mesh(new THREE.BoxGeometry(0.55, 1.4, 0.55), M(0x7d7468), 1.6, 1.3, -0.9));
  dak.position.y = F + H + 1.08; g.add(dak); B.dak = dak;
  // binnen: bed, tafel met lamp, krukjes, kleed
  voegToe(B, mesh(new THREE.BoxGeometry(1.2, 0.4, 2.1), hout, -1.9, F + 0.2, -1.3));
  voegToe(B, mesh(new THREE.BoxGeometry(1.1, 0.16, 2.0), M(0xf4f1ea), -1.9, F + 0.48, -1.3));
  voegToe(B, mesh(new THREE.BoxGeometry(1.14, 0.18, 1.25), kozijn, -1.9, F + 0.52, -0.95));
  voegToe(B, mesh(new THREE.BoxGeometry(0.8, 0.14, 0.4), M(0xffffff), -1.9, F + 0.62, -2.05));
  B.rects.push({ lx: -1.9, lz: -1.3, hw: 0.6, hl: 1.05, top: 0.9 });
  B.acties.push({ lx: -1.9, lz: 0.1, r: 1.7, tekst: 'Slapen', doe: () => slapen() });
  voegToe(B, mesh(new THREE.BoxGeometry(1.4, 0.08, 0.9), hout, 1.6, F + 0.8, -1.4));
  for (const [x, z] of [[-0.6, -0.36], [0.6, -0.36], [-0.6, 0.36], [0.6, 0.36]]) voegToe(B, mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), hout, 1.6 + x, F + 0.4, -1.4 + z));
  B.rects.push({ lx: 1.6, lz: -1.4, hw: 0.7, hl: 0.45, top: 1 });
  voegToe(B, mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.3, 8), M(0x6b5a3a), 1.9, F + 0.99, -1.5));
  voegToe(B, mesh(new THREE.SphereGeometry(0.16, 10, 8), lampMat, 1.9, F + 1.25, -1.5, false));
  if (!ghost) B.gloeiers.push(lampGloed(g, 1.9, F + 1.25, -1.5, 1.4));
  for (const z of [-0.65, -2.15]) voegToe(B, mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10), hout, 1.6, F + 0.25, z));
  voegToe(B, mesh(new THREE.BoxGeometry(2.2, 0.02, 1.4), M(new THREE.Color(eigen).lerp(new THREE.Color(0xffffff), 0.5).getHex()), 0, F + 0.01, 0.7, false));
  if (!ghost) {
    const b = bordje(`Huis van ${d.naam || 'iemand'}`, 1.5); b.position.set(0, F + H - 0.35, 2.52); g.add(b);
    // traptreden naar de deur als de grond daar lager ligt
    const c = Math.cos(d.r), s = Math.sin(d.r), hd = hoogte(d.x + 3 * s, d.z + 3 * c), verschil = d.y + F - hd;
    if (verschil > 0.3) {
      const n = Math.ceil(verschil / 0.42);
      for (let i = 1; i <= n; i++) {
        const top = F - verschil * i / (n + 1), lz = 2.75 + (i - 1) * 0.5, hoog = top + verschil + 0.6;
        voegToe(B, mesh(new THREE.BoxGeometry(1.5, hoog, 0.5), steen, 0, top - hoog / 2, lz));
        B.plats.push({ lx: 0, lz, hw: 0.75, hl: 0.25, y: top });
      }
    }
  }
  return B;
}
function maakSteiger(d, ghost) {
  const B = nieuwB(), g = B.groep, h1 = M(0x9b7448), h2 = M(0x8a6339), paal = M(0x5e4630), donker = M(0x2f3a40);
  for (let i = 0; i < 16; i++) voegToe(B, mesh(new THREE.BoxGeometry(3, 0.14, 0.94), i % 2 ? h1 : h2, 0, -0.07, -1.5 + i));
  for (let j = 0; j < 3; j++) voegToe(B, mesh(new THREE.BoxGeometry(8, 0.14, 0.94), j % 2 ? h2 : h1, 0, -0.07, 14.5 + j));
  B.plats.push({ lx: 0, lz: 6, hw: 1.5, hl: 8, y: 0, steiger: true }, { lx: 0, lz: 15.5, hw: 4, hl: 1.5, y: 0, steiger: true });
  for (const [x, z] of [[-1.5, 0], [1.5, 0], [-1.5, 4], [1.5, 4], [-1.5, 8], [1.5, 8], [-1.5, 12], [1.5, 12], [-4, 14.1], [4, 14.1], [-4, 16.9], [4, 16.9], [-1.5, 16.9], [1.5, 16.9]])
    voegToe(B, mesh(new THREE.CylinderGeometry(0.15, 0.17, 9, 7), paal, x, -4.25, z));
  for (const x of [-3.2, -1.1, 1.1, 3.2]) { voegToe(B, mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.45, 10), donker, x, 0.22, 16.6)); voegToe(B, mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10), donker, x, 0.47, 16.6)); B.cirkels.push({ lx: x, lz: 16.6, r: 0.25 }); }
  voegToe(B, mesh(new THREE.CylinderGeometry(0.07, 0.09, 3, 8), donker, 3.6, 1.5, 14.3)); voegToe(B, mesh(new THREE.BoxGeometry(0.34, 0.45, 0.34), lampMat, 3.6, 3.15, 14.3, false)); voegToe(B, mesh(new THREE.ConeGeometry(0.3, 0.25, 4), donker, 3.6, 3.5, 14.3));
  B.cirkels.push({ lx: 3.6, lz: 14.3, r: 0.2 });
  if (!ghost) B.gloeiers.push(lampGloed(g, 3.6, 3.15, 14.3, 2.6));
  voegToe(B, mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), paal, -3.6, 0.8, 14.3)); B.cirkels.push({ lx: -3.6, lz: 14.3, r: 0.2 });
  voegToe(B, mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 16), M(0xf26a1b), -3.6, 1.2, 14.4));
  for (const x of [-0.35, 0.35]) voegToe(B, mesh(new THREE.BoxGeometry(0.07, 2.4, 0.07), donker, x, -0.95, 17.05));
  for (let i = 0; i < 5; i++) voegToe(B, mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), donker, 0, -0.1 - i * 0.45, 17.05));
  if (!ghost) { voegToe(B, mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), paal, 2.3, 0.45, -1.25)); const b = bordje(`Haven van ${d.naam || 'iemand'}`, 1.6); b.position.set(2.3, 1.15, -1.31); b.rotation.y = Math.PI; g.add(b); }
  return B;
}
function maakHek() { const B = nieuwB(), h = M(0xd9c7a0); for (const x of [-1.5, 0, 1.5]) voegToe(B, mesh(new THREE.BoxGeometry(0.13, 1.15, 0.13), h, x, 0.45, 0)); for (const y of [0.45, 0.85]) voegToe(B, mesh(new THREE.BoxGeometry(3.1, 0.09, 0.05), h, 0, y, 0)); B.rects.push({ lx: 0, lz: 0, hw: 1.55, hl: 0.07, top: 1.2 }); return B; }
function maakLantaarn(d, ghost) { const B = nieuwB(), donker = M(0x2f3a40); voegToe(B, mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.7, 8), donker, 0, 1.35, 0)); voegToe(B, mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), lampMat, 0, 2.85, 0, false)); voegToe(B, mesh(new THREE.ConeGeometry(0.3, 0.25, 4), donker, 0, 3.18, 0)); B.cirkels.push({ lx: 0, lz: 0, r: 0.2 }); if (!ghost) B.gloeiers.push(lampGloed(B.groep, 0, 2.85, 0, 2.6)); return B; }
function maakBankje() {
  const B = nieuwB(), h = M(0x8a6339), ij = M(0x2f3a40);
  voegToe(B, mesh(new THREE.BoxGeometry(1.6, 0.08, 0.45), h, 0, 0.47, 0)); voegToe(B, mesh(new THREE.BoxGeometry(1.6, 0.36, 0.06), h, 0, 0.78, -0.22));
  for (const x of [-0.7, 0.7]) voegToe(B, mesh(new THREE.BoxGeometry(0.07, 0.47, 0.45), ij, x, 0.23, 0));
  B.rects.push({ lx: 0, lz: 0, hw: 0.8, hl: 0.25, top: 0.6 });
  B.acties.push({ lx: 0, lz: 0.7, r: 1.6, tekst: 'Zitten', doe: (w, gb) => gaZitten(gb.d.x, gb.d.z, gb.d.r, gb.d.y - 0.25) });
  return B;
}
function maakKampvuur(d, ghost) {
  const B = nieuwB(), g = B.groep;
  for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 6), M(0x5b3a1e)); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 4; l.position.y = 0.14; g.add(l); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.add(mesh(new THREE.DodecahedronGeometry(0.2, 0), M(0x888888), Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75)); }
  for (const [s, k] of [[0.4, 0xff6a1a], [0.26, 0xffc23a]]) { const v = new THREE.Mesh(new THREE.ConeGeometry(s, s * 3, 7), new THREE.MeshBasicMaterial({ color: k, transparent: true, opacity: 0.9 })); v.position.y = s * 1.5 + 0.1; g.add(v); B.vlammen.push(v); }
  if (!ghost) { const s = lampGloed(g, 0, 0.8, 0, 3); s.userData.altijd = true; B.gloeiers.push(s); }
  B.cirkels.push({ lx: 0, lz: 0, r: 0.8 }); return B;
}
function maakVlag(d) {
  const B = nieuwB(), g = B.groep;
  voegToe(B, mesh(new THREE.CylinderGeometry(0.05, 0.08, 6, 8), M(0xe8e8e8), 0, 3, 0));
  voegToe(B, mesh(new THREE.SphereGeometry(0.1, 8, 6), M(0xd6a84a, { metalness: 0.6, roughness: 0.4 }), 0, 6.05, 0));
  const fg = new THREE.PlaneGeometry(1.6, 1, 8, 1); fg.translate(0.8, 0, 0);
  const v = mesh(fg, new THREE.MeshStandardMaterial({ color: eigenKleur(d), side: THREE.DoubleSide, roughness: 0.9 }), 0.05, 5.4, 0); g.add(v); B.vlaggen.push(v);
  B.cirkels.push({ lx: 0, lz: 0, r: 0.2 }); return B;
}
let palmGedeeld = null;
function maakPalm() { const B = nieuwB(), m = new THREE.Mesh(palmGedeeld ||= palmGeo(), boomMat); m.castShadow = m.receiveShadow = true; m.position.y = -0.15; voegToe(B, m, true); B.cirkels.push({ lx: 0, lz: 0, r: 0.45 }); return B; }
function maakBloemen(d) {
  const B = nieuwB(), g = B.groep, kl = [0xffffff, 0xffd84a, 0xe9579b, 0x9b7ff0, 0xff7a3d, 0xff4040];
  voegToe(B, mesh(new THREE.BoxGeometry(2, 0.3, 1.2), M(0x6b4a2b), 0, 0.05, 0)); voegToe(B, mesh(new THREE.BoxGeometry(1.8, 0.06, 1.0), M(0x4a3020), 0, 0.2, 0));
  let h = kleurVan((d.uid || '') + d.x + d.z);
  for (let i = 0; i < 18; i++) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const x = -0.8 + (i % 6) * 0.32, z = -0.35 + Math.floor(i / 6) * 0.35; g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4), M(0x3f8f3a), x, 0.38, z, false)); g.add(mesh(new THREE.IcosahedronGeometry(0.09, 0), M(kl[(h >>> 8) % kl.length]), x, 0.55, z, false)); }
  B.rects.push({ lx: 0, lz: 0, hw: 1, hl: 0.6, top: 0.4 }); return B;
}
const BOUW = {
  huis: { naam: 'Huisje', icoon: '🏠', uitleg: 'Met bed (slaap de nacht door), tafel en lamp', maak: maakHuis, afstand: 6.5, draai: Math.PI, voet: { hw: 3.2, hl: 2.7 }, maxVerschil: 1.5 },
  steiger: { naam: 'Haven', icoon: '⚓', uitleg: 'T-steiger met bolders, lantaarn en ladder. Ga aan de waterkant staan en kijk naar zee', maak: maakSteiger, afstand: 3, draai: 0, kust: true, voet: { hw: 4, hl: 9.6, lz: 7.5 } },
  hek: { naam: 'Hek', icoon: '🚧', uitleg: 'Een stuk hek van 3 meter', maak: maakHek, afstand: 2.5, draai: 0, voet: { hw: 1.6, hl: 0.2 }, maxVerschil: 1.2 },
  lantaarn: { naam: 'Lantaarn', icoon: '🏮', uitleg: 'Brandt als het donker is', maak: maakLantaarn, afstand: 2, draai: 0, voet: { hw: 0.3, hl: 0.3 } },
  bankje: { naam: 'Bankje', icoon: '🪑', uitleg: 'Even zitten en uitkijken over zee', maak: maakBankje, afstand: 2.5, draai: 0, voet: { hw: 0.9, hl: 0.4 } },
  kampvuur: { naam: 'Kampvuur', icoon: '🔥', uitleg: "Gezellig, vooral 's nachts", maak: maakKampvuur, afstand: 2.5, draai: 0, voet: { hw: 0.9, hl: 0.9 } },
  vlag: { naam: 'Vlaggenmast', icoon: '🚩', uitleg: 'Met een vlag in jouw kleur', maak: maakVlag, afstand: 2.5, draai: 0, voet: { hw: 0.3, hl: 0.3 } },
  palm: { naam: 'Palmboom', icoon: '🌴', uitleg: 'Plant je eigen palm', maak: maakPalm, afstand: 2.5, draai: 0, voet: { hw: 0.5, hl: 0.5 } },
  bloemen: { naam: 'Bloemperk', icoon: '🌷', uitleg: 'Een bak vol bloemen', maak: maakBloemen, afstand: 2.5, draai: 0, voet: { hw: 1, hl: 0.6 } },
};
function voetRect(soort, x, z, r) { const v = BOUW[soort].voet, c = Math.cos(r), s = Math.sin(r), lz = v.lz || 0; return { cx: x + lz * s, cz: z + lz * c, c, s, hw: v.hw, hl: v.hl }; }
function overlapt(a, b) { // scheidende-assentest voor twee gedraaide rechthoeken
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
    const ra = a.hw * Math.abs(a.c * ux - a.s * uz) + a.hl * Math.abs(a.s * ux + a.c * uz), rb = b.hw * Math.abs(b.c * ux - b.s * uz) + b.hl * Math.abs(b.s * ux + b.c * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb) return false;
  }
  return true;
}
function controleer(soort, x, z, r) {
  const T = BOUW[soort], c = Math.cos(r), s = Math.sin(r), v = T.voet, vlz = v.lz || 0;
  const W = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  const vr = voetRect(soort, x, z, r);
  for (const g of gebouwen.values()) if (overlapt(vr, g.voetW)) return { ok: false, reden: `Daar staat al iets: ${BOUW[g.d.s].naam.toLowerCase()}` };
  for (const b of botsers) if (!b.eigen && inRect(vr, b.x, b.z, b.r)) return { ok: false, reden: 'Er staat een boom, steen of gebouw in de weg' };
  if (T.kust) {
    const land = W(0, -1), mid = W(0, 7), eind = W(0, 15.5), hl = hoogte(land.x, land.z);
    if (hl < -0.5) return { ok: false, reden: 'Begin de haven op de kant: loop naar de waterlijn en kijk naar zee' };
    if (hl > 1.8) return { ok: false, reden: 'Te hoog: ga dichter bij het water staan' };
    if (hoogte(mid.x, mid.z) > 0.3 || hoogte(eind.x, eind.z) > -1.4) return { ok: false, reden: 'Te ondiep: kijk recht naar open water' };
    for (const lx of [-3.5, 3.5]) { const p = W(lx, 15.5); if (hoogte(p.x, p.z) > -0.5) return { ok: false, reden: 'De kop van de steiger komt op het land' }; }
    return { ok: true, y: 0.9 };
  }
  let min = 1e9, max = -1e9;
  for (let i = -1; i <= 1; i += 0.5) for (let j = -1; j <= 1; j += 0.5) { const p = W(i * v.hw, vlz + j * v.hl), h = hoogte(p.x, p.z); min = Math.min(min, h); max = Math.max(max, h); }
  if (min < 0.35) return { ok: false, reden: 'Te dicht bij het water' };
  if (max - min > (T.maxVerschil || 1.0)) return { ok: false, reden: 'Te steil om hier te bouwen' };
  return { ok: true, y: soort === 'huis' ? max + 0.05 : hoogte(x, z) };
}
function plaatsGebouw(id, d) {
  if (!d || gebouwen.has(id) || !BOUW[d.s] || typeof d.x !== 'number' || typeof d.z !== 'number') return;
  d.r = +d.r || 0; d.y = +d.y || 0;
  const b = BOUW[d.s].maak(d, false), c = Math.cos(d.r), s = Math.sin(d.r);
  b.groep.position.set(d.x, d.y, d.z); b.groep.rotation.y = d.r; scene.add(b.groep);
  const W = (lx, lz) => ({ x: d.x + lx * c + lz * s, z: d.z - lx * s + lz * c });
  const g = { id, d, ...b, voetW: voetRect(d.s, d.x, d.z, d.r), rectsW: [], platsW: [], cirkelsW: [], actiesW: [] };
  for (const r of b.rects) { const w = W(r.lx, r.lz), R = { cx: w.x, cz: w.z, c, s, hw: r.hw, hl: r.hl, top: d.y + (r.top ?? 3) }; rechthoeken.push(R); g.rectsW.push(R); }
  for (const p of b.plats) { const w = W(p.lx, p.lz), P = { cx: w.x, cz: w.z, c, s, hw: p.hw, hl: p.hl, y: d.y + p.y, steiger: !!p.steiger }; platforms.push(P); g.platsW.push(P); }
  for (const k of b.cirkels) { const w = W(k.lx, k.lz), C = { x: w.x, z: w.z, r: k.r, eigen: true }; botsers.push(C); g.cirkelsW.push(C); }
  for (const a of b.acties) { const w = W(a.lx, a.lz); g.actiesW.push({ x: w.x, z: w.z, r: a.r, tekst: a.tekst, doe: () => a.doe(w, g) }); }
  camObstakels.push(...b.camDelen); nachtGloed.push(...b.gloeiers); vlaggen.push(...b.vlaggen); bouwVlammen.push(...b.vlammen);
  gebouwen.set(id, g);
}
const haalWeg = (lijst, weg) => { for (const x of weg) { const i = lijst.indexOf(x); if (i >= 0) lijst.splice(i, 1); } };
function verwijderGebouw(id) {
  const g = gebouwen.get(id); if (!g) return;
  scene.remove(g.groep);
  haalWeg(rechthoeken, g.rectsW); haalWeg(platforms, g.platsW); haalWeg(botsers, g.cirkelsW); haalWeg(camObstakels, g.camDelen); haalWeg(nachtGloed, g.gloeiers); haalWeg(vlaggen, g.vlaggen); haalWeg(bouwVlammen, g.vlammen);
  gebouwen.delete(id); zit = null;
}
const bouwSleutel = () => 'zoutvoet-bouw' + (gebruiker ? '-' + gebruiker.uid : '');
function bewaarLokaal() { try { localStorage.setItem(bouwSleutel(), JSON.stringify([...gebouwen].filter(([id]) => id.startsWith('l')).map(([id, g]) => [id, g.d]))); } catch { } }
function laadLokaleBouw() { try { for (const [id, d] of JSON.parse(localStorage.getItem(bouwSleutel()) || '[]')) plaatsGebouw(id, d); } catch { } }
function startBouw() {
  bouwOnline = chatActief && online.luisterBouw((id, d) => plaatsGebouw(id, d), id => verwijderGebouw(id), () => {
    bouwOnline = false; melding('Samen bouwen lukt nog niet (databaseregels). Wat je bouwt, zie je nu alleen zelf.'); laadLokaleBouw();
  });
  if (!bouwOnline) laadLokaleBouw();
}
// bouwmenu en plaatsen
$('bouwlijst').innerHTML = Object.entries(BOUW).map(([k, b]) => `<button class="bouwkaart" data-s="${k}"><b>${b.icoon}</b><span>${b.naam}</span><small>${b.uitleg}</small></button>`).join('')
  + '<button class="bouwkaart" data-s="afbreken"><b>🧹</b><span>Afbreken</span><small>Haal iets weg dat jij gebouwd hebt</small></button>';
$('bouwlijst').addEventListener('click', e => { const k = e.target.closest('[data-s]')?.dataset.s; if (k) startBouwModus(k); });
function openBouwmenu() { if (inBoot) { melding('Bouwen kan alleen op het land'); return; } stopBouwModus(); $('bouwmenu').style.display = 'block'; }
function sluitBouwmenu() { $('bouwmenu').style.display = 'none'; canvas.focus(); }
function startBouwModus(k) {
  stopBouwModus(); sluitBouwmenu();
  if (k === 'afbreken') bouwModus = { afbreken: true, doel: null };
  else {
    const b = BOUW[k].maak({ s: k, x: 0, z: 0, r: 0, y: 0, uid: mijnUid(), naam: mijnNaam }, true);
    b.groep.traverse(o => { if (o.isMesh) { o.material = ghostOk; o.castShadow = o.receiveShadow = false; } });
    b.groep.userData.mat = ghostOk; scene.add(b.groep);
    bouwModus = { soort: k, extra: BOUW[k].draai, ghost: b.groep, res: null };
  }
  $('bouwbalk').style.display = 'flex';
  $('bb-links').style.display = $('bb-rechts').style.display = bouwModus.afbreken ? 'none' : '';
  $('bb-ok').textContent = bouwModus.afbreken ? '🧹 Afbreken' : '✔ Plaatsen';
}
function stopBouwModus() { if (!bouwModus) return; if (bouwModus.ghost) scene.remove(bouwModus.ghost); if (bouwModus.doel) bouwModus.doel.groep.visible = true; bouwModus = null; $('bouwbalk').style.display = 'none'; }
function updateBouw(t) {
  if (!bouwModus) return;
  if (inBoot) { stopBouwModus(); return; }
  if (bouwModus.afbreken) {
    let best = null, bd = 6;
    for (const g of gebouwen.values()) { if (g.d.uid !== mijnUid()) continue; const v = g.voetW, d = Math.max(0, Math.hypot(v.cx - speler.position.x, v.cz - speler.position.z) - Math.min(v.hw, v.hl)); if (d < bd) { bd = d; best = g; } }
    if (bouwModus.doel && bouwModus.doel !== best) bouwModus.doel.groep.visible = true;
    bouwModus.doel = best;
    if (best) best.groep.visible = Math.sin(t * 12) > -0.4;
    $('bouwtekst').textContent = best ? `${BOUW[best.d.s].icoon} ${BOUW[best.d.s].naam} afbreken?` : 'Loop naar iets dat jij gebouwd hebt';
    $('bb-ok').disabled = !best; return;
  }
  const T = BOUW[bouwModus.soort], r = kijkHoek + bouwModus.extra;
  const x = speler.position.x + Math.sin(kijkHoek) * T.afstand, z = speler.position.z + Math.cos(kijkHoek) * T.afstand;
  const res = controleer(bouwModus.soort, x, z, r);
  bouwModus.res = { ...res, x, z, r };
  const gh = bouwModus.ghost; gh.position.set(x, res.ok ? res.y : T.kust ? 0.9 : Math.max(hoogte(x, z), 0), z); gh.rotation.y = r;
  const mat = res.ok ? ghostOk : ghostFout;
  if (gh.userData.mat !== mat) { gh.traverse(o => { if (o.isMesh) o.material = mat; }); gh.userData.mat = mat; }
  $('bouwtekst').textContent = res.ok ? `${T.icoon} ${T.naam}: ${mobiel ? '✔' : 'E'} om te bouwen, ${mobiel ? '⟲ ⟳' : 'R'} om te draaien` : `${T.icoon} ${res.reden}`;
  $('bb-ok').disabled = !res.ok;
}
function bouwActie() {
  if (!bouwModus) return;
  if (bouwModus.afbreken) {
    const g = bouwModus.doel; if (!g) return;
    bouwModus.doel = null; g.groep.visible = true;
    if (g.id.startsWith('l')) { verwijderGebouw(g.id); bewaarLokaal(); } else online.bouwWeg(g.id);
    geluid.hamer(); melding(`🧹 ${BOUW[g.d.s].naam} afgebroken`); return;
  }
  const res = bouwModus.res; if (!res || !res.ok) { geluid.plons(); return; }
  if ([...gebouwen.values()].filter(g => g.d.uid === mijnUid()).length >= 150) { melding('Je hebt het maximum van 150 bouwwerken bereikt'); return; }
  const r2 = v => Math.round(v * 100) / 100;
  const d = { s: bouwModus.soort, x: r2(res.x), z: r2(res.z), r: Math.round(res.r * 1000) / 1000, y: r2(res.y), uid: mijnUid(), naam: mijnNaam };
  if (bouwOnline) online.bouwPlaats(d).then(ok => { if (!ok) melding('Bouwen mislukt: de database weigert het (regels bijwerken?)'); });
  else { plaatsGebouw('l' + Date.now().toString(36), d); bewaarLokaal(); }
  geluid.hamer(); setTimeout(geluid.hamer, 300);
  melding(`${BOUW[d.s].icoon} ${BOUW[d.s].naam} gebouwd!`);
}
const knop = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); });
knop('b-bouw', () => { if (bouwModus) stopBouwModus(); else if ($('bouwmenu').style.display === 'block') sluitBouwmenu(); else openBouwmenu(); });
knop('b-bouwdicht', sluitBouwmenu);
knop('bb-links', () => { if (bouwModus) bouwModus.extra += Math.PI / 4; });
knop('bb-rechts', () => { if (bouwModus) bouwModus.extra -= Math.PI / 4; });
knop('bb-ok', () => bouwActie());
knop('bb-stop', stopBouwModus);
function gaZitten(x, z, r, y) { zit = { x, z, r, y }; snelheid.set(0, 0, 0); melding(mobiel ? 'Beweeg om op te staan' : 'Loop of spring om op te staan'); }
function slapen() {
  if (!(S.tijd > 0.76 || S.tijd < 0.22)) { praat([['', 'Je bent nog niet moe. Kom terug als het donker is.']]); return; }
  $('slaap').style.opacity = 1;
  setTimeout(() => { S.tijd = 0.27; melding('☀️ Goedemorgen! Je bent uitgerust.'); $('slaap').style.opacity = 0; bewaar(); }, 1500);
}
function ontdekEiland() {
  const p = speler.position;
  for (const e of EILANDEN) {
    if (Math.hypot((p.x - e.x) / e.rx, (p.z - e.z) / e.rz) > 1 || hoogte(p.x, p.z) < 0) continue;
    S.ontdekt ||= [];
    if (!S.ontdekt.includes(e.naam)) { S.ontdekt.push(e.naam); melding(`🧭 Ontdekt: ${e.naam}`); geluid.pak(); bewaar(); }
  }
}

// ---------- hoofdlus ----------
const klok = new THREE.Clock();
let spelBezig = false, bewaarTimer = 0, uiTimer = 0, beelden = 0;
function lus() {
  const dt = Math.min(klok.getDelta(), 0.05), t = klok.elapsedTime;
  waterUni.uTijd.value = t;
  if (spelBezig) { S.speeltijd += dt; updateSpeler(dt, t); stuurPositie(dt); }
  updateAnderen(dt, t);
  if (spelBezig) updateBouw(t);
  binnenHuis = false;
  for (const gb of gebouwen.values()) if (gb.dak) { const p0 = gb.platsW[0], bin = inRect(p0, speler.position.x, speler.position.z) && speler.position.y < p0.y + 2.2; gb.dak.visible = !bin; if (bin) binnenHuis = true; }
  for (const v of vlaggen) { const pa = v.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, Math.sin(x * 3 - t * 6) * 0.15 * x / 1.6); } pa.needsUpdate = true; }
  bouwVlammen.forEach((v, i) => { v.scale.set(1 + Math.sin(t * 13 + i) * 0.1, 1 + Math.sin(t * 17 + i * 2) * 0.2, 1); v.rotation.y = t * (i % 2 ? -2 : 2); });
  for (const r of rook) { const f = (r.userData.f + t * 0.06) % 1; r.position.set(rookBasis.x + Math.sin(f * 9 + r.userData.f * 20) * 2 * f, rookBasis.y + f * 22, rookBasis.z + f * 6); r.scale.setScalar(3 + f * 12); r.material.opacity = (1 - f) * 0.55 * Math.min(1, f * 8); }
  if (spelBezig) { ontdekTimer -= dt; if (ontdekTimer <= 0) { ontdekTimer = 1; ontdekEiland(); } }
  if (!inBoot) updateBootDrijven(t);
  updateCamera(dt);
  updateDag(dt);
  // voorwerpen
  for (const it of items) { if (S.gepakt.includes(it.id)) continue; const pulse = 0.8 + Math.sin(t * 3 + it.pos.x) * 0.35; it.gloed.material.opacity = pulse; if (it.soort === 'schelp') it.obj.position.y = it.basisY + Math.sin(t * 2 + it.pos.z) * 0.03; }
  for (let i = vliegers.length - 1; i >= 0; i--) {
    const v = vliegers[i]; v.t += dt;
    if (v.schat) { const k = schatKist; k.position.y = lerp(k.position.y, hoogte(schatPos.x, schatPos.z) + 0.02, 1 - Math.exp(-3 * dt)); if (v.t > 1.2) { k.userData.deksel.rotation.x = lerp(k.userData.deksel.rotation.x, -1.9, 1 - Math.exp(-4 * dt)); goud.visible = true; schatLicht.intensity = lerp(schatLicht.intensity, 20, dt * 2); if (Math.random() < 0.5) maakDeeltje(k.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffcc33, new THREE.Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 3, (Math.random() - 0.5) * 3)); } if (v.t > 5) vliegers.splice(i, 1); continue; }
    if (v.deksel) { v.obj.userData.deksel.rotation.x = lerp(v.obj.userData.deksel.rotation.x, -1.9, 1 - Math.exp(-5 * dt)); if (v.t > 1.5) vliegers.splice(i, 1); continue; }
    const doel = speler.position.clone().add(new THREE.Vector3(0, 1.2, 0));
    v.obj.position.lerp(doel, 1 - Math.exp(-8 * dt)); v.obj.scale.setScalar(Math.max(0.01, 1 - v.t * 2.2)); v.obj.rotation.y += dt * 10;
    if (v.t > 0.45) { v.obj.visible = false; vliegers.splice(i, 1); }
  }
  for (let i = deeltjes.length - 1; i >= 0; i--) {
    const d = deeltjes[i];
    if (d.bron) { if (t > d.eind) { deeltjes.splice(i, 1); continue; } if (Math.random() < 0.6) { const p = speler.position.clone().add(new THREE.Vector3(Math.sin(kijkHoek) * 0.8, 0.1, Math.cos(kijkHoek) * 0.8)); maakDeeltje(p, 0xe3cd92, new THREE.Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3)); } continue; }
    d.leven -= dt; d.v.y -= 12 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += dt * 5;
    if (d.leven <= 0) { scene.remove(d.m); deeltjes.splice(i, 1); }
  }
  // Joost kijkt naar de speler als die dichtbij is
  const dj = speler.position.distanceTo(joost.position);
  const doelHoek = dj < 12 ? Math.atan2(speler.position.x - joost.position.x, speler.position.z - joost.position.z) : Math.atan2(vuurPos.x - joost.position.x, vuurPos.z - joost.position.z);
  joost.rotation.y = hoekLerp(joost.rotation.y, doelHoek, 1 - Math.exp(-3 * dt));
  animeer(joost, t * 2, 0); joost.userData.hoofd.rotation.x = Math.sin(t * 0.8) * 0.05; joost.userData.armR.rotation.x = inGesprek() ? -0.5 + Math.sin(t * 5) * 0.3 : 0;
  vraagteken.position.y = 2.75 + Math.sin(t * 3) * 0.1;
  // vuur en lamp
  vlammen.forEach((v, i) => { v.scale.set(1 + Math.sin(t * 13 + i) * 0.1, 1 + Math.sin(t * 17 + i * 2) * 0.2, 1 + Math.cos(t * 11 + i) * 0.1); v.rotation.y = t * (i ? -2 : 2); });
  kampvuur.userData.licht.intensity = 12 + Math.sin(t * 20) * 2 + Math.sin(t * 7.3) * 2 + nacht * 14;
  lamp.rotation.y = t * 0.6;
  meeuwen.forEach(m => { const u = m.userData, a = t * u.v + u.f; m.position.set(u.cx + Math.cos(a) * u.rad, u.h + Math.sin(t * 0.5 + u.f) * 2, u.cz + Math.sin(a) * u.rad); m.rotation.y = -a + (u.v > 0 ? 0 : Math.PI); m.rotation.z = Math.sign(u.v) * -0.25; const f = Math.sin(t * 6 + u.f) * 0.5; u.l.rotation.z = f; u.r.rotation.z = -f; });
  // interactie-hint
  if (spelBezig) {
    huidigDoel = inGesprek() || bouwModus ? null : zoekDoel();
    const h = $('hint');
    if (huidigDoel) { h.innerHTML = `<kbd>${mobiel ? '✋' : 'E'}</kbd>${huidigDoel.tekst}`; h.style.display = 'block'; } else h.style.display = 'none';
    $('t-actie').style.opacity = huidigDoel || inGesprek() ? 1 : 0.45;
    uiTimer -= dt; if (uiTimer <= 0) { uiTimer = 0.1; tekenKaart(); }
    bewaarTimer -= dt; if (bewaarTimer <= 0) { bewaarTimer = 5; bewaar(); }
  }
  renderer.render(scene, camera);
  beelden++;
  requestAnimationFrame(lus);
}

// ---------- start ----------
function herstel(b) {
  Object.assign(S, b);
  for (const it of items) if (S.gepakt.includes(it.id)) { it.gloed.visible = false; if (it.soort === 'kist') it.obj.userData.deksel.rotation.x = -1.9; else it.obj.visible = false; }
  if (S.boot && S.bootPos) { boot.position.set(S.bootPos[0], 0, S.bootPos[1]); bootRicht = S.bootRicht || 0; }
  if (S.schat) { schatKist.visible = true; schatKist.position.set(schatPos.x, hoogte(schatPos.x, schatPos.z) + 0.02, schatPos.z); schatKist.userData.deksel.rotation.x = -1.9; goud.visible = true; schatLicht.intensity = 20; }
  if (S.inBoot && S.boot) { inBoot = true; }
  else if (S.pos) { zetSpelerOp(S.pos[0], S.pos[2]); }
}
boot.position.copy(wrakPos); bootRicht = strandHoek + Math.PI / 2 + 0.4;
zetSpelerOp(spelerStart.x, spelerStart.z);
kijkHoek = Math.atan2(wrakPos.x - spelerStart.x, wrakPos.z - spelerStart.z) + Math.PI;
camYaw = kijkHoek + Math.PI;
zetBootStaat(); werkUI();
camDoel.set(speler.position.x, speler.position.y + 1.6, speler.position.z);
if (mobiel) { $('uitleg-toetsen').style.display = 'none'; $('uitleg-touch').style.display = 'grid'; }
requestAnimationFrame(lus);

function laadLokaal() { try { return JSON.parse(localStorage.getItem(opslagSleutel()) || 'null'); } catch { return null; } }
async function kiesOpslag() {
  let b = laadLokaal();
  if (gebruiker) { const w = await online.laadOpslag(); if (w && (!b || (w.bewaardOp || 0) > (b.bewaardOp || 0))) b = w; }
  if (b && b.gepakt) {
    bewaard = b; herstel(b); zetBootStaat(); werkUI();
    camDoel.set(speler.position.x, speler.position.y + 1.6, speler.position.z); camYaw = kijkHoek + Math.PI;
    $('b-start').textContent = 'Verder spelen'; $('b-opnieuw').style.display = 'inline-block';
  }
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let startStand = 'laden', authGezien = false;
function toonStart(stand, tekst = '') {
  if (spelBezig) return;
  startStand = stand;
  $('laden').style.display = stand === 'laden' || tekst ? 'block' : 'none'; if (tekst) $('laden').textContent = tekst;
  $('inlogvak').style.display = stand === 'uit' ? 'block' : 'none';
  $('startknoppen').style.display = stand === 'in' || stand === 'gast' ? 'block' : 'none';
  if (stand === 'in') { $('welkom').innerHTML = `Ingelogd als <b>${esc(mijnNaam)}</b>. Andere ingelogde spelers zie je op het eiland.`; $('b-uitlog').textContent = 'Uitloggen'; }
  if (stand === 'gast') { $('welkom').textContent = 'Je speelt zonder in te loggen: alleen, en je voortgang blijft op dit apparaat.'; $('b-uitlog').textContent = online.staat.geladen ? 'Toch inloggen met Google' : ''; }
}
function opInlog(u) {
  if (spelBezig) return;
  if (authGezien) { location.reload(); return; } // in- of uitgelogd: schoon opnieuw beginnen met de juiste voortgang
  authGezien = true;
  if (startStand === 'gast') { if (u) location.reload(); return; } // al voor 'zonder inloggen' gekozen
  gebruiker = u; mijnNaam = online.spelerNaam(u);
  if (u) kiesOpslag().then(() => toonStart('in')); else toonStart('uit');
}
online.start(opInlog).then(ok => { if (!ok) kiesOpslag().then(() => toonStart('gast', 'Inloggen lukt nu niet (geen verbinding?). Je kunt wel alleen spelen.')); });
setTimeout(() => { if (!authGezien && startStand === 'laden') kiesOpslag().then(() => toonStart('gast', 'Inloggen laadt traag. Je kunt alvast alleen spelen.')); }, 9000);
async function doeLogin() {
  $('laden').style.display = 'block'; $('laden').textContent = 'Inloggen…';
  try { await online.login(); if (!online.staat.gebruiker) toonStart(startStand); }
  catch (e) { $('laden').textContent = 'Inloggen mislukt: ' + (e.code || e.message); }
}
$('b-login').onclick = doeLogin;
$('b-gast').onclick = () => { kiesOpslag().then(() => toonStart('gast')); };
$('b-uitlog').onclick = () => { if (gebruiker) online.logout(); else if (online.staat.geladen) doeLogin(); };

$('b-start').onclick = () => {
  $('start').style.display = 'none'; $('hud').style.display = 'block';
  spelBezig = true; startGeluid(); klok.getDelta(); canvas.focus();
  if (gebruiker) {
    chatActief = online.doeMee({ opSpeler, opWeg, opChat, opStatus: t => melding(t) });
    document.body.classList.toggle('online', chatActief); werkOnline();
  }
  startBouw();
  if (!bewaard || !bewaard.gepakt) praat([
    ['', 'Je wordt wakker op een warm strand. Je hoofd bonkt. Achter je ligt je boot: lek geslagen, de mast gebroken.'],
    ['', 'Boven op de heuvel zie je een vuurtoren. Misschien woont daar iemand die je kan helpen.'],
    ['', mobiel ? 'Sleep links om te lopen, rechts om rond te kijken. Met ✋ doe je dingen.' : 'Loop met WASD, kijk rond door te slepen met de muis en gebruik E om dingen te doen.' + (chatActief ? ' Met T praat je met andere spelers.' : '')],
  ]);
  else if (gebruiker) melding(`Welkom terug, ${mijnNaam}!`);
};
$('b-opnieuw').onclick = async () => { if (confirm('Alle voortgang wissen en opnieuw beginnen?')) { localStorage.removeItem(opslagSleutel()); await online.wisOpslag(); location.reload(); } };
// testhaak (handig voor geautomatiseerde tests)
window.__spel = { gebouwen, plaatsGebouw, controleer, EILANDEN, platforms, bouwActie, startBouwModus, kijk: v => { kijkHoek = v; }, cam: v => { camYaw = v; }, S2: () => ({ zit, inBoot, tijd: S.tijd }), beelden: () => beelden, opSpeler, opWeg, opChat, anderen, S, speler, boot, items, hoogte, zetSpelerOp, schatPos, vt, ruine, joostPos, wrakPos };
