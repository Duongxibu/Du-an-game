import * as THREE from 'three';

/* =====================================================================
   GACHA ANIME PARKOUR 3D  -  ULTRA EDITION
   ===================================================================== */

const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const $ = id => document.getElementById(id);
const hex = n => '#' + n.toString(16).padStart(6, '0');
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------------------------------------------------------------
   RENDERER + POST PROCESSING (bloom)
   --------------------------------------------------------------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2.25));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 1500);
camera.position.set(0, 8, 14);

let composer = null, bloom = null;
try {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
  ]);
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(Math.min(devicePixelRatio, 2));
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .78, .72, .84);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
} catch (err) { console.warn('Không tải được bloom, dùng render thường.', err); }

/* ---------------------------------------------------------------------
   ÁNH SÁNG
   --------------------------------------------------------------------- */
const hemi = new THREE.HemisphereLight(0xffffff, 0x667a9b, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xffffff, .8); rim.position.set(12, 8, -22); scene.add(rim);

/* ---------------------------------------------------------------------
   BẦU TRỜI (shader gradient + mặt trời) + SAO ĐÊM
   --------------------------------------------------------------------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(-.35, .12, -.93).normalize() },
  },
  vertexShader: `varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec3 vP;uniform vec3 top,mid,bot,sunCol,sunDir;
  void main(){float h=vP.y;
    vec3 c=h>0.?mix(mid,top,pow(clamp(h,0.,1.),.5)):mix(mid,bot,pow(clamp(-h,0.,1.),.45));
    float s=max(dot(normalize(vP),sunDir),0.);
    c+=sunCol*(pow(s,900.)*3.+pow(s,24.)*.45+pow(s,4.)*.08);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), skyMat);
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

const starPos = new Float32Array(900 * 3), sr = rng(5);
for (let i = 0; i < 900; i++) {
  const u = sr() * 2 - 1, a = sr() * TAU, r = Math.sqrt(1 - u * u);
  starPos.set([Math.cos(a) * r * 700, Math.abs(u) * 700 * .95 + 20, Math.sin(a) * r * 700], i * 3);
}
const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starsPts = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: .9 }));
starsPts.frustumCulled = false; scene.add(starsPts);

/* ---------------------------------------------------------------------
   GEOMETRY / MATERIAL DÙNG CHUNG
   --------------------------------------------------------------------- */
const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 18, 12),
  hemi: new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI / 2),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cone6: new THREE.ConeGeometry(1, 1, 6),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  octa: new THREE.OctahedronGeometry(1),
  dodeca: new THREE.DodecahedronGeometry(1),
  caps: new THREE.CapsuleGeometry(.3, .45, 6, 14),
  scarf: new THREE.TorusGeometry(.32, .08,8, 20),
  disc: new THREE.CircleGeometry(1, 24),
};
const mats = new Map();
function M(c, o = {}) {
  const k = [c, o.e || 0, o.ei || 0, o.r ?? .8, o.m || 0, o.f ? 1 : 0].join('|');
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? .8, metalness: o.m || 0, flatShading: !!o.f, emissive: o.e ?? 0, emissiveIntensity: o.ei || 0 }); mats.set(k, m); }
  return m;
}
function put(parent, g, m, x = 0, y = 0, z = 0, s = [1, 1, 1], cast = true, rot) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z); o.scale.set(s[0], s[1], s[2]);
  o.castShadow = cast; o.receiveShadow = true;
  if (rot) o.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(o); return o;
}

/* ---------------------------------------------------------------------
   CÁC THẾ GIỚI  (theme + cấu hình sinh màn)
   --------------------------------------------------------------------- */
const themes = [
  { name: 'Đảo Xanh', skyTop: 0x3b8de0, skyMid: 0x9bdcf5, skyBot: 0xd9f3fb, fog: 0xbfe6f5, sunCol: 0xfff1c0, sunLight: 0xfff3d6, hemiS: 0xdff3ff, hemiG: 0x6b8a5a, top: 0x6fd36b, rock: 0x8a7a68, leaf: 0x3fae5b, accent: 0xffd24a, flowers: [0xff7a9c, 0xffffff, 0xffd24a], decor: ['tree', 'flower', 'rock'], cloud: 0xffffff, part: { c: 0xfff6b0, size: .3, vy: .5 }, bloom: .35 },
  { name: 'Núi Lửa', skyTop: 0x22102e, skyMid: 0x7a2f4a, skyBot: 0xff8a4c, fog: 0x8a3a46, sunCol: 0xffa060, sunLight: 0xffb070, hemiS: 0xff9a7a, hemiG: 0x2a1a30, hemiI: 1.2, top: 0x5a4a5e, rock: 0x2e2330, leaf: 0x40303a, accent: 0xff7a2f, flowers: [0xff5a2a], decor: ['lava', 'rock', 'crystal'], cloud: 0x6a4455, part: { c: 0xff8a3a, size: .35, vy: 2.2, add: true }, bloom: .9 },
  { name: 'Thành Phố Mây', skyTop: 0x6b6ee8, skyMid: 0xc3a8f5, skyBot: 0xffd1ec, fog: 0xdcc6f5, sunCol: 0xffe8ff, sunLight: 0xfff0ff, hemiS: 0xe8e0ff, hemiG: 0x8a78c8, top: 0xf3eaff, rock: 0xb9a8e6, leaf: 0xc6a8ff, accent: 0x8ef0ff, flowers: [0xff9ad6, 0x9bf5ff], decor: ['crystal', 'lamp', 'flower'], cloud: 0xffffff, part: { c: 0xffffff, size: .32, vy: .6, add: true }, bloom: .55 },
  { name: 'Rừng Đêm', night: true, skyTop: 0x040a24, skyMid: 0x10316b, skyBot: 0x1f6b78, fog: 0x0e3b4a, sunCol: 0xa9c8ff, sunLight: 0xa9c8ff, hemiS: 0x6f9bd8, hemiG: 0x12302c, hemiI: 1.0, sunI: 1.5, top: 0x2f8f6a, rock: 0x1c3340, leaf: 0x1f9d7a, accent: 0x7dffd1, flowers: [0x7dffd1, 0xd8ff6a], decor: ['mushroom', 'pine', 'crystal'], cloud: 0x1d4a6b, part: { c: 0xd8ff6a, size: .45, vy: .25, add: true }, bloom: 1.0 },
  { name: 'Sa Mạc Hoàng Hôn', skyTop: 0x4a2a7a, skyMid: 0xf0715a, skyBot: 0xffc46b, fog: 0xf0a070, sunCol: 0xffd28a, sunLight: 0xffc890, hemiS: 0xffb89a, hemiG: 0x8a4a3a, top: 0xe9c57a, rock: 0xb5703f, leaf: 0x6a9a3a, accent: 0xff5a8a, flowers: [0xff5a8a, 0xffe27a], decor: ['cactus', 'rock', 'flower'], cloud: 0xffb9a0, part: { c: 0xffe0a0, size: .3, vy: .35 }, bloom: .6 },
  { name: 'Băng Giá', skyTop: 0x5aa0d8, skyMid: 0xb8e2f7, skyBot: 0xf2fbff, fog: 0xdff1fa, sunCol: 0xffffff, sunLight: 0xeaf6ff, hemiS: 0xeaf8ff, hemiG: 0x7aa8c8, top: 0xeaf8ff, rock: 0x8fc4e6, leaf: 0x3a8a8a, accent: 0x66d9ff, flowers: [0x66d9ff], decor: ['icicle', 'pine', 'rock'], cloud: 0xffffff, part: { c: 0xffffff, size: .28, vy: -1.3 }, bloom: .45 },
  { name: 'Vũ Trụ', night: true, skyTop: 0x02010f, skyMid: 0x2a1360, skyBot: 0x7a2d9e, fog: 0x2a1456, sunCol: 0xff9af0, sunLight: 0xd8b8ff, hemiS: 0x9a80ff, hemiG: 0x2a1456, hemiI: 1.1, sunI: 1.8, top: 0x5b4fd0, rock: 0x241c55, leaf: 0x8a6aff, accent: 0xff5fd2, flowers: [0xff5fd2, 0x5fe0ff], decor: ['crystal', 'lamp', 'rock'], cloud: 0x5a3fa0, part: { c: 0xff9af0, size: .4, vy: .4, add: true }, bloom: 1.1 },
  { name: 'Cầu Vồng Thiên Hà', rainbow: true, skyTop: 0x2a2a8f, skyMid: 0xff7ac8, skyBot: 0xffe27a, fog: 0xf7a8d8, sunCol: 0xffffff, sunLight: 0xfff4ff, hemiS: 0xffe8ff, hemiG: 0x8a5aa8, top: 0xffffff, rock: 0x6a4aa8, leaf: 0xff9ad6, accent: 0xffffff, flowers: [0xff5f9a, 0x5fe0ff, 0xffe35f], decor: ['crystal', 'flower', 'lamp'], cloud: 0xfff0fa, part: { c: 0xffffff, size: .4, vy: .5, add: true }, bloom: .9 },
];
const LAST = themes.length - 1;

/* ---------------------------------------------------------------------
   THIẾT KẾ TỪNG MÀN: mỗi màn một kiểu chơi khác nhau
   --------------------------------------------------------------------- */
const DESIGN = [
  { tag: 'Chạy thẳng', goal: 'Đến cổng sáng ở cuối đường!',
    gen: { mode: 'line', seed: 11, n: 9, cp: 4, s0: 4.2, s1: 5.6, g0: 1.8, g1: 3, climb: .15, maxY: 3, move: 0, crumble: 0, spread: 3 } },
  { tag: 'Dung nham dâng', goal: 'Dung nham đang dâng! Leo lên thật nhanh!', lava: .6,
    gen: { mode: 'line', seed: 23, n: 12, cp: 4, s0: 3.8, s1: 5, g0: 2, g1: 3, climb: .8, minDy: .6, maxY: 18, move: 0, crumble: .15, spread: 4 } },
  { tag: 'Tháp xoắn ốc', goal: 'Leo tháp xoắn ốc lên tận đỉnh!',
    gen: { mode: 'spiral', seed: 37, n: 26, cp: 8, s0: 3.4, s1: 4.2, R: 9.5, step: .65, dy: 1.15, crumble: .12 } },
  { tag: 'Thắp lồng đèn', goal: 'Thắp 3 lồng đèn (sao) ở 3 đảo xa rồi quay về cổng sáng!',
    gen: { mode: 'hub', seed: 41 } },
  { tag: 'Cánh quay', goal: 'Nhảy qua các thanh quay để đến cổng!',
    gen: { mode: 'line', seed: 53, n: 11, cp: 4, s0: 5.5, s1: 7, g0: 2.4, g1: 3.4, climb: .2, maxY: 4, move: 0, crumble: 0, spread: 4, spin: .7 } },
  { tag: 'Trượt băng', goal: 'Sàn băng rất trơn! Giữ thăng bằng nhé!',
    gen: { mode: 'line', seed: 67, n: 13, cp: 5, s0: 4.6, s1: 6, g0: 2.2, g1: 3.2, climb: .25, maxY: 5, move: 0, crumble: .2, spread: 6, zig: 3.2, ice: true } },
  { tag: 'Trọng lực thấp', goal: 'Trọng lực thấp! Đứng lên bệ nảy màu hồng để bay thật cao!', grav: 9, jump: 8.2,
    gen: { mode: 'line', seed: 79, n: 12, cp: 4, s0: 3.6, s1: 5, g0: 4, g1: 6.5, climb: 0, padClimb: .35, maxY: 60, move: .15, crumble: 0, spread: 8 } },
  { tag: 'Nhấp nháy', goal: 'Bục nhấp nháy! Nhảy đúng nhịp nhé!',
    gen: { mode: 'line', seed: 97, n: 16, cp: 5, s0: 3.4, s1: 4.6, g0: 2.4, g1: 3.4, climb: .3, maxY: 6, move: .2, crumble: 0, spread: 6, blink: .75 } },
];
themes.forEach((t, i) => Object.assign(t, DESIGN[i]));

// mặt dung nham (màn 2)
const lavaMat = new THREE.ShaderMaterial({
  fog: false,
  uniforms: { t: { value: 0 }, c: { value: new THREE.Vector2() }, fogc: { value: new THREE.Color() } },
  vertexShader: `varying vec2 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `varying vec2 vW;uniform float t;uniform vec2 c;uniform vec3 fogc;
  void main(){
    float n=(sin(vW.x*.35+t*.7)+sin(vW.y*.3-t*.5)+sin((vW.x+vW.y)*.22+t*.4)+sin(length(vW)*.5-t))/4.;
    vec3 col=mix(vec3(.5,.04,0.),vec3(1.6,.6,.1),smoothstep(-.3,.8,n));
    col=mix(col,fogc,smoothstep(70.,300.,length(vW-c)));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), lavaMat);
lavaMesh.rotation.x = -Math.PI / 2; lavaMesh.frustumCulled = false; lavaMesh.visible = false; scene.add(lavaMesh);

let rules = {}, need = 0, lavaY = -99, hvx = 0, hvz = 0, kbx = 0, kbz = 0, slip = false, hitCd = 0, spinners = [], maxIdx = 0, lockMsgCd = 0, grav = 23, jumpV = 10.9;

/* ---------------------------------------------------------------------
   TRẠNG THÁI + LƯU TIẾN TRÌNH
   --------------------------------------------------------------------- */
let save = { unlocked: 0, best: {} };
try { const s = JSON.parse(localStorage.getItem('skybound.v2')); if (s && typeof s.unlocked === 'number') save = s; } catch { }
const persist = () => { try { localStorage.setItem('skybound.v2', JSON.stringify(save)); } catch { } };

let level = 0, world = new THREE.Group(), platforms = [], starObjs = [], flags = [], clouds = [], islands = [], portal = null;
let checkpoint = 0, stars = 0, elapsed = 0, playing = false, vertical = 0, grounded = false, ground = null;
let toastTime = 0, finishLock = false, mode = 'start', coyote = 0, jumpBuf = 0, sq = 1, focusY = 0, time = 0, orbitCenter = new THREE.Vector3(), startZ = 0, goalZ = -50;
scene.add(world);
const keys = {};

const hudName = $('levelName'), timer = $('timer'), overlay = $('overlay'), menuTitle = $('menuTitle'), menuText = $('menuText'),
  levelsEl = $('levels'), primary = $('primary'), secondary = $('secondary'), toastEl = $('toast'), bar = $('bar'),
  starEls = [...document.querySelectorAll('#stars .st')];

function notify(s, d = 2.2) { toastEl.textContent = s; toastEl.classList.add('show'); toastTime = d; }
function setStars(n) { starEls.forEach((e, i) => e.classList.toggle('on', i < n)); }

/* ---------------------------------------------------------------------
   ÂM THANH (WebAudio, không cần file)
   --------------------------------------------------------------------- */
let actx = null, muted = false;
function initAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (actx && actx.state === 'suspended') actx.resume(); }
function tone(f1, f2, dur, type = 'sine', vol = .07, delay = 0) {
  if (muted || !actx) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(f2, 20), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
}
const sfx = {
  jump: () => tone(320, 680, .16, 'square', .035),
  land: () => tone(170, 60, .12, 'sine', .08),
  star: () => { tone(880, 1320, .18, 'triangle', .08); tone(1320, 1980, .25, 'triangle', .07, .09); },
  check: () => { tone(520, 780, .15, 'triangle', .07); tone(780, 1040, .2, 'triangle', .07, .1); },
  fall: () => tone(400, 60, .5, 'sawtooth', .05),
  crumble: () => tone(120, 50, .25, 'sawtooth', .03),
  pad: () => { tone(250, 900, .4, 'sine', .08); tone(500, 1500, .3, 'triangle', .05, .05); },
  hit: () => tone(220, 70, .22, 'square', .06),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, .35, 'triangle', .08, i * .12)),
};

/* ---------------------------------------------------------------------
   HẠT (hiệu ứng nổ / bụi) - InstancedMesh
   --------------------------------------------------------------------- */
const PN = 400, pMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), PN);
pMesh.frustumCulled = false; scene.add(pMesh);
const P = Array.from({ length: PN }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: .2, g: 8 }));
const dummy = new THREE.Object3D(), tmpC = new THREE.Color();
for (let i = 0; i < PN; i++) { pMesh.setColorAt(i, tmpC.set(0xffffff)); dummy.scale.setScalar(0); dummy.updateMatrix(); pMesh.setMatrixAt(i, dummy.matrix); }
let pCursor = 0;
function burst(x, y, z, color, n = 12, speed = 4, size = .22, up = 2, grav = 9) {
  for (let k = 0; k < n; k++) {
    const idx = pCursor++ % PN, p = P[idx], a = Math.random() * TAU, s = speed * (.4 + Math.random() * .8);
    p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = up * (.3 + Math.random());
    p.life = p.max = .45 + Math.random() * .5; p.size = size * (.6 + Math.random() * .8); p.g = grav;
    pMesh.setColorAt(idx, tmpC.set(Array.isArray(color) ? color[Math.random() * color.length | 0] : color));
  }
  pMesh.instanceColor.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    const p = P[i];
    if (p.life > 0) {
      p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.life * 6, p.life * 4, 0);
      dummy.scale.setScalar(Math.max(p.size * (p.life / p.max), 0.0001));
    } else dummy.scale.setScalar(0);
    dummy.updateMatrix(); pMesh.setMatrixAt(i, dummy.matrix);
  }
  pMesh.instanceMatrix.needsUpdate = true;
}

/* ---------------------------------------------------------------------
   HẠT MÔI TRƯỜNG (đom đóm, tàn lửa, tuyết, phấn hoa...)
   --------------------------------------------------------------------- */
function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const AP = 320, RX = 30, RY = 12, RZ = 45, apPos = new Float32Array(AP * 3), apSeed = new Float32Array(AP);
for (let i = 0; i < AP; i++) { apPos.set([(Math.random() * 2 - 1) * RX, (Math.random() * 2 - 1) * RY, (Math.random() * 2 - 1) * RZ], i * 3); apSeed[i] = Math.random(); }
const apGeo = new THREE.BufferGeometry(); apGeo.setAttribute('position', new THREE.BufferAttribute(apPos, 3));
const apMat = new THREE.PointsMaterial({ map: softTex(), size: .3, transparent: true, depthWrite: false, opacity: .85 });
const ambient = new THREE.Points(apGeo, apMat); ambient.frustumCulled = false; scene.add(ambient);
let apVy = .5;
function updateAmbient(dt) {
  const hx = hero.position.x, hy = hero.position.y + 4, hz = hero.position.z;
  for (let i = 0; i < AP; i++) {
    const o = i * 3;
    apPos[o + 1] += apVy * dt * (.6 + apSeed[i] * .8);
    apPos[o] += Math.sin(time * .6 + apSeed[i] * 6.3) * .5 * dt;
    let dx = apPos[o] - hx, dy = apPos[o + 1] - hy, dz = apPos[o + 2] - hz;
    if (dx > RX) apPos[o] -= 2 * RX; else if (dx < -RX) apPos[o] += 2 * RX;
    if (dy > RY) apPos[o + 1] -= 2 * RY; else if (dy < -RY) apPos[o + 1] += 2 * RY;
    if (dz > RZ) apPos[o + 2] -= 2 * RZ; else if (dz < -RZ) apPos[o + 2] += 2 * RZ;
  }
  apGeo.attributes.position.needsUpdate = true;
}

/* ---------------------------------------------------------------------
   NHÂN VẬT
   --------------------------------------------------------------------- */
const hero = new THREE.Group(); scene.add(hero);
const body = new THREE.Group(); hero.add(body);
const skin = M(0xffd9c7, { r: .72 }), hair = M(0x25204f, { r: .42, m: .04 }), hairHi = M(0x5144a0, { r: .38, e: 0x21165c, ei: .12 });
const jacket = M(0x7657d9, { r: .48 }), jacketDark = M(0x392c82, { r: .55 }), trim = M(0x8ff6ff, { e: 0x37dfff, ei: .55, r: .35 });
const white = M(0xffffff, { r: .28 }), eye = M(0x20234f, { r: .2 }), iris = M(0x39d9ff, { e: 0x18aaff, ei: .6, r: .18 });
const pants = M(0x242c59, { r: .7 }), boot = M(0xf2f1ff, { r: .38 }), gold = M(0xffd56a, { e: 0xffa52e, ei: .3, r: .35 });
// Thân hoodie và cổ áo
put(body, geo.caps, jacket, 0, 1.03, 0, [.92, 1.08, .78]);
put(body, geo.box, jacketDark, 0, 1.15, -.32, [.13, .62, .12]);
put(body, geo.scarf, trim, 0, 1.53, -.015, [1.08, .9, 1], true, [Math.PI / 2, 0, 0]);
put(body, geo.sph, skin, 0, 1.93, 0, [.39, .42, .37]);
// Tóc anime: khối tóc sau, mái và các lọn nhọn đặc trưng
put(body, geo.sph, hair, 0, 2.13, .08, [.46, .43, .43]);
put(body, geo.sph, hair, 0, 2.27, -.02, [.44, .31, .4]);
for (const [x,y,z,sx,sy,sz,rz] of [
  [-.32,2.17,-.19,.18,.35,.18,-.48],[-.16,2.29,-.25,.17,.38,.16,-.18],[.02,2.31,-.24,.17,.4,.16,.08],[.2,2.23,-.2,.18,.34,.17,.38],[.34,2.12,-.1,.15,.29,.16,.65],[-.38,2.02,-.08,.13,.25,.14,-.55],[.38,2.02,-.06,.13,.25,.14,.55]
]) put(body, geo.cone, hairHi, x,y,z,[sx,sy,sz],true,[0,0,rz]);
// Mắt lớn kiểu anime, highlight và lông mày
for (const side of [-1,1]) {
  put(body, geo.sph, white, side*.155,1.94,-.333,[.12,.145,.055]);
  put(body, geo.sph, iris, side*.155,1.94,-.383,[.073,.105,.035]);
  put(body, geo.sph, eye, side*.155,1.925,-.412,[.038,.073,.02]);
  put(body, geo.sph, white, side*.13,1.99,-.431,[.026,.03,.012],false);
  put(body, geo.box, hair, side*.155,2.105,-.34,[.22,.045,.06],true,[0,0,side*.12]);
}
put(body, geo.sph, M(0xf18b9e), 0,1.82,-.365,[.045,.025,.018],false);
// Huy hiệu ngôi sao trước áo
put(body, geo.octa, gold, .19,1.2,-.34,[.105,.12,.06],true,[0,0,.2]);
const tail = new THREE.Group(); tail.position.set(0,1.48,.34); body.add(tail);
put(tail, geo.box, jacketDark, 0,-.25,0,[.28,.55,.08],true,[.22,0,-.15]);
const arms = [], legs = [];
for (const side of [-1,1]) {
  const arm = new THREE.Group(); arm.position.set(side*.43,1.38,0); body.add(arm);
  put(arm, geo.caps, jacket, 0,-.29,0,[.42,.58,.42]);
  put(arm, geo.sph, skin, 0,-.62,-.015,[.14,.14,.14]);
  put(arm, geo.scarf, trim, 0,-.49,0,[.48,.48,.48],true,[Math.PI/2,0,0]); arms.push(arm);
  const leg = new THREE.Group(); leg.position.set(side*.2,.65,0); body.add(leg);
  put(leg, geo.caps, pants, 0,-.28,0,[.43,.53,.43]);
  put(leg, geo.box, boot, 0,-.56,-.08,[.34,.17,.48]);
  put(leg, geo.box, trim, 0,-.49,-.28,[.26,.035,.025],false); legs.push(leg);
}
const shadowDisc = new THREE.Mesh(geo.disc, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false }));
shadowDisc.rotation.x = -Math.PI / 2; scene.add(shadowDisc);

function animateHero(dt, moving) {
  const k = 1 - Math.exp(-18 * dt);
  let a0, a1, l0, l1;
  if (!grounded) { a0 = a1 = 2.5; l0 = .7; l1 = -.5; }
  else { const st = moving ? Math.sin(time * 14) * .75 : 0; a0 = st; a1 = -st; l0 = -st; l1 = st; }
  arms[0].rotation.x = lerp(arms[0].rotation.x, a0, k); arms[1].rotation.x = lerp(arms[1].rotation.x, a1, k);
  legs[0].rotation.x = lerp(legs[0].rotation.x, l0, k); legs[1].rotation.x = lerp(legs[1].rotation.x, l1, k);
  tail.rotation.x = .35 + Math.sin(time * 10) * (moving ? .35 : .1) + (grounded ? 0 : .6);
  sq = lerp(sq, 1, 1 - Math.exp(-10 * dt));
  const w = 1 / Math.sqrt(sq); body.scale.set(w, sq, w);
}

/* ---------------------------------------------------------------------
   TRANG TRÍ (cây, nấm, pha lê, xương rồng...)
   --------------------------------------------------------------------- */
const D = {
  tree(d, t) { put(d, geo.cyl, M(0x7a5a45), 0, .55, 0, [.15, 1.1, .15]); const m = M(t.leaf); put(d, geo.sph, m, 0, 1.55, 0, [.75, .7, .75]); put(d, geo.sph, m, .45, 1.2, .1, [.5, .5, .5]); put(d, geo.sph, m, -.4, 1.3, -.2, [.5, .5, .5]); },
  pine(d, t) { put(d, geo.cyl, M(0x6b4a3a), 0, .4, 0, [.13, .8, .13]); [[1.1, .9, 1.2], [1.7, .68, 1.1], [2.2, .46, 1]].forEach(([y, r, h]) => put(d, geo.cone, M(t.leaf, { f: true }), 0, y, 0, [r, h, r])); },
  crystal(d, t) { const m = M(t.accent, { e: t.accent, ei: .9, r: .2, f: true }); [[0, .7, 0, .28, .9, 0], [.42, .45, .1, .2, .55, .35], [-.36, .4, -.1, .18, .5, -.3]].forEach(([x, y, z, r, h, tl]) => put(d, geo.octa, m, x, y, z, [r, h, r], true, [0, 0, tl])); },
  mushroom(d, t) { put(d, geo.cyl, M(0xf3e8d0), 0, .3, 0, [.13, .6, .13]); const cap = t.night ? M(t.accent, { e: t.accent, ei: 1.1, r: .4 }) : M(0xe8484f); put(d, geo.hemi, cap, 0, .6, 0, [.6, .42, .6]); [[.25, .85, .1], [-.2, .9, -.15], [.05, .98, .22]].forEach(([x, y, z]) => put(d, geo.sph, white, x, y, z, [.07, .05, .07], false)); },
  cactus(d) { const m = M(0x4aa35a, { r: .7 }); put(d, geo.cyl, m, 0, .7, 0, [.22, 1.4, .22]); put(d, geo.sph, m, 0, 1.4, 0, [.22, .22, .22]); put(d, geo.cyl, m, .38, .85, 0, [.13, .5, .13]); put(d, geo.cyl, m, .24, .62, 0, [.13, .3, .13], true, [0, 0, Math.PI / 2]); put(d, geo.cyl, m, -.36, 1, 0, [.12, .45, .12]); },
  rock(d, t) { put(d, geo.dodeca, M(new THREE.Color(t.rock).lerp(new THREE.Color(0xffffff), .2).getHex(), { f: true }), 0, .2, 0, [.5, .35, .45]); put(d, geo.dodeca, M(t.rock, { f: true }), .5, .12, .2, [.25, .2, .25]); },
  flower(d, t, R) { for (let i = 0; i < 3; i++) { const x = (R() - .5) * .9, z = (R() - .5) * .9; put(d, geo.cyl, M(0x3f9a4a), x, .15, z, [.025, .3, .025], false); put(d, geo.sph, M(t.flowers[R() * t.flowers.length | 0], { e: t.night ? t.accent : 0, ei: t.night ? .5 : 0 }), x, .34, z, [.12, .1, .12], false); } },
  icicle(d, t) { const m = M(0xcdf1ff, { e: t.accent, ei: .35, r: .15, f: true }); [[0, .65, 0, .3, 1.3], [.4, .4, .1, .2, .8], [-.35, .35, -.1, .17, .7]].forEach(([x, y, z, r, h]) => put(d, geo.cone6, m, x, y, z, [r, h, r])); },
  lava(d) { put(d, geo.dodeca, M(0x2a1f2c, { e: 0xff4a10, ei: .7, f: true }), 0, .25, 0, [.5, .4, .5]); put(d, geo.dodeca, M(0x1c1420, { e: 0xff6a20, ei: .4, f: true }), .45, .15, .2, [.25, .22, .25]); },
  lamp(d, t) { put(d, geo.cyl, M(0x555a7a), 0, .45, 0, [.04, .9, .04]); put(d, geo.sph, M(t.accent, { e: t.accent, ei: 1.8 }), 0, 1, 0, [.18, .18, .18], false); },
};
function addDecor(g, p, t, R, count) {
  if (!t.decor.length) return;
  for (let k = 0; k < count; k++) {
    const side = R() < .5 ? -1 : 1; let x, z;
    if (R() < .5) { x = side * (p.w / 2 - .55); z = (R() * 2 - 1) * (p.d / 2 - .6); } else { z = side * (p.d / 2 - .55); x = (R() * 2 - 1) * (p.w / 2 - .6); }
    const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = R() * TAU; d.scale.setScalar(.75 + R() * .6); g.add(d);
    D[t.decor[R() * t.decor.length | 0]](d, t, R);
  }
}

/* ---------------------------------------------------------------------
   SINH MÀN CHƠI
   --------------------------------------------------------------------- */
function genLevel(c) {
  if (c.mode === 'spiral') return genSpiral(c);
  if (c.mode === 'hub') return genHub(c);
  const r = rng(c.seed), L = [{ x: 0, z: 0, y: 0, w: 9, d: 8, type: 'static', start: true }];
  let prev = L[0];
  for (let i = 1; i <= c.n; i++) {
    const last = i === c.n, isCp = !last && i % c.cp === 0;
    let w = c.s0 + r() * (c.s1 - c.s0), d = c.s0 + r() * (c.s1 - c.s0);
    if (last) { w = 9; d = 8; } else if (isCp) { w = Math.max(w, 5.5); d = Math.max(d, 5.5); }
    let dy = 0; const q = r();
    if (c.padClimb && prev.type === 'static' && !prev.last && q < c.padClimb) { dy = 4 + r() * 4; prev.pad = true; }
    else if (q < c.climb) dy = (c.minDy || .5) + r();
    else if (q > .8) dy = -(.4 + r() * 1.2);
    const y = clamp(prev.y + dy, 0, c.maxY); dy = y - prev.y;
    let type = 'static';
    if (!last && !isCp && i > 1) {
      const q2 = r();
      if (q2 < c.move) type = 'moving';
      else if (q2 < c.move + c.crumble) type = 'crumble';
      else if (q2 < c.move + c.crumble + (c.blink || 0)) type = 'blink';
    }
    let gap = c.g0 + r() * (c.g1 - c.g0); if (dy > 0 && !prev.pad) gap -= .5 * dy;
    if (type === 'moving' || prev.type === 'moving') gap = Math.min(gap, 2.6);
    gap = Math.max(1.6, gap);
    const z = prev.z - prev.d / 2 - gap - d / 2;
    let lim = (prev.w + w) / 2 + 1.2; if (type === 'moving' || prev.type === 'moving') lim = (prev.w + w) / 2 - .5;
    let x = prev.x + (r() * 2 - 1) * lim;
    if (c.zig) x = (i % 2 ? 1 : -1) * c.zig * (.6 + r() * .5);
    x = clamp(x, -c.spread, c.spread);
    const p = { x, z, y, w, d, type, cp: isCp, last };
    if (type === 'moving') { p.amp = 1.2 + r() * .8; p.speed = .8 + r() * .7; p.phase = r() * TAU; }
    if (type === 'blink') p.phase = i * .9;
    if (c.ice && !isCp && !last) p.ice = true;
    if (c.spin && type === 'static' && !isCp && !last && r() < c.spin) p.spin = (1.3 + r() * .9) * (r() < .5 ? -1 : 1);
    L.push(p); prev = p;
  }
  return L;
}

// tháp xoắn ốc đi lên
function genSpiral(c) {
  const r = rng(c.seed), L = [{ x: 0, z: 0, y: 0, w: 5, d: 5, type: 'static', start: true }];
  for (let i = 1; i <= c.n; i++) {
    const last = i === c.n, isCp = !last && i % c.cp === 0, a = (i + (last ? .5 : 0)) * c.step;
    let w = c.s0 + r() * (c.s1 - c.s0), d = c.s0 + r() * (c.s1 - c.s0);
    if (last) { w = 8; d = 8; } else if (isCp) { w = Math.max(w, 5.2); d = Math.max(d, 5.2); }
    const y = L[i - 1].y + c.dy * (.75 + r() * .5);
    const type = !isCp && !last && r() < c.crumble ? 'crumble' : 'static';
    L.push({ x: -c.R + c.R * Math.cos(a), z: -c.R * Math.sin(a), y, w, d, type, cp: isCp, last });
  }
  return L;
}

// đảo trung tâm + 3 nhánh dẫn tới 3 đảo xa, mỗi nhánh một thử thách
function genHub(c) {
  const r = rng(c.seed), L = [{ x: 0, z: 0, y: 0, w: 12, d: 12, type: 'static', start: true, goal: true }], starAt = [];
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + k * TAU / 3, dx = Math.cos(a), dz = Math.sin(a);
    for (let j = 0; j < 5; j++) {
      const out = j === 4, rad = out ? 37.2 : 10.5 + j * 6.3, y = k === 2 ? (out ? 4.5 : (j + 1) * .9) : 0;
      let type = 'static'; if (!out && (j === 1 || j === 2)) type = k === 0 ? 'moving' : k === 1 ? 'crumble' : 'static';
      const w = out ? 7 : 3.6, p = { x: dx * rad, z: dz * rad, y, w, d: w, type };
      if (type === 'moving') { p.amp = 1.4; p.speed = .9 + k * .2; p.phase = r() * TAU; }
      if (out) starAt.push(L.length);
      L.push(p);
    }
  }
  L.starAt = starAt; return L;
}

function applyTheme(t) {
  const u = skyMat.uniforms;
  u.top.value.set(t.skyTop); u.mid.value.set(t.skyMid); u.bot.value.set(t.skyBot); u.sunCol.value.set(t.sunCol);
  scene.fog = new THREE.Fog(t.fog, 45, 150); scene.background = new THREE.Color(t.fog);
  hemi.color.set(t.hemiS); hemi.groundColor.set(t.hemiG); hemi.intensity = t.hemiI ?? 1.5;
  sun.color.set(t.sunLight); sun.intensity = t.sunI ?? 2.6;
  rim.color.set(t.accent === 0xffffff ? 0xffc8f0 : t.accent); rim.intensity = t.night ? 1.6 : .7;
  starsPts.visible = !!t.night;
  apMat.color.set(t.part.c); apMat.size = t.part.size;
  apMat.blending = t.part.add ? THREE.AdditiveBlending : THREE.NormalBlending; apMat.needsUpdate = true; apVy = t.part.vy;
  if (bloom) bloom.strength = t.bloom;
}

function makeCloud(c, R) {
  const g = new THREE.Group(), m = M(c, { r: 1, e: c, ei: .22 }), n = 4 + (R() * 4 | 0);
  for (let i = 0; i < n; i++) { const r = 1.6 + R() * 2.4; put(g, geo.sph, m, (i - n / 2) * 2.2 + R() * 1.5, R() * 1.2, (R() - .5) * 3, [r * 1.3, r * .7, r], false); }
  g.scale.setScalar(1.3 + R() * 1.6); return g;
}

function makePlatform(p, idx, t, R) {
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); world.add(g);
  let top = t.rainbow ? new THREE.Color().setHSL((idx * .11) % 1, .65, .62) : new THREE.Color(t.top), rock = new THREE.Color(t.rock);
  if (p.type === 'crumble') { top = top.clone().lerp(new THREE.Color(0xa07c58), .6); rock = rock.clone().lerp(new THREE.Color(0xc09a6c), .35); }
  if (p.ice) top = top.clone().lerp(new THREE.Color(0xbfe9ff), .6);
  const under = top.clone().lerp(rock, .55);
  put(g, geo.box, M(top.getHex(), p.ice ? { r: .08, m: .1, e: 0x4aa8d8, ei: .3 } : { r: .7 }), 0, -.16, 0, [p.w, .32, p.d]);
  put(g, geo.box, M(under.getHex()), 0, -.4, 0, [p.w + .1, .16, p.d + .1]);
  put(g, geo.box, M(rock.getHex()), 0, -.78, 0, [p.w - .25, .6, p.d - .25]);
  const h = 2.3 + R() * 1.3, rr = Math.min(p.w, p.d) * .4;
  put(g, geo.cone6, M(rock.getHex(), { f: true }), 0, -1.05 - h / 2, 0, [rr, h, rr], true, [Math.PI, 0, 0]);
  for (let k = 0; k < 3; k++) { const hh = .8 + R() * 1.1, r2 = .25 + R() * .3; put(g, geo.cone6, M(rock.getHex(), { f: true }), (R() - .5) * p.w * .6, -1.05 - hh / 2, (R() - .5) * p.d * .6, [r2, hh, r2], true, [Math.PI, 0, 0]); }
  const acc = t.accent === 0xffffff ? 0xff5fd2 : t.accent;
  if (p.type === 'moving' || p.type === 'blink') put(g, geo.box, M(acc, { e: acc, ei: 1.2 }), 0, -.5, 0, [p.w + .22, .09, p.d + .22], false);
  if (p.type === 'crumble') put(g, geo.box, M(0xffb870, { e: 0xff8a30, ei: .35 }), 0, -.3, 0, [p.w * .55, .05, p.d * .55], false);
  if (p.pad) { put(g, geo.cyl, M(0xff5fd2, { e: 0xff5fd2, ei: 1.8 }), 0, .06, 0, [1.2, .12, 1.2], false); put(g, geo.cyl, M(0xffffff, { e: 0xffffff, ei: 1.3 }), 0, .14, 0, [.65, .06, .65], false); }
  const o = { mesh: g, idx, x: p.x, z: p.z, y: p.y, w: p.w, d: p.d, type: p.type, baseX: p.x, amp: p.amp, speed: p.speed, phase: p.phase, state: 'idle', timer: 0, fallV: 0, off: 0, solid: true, pop: 0, cp: p.cp, last: p.last, ice: p.ice, pad: p.pad, goal: p.goal };
  platforms.push(o);
  if (p.spin) {
    const len = Math.min(p.w, p.d) * .95, bar = new THREE.Group(); bar.position.y = .55; g.add(bar);
    put(bar, geo.box, M(acc, { e: acc, ei: .4 }), 0, 0, 0, [len, .5, .34]);
    put(bar, geo.box, M(0x2a2238), 0, 0, 0, [len * .45, .52, .36]);
    put(g, geo.cyl, M(0x2a2238), 0, .3, 0, [.45, .6, .45]);
    spinners.push({ p: o, bar, ang: R() * TAU, speed: p.spin, len });
  }
  const big = p.start || p.last;
  if (p.type === 'static' && !p.spin && !p.pad && p.w >= 3.4 && p.d >= 3.4) addDecor(g, p, t, R, big ? 4 : p.cp ? 3 : 1 + (R() * 2 | 0));
  return o;
}

function makeStar(p, t) {
  const sh = new THREE.Shape(), n = 5;
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + Math.PI / 2, r = i % 2 ? .27 : .6; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2 }); g.center();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffb800, emissiveIntensity: 1.3, metalness: .4, roughness: .25 }));
  const grp = new THREE.Group(); grp.add(m); grp.position.set(p.x, p.y + 1.8, p.z); world.add(grp);
  starObjs.push({ mesh: grp, x: p.x, y: p.y + 1.8, z: p.z, got: false, ph: Math.random() * 6 });
}

function makeFlag(p, t) {
  const g = new THREE.Group(); g.position.set(p.x - p.w / 2 + .7, p.y, p.z - p.d / 2 + .7); world.add(g);
  put(g, geo.cyl, M(0xf1f5ff, { m: .3 }), 0, 1.25, 0, [.06, 2.5, .06]); put(g, geo.sph, M(0xffd24a, { e: 0xffd24a, ei: .6 }), 0, 2.55, 0, [.12, .12, .12], false);
  const cloth = new THREE.Group(); cloth.position.set(.04, 2.15, 0); g.add(cloth);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8d2e6, emissive: 0x000000, roughness: .6 });
  const cm = put(cloth, geo.box, mat, .45, 0, 0, [.9, .55, .05]);
  flags.push({ cloth, mat, plat: p, color: t.accent === 0xffffff ? 0xff5fd2 : t.accent });
}

function makePortal(p, t) {
  const oz = p.goal ? -3.5 : -1, g = new THREE.Group(); g.position.set(p.x, p.y, p.z + oz); world.add(g);
  const acc = t.accent === 0xffffff ? 0xff7ad9 : t.accent, ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, .2, 16, 56), new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 1.6, roughness: .3 }));
  ring.position.y = 2.35; ring.castShadow = true; g.add(ring);
  const sw = new THREE.Mesh(new THREE.CircleGeometry(2.05, 48), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, col: { value: new THREE.Color(acc) } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float t;uniform vec3 col;void main(){vec2 p=vUv-.5;float r=length(p)*2.;float a=atan(p.y,p.x);float w=sin(a*5.+t*2.-r*9.)*.5+.5;float v=smoothstep(1.,.15,r)*(.3+.7*w);gl_FragColor=vec4(col*v*1.8,v*.85);}`,
  }));
  sw.position.y = 2.35; g.add(sw);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 70, 24, 1, true), new THREE.MeshBasicMaterial({ color: acc, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 35; g.add(beam);
  const orbs = new THREE.Group(); orbs.position.y = 2.35; g.add(orbs);
  for (let i = 0; i < 7; i++) put(orbs, geo.octa, M(0xffffff, { e: acc, ei: 2 }), Math.cos(i / 7 * TAU) * 2.7, Math.sin(i / 7 * TAU) * 2.7, 0, [.14, .14, .14], false);
  const light = new THREE.PointLight(acc, 40, 16); light.position.set(0, 2.5, 1.5); g.add(light);
  portal = { g, sw, orbs, ring, beam, light, z: p.z + oz, x: p.x, plat: p };
}
function setPortalLock(v) {
  if (!portal) return;
  portal.sw.visible = !v; portal.beam.material.opacity = v ? .03 : .1; portal.light.intensity = v ? 2 : 40; portal.ring.material.emissiveIntensity = v ? .2 : 1.6;
}

function clearWorld() { scene.remove(world); world = new THREE.Group(); scene.add(world); platforms = []; starObjs = []; flags = []; clouds = []; islands = []; portal = null; spinners = []; }

function buildLevel(i) {
  clearWorld(); level = i;
  const t = themes[i], R = rng(t.gen.seed * 13 + 7), data = genLevel(t.gen), hub = t.gen.mode === 'hub';
  rules = { lava: t.lava || 0 }; grav = t.grav || 23; jumpV = t.jump || 10.9; need = hub ? 3 : 0;
  applyTheme(t); lavaMat.uniforms.fogc.value.set(t.fog); lavaMesh.visible = !!rules.lava;
  data.forEach((p, j) => makePlatform(p, j, t, R));
  const last = hub ? platforms[0] : platforms[platforms.length - 1];

  // sao: 3 viên (ở màn thắp đèn là 3 lồng đèn trên 3 đảo xa)
  const sa = data.starAt || (() => {
    const used = new Set();
    return [.28, .55, .82].map(f => { let j = Math.round(platforms.length * f); while ((platforms[j].type !== 'static' || platforms[j].last || used.has(j)) && j > 1) j--; used.add(j); return j; });
  })();
  sa.forEach(j => makeStar(platforms[j], t));
  platforms.filter(p => p.cp).forEach(p => makeFlag(p, t));
  makePortal(last, t); if (need) setPortalLock(true);

  // biển mây phía dưới + mây cao + đảo xa
  const zs = platforms.map(p => p.z), zMax = Math.max(...zs), zMin = Math.min(...zs), yMax = Math.max(...platforms.map(p => p.y)), len = zMax - zMin;
  for (let k = 0; k < 36; k++) { const c = makeCloud(t.cloud, R); c.position.set((R() * 2 - 1) * 80, -12 - R() * 16, zMax + 40 - R() * (len + 110)); c.userData.v = .3 + R() * .9; world.add(c); clouds.push(c); }
  for (let k = 0; k < 10; k++) { const c = makeCloud(t.cloud, R); c.position.set((R() < .5 ? -1 : 1) * (35 + R() * 50), 14 + yMax * .5 + R() * 22, zMax + 20 - R() * (len + 80)); c.userData.v = .5 + R() * 1; world.add(c); clouds.push(c); }
  for (let k = 0; k < 14; k++) {
    const s = 2 + R() * 4, g = new THREE.Group(), side = R() < .5 ? -1 : 1, topC = t.rainbow ? new THREE.Color().setHSL(R(), .6, .62).getHex() : t.top;
    put(g, geo.cyl, M(topC), 0, 0, 0, [s, .4, s], false); put(g, geo.cone6, M(t.rock, { f: true }), 0, -s * .65, 0, [s * .95, s * 1.3, s * .95], false, [Math.PI, 0, 0]);
    if (t.decor.length) { const d = new THREE.Group(); d.position.y = .2; d.scale.setScalar(s * .45); g.add(d); D[t.decor[0]](d, t, R); }
    g.position.set(side * (40 + R() * 45), -2 + yMax * .4 + R() * 24, zMax + 10 - R() * (len + 60)); g.userData = { y: g.position.y, ph: R() * TAU }; world.add(g); islands.push(g);
  }

  checkpoint = 0; stars = 0; elapsed = 0; finishLock = false; maxIdx = 0; hitCd = 0; lockMsgCd = 0;
  hudName.textContent = `Màn ${i + 1}: ${t.name}`; timer.textContent = '0.0'; setStars(0); bar.style.transform = 'scaleX(0)';
  if (t.gen.mode === 'spiral') orbitCenter.set(-t.gen.R, 4, 0); else if (hub) orbitCenter.set(0, 0, 0);
  else { const c = platforms[Math.min(3, platforms.length - 1)]; orbitCenter.set(c.x, c.y, c.z); }
  respawn(true);
}

function respawn(silent) {
  const p = platforms[checkpoint];
  hero.position.set(p.x, p.y, p.z + (checkpoint === 0 ? 1 : 0)); vertical = 0; grounded = true; ground = p; focusY = p.y; hero.rotation.y = 0;
  hvx = hvz = kbx = kbz = 0; slip = !!p.ice; if (rules.lava) lavaY = p.y - 8;
  if (!silent) burst(hero.position.x, hero.position.y + 1, hero.position.z, [0xffffff, 0x9bdcf5], 14, 3, .2, 4);
}

/* ---------------------------------------------------------------------
   MENU
   --------------------------------------------------------------------- */
function renderLevels() {
  levelsEl.innerHTML = '';
  themes.forEach((t, i) => {
    const b = document.createElement('button'), best = save.best[i], locked = i > save.unlocked;
    b.className = 'card' + (i === level ? ' selected' : ''); b.disabled = locked;
    b.style.setProperty('--a', hex(t.skyTop)); b.style.setProperty('--b', hex(t.skyBot));
    b.innerHTML = `<span class="num">${i + 1}</span><span class="nm">${t.name}</span><span class="tag">${t.tag}</span><span class="meta">${locked ? '🔒 Chưa mở' : best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) + ' ' + best.time.toFixed(1) + 's' : '☆☆☆'}</span>`;
    b.onclick = () => selectLevel(i);
    levelsEl.appendChild(b);
  });
}
function openMenu(o) {
  playing = false; overlay.classList.remove('hidden');
  menuTitle.innerHTML = o.title; menuText.textContent = o.text; primary.textContent = o.button;
  secondary.classList.toggle('hidden', mode !== 'resume'); renderLevels();
}
const MAIN_TITLE = 'GACHA<br><em>ANIME PARKOUR</em>';
function selectLevel(i) {
  level = i; mode = 'start'; buildLevel(i);
  openMenu({ title: MAIN_TITLE, text: `Màn ${i + 1}: ${themes[i].name}. ${themes[i].goal} Nhặt đủ 3 sao để đạt điểm tối đa.`, button: 'Chơi màn này ▶' });
}
function start() { initAudio(); buildLevel(level); overlay.classList.add('hidden'); playing = true; notify(themes[level].goal, 4); primary.blur(); }
function resume() { initAudio(); overlay.classList.add('hidden'); playing = true; primary.blur(); }
primary.onclick = () => mode === 'resume' ? resume() : start();
secondary.onclick = () => start();

/* ---------------------------------------------------------------------
   INPUT
   --------------------------------------------------------------------- */
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && playing) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) jumpBuf = .14;
  if (e.code === 'KeyM') { muted = !muted; notify(muted ? 'Đã tắt âm' : 'Đã bật âm'); }
  if (e.code === 'KeyR' && playing) { respawn(); notify('Đã hồi sinh!'); }
  if (e.code === 'Enter' && !playing && !overlay.classList.contains('hidden')) primary.click();
  if (e.code === 'Escape') {
    if (playing) { mode = 'resume'; openMenu({ title: 'Tạm dừng', text: 'Chọn màn khác hoặc chơi tiếp.', button: 'Chơi tiếp ▶' }); }
    else if (mode === 'resume' && !overlay.classList.contains('hidden')) resume();
  }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ---------------------------------------------------------------------
   GAME UPDATE
   --------------------------------------------------------------------- */
const SPEED = 7.2, move = new THREE.Vector3();

function updatePlatforms(dt) {
  for (const s of spinners) { s.ang += s.speed * dt; s.bar.rotation.y = s.ang; }
  for (const p of platforms) {
    if (p.type === 'moving') {
      const nx = p.baseX + Math.sin(elapsed * p.speed + p.phase) * p.amp, dx = nx - p.x;
      p.x = nx; p.mesh.position.x = nx;
      if (ground === p && grounded) hero.position.x += dx;
    } else if (p.type === 'blink') {
      const ph = (elapsed + p.phase) % 3.2, on = ph < 2.1;
      p.solid = on; p.mesh.visible = on && !(ph > 1.55 && Math.sin(elapsed * 45) > 0);
    } else if (p.type === 'crumble') {
      if (p.state === 'shaking') {
        p.timer -= dt; p.mesh.position.x = p.x + (Math.random() - .5) * .12; p.mesh.position.z = p.z + (Math.random() - .5) * .12;
        if (p.timer <= 0) { p.state = 'falling'; p.solid = false; p.fallV = 0; p.mesh.position.x = p.x; p.mesh.position.z = p.z; burst(p.x, p.y, p.z, [0xc09a6c, 0xa07c58], 18, 3.5, .3, 2); }
      } else if (p.state === 'falling') {
        p.fallV += 30 * dt; p.off -= p.fallV * dt; p.mesh.position.y = p.y + p.off;
        if (p.off < -40) { p.state = 'gone'; p.timer = 2.8; p.mesh.visible = false; }
      } else if (p.state === 'gone') {
        p.timer -= dt;
        if (p.timer <= 0) { p.state = 'idle'; p.off = 0; p.mesh.position.set(p.x, p.y, p.z); p.mesh.visible = true; p.solid = true; p.pop = .35; }
      }
      if (p.pop > 0) { p.pop -= dt; p.mesh.scale.setScalar(.2 + .8 * (1 - clamp(p.pop / .35, 0, 1))); if (p.pop <= 0) p.mesh.scale.setScalar(1); }
    }
  }
}

function update(dt) {
  elapsed += dt; timer.textContent = elapsed.toFixed(1); hitCd -= dt; lockMsgCd -= dt;
  updatePlatforms(dt);

  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  move.set(ix, 0, iz); const moving = move.lengthSq() > 0; let tvx = 0, tvz = 0;
  if (moving) {
    move.normalize(); tvx = move.x * SPEED; tvz = move.z * SPEED;
    let d = Math.atan2(-move.x, -move.z) - hero.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); hero.rotation.y += d * Math.min(1, dt * 16);
  }
  // trên băng: quán tính, đổi hướng chậm
  const kk = slip ? 1 - Math.exp(-2.4 * dt) : 1;
  hvx = lerp(hvx, tvx, kk); hvz = lerp(hvz, tvz, kk);
  hero.position.x += (hvx + kbx) * dt; hero.position.z += (hvz + kbz) * dt;
  const kd = Math.exp(-5 * dt); kbx *= kd; kbz *= kd;

  coyote = grounded ? .1 : coyote - dt; jumpBuf -= dt;
  if (jumpBuf > 0 && coyote > 0) {
    vertical = jumpV; grounded = false; coyote = 0; jumpBuf = 0; ground = null; sq = 1.3; sfx.jump();
    burst(hero.position.x, hero.position.y + .1, hero.position.z, 0xffffff, 6, 2, .16, .8, 3);
  }
  vertical -= grav * dt;
  if (vertical > 0 && !keys.Space) vertical -= grav * .87 * dt; // nhả Space sớm = nhảy thấp
  const prevY = hero.position.y; hero.position.y += vertical * dt;

  let best = null, bestTop = -Infinity;
  for (const p of platforms) {
    if (!p.solid) continue; const top = p.y + p.off;
    if (Math.abs(hero.position.x - p.x) < p.w / 2 + .2 && Math.abs(hero.position.z - p.z) < p.d / 2 + .2 && vertical <= 0 && prevY >= top - .15 && hero.position.y <= top && top > bestTop) { best = p; bestTop = top; }
  }
  const was = grounded, impact = vertical;
  if (best) {
    hero.position.y = bestTop; vertical = 0; grounded = true; ground = best; slip = !!best.ice;
    if (!was && impact < -jumpV * .55) { sq = .72; sfx.land(); burst(hero.position.x, hero.position.y + .05, hero.position.z, [0xffffff, 0xdfe8f5], 9, 2.6, .2, 1, 3); }
    if (best.type === 'crumble' && best.state === 'idle') { best.state = 'shaking'; best.timer = .65; sfx.crumble(); }
  } else { grounded = false; ground = null; }

  // bệ nảy
  if (grounded && ground && ground.pad && Math.hypot(hero.position.x - ground.x, hero.position.z - ground.z) < 1.5) {
    vertical = 17; grounded = false; ground = null; coyote = 0; sq = 1.5; sfx.pad();
    burst(hero.position.x, hero.position.y + .1, hero.position.z, [0xff5fd2, 0xffffff], 20, 3, .25, 3, 4);
  }

  // thanh quay: hất người chơi ra
  if (hitCd <= 0) for (const s of spinners) {
    const p = s.p, dx = hero.position.x - p.x, dz = hero.position.z - p.z, c = Math.cos(s.ang), sn = Math.sin(s.ang), a = dx * c - dz * sn, b = dx * sn + dz * c;
    if (Math.abs(a) < s.len / 2 + .25 && Math.abs(b) < .42 && hero.position.y < p.y + .85 && hero.position.y > p.y - 1.2) {
      const sg = b >= 0 ? 1 : -1; kbx = sn * sg * 11; kbz = c * sg * 11; vertical = 6; grounded = false; ground = null; hitCd = .6; sq = .8; sfx.hit();
      burst(hero.position.x, hero.position.y + 1, hero.position.z, [0xffd23a, 0xffffff], 12, 4, .22, 3); break;
    }
  }

  // dung nham dâng
  if (rules.lava) {
    lavaY += rules.lava * dt;
    if (hero.position.y < lavaY - .05) { sfx.fall(); respawn(); notify('Chạm dung nham!'); }
  }

  // bóng dưới chân
  let sy = -Infinity;
  for (const p of platforms) { if (!p.solid) continue; const top = p.y + p.off; if (top <= hero.position.y + .35 && top > sy && Math.abs(hero.position.x - p.x) < p.w / 2 && Math.abs(hero.position.z - p.z) < p.d / 2) sy = top; }
  shadowDisc.visible = sy > -Infinity;
  if (shadowDisc.visible) { shadowDisc.position.set(hero.position.x, sy + .04, hero.position.z); shadowDisc.scale.setScalar(.5 * (1 - clamp((hero.position.y - sy) / 9, 0, .6))); }

  // rơi
  if (hero.position.y < platforms[checkpoint].y - 16) { sfx.fall(); respawn(); notify('Rơi khỏi đảo!'); }

  // sao / lồng đèn
  for (const s of starObjs) {
    if (!s.got && Math.hypot(hero.position.x - s.x, hero.position.z - s.z) < 1.3 && Math.abs(hero.position.y + 1 - s.y) < 1.9) {
      s.got = true; world.remove(s.mesh); stars++; setStars(stars); sfx.star(); notify(need ? `Thắp được lồng đèn ${stars}/3` : `Nhặt được sao ${stars}/3`);
      burst(s.x, s.y, s.z, [0xffd23a, 0xfff3a0, 0xffffff], 26, 5, .28, 4, 5);
      if (need && stars >= need) { setPortalLock(false); notify('Cổng sáng đã mở! Quay về giữa đảo!', 3.5); }
    }
  }
  // checkpoint
  if (grounded && ground && ground.cp && ground.idx > checkpoint) {
    checkpoint = ground.idx; sfx.check(); notify('Đã lưu checkpoint!');
    const f = flags.find(f => f.plat === ground); if (f) { f.mat.color.set(f.color); f.mat.emissive.set(f.color); f.mat.emissiveIntensity = .9; burst(ground.x, ground.y + 2, ground.z, [f.color, 0xffffff], 20, 4, .25, 4, 5); }
  }
  // cổng đích
  if (!finishLock && portal && grounded && ground === portal.plat && Math.hypot(hero.position.x - portal.x, hero.position.z - portal.z) < 1.7) {
    if (stars >= need) finishLevel();
    else if (lockMsgCd <= 0) { notify(`Cần thắp đủ ${need} lồng đèn! (${stars}/${need})`, 2.6); lockMsgCd = 2.8; }
  }

  if (grounded && ground) maxIdx = Math.max(maxIdx, ground.idx);
  bar.style.transform = `scaleX(${need ? stars / need : maxIdx / (platforms.length - 1)})`;
  animateHero(dt, Math.hypot(hvx, hvz) > 1);
}

function finishLevel() {
  finishLock = true; sfx.win();
  burst(hero.position.x, hero.position.y + 1.5, hero.position.z, [0xffd23a, 0xff7ac8, 0x7dffd1, 0xffffff], 60, 7, .3, 6, 6);
  const prev = save.best[level], rec = { stars, time: elapsed };
  if (!prev || stars > prev.stars || (stars === prev.stars && elapsed < prev.time)) save.best[level] = rec;
  const msg = `Thời gian ${elapsed.toFixed(1)}s, nhặt ${stars}/3 sao.`;
  if (level < LAST) {
    save.unlocked = Math.max(save.unlocked, level + 1); persist();
    const done = level; level++; mode = 'start';
    setTimeout(() => { buildLevel(level); openMenu({ title: 'Hoàn thành! ✨', text: `Màn ${done + 1}: ${msg} Màn ${level + 1}: ${themes[level].name}. ${themes[level].goal}`, button: 'Chơi màn tiếp ▶' }); }, 900);
  } else {
    persist(); level = 0; mode = 'start';
    setTimeout(() => { buildLevel(0); openMenu({ title: 'Chiến thắng! 🏆', text: `Bạn đã chinh phục cả ${themes.length} thế giới. Màn cuối: ${msg}`, button: 'Chơi lại từ đầu ▶' }); }, 1200);
  }
}

/* ---------------------------------------------------------------------
   HOẠT ẢNH THẾ GIỚI + CAMERA + VÒNG LẶP
   --------------------------------------------------------------------- */
function animateWorld(dt) {
  for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 100) c.position.x = -100; }
  for (const i of islands) i.position.y = i.userData.y + Math.sin(time * .4 + i.userData.ph) * .8;
  for (const s of starObjs) if (!s.got) { s.mesh.rotation.y += dt * 2.2; s.mesh.position.y = s.y + Math.sin(time * 3 + s.ph) * .18; }
  for (const f of flags) f.cloth.rotation.y = Math.sin(time * 4 + f.plat.idx) * .25;
  if (portal) { portal.sw.material.uniforms.t.value = time; portal.orbs.rotation.z = time * .9; portal.sw.rotation.z = -time * .3; }
  if (rules.lava) { lavaMesh.position.set(hero.position.x, lavaY, hero.position.z); lavaMat.uniforms.t.value = time; lavaMat.uniforms.c.value.set(hero.position.x, hero.position.z); }
  sky.position.copy(camera.position); starsPts.position.copy(camera.position);
  sun.position.set(hero.position.x - 16, hero.position.y + 30, hero.position.z + 10); sun.target.position.copy(hero.position); sun.target.updateMatrixWorld();
}

const tgt = new THREE.Vector3(), look = new THREE.Vector3(), camLook = new THREE.Vector3(0, 1, -5);
function updateCamera(dt) {
  if (playing) {
    focusY = lerp(focusY, hero.position.y, 1 - Math.exp(-4 * dt));
    tgt.set(hero.position.x * .9, focusY + 5.8, hero.position.z + 10.5); look.set(hero.position.x, focusY + 1, hero.position.z - 5);
    camera.position.lerp(tgt, 1 - Math.exp(-5 * dt));
  } else {
    const a = time * .15, c = orbitCenter;
    tgt.set(c.x + Math.sin(a) * 20, c.y + 8, c.z + Math.cos(a) * 20); look.set(c.x, c.y + 1, c.z - 3);
    camera.position.lerp(tgt, 1 - Math.exp(-2 * dt));
  }
  camLook.lerp(look, 1 - Math.exp(-8 * dt)); camera.lookAt(camLook);
}

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .05); time += dt;
  if (playing) update(dt); else { updatePlatforms(dt); animateHero(dt, false); }
  animateWorld(dt); updateParticles(dt); updateAmbient(dt); updateCamera(dt);
  if (toastTime > 0) { toastTime -= dt; if (toastTime <= 0) toastEl.classList.remove('show'); }
  if (composer) composer.render(); else renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
});

/* ---------------------------------------------------------------------
   KHỞI ĐỘNG
   --------------------------------------------------------------------- */
level = Math.min(save.unlocked, LAST);
buildLevel(level);
camera.position.set(orbitCenter.x, orbitCenter.y + 8, orbitCenter.z + 20);
openMenu({ title: MAIN_TITLE, text: '8 thế giới, 8 kiểu chơi khác nhau. Chọn một màn và bắt đầu!', button: 'Bắt đầu chơi ▶' });
loop();
