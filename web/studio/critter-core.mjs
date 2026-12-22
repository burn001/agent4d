// Poly Studio · 동물 마을(Critter Village) 캐릭터(순수, three 없음) — 같은 리그·모션·옷 위에 동물 머리·귀·주둥이·꼬리·무늬를 얹는다.
//   설계: design/poly-studio.md (2026-12-11 사용자 "다양한 동물로 캐릭터를 표현하고 그 위에 옷가지와 장신구를 더해서 variation").
//   특정 게임의 캐릭터·이름·그림을 따르지 않는 독자 디자인 — 둥근 3등신 몸, 동그란 눈, 파스텔 옷.
//
//   층: 화풍(CRITTER — 종마다 머리 폭·눈 모양만 덮음) → 스켈레톤(키·체형은 종 성향) → 사람 스킨(piecesOf, 머리카락 없이 털색 피부)
//       → 동물 부위(귀·주둥이/부리·코·수염·뺨·뿔·갈기·무늬·꼬리) → 동물 마을 장신구(리본·꽃·베레모·밀짚모자·고깔·왕관·방울·두건·멜빵)
//   변형 = 종(24) × 털색(종마다 1～5) × 옷(복셀 오피스 외형 어휘) × 장신구 × 맨발/신발.

import { appearance, hash32, rng } from '../voxel/appearance-core.mjs';
import { makeSkeleton } from './rig-core.mjs';
import { piecesOf, farPiecesOf, buildOf } from './skin-core.mjs';
import { pastel } from './style-core.mjs';
import { EFF_HEX } from '../voxel/vx-effort-core.mjs';

/** 동물 마을 화풍(종마다 eye·headW 만 덮어씀) — 꼬마 3등신보다 머리가 조금 더 크고 다리가 짧다 */
export const CRITTER = {
  name: '동물 마을', note: '동물 머리·귀·꼬리 + 옷과 장신구',
  heads: 2.5, hScale: 0.76, headW: 1.24, round: true, limbR: 1.32, legR: 1.2, legK: 0.72, shoulder: 0.96, bodyD: 1.2, neck: 0.2,
  hand: 'mitt', foot: 1.2, ears: 0, eye: 'paw', eyeV: 0.47, shade: 'toon', outline: 0.007, pastel: 0.1, bounce: 1.7, armAmp: 1.3, stride: 1.18,
};

const PINK = '#f5b3bf', NOSE_P = '#ef8597', NOSE_D = '#2b2226', BEAK = '#f4a640', CREAM = '#f7f1e6';
/**
 * 종 표. ears: cat·fox·bunny·lop·flop·round·small·mouse·koala·pig·side·elephant·tuft·none
 *   snout 주둥이 길이(0 = 납작한 얼굴, 밝은 주둥이는 얼굴 그림) · tail: long·bushy·puff·wag·curl·thin·tuft·ringed·squirrel·duck·none
 *   size 키 배수 · build 체형 성향 · eye 눈 모양(paw | patch)
 *   body = 그 동물에 맞춘 몸 비율(heads·legK·legR·limbR·armK·bodyD·shoulder·neck·foot)과 걸음새(stride·bounce·hop·sway·twist·waddle·lean·armAmp·armOut·elbow·clear·stanceW·wag) — CRITTER 를 덮어씀
 */
export const SPECIES = {
  cat: { ko: '고양이', fur: ['#f0a45c', '#a3a3ad', '#4a4550', '#f3ede2', '#e2c08f'], ears: 'cat', inner: PINK, nose: NOSE_P, tail: 'long', whisk: 1 , body: { heads: 2.6, belly: 1.02, legK: 0.78, limbR: 1.15, legR: 1.05, bodyD: 1.1, stride: 1.12, bounce: 1.2, sway: 1.6, twist: 1.2 } },
  dog: { ko: '강아지', fur: ['#d9a066', '#f2e6d0', '#8a5a3b', '#3d3330', '#e8c99a'], ears: 'flop', earDark: 0.72, snout: 0.5, nose: NOSE_D, tail: 'wag' , body: { bodyD: 1.2, bounce: 2.0, armAmp: 1.4, stride: 1.12, wag: 0.18 } },
  rabbit: { ko: '토끼', fur: ['#f6f1ea', '#e7d2bd', '#b9a59a', '#f2d5dc'], ears: 'bunny', inner: PINK, nose: NOSE_P, tail: 'puff', size: 0.95 , body: { legK: 0.8, foot: 1.55, legR: 1.1, bounce: 2.4, hop: 1, clear: 1.5, stride: 1.05, armAmp: 1.0, elbow: 0.25 } },
  lop: { ko: '롭이어 토끼', fur: ['#e9dccb', '#c9a888', '#f4eee6'], ears: 'lop', inner: PINK, nose: NOSE_P, tail: 'puff', size: 0.95 , body: { legK: 0.76, foot: 1.5, bodyD: 1.25, bounce: 2.0, hop: 0.6, clear: 1.3, stride: 1.0, elbow: 0.25 } },
  bear: { ko: '곰', fur: ['#9a6a45', '#c9945e', '#6e4c37', '#e9d9c2'], ears: 'round', inner: '#e8c9a8', snout: 0.28, nose: NOSE_D, tail: 'puff', build: 'sturdy', size: 1.15 , body: { belly: 1.15, heads: 2.6, bodyD: 1.42, shoulder: 1.15, limbR: 1.5, legR: 1.4, legK: 0.66, stride: 1.02, bounce: 1.0, sway: 1.6, twist: 1.3, armOut: 0.08, waddle: 0.05, armAmp: 1.0 } },
  panda: { ko: '판다', fur: ['#f5f3ef'], ears: 'round', earC: '#2c2a33', eye: 'patch', snout: 0.15, nose: NOSE_D, tail: 'puff', build: 'sturdy', size: 1.12 , body: { belly: 1.22, heads: 2.55, bodyD: 1.5, shoulder: 1.12, limbR: 1.5, legR: 1.45, legK: 0.62, stride: 0.98, bounce: 1.15, sway: 1.5, armOut: 0.1, waddle: 0.07, armAmp: 0.95 } },
  fox: { ko: '여우', fur: ['#e8803a', '#f0a050', '#d9d4cf'], ears: 'fox', inner: CREAM, tipC: '#3a2a26', snout: 0.48, nose: NOSE_D, tail: 'bushy', tailTip: '#f7f2ea' , body: { heads: 2.7, belly: 1.0, legK: 0.84, limbR: 1.1, legR: 1.0, bodyD: 1.08, stride: 1.22, bounce: 1.35, lean: 0.04, sway: 1.3 } },
  mouse: { ko: '생쥐', fur: ['#b9b4b6', '#d9cdc2', '#8f8a8c'], ears: 'mouse', inner: PINK, nose: NOSE_P, tail: 'thin', tailC: '#f0b0b8', whisk: 1, size: 0.8 , body: { heads: 2.25, headW: 1.3, legK: 0.68, limbR: 1.1, legR: 1.0, stride: 0.88, bounce: 1.9, armAmp: 1.5 } },
  hamster: { ko: '햄스터', fur: ['#e9b77a', '#f2d7ae', '#d6d0c6'], ears: 'small', inner: PINK, nose: NOSE_P, cheeks: 1, tail: 'none', build: 'sturdy', size: 0.78 , body: { belly: 1.3, heads: 2.2, bodyD: 1.5, shoulder: 1.2, legK: 0.58, limbR: 1.35, legR: 1.3, stride: 0.8, bounce: 2.0, waddle: 0.04, armAmp: 1.4 } },
  pig: { ko: '돼지', fur: ['#f6c2c6', '#f2b0b8', '#e8d2c8'], ears: 'pig', pigNose: 1, nose: '#e78d9a', tail: 'curl', build: 'sturdy' , body: { belly: 1.25, bodyD: 1.55, shoulder: 1.08, legK: 0.62, legR: 1.35, limbR: 1.4, stride: 0.95, bounce: 1.4, waddle: 0.06, sway: 1.4 } },
  sheep: { ko: '양', fur: ['#f4eee2', '#e9e4dc'], wool: '#fffaf0', ears: 'side', horns: 'ram', hornC: '#d8c3a0', snout: 0.2, nose: '#8a6f6a', tail: 'puff' , body: { belly: 1.15, bodyD: 1.4, shoulder: 1.05, legK: 0.74, legR: 0.95, stride: 1.0, bounce: 1.6, clear: 1.2 } },
  cow: { ko: '소', fur: ['#f4f1ea'], spots: '#3a3436', ears: 'side', horns: 'nub', hornC: '#efe3c8', snout: 0.32, snoutC: '#f2c2c0', nose: '#d88a92', tail: 'tuft', build: 'sturdy', size: 1.12 , body: { belly: 1.1, heads: 2.6, bodyD: 1.45, shoulder: 1.15, legK: 0.72, limbR: 1.45, legR: 1.4, stride: 1.05, bounce: 0.85, armAmp: 0.85, sway: 1.5, twist: 1.2 } },
  deer: { ko: '사슴', fur: ['#c88a55', '#b5774a'], ears: 'side', antlers: '#c9a77a', snout: 0.36, nose: NOSE_D, tail: 'puff', dots: '#f4e8d6', size: 1.1 , body: { heads: 2.8, belly: 0.96, legK: 0.98, legR: 1.0, limbR: 1.02, neck: 0.55, bodyD: 1.05, stride: 1.3, bounce: 1.5, clear: 1.5, lean: -0.02 } },
  koala: { ko: '코알라', fur: ['#a9a7ad', '#bdb8b4'], ears: 'koala', inner: '#eceae6', bigNose: '#3a3438', tail: 'none', build: 'sturdy' , body: { belly: 1.2, bodyD: 1.38, shoulder: 1.12, legK: 0.62, limbR: 1.4, legR: 1.35, stride: 0.92, bounce: 0.85, armAmp: 0.75, lean: 0.03, waddle: 0.04 } },
  raccoon: { ko: '라쿤', fur: ['#9b9690', '#8c8780'], ears: 'small', inner: '#e8e4dc', eye: 'patch', snout: 0.22, nose: NOSE_D, tail: 'ringed', ringC: '#3c3a40' , body: { bodyD: 1.25, legK: 0.72, stride: 1.02, bounce: 1.3, armAmp: 0.75, lean: 0.06, elbow: 0.35 } },
  lion: { ko: '사자', fur: ['#e6b25e', '#efc276'], mane: ['#a8662e', '#c0763a', '#8c5528'], ears: 'round', snout: 0.22, nose: '#7a4a3a', tail: 'tuft', build: 'sturdy', size: 1.1 , body: { heads: 2.7, shoulder: 1.22, limbR: 1.45, legR: 1.3, bodyD: 1.3, legK: 0.76, stride: 1.18, bounce: 1.0, armAmp: 1.15, sway: 0.8, lean: -0.04 } },
  tiger: { ko: '호랑이', fur: ['#f08a3a', '#f4efe6'], stripes: '#2f2a2c', ears: 'round', inner: CREAM, snout: 0.2, nose: NOSE_P, tail: 'long', whisk: 1, size: 1.08 , body: { heads: 2.7, shoulder: 1.16, limbR: 1.38, legR: 1.28, bodyD: 1.25, legK: 0.78, stride: 1.2, bounce: 1.1, sway: 1.2, lean: 0.02 } },
  elephant: { ko: '코끼리', fur: ['#a7b1bf', '#c3c9d3', '#c4b3d3'], ears: 'elephant', inner: '#e3c3cc', trunk: 1, tail: 'thin', build: 'sturdy', size: 1.22, headW: 1.08 , body: { belly: 1.18, heads: 2.7, bodyD: 1.62, shoulder: 1.2, limbR: 1.6, legR: 1.65, legK: 0.62, foot: 1.35, stride: 0.95, bounce: 0.7, sway: 1.7, twist: 1.2, waddle: 0.05, armAmp: 0.8, armOut: 0.08 } },
  frog: { ko: '개구리', fur: ['#7cc36a', '#a6d65a', '#5fb59a'], ears: 'none', frogEyes: 1, tail: 'none', size: 0.88 , body: { belly: 1.15, heads: 2.4, headW: 1.32, legR: 1.25, legK: 0.62, bodyD: 1.25, foot: 1.5, bounce: 2.6, hop: 1, clear: 1.7, stanceW: 0.04, armOut: 0.12, stride: 1.0 } },
  duck: { ko: '오리', fur: ['#fbf6ea', '#f7e27a'], beak: 'duck', ears: 'none', tail: 'duck', feetC: BEAK, size: 0.86, build: 'sturdy' , body: { heads: 2.3, belly: 1.45, legK: 0.5, legR: 1.0, bodyD: 1.5, shoulder: 1.12, foot: 1.6, stride: 0.75, bounce: 1.1, waddle: 0.14, sway: 2.0, armAmp: 0.45, armOut: 0.28, elbow: -0.15 } },
  penguin: { ko: '펭귄', fur: ['#33394a', '#2c3e5c'], beak: 'penguin', ears: 'none', tail: 'none', feetC: BEAK, size: 0.9, build: 'sturdy' , body: { belly: 1.38, heads: 2.4, legK: 0.44, legR: 1.05, bodyD: 1.55, shoulder: 1.18, foot: 1.5, stride: 0.68, bounce: 0.8, waddle: 0.16, sway: 2.2, armAmp: 0.25, armOut: 0.32, elbow: -0.2, lean: -0.03 } },
  owl: { ko: '부엉이', fur: ['#9a7454', '#c09a72', '#8a8a92'], beak: 'owl', ears: 'tuft', tail: 'none', size: 0.9, build: 'sturdy' , body: { shoulder: 1.18, belly: 1.32, heads: 2.4, bodyD: 1.45, legK: 0.52, legR: 1.0, stride: 0.8, bounce: 1.0, waddle: 0.07, armAmp: 0.55, armOut: 0.16 } },
  squirrel: { ko: '다람쥐', fur: ['#c9733e', '#a8693f', '#8f8a86'], ears: 'cat', earS: 0.7, inner: CREAM, nose: NOSE_D, cheeks: 1, tail: 'squirrel', size: 0.84 , body: { heads: 2.4, legK: 0.74, limbR: 1.1, legR: 1.05, stride: 0.95, bounce: 2.2, hop: 0.5, lean: 0.04, armAmp: 1.2, elbow: 0.3 } },
  hedgehog: { ko: '고슴도치', fur: ['#e9d2b0', '#f0dcc0'], spikes: '#7a6250', ears: 'small', snout: 0.3, nose: NOSE_D, tail: 'none', size: 0.8, build: 'sturdy' , body: { shoulder: 1.18, belly: 1.3, heads: 2.2, bodyD: 1.45, legK: 0.5, legR: 1.15, stride: 0.72, bounce: 1.4, armAmp: 1.4, waddle: 0.03 } },
  monkey: { ko: '원숭이', fur: ['#8a5a3c', '#a06c48'], ears: 'side', earRound: 1, inner: '#f0d2b4', nose: '#6a4a3a', tail: 'long', size: 1.02 , body: { heads: 2.7, belly: 1.02, armK: 1.28, limbR: 1.12, legK: 0.72, legR: 1.05, stride: 1.05, bounce: 1.8, lean: 0.07, armAmp: 1.6, armOut: 0.05 } },
};
export const SPECIES_IDS = Object.keys(SPECIES);

const mix = (a, b, k) => {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
};
const darker = (h, k) => mix(h, '#000000', 1 - k);

const STYLE_CACHE = new Map();
export const PLUMP = { shoulder: 1.42, belly: 1.3, bodyD: 1.2, limbR: 1.2, legR: 1.2 };
/** 종의 화풍(눈 모양·머리 폭만 다름) — 같은 종은 같은 객체 */
export function critterStyle(sp) {
  const S = SPECIES[sp] || SPECIES.cat;
  let st = STYLE_CACHE.get(sp);
  if (!st) {
    st = { ...CRITTER, ...(S.body || {}), eye: S.eye || 'paw', headW: (S.body?.headW ?? CRITTER.headW) * (S.headW || 1), species: sp };
    // 통통함(모든 종 공통 배수, 종 사이 차이는 그대로): 사람 몸통을 물려받아 머리에 비해 너무 가늘던 것 — 어깨·배·몸 두께·팔다리를 키우고 팔을 조금 더 벌림
    for (const k in PLUMP) st[k] = (st[k] ?? 1) * PLUMP[k];
    st.armOut = (st.armOut ?? 0) + 0.07;
    STYLE_CACHE.set(sp, st);
  }
  return st;
}

/** 노드 id → 종(시드 고정) */
export function speciesOf(id) { return SPECIES_IDS[(hash32(String(id) + "#species") >>> 0) % SPECIES_IDS.length]; }

/**
 * 노드 하나의 동물 캐릭터: 사람 외형 어휘로 옷을 고르고, 털색·장신구는 동물 마을 쪽에서 고른다.
 * @returns {id, role, A, build, skel, pieces, far, seed, species}
 */
export function critterOf(id, role = 'staff', { species = null, salt = 0 } = {}) {
  const sp = species && SPECIES[species] ? species : speciesOf(id);
  const S = SPECIES[sp];
  const r = rng(hash32(String(id) + '#critter#' + salt));
  const pick = (a) => a[Math.floor(r() * a.length) % a.length];
  const A = { ...appearance(id, role === 'lead' ? 'lead' : 'staff', salt) };
  A.fur = pick(S.fur);
  A.skin = A.fur; A.noHair = true; A.beard = null; A.hairAcc = null; A.hair = A.fur;
  if (A.legC && A.legC !== A.skin && r() < 0.5) A.legC = null;
  if (!A.legC || A.bottom === 'shorts') A.legC = A.fur;
  // 신발: 반쯤은 맨발(털색 발), 새는 주황 발
  if (S.feetC) { A.shoe = 'paw'; A.shoeC = S.feetC; }
  else if (r() < 0.5) { A.shoe = 'paw'; A.shoeC = darker(A.fur, 0.86); }
  // 동물 마을 장신구 — 머리 하나, 목 하나, 멜빵바지
  const hw = r();
  A.head = hw < 0.12 ? 'ribbon' : hw < 0.22 ? 'flower' : hw < 0.3 ? 'beret' : hw < 0.37 ? 'straw' : hw < 0.42 ? 'party' : hw < 0.45 ? 'crown' : null;
  A.headC = pick(['#ef6f86', '#f7b733', '#6fb8e8', '#9b7fe0', '#ff8f5a', '#5fbf8f', '#e94f4f']);
  if (A.head) A.hat = null; // 사람 모자 대신
  if (A.hat && (S.ears === 'bunny' || S.ears === 'elephant')) A.hat = null;
  const nk = r();
  if (!A.neck || A.cls !== 'formal') A.neck = nk < 0.14 ? 'bell' : nk < 0.24 ? 'bandana' : nk < 0.32 ? 'bow' : nk < 0.38 ? 'scarf' : null;
  if (A.neck && !A.neckC) A.neckC = pick(['#e94f4f', '#f7b733', '#6fb8e8', '#5fbf8f', '#ef6f86']);
  if (A.neck === 'bandana' || A.neck === 'bell') A.neckC = pick(['#e94f4f', '#3f72d8', '#f7b733', '#5fbf8f']);
  A.overalls = A.cls !== 'formal' && A.top !== 'dress' && A.top !== 'coat' && r() < 0.18;
  if (A.overalls) { A.bottom = 'jeans'; A.bottomC = pick(['#5b84c4', '#c9a56a', '#e58a8a', '#7db07a']); }
  A.species = sp;

  // 종 체형 성향: 대개 그 체형, 아니면 사람 규칙 — 단 반대쪽 끝(통통한 종의 마른 체형, 날씬한 종의 통통 체형)은 보통으로
  let build = S.build && r() < 0.8 ? S.build : buildOf(id, A);
  if (S.build && build !== S.build && build !== 'average' && (S.build === 'sturdy' || S.build === 'slim')) build = 'average';
  const skel = makeSkeleton(A.sex, build, { height: (S.size || 1) * (0.97 + ((A.h || 1) - 1) * 0.6), style: critterStyle(sp) });
  const pieces = critterPieces(skel, A, S);
  const far = farPiecesOf(skel, A);
  return { id, role, A, build, skel, pieces, far, seed: hash32(String(id)), species: sp };
}

/** 사람 스킨 + 동물 부위 + 장신구 */
export function critterPieces(skel, A, S) {
  const P = piecesOf(skel, A);
  const d = skel.dims, ST = skel.style;
  const W = d.headW, Hh = skel.headH, D = W * 1.07;
  const fur = A.fur, light = mix(fur, '#ffffff', 0.62), dark = darker(fur, 0.62);
  const add = (bone, geo, at, size, color, extra) => { const p = { bone, geo, at, rot: null, size, color, core: true }; if (extra) Object.assign(p, extra); if (p.minor || p.prop) p.core = false; P.push(p); return p; };
  /** 머리 기준 자리: x 폭 비, y 턱 0 → 정수리 1, z 깊이 비(앞 +0.5) */
  const h = (x, y, z) => [x * W, -0.04 * Hh + y * Hh, 0.018 * Hh + z * D];
  const both = (f) => { f(1); f(-1); };
  const n0 = P.length;

  // ── 귀 ──
  const earC = S.earC || (S.earDark ? darker(fur, S.earDark) : fur), inner = S.inner || light, es = S.earS || 1;
  switch (S.ears) {
    case 'cat': case 'fox': both((sg) => {
      const tall = S.ears === 'fox' ? 0.34 : 0.26;
      add('head', 'spike', h(sg * 0.29, 0.84, -0.02), [W * 0.16 * es, Hh * tall * es, D * 0.09], earC, { rot: [0, 0, -sg * 0.28] });
      add('head', 'spike', h(sg * 0.28, 0.86, 0.025), [W * 0.1 * es, Hh * tall * 0.7 * es, D * 0.05], inner, { rot: [0, 0, -sg * 0.28], minor: 1 });
      if (S.tipC) add('head', 'spike', h(sg * (0.29 + 0.07), 0.84 + tall * 0.62, -0.02), [W * 0.07, Hh * tall * 0.4, D * 0.095], S.tipC, { rot: [0, 0, -sg * 0.28], minor: 1 });
    }); break;
    case 'bunny': both((sg) => {
      add('head', 'limb', h(sg * 0.15, 0.9, -0.06), [W * 0.1, Hh * 0.62, D * 0.065], earC, { rot: [Math.PI - 0.12, 0, sg * 0.2], dyn: 'hair' });
      add('head', 'limb', h(sg * 0.15, 0.93, -0.03), [W * 0.06, Hh * 0.5, D * 0.04], inner, { rot: [Math.PI - 0.12, 0, sg * 0.2], dyn: 'hair', minor: 1 });
    }); break;
    case 'lop': both((sg) => add('head', 'limb', h(sg * 0.43, 0.82, -0.02), [W * 0.12, Hh * 0.6, D * 0.08], darker(fur, 0.9), { rot: [0.05, 0, sg * 0.18], dyn: 'hair' })); break;
    case 'flop': both((sg) => add('head', 'limb', h(sg * 0.44, 0.84, -0.02), [W * 0.13, Hh * 0.44, D * 0.07], earC, { rot: [0.1, 0, sg * 0.32], dyn: 'hair' })); break;
    case 'round': case 'small': case 'mouse': case 'koala': both((sg) => {
      const k = { round: [0.135, 0.34, 0.86], small: [0.1, 0.31, 0.88], mouse: [0.24, 0.38, 0.84], koala: [0.22, 0.47, 0.74] }[S.ears];
      add('head', 'sphere', h(sg * k[1], k[2], -0.04), [W * k[0], W * k[0] * 0.95, D * (S.ears === 'koala' ? 0.09 : 0.06)], earC);
      add('head', 'sphere', h(sg * k[1], k[2] - 0.005, 0.0), [W * k[0] * 0.62, W * k[0] * 0.58, D * 0.04], inner, { minor: 1 });
    }); break;
    case 'pig': both((sg) => add('head', 'spike', h(sg * 0.3, 0.84, 0.06), [W * 0.13, Hh * 0.18, D * 0.06], darker(fur, 0.92), { rot: [0.7, 0, -sg * 0.45] })); break;
    case 'side': both((sg) => {
      if (S.earRound) { add('head', 'sphere', h(sg * 0.52, 0.55, -0.02), [W * 0.12, W * 0.12, D * 0.05], fur, { rot: [0, sg * 0.4, 0] }); add('head', 'sphere', h(sg * 0.53, 0.55, 0.01), [W * 0.07, W * 0.07, D * 0.03], inner, { minor: 1, rot: [0, sg * 0.4, 0] }); }
      else add('head', 'sphere', h(sg * 0.54, 0.66, 0), [W * 0.17, Hh * 0.065, D * 0.08], fur, { rot: [0, 0, -sg * 0.35] });
    }); break;
    case 'elephant': both((sg) => {
      add('head', 'sphere', h(sg * 0.52, 0.52, -0.1), [W * 0.32, Hh * 0.34, D * 0.05], fur, { rot: [0, sg * 0.55, 0], dyn: 'hair' });
      add('head', 'sphere', h(sg * 0.5, 0.52, -0.06), [W * 0.22, Hh * 0.24, D * 0.03], inner, { rot: [0, sg * 0.55, 0], dyn: 'hair', minor: 1 });
    }); break;
    case 'tuft': both((sg) => add('head', 'spike', h(sg * 0.3, 0.86, 0.0), [W * 0.09, Hh * 0.2, D * 0.06], darker(fur, 0.8), { rot: [0, 0, -sg * 0.5] })); break;
  }
  // ── 뿔·갈기·양털·가시·무늬 ──
  if (S.horns === 'nub') both((sg) => add('head', 'spike', h(sg * 0.2, 0.93, 0.02), [W * 0.06, Hh * 0.13, W * 0.06], S.hornC, { rot: [0, 0, -sg * 0.35] }));
  if (S.horns === 'ram') both((sg) => add('head', 'ring', h(sg * 0.42, 0.7, -0.02), [Hh * 0.15, W * 0.05, D * 0.15], S.hornC, { rot: [0, 0, Math.PI / 2] }));
  if (S.antlers) both((sg) => {
    add('head', 'limb', h(sg * 0.2, 0.92, -0.04), [W * 0.03, Hh * 0.38, W * 0.03], S.antlers, { rot: [Math.PI - 0.2, 0, sg * 0.35] });
    add('head', 'limb', h(sg * 0.3, 1.08, -0.07), [W * 0.024, Hh * 0.18, W * 0.024], S.antlers, { rot: [Math.PI - 0.1, 0, sg * 1.0], minor: 1 });
  });
  if (S.mane) {
    const mc = S.mane[Math.abs(hash32(fur + A.top)) % S.mane.length], n = 12;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; add('head', 'sphere', h(0.53 * Math.sin(a), 0.48 + 0.5 * Math.cos(a), -0.1), [W * 0.17, W * 0.17, D * 0.16], mc, { minor: i % 2 }); }
  }
  if (S.wool) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add('head', 'sphere', h(0.27 * Math.sin(a), 0.92 + 0.04 * Math.cos(a * 2), 0.27 * Math.cos(a) - 0.04), [W * 0.16, W * 0.13, W * 0.16], S.wool, { minor: i % 3 === 2 ? 1 : 0 }); }
  if (S.spikes) for (let i = 0; i < 11; i++) {
    const a = ((i % 6) - 2.5) / 2.5, row = i < 6 ? 0 : 1;
    add('head', 'spike', h(a * 0.32, 0.86 - row * 0.28, -0.3 - row * 0.08), [W * 0.07, Hh * 0.26, W * 0.07], S.spikes, { rot: [-1.0 - row * 0.3, 0, -a * 0.5], minor: i % 3 === 2 ? 1 : 0 });
  }
  if (S.stripes) { for (const [x, y, rz] of [[0, 0.86, 0], [0.13, 0.82, 0.25], [-0.13, 0.82, -0.25]]) add('head', 'rbox', h(x, y, 0.43), [W * 0.022, Hh * 0.07, D * 0.03], S.stripes, { rot: [-0.5, 0, rz], minor: 1 });
    both((sg) => add('head', 'rbox', h(sg * 0.47, 0.55, 0.15), [W * 0.02, Hh * 0.06, D * 0.06], S.stripes, { rot: [0, 0, sg * 1.2], minor: 1 })); }
  if (S.spots) { add('head', 'sphere', h(0.3, 0.74, 0.22), [W * 0.15, Hh * 0.12, D * 0.12], S.spots, { minor: 1 }); add('chest', 'sphere', [-d.shoulderHalf * 0.4, d.chest * 0.4, -d.chestDepth * 0.85], [d.shoulderHalf * 0.3, d.chest * 0.2, d.chestDepth * 0.2], S.spots, { minor: 1 }); }
  if (S.dots) for (const [x, y] of [[0.18, 0.88], [-0.12, 0.9], [0.02, 0.95]]) add('head', 'nub', h(x, y, 0.08), [W * 0.035, W * 0.035, W * 0.02], S.dots, { minor: 1 });
  // ── 주둥이·코·부리·수염·뺨 ──
  if (S.snout) {
    const s = S.snout, sc = S.snoutC || light, zc = 0.36 + s * 0.06, sz = 0.1 + s * 0.2;
    add('head', 'sphere', h(0, 0.27, zc), [W * (0.16 + s * 0.05), Hh * (0.12 - s * 0.02), D * sz], sc);
    if (S.nose) add('head', 'sphere', h(0, 0.31, zc + sz * 0.92), [W * 0.055, Hh * 0.04, D * 0.04], S.nose);
  } else if (S.nose && !S.pigNose) add('head', 'sphere', h(0, 0.34, 0.47), [W * 0.045, Hh * 0.032, D * 0.03], S.nose);
  if (S.pigNose) {
    add('head', 'sphere', h(0, 0.3, 0.46), [W * 0.13, Hh * 0.085, D * 0.07], S.nose);
    both((sg) => add('head', 'nub', h(sg * 0.035, 0.3, 0.52), [W * 0.018, Hh * 0.025, D * 0.01], darker(S.nose, 0.6), { minor: 1 }));
  }
  if (S.bigNose) add('head', 'sphere', h(0, 0.33, 0.47), [W * 0.085, Hh * 0.1, D * 0.06], S.bigNose);
  if (S.trunk) {
    add('head', 'limb', h(0, 0.36, 0.44), [W * 0.085, Hh * 0.34, W * 0.08], fur, { rot: [-0.55, 0, 0], dyn: 'hair' });
    add('head', 'nub', h(0, 0.08, 0.66), [W * 0.07, W * 0.06, W * 0.05], darker(fur, 0.92), { minor: 1 });
  }
  if (S.beak === 'duck') { add('head', 'rbox', h(0, 0.33, 0.5), [W * 0.17, Hh * 0.04, D * 0.15], BEAK); add('head', 'rbox', h(0, 0.28, 0.47), [W * 0.14, Hh * 0.03, D * 0.11], darker(BEAK, 0.88), { minor: 1 }); }
  if (S.beak === 'penguin') add('head', 'spike', h(0, 0.33, 0.45), [W * 0.065, D * 0.16, Hh * 0.04], BEAK, { rot: [Math.PI / 2, 0, 0] });
  if (S.beak === 'owl') add('head', 'spike', h(0, 0.37, 0.47), [W * 0.05, Hh * 0.09, D * 0.05], '#e8b04a', { rot: [Math.PI - 0.4, 0, 0] });
  if (S.frogEyes) both((sg) => add('head', 'sphere', h(sg * 0.24, 0.9, 0.14), [W * 0.15, W * 0.13, W * 0.14], fur));
  if (S.cheeks) both((sg) => add('head', 'sphere', h(sg * 0.31, 0.27, 0.3), [W * 0.16, Hh * 0.12, D * 0.13], light));
  if (S.whisk) both((sg) => { for (const dy of [0.02, -0.02]) add('head', 'rbox', h(sg * 0.36, 0.32 + dy, 0.44), [W * 0.1, 0.0016, 0.0016], darker(fur, 0.45), { rot: [0, 0, sg * dy * 6], minor: 1 }); });

  // ── 꼬리(골반 뒤, 머리카락 스프링으로 흔들림) ──
  tail(add, d, S, fur, light);

  // ── 동물 마을 장신구 ──
  const c = A.headC;
  if (A.head === 'ribbon') { const x = S.ears === 'bunny' ? 0.15 : 0.24; both((sg) => add('head', 'sphere', h(x + sg * 0.07, 0.93, 0.08), [W * 0.07, W * 0.055, W * 0.03], c, { rot: [0, 0, sg * 0.5] })); add('head', 'nub', h(x, 0.93, 0.1), [W * 0.03, W * 0.03, W * 0.025], darker(c, 0.85)); }
  if (A.head === 'flower') { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add('head', 'nub', h(0.3 + 0.045 * Math.cos(a), 0.83 + 0.045 * Math.sin(a), 0.2), [W * 0.04, W * 0.04, W * 0.02], c, { minor: i > 2 ? 1 : 0 }); } add('head', 'nub', h(0.3, 0.83, 0.22), [W * 0.03, W * 0.03, W * 0.02], '#ffd84a'); }
  if (A.head === 'beret') { add('head', 'sphere', h(0.06, 0.94, -0.03), [W * 0.46, Hh * 0.11, D * 0.47], c, { rot: [0, 0, 0.18] }); add('head', 'nub', h(0.08, 1.04, -0.03), [W * 0.03, W * 0.04, W * 0.03], darker(c, 0.8), { minor: 1 }); }
  if (A.head === 'straw') { add('head', 'sphere', h(0, 0.86, -0.01), [W * 0.78, Hh * 0.025, D * 0.75], '#e9cf8a'); add('head', 'sphere', h(0, 0.92, -0.01), [W * 0.36, Hh * 0.13, D * 0.36], '#e9cf8a'); add('head', 'ring', h(0, 0.89, -0.01), [W * 0.37, Hh * 0.035, D * 0.37], c, { minor: 1 }); }
  if (A.head === 'party') { add('head', 'spike', h(0.12, 0.93, 0), [W * 0.15, Hh * 0.4, W * 0.15], c, { rot: [0, 0, -0.25] }); add('head', 'nub', h(0.25, 1.32, 0), [W * 0.05, W * 0.05, W * 0.05], '#fffaf0'); }
  if (A.head === 'crown') { add('head', 'ring', h(0, 0.96, 0), [W * 0.2, Hh * 0.05, W * 0.2], '#f2c14e'); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add('head', 'spike', h(0.19 * Math.sin(a), 0.99, 0.19 * Math.cos(a)), [W * 0.04, Hh * 0.08, W * 0.04], '#f2c14e', { minor: i > 2 ? 1 : 0 }); } }
  if (A.neck === 'bell') { add('neck', 'ring', [0, d.neck * 0.2, 0], [d.neckR * 1.55, d.neckR * 0.45, d.neckR * 1.5], A.neckC); add('chest', 'sphere', [0, d.chest * 0.94, d.chestDepth * 0.98], [d.neckR * 0.5, d.neckR * 0.5, d.neckR * 0.5], '#f2c14e'); }
  if (A.neck === 'bandana') { add('neck', 'ring', [0, d.neck * 0.1, 0], [d.neckR * 1.6, d.neckR * 0.6, d.neckR * 1.55], A.neckC); add('chest', 'spike', [0, d.chest * 0.98, d.chestDepth * 0.9], [d.shoulderHalf * 0.3, d.chest * 0.34, 0.012], A.neckC, { rot: [Math.PI + 0.25, 0, 0] }); }
  if (A.overalls) {
    add('chest', 'rbox', [0, d.chest * 0.42, d.chestDepth * 0.86], [d.shoulderHalf * 0.42, d.chest * 0.34, d.chestDepth * 0.2], A.bottomC);
    both((sg) => add('chest', 'rbox', [sg * d.shoulderHalf * 0.36, d.chest * 0.66, 0], [0.012, d.chest * 0.32, d.chestDepth * 1.04], A.bottomC, { minor: 1 }));
    both((sg) => add('chest', 'nub', [sg * d.shoulderHalf * 0.3, d.chest * 0.72, d.chestDepth * 1.02], [0.01, 0.01, 0.006], '#f2c14e', { minor: 1 }));
  }
  for (let i = n0; i < P.length; i++) P[i].color = pastel(P[i].color, ST.pastel ? ST.pastel * 0.6 : 0);
  return P;
}

/** 꼬리: 골반 뒤에서 뻗음. 방향 = rx 로 limb(아래로 뻗는 형상)를 돌림 — rx 2.3 ≈ 뒤 위로 */
function tail(add, d, S, fur, light) {
  const at = [0, -d.pelvis * 0.5, -d.bellyDepth * 0.9], r = d.thighR, L = d.thigh;
  const along = (rx, len, k) => [at[0], at[1] - Math.cos(rx) * len * k, at[2] - Math.sin(rx) * len * k];
  switch (S.tail) {
    case 'long': add('hips', 'limb', at, [r * 0.28, L * 1.5, r * 0.28], fur, { rot: [2.4, 0, 0], dyn: 'hair' }); break;
    case 'thin': add('hips', 'limb', at, [r * 0.16, L * 1.6, r * 0.16], S.tailC || darker(fur, 0.9), { rot: [1.0, 0, 0], dyn: 'hair' }); break; // 뒤 아래로 늘어짐
    case 'bushy': {
      add('hips', 'sphere', along(2.0, L, 0.6), [r * 0.75, L * 0.68, r * 0.7], fur, { rot: [2.0, 0, 0], dyn: 'hair' });
      add('hips', 'sphere', along(2.0, L, 1.15), [r * 0.48, L * 0.3, r * 0.46], S.tailTip || light, { rot: [2.0, 0, 0], dyn: 'hair' });
      break;
    }
    case 'squirrel': add('hips', 'sphere', [0, d.pelvis * 0.35, -d.bellyDepth * 1.55], [r * 0.95, L * 1.25, r * 0.85], fur, { rot: [-0.25, 0, 0], dyn: 'hair' }); break;
    case 'ringed': {
      add('hips', 'sphere', along(2.1, L, 0.65), [r * 0.55, L * 0.75, r * 0.55], fur, { rot: [2.1, 0, 0], dyn: 'hair' });
      for (const k of [0.45, 0.8, 1.15]) add('hips', 'ring', along(2.1, L, k), [r * 0.5, L * 0.06, r * 0.5], S.ringC, { rot: [2.1, 0, 0], dyn: 'hair', minor: 1 });
      break;
    }
    case 'puff': add('hips', 'sphere', [0, -d.pelvis * 0.45, -d.bellyDepth * 1.02], [r * 0.48, r * 0.48, r * 0.42], light); break;
    case 'wag': add('hips', 'limb', at, [r * 0.3, L * 0.9, r * 0.3], fur, { rot: [2.7, 0, 0], dyn: 'hair' }); break;
    case 'curl': add('hips', 'ring', [0, -d.pelvis * 0.35, -d.bellyDepth * 1.08], [r * 0.32, r * 0.12, r * 0.32], darker(fur, 0.92), { rot: [Math.PI / 2, 0, 0] }); break;
    case 'tuft': {
      add('hips', 'limb', at, [r * 0.14, L * 1.3, r * 0.14], fur, { rot: [0.65, 0, 0], dyn: 'hair' }); // 뒤 아래로 늘어진 끝에 술
      add('hips', 'sphere', along(0.65, L * 1.3, 1), [r * 0.28, r * 0.36, r * 0.28], darker(fur, 0.55), { dyn: 'hair' });
      break;
    }
    case 'duck': add('hips', 'spike', [0, -d.pelvis * 0.3, -d.bellyDepth * 0.95], [r * 0.5, r * 0.9, r * 0.25], fur, { rot: [-1.0, 0, 0] }); break;
  }
}

/**
 * 추론 effort 옷차림(복셀 사다리를 동물 옷장으로 옮김 — 한 단계 = 한 겹, medium(2) = 지금 모습).
 *   low(1)   편한 차림: 반팔·반바지·맨발(팀장은 재킷 벗은 폴로), 목 장신구 내려놓음
 *   high(3)  셔츠 + 가디건(조끼 색) — 멜빵바지 벗음
 *   xhigh·max(4) 정장 한 벌(쓰리피스) + 넥타이(암컷 리본) + 헤드셋(귀가 큰 종은 생략) — 머리 장식은 리본·꽃만 남김
 *   색은 복셀과 같은 무채·저채도(EFF_HEX) — 상태색·과열 물듦과 겹치지 않게. 결정적(id 씨앗).
 */
export function critterDress(A, level, S = null) {
  if (!A || !level || level === 2) return A;
  const formal = A.cls === 'formal', F = A.sex === 'f';
  const h = hash32(String(A.sig || '') + '|' + A.fur + '|' + (A.species || '') + '|eff');
  const pick = (arr, k = 0) => arr[(h >>> k) % arr.length];
  const D = { ...A, eff: level, overalls: false };
  if (level === 1) {
    D.top = formal ? 'polo' : 'tee'; D.topC = formal ? (A.top2C || A.topC) : A.topC;
    if (A.bottom !== 'skirt' && A.bottom !== 'dress' && A.top !== 'dress') D.bottom = 'shorts';
    if (D.bottom === 'shorts') D.legC = A.fur;
    D.shoe = 'paw'; D.shoeC = S && S.feetC ? S.feetC : darker(A.fur, 0.86);
    D.neck = null; D.neckC = null; D.pack = null; D.phones = null;
    return D;
  }
  const shirtC = formal ? (A.top2C || pick(EFF_HEX.shirt)) : pick(EFF_HEX.shirt);
  if (A.bottom === 'dress' || A.top === 'dress') { D.bottom = 'skirt'; if (D.top === 'dress') D.top = 'tee'; }
  if (level === 3) {
    D.top = 'cardigan'; D.topC = pick(EFF_HEX.vest, 3); D.top2C = shirtC;
    if (!formal) { D.neck = null; D.neckC = null; }
    if (A.bottom === 'shorts') { D.bottom = 'chinos'; D.legC = null; }
    return D;
  }
  D.top = 'suit3'; D.topC = pick(EFF_HEX.jacket, 6); D.top2C = shirtC;
  D.neck = F ? 'bow' : 'tie'; D.neckC = pick(EFF_HEX.tie, 9);
  if (D.bottom !== 'skirt') D.bottom = 'slacks';
  D.bottomC = D.topC; D.legC = null;
  if (!(S && S.feetC)) { D.shoe = 'oxford'; D.shoeC = pick(EFF_HEX.oxford, 12); }
  if (D.head !== 'ribbon' && D.head !== 'flower') D.head = null;
  D.hat = null; D.pack = null;
  D.phones = S && (S.ears === 'bunny' || S.ears === 'elephant' || S.ears === 'lop') ? null : EFF_HEX.headset;
  return D;
}

/** 같은 뼈대(동작·키 그대로)에 effort 옷만 갈아입힌 캐릭터. level 없음·medium 은 원래 C */
export function critterWithEffort(C, level) {
  if (!C || !level || level === 2) return C;
  const S = SPECIES[C.species];
  const A = critterDress(C.A, level, S);
  return { ...C, A, pieces: critterPieces(C.skel, A, S), far: farPiecesOf(C.skel, A), eff: level };
}
