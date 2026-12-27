// 폴리 스튜디오 책상 세트 — 순수 형상·자리 규칙(DOM·three 없음). .
//   디자인: 3D Builds 시안(책상 1.3×0.7×0.92 m·버섯 스탠드·머그·새싹 화분·발바닥 발판)의 치수를 그대로 쓰되 화면용으로 면을 다시 나눔(시안 표시용 약 21,700 → 1,000 삼각형 아래).
//   좌표(책상 지역): x = 직원 왼쪽(u), y = 위, z = 직원 앞(v, 모니터 쪽) — 직원은 +z 를 본다(vx-effort-core leftAxis(0, 1)). 원점 = 책상 가운데 바닥, 소품은 놓이는 면 가운데.
//   고리(ring)는 위에서 봐서 (sin a, cos a) 의 a 가 늘어나는 순서 → 아래에서 위로 쌓으면 면이 바깥을 본다.
const TAU = Math.PI * 2;
export const DESK_Y = 0.92, SLAB = 0.04; // 상판 윗면(props.js DESK_TOP 과 같음)·두께
export const DESK_SIZE = { staff: { w: 1.3, d: 0.7 }, aux: { w: 1.1, d: 0.7 }, lead: { w: 2.0, d: 0.9 } };

/** 색 이름 → 테마 색. 라이트 = 시안 색, 다크 = 같은 나무를 저녁빛으로 조금 깊게 */
export const DESK_HEX = {
  light: { wood: '#c9a57e', woodEdge: '#b48d64', leg: '#5d6878', stem: '#9c7a55', shade: '#fff0c8', mug: '#e9776a', coffee: '#6b4423', pot: '#d98b5f', soil: '#6b4a35', leaf: '#5fae6b', stool: '#e0b88a', paw: '#a9794f', white: '#ffffff', warm: '#ffd9a0' },
  dark: { wood: '#b08a64', woodEdge: '#947050', leg: '#4c566a', stem: '#8a6a49', shade: '#e6d8b4', mug: '#d96a5e', coffee: '#54361c', pot: '#c47a52', soil: '#543a2a', leaf: '#4f9a5c', stool: '#c69f74', paw: '#8d6440', white: '#ffffff', warm: '#ffd9a0' },
};

class Mesh {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, key) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9) return; // 극점의 넓이 0 면은 버림
    this.p.push(...a, ...b, ...c); this.c.push(key, key, key);
  }
  /** 가운데 o 에서 바깥을 보게 */
  triOut(a, b, c, o, key) {
    const n = cross(sub(b, a), sub(c, a));
    if (dot(n, sub(a, o)) >= 0) this.tri(a, b, c, key); else this.tri(a, c, b, key);
  }
  loft(rings, key) {
    for (let i = 0; i + 1 < rings.length; i++) {
      const B = rings[i], T = rings[i + 1], k = Array.isArray(key) ? key[i] : key;
      for (let j = 0; j < B.length; j++) { const n = (j + 1) % B.length; this.tri(B[j], B[n], T[n], k); this.tri(B[j], T[n], T[j], k); }
    }
  }
  cap(ring, key, up = true) { for (let j = 1; j + 1 < ring.length; j++) up ? this.tri(ring[0], ring[j], ring[j + 1], key) : this.tri(ring[0], ring[j + 1], ring[j], key); }
  /** 회전체: 옆모습 [[r, y], …] 아래 가운데 → 바깥 → 위(→ 안쪽) 순서. key 하나 또는 구간마다 */
  lathe(prof, n, key, ox = 0, oy = 0, oz = 0) {
    this.loft(prof.map(([r, y]) => Array.from({ length: n }, (_, j) => { const a = (j / n) * TAU; return [ox + r * Math.sin(a), oy + y, oz + r * Math.cos(a)]; })), key);
  }
  box(x0, y0, z0, x1, y1, z1, key) {
    const r = (y) => [[x1, y, z1], [x1, y, z0], [x0, y, z0], [x0, y, z1]];
    this.loft([r(y0), r(y1)], key); this.cap(r(y1), key); this.cap(r(y0), key, false);
  }
  done() { return { pos: new Float32Array(this.p), nor: creasedNormals(this.p, this.c), key: this.c, tris: this.c.length / 3 }; }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 꺾임이 deg 보다 작은 이웃 면끼리만 법선을 섞음 — 적은 면으로 둥글게, 모서리는 또렷하게 */
export function creasedNormals(p, key, deg = 40) {
  const nt = p.length / 9, cos = Math.cos((deg * Math.PI) / 180), F = [], at = new Map(), out = new Float32Array(p.length);
  const id = (i) => `${Math.round(p[i] * 1e5)},${Math.round(p[i + 1] * 1e5)},${Math.round(p[i + 2] * 1e5)}`;
  for (let t = 0; t < nt; t++) {
    const v = (k) => [p[t * 9 + k * 3], p[t * 9 + k * 3 + 1], p[t * 9 + k * 3 + 2]];
    const n = cross(sub(v(1), v(0)), sub(v(2), v(0))), l = Math.hypot(...n) || 1;
    F.push({ n, u: [n[0] / l, n[1] / l, n[2] / l] });
    for (let k = 0; k < 3; k++) { const s = id(t * 9 + k * 3); if (!at.has(s)) at.set(s, []); at.get(s).push(t); }
  }
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const i = t * 9 + k * 3; let x = 0, y = 0, z = 0;
    for (const o of at.get(id(i))) if (key[o * 3] === key[t * 3] && dot(F[o].u, F[t].u) > cos) { x += F[o].n[0]; y += F[o].n[1]; z += F[o].n[2]; }
    const l = Math.hypot(x, y, z) || 1; out[i] = x / l; out[i + 1] = y / l; out[i + 2] = z / l;
  }
  return out;
}

/** 둥근 네모 고리(높이 y) */
function rrect(w, d, r, seg, y) {
  const out = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) for (let i = 0; i <= seg; i++) {
    const a = (a0 + i / seg) * (Math.PI / 2);
    out.push([sx * (w / 2 - r) + r * Math.sin(a), y, sz * (d / 2 - r) + r * Math.cos(a)]);
  }
  return out;
}
/** z 로 긴 알약 고리(가운데 x) */
function capsule(x, half, r, seg, y) {
  const out = [];
  for (const [sz, a0] of [[1, -1], [-1, 1]]) for (let i = 0; i <= seg; i++) { const a = (a0 + (2 * i) / seg) * (Math.PI / 2); out.push([x + r * Math.sin(a), y, sz * half + r * Math.cos(a)]); }
  return out;
}

/** 책상(상판 + 기둥 다리·발·가로대). kind = 'staff' | 'aux' | 'lead'(앞 가림판) */
export function deskMesh(kind = 'staff') {
  const { w, d } = DESK_SIZE[kind], m = new Mesh(), y1 = DESK_Y, y0 = y1 - SLAB, b = 0.012, R = 0.11, S = 4;
  const slab = [rrect(w - 2 * b, d - 2 * b, R - b, S, y0), rrect(w, d, R, S, y0 + b), rrect(w, d, R, S, y1 - b), rrect(w - 2 * b, d - 2 * b, R - b, S, y1)];
  m.loft(slab, 'woodEdge'); m.cap(slab[3], 'wood'); m.cap(slab[0], 'woodEdge', false);
  const sx = w / 2 - 0.16, half = d / 2 - 0.095;
  for (const s of [-1, 1]) {
    const foot = [capsule(s * sx, half, 0.055, 4, 0), capsule(s * sx, half, 0.055, 4, 0.03), capsule(s * sx, half - 0.004, 0.038, 4, 0.045)];
    m.loft(foot, 'leg'); m.cap(foot[2], 'leg');
    m.lathe([[0.045, 0.04], [0.045, y0]], 10, 'leg', s * sx);
  }
  m.box(-sx, y0 - 0.18, -0.02, sx, y0 - 0.06, 0.02, 'leg');
  if (kind === 'lead') m.box(-(w / 2 - 0.2), 0.3, d / 2 - 0.07, w / 2 - 0.2, 0.78, d / 2 - 0.03, 'leg');
  return m.done();
}
/** 버섯 스탠드 받침(아래가 퍼진 줄기) */
export const LAMP = { stem: 0.2, dome: 0.115, r: 0.115, on: '#ffe0a8', light: 0.4 }; // on = 켜진 갓 색, light = 진짜 빛 높이(상판 위)
export function lampStemMesh() {
  const m = new Mesh();
  m.lathe([[0.075, 0], [0.075, 0.014], [0.046, 0.028], [0.029, 0.05], [0.024, 0.075], [0.024, LAMP.stem + 0.004]], 10, 'stem');
  return m.done();
}
/** 버섯 갓(원점 = 갓 아래 가운데). lit = 켜진 갓: 색은 인스턴스 색이 정하고 꼭대기로 갈수록 살짝 다른 밝기 */
export function lampShadeMesh(lit = false) {
  const m = new Mesh(), r = LAMP.r, h = LAMP.dome;
  m.lathe([[0, 0.004], [r - 0.014, 0], [r, 0.016], [r * 0.9, h * 0.52], [r * 0.6, h * 0.86], [0, h]], 12, lit ? ['white', 'white', 'white', 'warm', 'warm'] : 'shade');
  return m.done();
}
/** 머그(손잡이는 직원 오른쪽 앞) */
export function mugMesh() {
  const m = new Mesh(), r = 0.046, h = 0.096;
  m.lathe([[r - 0.01, 0], [r, 0.012], [r, h], [r - 0.008, h], [r - 0.008, h - 0.014], [0, h - 0.014]], 10, ['mug', 'mug', 'mug', 'mug', 'coffee']);
  const dir = [-0.8, -0.6], at = (o, y) => [dir[0] * o, y, dir[1] * o];
  const path = [[r - 0.004, h * 0.76, 0, 1], [r + 0.024, h * 0.74, 0.7, 0.7], [r + 0.032, h * 0.5, 1, 0], [r + 0.024, h * 0.26, 0.7, -0.7], [r - 0.004, h * 0.24, 0, -1]];
  const side = [-dir[1], dir[0]], q = 0.0075;
  const sec = path.map(([o, y, no, ny]) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, s]) => { const c = at(o + no * q * a, y + ny * q * a); return [c[0] + side[0] * q * s, c[1], c[2] + side[1] * q * s]; }));
  for (let i = 0; i + 1 < sec.length; i++) {
    const c0 = at(path[i][0], path[i][1]), c1 = at(path[i + 1][0], path[i + 1][1]), o = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2, (c0[2] + c1[2]) / 2];
    for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; m.triOut(sec[i][j], sec[i][n], sec[i + 1][n], o, 'mug'); m.triOut(sec[i][j], sec[i + 1][n], sec[i + 1][j], o, 'mug'); }
  }
  return m.done();
}
/** 새싹 화분(둥근 토분 + 줄기 + 도톰한 잎 셋) */
export function plantMesh() {
  const m = new Mesh(), r = 0.075, h = 0.115;
  m.lathe([[r * 0.68, 0], [r * 0.9, h * 0.3], [r, h * 0.62], [r, h], [r - 0.012, h], [r - 0.012, h - 0.014], [0, h - 0.014]], 10, ['pot', 'pot', 'pot', 'pot', 'pot', 'soil']);
  m.lathe([[0.012, h - 0.016], [0.01, h + 0.045]], 5, 'leaf');
  const lean = (48 * Math.PI) / 180, L = 0.17, W = 0.04, T = 0.009;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4, hx = Math.sin(a), hz = Math.cos(a);
    const along = [hx * Math.cos(lean), Math.sin(lean), hz * Math.cos(lean)], wide = [hz, 0, -hx], n = cross(wide, along);
    const P = (t, s, k) => [0, 1, 2].map((q) => (q === 1 ? h + 0.028 : 0) + along[q] * L * t + wide[q] * W * s + n[q] * T * k);
    const rim = [P(0, 0, 0), P(0.28, 0.8, 0), P(0.55, 1, 0), P(0.82, 0.62, 0), P(1, 0, 0), P(0.82, -0.62, 0), P(0.55, -1, 0), P(0.28, -0.8, 0)], o = P(0.5, 0, 0);
    for (const k of [1, -1]) for (let j = 0; j < 8; j++) m.triOut(rim[j], rim[(j + 1) % 8], P(0.5, 0, k), o, 'leaf');
  }
  return m.done();
}
/** 아치 발판 — 높이 1(그릴 때 y 배율 = 발판 높이). 발 디딜 깊이 0.4 */
export const STOOL = { w: 0.52, d: 0.4 };
export function stoolMesh() {
  const m = new Mesh(), { w, d } = STOOL, r = 0.05, S = 3;
  const top = [rrect(w, d, r, S, 0.6), rrect(w, d, r, S, 0.93), rrect(w - 0.028, d - 0.028, r - 0.014, S, 1)];
  m.loft(top, 'stool'); m.cap(top[2], 'stool'); m.cap(top[0], 'stool', false);
  const leg = [[0, 0.16], [0.36, 0.16], [0.5, 0.135], [0.6, 0.08]].map(([y, xi]) => [...rrect(w, d, r, S, y).slice(0, (S + 1) * 2), [xi, y, -d / 2], [xi, y, d / 2]]); // 안쪽 면이 위로 갈수록 벌어져 아치
  m.loft(leg, 'stool'); m.loft(leg.map((g) => g.map(([x, y, z]) => [-x, y, z]).reverse()), 'stool');
  const dot2 = (x, z, rx, rz, n) => m.cap(Array.from({ length: n }, (_, j) => { const a = (j / n) * TAU; return [x + rx * Math.sin(a), 1.012, z + rz * Math.cos(a)]; }), 'paw');
  dot2(0, -0.03, 0.058, 0.042, 9); for (const [x, z, q] of [[-0.055, 0.04, 0.02], [0, 0.062, 0.022], [0.055, 0.04, 0.02]]) dot2(x, z, q, q, 6);
  return m.done();
}

/**
 * 소품 자리(책상 지역 u = 왼쪽, v = 앞). 스탠드 = 오른쪽 뒤, 화분 = 왼쪽 뒤, 머그 = 오른쪽 앞.
 * 뒤 가운데(발광대)·가운데(손)·모니터 판은 비운다. 팀장 책상은 컨텍스트 서류 더미(props.js drawCtxWear: |u| 0.45～0.89, v < 0)를 피해 더 뒤로.
 * pool = 상판 위 빛 웅덩이 가운데·반지름.
 */
export function deskSpots(kind = 'staff') {
  const hw = DESK_SIZE[kind].w / 2;
  if (kind === 'lead') return { lamp: { u: -0.86, v: 0.2 }, plant: { u: 0.86, v: 0.2 }, mug: { u: -0.4, v: -0.16 }, pool: { u: -0.62, v: 0.02, r: 0.4 } };
  const e = kind === 'aux' ? 0.13 : 0.18;
  return { lamp: { u: -(hw - e), v: 0.1 }, plant: { u: hw - (kind === 'aux' ? 0.13 : 0.16), v: 0.1 }, mug: { u: -(hw - 0.24), v: -0.15 }, pool: { u: -(hw - 0.36), v: -0.05, r: Math.min(0.36, hw * 0.55) } };
}

/**
 * 자리 분위기(deskProps 결과)를 폴리 스튜디오 소품으로 나눔: 머그 상자 → 머그 모델 자리, 스탠드 상자(기둥·갓) → 버섯 스탠드 색(lamp), 나머지(서류·캔·메모지·빛 웅덩이)는 상자 그대로.
 * 단계를 모르거나 medium 이면 머그 하나. 편한 자리(low)는 캔이 머그를 대신함. 서류가 쌓이는 xhigh 이상은 화분을 치움.
 */
export function splitProps(P, level, spots) {
  const items = [], mugs = [];
  for (const it of (P && P.items) || []) {
    if (it.c === 'mug') mugs.push({ u: it.u, v: it.v });
    else if (it.c !== 'coffee' && !it.pole && !it.bulb) items.push(it);
  }
  if (!mugs.length && level !== 1) mugs.push(spots.mug);
  return { items, mugs, plant: !(level >= 4), lamp: (P && P.lamp) || null };
}
