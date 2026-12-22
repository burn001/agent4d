// Poly Studio 캐릭터 시안 페이지 — 리그·모션·스킨·표정을 한 화면에서 본다(가짜 데이터, 서버 없이).
//   열기: web/ 를 정적 서버로 띄우고 /studio/dev.html (예: python -m http.server -d web 8000 → http://127.0.0.1:8000/studio/dev.html)
//   주소 인자: ?scene=styles|office|gallery|walk|rig|crowd · &style=real|soft|chibi|toy · &theme=light · &lod=near|mid|far · &bones=1
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { solve, BONES, PARENT, SEXES, BUILDS, makeSkeleton } from './rig-core.mjs';
import { Animator, GESTURES, seatHeightOf } from './motion-core.mjs';
import { characterOf, piecesOf, farPiecesOf } from './skin-core.mjs';
import { Face, exprOf } from './face-core.mjs';
import { StudioCrowd } from './studio-crowd.js';
import { geometry } from './studio-geo.js';
import { STYLES, STYLE_IDS } from './style-core.mjs';
import { critterOf, SPECIES, SPECIES_IDS } from './critter-core.mjs';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ── 무대 ──────────────────────────────────────────────────────────────
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 200);
camera.position.set(4.2, 3.1, 6.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.85, 0.4); controls.enableDamping = true; controls.update();
const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.7);
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(4, 8, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(hemi, sun);
const floorMat = new THREE.MeshLambertMaterial({ color: 0x1c2333 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(40, 40, 0x334155, 0x253045); grid.position.y = 0.002; scene.add(grid);
const props = new THREE.Group(); scene.add(props);
const crowd = new StudioCrowd(scene, { cap: 64 });
crowd.setShadows(true);

function applyTheme() {
  const light = document.documentElement.getAttribute('data-theme') === 'light';
  scene.background = new THREE.Color(light ? 0xe9edf2 : 0x0f1420);
  floorMat.color.set(light ? 0xd9dee6 : 0x1c2333);
  grid.material.color.set(light ? 0xc3cad6 : 0x253045);
  hemi.intensity = light ? 2.0 : 1.6; hemi.groundColor.set(light ? 0xb8c2d3 : 0x1a2233);
  sun.intensity = light ? 1.8 : 1.6; sun.color.set(light ? 0xfff4e6 : 0xc8d4ff);
}
applyTheme();

// ── 가구(형상 생성기 재사용) ──────────────────────────────────────────
const furnMat = (c) => new THREE.MeshLambertMaterial({ color: c, vertexColors: true, flatShading: true });
function piece(key, x, y, z, sx, sy, sz, color, ry = 0) {
  const m = new THREE.Mesh(geometry(key), furnMat(color));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
  props.add(m); return m;
}
function desk(x, z, ry = 0, seat = 0.475) { // seat = 방석 윗면(앉는 사람 다리에 맞춘 높이)
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; props.add(g);
  const add = (key, px, py, pz, sx, sy, sz, c) => { const m = piece(key, 0, 0, 0, sx, sy, sz, c); props.remove(m); m.position.set(px, py, pz); g.add(m); };
  add('rbox', 0, 0.735, 0.62, 0.62, 0.022, 0.32, 0xb98a5e);            // 상판(나무)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('rbox', sx * 0.56, 0.36, 0.62 + sz * 0.24, 0.018, 0.36, 0.018, 0x5b6270); // 가는 금속 다리
  add('rbox', 0, 0.77, 0.52, 0.17, 0.008, 0.12, 0x2c313b);             // 노트북 바닥
  const lid = add('rbox', 0, 0.88, 0.66, 0.17, 0.11, 0.008, 0x2c313b);  // 노트북 화면
  add('rbox', 0, 0.88, 0.652, 0.15, 0.095, 0.002, 0x5aa7ff);
  add('limbS', 0.38, 0.86, 0.68, 0.045, 0.1, 0.045, 0xe9e6df);           // 컵
  // 의자
  add('rbox', 0, seat - 0.035, 0.0, 0.23, 0.035, 0.22, 0x2f3542);
  add('rbox', 0, seat + 0.265, -0.24, 0.21, 0.19, 0.035, 0x2f3542);
  add('limbS', 0, seat - 0.055, 0.0, 0.025, seat - 0.1, 0.025, 0x8a93a3);
  add('rbox', 0, 0.06, 0.0, 0.26, 0.02, 0.26, 0x2a2f38);
  return g;
}
function coffeeCorner(x, z) {
  piece('rbox', x, 0.5, z, 0.32, 0.5, 0.26, 0x4a5060);
  piece('rbox', x, 1.08, z, 0.2, 0.08, 0.18, 0x2b2f38);
  piece('sphere', x + 0.45, 0.46, z, 0.17, 0.2, 0.17, 0x6e8b5a); // 화분 잎
  piece('limbS', x + 0.45, 0.24, z, 0.13, 0.24, 0.13, 0xc9a27a);
}

// ── 사람 ──────────────────────────────────────────────────────────────
const S = { style: STYLES[Q.get('style')] ? Q.get('style') : 'real', heads: null, mood: 0.2, energy: 0.9, speed: 1.4, gesture: 'auto', lod: Q.get('lod') || 'auto', bones: Q.get('bones') === '1', paused: false, seed: 0 };
class Person {
  constructor(C) {
    this.C = C; this.an = new Animator(C.skel, C.seed); this.face = new Face(C.seed);
    this.x = 0; this.z = 0; this.yaw = 0; this.W = {}; this.loco = 'idle'; this.speed = 0; this.gesture = null; this.expr = null;
    this.talk = false; this.look = [0, 0]; this.turnRate = 0; this.recent = null; this.path = []; this.onArrive = null; this.faceYaw = null; this.seatH = 0.475; // 방석 윗면(의자 rbox y 0.44 + 반두께 0.035)
    this.walkSpeed = 1.3; this.moodBias = 0;
  }
  at(x, z, yaw = 0) { this.x = x; this.z = z; this.yaw = yaw; return this; }
  go(points, speed, faceYaw = null, cb = null) { this.path = points.slice(); this.walkSpeed = speed ?? 1.3; this.faceYaw = faceYaw; this.onArrive = cb; this.loco = 'walk'; }
  step(dt) {
    const y0 = this.yaw;
    if (this.path.length) {
      const [tx, tz] = this.path[0];
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      if (d < 0.04) { this.path.shift(); if (!this.path.length) { this.loco = 'idle'; this.speed = 0; const cb = this.onArrive; this.onArrive = null; cb && cb(this); } }
      else {
        const want = Math.atan2(dx, dz), err = angDiff(this.yaw, want);
        this.yaw += clamp(err, -5 * dt, 5 * dt);
        const v = this.walkSpeed * clamp(1 - Math.abs(err) / 1.6, 0.25, 1) * Math.min(1, d / 0.25 + 0.4);
        this.speed = v; this.loco = 'walk';
        this.x += Math.sin(this.yaw) * v * dt; this.z += Math.cos(this.yaw) * v * dt;
      }
    } else if (this.faceYaw != null) { const err = angDiff(this.yaw, this.faceYaw); this.yaw += clamp(err, -4 * dt, 4 * dt); }
    this.turnRate = dt > 0 ? angDiff(y0, this.yaw) / dt : 0;
  }
}
let people = [];
const mk = (id, role, opts = {}) => new Person(characterOf(id, role, { heads: S.heads, style: S.style, ...opts }));
const mkC = (id, role, opts = {}) => new Person(critterOf(id, role, opts));

/** 기본형 리그 장면용: 성별·체형을 정하고 단색 옷(마네킹) */
function mannequin(sex, build) {
  const skel = makeSkeleton(sex, build, { heads: S.heads, style: S.style });
  const A = { sex, cls: 'casual', role: 'staff', skin: '#d8b99a', hair: '#3b3640', hairStyle: sex === 'f' ? 'bob' : 'crew', top: 'tee', topC: '#8f9aab', top2C: '#8f9aab', bottom: 'chinos', bottomC: '#59616f', shoe: 'sneaker', shoeC: '#e6e6e6', h: 1 };
  return new Person({ id: sex + build, role: 'staff', A, build, skel, pieces: piecesOf(skel, A), far: farPiecesOf(skel, A), seed: (sex === 'f' ? 31 : 17) + BUILDS.indexOf(build) * 7 });
}

// ── 장면 ──────────────────────────────────────────────────────────────
const GALLERY = ['wave', 'point', 'think', 'clap', 'cheer', 'stretch', 'scratch', 'shrug', 'bow', 'raise', 'coffee', 'phone', 'nod', 'give', 'sleepy', 'typeStand'];
let script = null, labels = [];
function clearLabels() { for (const l of labels) l.el.remove(); labels = []; }
function label(text, p, dy = 2.05) { const el = document.createElement('div'); el.className = 'lbl'; el.textContent = text; document.body.appendChild(el); labels.push({ el, p, dy }); }

function build(name) {
  people = []; script = null; clearLabels();
  for (const c of [...props.children]) props.remove(c);
  const seed = S.seed;
  if (name === 'critters') { // 동물 마을: 종마다 한 명(6열 × 4줄), 옷·장신구·털색은 시드로
    SPECIES_IDS.forEach((sp, i) => {
      const c = i % 6, r = Math.floor(i / 6);
      const x = (c - 2.5) * 1.1, z = (r - 1.5) * 1.5;
      const p = mkC('ani-' + sp + '-' + seed, i % 7 === 0 ? 'lead' : 'staff', { species: sp }).at(x, z, 0);
      p.gi = i; people.push(p);
      label(SPECIES[sp].ko, { x, z }, 1.42);
    });
    controls.target.set(0, 0.5, 0); camera.position.set(0, 3.4, 7.6);
  } else if (name === 'styles') { // 화풍 비교: 열마다 한 화풍, 같은 네 사람(정장 남·원피스 여·티셔츠 남·후드 여)
    const pick = [21, 11, 1, 40].map((n) => n + seed * 60);
    STYLE_IDS.forEach((st, c) => {
      const cx = (c - 1.5) * 2.5;
      pick.forEach((n, r) => {
        const p = mk('cmp' + n, n % 3 ? 'staff' : 'lead', { style: st, heads: null }).at(cx + (r - 1.5) * 0.56, r % 2 ? -0.3 : 0.1, 0);
        p.gi = c * 4 + r; people.push(p);
      });
      label(STYLES[st].name, { x: cx, z: -0.3 }, 1.95);
      label(STYLES[st].note, { x: cx, z: 0.4 }, -0.1);
    });
    controls.target.set(-0.9, 0.72, 0); camera.position.set(-0.9, 1.45, 8.6);
  } else if (name === 'rig') {
    let i = 0;
    for (const s of SEXES) for (const b of BUILDS) {
      const p = mannequin(s, b).at((i - 2.5) * 1.05, 0, 0); people.push(p);
      label((s === 'm' ? '남' : '여') + ' · ' + ({ slim: '마름', average: '보통', sturdy: '듬직' })[b], p);
      p.gi = i; i++;
    }
    controls.target.set(0, 0.85, 0); camera.position.set(0.6, 1.6, 6.4);
  } else if (name === 'gallery') {
    const roles = ['lead', 'staff', 'staff', 'wf', 'operator', 'guest', 'staff', 'annex'];
    for (let i = 0; i < 16; i++) { const p = mk('g' + seed + '-' + i, roles[i % roles.length]).at(((i % 4) - 1.5) * 1.1, (Math.floor(i / 4) - 1.5) * 1.25, 0.15 * ((i % 3) - 1)); p.gi = i; people.push(p); }
    controls.target.set(0, 0.8, 0); camera.position.set(3.4, 3.6, 6.8);
  } else if (name === 'walk') {
    for (let i = 0; i < 12; i++) {
      const p = mk('w' + seed + '-' + i, i % 5 === 0 ? 'lead' : 'staff');
      p.u = i / 12; p.k = i === 3 || i === 8 ? 2.1 : 0.75 + ((i * 37) % 10) / 20; p.carry = i % 4 === 1 ? 'carry' : i % 6 === 2 ? 'phone' : null;
      people.push(p);
    }
    controls.target.set(0, 0.6, 0); camera.position.set(5, 4.6, 7.5);
  } else if (name === 'gait') { // 걸음 필름: 같은 사람을 위상만 달리해 한 줄에 — 앞줄 걷기, 뒷줄 뛰기(옆에서, 제자리)
    const N = 5;
    for (const [grp, loco, v] of [[0, 'walk', 1.3], [1, 'run', 3.2]]) for (let k = 0; k < N; k++) {
      const p = mk('gait-' + seed, 'staff').at((grp ? 0.55 : -4.15) + k * 0.9, 0, Math.PI / 2);
      p.gaitLoco = loco; p.gaitV = v; p.an.phase = k / N; p.gi = k; people.push(p);
    }
    label('걷기 1.3 m/s', { x: -2.35, z: 0 }, 1.95); label('뛰기 3.2 m/s', { x: 2.35, z: 0 }, 1.95);
    controls.target.set(0, 0.6, 0); camera.position.set(0, 0.85, 6.6);
  } else if (name === 'crowd') {
    for (let i = 0; i < 300; i++) {
      const p = mk('c' + seed + '-' + i, ['staff', 'lead', 'wf', 'operator'][i % 4]);
      p.lane = i % 20; p.row = Math.floor(i / 20); p.dir = p.row % 2 ? 1 : -1; p.ofs = (i * 0.37) % 14; p.k = 0.9 + (i % 7) * 0.08;
      people.push(p);
    }
    controls.target.set(0, 0, 0); camera.position.set(14, 16, 22);
  } else office();
  controls.update();
}

function office() {
  const D = [[-1.6, -0.2], [0, -0.2], [1.6, -0.2]];
  coffeeCorner(-3.9, 2.2);
  piece('rbox', 3.6, 1.15, -0.4, 0.04, 0.45, 0.7, 0xf2f2f0, Math.PI / 2 * 0); // 화이트보드
  piece('rbox', 0, 0.005, 0.6, 3.6, 0.005, 1.6, 0x2a3346);                     // 깔개
  const lead = mk('lead-' + S.seed, 'lead').at(3.0, 1.4, -2.4);
  const staff = D.map(([x, z], i) => { const p = mk('staff-' + S.seed + '-' + i, i === 1 ? 'wf' : 'staff').at(x, z, 0); p.loco = 'sit'; p.gesture = 'type'; p.seat = [x, z]; p.seatH = seatHeightOf(p.C.skel); desk(x, z, 0, p.seatH); return p; });
  const c1 = mk('cof1-' + S.seed, 'staff').at(-3.55, 1.55, -Math.PI * 0.62), c2 = mk('cof2-' + S.seed, 'guest').at(-4.15, 1.1, Math.PI * 0.32);
  c1.gesture = 'coffee'; c2.gesture = 'coffee'; c1.faceYaw = c1.yaw; c2.faceYaw = c2.yaw;
  const walker = mk('walker-' + S.seed, 'operator').at(-2.5, 3.2, Math.PI / 2);
  people.push(lead, ...staff, c1, c2, walker);
  const [A, B, C] = staff;
  const leadFront = [2.45, 1.15];
  const T = 26;
  const ev = [
    [0.2, () => { lead.faceYaw = -2.3; }],
    [1.5, () => { lead.gesture = 'point'; }], [4.0, () => { lead.gesture = null; }],
    [3.0, () => { C.gesture = 'raise'; C.expr = null; }], [8.0, () => { C.gesture = 'type'; }],
    [5.0, () => { A.loco = 'idle'; A.gesture = 'carry'; A.go([[A.seat[0], A.seat[1] - 0.55], [A.seat[0] + 0.9, 1.25], leadFront], 1.35, Math.atan2(lead.x - leadFront[0], lead.z - leadFront[1]), () => {
      A.gesture = 'give'; lead.faceYaw = Math.atan2(A.x - lead.x, A.z - lead.z);
      setTimeout0(0.5, () => { lead.gesture = 'nod'; }); setTimeout0(1.7, () => { A.gesture = null; A.recent = 'cheer'; A.recentUntil = clock + 1.4; A.go([[A.seat[0] + 0.9, 1.25], [A.seat[0], A.seat[1] - 0.55], A.seat], 1.25, 0, () => { A.loco = 'sit'; A.gesture = 'type'; A.yaw = 0; }); });
    }); }],
    [9.0, () => { B.gesture = 'scratch'; B.recent = 'fail'; B.recentUntil = clock + 2.4; }],
    [12.5, () => { B.gesture = 'think'; }], [15.5, () => { B.gesture = 'type'; }],
    [17.4, () => { B.loco = 'idle'; B.gesture = null; }], [17.8, () => { B.gesture = 'cheer'; B.recent = 'cheer'; B.recentUntil = clock + 2.2; }],
    [18.2, () => { lead.gesture = 'clap'; lead.faceYaw = Math.atan2(B.x - lead.x, B.z - lead.z); }],
    [20.0, () => { B.loco = 'sit'; B.gesture = 'type'; }],
    [21.5, () => { C.gesture = 'stretch'; }], [24.8, () => { C.gesture = 'type'; }],
    [23.0, () => { lead.gesture = 'think'; }], [25.8, () => { lead.gesture = null; }],
  ];
  // 커피 수다: 번갈아 말함
  for (let k = 0; k < 10; k++) ev.push([k * 2.6, () => { c1.talk = k % 2 === 0; c2.talk = k % 2 === 1; (k % 2 ? c2 : c1).expr = k % 3 === 0 ? 'happy' : null; if (k === 4) c2.gesture = 'shrug'; if (k === 5) c2.gesture = 'coffee'; }]);
  // 순찰하는 사람: 사무실 둘레
  const loop = [[-2.5, 3.2], [3.6, 3.2], [3.6, 2.4], [-2.5, 2.4]];
  const patrol = () => walker.go([...loop, [-2.5, 3.2]], 1.2, null, patrol);
  patrol(); walker.gesture = 'phone';
  script = { T, ev, last: -1 };
}
let clock = 0;
const timers = [];
function setTimeout0(sec, fn) { timers.push([clock + sec, fn]); }

// ── 화면 갱신 ──────────────────────────────────────────────────────────
const boneGeo = new THREE.BufferGeometry();
const boneLines = new THREE.LineSegments(boneGeo, new THREE.LineBasicMaterial({ color: 0xffb347, depthTest: false, transparent: true, opacity: 0.95 }));
boneLines.renderOrder = 10; scene.add(boneLines);
const jointPts = new THREE.Points(boneGeo, new THREE.PointsMaterial({ color: 0xff6a3d, size: 6, sizeAttenuation: false, depthTest: false }));
jointPts.renderOrder = 11; scene.add(jointPts);
let bonePos = new Float32Array(0);

function lodOf(p) {
  if (S.lod !== 'auto') return S.lod;
  const d = camera.position.distanceTo(new THREE.Vector3(p.x, 0.9, p.z));
  const px = (0.85 / (d * Math.tan((camera.fov * Math.PI) / 360))) * (innerHeight / 2);
  return px >= 70 ? 'near' : px >= 22 ? 'mid' : 'far';
}

let last = performance.now(), msAvg = 16;
const _v3 = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = S.paused ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now; clock += dt;
  for (let i = timers.length - 1; i >= 0; i--) if (clock >= timers[i][0]) { const f = timers[i][1]; timers.splice(i, 1); f(); }
  const sceneName = $('scene').value;
  if (script) { const t = clock % script.T; if (t < script.last) script.last = -1; for (const [at, fn] of script.ev) if (at > script.last && at <= t) fn(); script.last = t; }
  const t0 = performance.now();
  crowd.begin();
  const cnt = { near: 0, mid: 0, far: 0 };
  let bi = 0;
  const need = people.length * (BONES.length) * 6;
  if (S.bones && bonePos.length < need) { bonePos = new Float32Array(need); boneGeo.setAttribute('position', new THREE.BufferAttribute(bonePos, 3)); }
  people.forEach((p, i) => {
    // 장면별 움직임
    let gesture = p.gesture;
    if (sceneName === 'walk') {
      const R = 3.2, L = 2.4, per = 2 * Math.PI * R + 4 * L;
      const sp = S.speed * p.k;
      p.u = (p.u + (sp * dt) / per) % 1;
      const s = p.u * per; let x, z, yaw;
      if (s < 2 * L) { x = -L + s; z = R; yaw = Math.PI / 2; }
      else if (s < 2 * L + Math.PI * R) { const a = (s - 2 * L) / R; x = L + Math.sin(a) * R; z = Math.cos(a) * R; yaw = Math.PI / 2 + a; }
      else if (s < 4 * L + Math.PI * R) { x = L - (s - 2 * L - Math.PI * R); z = -R; yaw = -Math.PI / 2; }
      else { const a = (s - 4 * L - Math.PI * R) / R; x = -L - Math.sin(a) * R; z = -Math.cos(a) * R; yaw = -Math.PI / 2 + a; }
      p.turnRate = dt > 0 ? angDiff(p.yaw, yaw) / dt : 0;
      p.x = x; p.z = z; p.yaw = yaw; p.loco = 'walk'; p.speed = sp; gesture = S.gesture !== 'auto' ? S.gesture : p.carry;
    } else if (sceneName === 'gait') {
      p.loco = p.gaitLoco; p.speed = p.gaitV * (S.speed / 1.4); p.turnRate = 0; gesture = S.gesture !== 'auto' ? S.gesture : null;
    } else if (sceneName === 'crowd') {
      p.ofs = (p.ofs + p.k * dt) % 14;
      p.x = (p.lane - 9.5) * 1.1; p.z = p.dir * (p.ofs - 7); p.yaw = p.dir > 0 ? 0 : Math.PI; p.loco = 'walk'; p.speed = p.k;
    } else if (sceneName === 'gallery' || sceneName === 'rig' || sceneName === 'styles' || sceneName === 'critters') {
      if (S.gesture === 'auto') { const k = Math.floor(clock / 3.6 + p.gi * 0.37); gesture = sceneName === 'rig' ? (k % 3 === 0 ? null : GALLERY[(k + p.gi) % GALLERY.length]) : GALLERY[(k + p.gi) % GALLERY.length]; }
      else gesture = S.gesture;
      if (gesture === 'type') { p.loco = 'sit'; } else p.loco = 'idle';
      if (p._g !== gesture) { p._g = gesture; p.an.setGesture(null); }
    } else p.step(dt);
    if (sceneName === 'office' && S.gesture !== 'auto') gesture = S.gesture;
    const mood = { v: clamp(S.mood + p.moodBias, -1, 1), e: gesture === 'sleepy' ? 0.1 : S.energy };
    const P = p.an.update(dt, { loco: p.loco, speed: p.speed || S.speed, gesture, mood, look: p.look, turnRate: p.turnRate, seatH: p.seatH, seatFront: 0.22 });
    solve(p.C.skel, P, p.W, { x: p.x, z: p.z, yaw: p.yaw, y: 0 });
    if (p.recent && clock > (p.recentUntil || 0)) p.recent = null;
    const base = p.expr || exprOf({ v: mood.v, e: mood.e, working: gesture === 'type' || gesture === 'typeStand', waiting: gesture === 'raise', stuck: gesture === 'scratch', recent: p.recent || (gesture === 'cheer' ? 'cheer' : null) });
    const face = p.face.update(clock, base, p.talk);
    const lod = lodOf(p); cnt[lod]++;
    crowd.add(p.C, p.W, { lod, face, props: P.props, hair: P.dyn.hair });
    if (S.bones) for (const b of BONES) {
      const par = PARENT[b]; if (!par) continue;
      const a = p.W[par].p, c = p.W[b].p;
      bonePos.set(a, bi); bonePos.set(c, bi + 3); bi += 6;
    }
  });
  const st = crowd.end();
  boneLines.visible = jointPts.visible = S.bones;
  if (S.bones && boneGeo.attributes.position) { boneGeo.setDrawRange(0, bi / 3); boneGeo.attributes.position.needsUpdate = true; boneGeo.computeBoundingSphere(); }
  const ms = performance.now() - t0; msAvg = msAvg * 0.95 + ms * 0.05;
  controls.update();
  renderer.render(scene, camera);
  for (const l of labels) {
    _v3.set(l.p.x, l.dy, l.p.z).project(camera);
    l.el.style.left = ((_v3.x + 1) / 2) * innerWidth + 'px'; l.el.style.top = ((1 - _v3.y) / 2) * innerHeight + 'px';
  }
  $('stats').textContent = `사람 ${st.people} · 그리기 ${st.draws} · 삼각형 ${(st.tris / 1000).toFixed(1)}k · 갱신 ${msAvg.toFixed(2)}ms · 가까이 ${cnt.near} / 중간 ${cnt.mid} / 멀리 ${cnt.far} · 렌더 호출 ${renderer.info.render.calls}`;
}

// ── 조작 ──────────────────────────────────────────────────────────────
for (const g of Object.keys(GESTURES)) { const o = document.createElement('option'); o.value = g; o.textContent = g; $('gesture').appendChild(o); }
$('scene').value = Q.get('scene') || 'styles';
$('lod').value = S.lod; $('bones').checked = S.bones;
$('scene').onchange = () => build($('scene').value);
$('gesture').onchange = (e) => { S.gesture = e.target.value; for (const p of people) p.an.setGesture(null); };
$('speed').oninput = (e) => { S.speed = +e.target.value; };
$('mood').oninput = (e) => { S.mood = +e.target.value; };
$('energy').oninput = (e) => { S.energy = +e.target.value; };
$('heads').onchange = (e) => { S.heads = e.target.value === 'style' ? null : +e.target.value; build($('scene').value); };
for (const id of STYLE_IDS) { const o = document.createElement('option'); o.value = id; o.textContent = STYLES[id].name; $('style').appendChild(o); }
$('style').value = S.style;
$('style').onchange = (e) => { S.style = e.target.value; build($('scene').value); };
$('lod').onchange = (e) => { S.lod = e.target.value; };
$('bones').onchange = (e) => { S.bones = e.target.checked; };
$('shadows').onchange = (e) => { renderer.shadowMap.enabled = e.target.checked; crowd.setShadows(e.target.checked); for (const m of props.children) m.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); };
$('theme').onclick = () => { const h = document.documentElement; h.setAttribute('data-theme', h.getAttribute('data-theme') === 'light' ? 'dark' : 'light'); applyTheme(); };
$('reseed').onclick = () => { S.seed++; build($('scene').value); };
$('pause').onclick = (e) => { S.paused = !S.paused; e.target.textContent = S.paused ? '다시 재생' : '일시정지'; };
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
build($('scene').value);
requestAnimationFrame(frame);
window.__studio = { get people() { return people; }, crowd, S, renderer, camera, controls, build: (n) => { $('scene').value = n; build(n); } };
