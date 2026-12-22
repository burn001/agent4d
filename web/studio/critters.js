// 동물 마을 캐릭터 시안 — critter-core(종·털색·옷·장신구, 종마다 몸 비율·걸음새) 를 사무실에서 보여 준다. 배경은 Poly Studio 사무실 그대로, 캐릭터만 동물.
//   서버 없이 정적 페이지(아티팩트로도 올림). 장면: 모두 모여(25종 단체 사진) · 근무(책상 16 + 커피 + 오가기) · 돌아다니기(가끔 뛰기) · 옷장(고른 종 × 옷차림 5벌)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { solve } from './rig-core.mjs';
import { Animator, seatHeightOf } from './motion-core.mjs';
import { Face, exprOf } from './face-core.mjs';
import { StudioCrowd } from './studio-crowd.js';
import { geometry } from './studio-geo.js';
import { critterOf, SPECIES, SPECIES_IDS } from './critter-core.mjs';

{
const $ = (id) => document.getElementById(id);
const TOPS = { tee: '티셔츠', longtee: '긴팔 티', hoodie: '후드티', sweat: '맨투맨', cardigan: '가디건', polo: '폴로 셔츠', flannel: '체크 셔츠', knit: '니트', dress: '원피스', suit: '정장', suit3: '세 벌 정장', coat: '코트' };
const BOTTOMS = { jeans: '청바지', slacks: '슬랙스', chinos: '면바지', shorts: '반바지', skirt: '치마', dress: '', joggers: '조거 바지', leggings: '레깅스' };
const HEADS = { ribbon: '리본', flower: '꽃 핀', beret: '베레모', straw: '밀짚모자', party: '고깔모자', crown: '왕관', cap: '야구 모자', capBack: '뒤로 쓴 모자', beanie: '비니' };
const NECKS = { bell: '방울 목걸이', bandana: '두건', bow: '나비 리본', scarf: '목도리', tie: '넥타이', turtle: '목 폴라', brooch: '브로치', necklace: '목걸이' };

// ── 상태 ──────────────────────────────────────────────────────────────
let mode = 'plaza', pick = 'cat', town = 0, dress = {}, mood = 0.4, tagsOn = true;
$('species').innerHTML = SPECIES_IDS.map((sp) => `<button data-sp="${sp}" aria-pressed="${sp === pick}">${SPECIES[sp].ko}</button>`).join('');
$('species').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; choose(b.dataset.sp, true); });
function choose(sp, toCloset) {
  pick = sp;
  for (const b of $('species').children) b.setAttribute('aria-pressed', String(b.dataset.sp === pick));
  if (toCloset && mode !== 'closet') setMode('closet'); else dirty = true;
  card();
}
const seg = $('mode');
seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.v); });
function setMode(v) { mode = v; for (const x of seg.children) x.setAttribute('aria-pressed', String(x.dataset.v === v)); dirty = true; }
$('dress').onclick = () => { dress[pick] = (dress[pick] || 0) + 1; dirty = true; card(); };
$('shuffle').onclick = () => { town++; dirty = true; card(); };
$('mood').oninput = (e) => { mood = +e.target.value; $('moodV').textContent = mood.toFixed(2); };
$('tags').onchange = (e) => { tagsOn = e.target.checked; };

const idOf = (sp, k = 0) => `villager-${sp}-${town}-${k}`;
const make = (sp, k = 0, salt = dress[sp] || 0) => critterOf(idOf(sp, k), k % 5 === 4 ? 'lead' : 'staff', { species: sp, salt });
function describe(C) {
  const A = C.A, L = [];
  const top = TOPS[A.top] || A.top, bot = A.top === 'dress' || A.bottom === 'dress' ? '' : BOTTOMS[A.bottom] || A.bottom;
  L.push(['옷', [top, A.overalls ? '멜빵바지' : bot].filter(Boolean).join(' + ')]);
  const acc = [HEADS[A.head] || HEADS[A.hat], NECKS[A.neck], A.glasses && '안경', A.phones && '헤드폰', A.pack && '가방'].filter(Boolean);
  L.push(['장신구', acc.length ? acc.join(', ') : '없음']);
  L.push(['발', A.shoe === 'paw' ? '맨발' : '신발']);
  return L;
}
function card() {
  const C = make(pick);
  $('card').innerHTML = `<b>${SPECIES[pick].ko}</b><dl>${describe(C).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
card();

// ── 무대: 사무실 ───────────────────────────────────────────────────────
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement); $('wait').remove();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 120);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47;
const hemi = new THREE.HemisphereLight(0xfffaf2, 0xc9b9a3, 2.0);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.7); // 창(뒷벽·왼벽)으로 드는 빛
sun.position.set(-4, 7, -5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(3, 5, 8);
scene.add(hemi, sun, fill);
const mat = (c) => new THREE.MeshLambertMaterial({ color: c, vertexColors: true, flatShading: true });
const flat = (c) => new THREE.MeshLambertMaterial({ color: c });
const W = 6.2, D = 4.6, WALL = 2.5; // 바닥 반폭·반깊이·벽 높이
const floorM = flat(0xd9b98f), rugM = flat(0xa8c8b8), wallM = flat(0xf3ece0), wall2M = flat(0xe9e1d3);
function slab(m, w, h, d, x, y, z, shadow = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = shadow; scene.add(o); return o; }
slab(floorM, W * 2, 0.04, D * 2 + 3, 0, -0.02, 1.5, false); // 앞쪽(카메라 쪽)은 벽 없이 바닥만 길게
for (let i = -5; i <= 5; i++) slab(flat(0xcfae84), 0.012, 0.002, D * 2 + 3, i * 1.1 + 0.55, 0.001, 1.5, false); // 마루 줄
const rug = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), rugM); rug.rotation.x = -Math.PI / 2; rug.scale.set(1.35, 0.8, 1); rug.position.set(0, 0.004, 2.1); rug.receiveShadow = true; scene.add(rug);
slab(wallM, W * 2, WALL, 0.12, 0, WALL / 2, -D - 0.06); slab(wall2M, 0.12, WALL, D * 2, -W - 0.06, WALL / 2, 0);
slab(flat(0xb08a64), W * 2, 0.1, 0.03, 0, 0.05, -D + 0.01, false); slab(flat(0xb08a64), 0.03, 0.1, D * 2, -W + 0.01, 0.05, 0, false); // 걸레받이
for (const x of [-4.2, -1.4, 1.4, 4.2]) { // 뒷벽 창
  slab(flat(0xffffff), 1.9, 1.3, 0.04, x, 1.45, -D + 0.02, false);
  slab(flat(0xbfe4fb), 1.75, 1.15, 0.05, x, 1.45, -D + 0.03, false);
  slab(flat(0xffffff), 0.04, 1.15, 0.06, x, 1.45, -D + 0.04, false);
}
function put(key, x, y, z, sx, sy, sz, c, ry = 0, parent = scene) { const m = new THREE.Mesh(geometry(key), mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
function plant(x, z, k = 1) { put('limbS', x, 0.32 * k, z, 0.17 * k, 0.32 * k, 0.17 * k, 0xd98b5f); put('sphere', x, 0.62 * k, z, 0.3 * k, 0.36 * k, 0.3 * k, 0x6fbf6a); put('sphere', x + 0.12 * k, 0.86 * k, z - 0.05, 0.18 * k, 0.2 * k, 0.18 * k, 0x86c95a); }
plant(-5.6, -4.0, 1.25); plant(5.6, -4.0, 1.1); plant(-5.6, 3.9, 1); plant(5.6, 3.6, 0.9);
// 왼벽: 화이트보드 · 책장
put('rbox', -W + 0.03, 1.3, 1.6, 0.02, 0.5, 0.95, 0xfafafa); put('rbox', -W + 0.05, 0.78, 1.6, 0.04, 0.02, 0.9, 0x9aa3b0);
for (const [y, w, c] of [[1.55, 0.5, 0x5aa7ff], [1.38, 0.7, 0xff8f6b], [1.2, 0.42, 0x6fbf6a]]) put('rbox', -W + 0.06, y, 1.4, 0.005, 0.015, w * 0.5, c);
{ const shelf = flat(0xb98a5e); // 책장(앞이 +x 로 열림)
  slab(shelf, 0.36, 1.4, 0.03, -W + 0.18, 0.7, -2.8); slab(shelf, 0.36, 1.4, 0.03, -W + 0.18, 0.7, -1.6); slab(shelf, 0.03, 1.4, 1.2, -W + 0.015, 0.7, -2.2);
  for (let r = 0; r < 4; r++) slab(shelf, 0.36, 0.03, 1.2, -W + 0.18, 0.02 + r * 0.45, -2.2);
  for (let r = 0; r < 3; r++) for (let b = 0; b < 7; b++) { const h = 0.26 + ((b * 7 + r) % 3) * 0.05; slab(flat([0xe76f51, 0x2a9d8f, 0xe9c46a, 0x8ab17d, 0x7b9acc][(b + r * 2) % 5]), 0.26, h, 0.1, -W + 0.17, 0.035 + r * 0.45 + h / 2, -2.68 + b * 0.15 + (b > 4 ? 0.1 : 0)); }
}
// 오른쪽 탕비실: 카운터 · 커피 머신 · 정수기
put('rbox', 5.6, 0.45, -0.6, 0.38, 0.45, 1.2, 0xe8e2d6); put('rbox', 5.6, 0.92, -0.6, 0.42, 0.025, 1.25, 0x8d6e53);
put('rbox', 5.65, 1.12, -1.2, 0.16, 0.18, 0.13, 0x3b3f47); put('limbS', 5.6, 1.06, -0.25, 0.05, 0.1, 0.05, 0xfafafa); put('limbS', 5.6, 1.06, -0.05, 0.05, 0.1, 0.05, 0xffd166);
put('rbox', 5.7, 0.55, 0.9, 0.16, 0.55, 0.16, 0xdfe7ee); put('limbS', 5.7, 1.42, 0.9, 0.13, 0.32, 0.13, 0x8fd0ef);
// 소파(모임 자리)
put('rbox', 5.65, 0.22, 2.4, 0.32, 0.2, 0.85, 0x7b9acc); put('rbox', 5.9, 0.5, 2.4, 0.08, 0.2, 0.85, 0x6d8bbd); // 오른벽 쪽 소파

const props = new THREE.Group(); scene.add(props); // 장면마다 바뀌는 가구(책상)
const DESK_H = 0.55; // 동물 몸에 맞춘 낮은 책상
const DESK_COLORS = [0xffb4a2, 0xa8dadc, 0xffd166, 0xb5e48c, 0xcdb4db, 0xffc8dd];
function desk(x, z, ry, seat, i) { // 의자 = (x,z), 앉은 동물은 ry 쪽(+z 회전)을 봄
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; props.add(g);
  const P = (k, px, py, pz, sx, sy, sz, c) => put(k, px, py, pz, sx, sy, sz, c, 0, g);
  P('rbox', 0, DESK_H, 0.58, 0.42, 0.02, 0.27, 0xc9a06e);
  for (const sx of [-1, 1]) P('rbox', sx * 0.38, DESK_H / 2, 0.58, 0.02, DESK_H / 2, 0.24, 0xa07c55);
  P('rbox', 0, DESK_H + 0.13, 0.76, 0.15, 0.1, 0.012, 0x2c313b); P('rbox', 0, DESK_H + 0.13, 0.745, 0.13, 0.085, 0.004, 0x9fd3ff); // 모니터
  P('limbS', 0, DESK_H + 0.03, 0.78, 0.015, 0.03, 0.015, 0x2c313b);
  P('rbox', 0, DESK_H + 0.025, 0.5, 0.1, 0.006, 0.035, 0xf2f2f2); // 자판
  P('limbS', 0.28, DESK_H + 0.07, 0.62, 0.035, 0.07, 0.035, DESK_COLORS[i % DESK_COLORS.length]); // 컵
  P('rbox', 0, seat - 0.03, 0, 0.18, 0.03, 0.17, DESK_COLORS[(i + 2) % DESK_COLORS.length]); // 방석
  P('rbox', 0, seat + 0.2, -0.17, 0.17, 0.15, 0.03, DESK_COLORS[(i + 2) % DESK_COLORS.length]); // 등받이
  P('limbS', 0, seat - 0.05, 0, 0.022, seat - 0.08, 0.022, 0x8a93a3); P('rbox', 0, 0.025, 0, 0.16, 0.02, 0.16, 0x5b6270);
}

const crowd = new StudioCrowd(scene, { cap: 40 }); crowd.setShadows(true);
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function theme() { // 어두우면 저녁 사무실
  const d = dark();
  scene.background = new THREE.Color(d ? 0x1b2236 : 0xf6f1e8);
  floorM.color.set(d ? 0x7d6650 : 0xd9b98f); wallM.color.set(d ? 0x5a5650 : 0xf3ece0); wall2M.color.set(d ? 0x4f4b46 : 0xe9e1d3); rugM.color.set(d ? 0x56706a : 0xa8c8b8);
  hemi.intensity = d ? 1.3 : 2.0; sun.intensity = d ? 0.6 : 1.7; fill.intensity = d ? 0.9 : 0.7; sun.color.set(d ? 0xc8d4ff : 0xfff1dc);
}
theme();
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);

// ── 주민 ──────────────────────────────────────────────────────────────
const LOOP = ['wave', 'nod', 'cheer', 'think', 'clap', 'shrug', 'stretch', 'coffee', 'phone', null, null, null];
const STOP = ['wave', 'nod', 'think', 'coffee', 'phone', 'stretch', 'clap', null];
let people = [], dirty = true, clock = 0;
const tagBox = document.createElement('div'); stage.appendChild(tagBox);
function rnd(n) { const x = Math.sin(n * 12.9898 + town * 78.233) * 43758.5453; return x - Math.floor(x); }
function person(C, i, x, z, yaw = 0) {
  const t = document.createElement('div'); t.className = 'tag'; t.textContent = SPECIES[C.species].ko; tagBox.appendChild(t);
  return { C, an: new Animator(C.skel, C.seed), face: new Face(C.seed), W: {}, i, x, z, yaw, tag: t, wait: 0, gest: null, u: 0 };
}
function order() { // 마을마다 종 순서를 섞음
  const ids = SPECIES_IDS.slice();
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + 3) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids;
}
// 바닥에서 걸어 다닐 수 있는 곳: 앞쪽 빈자리(책상 섬 앞) — 근무 장면은 책상 사이 통로도
const OPEN = { x: [-5.0, 4.6], z: [0.3, 3.9] };
const pickSpot = (n) => [OPEN.x[0] + rnd(n) * (OPEN.x[1] - OPEN.x[0]), OPEN.z[0] + rnd(n + 17) * (OPEN.z[1] - OPEN.z[0])];
const PODS = [-3.3, -1.1, 1.1, 3.3]; // 책상 섬(마주 보는 2 × 2) 가운데 x, 섬 가운데 z = -2.4
function build() {
  dirty = false; tagBox.replaceChildren(); props.clear();
  const ids = order();
  if (mode === 'plaza') { // 단체 사진: 앞줄은 작은 동물, 뒤로 갈수록 큰 동물(키 순)
    const byH = ids.map((sp) => make(sp)).sort((a, b) => a.skel.H - b.skel.H);
    const rows = [[7, 3.2], [6, 2.25], [6, 1.3], [6, 0.35]]; let k = 0; people = [];
    rows.forEach(([n, z], r) => { for (let j = 0; j < n; j++, k++) { const x = (j - (n - 1) / 2) * 0.92; people.push(person(byH[k], k, x, z, -x * 0.04)); } });
  } else if (mode === 'work') {
    people = []; let k = 0;
    for (const cx of PODS) for (const side of [-1, 1]) for (const dx of [-0.45, 0.45]) {
      const p = person(make(ids[k]), k, cx + dx, -2.4 + side * 0.95, side < 0 ? 0 : Math.PI);
      p.seat = seatHeightOf(p.C.skel, DESK_H); p.role = 'desk'; desk(p.x, p.z, p.yaw, p.seat, k); people.push(p); k++;
    }
    for (let j = 0; j < 3; j++, k++) { const p = person(make(ids[k]), k, 4.9, -1.3 + j * 0.65, -Math.PI / 2 + (j - 1) * 0.5); p.role = 'coffee'; people.push(p); } // 탕비실 수다
    for (; k < ids.length; k++) { const [x, z] = pickSpot(k); const p = person(make(ids[k]), k, x, z, rnd(k + 9) * 6.28); p.role = 'walk'; p.wait = rnd(k + 5) * 2; people.push(p); }
  } else if (mode === 'parade') { // 행진: 25종이 세 줄로 방을 가로지름(옆에서 보아 걸음새 비교) — 빠르기는 다리 길이에 맞춤
    people = ids.map((sp, k) => { const C = make(sp), d = C.skel.dims, lane = k % 3; const p = person(C, k, -5.6 + ((Math.floor(k / 3) * 1.45 + lane * 0.5) % 11.2), 0.7 + lane * 1.3, Math.PI / 2); p.role = 'parade'; p.sp = 0.45 + (d.thigh + d.shin) * 2.1; return p; });
  } else if (mode === 'stroll') {
    for (const cx of PODS) for (const side of [-1, 1]) for (const dx of [-0.45, 0.45]) desk(cx + dx, -2.4 + side * 0.95, side < 0 ? 0 : Math.PI, 0.36, 0); // 빈 책상
    people = ids.slice(0, 14).map((sp, i) => { const [x, z] = pickSpot(i); const p = person(make(sp), i, x, z, rnd(i + 9) * 6.28); p.role = 'walk'; p.wait = rnd(i + 5) * 2; p.hurry = i % 5 === 2; return p; });
  } else { // 옷장: 고른 종 × 옷 다섯 벌
    people = [0, 1, 2, 3, 4].map((k) => { const p = person(make(pick, k), k, (k - 2) * 0.95, 2.0 + (k % 2 ? -0.3 : 0.15)); p.tag.textContent = `${SPECIES[pick].ko} ${k + 1}`; return p; });
  }
  frameCam();
}
function frameCam() {
  if (mode === 'closet') { controls.target.set(0, 0.5, 2.0); camera.position.set(0.3, 0.95, 7.2); }
  else if (mode === 'plaza') { controls.target.set(0, 0.6, 1.6); camera.position.set(0, 2.8, 10.4); }
  else if (mode === 'parade') { controls.target.set(0, 0.4, 2.0); camera.position.set(0, 3.2, 8.6); }
  else if (mode === 'work') { controls.target.set(0, 0.3, -0.6); camera.position.set(2.2, 5.6, 9.0); }
  else { controls.target.set(0, 0.3, 0.6); camera.position.set(1.2, 5.4, 10.4); }
  const hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  if (hf < 0.5) { const k = Math.tan(0.5) / Math.tan(hf); camera.position.sub(controls.target).multiplyScalar(Math.min(1.8, k)).add(controls.target); }
  controls.update();
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); frameCam();
}
new ResizeObserver(resize).observe(stage); resize();

// 무대에서 주민 누르기 → 그 종을 고름(끌기는 돌리기)
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = renderer.domElement.getBoundingClientRect(); let best = null, bd = 70;
  for (const p of people) { if (!p.W.head) continue; v3.set(...p.W.head.p).project(camera); const x = (v3.x + 1) / 2 * r.width, y = (1 - v3.y) / 2 * r.height, d = Math.hypot(x - (e.clientX - r.left), y - (e.clientY - r.top)); if (d < bd) { bd = d; best = p; } }
  if (best) { choose(best.C.species, false); best.hi = 1.8; }
});

const v3 = new THREE.Vector3();
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function wander(p, dt) { // 돌아다니기: 목표점까지 걷고(가끔 뜀) 멈춰서 몸짓
  if (p.wait > 0) { p.wait -= dt; return { loco: 'idle', speed: 0, gesture: p.gest, turn: 0 }; }
  if (!p.to) { p.to = pickSpot(p.i * 7 + Math.floor(clock * 10)); p.gest = null; p.run = p.hurry && rnd(p.i + clock) < 0.5; }
  const dx = p.to[0] - p.x, dz = p.to[1] - p.z, d = Math.hypot(dx, dz);
  if (d < 0.08) { p.to = null; p.wait = 1.5 + rnd(p.i + clock) * 3; p.gest = STOP[Math.floor(rnd(p.i * 3 + clock) * STOP.length)]; return { loco: 'idle', speed: 0, gesture: null, turn: 0 }; }
  const y0 = p.yaw, want = Math.atan2(dx, dz); p.yaw += Math.max(-4 * dt, Math.min(4 * dt, angDiff(p.yaw, want)));
  const speed = (p.run ? 2.8 : 0.85 + (p.i % 4) * 0.12) * Math.min(1, d / (p.run ? 0.9 : 0.3) + 0.3);
  p.x += Math.sin(p.yaw) * speed * dt; p.z += Math.cos(p.yaw) * speed * dt;
  return { loco: speed > 2.2 ? 'run' : 'walk', speed, gesture: !p.run && p.i % 5 === 1 ? 'carry' : null, turn: angDiff(y0, p.yaw) / Math.max(dt, 1e-3) };
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (dirty) build();
  crowd.begin();
  const rect = stage.getBoundingClientRect();
  for (const p of people) {
    let loco = 'idle', speed = 0, gesture = null, turn = 0, talk = false;
    if (p.role === 'walk') ({ loco, speed, gesture, turn } = wander(p, dt));
    else if (p.role === 'parade') { p.x += p.sp * dt; if (p.x > 5.6) p.x -= 11.2; loco = 'walk'; speed = p.sp; }
    else if (p.role === 'desk') { loco = 'sit'; gesture = Math.floor(clock / 4 + p.i * 1.7) % 5 === 4 ? 'stretch' : 'type'; }
    else if (p.role === 'coffee') { gesture = 'coffee'; talk = Math.floor(clock / 2.4) % 3 === p.i % 3; }
    else gesture = LOOP[Math.floor(clock / 3.2 + p.i * 2.3) % LOOP.length];
    if (p.hi > 0) { p.hi -= dt; if (loco !== 'sit') gesture = 'wave'; } // 누른 동물은 손을 흔듦
    const m = { v: mood, e: gesture === 'stretch' ? 0.5 : 0.85 };
    const P = p.an.update(dt, { loco, speed, gesture, mood: m, look: [0, 0], turnRate: turn, seatH: p.seat ?? 0.36, seatFront: 0.17 });
    solve(p.C.skel, P, p.W, { x: p.x, z: p.z, yaw: p.yaw, y: 0 });
    const base = exprOf({ v: m.v, e: m.e, working: gesture === 'type', recent: gesture === 'cheer' || gesture === 'clap' || gesture === 'wave' ? 'cheer' : null, waiting: gesture === 'think' });
    crowd.add(p.C, p.W, { lod: 'near', face: p.face.update(clock, base, talk), props: P.props, hair: P.dyn.hair });
    if (tagsOn && p.W.head) { // 이름표
      v3.set(p.W.head.p[0], p.W.head.p[1] + p.C.skel.headH * 1.25, p.W.head.p[2]).project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      p.tag.style.display = vis ? '' : 'none';
      if (vis) { p.tag.style.left = ((v3.x + 1) / 2) * rect.width + 'px'; p.tag.style.top = ((1 - v3.y) / 2) * rect.height + 'px'; p.tag.style.outline = p.C.species === pick ? '2px solid #f08a3c' : ''; }
    } else p.tag.style.display = 'none';
  }
  const s = crowd.end();
  controls.update();
  renderer.render(scene, camera);
  $('stat').textContent = `주민 ${people.length} · 한 마리 삼각형 ${people.length ? Math.round(s.tris / people.length).toLocaleString() : 0} · 끌기 = 돌리기, 휠 = 확대, 누르기 = 고르기`;
}
window.__critters = { get people() { return people; }, camera, controls }; // 확인용(스크린샷 스크립트)
requestAnimationFrame(frame);
}
