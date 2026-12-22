// Poly Studio 캐릭터 조절기 — 화풍 값(style-core)을 슬라이더로 바꾸며 바로 본다. 서버 없이 정적 페이지(아티팩트로도 올림).
//   화풍 객체를 characterOf 에 그대로 넘긴다 → 리그 비율·스킨 부위·걸음새·음영·외곽선이 한꺼번에 바뀜.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { solve } from './rig-core.mjs';
import { Animator, seatHeightOf } from './motion-core.mjs';
import { characterOf } from './skin-core.mjs';
import { Face, exprOf, EXPRS } from './face-core.mjs';
import { StudioCrowd } from './studio-crowd.js';
import { geometry } from './studio-geo.js';
import { STYLES, STYLE_IDS } from './style-core.mjs';

{
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const KEY = 'polystudio.tuner.v1';

// ── 조절 항목 ─────────────────────────────────────────────────────────
const GROUPS = [
  ['비율', [
    ['heads', '등신', 2.5, 6.5, 0.1], ['hScale', '키', 0.7, 1.1, 0.01], ['headW', '머리 폭', 0.85, 1.45, 0.01],
    ['legK', '다리 길이', 0.7, 1.1, 0.01], ['neck', '목 길이', 0.1, 1.2, 0.05], ['shoulder', '어깨 폭', 0.7, 1.2, 0.01],
    ['bodyD', '몸 두께', 0.8, 1.5, 0.01], ['limbR', '팔 굵기', 0.8, 1.9, 0.01], ['legR', '다리 굵기', 0.8, 1.6, 0.01], ['foot', '신발 크기', 0.8, 1.6, 0.01], ['ears', '귀 크기', 0, 1.4, 0.05],
  ]],
  ['모양', [
    ['round', '둥근 머리', 'bool'],
    ['hand', '손', [['box', '손바닥+엄지'], ['mitt', '동그란 손']]],
    ['eye', '눈', [['dot', '점 눈'], ['shine', '반짝 눈'], ['big', '큰 눈'], ['bean', '콩 눈']]],
    ['eyeV', '눈 높이', 0.36, 0.55, 0.01],
  ]],
  ['색과 선', [
    ['shade', '음영', [['flat', '각진 면'], ['smooth', '매끈'], ['toon', '만화 3단']]],
    ['outline', '외곽선', 0, 0.02, 0.001], ['pastel', '파스텔', 0, 0.4, 0.01],
  ]],
  ['움직임', [['bounce', '출렁임', 0.6, 2.2, 0.05], ['armAmp', '팔 흔들기', 0.6, 1.8, 0.05], ['stride', '보폭', 0.8, 1.4, 0.02]]],
];
const ALL = GROUPS.flatMap((g) => g[1]);

let base = 'chibi', cur = { ...STYLES[base] };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && STYLES[s.base]) { base = s.base; cur = { ...STYLES[base], ...s.v }; } } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ base, v: cur })); } catch {} };

// ── 서랍(UI) ──────────────────────────────────────────────────────────
$('presets').innerHTML = STYLE_IDS.map((id) => `<button data-id="${id}" aria-pressed="${id === base}"><b>${STYLES[id].name}</b><span>${STYLES[id].note}</span></button>`).join('');
$('groups').innerHTML = GROUPS.map(([title, items]) => `<h2>${title}</h2>` + items.map(([k, name, a, b, st]) => {
  if (a === 'bool') return `<label class="tog"><input type="checkbox" id="p-${k}"> ${name}</label>`;
  if (Array.isArray(a)) return `<div class="row sel" id="r-${k}"><label for="p-${k}">${name}</label><select id="p-${k}">${a.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  return `<div class="row" id="r-${k}"><label for="p-${k}">${name}</label><input type="range" id="p-${k}" min="${a}" max="${b}" step="${st}"><output id="v-${k}"></output></div>`;
}).join('')).join('');
const fmt = (k, v) => (k === 'outline' ? v.toFixed(3) : (+v).toFixed(2));
function syncUI() {
  for (const [k, , a] of ALL) {
    const el = $('p-' + k);
    if (a === 'bool') el.checked = !!cur[k]; else el.value = cur[k];
    if (typeof a === 'number') { $('v-' + k).textContent = fmt(k, cur[k]); $('r-' + k).classList.toggle('chg', Math.abs(cur[k] - STYLES[base][k]) > 1e-9); }
  }
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.id === base));
  $('json').textContent = JSON.stringify(Object.fromEntries(ALL.map(([k]) => [k, cur[k]])), null, 0).replace(/,"/g, ', "');
}
for (const [k, , a] of ALL) {
  const el = $('p-' + k);
  el.addEventListener(a === 'bool' || Array.isArray(a) ? 'change' : 'input', () => {
    cur[k] = a === 'bool' ? el.checked : Array.isArray(a) ? el.value : +el.value;
    syncUI(); save(); dirty = true;
  });
}
$('presets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; base = b.dataset.id; cur = { ...STYLES[base] }; syncUI(); save(); dirty = true; });
$('reset').onclick = () => { cur = { ...STYLES[base] }; syncUI(); save(); dirty = true; };
let seed = 0;
$('reseed').onclick = () => { seed++; dirty = true; };
$('copy').onclick = async () => {
  const txt = `Poly Studio 화풍 (출발점 ${STYLES[base].name})\n` + $('json').textContent;
  try { await navigator.clipboard.writeText(txt); $('msg').textContent = '복사했습니다. 대화창에 붙여 넣어 주세요.'; }
  catch { $('msg').textContent = '복사가 막혔습니다. 아래 값을 직접 선택해 복사해 주세요.'; }
};
for (const e of EXPRS) { const o = document.createElement('option'); o.value = e; o.textContent = e; $('expr').appendChild(o); }
let mood = 0.3;
$('mood').oninput = (e) => { mood = +e.target.value; $('moodV').textContent = mood.toFixed(2); };
const seg = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; for (const x of $(id).children) x.setAttribute('aria-pressed', String(x === b)); fn(b.dataset.v); });
let mode = 'line', camMode = 'full';
seg('mode', (v) => { mode = v; dirty = true; });
seg('cam', (v) => { camMode = v; frameCam(); });
syncUI();

// ── 무대 ──────────────────────────────────────────────────────────────
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement); $('wait').remove();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c2d3, 2.0);
const sun = new THREE.DirectionalLight(0xfff4e6, 1.8);
sun.position.set(3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 25 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(hemi, sun);
const floorMat = new THREE.MeshLambertMaterial({ color: 0xe9e2d6 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const props = new THREE.Group(); scene.add(props);
const crowd = new StudioCrowd(scene, { cap: 32 }); crowd.setShadows(true);
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function theme() {
  const d = dark();
  scene.background = new THREE.Color(d ? 0x1a2233 : 0xcfe3f5);
  floorMat.color.set(d ? 0x283246 : 0xe9e2d6);
  hemi.groundColor.set(d ? 0x1a2233 : 0xb8c2d3); hemi.intensity = d ? 1.6 : 2.0;
}
theme();
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);

const furn = (c) => new THREE.MeshLambertMaterial({ color: c, vertexColors: true, flatShading: true });
function box(key, x, y, z, sx, sy, sz, c) { const m = new THREE.Mesh(geometry(key), furn(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; props.add(m); }
function desk(x, z, seat = 0.475) { // seat = 방석 윗면(앉는 사람 다리에 맞춤)
  box('rbox', x, 0.735, z + 0.62, 0.62, 0.022, 0.32, 0xb98a5e);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('rbox', x + sx * 0.56, 0.36, z + 0.62 + sz * 0.24, 0.018, 0.36, 0.018, 0x5b6270);
  box('rbox', x, 0.77, z + 0.52, 0.17, 0.008, 0.12, 0x2c313b); box('rbox', x, 0.88, z + 0.66, 0.17, 0.11, 0.008, 0x2c313b);
  box('rbox', x, seat - 0.035, z, 0.23, 0.035, 0.22, 0x2f3542); box('rbox', x, seat + 0.265, z - 0.24, 0.21, 0.19, 0.035, 0x2f3542);
  box('limbS', x, seat - 0.055, z, 0.025, seat - 0.1, 0.025, 0x8a93a3);
}

// ── 사람 ──────────────────────────────────────────────────────────────
const CAST = [[21, 'lead'], [11, 'staff'], [1, 'staff'], [40, 'staff'], [6, 'lead'], [16, 'staff']];
const LOOP = ['wave', 'nod', 'cheer', 'think', 'clap', 'shrug', 'stretch', 'point', 'coffee', 'scratch', null, null];
let people = [], dirty = true, clock = 0;
function build() {
  dirty = false;
  for (const c of [...props.children]) props.remove(c);
  const st = { ...cur };
  people = CAST.map(([n, role], i) => {
    const C = characterOf('cmp' + (n + seed * 60), role, { style: st, heads: null });
    return { C, an: new Animator(C.skel, C.seed), face: new Face(C.seed), W: {}, i, x: 0, z: 0, yaw: 0, u: i / CAST.length };
  });
  if (mode === 'line') people.forEach((p, i) => { p.x = (i - 2.5) * 0.72; p.z = i % 2 ? -0.25 : 0.1; });
  if (mode === 'desk') {
    people.forEach((p, i) => { p.x = (i % 3 - 1) * 1.5; p.z = i < 3 ? 0 : 1.7; p.yaw = i < 3 ? 0 : Math.PI; });
    for (let i = 0; i < 3; i++) desk((i - 1) * 1.5, 0, (people[i].seatH = seatHeightOf(people[i].C.skel)));
  }
  frameCam();
}
function frameCam() {
  const H = people.length ? people.reduce((a, p) => a + p.C.skel.H, 0) / people.length : 1.5;
  const hh = people.length ? people[0].C.skel.headH : 0.3;
  if (camMode === 'face') {
    const p = people[1] || { x: 0, z: 0 };
    const y = (mode === 'desk' ? 0.44 + H * 0.5 : H) - hh * 0.55;
    controls.target.set(p.x, y, p.z); camera.position.set(p.x + 0.25, y + 0.08, p.z + 1.25 + hh * 1.2);
  } else if (mode === 'walk') { controls.target.set(0, 0.45, 0); camera.position.set(0, 3.4, 6.4); }
  else if (mode === 'run') { controls.target.set(0, 0.45, 0); camera.position.set(0, 4.2, 7.8); }
  else if (mode === 'desk') { controls.target.set(0, 0.6, 0.8); camera.position.set(2.6, 2.6, 4.6); }
  else { // 줄 전체(폭 ≈ 4.6m)가 화면 가로에 들어오는 거리
    const hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const d = Math.max(4.4, 2.5 / Math.tan(hf) + 0.6, H * 2.4);
    controls.target.set(0, H * 0.48, 0); camera.position.set(0.4, H * 0.62, d);
  }
  controls.update();
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  if (camMode === 'full' && mode === 'line') frameCam();
}
const ro = new ResizeObserver(resize); ro.observe(stage); resize();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (dirty) build();
  crowd.begin();
  const exprPick = $('expr').value;
  for (const p of people) {
    let loco = 'idle', speed = 0, gesture = null, turn = 0, talk = false;
    if (mode === 'walk') {
      const R = 2.2, sp = 1.0 + (p.i % 3) * 0.25;
      p.u = (p.u + (sp * dt) / (2 * Math.PI * R)) % 1;
      const a = p.u * Math.PI * 2;
      turn = sp / R;
      p.x = R * Math.sin(a); p.z = R * Math.cos(a); p.yaw = a + Math.PI / 2;
      loco = 'walk'; speed = sp; gesture = p.i === 1 ? 'carry' : p.i === 4 ? 'phone' : null;
    } else if (mode === 'run') { // 뛰기: 큰 원을 돎(빠르기 조금씩 다르게)
      const R = 3.0, sp = 2.9 + (p.i % 3) * 0.25;
      p.u = (p.u + (sp * dt) / (2 * Math.PI * R)) % 1;
      const a = p.u * Math.PI * 2;
      turn = sp / R;
      p.x = R * Math.sin(a); p.z = R * Math.cos(a); p.yaw = a + Math.PI / 2;
      loco = 'run'; speed = sp;
    } else if (mode === 'desk') {
      if (p.i < 3) { loco = 'sit'; gesture = Math.floor(clock / 4 + p.i) % 4 === 3 ? 'stretch' : 'type'; }
      else { gesture = 'coffee'; talk = Math.floor(clock / 2.4) % 3 === p.i - 3; }
    } else gesture = LOOP[Math.floor(clock / 3.4 + p.i * 2.3) % LOOP.length];
    const m = { v: mood, e: gesture === 'stretch' ? 0.5 : 0.85 };
    const P = p.an.update(dt, { loco, speed, gesture, mood: m, look: [0, 0], turnRate: turn, seatH: p.seatH ?? 0.475, seatFront: 0.22 });
    solve(p.C.skel, P, p.W, { x: p.x, z: p.z, yaw: p.yaw, y: 0 });
    const baseExpr = exprPick !== 'auto' ? exprPick : exprOf({ v: m.v, e: m.e, working: gesture === 'type', recent: gesture === 'cheer' || gesture === 'clap' ? 'cheer' : null, stuck: gesture === 'scratch' });
    crowd.add(p.C, p.W, { lod: 'near', face: exprPick !== 'auto' ? baseExpr : p.face.update(clock, baseExpr, talk), props: P.props, hair: P.dyn.hair });
  }
  const s = crowd.end();
  controls.update();
  renderer.render(scene, camera);
  const tri = people.length ? Math.round(s.tris / people.length) : 0;
  $('stat').textContent = `사람마다 삼각형 ${tri.toLocaleString()} · 그리기 ${s.draws} · 끌기 = 돌리기, 휠 = 확대`;
}
requestAnimationFrame(frame);
}
