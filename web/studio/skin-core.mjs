// Poly Studio 스킨(순수, three 없음) — 외형(appearance) → 뼈에 붙는 부위(piece) 목록.
//   설계: design.md · 리그 rig-core.mjs.
//   층: 몸(피부) → 옷(윗옷·아래옷·신발) → 목 장식 → 머리카락 → 모자·안경·헤드폰·가방 → 소품(서류·컵·휴대폰)
//   외형 어휘는 복셀 오피스 appearance-core.mjs 를 그대로 받는다(같은 노드 = 같은 옷차림, 표현을 바꿔도 같은 사람).
//
//   piece = { bone, geo, at:[x,y,z] 뼈 기준(세계 단위), rot:[rx,ry,rz]|null, size:[x,y,z], color:'#rrggbb', minor?, dyn?, prop? }
//     geo 단위: limb·limbS = 위 끝(y 0) → 아래(y -1), 위 반지름 1 · chest·abdomen·pelvis·cone = 아래(y 0) → 위(y 1), 반지름 1
//               head = 턱(y 0) → 정수리(y 1), 폭 1(±0.5) · sphere·rbox·ring·arc = 반지름 1(±1) · cap* = 머리 단위(head 와 같은 크기로)
//     minor = 중간 거리(LOD mid)에서 뺌 · dyn 'hair' = 머리카락 스프링 회전을 더함 · prop = 그 몸짓에서만 보임

import { appearance, hash32, rng } from '../voxel/appearance-core.mjs';
import { makeSkeleton, qEuler } from './rig-core.mjs';
import { pastel } from './style-core.mjs';

export const GEOS = ['head', 'headR', 'limb', 'limbS', 'chest', 'abdomen', 'belly', 'pelvis', 'sphere', 'nub', 'rbox', 'ring', 'arc', 'cone', 'spike', 'capT', 'capS', 'capB', 'capL', 'capTR', 'capSR', 'capBR', 'capLR'];
/** 중간 거리(LOD mid)에서도 그리는 핵심 형상 — 실루엣을 만드는 것(머리·머리카락·몸통·팔다리·치마·신발 몸체). 나머지는 가까이에서만 */
const CORE_GEO = new Set(['head', 'headR', 'capT', 'capS', 'capB', 'capL', 'capTR', 'capSR', 'capBR', 'capLR', 'chest', 'abdomen', 'belly', 'pelvis', 'limb', 'limbS', 'cone']);
/** 중간 거리에서 면을 줄인 판을 쓰는 형상 */
export const LO_GEOS = new Set(['head', 'headR', 'limb', 'limbS', 'chest', 'abdomen', 'belly', 'pelvis', 'sphere', 'rbox', 'capT', 'capS', 'capB', 'capL', 'capTR', 'capSR', 'capBR', 'capLR']);

const HIVIS = '#d9ef3a', REFLECT = '#c9ced6', PAPER = '#f4f2ec', SOLE_W = '#f2f2f2', SOLE_D = '#2a2c31';
const darker = (hex, k = 0.8) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
};

/** 체형 고르기(노드 id 시드) — slim 30% · average 45% · sturdy 25%. 정장 남성은 average 이상 쪽으로 조금 */
export function buildOf(id, A) {
  const r = rng(hash32(String(id) + '#build'))();
  const shift = A && A.cls === 'formal' && A.sex === 'm' ? 0.1 : 0;
  return r < 0.3 - shift ? 'slim' : r < 0.75 - shift * 0.5 ? 'average' : 'sturdy';
}

/** 노드 하나의 캐릭터 정의: 외형 + 스켈레톤(기본형 + 개인 키) */
export function characterOf(id, role = 'staff', { heads = null, salt = 0, A = null, style = 'real' } = {}) {
  A = A || appearance(id, role, salt);
  const build = buildOf(id, A);
  const height = A.h || 1; // 외형의 키 배수(0.9～1.08)
  const skel = makeSkeleton(A.sex, build, { height: 0.97 + (height - 1) * 0.8, heads, style });
  return { id, role, A, build, skel, pieces: piecesOf(skel, A), far: farPiecesOf(skel, A), seed: hash32(String(id)) };
}

/** 머리 모양 → 모자 껍질 종류 + 덧붙는 부위 */
export const HAIR = {
  short: { cap: 'capS' }, crew: { cap: 'capT' }, side: { cap: 'capS', sweep: 1 }, slick: { cap: 'capS', slick: 1 },
  curly: { cap: 'capT', curls: 7 }, mohawk: { cap: 'capT', ridge: 1 }, shaggy: { cap: 'capB' }, pixie: { cap: 'capS', sweep: 1 },
  bob: { cap: 'capB' }, lob: { cap: 'capB', back: 0.45 }, long: { cap: 'capL', back: 1 }, bangs: { cap: 'capL', back: 1, fringe: 1 },
  bun: { cap: 'capT', bun: 1 }, pony: { cap: 'capT', tail: 1 }, twin: { cap: 'capT', twin: 1 }, braid: { cap: 'capT', braid: 1 },
  curlylong: { cap: 'capL', back: 0.9, curls: 6 },
};
/** 윗옷 → 소매 길이(0 없음, 1 반팔, 2 긴팔), 겉옷 여부 */
export const TOP = {
  tee: { sleeve: 1 }, longtee: { sleeve: 2 }, hoodie: { sleeve: 2, hood: 1 }, sweat: { sleeve: 2 }, cardigan: { sleeve: 2, inner: 1 },
  polo: { sleeve: 1, collar: 1 }, flannel: { sleeve: 2, collar: 1 }, knit: { sleeve: 2 }, dress: { sleeve: 1, skirt: 'dress' },
  suit: { sleeve: 2, jacket: 1 }, suit3: { sleeve: 2, jacket: 1, vest: 1 }, coat: { sleeve: 2, coat: 1 },
};

export function piecesOf(skel, A) {
  const d = skel.dims, H = skel.H, P = [];
  const add = (bone, geo, at, size, color, extra) => { const p = { bone, geo, at, rot: null, size, color }; if (extra) Object.assign(p, extra); P.push(p); return p; };
  const skin = A.skin, F = A.sex === 'f';
  const top = TOP[A.top] || TOP.tee;
  const topC = A.topC, shirtC = A.top2C || A.topC;
  const sleeveC = top.sleeve ? topC : skin;
  const legC = A.legC || skin;
  const shortBottom = A.bottom === 'shorts', skirt = A.bottom === 'skirt' || A.bottom === 'dress' || top.skirt === 'dress';
  const bottomC = A.bottom === 'dress' ? topC : A.bottomC;
  const ST = skel.style || {}, ears = ST.ears ?? 1, mitt = ST.hand === 'mitt';
  const headW = d.headW, headH = skel.headH, headD = headW * 1.07;

  // ── 몸 ──
  add('head', 'head', [0, -0.04 * headH, 0.018 * headH], [headW, headH, headD], skin, { face: 1 });
  if (ears > 0) for (const sg of [1, -1]) add('head', 'nub', [sg * headW * 0.49, 0.44 * headH, -0.02 * headH], [headW * 0.07 * ears, headH * 0.11 * ears, headW * 0.09 * ears], skin, { minor: 1 }); // 귀
  add('neck', 'limbS', [0, d.neck + 0.012, -0.004], [d.neckR, d.neck + 0.03, d.neckR * 0.92], top.turtle || A.neck === 'turtle' ? A.neckC : skin);
  add('chest', 'chest', [0, -0.012, 0], [d.shoulderHalf * 0.93, d.chest * 1.03, d.chestDepth], topC);
  if (F && !ST.round) for (const sg of [1, -1]) add('chest', 'sphere', [sg * d.shoulderHalf * 0.3, d.chest * 0.56, d.chestDepth * 0.6], [d.shoulderHalf * 0.27, d.chest * 0.15, d.chestDepth * 0.4], topC, { minor: 1 });
  add('spine', 'abdomen', [0, -0.02, 0.004], [d.waistHalf, d.spine + 0.05, d.bellyDepth], topC);
  // 아랫단(재킷·외투·치마) 폭: 둥근 화풍은 두 다리 바깥보다 넓게 — 치마꼴 윗단이 0.82 배로 오므라들어도 허벅지를 덮도록 1.6
  const hemW = (k) => (ST.round ? Math.max(d.pelvisHalf * k, (d.hipHalf + d.thighR * 1.6) * k) : d.pelvisHalf * k);
  const hemD = (k) => (ST.round ? Math.max(d.bellyDepth * k, d.thighR * 1.7 * k) : d.bellyDepth * k);
  const pelvisTop = 0.022, crotch = ST.round ? d.pelvis + d.thighR * 1.05 : d.pelvis + 0.05 * H * 0.6; // 둥근 화풍: 골반 아랫단이 허벅지 윗끝(관절 둘레)을 덮음
  add('hips', 'pelvis', [0, -crotch, 0], [d.pelvisHalf, crotch + pelvisTop, d.bellyDepth * 0.97], skirt ? (A.bottom === 'dress' ? topC : bottomC) : bottomC);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    add('upperArm' + s, 'sphere', [-sg * d.armR * 0.62, -d.armR * 0.3, 0], [d.armR * 1.0, d.armR * 1.0, d.armR * 0.96], top.sleeve ? topC : skin, { minor: 1 }); // 어깨 이음 — 팔 굵기 그대로, 몸통 쪽으로 묻어 둥글게 이어지게(알통처럼 튀지 않게, 12.11.)
    add('upperArm' + s, 'limb', [0, 0, 0], [d.armR, d.upperArm + 0.012, d.armR * 0.94], sleeveC);
    add('foreArm' + s, 'limb', [0, 0, 0], [d.foreR, d.foreArm + 0.005, d.foreR * 0.9], top.sleeve === 2 ? topC : skin);
    if (top.sleeve === 2 && (top.jacket || top.coat)) add('foreArm' + s, 'limb', [0, -d.foreArm * 0.9, 0], [d.foreR * 0.96, d.foreArm * 0.12, d.foreR * 0.9], shirtC, { minor: 1 }); // 셔츠 소맷부리
    if (mitt) add('hand' + s, 'sphere', [0, -d.hand * 0.4, 0.004], [d.hand * 0.44, d.hand * 0.5, d.hand * 0.38], skin); // 동그란 손
    else add('hand' + s, 'rbox', [0, -d.hand * 0.48, 0.003], [d.hand * 0.36, d.hand * 0.52, d.hand * 0.2], skin);
    if (!mitt) add('hand' + s, 'nub', [-sg * d.hand * 0.06, -d.hand * 0.34, d.hand * 0.24], [d.hand * 0.1, d.hand * 0.24, d.hand * 0.1], skin, { minor: 1, rot: [0.5, 0, 0] }); // 엄지
    // 다리
    if (shortBottom) {
      add('thigh' + s, 'limb', [0, 0, 0], [d.thighR, d.thigh + 0.02, d.thighR * 0.95], skin);
      add('thigh' + s, 'limb', [0, 0.01, 0], [d.thighR * 1.12, d.thigh * 0.62, d.thighR * 1.08], bottomC);
    } else add('thigh' + s, 'limb', [0, 0, 0], [d.thighR * (A.bottom === 'leggings' ? 0.96 : 1), d.thigh + 0.02, d.thighR * 0.95], skirt ? legC : bottomC);
    add('shin' + s, 'limb', [0, 0, 0], [d.shinR * (A.bottom === 'joggers' ? 1.02 : 1), d.shin + 0.01, d.shinR * 0.95], skirt || shortBottom ? legC : bottomC);
    shoe(add, s, d, A, ST.foot ?? 1);
  }
  // ── 옷 덧붙임 ──
  if (top.jacket) {
    add('chest', 'rbox', [0, d.chest * 0.62, d.chestDepth * 0.86], [d.shoulderHalf * 0.2, d.chest * 0.36, d.chestDepth * 0.16], shirtC); // 앞섶(셔츠)
    add('chest', 'ring', [0, d.chest * 0.98, 0], [d.neckR * 1.35, d.neckR * 0.5, d.neckR * 1.3], shirtC, { minor: 1 }); // 깃
    add('hips', 'cone', [0, -d.pelvis * 0.9, 0], [hemW(1.06), d.pelvis * 1.5, hemD(1.05)], topC); // 재킷 아랫단
    if (top.vest) add('chest', 'rbox', [0, d.chest * 0.38, d.chestDepth * 0.9], [d.shoulderHalf * 0.3, d.chest * 0.18, d.chestDepth * 0.12], darker(topC, 0.85), { minor: 1 });
  }
  if (top.coat) {
    add('hips', 'cone', [0, -(d.pelvis + d.thigh * 0.75), 0], [hemW(1.1), d.pelvis + d.thigh * 0.78, hemD(1.15)], topC); // 외투 자락
    add('chest', 'ring', [0, d.chest * 0.97, 0], [d.neckR * 1.6, d.neckR * 0.7, d.neckR * 1.5], darker(topC, 0.85), { minor: 1 });
  }
  if (top.hood) add('chest', 'sphere', [0, d.chest * 0.92, -d.chestDepth * 0.75], [d.shoulderHalf * 0.5, d.chest * 0.2, d.chestDepth * 0.45], darker(topC, 0.9));
  if (top.collar) add('chest', 'ring', [0, d.chest * 0.97, 0.004], [d.neckR * 1.45, d.neckR * 0.55, d.neckR * 1.35], top.collar && A.top === 'flannel' ? shirtC : darker(topC, 0.92), { minor: 1 });
  if (top.inner) add('chest', 'rbox', [0, d.chest * 0.55, d.chestDepth * 0.88], [d.shoulderHalf * 0.22, d.chest * 0.42, d.chestDepth * 0.14], shirtC);
  if (skirt) {
    const len = A.bottom === 'dress' || top.skirt === 'dress' ? d.thigh * 0.78 : d.thigh * 0.68;
    add('hips', 'cone', [0, -(d.pelvis + len), 0], [hemW(1.02), d.pelvis + len + 0.01, hemD(1.02)], bottomC);
  }
  if (A.role === 'operator' || A.cls === 'operator') { // 형광 조끼 + 반사띠
    add('chest', 'chest', [0, -0.006, 0], [d.shoulderHalf * 0.96, d.chest * 0.94, d.chestDepth * 1.08], HIVIS);
    add('spine', 'abdomen', [0, -0.01, 0.004], [d.waistHalf * 1.05, d.spine + 0.04, d.bellyDepth * 1.06], HIVIS);
    add('chest', 'ring', [0, d.chest * 0.3, 0], [d.waistHalf * 1.16, 0.012, d.chestDepth * 1.14], REFLECT, { minor: 1 });
    add('spine', 'ring', [0, d.spine * 0.5, 0.004], [d.waistHalf * 1.1, 0.012, d.bellyDepth * 1.1], REFLECT, { minor: 1 });
  }
  if (!skirt && !top.coat && (A.bottom === 'jeans' || A.bottom === 'slacks' || A.bottom === 'chinos')) // 허리띠
    add('hips', 'ring', [0, pelvisTop * 0.4, 0], [d.pelvisHalf * 0.99, 0.012, d.bellyDepth * 0.99], A.cls === 'formal' ? '#1d1d22' : '#4a3424', { minor: 1 });
  neckwear(add, d, A);

  // ── 머리카락 ──
  if (!A.noHair) hair(add, skel, A, headW, headH, headD); // 동물 마을은 머리카락 대신 귀·털(critter-core)
  // ── 모자·안경·헤드폰·가방 ──
  accessories(add, skel, A, headW, headH, headD);
  // ── 소품(몸짓에서만) ──
  add('handR', 'rbox', [d.hand * 0.1, -d.hand * 0.9, d.hand * 0.5], [d.hand * 0.75, 0.003, d.hand * 1.0], PAPER, { prop: 'paper', rot: [0.2, 0, 0] });
  add('handL', 'rbox', [-d.hand * 0.1, -d.hand * 0.9, d.hand * 0.5], [d.hand * 0.75, 0.003, d.hand * 1.0], PAPER, { prop: 'paper', rot: [0.2, 0, 0], minor: 1 });
  add('handR', 'limbS', [0, -d.hand * 0.2, d.hand * 0.42], [d.hand * 0.36, d.hand * 0.95, d.hand * 0.36], '#f2efe9', { prop: 'cup', rot: [PI, 0, 0] });
  add('handR', 'rbox', [0, -d.hand * 0.75, d.hand * 0.32], [d.hand * 0.4, d.hand * 0.7, 0.006], '#1c1f26', { prop: 'phone', rot: [0.4, 0, 0] });
  // 화풍: 둥근 머리면 머리·머리카락 껍질을 둥근 판으로, 옷 색은 파스텔 쪽으로
  for (const p of P) {
    if (ST.round && (p.geo === 'head' || /^cap[TSBL]$/.test(p.geo))) p.geo += 'R';
    if (ST.round && p.geo === 'abdomen') p.geo = 'belly'; // 콩 모양 배
    if (ST.pastel) p.color = pastel(p.color, p.color === skin ? ST.pastel * 0.25 : ST.pastel);
  }
  for (const p of P) p.core = !p.minor && !p.prop && (CORE_GEO.has(p.geo) || (p.geo === 'rbox' && p.bone.startsWith('foot')));
  return P;
}
const PI = Math.PI, PIH = Math.PI / 2;

function shoe(add, s, d, A, fk = 1) {
  const h = d.ankle * 0.66 * (1 + (fk - 1) * 0.8), l = d.foot * 0.56, w = d.foot * (A.sex === 'f' ? 0.24 : 0.27);
  const kind = A.shoe || 'sneaker';
  if (kind === 'pumps') {
    add('foot' + s, 'rbox', [0, -d.ankle + h * 0.75, d.foot * 0.3], [w * 0.85, h * 0.55, l * 0.95], A.shoeC);
    add('foot' + s, 'rbox', [0, -d.ankle + h * 0.5, -d.foot * 0.15], [w * 0.25, h * 0.5, w * 0.25], A.shoeC, { minor: 1 }); // 굽
    return;
  }
  add('foot' + s, 'rbox', [0, -d.ankle + h, d.foot * 0.27], [w, h, l], A.shoeC);
  if (kind === 'sneaker') add('foot' + s, 'rbox', [0, -d.ankle + h * 0.18, d.foot * 0.27], [w * 1.04, h * 0.2, l * 1.03], A.shoeC === SOLE_W ? SOLE_D : SOLE_W, { minor: 1 });
  if (kind === 'boot') add('shin' + s, 'limb', [0, -d.shin * 0.72, 0], [d.shinR * 1.18, d.shin * 0.3, d.shinR * 1.15], A.shoeC);
}

function neckwear(add, d, A) {
  const n = A.neck, c = A.neckC;
  if (!n || n === 'turtle') return;
  if (n === 'tie') {
    add('chest', 'rbox', [0, d.chest * 0.6, d.chestDepth * 1.0], [d.shoulderHalf * 0.065, d.chest * 0.34, 0.008], c);
    add('chest', 'rbox', [0, d.chest * 0.93, d.chestDepth * 0.92], [d.shoulderHalf * 0.07, d.chest * 0.045, 0.014], c, { minor: 1 });
  } else if (n === 'bow') {
    add('chest', 'sphere', [d.shoulderHalf * 0.09, d.chest * 0.93, d.chestDepth * 0.92], [d.shoulderHalf * 0.09, d.chest * 0.05, 0.016], c);
    add('chest', 'sphere', [-d.shoulderHalf * 0.09, d.chest * 0.93, d.chestDepth * 0.92], [d.shoulderHalf * 0.09, d.chest * 0.05, 0.016], c);
  } else if (n === 'scarf') {
    add('neck', 'ring', [0, d.neck * 0.1, 0], [d.neckR * 1.7, d.neckR * 0.9, d.neckR * 1.6], c);
    add('chest', 'rbox', [d.shoulderHalf * 0.12, d.chest * 0.72, d.chestDepth * 0.95], [d.shoulderHalf * 0.09, d.chest * 0.22, 0.012], c);
  } else if (n === 'brooch') add('chest', 'nub', [d.shoulderHalf * 0.3, d.chest * 0.78, d.chestDepth * 0.95], [0.012, 0.012, 0.008], c, { minor: 1 });
  else if (n === 'necklace') add('chest', 'ring', [0, d.chest * 0.9, 0.01], [d.neckR * 1.9, 0.005, d.neckR * 2.2], c, { minor: 1, rot: [0.35, 0, 0] });
}

function hair(add, skel, A, W, Hh, D) {
  const st = HAIR[A.hairStyle] || HAIR.short, c = A.hair;
  const base = [0, -0.04 * Hh, 0.018 * Hh]; // 머리(head piece)와 같은 자리·크기
  const hat = A.hat === 'beanie' || A.hat === 'cap' || A.hat === 'capBack';
  add('head', hat && st.cap !== 'capL' && st.cap !== 'capB' ? 'capT' : st.cap, base, [W, Hh, D], c, { hairCap: 1 });
  const top = (x, y, z) => [base[0] + x * W, base[1] + y * Hh, base[2] + z * D];
  if (st.sweep) add('head', 'sphere', top(0.16, 0.86, 0.22), [W * 0.3, Hh * 0.1, D * 0.26], c, { rot: [0, 0, 0.35] });
  if (st.slick) add('head', 'sphere', top(0, 0.9, -0.05), [W * 0.42, Hh * 0.1, D * 0.45], c);
  if (st.ridge) add('head', 'rbox', top(0, 0.98, -0.05), [W * 0.07, Hh * 0.1, D * 0.42], c);
  if (st.fringe) add('head', 'sphere', top(0, 0.78, 0.4), [W * 0.4, Hh * 0.1, D * 0.12], c, { rot: [0.35, 0, 0] });
  if (st.curls && !hat) for (let i = 0; i < st.curls; i++) {
    const a = (i / st.curls) * Math.PI * 2;
    add('head', 'nub', top(0.3 * Math.sin(a), 0.9 + 0.05 * Math.cos(a * 2), 0.3 * Math.cos(a) - 0.05), [W * 0.16, Hh * 0.12, D * 0.16], c, { minor: i % 2 === 1 ? 1 : 0 });
  }
  if (st.bun && !hat) add('head', 'sphere', top(0, 0.95, -0.38), [W * 0.2, Hh * 0.16, D * 0.2], c);
  if (st.back) { // 뒤로 내려오는 머리(스프링)
    const len = Hh * (0.55 + 0.75 * st.back);
    add('head', 'limb', top(0, 0.55, -0.4), [W * 0.44, len, D * 0.16], c, { dyn: 'hair', rot: [0.12, 0, 0] });
  }
  if (st.tail) add('head', 'limb', top(0, 0.72, -0.5), [W * 0.13, Hh * 0.9, W * 0.13], c, { dyn: 'hair', rot: [0.55, 0, 0] });
  if (st.twin) for (const sg of [1, -1]) add('head', 'limb', top(sg * 0.5, 0.62, -0.18), [W * 0.1, Hh * 0.75, W * 0.1], c, { dyn: 'hair', rot: [0.25, 0, sg * 0.35] });
  if (st.braid) for (let i = 0; i < 3; i++) add('head', 'sphere', top(0, 0.42 - i * 0.24, -0.56 - i * 0.04), [W * (0.13 - i * 0.02), Hh * 0.13, W * (0.13 - i * 0.02)], c, { dyn: 'hair' });
  if (A.beard === 'beard') add('head', 'sphere', top(0, 0.14, 0.32), [W * 0.38, Hh * 0.16, D * 0.22], c, { minor: 0 });
  if (A.beard === 'mustache') add('head', 'rbox', top(0, 0.27, 0.48), [W * 0.12, Hh * 0.022, D * 0.03], c, { minor: 1 });
  if (A.hairAcc === 'pin') add('head', 'rbox', top(0.36, 0.78, 0.2), [W * 0.07, Hh * 0.025, D * 0.025], A.hairAccC, { minor: 1, rot: [0, 0, 0.5] });
  if (A.hairAcc === 'band') add('head', 'arc', top(0, 0.82, 0.08), [W * 0.53, Hh * 0.3, D * 0.06], A.hairAccC, { minor: 1 });
}

function accessories(add, skel, A, W, Hh, D) {
  const d = skel.dims;
  const base = [0, -0.04 * Hh, 0.018 * Hh];
  const top = (x, y, z) => [base[0] + x * W, base[1] + y * Hh, base[2] + z * D];
  if (A.hat === 'beanie') {
    add('head', 'capT', top(0, 0.03, 0), [W * 1.08, Hh * 1.02, D * 1.08], A.hatC || '#5b6ee1');
    add('head', 'ring', top(0, 0.66, -0.02), [W * 0.55, Hh * 0.06, D * 0.56], darker(A.hatC || '#5b6ee1', 0.85), { minor: 1 });
  } else if (A.hat === 'cap' || A.hat === 'capBack') {
    const back = A.hat === 'capBack' ? -1 : 1, hc = A.hatC || '#3f72d8';
    add('head', 'capT', top(0, 0.02, 0), [W * 1.06, Hh * 1.0, D * 1.06], hc);
    add('head', 'rbox', top(0, 0.68, back * 0.56), [W * 0.34, Hh * 0.015, D * 0.24], darker(hc, 0.85), { rot: [-back * 0.12, 0, 0] });
  }
  if (A.glasses) for (const sg of [1, -1]) {
    add('head', 'ring', top(sg * 0.19, skel.style?.eyeV ?? 0.5, 0.5), [W * 0.12, 0.006, Hh * 0.075], A.glasses, { minor: 1, rot: [PIH, 0, 0] }); // 세운 고리
    if (sg === 1) add('head', 'rbox', top(0, (skel.style?.eyeV ?? 0.5) + 0.02, 0.52), [W * 0.07, 0.004, 0.004], A.glasses, { minor: 1 });
  }
  if (A.phones) {
    add('head', 'arc', top(0, 0.55, -0.02), [W * 0.57, Hh * 0.5, D * 0.08], A.phones, { minor: 1 });
    for (const sg of [1, -1]) add('head', 'sphere', top(sg * 0.52, 0.47, -0.02), [W * 0.07, Hh * 0.12, D * 0.12], A.phones);
  }
  if (A.pack) {
    add('chest', 'rbox', [0, d.chest * 0.45, -d.chestDepth * 1.45], [d.shoulderHalf * 0.62, d.chest * 0.42, d.chestDepth * 0.5], A.pack);
    for (const sg of [1, -1]) add('chest', 'rbox', [sg * d.shoulderHalf * 0.5, d.chest * 0.7, 0], [0.012, d.chest * 0.32, d.chestDepth * 1.02], darker(A.pack, 0.7), { minor: 1 });
  }
}

/** 먼 거리: 머리·몸통·허벅지·정강이 6조각(≈100 삼각형), 팔 없음 */
/**
 * 그리기 계획(순수): 조각 배열 + 거리 단계 → 그릴 조각만 [{i(원래 번호), p, key(형상 키), rot(고정 회전 쿼터니언 | null)}].
 * 같은 배열·같은 단계면 늘 같으므로 군중 렌더러가 배열마다 한 번만 만든다. 소품(prop)·머리카락 스프링은 그릴 때 정해져 여기서 거르지 않음
 */
export function drawPlan(list, lod) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (lod === 'mid' && !p.core) continue;
    out.push({ i, p, key: lod !== 'near' && LO_GEOS.has(p.geo) ? p.geo + ':lo' : p.geo, rot: p.rot ? qEuler(p.rot[0], p.rot[1], p.rot[2]) : null });
  }
  return out;
}

export function farPiecesOf(skel, A) {
  const d = skel.dims, top = (TOP[A.top] || TOP.tee);
  const skirt = A.bottom === 'skirt' || A.bottom === 'dress' || top.skirt === 'dress';
  const legC = skirt || A.bottom === 'shorts' ? (A.legC || A.skin) : A.bottomC;
  const P = [
    { bone: 'head', geo: 'sphere', at: [0, skel.headH * 0.5, 0.01], size: [d.headW * 0.52, skel.headH * 0.52, d.headW * 0.55], color: A.hair },
    { bone: 'spine', geo: 'limbS', at: [0, d.spine + d.chest, 0], size: [d.shoulderHalf * 0.85, d.spine + d.chest + 0.08, d.chestDepth], color: A.topC },
  ];
  for (const s of ['L', 'R']) {
    P.push({ bone: 'thigh' + s, geo: 'limb', at: [0, 0, 0], size: [d.thighR, d.thigh + 0.02, d.thighR], color: skirt ? A.bottomC : legC });
    P.push({ bone: 'shin' + s, geo: 'limb', at: [0, 0, 0], size: [d.shinR, d.shin + d.ankle, d.shinR], color: legC });
  }
  for (const p of P) p.rot = null;
  return P;
}
