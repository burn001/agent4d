// Poly Studio 캐릭터 리그(순수, three 없음) — 스켈레톤 기본형 · 정방향 운동학.
//   설계: ~/.cc-session-viz/design-office2-20261211/design.md
//   · 뼈대 위상은 모두 같다(19개 뼈). 기본형(성별 m/f × 체형 slim/average/sturdy)은 뼈 길이·폭 표만 다르다.
//   · 좌표: 캐릭터는 +Z 를 본다, Y 위, +X 가 캐릭터의 왼쪽(L). 길이 단위 = 세계 단위(복셀 오피스와 같은 척도, 남성 평균 키 ≈ 1.66).
//   · 회전 규약(뼈 지역 오일러, 적용 순서 Y·X·Z — v' = qY(qX(qZ(v)))):
//       다리·팔(아래로 매달림): rx < 0 = 앞으로 듦, 무릎 rx > 0 = 굽힘, 팔꿈치 rx < 0 = 굽힘(아래팔이 앞·위로)
//       척추·목·머리(위로 섬): rx > 0 = 앞으로 숙임 · 발: rx < 0 = 발끝 듦
//       벌림: 왼쪽(L) rz > 0 = 바깥, 오른쪽(R) 은 부호 반대 — 동작 코어는 side(+1 L, -1 R)를 곱해 쓴다.

export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'upperArmL', 'foreArmL', 'handL',
  'shoulderR', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
];
export const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  shoulderL: 'chest', upperArmL: 'shoulderL', foreArmL: 'upperArmL', handL: 'foreArmL',
  shoulderR: 'chest', upperArmR: 'shoulderR', foreArmR: 'upperArmR', handR: 'foreArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL',
  thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};
/** 먼 모습(skin-core farPiecesOf)이 쓰는 뼈와 그 조상 — 부모가 먼저 */
export const FAR_BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'thighL', 'shinL', 'thighR', 'shinR'];
/** 하체 가림(동작 층) — 뿌리 이동은 하체 층이 가진다. 나머지 뼈는 상체 */
export const LOWER = new Set(['hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']);

// ── 작은 수학(쿼터니언 [x,y,z,w]) ──────────────────────────────────
export function qIdent() { return [0, 0, 0, 1]; }
export function qMul(a, b, o = [0, 0, 0, 1]) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by;
  o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw;
  o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
/** 오일러(rx, ry, rz) → q = qY·qX·qZ */
export function qEuler(rx, ry, rz, o = [0, 0, 0, 1]) {
  const cx = Math.cos(rx / 2), sx = Math.sin(rx / 2), cy = Math.cos(ry / 2), sy = Math.sin(ry / 2), cz = Math.cos(rz / 2), sz = Math.sin(rz / 2);
  // qY·qX
  const x1 = cy * sx, y1 = sy * cx, z1 = -sy * sx, w1 = cy * cx;
  // (qY·qX)·qZ
  o[0] = w1 * 0 + x1 * cz + y1 * sz - z1 * 0;
  o[1] = w1 * 0 - x1 * sz + y1 * cz + z1 * 0;
  o[2] = w1 * sz + x1 * 0 - y1 * 0 + z1 * cz;
  o[3] = w1 * cz - x1 * 0 - y1 * 0 - z1 * sz;
  return o;
}
/** v 를 q 로 돌림 */
export function qRot(q, v, o = [0, 0, 0]) {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  o[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy;
  o[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz;
  o[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  return o;
}

// ── 기본형 ─────────────────────────────────────────────────────────
import { styleOf } from './style-core.mjs';

export const SEXES = ['m', 'f'];
export const BUILDS = ['slim', 'average', 'sturdy'];
/** 기본 등신(머리 높이 = 키 / HEADS). 5.0 = 귀여움을 남긴 사람 비율(설계-B 1, 2026-12-11 사용자 결정) */
export const HEADS = 5.0;
/** 머리 아래 몸 높이 비율(발목 → 목 끝), 합 1 */
const BODY_SPLIT = { ankle: 0.05, shin: 0.26, thigh: 0.265, pelvis: 0.04, spine: 0.11, chest: 0.225, neck: 0.05 };
/** 성별 기준 키·폭(키 대비 비율). 반지름은 팔다리 굵기(위 끝) */
const SEX_BASE = {
  m: { height: 1.66, shoulder: 0.118, hip: 0.05, waist: 0.074, chestD: 0.058, pelvisW: 0.082, armR: 0.03, foreR: 0.026, thighR: 0.046, shinR: 0.034, neckR: 0.028, handL: 0.052, footL: 0.088, headW: 0.4 },
  f: { height: 1.56, shoulder: 0.1, hip: 0.056, waist: 0.06, chestD: 0.058, pelvisW: 0.088, armR: 0.025, foreR: 0.021, thighR: 0.046, shinR: 0.031, neckR: 0.023, handL: 0.046, footL: 0.08, headW: 0.39 },
};
/** 체형 배수 — 폭(w)·팔다리 굵기(limb)·배(belly, 허리 앞뒤)·키(h) */
const BUILD_K = {
  slim: { w: 0.9, limb: 0.86, belly: 0.92, h: 1.02 },
  average: { w: 1, limb: 1, belly: 1, h: 1 },
  sturdy: { w: 1.14, limb: 1.2, belly: 1.22, h: 0.985 },
};

/**
 * 스켈레톤 만들기 — 기본형 + 개인 키 배수.
 * @returns {{sex, build, H, headH, dims, rest: Object<bone, [x,y,z]>}} rest = 부모 기준 쉬는 자세 위치(회전 없음)
 */
export function makeSkeleton(sex = 'm', build = 'average', { height = 1, heads = null, style = 'real' } = {}) {
  const S = SEX_BASE[sex] || SEX_BASE.m, K = BUILD_K[build] || BUILD_K.average;
  const ST = typeof style === 'string' ? styleOf(style) : style; // 화풍(style-core) — 비율 배수
  if (heads == null) heads = ST.heads ?? HEADS;
  const H = S.height * K.h * height * (ST.hScale ?? 1);
  const headH = H / heads, body = H - headH;
  const L = {}; for (const k in BODY_SPLIT) L[k] = BODY_SPLIT[k] * body;
  { // 화풍: 다리·목을 줄인 만큼 몸통으로(합은 그대로)
    const legK = ST.legK ?? 1, neckK = ST.neck ?? 1;
    const cut = (L.thigh + L.shin) * (1 - legK) + L.neck * (1 - neckK);
    L.thigh *= legK; L.shin *= legK; L.neck *= neckK; L.chest += cut * 0.6; L.spine += cut * 0.4;
  }
  const bodyD = ST.bodyD ?? 1, round = 1 + (bodyD - 1) * 0.5;
  const w = (v) => v * H * K.w;
  const limb = (v) => v * H * K.limb * (ST.limbR ?? 1);  // 팔
  const leg = (v) => v * H * K.limb * (ST.legR ?? ST.limbR ?? 1); // 다리
  const dims = {
    H, headH, headW: headH * S.headW * 2.05 * (ST.headW ?? 1), // 머리 폭(지름) — 머리 높이 대비
    upperArm: body * 0.205 * (ST.armK ?? 1), foreArm: body * 0.185 * (ST.armK ?? 1), hand: S.handL * H, // armK: 팔 길이 배수(원숭이 등)
    thigh: L.thigh, shin: L.shin, ankle: L.ankle, foot: S.footL * H * (ST.foot ?? 1),
    spine: L.spine, chest: L.chest, neck: L.neck, pelvis: L.pelvis,
    shoulderHalf: w(S.shoulder) * (ST.shoulder ?? 1), hipHalf: w(S.hip) * round, waistHalf: w(S.waist) * round, pelvisHalf: w(S.pelvisW) * round,
    chestDepth: S.chestD * H * (sex === 'f' ? 1.04 : 1) * Math.sqrt(K.w) * bodyD, bellyDepth: S.chestD * H * 0.92 * K.belly * bodyD,
    armR: limb(S.armR), foreR: limb(S.foreR), thighR: leg(S.thighR), shinR: leg(S.shinR), neckR: S.neckR * H * K.limb,
  };
  if (ST.round) { // 둥근 화풍(굵은 다리): 허벅지끼리 겹치지 않게 다리 간격을 벌리고, 골반이 엉덩관절 둘레(허벅지 윗부분)를 감싸게.
    //   배는 골반 폭 쪽으로 이어 콩 모양 몸(허리 턱 없음). 골반 앞뒤도 허벅지보다 두껍게 — 다리를 앞뒤로 흔들어도 허벅지 윗끝이 안 비어져 나옴
    //   비율은 어깨 반폭(Sh) 기준: 허벅지 반지름 ≤ 0.42·Sh, 정강이 ≤ 허벅지의 0.8, 골반 ≤ 0.9·Sh(다리를 감쌀 만큼은 확보) — 하체가 상체보다 커지지 않게
    const Sh = dims.shoulderHalf;
    dims.thighR = Math.min(dims.thighR, Sh * 0.42); dims.shinR = Math.min(dims.shinR, dims.thighR * 0.8);
    dims.hipHalf = Math.max(Math.min(dims.hipHalf, Sh * 0.5), dims.thighR * 1.04);
    dims.pelvisHalf = Math.max(Math.min(dims.pelvisHalf, Sh * 0.9), dims.hipHalf + dims.thighR * 0.92);
    dims.waistHalf = Math.max(dims.waistHalf, dims.pelvisHalf * 0.97); // 배는 골반과 거의 같은 폭(턱 없이, 불룩하지 않게)
    dims.bellyDepth = Math.max(dims.bellyDepth, dims.thighR * 1.2);
  }
  if (ST.belly && ST.belly !== 1) { // belly: 배·골반 둘레 배수(동물 마을 — 펭귄·햄스터 같은 서양배 몸 > 1, 사슴·여우처럼 날씬 < 1)
    const b = ST.belly; dims.waistHalf *= b; dims.bellyDepth *= b; dims.pelvisHalf *= Math.pow(b, 0.6); dims.hipHalf *= Math.pow(b, 0.3); // 골반은 덜 — 아래가 치마처럼 벌어지지 않게(둥근 통 모양)
  }
  const hipY = L.ankle + L.shin + L.thigh;     // 엉덩관절 높이
  const rootY = hipY + L.pelvis;               // hips 뼈 = 골반 위(허리 아래)
  const shoulderDrop = L.chest * 0.1;
  const rest = {
    hips: [0, rootY, 0],
    spine: [0, 0, 0],
    chest: [0, L.spine, 0],
    neck: [0, L.chest, 0],
    head: [0, L.neck, 0],
    shoulderL: [dims.shoulderHalf * 0.3, L.chest - shoulderDrop, -0.004 * H],
    upperArmL: [dims.shoulderHalf * 0.64, 0, 0], // 팔 뿌리를 몸통 안쪽으로(어깨 이음이 튀지 않게)
    foreArmL: [0, -dims.upperArm, 0],
    handL: [0, -dims.foreArm, 0],
    thighL: [dims.hipHalf, -L.pelvis, 0],
    shinL: [0, -L.thigh, 0],
    footL: [0, -L.shin, 0],
  };
  for (const b of ['shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot']) {
    const l = rest[b + 'L'];
    rest[b + 'R'] = [-l[0], l[1], l[2]];
  }
  return { sex, build, H, headH, heads, dims, rest, hipY, rootY, style: ST };
}

/** 기본형 6종(성별 × 체형) */
export function baseSkeletons(opts) {
  const out = [];
  for (const s of SEXES) for (const b of BUILDS) out.push(makeSkeleton(s, b, opts));
  return out;
}

/**
 * 정방향 운동학. pose = { root: {x,y,z,yaw,pitch,roll}, rot: {bone: [rx,ry,rz]} } (없는 뼈 = 0)
 * bones = 풀 뼈 목록(부모가 먼저). 먼 모습은 FAR_BONES 만 — 나머지 뼈의 out 은 지난 값이 남음
 * out[bone] = { p:[x,y,z] 세계, q:[x,y,z,w] 세계 } — 뿌리 위치는 쉬는 자세 hips 높이에 root.y 를 더한 것.
 */
export function solve(skel, pose, out = {}, base = null, bones = BONES) {
  const R = pose.root || {};
  const yaw = (base ? base.yaw : 0) + (R.yaw || 0);
  const qYaw = qEuler(0, yaw, 0, _qy), qRoot = qMul(qYaw, qEuler(R.pitch || 0, 0, R.roll || 0, _ql), _qr);
  const bx = base ? base.x : 0, bz = base ? base.z : 0, by = base ? base.y || 0 : 0, sc = base && base.scale != null ? base.scale : 1;
  const rot = pose.rot || {}, tmpV = _tv;
  if (!out.head) for (const b of BONES) if (!out[b]) out[b] = { p: [0, 0, 0], q: [0, 0, 0, 1] };
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i], o = out[b], r = rot[b], par = PARENT[b];
    let Pq, Pp;
    if (!par) {
      _lv[0] = R.x || 0; _lv[1] = skel.rest.hips[1] + (R.y || 0); _lv[2] = R.z || 0;
      qRot(qYaw, _lv, tmpV);
      Pq = qRoot; _bp[0] = bx; _bp[1] = by; _bp[2] = bz; Pp = _bp;
    } else { const P = out[par]; Pq = P.q; Pp = P.p; qRot(Pq, skel.rest[b], tmpV); }
    o.p[0] = Pp[0] + tmpV[0] * sc; o.p[1] = Pp[1] + tmpV[1] * sc; o.p[2] = Pp[2] + tmpV[2] * sc;
    if (r) qMul(Pq, qEuler(r[0] || 0, r[1] || 0, r[2] || 0, _ql), o.q);
    else { o.q[0] = Pq[0]; o.q[1] = Pq[1]; o.q[2] = Pq[2]; o.q[3] = Pq[3]; }
  }
  return out;
}
const _qy = [0, 0, 0, 1], _qr = [0, 0, 0, 1], _ql = [0, 0, 0, 1], _tv = [0, 0, 0], _lv = [0, 0, 0], _bp = [0, 0, 0]; // solve 작업 배열

/** 부위의 놓임 행렬(열 우선 16칸)을 a[o…] 에 바로 씀 = 이동 p · 회전 q · 크기 (sx, sy, sz) */
export function writeTRS(a, o, x, y, z, q, sx, sy, sz) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3], x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
  a[o] = (1 - (yy + zz)) * sx; a[o + 1] = (xy + wz) * sx; a[o + 2] = (xz - wy) * sx; a[o + 3] = 0;
  a[o + 4] = (xy - wz) * sy; a[o + 5] = (1 - (xx + zz)) * sy; a[o + 6] = (yz + wx) * sy; a[o + 7] = 0;
  a[o + 8] = (xz + wy) * sz; a[o + 9] = (yz - wx) * sz; a[o + 10] = (1 - (xx + yy)) * sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}
