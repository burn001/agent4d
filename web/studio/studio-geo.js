// Poly Studio 형상 생성(three) — 사람 부위·머리카락·소품 형상을 코드로 만든다(외부 모델 파일 없음).
//   설계: design.md. 단위·원점은 skin-core.mjs 머리말. 모서리 음영(AO)은 정점 색에 굽는다(실행 비용 0).
//   LOD: near(기본) · lo(면을 줄인 판 — 중간·먼 거리). 모두 비색인(non-indexed) — 평면 음영이라 정점 공유가 필요 없고,
//   머리는 삼각형마다 얼굴 UV 를 따로 정하기 위해서다.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

/** 고리 격자 → 비색인 BufferGeometry. ring(i) = 정점 배열(radial+1 개, 끝 = 처음과 같은 자리), 극점이면 하나 */
function fromRings(rings, { uvOf = null, aoOf = null } = {}) {
  const pos = [], col = [], uv = [];
  const push = (v) => {
    pos.push(v[0], v[1], v[2]);
    const a = aoOf ? aoOf(v) : 1; col.push(a, a, a);
  };
  const tri = (a, b, c) => {
    push(a); push(b); push(c);
    if (uvOf) { const t = uvOf(a, b, c); uv.push(...t); }
  };
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    const n = Math.max(A.length, B.length) - 1;
    for (let j = 0; j < n; j++) {
      const a0 = A.length === 1 ? A[0] : A[j], a1 = A.length === 1 ? A[0] : A[j + 1];
      const b0 = B.length === 1 ? B[0] : B[j], b1 = B.length === 1 ? B[0] : B[j + 1];
      if (A.length !== 1) tri(a0, b0, a1);
      if (B.length !== 1) tri(a1, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uvOf) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** 회전체: profile [[y, r], …] (위 → 아래 또는 아래 → 위 순서 그대로 고리), a = 0 이 앞(+Z) */
function lathe(profile, radial, { sx = null, sz = null, aoY = null } = {}) {
  if (profile[0][0] < profile[profile.length - 1][0]) profile = profile.slice().reverse(); // 위 → 아래 순서여야 면이 바깥을 봄
  const rings = profile.map(([y, r]) => {
    if (r <= 1e-6) return [[0, y, 0]];
    const ring = [];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      const kx = sx ? sx(a, y) : 1, kz = sz ? sz(a, y) : 1;
      ring.push([r * Math.sin(a) * kx, y, r * Math.cos(a) * kz]);
    }
    return ring;
  });
  return fromRings(rings, { aoOf: aoY ? (v) => aoY(v[1], v) : null });
}

// ── 사람 부위 ────────────────────────────────────────────────────────
function limb(radial, lo) {
  const p = lo
    ? [[0.06, 0], [0, 1], [-1, 0.78], [-1.06, 0]]
    : [[0.09, 0], [0.05, 0.8], [0, 1], [-0.3, 0.96], [-0.7, 0.84], [-1, 0.76], [-1.05, 0.55], [-1.09, 0]];
  return lathe(p, radial, { aoY: (y) => 0.8 + 0.2 * smooth((-y) / 0.18) * smooth((1.06 + y) / 0.18) });
}
function limbS(radial, lo) {
  const p = lo ? [[0.06, 0], [0, 1], [-1, 1], [-1.06, 0]] : [[0.08, 0], [0.06, 0.6], [0.03, 0.9], [0, 1], [-1, 1], [-1.03, 0.9], [-1.06, 0.6], [-1.08, 0]];
  return lathe(p, radial, { aoY: (y) => 0.86 + 0.14 * smooth((-y) / 0.2) });
}
function chest(radial, lo) {
  const p = lo
    ? [[-0.02, 0], [0, 0.68], [0.55, 1], [0.9, 0.9], [1.02, 0]]
    : [[-0.02, 0], [0, 0.68], [0.22, 0.86], [0.55, 1], [0.8, 1], [0.93, 0.86], [1.0, 0.5], [1.02, 0]]; // 아래는 배 안으로 들어감
  return lathe(p, radial, {
    // 어깨 선반: 위쪽 옆구리를 넓혀 팔 뿌리를 덮음 — 팔 윗머리가 어깨 위로 혹처럼 솟지 않게(12.11.)
    sx: (a, y) => 1 + 0.2 * smooth((y - 0.5) / 0.38) * Math.sin(a) ** 2,
    sz: (a) => (Math.cos(a) < 0 ? 0.9 : 1.02),
    aoY: (y) => 0.86 + 0.14 * smooth(y / 0.25),
  });
}
function abdomen(radial, lo) {
  const p = lo ? [[-0.02, 0], [0, 0.94], [1, 1.0], [1.02, 0]] : [[-0.02, 0], [0, 0.94], [0.5, 0.96], [1, 1.0], [1.02, 0]];
  return lathe(p, radial, { sz: (a) => (Math.cos(a) < 0 ? 0.9 : 1.04), aoY: () => 0.96 });
}
/** 둥근 화풍 배: 아래(골반 쪽)가 넓고 위(가슴 쪽)로 오므라드는 콩 모양 — 가슴이 좁아도 턱 없이 이어짐 */
function belly(radial, lo) {
  const p = lo ? [[-0.02, 0], [0, 0.9], [0.4, 1.0], [1, 0.74], [1.03, 0]] : [[-0.02, 0], [0, 0.9], [0.18, 0.98], [0.42, 1.0], [0.68, 0.93], [0.9, 0.8], [1, 0.72], [1.03, 0]];
  return lathe(p, radial, { sz: (a) => (Math.cos(a) < 0 ? 0.92 : 1.04), aoY: () => 0.97 });
}
function pelvis(radial, lo) {
  const p = lo ? [[-0.02, 0], [0, 0.4], [0.35, 0.95], [1, 0.94], [1.02, 0]] : [[-0.02, 0], [0, 0.35], [0.14, 0.75], [0.4, 0.97], [0.8, 0.99], [1, 0.94], [1.02, 0]];
  return lathe(p, radial, { sz: (a) => (Math.cos(a) < 0 ? 1.05 : 0.95), aoY: (y) => 0.74 + 0.26 * smooth(y / 0.4) });
}
function cone(radial) {
  return lathe([[0, 0], [0, 1], [0.35, 0.93], [0.7, 0.86], [1, 0.82], [1.01, 0]], radial, { aoY: (y) => 0.8 + 0.2 * smooth(y / 0.5) });
}
/** 뾰족한 원뿔(아래 y 0 반지름 1 → 위 y 1 끝) — 동물 귀·뿔·가시. 앞뒤로 납작하게 쓰려면 size z 를 줄임 */
function spike(radial) {
  return lathe([[0, 0], [0, 1], [0.35, 0.86], [0.7, 0.5], [0.92, 0.18], [1, 0]], radial, { aoY: (y) => 0.82 + 0.18 * smooth(y / 0.6) });
}
function sphere(radial, rings) {
  const p = [];
  for (let i = 0; i <= rings; i++) { const v = (i / rings) * Math.PI; p.push([Math.cos(v), Math.sin(v)]); }
  return lathe(p, radial, { aoY: (y) => 0.84 + 0.16 * smooth((y + 1) / 1.2) });
}
/** 둥근 상자(초타원체, 지수 e) — 신발·손·넥타이·서류·가방·모자 챙 */
function rbox(radial, rings, e = 0.34) {
  const sp = (t, k) => Math.sign(t) * Math.pow(Math.abs(t), k);
  const R = [];
  for (let i = 0; i <= rings; i++) {
    const v = (i / rings) * Math.PI;
    if (i === 0 || i === rings) { R.push([[0, i === 0 ? 1 : -1, 0]]); continue; }
    const ring = [];
    for (let j = 0; j <= radial; j++) {
      const u = (j / radial) * TAU + Math.PI / radial;
      ring.push([sp(Math.sin(v), e) * sp(Math.sin(u), e), sp(Math.cos(v), e), sp(Math.sin(v), e) * sp(Math.cos(u), e)]);
    }
    R.push(ring);
  }
  return fromRings(R, { aoOf: (v) => 0.82 + 0.18 * smooth((v[1] + 1) / 1.4) });
}
/** 가로 고리(XZ 평면, 바깥 반지름 1, 두께 ±1) — 깃·허리띠·안경테(세워서) */
function ring(radial, tube) {
  const R = [];
  for (let i = 0; i <= tube; i++) {
    const a = (i / tube) * TAU;
    const rr = 0.85 + 0.15 * Math.cos(a), y = -Math.sin(a); // 부호: 면이 바깥을 보게
    const row = [];
    for (let j = 0; j <= radial; j++) { const u = (j / radial) * TAU; row.push([rr * Math.sin(u), y, rr * Math.cos(u)]); }
    R.push(row);
  }
  return fromRings(R, { aoOf: (v) => 0.85 + 0.15 * (v[1] + 1) / 2 });
}
/** 세운 반고리(XY 평면, 머리 위로 넘어감) — 헤어밴드·헤드폰 띠 */
function arc(seg, tube) {
  const R = [];
  for (let i = 0; i <= tube; i++) {
    const a = (i / tube) * TAU, rr = 1 + 0.06 * Math.cos(a), z = -Math.sin(a);
    const row = [];
    for (let j = 0; j <= seg; j++) { const u = (j / seg) * Math.PI; row.push([rr * Math.cos(u), rr * Math.sin(u), z]); }
    R.push(row);
  }
  return fromRings(R);
}

// ── 머리 ─────────────────────────────────────────────────────────────
// 옆에서 본 머리 윤곽 [y, r] (턱 y 0 → 정수리 y 1, 반지름 0.5 가 폭 끝). 이마·광대·턱선이 보이게
const HEAD_PROFILE = [[1.0, 0], [0.975, 0.2], [0.92, 0.34], [0.84, 0.43], [0.72, 0.49], [0.58, 0.5], [0.45, 0.49], [0.33, 0.455], [0.22, 0.395], [0.12, 0.3], [0.04, 0.17], [0, 0]];
function profileAt(P, y) { // y 로 r 보간(P 는 y 내림차순)
  for (let i = 0; i < P.length - 1; i++) if (y <= P[i][0] && y >= P[i + 1][0]) { const k = (P[i][0] - y) / (P[i][0] - P[i + 1][0] || 1); return lerp(P[i][1], P[i + 1][1], k); }
  return 0;
}
// 둥근 머리(귀여운 화풍): 볼이 통통하고 턱이 짧다 — 아래가 넓은 달걀
const HEAD_PROFILE_R = [[1.0, 0], [0.97, 0.22], [0.9, 0.36], [0.78, 0.46], [0.62, 0.5], [0.46, 0.5], [0.32, 0.475], [0.2, 0.42], [0.1, 0.33], [0.035, 0.2], [0, 0]];
let ROUND = false; // 지금 만드는 형상이 둥근 머리 판인지(머리·껍질 생성 동안만)
const PROF = () => (ROUND ? HEAD_PROFILE_R : HEAD_PROFILE);
/** 머리 표면 점(u 앞 = 0, y 0..1, 부풀림 puff) */
function headPt(u, y, r, puff = 1, hang = false) {
  const c = Math.cos(u), s = Math.sin(u);
  let kx = ROUND ? (y < 0.25 ? 0.9 + 0.4 * y : 1) : y < 0.32 ? 0.8 + 0.62 * y : 1; // 턱선이 좁아짐(둥근 머리는 조금만)
  let kz = ROUND ? (c >= 0 ? 0.98 : 1.04) : c >= 0 ? 0.97 : (y > 0.45 ? 1.1 : 1.1 - (0.45 - y) * 0.95); // 뒤통수 볼록, 목덜미는 들어감
  if (hang) { kx = 1; kz = c >= 0 ? 1 : 1.06; }
  return [r * s * kx * puff, y, r * c * kz * puff];
}
function head(radial, lo) {
  const P = lo ? (ROUND ? [[1, 0], [0.9, 0.36], [0.7, 0.49], [0.45, 0.5], [0.22, 0.43], [0.07, 0.28], [0, 0]] : [[1, 0], [0.9, 0.36], [0.72, 0.49], [0.5, 0.495], [0.3, 0.44], [0.12, 0.3], [0, 0]]) : PROF();
  const rings = P.map(([y, r]) => {
    if (r <= 0) return [[0, y, 0]];
    const row = [];
    for (let j = 0; j <= radial; j++) row.push(headPt((j / radial) * TAU, y, r));
    return row;
  });
  // 얼굴 UV: 세 점이 모두 앞쪽(z ≥ -0.02)인 삼각형만 평면 투영, 나머지는 칸의 흰 여백 한 점
  const M = [0.004, 0.996];
  const uvOf = (a, b, c) => {
    if (a[2] < -0.02 || b[2] < -0.02 || c[2] < -0.02) return [...M, ...M, ...M];
    const f = (v) => [clamp(0.5 + v[0], 0.004, 0.996), clamp(v[1], 0.004, 0.996)];
    return [...f(a), ...f(b), ...f(c)];
  };
  return fromRings(rings, { uvOf, aoOf: (v) => (v[1] < 0.2 ? (ROUND ? 0.84 + 0.8 * v[1] : 0.72 + 1.4 * v[1]) : 1) * (v[2] < 0 && v[1] < 0.4 ? 0.9 : 1) });
}
/** 머리카락 껍질: 머리선 높이 front·side·back(앞·옆·뒤에서 껍질이 끝나는 y), puff(부풀림), hang(아래로 곧게 떨어짐) */
const CAPS = {
  capT: { front: 0.76, side: 0.54, back: 0.3, puff: 1.05 },
  capS: { front: 0.72, side: 0.47, back: 0.22, puff: 1.08 },
  capB: { front: 0.7, side: 0.14, back: 0.1, puff: 1.1, hang: 0.5 },
  capL: { front: 0.7, side: 0.04, back: 0.0, puff: 1.1, hang: 0.55 },
};
function cap(name, radial, rows) {
  const C = CAPS[name];
  const line = (u) => { const c = Math.cos(u); return c >= 0 ? lerp(C.side, C.front, Math.pow(c, 0.7)) : lerp(C.side, C.back, Math.pow(-c, 0.7)); };
  const R = [[[0, 1.0 * C.puff + 0.02, 0]]];
  const inner = [];
  for (let i = 1; i <= rows; i++) {
    const row = [], inr = [];
    for (let j = 0; j <= radial; j++) {
      const u = (j / radial) * TAU, bottom = line(u);
      const y = lerp(1, bottom, Math.pow(i / rows, 1.15));
      let r = profileAt(PROF(), Math.max(y, 0.0001));
      const hang = C.hang != null && y < C.hang;
      if (hang) r = Math.max(r, profileAt(PROF(), C.hang) * 0.97);
      const top = 1 + 0.05 * smooth((y - 0.7) / 0.3); // 정수리 볼륨
      row.push(headPt(u, y, r, C.puff * top, hang));
      if (i === rows) inr.push(headPt(u, y + 0.01, profileAt(PROF(), Math.max(y + 0.01, 0.001)) * 0.98, 1, false));
    }
    R.push(row);
    if (i === rows) inner.push(inr);
  }
  R.push(inner[0]); // 아랫단을 머리 쪽으로 접어 두께가 있어 보이게
  return fromRings(R, { aoOf: (v) => 0.78 + 0.22 * smooth((v[1] - 0.2) / 0.6) });
}

/** 형상 표(키 → 만들기). ':lo' 는 면을 줄인 판 */
const MAKERS = {
  head: () => head(12, false), 'head:lo': () => head(8, true),
  limb: () => limb(6, false), 'limb:lo': () => limb(4, true),
  limbS: () => limbS(6, false), 'limbS:lo': () => limbS(4, true),
  chest: () => chest(10, false), 'chest:lo': () => chest(6, true),
  abdomen: () => abdomen(10, false), 'abdomen:lo': () => abdomen(6, true),
  belly: () => belly(10, false), 'belly:lo': () => belly(6, true),
  pelvis: () => pelvis(10, false), 'pelvis:lo': () => pelvis(6, true),
  sphere: () => sphere(8, 5), 'sphere:lo': () => sphere(6, 4), nub: () => sphere(6, 4),
  rbox: () => rbox(6, 5), 'rbox:lo': () => rbox(4, 4, 0.5),
  ring: () => ring(10, 3), arc: () => arc(8, 3), cone: () => cone(10), spike: () => spike(7),
  capT: () => cap('capT', 12, 4), capS: () => cap('capS', 12, 4), capB: () => cap('capB', 12, 5), capL: () => cap('capL', 12, 5),
  headR: () => round(() => head(14, false)), 'headR:lo': () => round(() => head(8, true)),
  capTR: () => round(() => cap('capT', 14, 4)), capSR: () => round(() => cap('capS', 14, 4)), capBR: () => round(() => cap('capB', 14, 5)), capLR: () => round(() => cap('capL', 14, 5)),
  'capTR:lo': () => round(() => cap('capT', 7, 2)), 'capSR:lo': () => round(() => cap('capS', 7, 2)), 'capBR:lo': () => round(() => cap('capB', 7, 3)), 'capLR:lo': () => round(() => cap('capL', 7, 3)),
  'capT:lo': () => cap('capT', 7, 2), 'capS:lo': () => cap('capS', 7, 2), 'capB:lo': () => cap('capB', 7, 3), 'capL:lo': () => cap('capL', 7, 3),
};
function round(fn) { ROUND = true; try { return fn(); } finally { ROUND = false; } }

/** 매끈한 법선: 같은 자리의 정점끼리 면 법선을 평균(비색인 그대로 — 얼굴 UV 는 삼각형마다 유지). 접히는 모서리(각 > crease)는 나눔 */
function smoothNormals(g, crease = 1.2) {
  const pos = g.attributes.position.array, nrm = g.attributes.normal.array, n = pos.length / 3;
  const key = (i) => Math.round(pos[i * 3] * 1e4) + ',' + Math.round(pos[i * 3 + 1] * 1e4) + ',' + Math.round(pos[i * 3 + 2] * 1e4);
  const groups = new Map();
  for (let i = 0; i < n; i++) { const k = key(i); let a = groups.get(k); if (!a) groups.set(k, (a = [])); a.push(i); }
  const out = new Float32Array(nrm.length), cosC = Math.cos(crease);
  for (const idx of groups.values()) for (const i of idx) {
    let x = 0, y = 0, z = 0;
    for (const j of idx) {
      const d = nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2];
      if (d >= cosC) { x += nrm[j * 3]; y += nrm[j * 3 + 1]; z += nrm[j * 3 + 2]; }
    }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  const s = g.clone(); s.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return s;
}

const CACHE = new Map();
/** key = 형상[:lo][~s]. '~s' = 매끈한 법선 판(smooth·toon 음영과 외곽선이 씀) */
export function geometry(key) {
  let g = CACHE.get(key);
  if (!g) {
    if (key.endsWith('~s')) g = smoothNormals(geometry(key.slice(0, -2)));
    else { const mk = MAKERS[key] || MAKERS[key.split(':')[0]]; g = mk(); }
    g.userData.tris = g.attributes.position.count / 3; CACHE.set(key, g);
  }
  return g;
}
export function trisOf(key) { return geometry(key).userData.tris; }
