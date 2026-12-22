// Poly Studio(Animals) — 복셀 오피스 캐릭터 상태 → 동물 캐릭터 동작(순수, DOM·three 없음). .
//   입력: ch = voxel/character-core Character(state·target·workCat·errand·flinchUntil·readUntil·cmdUntil·errUntil·_heat·lead·hash)
//         t = 렌더러 시각(초, character.js pose 와 같은 시계), speed = 이번 프레임 실제 이동 속력(m/s, 세계 단위)
//   출력: { loco:'idle'|'walk'|'run', speed(스켈레톤 단위), gesture|null, expr 입력 {v,e,working,recent,waiting,stuck} }
//   복셀 오피스 poseBase(character.js)와 같은 우선순위로 고른다 — 걷기 > 몸짓(연구소) > 탕비실 > 들여다보기 > 의뢰인 > 감독 > 멈칫 > 카드 읽기 > 로봇 지시 > 책상 작업 > 쉼.

import { stationGesture } from './studio-outing-core.mjs';

/** 세계 → 스켈레톤 배율(동물 키 1.0～1.45 → 복셀 사람 1.7 m 에 가깝게). 걷는 속력도 이 배율로 나눠 걸음 길이가 발에 맞게 */
export const STUDIO_SCALE = 1.3;
/** 이 속력(스켈레톤 단위 m/s) 이상이면 뛰기 — 복셀 오피스 걷기 3.5 m/s ÷ 1.3 ≈ 2.7 은 종종걸음으로 뜀 */
export const RUN_AT = 2.4;

const WORK_GESTURE = { shell: 'typeStand', write: 'typeStand', edit: 'typeStand', read: 'typeStand', skill: 'typeStand', search: 'think', web: 'think', task: 'point', agent: 'point', mcp: 'typeStand' };
/** 쉬는 사람이 가끔 하는 몸짓(씨앗·시간 칸으로 결정적) */
const IDLE_LOOP = [null, null, 'stretch', null, 'coffee', null, 'nod', null, 'phone', null, null, 'think'];
/** 기분이 좋을 때·처질 때 쉬는 몸짓(기분 = studio-life-core Life) */
const IDLE_HAPPY = [null, 'stretch', null, 'wave', null, 'coffee', null, 'nod', null, 'stretch', null, 'phone'];
const IDLE_LOW = [null, 'scratch', null, 'think', null, 'shrug', null, 'coffee', null, 'scratch', null, null];

const walkingState = (s) => s === 'walk' || s === 'leave' || s === 'enter';

/** 지금 몸짓. mood = 기분 -1..1(Life — 없으면 0, 표정 기분값에 더하고 쉬는 몸짓 목록을 고름) */
export function studioAct(ch, t, speed = 0, scale = STUDIO_SCALE, mood = 0) {
  const tt = ch.target && ch.target.type;
  const out = { loco: 'idle', speed: 0, gesture: null, expr: { v: 0.3 + mood * 0.6, e: 0.85, working: false, recent: null, waiting: false, stuck: false } };
  const h = ch._heat && ch._heat.on ? ch._heat : null;
  if (h) { out.expr.v -= 0.25 * (h.stage || 0); out.expr.e -= 0.12 * (h.stage || 0); } // 과열: 기분·기운이 처짐
  if (ch.errUntil > t || ch.errFlashUntil > t) out.expr.recent = 'fail';
  if (walkingState(ch.state)) {
    const v = speed / scale;
    out.loco = v >= RUN_AT ? 'run' : v > 0.05 ? 'walk' : 'idle'; out.speed = v;
    if (tt === 'errand' && ch.errand && ch.errand.kind === 'watch') out.gesture = 'carry';
    else if (tt === 'desk' && ch._fromBreak && out.loco === 'walk') out.gesture = 'coffee';
    return out;
  }
  if (ch.gesture && ch.gesture.until > t) { out.gesture = 'point'; return out; } // 연구소 몸짓(오피스엔 없음) — 가리키기로 대신
  if (tt === 'break') { out.gesture = 'coffee'; out.expr.v += 0.2; return out; }
  if (tt === 'errand' && ch.errand && ch.errand.kind === 'watch') { out.gesture = 'think'; out.expr.waiting = true; return out; }
  if (tt === 'errand') { out.gesture = ch.errand && ch.errand.kind === 'ask' ? 'raise' : 'give'; out.expr.waiting = !!(ch.errand && ch.errand.kind === 'ask'); return out; }
  if (tt === 'oversee') { out.gesture = 'point'; return out; }
  // 외출: 팀장 지시(가리킴)·보고(서류 건넴)·대기 습관(졸기·인사·끄덕) · 시설 몸짓 · 보고 받는 팀장 끄덕
  if (ch._ackUntil > t) { out.gesture = 'nod'; return out; }
  if (tt === 'out') { out.gesture = ch.target.gesture || null; if (out.gesture === 'sleepy') out.expr.e = 0.25; return out; }
  if (tt === 'report') { out.gesture = 'give'; out.expr.v += 0.2; return out; }
  if (tt === 'station' && ch.state === 'work' && stationGesture(ch.workCat)) { out.gesture = stationGesture(ch.workCat); out.expr.working = true; return out; }
  if (ch.flinchUntil > t) { out.gesture = 'shrug'; out.expr.stuck = true; return out; }
  const atDesk = tt === 'desk' && (ch.state === 'seated' || ch.state === 'work');
  if (atDesk && ch.readUntil > t && !(ch.state === 'work' && ch.workCat)) { out.gesture = 'carry'; return out; }
  if (atDesk && ch.cmdUntil > t) { out.gesture = 'point'; return out; }
  if (ch.state === 'work' && ch.workCat) { out.gesture = WORK_GESTURE[ch.workCat] || 'typeStand'; out.expr.working = true; return out; }
  if (h && h.stage >= 2) { out.gesture = 'sleepy'; return out; }
  const slot = Math.floor(t / 4.5 + ((ch.hash >>> 0) % 97) * 0.37);
  const loop = mood > 0.35 ? IDLE_HAPPY : mood < -0.3 ? IDLE_LOW : IDLE_LOOP;
  out.gesture = loop[(slot + ((ch.hash >>> 0) % 7)) % loop.length];
  return out;
}

/**
 * 키 표지(세계 단위, 발바닥 기준): 쉬는 자세로 푼 W(solve 결과)와 머리 조각으로
 *   eye = 눈높이(1인칭 시점·시선 점), top = 귀·머리 장식까지 꼭대기(말풍선·감정 아이콘). y0 = 발바닥 높이.
 */
export function critterMarks(skel, W, pieces, scale, y0 = 0) {
  const hy = W.head.p[1] - y0;
  let top = 0;
  for (const p of pieces) if (p.bone === 'head') top = Math.max(top, p.at[1] + Math.abs(p.size[1]));
  const eyeV = (skel.style && skel.style.eyeV) ?? 0.5;
  return { eye: hy + skel.headH * scale * eyeV, top: hy + Math.max(top * scale, skel.headH * scale) };
}

/**
 * 발판: 스탠딩 데스크(상판 deskTop)는 사람 키에 맞춰져 있어 키 작은 동물은 발판(0～3칸)을 딛고 선다.
 *   어깨가 상판 + 0.12 쯤 오게 — 칸 높이 STOOL_STEP 으로 반올림, 반 칸이 안 되면 없음. 반환 = 발판 높이(m).
 */
export const STOOL_STEP = 0.14;
export function stoolOf(shoulderY, deskTop = 0.92) {
  const need = deskTop + 0.12 - shoulderY;
  if (need < STOOL_STEP * 0.5) return 0;
  return Math.min(3, Math.round(need / STOOL_STEP)) * STOOL_STEP;
}

/** 거리 → 세부 단계(가까이 = 전부·외곽선, 중간 = 몸 핵심 조각만, 멀리 = 덩어리 몇 개) */
export const STUDIO_LOD = { near: 24, mid: 60 }; // 복셀 오피스 기본 카메라(25～45 m)에서 귀·꼬리가 보이게 — 300명 부하에서 측정
export const lodOf = (dist, far = false) => (far ? 'far' : dist < STUDIO_LOD.near ? 'near' : dist < STUDIO_LOD.mid ? 'mid' : 'far');

/**
 * 광선 고르기(three 없이): 광선 o + d·s 와 캐릭터를 세운 캡슐(바닥 (x,y,z), 높이 hgt, 반지름 r)의 가장 가까운 거리.
 * 맞으면 광선 위 거리 s, 아니면 -1. d 는 단위 벡터.
 */
export function rayCapsule(o, d, x, y, z, hgt, r) {
  // 수직 선분 (x, y..y+hgt, z) 과 광선 사이 최단 거리(닫힌 꼴)
  const w0 = [o[0] - x, o[1] - y, o[2] - z];
  const b = d[1], dd = w0[0] * d[0] + w0[1] * d[1] + w0[2] * d[2], e = w0[1];
  const den = 1 - b * b;
  let s, u;
  if (den < 1e-6) { s = 0; u = e; } else { s = (b * e - dd) / den; u = e + b * s; }
  u = Math.max(0, Math.min(hgt, u));
  s = Math.max(0, -(w0[0] * d[0] + (w0[1] - u) * d[1] + w0[2] * d[2]));
  const px = o[0] + d[0] * s - x, py = o[1] + d[1] * s - (y + u), pz = o[2] + d[2] * s - z;
  return px * px + py * py + pz * pz <= r * r ? s : -1;
}

/**
 * 겹침 막기용 몸 반지름(세계 m): 머리 반 폭 · 어깨 + 팔 · 허리 중 큰 것 × 배율 × 0.9(팔끝은 살짝 스쳐도 됨), 사람 몸통(0.3)보다 작지 않게.
 *   다람쥐·여우 ≈ 0.3, 사자·곰 ≈ 0.48, 코끼리 ≈ 0.53 — crowd-core separate 가 ch.bodyR 로 씀
 */
export function bodyRadius(skel, scale = STUDIO_SCALE) {
  const d = skel.dims;
  return Math.max(0.3, Math.max(d.headW * 0.5, d.shoulderHalf + d.armR * 1.2, d.waistHalf) * scale * 0.9);
}
