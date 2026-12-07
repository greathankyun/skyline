// 景點 3D 景色示意圖：真實地形（AWS Terrain Tiles / SRTM）＋實際太陽、月亮位置＋依預報粗估的雲。
// 以 esbuild 打包成 public/scene3d/scene3d.js（npm run scene3d），網頁版用 iframe、App 用 WebView 載入。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { sunPos, moonPos, findSunEvent, hhmm, compassName } from './astro.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) && q.get(k) !== '' && isFinite(+q.get(k)) ? +q.get(k) : d);
const SPOT = {
  name: q.get('name') || '合歡山主峰',
  lat: num('lat', 24.1425),
  lon: num('lon', 121.2717),
  elev: num('elev', 3417),
};
const TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const DATE = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : TODAY;
const CLOUD = { high: num('ch', 20), mid: num('cm', 15), low: num('cl', 10) };
const SEA = num('sea', null);
const BORTLE = num('bortle', 4);
const VIS_KM = num('vis', 30);
const AOD = num('aod', 0.15);
const MODES = (q.get('modes') || 'sunrise,sunset,cloudsea,night').split(',').filter((m) => ['sunrise', 'sunset', 'cloudsea', 'night'].includes(m));
let mode = MODES.includes(q.get('mode')) ? q.get('mode') : MODES[0];
const MODE_LABEL = { sunrise: '日出', sunset: '夕陽', cloudsea: '雲海', night: '星空夜景' };

const EX = 1.25; // 垂直誇張，讓遠山的輪廓比較明顯
const R_EARTH = 6371000 / 0.87; // 含大氣折射的有效地球半徑
const drop = (d2) => d2 / (2 * R_EARTH); // 地球曲率造成的下沉（d2 = 距離平方）
const M_LAT = 110574;
const M_LON = 111320 * Math.cos((SPOT.lat * Math.PI) / 180);
const toLocal = (lat, lon) => [(lon - SPOT.lon) * M_LON, -(lat - SPOT.lat) * M_LAT];

if (q.get('embed') === '1') document.body.classList.add('embed');
const $ = (id) => document.getElementById(id);
const setLoading = (t) => { $('loading').style.display = t ? 'flex' : 'none'; if (t) $('loadingText').textContent = t; };
const fail = (t) => { $('loading').style.display = 'none'; $('error').style.display = 'flex'; $('errorText').textContent = t; };

// ---------- 地形 ----------
const TILE = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const tileXY = (lat, lon, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
};

async function loadTile(z, x, y) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(TILE(z, x, y), { mode: 'cors' });
      if (!r.ok) throw new Error(r.status);
      const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data;
      const h = new Float32Array(65536);
      for (let k = 0; k < 65536; k++) h[k] = d[k * 4] * 256 + d[k * 4 + 1] + d[k * 4 + 2] / 256 - 32768;
      return h;
    } catch { /* retry */ }
  }
  return null;
}

let loaded = 0, total = 0, failed = 0;
async function loadGrid(z, r) {
  const [fx, fy] = tileXY(SPOT.lat, SPOT.lon, z);
  const cx = Math.floor(fx), cy = Math.floor(fy);
  const W = (2 * r + 1) * 256;
  const h = new Float32Array(W * W);
  const jobs = [];
  for (let ty = -r; ty <= r; ty++) for (let tx = -r; tx <= r; tx++) jobs.push([tx, ty]);
  total += jobs.length;
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const [tx, ty] = jobs[next++];
      const t = await loadTile(z, cx + tx, cy + ty);
      if (!t) failed++;
      else for (let j = 0; j < 256; j++) h.set(t.subarray(j * 256, j * 256 + 256), ((ty + r) * 256 + j) * W + (tx + r) * 256);
      loaded++;
      setLoading(`載入真實地形 ${loaded}/${total}`);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  return { z, W, h, x0: (cx - r) * 256, y0: (cy - r) * 256 };
}

// 像素 → 經緯度 → 本地公尺
function gridPx(g, px, py) {
  const n = 256 * 2 ** g.z;
  const lon = ((g.x0 + px + 0.5) / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (g.y0 + py + 0.5)) / n))) * 180) / Math.PI;
  return toLocal(lat, lon);
}
function gridSample(g, x, z) {
  // 本地公尺 → 像素（線性近似，範圍不到 100 公里時誤差很小）
  const n = 256 * 2 ** g.z;
  const lon = SPOT.lon + x / M_LON, lat = SPOT.lat - z / M_LAT;
  const [tx, ty] = tileXY(lat, lon, g.z);
  const px = tx * 256 - g.x0 - 0.5, py = ty * 256 - g.y0 - 0.5;
  if (px < 0 || py < 0 || px >= g.W - 1 || py >= g.W - 1) return null;
  const i = Math.floor(px), j = Math.floor(py), a = px - i, b = py - j;
  const H = g.h, W = g.W;
  void n;
  return (H[j * W + i] * (1 - a) + H[j * W + i + 1] * a) * (1 - b) + (H[(j + 1) * W + i] * (1 - a) + H[(j + 1) * W + i + 1] * a) * b;
}

const C = (hex) => new THREE.Color(hex);
const PAL = [
  [-1, C('#2d3a2a')], [2, C('#b9a777')], [8, C('#7f9a55')], [150, C('#5f8a46')], [600, C('#3f6e3a')],
  [1500, C('#2e5a33')], [2600, C('#3d5a3a')], [3100, C('#6b6b52')], [3600, C('#8a857a')],
];
const ROCK = C('#6f665a');
function landColor(h, slope, rnd, out) {
  let i = 0;
  while (i < PAL.length - 1 && h > PAL[i + 1][0]) i++;
  const [h0, c0] = PAL[i], [h1, c1] = PAL[Math.min(i + 1, PAL.length - 1)];
  out.copy(c0).lerp(c1, h1 > h0 ? Math.min(1, Math.max(0, (h - h0) / (h1 - h0))) : 0);
  out.lerp(ROCK, Math.min(0.75, Math.max(0, (slope - 0.35) * 1.6)));
  out.multiplyScalar(0.9 + rnd * 0.2);
  return out;
}

function buildMesh(g, step, hole) {
  const n = Math.floor((g.W - 1) / step) + 1;
  const pos = new Float32Array(n * n * 3);
  const raw = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = Math.min(g.W - 1, i * step), py = Math.min(g.W - 1, j * step);
    const [x, z] = gridPx(g, px, py);
    let h = g.h[py * g.W + px];
    if (h < 1) h = -40; // SRTM 海面附近常有雜訊，1 公尺以下當成海 // 海面以下壓低，讓海洋平面蓋住
    raw[j * n + i] = h;
    let y = h * EX - drop(x * x + z * z);
    if (hole && Math.abs(x) < hole && Math.abs(z) < hole) y -= 400; // 被近景網格蓋住的部分壓低，避免閃爍
    pos.set([x, y, z], (j * n + i) * 3);
  }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.set([a, c, b, b, c, d], k); k += 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal.array;
  const col = new Float32Array(n * n * 3);
  const tmp = new THREE.Color();
  for (let v = 0; v < n * n; v++) {
    const rnd = Math.abs(Math.sin(v * 12.9898 + raw[v] * 0.1) * 43758.5453) % 1;
    landColor(raw[v], 1 - nor[v * 3 + 1], rnd, tmp);
    col.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// ---------- 雜訊（雲海、燈光分布） ----------
const NOISE_GLSL = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return s;}`;
function jsNoise(x, y) {
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

// 雲層：雲海（從上往下看）或低雲（從下往上看），自己算光線讓日出時能染上顏色
function cloudLayer(height, coverage, size, scale, solid) {
  const seg = 160;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let v = 0; v < p.count; v++) { const x = p.getX(v), z = p.getZ(v); p.setY(v, height - drop(x * x + z * z)); }
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) },
      ambCol: { value: new THREE.Color(0.5, 0.55, 0.65) }, fogCol: { value: new THREE.Color(0.6, 0.65, 0.7) },
      coverage: { value: coverage }, scale: { value: scale }, solid: { value: solid ? 1 : 0 }, fogFar: { value: 60000 },
    },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 sunDir,sunCol,ambCol,fogCol;uniform float coverage,scale,solid,fogFar;varying vec3 vW;
${NOISE_GLSL}
void main(){
#include <logdepthbuf_fragment>
 vec2 uv=vW.xz*scale;
 float n=fbm(uv)*.75+fbm(uv*4.1+3.)*.25;
 float th=1.-coverage;
 float a=smoothstep(th-.05,th+.18,n);
 if(solid>.5)a=max(a,.82);
 vec3 V=normalize(vW-cameraPosition);
 bool below=cameraPosition.y<vW.y;
 float puff=smoothstep(th,th+.45,n);
 float fwd=pow(max(dot(V,sunDir),0.),6.);
 float lit=below? (.35+.5*smoothstep(.08,-.02,sunDir.y)*fwd) : (.55+.45*puff);
 vec3 c=ambCol*(below?.55:.8)+sunCol*lit*(below?.6:.9)*(.6+.8*fwd);
 if(!below)c+=sunCol*fwd*.35*puff;
 float d=length(vW.xz-cameraPosition.xz);
 float f=clamp(d/fogFar,0.,1.);
 c=mix(c,fogCol,f*f*.85);
 a*=1.-smoothstep(.75,1.,d/(${(size / 2).toFixed(1)}));
 gl_FragColor=vec4(c,a);
 #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 2;
  return m;
}

// ---------- 場景 ----------
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: true });
} catch {
  fail('這台裝置的瀏覽器不支援 WebGL，無法顯示 3D 示意圖。');
  throw new Error('no webgl');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 2, 2.5e6);

const sky = new Sky();
sky.scale.setScalar(450000);
sky.renderOrder = -1;
sky.material.depthTest = false;
const U = sky.material.uniforms;
U.turbidity.value = 4 + Math.min(10, AOD * 25);
U.rayleigh.value = 2.2;
U.mieCoefficient.value = 0.005;
U.mieDirectionalG.value = 0.8;
U.cloudCoverage.value = Math.min(0.95, Math.max(CLOUD.high, CLOUD.mid) / 100);
U.cloudDensity.value = 0.5;
U.cloudElevation.value = 0.6;
U.time.value = 3000;
scene.add(sky);
const skyScene = new THREE.Scene();
const sky2 = new Sky();
sky2.scale.setScalar(450000);
sky2.material.uniforms = sky.material.uniforms;
skyScene.add(sky2);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;

const sun = new THREE.DirectionalLight(0xffffff, 2);
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x8899bb, 0x223322, 0.3);
scene.add(hemi);
scene.fog = new THREE.FogExp2(0x9fb0c4, 1 / (VIS_KM * 1000 * 0.9));

// 海面：大圓盤，含地球曲率，反射天空
function makeNormalTex() {
  const s = 256, data = new Uint8Array(s * s * 4);
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
    const f = (x, y) => jsNoise(x / 9, y / 9) + 0.5 * jsNoise(x / 4.5 + 7, y / 4.5 + 3);
    const dx = f(i + 1, j) - f(i - 1, j), dy = f(i, j + 1) - f(i, j - 1);
    const k = (j * s + i) * 4;
    data[k] = 128 + dx * 90; data[k + 1] = 128 + dy * 90; data[k + 2] = 255; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, s, s);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(900, 900);
  t.needsUpdate = true;
  return t;
}
const oceanGeo = new THREE.CircleGeometry(220000, 256, 0, Math.PI * 2);
{
  // 重新細分成同心環，才能套上曲率
  const rings = 140, segs = 256, pos = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const rad = r === 0 ? 0 : 50 * Math.pow(220000 / 50, r / rings);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * rad, -drop(rad * rad), Math.sin(a) * rad);
    }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = r * segs + s, b = r * segs + ((s + 1) % segs), c = a + segs, d = b + segs;
    idx.push(a, b, c, b, d, c);
  }
  oceanGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  oceanGeo.setIndex(idx);
  oceanGeo.deleteAttribute('normal');
  oceanGeo.deleteAttribute('uv');
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 220000, pos[i + 2] / 220000);
  oceanGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  oceanGeo.computeVertexNormals();
}
const ocean = new THREE.Mesh(oceanGeo, new THREE.MeshStandardMaterial({ color: 0x0b2236, roughness: 0.12, metalness: 0.1, normalMap: makeNormalTex(), normalScale: new THREE.Vector2(0.18, 0.18) }));
scene.add(ocean);

// 星星（示意，非真實星圖）
const starGeo = new THREE.BufferGeometry();
{
  const N = 3200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.98 + 0.02;
    const az = u * Math.PI * 2, alt = Math.asin(v);
    const r = 200000;
    pos.set([Math.sin(az) * Math.cos(alt) * r, Math.sin(alt) * r, -Math.cos(az) * Math.cos(alt) * r], i * 3);
    const b = Math.pow(Math.random(), 3) * 0.9 + 0.1;
    const t = Math.random();
    col.set([b * (0.85 + 0.15 * t), b * 0.92, b * (1.05 - 0.15 * t)], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.6 * Math.min(window.devicePixelRatio || 1, 2), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
stars.renderOrder = 0;
scene.add(stars);

// 月亮：依月相畫出亮面
function moonSprite(phase) {
  const s = 128, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,250,230,0.35)'); grd.addColorStop(1, 'rgba(255,250,230,0)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  const r = s * 0.22, cx = s / 2, cy = s / 2;
  const k = Math.cos(phase * Math.PI * 2); // 1 新月、-1 滿月
  const waxing = phase < 0.5;
  g.fillStyle = '#f4f0dc';
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
  g.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0 ? waxing : !waxing);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, transparent: true, toneMapped: false }));
}
let moon = null;

// 文字標籤
function label(text, color = '#fff') {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const fs = 44;
  g.font = `700 ${fs}px -apple-system, "PingFang TC", "Noto Sans TC", sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 40;
  c.width = w; c.height = fs + 28;
  g.font = `700 ${fs}px -apple-system, "PingFang TC", "Noto Sans TC", sans-serif`;
  g.fillStyle = 'rgba(9,13,24,0.72)';
  g.beginPath(); g.roundRect(0, 0, w, c.height, 18); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 20, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false, toneMapped: false, sizeAttenuation: false }));
  sp.scale.set((0.05 * w) / c.height, 0.05, 1);
  sp.renderOrder = 10;
  return sp;
}

// ---------- 主流程 ----------
let near, far, ground0 = 0, peak = [0, 0], eye = new THREE.Vector3(), lowlandAz = 180;
let cloudSea = null, cloudSeaBase = null, lowCloud = null, lights = null, marker = null, markerLabel = null;
let view = 'eye'; // eye 身歷其境、air 空中俯瞰
let yaw = 0, pitch = -2, fov = 55;
let tMs = 0, tRange = [0, 0], baseAz = 270;
const controls = new OrbitControls(camera, canvas);
controls.enabled = false;
controls.enableDamping = false;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 300;
controls.maxDistance = 70000;
controls.addEventListener('change', () => requestRender());

const heightAt = (x, z) => {
  const v = (near && gridSample(near, x, z)) ?? (far && gridSample(far, x, z));
  return v == null ? 0 : Math.max(0, v);
};

function findLowland() {
  // 夜景：找周圍 3–25 公里平地最多的方向（城市燈光通常在那裡）
  let best = -1, bestAz = 180;
  for (let a = 0; a < 360; a += 10) {
    let s = 0;
    for (let d = 3000; d <= 25000; d += 1000) {
      const x = Math.sin((a * Math.PI) / 180) * d, z = -Math.cos((a * Math.PI) / 180) * d;
      const h = (far && gridSample(far, x, z)) ?? -1;
      if (h > 1 && h < 120) s += 1;
    }
    if (s > best) { best = s; bestAz = a; }
  }
  return bestAz;
}

function buildLights() {
  // 燈光位置是示意：在平地上依雜訊群聚成市鎮
  const pos = [], col = [];
  const g = far, step = 3;
  for (let py = 0; py < g.W; py += step) for (let px = 0; px < g.W; px += step) {
    const h = g.h[py * g.W + px];
    if (h < 1.5 || h > 300) continue;
    const [x, z] = gridPx(g, px, py);
    if (x * x + z * z < 1500 * 1500) continue;
    const town = jsNoise(x / 4000, z / 4000) * 0.7 + jsNoise(x / 1200 + 9, z / 1200 + 4) * 0.3;
    const flat = h < 80 ? 1 : 0.35;
    if (Math.random() > Math.pow(Math.max(0, town - 0.42), 1.4) * 2.4 * flat) continue;
    const jx = x + (Math.random() - 0.5) * 200, jz = z + (Math.random() - 0.5) * 200;
    pos.push(jx, h * EX + 8 - drop(jx * jx + jz * jz), jz);
    const w = Math.random();
    col.push(1, 0.72 + 0.2 * w, 0.42 + 0.35 * w * w);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.2 * Math.min(window.devicePixelRatio || 1, 2), sizeAttenuation: false, vertexColors: true, transparent: true, fog: true, toneMapped: false }));
  return p;
}

function seaTop() {
  // 雲海頂高度估計：比景點低 300–700 公尺，限制在常見的 800–2600 公尺
  return Math.max(800, Math.min(2600, SPOT.elev - 500));
}

async function init() {
  setLoading('載入真實地形…');
  const [g11, g13] = await Promise.all([loadGrid(11, 2), loadGrid(13, 1)]);
  if (failed > total * 0.4) { fail('地形資料載入失敗，請確認網路後再試一次。'); return; }
  far = g11; near = g13;
  // 近景網格的範圍（公尺），遠景在這範圍內壓低
  const nearExtent = Math.min(...[[0, 0], [near.W - 1, near.W - 1]].map(([a, b]) => gridPx(near, a, b)).flat().map(Math.abs)) - 300;
  const farMesh = new THREE.Mesh(buildMesh(far, 4, nearExtent), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  const nearMesh = new THREE.Mesh(buildMesh(near, 2, 0), farMesh.material);
  scene.add(farMesh, nearMesh);
  // 景點座標常落在觀景台旁的坡上：在 400 公尺內找最高點當觀景位置
  if (SPOT.elev >= 300) {
    let best = heightAt(0, 0);
    for (let r = 40; r <= 400; r += 40) for (let a = 0; a < 360; a += 15) {
      const x = Math.sin(a * Math.PI / 180) * r, z = -Math.cos(a * Math.PI / 180) * r, h = heightAt(x, z);
      if (h > best) { best = h; peak = [x, z]; }
    }
  }
  ground0 = Math.max(heightAt(peak[0], peak[1]), SPOT.elev * 0.8);
  lowlandAz = findLowland();

  // 景點標記
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 160, 12), new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.85, fog: false }));
  marker = new THREE.Group();
  beam.position.y = 80;
  marker.add(beam);
  markerLabel = label(`📍 ${SPOT.name}`);
  markerLabel.position.y = 200;
  marker.add(markerLabel);
  marker.position.set(peak[0], ground0 * EX, peak[1]);
  scene.add(marker);

  lights = buildLights();
  scene.add(lights);
  if (CLOUD.low >= 25) {
    lowCloud = cloudLayer(1300 * EX, Math.min(0.92, CLOUD.low / 100), 160000, 1 / 5200, false);
    scene.add(lowCloud);
  }
  const top = seaTop() * EX;
  cloudSea = cloudLayer(top, 0.72, 150000, 1 / 2600, false);
  cloudSeaBase = cloudLayer(top - 160, 0.9, 150000, 1 / 4000, true);
  scene.add(cloudSea, cloudSeaBase);

  buildUI();
  setMode(mode);
  setLoading(null);
}

function setMode(m) {
  mode = m;
  document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
  const lat = SPOT.lat, lon = SPOT.lon;
  let t0;
  if (m === 'sunrise' || m === 'cloudsea') {
    const sr = findSunEvent(DATE, lat, lon, true);
    t0 = sr + (m === 'cloudsea' ? 12 : 2) * 60e3;
    tRange = [sr - 50 * 60e3, sr + 70 * 60e3];
    baseAz = sunPos(sr, lat, lon).az;
  } else if (m === 'sunset') {
    const ss = findSunEvent(DATE, lat, lon, false);
    t0 = ss - 4 * 60e3;
    tRange = [ss - 70 * 60e3, ss + 50 * 60e3];
    baseAz = sunPos(ss, lat, lon).az;
  } else {
    t0 = Date.parse(`${DATE}T21:30:00+08:00`);
    tRange = [Date.parse(`${DATE}T18:30:00+08:00`), Date.parse(`${DATE}T05:00:00+08:00`) + 864e5];
    baseAz = SPOT.elev >= 1000 || (q.get('views') || '').includes('nightview') ? lowlandAz : 180;
  }
  const showSea = m === 'cloudsea' || (SEA != null && SEA >= 50 && SPOT.elev >= 1000);
  cloudSea.visible = cloudSeaBase.visible = showSea && SPOT.elev > 900;
  if (lowCloud) lowCloud.visible = !cloudSea.visible;
  yaw = baseAz; pitch = m === 'night' ? 3 : m === 'cloudsea' ? -4 : -1; fov = 55;
  const sl = $('time');
  sl.min = 0; sl.max = Math.round((tRange[1] - tRange[0]) / 60e3); sl.value = Math.round((t0 - tRange[0]) / 60e3);
  setView(m === 'cloudsea' && SPOT.elev > 900 ? 'air' : 'eye', true);
  setTime(t0);
  const note = [];
  if (m === 'cloudsea') note.push(SEA != null ? `雲海指數 ${Math.round(SEA)}` : '雲海為示意');
  if (m === 'cloudsea' && SPOT.elev <= 900) note.push('此景點海拔較低，通常看不到雲海');
  if (m !== 'night') note.push(`雲量 高${Math.round(CLOUD.high)}% 中${Math.round(CLOUD.mid)}% 低${Math.round(CLOUD.low)}%`);
  $('note').textContent = note.join(' · ');
}

function setView(v, reset) {
  view = v;
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  eye.copy(eyeFor(baseAz));
  marker.visible = v === 'air';
  if (v === 'air') {
    controls.enabled = true;
    if (reset || true) {
      const a = (baseAz * Math.PI) / 180;
      const back = 7000, up = 2600 + ground0 * EX;
      camera.position.set(-Math.sin(a) * back, up, Math.cos(a) * back);
      controls.target.set(Math.sin(a) * 6000, ground0 * EX * 0.6, -Math.cos(a) * 6000);
      camera.fov = 50;
      camera.updateProjectionMatrix();
      controls.update();
    }
  } else {
    controls.enabled = false;
    applyEye();
  }
  requestRender();
}

// 眼睛高度：離地 20 公尺，若前方近處被坡擋住就再升高一點（最多 300 公尺），讓視線能看出去
function eyeFor(az) {
  const a = (az * Math.PI) / 180, [px, pz] = peak;
  let y = ground0 * EX + (SPOT.elev >= 1000 ? 25 : 18);
  const base = y;
  for (let d = 40; d <= 2500; d += 40) {
    const x = px + Math.sin(a) * d, z = pz - Math.cos(a) * d;
    const need = heightAt(x, z) * EX - drop(d * d) + d * Math.tan((1.5 * Math.PI) / 180) + 5;
    if (need > y) y = need;
  }
  return new THREE.Vector3(px, Math.min(y, base + 300), pz);
}

function applyEye() {
  camera.position.copy(eye);
  const a = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(eye.x + Math.sin(a) * Math.cos(p), eye.y + Math.sin(p), eye.z - Math.cos(a) * Math.cos(p));
}

const dirOf = (az, alt) => {
  const a = (az * Math.PI) / 180, e = (alt * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixC = (a, b, t) => a.clone().lerp(b, t);

let envTimer = 0;
function setTime(ms) {
  tMs = ms;
  const s = sunPos(ms, SPOT.lat, SPOT.lon);
  const d = dirOf(s.az, s.alt);
  U.sunPosition.value.copy(d);
  sun.position.copy(d).multiplyScalar(50000).add(camera.position);
  sun.target.position.copy(camera.position);
  const alt = s.alt;
  // 太陽光色：高時偏白、接近地平線偏橘紅
  const warm = smooth(12, -1, alt);
  const sunCol = mixC(C('#fff4e0'), C('#ff7a3a'), warm);
  sun.color.copy(sunCol);
  sun.intensity = 2.6 * smooth(-2.5, 4, alt);
  const night = smooth(-2, -12, alt);
  const moonUp = moonPos(ms, SPOT.lat, SPOT.lon).alt > 0;
  hemi.color.copy(mixC(mixC(C('#9fb4d8'), C('#c48a7a'), warm * 0.6), C('#30406a'), night));
  hemi.groundColor.copy(mixC(C('#3a4a32'), C('#06080c'), night));
  hemi.intensity = 1.1 - 0.8 * night + 0.25 * night * (moonUp ? 1 : 0.4);
  // 霧色近似地平線天空色
  const fogCol = mixC(mixC(C('#a9bdd3'), C('#d9a07a'), warm), mixC(C('#3c3550'), C('#070a14'), smooth(-4, -14, alt)), smooth(0.5, -5, alt));
  scene.fog.color.copy(fogCol);
  renderer.toneMappingExposure = 0.42 + 0.35 * smooth(6, -3, alt) + 0.2 * night;
  stars.material.opacity = smooth(-5, -14, alt) * Math.max(0.15, (9 - BORTLE) / 7);
  stars.visible = stars.material.opacity > 0.01;
  if (lights) { lights.visible = alt < -2; lights.material.opacity = smooth(-2, -8, alt); }
  for (const L of [cloudSea, cloudSeaBase, lowCloud]) {
    if (!L) continue;
    const u = L.material.uniforms;
    u.sunDir.value.copy(d);
    u.sunCol.value.copy(sunCol).multiplyScalar(smooth(-6, 3, alt) * 1.05);
    u.ambCol.value.copy(mixC(mixC(C('#9aa9c2'), C('#c7a0a8'), warm), C('#1a2238'), night));
    u.fogCol.value.copy(fogCol);
  }
  // 月亮
  const mp = moonPos(ms, SPOT.lat, SPOT.lon);
  if (!moon || moon.userData.phase !== Math.round(mp.phase * 40)) {
    if (moon) scene.remove(moon);
    moon = moonSprite(mp.phase);
    moon.userData.phase = Math.round(mp.phase * 40);
    moon.scale.setScalar(16000);
    scene.add(moon);
  }
  moon.position.copy(dirOf(mp.az, mp.alt).multiplyScalar(190000)).add(camera.position);
  moon.visible = mp.alt > -1 && (alt < 4 || mp.fraction > 0.35);
  moon.material.opacity = 0.35 + 0.65 * smooth(3, -6, alt);
  // HUD
  $('clock').textContent = hhmm(ms);
  $('sunInfo').textContent = alt > -1
    ? `太陽 ${compassName(s.az)} ${Math.round(s.az)}° · 高度 ${alt.toFixed(1)}°`
    : mp.alt > 0 ? `月亮 ${compassName(mp.az)} ${Math.round(mp.az)}° · 高度 ${Math.round(mp.alt)}° · 照亮 ${Math.round(mp.fraction * 100)}%` : `太陽在地平線下 ${Math.abs(alt).toFixed(0)}°`;
  clearTimeout(envTimer);
  envTimer = setTimeout(updateEnv, 120);
  requestRender();
}

function updateEnv() {
  const old = envRT;
  envRT = pmrem.fromScene(skyScene, 0, 1, 1e6);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.4;
  if (old) old.dispose();
  requestRender();
}

let dirty = true;
function requestRender() { dirty = true; }
function frame() {
  requestAnimationFrame(frame);
  if (!dirty) return;
  dirty = false;
  if (view === 'eye') applyEye();
  const h = $('heading');
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const az = ((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360;
  h.textContent = `朝 ${compassName(az)} ${Math.round(az)}°`;
  renderer.render(scene, camera);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
}
window.addEventListener('resize', resize);

function buildUI() {
  const mb = $('modes');
  mb.innerHTML = '';
  for (const m of MODES) {
    const b = document.createElement('button');
    b.textContent = MODE_LABEL[m]; b.dataset.m = m;
    b.onclick = () => setMode(m);
    mb.appendChild(b);
  }
  document.querySelectorAll('#views button').forEach((b) => (b.onclick = () => setView(b.dataset.v, true)));
  $('time').oninput = (e) => setTime(tRange[0] + +e.target.value * 60e3);
  $('title').textContent = SPOT.name;
  $('date').textContent = DATE.slice(5).replace('-', '/');
  // 身歷其境：拖曳轉頭、雙指或滾輪縮放
  const pts = new Map();
  let pinch0 = 0, fov0 = 55;
  canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); fov0 = fov; } });
  canvas.addEventListener('pointermove', (e) => {
    if (view !== 'eye' || !pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch0 > 0) fov = Math.min(75, Math.max(18, (fov0 * pinch0) / d));
    } else {
      const k = fov / canvas.clientHeight;
      yaw = (yaw - (e.clientX - prev[0]) * k + 360) % 360;
      pitch = Math.min(60, Math.max(-35, pitch + (e.clientY - prev[1]) * k));
    }
    requestRender();
  });
  const up = (e) => { pts.delete(e.pointerId); pinch0 = 0; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { if (view !== 'eye') return; e.preventDefault(); fov = Math.min(75, Math.max(18, fov * (1 + e.deltaY * 0.001))); requestRender(); }, { passive: false });
}

resize();
frame();
init().catch((e) => { console.error(e); fail('3D 示意圖載入失敗，請稍後再試。'); });
window.__scene = { get lights() { return lights; }, setTime, setMode, setView, get state() { return { yaw, pitch, mode, view, tMs }; } };
