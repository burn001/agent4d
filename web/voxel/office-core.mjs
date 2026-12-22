// 복셀 오피스 개편의 순수 부분 — three·DOM 없음. 3D(office.js·vx-holo.js·vx-flow.js·vx-ix.js)와
// 2D 평면도(flat/voxel2d.js)가 같이 쓴다(node --test 대상: web/test/vx-office.test.mjs).
//   · 스탠딩 데스크에서 하는 도구(STAND_CATS) — 그 밖은 시설로 걸어감
//   · 사무실 안 새 자리(지역 좌표 → 세계): 탕비실 쉬는 자리, 특별 상호작용 시설(발송대·문서고·원격 부스·컨베이어·신호등 보드)
//   · 바닥 조명 라인(팀장 ↔ 팀원 길) · 길 위 점 · 흐르는 대시 자리
//   · 대기 동작(커피·기지개·생각·둘러보기) 시간표 · 쉬러 가기 판단 · 역할(복장) · 홀로그램 모니터 열림 목표
import { pathBetween, hashStr, LEAD_DESK, SEAT_BACK, MEET_SEAT_X } from './layout.js';
import { toWorld, xfAngle, windowWall } from './xf.mjs';

const PI = Math.PI;

/** 자기 스탠딩 데스크의 홀로그램 모니터로 하는 도구(손으로 두드리기·넘기기). 나머지는 시설로 걸어간다 */
export const STAND_CATS = new Set(['write', 'edit', 'read', 'search', 'shell', 'web', 'other']);

// 사무실 지역 좌표(회전 전, 방 원점 기준). front:true 는 앞쪽이라 방이 앞으로 길어진 만큼(ext) 민다
export const OFFICE_FX = {
  pantry: { x: -11.55, z: -6.6, len: 2.2 },          // 탕비실 카운터(왼쪽 벽 z -7.7..-5.5): 커피 머신·컵
  shelf: { x: -11.5, z0: -5.0, z1: -3.0 },            // 줄인 책장(장식)
  qc: { x: -11.9, z: -1.6, len: 2.0 },                // 품질검사 신호등 보드(왼쪽 벽에 걸림) — tests
  archive: { x: -11.5, z: 0.75 },                     // 문서고 서랍장 — db 읽기
  vault: { x: -11.5, z: 2.25 },                       // 금고 — db 쓰기
  conveyor: { x: 11.25, z0: 0.5, z1: 3.6 },           // 우편 분류 컨베이어(오른쪽 벽) — batch
  booth: { x: 11.45, z: 5 },                          // 원격 단말 부스(외부 단말 둘레) — remote
  dispatch: { x: 10.1, z: 7.3, front: true },         // 발송대(앞 오른쪽 모서리) — github(택배 드론)
  client: { x: -5.4, z: -8.72, w: 2.4, h: 1.3, y: 1.5 }, // 의뢰인 창구 = 화상회의 스크린(뒤 벽, 팀장 책상 왼쪽) — 사용자 ↔ 메인
  rack: { x: 11.3, z: -8.5, w: 0.8, d: 0.7, h: 1.9 },  // 서버랙(뒤 오른쪽 구석, 예전 큰 화분 자리) — 셸 바퀴 로봇이 가는 곳(앞 = +z)
  // 로봇 충전소(앞 벽, 포털과 벨 사이 — 앞쪽 자리라 ext 만큼 밀림): 바퀴 로봇 둘이 코를 벽(z)에 대고 충전, 출동·복귀 자리
  dock: { x: 1.2, z: 8.35, front: true, w: 2.6, d: 1.15, face: 0, bays: [-0.6, 0.6], along: [1, 0] },
};
/** 회의실 지역 좌표: 셸 단말 함(뒤 벽 오른쪽, 셸 작업 자리 z −4.75 앞 — 앞 = +z, 기본 카메라에서 앞면이 보임). w = x 방향 폭, d = z 방향 깊이. 바퀴 로봇이 와서 점등 */
export const MEET_FX = {
  term: { x: 5.05, z: -5.6, w: 1.3, d: 0.65, h: 1.35, units: 3, y0: 0.28, step: 0.22, screenY: 1.0, screenH: 0.42, screenW: 0.95 }, // 앞면: 장치 판 y0+i·step · 화면
  dock: { x: 7.35, z: -3.3, front: false, w: 2.6, d: 1.15, face: Math.PI / 2, bays: [-0.6, 0.6], along: [0, 1] }, // 로봇 충전소(오른쪽 벽, 단말 함 곁 — 코 = +x)
};

/** 특별 상호작용 범주 → 시설 */
export const IX_FACILITY = { github: 'dispatch', db: 'archive', remote: 'booth', batch: 'conveyor', tests: 'qc' };
// 탕비실 쉬는 자리(슬롯): 0 = 커피 머신 앞(카운터를 봄), 1 = 카운터 컵 앞, 2～3 = 한 걸음 뒤(머신 쪽을 보며 기다림),
// 4～5 = 둘레 줄(뒤쪽). 도착 순서대로 앞 번호부터(SpotBook), 다 차면 자리에서 대기 동작
const BREAK_LOCAL = [
  { x: -10.55, z: -7.15, face: -PI / 2 }, { x: -10.55, z: -6.2, face: -PI / 2 },
  { x: -9.6, z: -7.1, look: [-10.9, -6.9] }, { x: -9.6, z: -6.2, look: [-10.9, -6.6] },
  { x: -8.7, z: -6.65, look: [-10.9, -6.8] }, { x: -9.25, z: -5.4, look: [-10.9, -6.6] },
];

/** 방 지역 점 → 세계(돌린 방은 회전, 앞쪽 자리는 ext 만큼). 회의실·외부 작업 방은 그대로 쓴다 */
export function roomPoint(room, lx, lz, front = false, out = {}) {
  const base = room.xf && room.local ? room.local : room;
  const x = base.origin.x + lx, z = base.origin.z + lz + (front ? room.ext || 0 : 0);
  const w = room.xf && room.local ? toWorld(room.xf, x, z) : { x, z };
  out.x = w.x; out.z = w.z;
  return out;
}

/** 특별 상호작용 시설 자리(세계). 사무실이 아니면 null */
export function ixSpot(room, cat) {
  if (room && room.type === 'lab') return (room.ixSpots && room.ixSpots[cat]) || null; // 복셀 연구소: computeLab 이 미리 계산
  if (!room || room.type !== 'office') return null;
  const f = OFFICE_FX[IX_FACILITY[cat]];
  if (!f) return null;
  const lx = f.x, lz = f.z != null ? f.z : (f.z0 + f.z1) / 2;
  const p = roomPoint(room, lx, lz, !!f.front);
  p.y = cat === 'tests' ? 1.55 : cat === 'github' ? 0.5 : 1.0;
  return p;
}

/**
 * 시설 효과 보이게(흐름 연출 묶음 1 F1·F2·F5 의 복셀 판). 사무실을 멀리서 보면 소포·카드·빔 점이 1～3px 이었다.
 *   · 화면 하한 배율 = clamp(MIN_PX / (시설 폭 × ppu), 1, SCALE_MAX) — 상위 활동·포커스·호버 노드만. 시설(벽·바닥 가구)은 그대로 두고
 *     움직이는 조각(소포·카드·드론·빔 점)과 벽에 걸린 등·막대의 면만 키운다. 상한 2 = 벽에서 떨어지거나 방 밖으로 나가지 않는 크기
 *   · 가는 조각(안테나 빔 기둥·진행 막대)은 화면 폭 LINE_PX(기본 2px · 상위 3px)보다 가늘지 않게(vxIxThin)
 *   · 잔광: 끝난 뒤 잔광 시간의 HOLD 비율까지 그대로, 나머지에서 흐려짐(vxIxAlpha). 잔광 시간은 흐름과 같은 IXFX.LINGER(하한 LINGER_MIN 3초, ÷√배속)
 *     — 예전 복셀은 끝나자마자 선형으로 흐려져 원격(1.4초)은 0.7초 뒤 이미 반이었다
 */
export const VX_IX = { MIN_PX: 48, SCALE_MAX: 2, HOLD: 0.6, LINE_PX: { BASE: 2, VIP: 3 }, WIDTH: { github: 1.5, db: 1.4, remote: 1.0, batch: 3.1, tests: 2.0 } };
export function vxIxScale(ppu, width) {
  if (!(ppu > 0) || !(width > 0)) return 1;
  return Math.min(VX_IX.SCALE_MAX, Math.max(1, VX_IX.MIN_PX / (width * ppu)));
}
/** 가는 조각의 굵기(세계): w 와 화면 LINE_PX 중 굵은 쪽. ppu 모르면 w */
export function vxIxThin(w, ppu, vip = false) { return ppu > 0 ? Math.max(w, (vip ? VX_IX.LINE_PX.VIP : VX_IX.LINE_PX.BASE) / ppu) : w; }
/** 잔광 세기(0..1): te = 끝난 뒤 초(null = 진행 중), lin = 잔광 초. HOLD 까지 1, 그 뒤 lin 에서 0 */
export function vxIxAlpha(te, lin) {
  if (te == null) return 1;
  if (!(lin > 0)) return 0;
  const h = lin * VX_IX.HOLD;
  return te <= h ? 1 : Math.max(0, 1 - (te - h) / (lin - h));
}

/** 탕비실 쉬는 자리 i(세계, face 포함). 사무실이 아니면 null */
export function breakSpot(room, i = 0) {
  if (room && room.type === 'lab') { const a = room.breakSlots; return a && a.length ? a[((i % a.length) + a.length) % a.length] : null; } // 연구소 앞쪽 라운지
  if (!room || room.type !== 'office') return null;
  const b = BREAK_LOCAL[((i % BREAK_LOCAL.length) + BREAK_LOCAL.length) % BREAK_LOCAL.length];
  const p = roomPoint(room, b.x, b.z);
  let face = b.face;
  if (b.look) face = Math.atan2(b.look[0] - b.x, b.look[1] - b.z);
  p.face = face + xfAngle(room.xf && room.local ? room.xf : null);
  p.brk = true;
  return p;
}
export const BREAK_N = BREAK_LOCAL.length;
/** 탕비실 자리 전부(세계, 방 객체에 기억) — SpotBook 후보. 사무실이 아니면 null */
export function breakSlots(room) {
  if (room && room.type === 'lab') return room.breakSlots || null;
  if (!room || room.type !== 'office') return null;
  return room._brk || (room._brk = BREAK_LOCAL.map((_, i) => breakSpot(room, i)));
}

/** 의뢰인 스크린 지역 z(창 벽 = 뒤 벽이면 뒤, 돌린 방에서 앞 벽이 창이면 앞) · 방 안쪽 방향(+1 = +z) */
export function clientLocal(room) {
  const base = room.xf && room.local ? room.local : room;
  const front = windowWall(room) === 'front';
  const z = front ? base.bounds.maxZ - base.origin.z - 0.28 : OFFICE_FX.client.z;
  return { x: OFFICE_FX.client.x, z, inward: front ? -1 : 1 };
}
/** 의뢰인 스크린 가운데(세계, y 포함) · 그 앞 팀장 자리(face 포함). 사무실이 아니면 null */
export function clientScreen(room) {
  if (room && room.type === 'lab') return room.client ? { ...room.client.screen } : null; // 연구소 브리지 통신 스크린
  if (!room || room.type !== 'office') return null;
  const c = clientLocal(room), p = roomPoint(room, c.x, c.z);
  p.y = OFFICE_FX.client.y;
  return p;
}
/** 스크린에서 한 걸음 반 앞(1.3 이면 안테나 접근점과 0.55 — 겹쳐 보였다) */
export const CLIENT_STEP = 1.65;
export function clientSpot(room) {
  if (room && room.type === 'lab') return room.client ? { ...room.client.spot } : null;
  if (!room || room.type !== 'office') return null;
  const c = clientLocal(room), p = roomPoint(room, c.x, c.z + c.inward * CLIENT_STEP);
  p.face = (c.inward > 0 ? PI : 0) + xfAngle(room.xf && room.local ? room.xf : null);
  p.client = true;
  return p;
}

// ---------------- 소환 창: Agent·워크플로 도구는 소환 순간에만 포털(11.02.) ----------------
// 사용자 지적: "(자율 실행 루프 프로젝트의) claude -p 에이전트가 사무실 앞 왼쪽 소환 포털 앞에 계속 서 있다."
// claude -p·메인·서브에이전트는 전경 Agent·Workflow 도구를 하위가 끝날 때까지 연 채 기다린다(수 분～수십 분). 예전 복셀 오피스는
// 그 도구가 열려 있는 내내 포털 앞에서 두 팔을 뻗고 서 있었다. 이제 포털은 소환 순간(도구 시작 → 새 하위가 포털에서 나타나는
// 1.4초 창)에만 가고, 그 뒤에는 자기 책상으로 돌아가 책상에서 기다린다(연구소 은 처음부터 책상 — 포털이 외벽이라).
export const SUMMON_CATS = new Set(['agent', 'workflow']);
export const SUMMON = {
  HOLD: 1.4, // 하위가 포털에서 나타난 뒤 포털을 지키는 시간(= 포털 소용돌이 창 room._portalUntil)
  STAY: 1.4, // 포털에 닿으면 적어도 이만큼은 팔을 뻗고 섬(하위가 먼저 나왔어도 — 짧게 들렀다 복귀)
  WAIT: 5,   // 도구 시작 뒤 하위가 아직 안 나타났을 때 포털에서 기다리는 상한(이 뒤에 나온 하위는 부르지 않음)
  MAX: 10,   // 도구 시작 뒤 포털에 가 있는(걷기 포함) 전체 상한(초, 벽시계)
};
/** 이 사람이 띄운 하위가 방금 나타남(office _spawnPoint) — Agent·워크플로 도구가 열려 있을 때만 적어 둔다 */
export function noteSummon(p, now) {
  if (p && p.tools && p.tools.some((t) => t.end == null && SUMMON_CATS.has(t.cat))) p.summonAt = now;
}
/**
 * 지금 포털에 가 있어야 하나(순수). ch = Character(tools·summonAt·target·state·arrivedAt), now = 벽시계 초(도구 t0 와 같은 시계).
 * 가장 최근에 연 Agent·워크플로 도구(스냅샷·따라잡기로 넣은 old 도구 제외)의 시작 t0 기준:
 *   · MAX 넘으면 false(책상) · 포털로 걷는 중이면 끝까지 감(소환이 먼저 끝나도 짧게 들렀다 복귀)
 *   · 포털에 섰으면 max(하위가 나온 뒤 HOLD — 아직이면 t0 + WAIT, 도착 뒤 STAY) 까지
 *   · 책상 쪽: 하위가 아직이면 WAIT 안에서만 출발, 이미 나왔으면(t0 − 0.5 ≤ summonAt < t0 + WAIT) 나온 뒤 HOLD 안에서만
 */
export function summonAtPortal(ch, now) {
  let t0 = -Infinity;
  for (const t of ch.tools || []) if (t.end == null && !t.old && SUMMON_CATS.has(t.cat) && t.t0 > t0) t0 = t.t0;
  if (t0 === -Infinity || now - t0 > SUMMON.MAX) return false;
  const tg = ch.target, toPortal = !!(tg && tg.type === 'station' && SUMMON_CATS.has(tg.cat));
  if (toPortal && ch.state === 'walk') return true;
  const s = ch.summonAt, spawned = s != null && s >= t0 - 0.5 && s < t0 + SUMMON.WAIT;
  const until = spawned ? s + SUMMON.HOLD : t0 + SUMMON.WAIT;
  if (toPortal && ch.state === 'work') return now < Math.max(until, (ch.arrivedAt || 0) + SUMMON.STAY);
  return now < until;
}

// ---------------- 쉬러 가기(대기 동작의 걷기) ----------------
export const BREAK = {
  // 팀장(메인)은 사람 입력을 오래(3분 이상) 기다릴 때만, 한 번 다녀오면 15분 동안은 다시 가지 않는다.
  //     짧은 대기는 자리에서 기지개·화면 보기·둘러보기(idleAct). 예전: 4초 대기면 바로 가서 대기 내내 머묾.
  LEAD_AFTER: 180,    // 팀장: 사람 입력을 기다리는(idle) 채 이만큼 지나면 탕비실로
  LEAD_DUR: 40,       // 팀장 커피 시간(그 뒤 대기 중이어도 자리로)
  LEAD_COOLDOWN: 900, // 팀장이 다시 가기까지
  WAIT_AFTER: 4,      // 팀원: 입력 대기(idle) 채 이만큼 지나면(쿨다운 밖)
  STAFF_AFTER: 14,    // 팀원: 도구 없이(생각 중) 이만큼 지나면 가끔(셋 중 하나꼴) 커피 한 잔
  STAFF_DUR: 8,       // 팀원 커피 시간(그 뒤 자리로)
  COOLDOWN: 45,       // 팀원이 다시 가기까지
  MAX_TS: 8,          // 이 배속 이상이면 걷지 않음
};

/**
 * 쉬러 갈지(순수). s = {lead, status, idleFor(도구 없이 지난 초), hash, ts, now, breakUntil, cooldownUntil, onBreak}
 * 반환: 'go' | 'stay' | 'back' | null(관여 안 함)
 */
export function breakDecision(s) {
  if ((s.ts || 1) >= BREAK.MAX_TS) return s.onBreak ? 'back' : null;
  const waiting = s.status === 'idle';
  if (s.lead) {
    if (s.onBreak) return waiting && s.now < (s.breakUntil || 0) ? 'stay' : 'back';
    if (waiting && s.idleFor >= BREAK.LEAD_AFTER && s.now >= (s.cooldownUntil || 0)) return 'go';
    return null;
  }
  if (s.onBreak) {
    if (waiting) return 'stay';
    return s.now < (s.breakUntil || 0) ? 'stay' : 'back';
  }
  if (s.status !== 'active' && !waiting) return null;
  if (s.now < (s.cooldownUntil || 0)) return null;
  if (waiting && s.idleFor >= BREAK.WAIT_AFTER) return 'go';
  if (s.idleFor >= BREAK.STAFF_AFTER && (s.hash % 3) === 0) return 'go';
  return null;
}

// ---------------- 지휘·감독(팀장) ----------------
/** 팀장이 지휘하러 나와 서는 자리(세계). desk = 이번에 볼 팀원의 책상(방 지역 좌표 {lx, lz}) 이면 **그 책상 앞 통로**
 *  (책상 중심 + OVERSEE_FRONT, 팀원 쪽(−z)을 봄) — 팀원 책상·팀장 책상이 모두 앞(z)을 보므로 예전 자리(팀장 책상 왼쪽 앞)에서는
 *  팀원 등을 가리켰다(→). desk 가 없으면 예전 자리. 사무실이 아니거나 팀장 책상이 없으면 null */
export const OVERSEE_FRONT = 1.25;
export const OVERSEE_SIDE = -0.8; // 책상 정면에서 왼쪽으로 조금 — 기본 카메라(앞 오른쪽 위)에서 팀장이 팀원을 가리지 않게
export function overseeSpot(room, desk = null) {
  if (room && room.type === 'lab') return room.oversee ? room.oversee(desk) : null; // 연구소: 볼 팀원 책상 앞(플랫폼 쪽)
  if (!room || room.type !== 'office' || !room.leadDesk) return null;
  const rot = xfAngle(room.xf && room.local ? room.xf : null);
  if (desk && Number.isFinite(desk.lx) && Number.isFinite(desk.lz)) {
    const p = roomPoint(room, desk.lx + OVERSEE_SIDE, desk.lz + OVERSEE_FRONT);
    p.face = Math.atan2(-OVERSEE_SIDE, -(OVERSEE_FRONT + SEAT_BACK)) + rot; // 앉은 팀원(책상 뒤 SEAT_BACK) 쪽
    return p;
  }
  const p = roomPoint(room, LEAD_DESK.x - 1.75, LEAD_DESK.z + 1.05);
  p.face = rot;
  return p;
}
/** 자율 루프 팀장: 팀원(회차)이 일하는 동안 PERIOD 초마다 DUR 초 동안 그 팀원 책상 앞으로 나가 마주 보고 가리키며 둘러본다
 *  (— 걸어가는 데 2초쯤 들어 예전 15초·4.5초에서 늘림) */
export const SUPERVISE = { PERIOD: 20, DUR: 7.5 };
/** 팀장 감독 동작 칸(순수). seed = 해시, t = 초 → {on, k(0..1 칸 안 진행), slot(몇 번째 칸 — 볼 팀원 고르기)} */
export function superviseAct(seed, t) {
  const u = t / SUPERVISE.PERIOD + (seed % 89) / 17;
  const slot = Math.floor(u), k = (u - slot) * SUPERVISE.PERIOD / SUPERVISE.DUR;
  return { on: k < 1, k: Math.min(1, k), slot };
}

// ---------------- 대기 동작 시간표 ----------------
/** 대기 동작(자리에서). seed = 캐릭터 해시, t = 초. 9초 칸마다 하나: 생각·커피·기지개·둘러보기·가만히. k = 칸 안 진행(0..1) */
const IDLE_ACTS = ['think', 'coffee', 'look', 'stretch', 'coffee', 'rest', 'look', 'think'];
export const IDLE_SLOT = 9;
export function idleAct(seed, t) {
  const u = t / IDLE_SLOT + (seed % 97) / 13;
  const slot = Math.floor(u);
  const act = IDLE_ACTS[(hashStr(String(seed) + ':' + slot) >>> 0) % IDLE_ACTS.length];
  return { act, k: u - slot, slot };
}

// ---------------- 역할(복장) ----------------
/**
 * kind·자리 종류·팀장 여부 → 역할: 'lead'(메인 = 팀장, 정장·넥타이) · 'annex'(claude -p 별관 팀장) · 'operator'(기동기 회차 = 작업석, 형광 조끼·모자)
 * · 'guest'(대기석 손님, 외투) · 'wf'(워크플로 에이전트) · 'staff'(서브에이전트, 셔츠)
 */
export function roleOf(kind, seatKind, lead) {
  if (seatKind === 'op') return 'operator';
  if (seatKind === 'wait') return 'guest';
  if (lead) return kind === 'claude-p' ? 'annex' : 'lead';
  if (kind === 'workflow-agent') return 'wf';
  return 'staff';
}

// ---------------- 바닥 조명 라인 ----------------
/** 두 자리 사이 바닥 길(걷는 길과 같은 꺾은선). a·b 가 자리(seat)면 책상 옆으로 나와 통로를 탄다 */
export function floorRoute(a, b, room) {
  const pts = pathBetween(a, b, room);
  return pts.length >= 2 ? pts : [{ x: a.x, z: a.z }, { x: b.x, z: b.z }];
}
/** 길 열쇠: 방 id·방 길 격자 서명·두 끝점(0.01 반올림). 같으면 같은 길(nav-core 결정적) */
const r2_ = (v) => Math.round(v * 100);
export function routeSig(a, b, room) {
  if (!room || !room.navSig) return null; // 길 격자 서명이 있는 방(연구소)만 이어 씀 — 사무실은 늘 다시(작은 격자, nav-core 캐시)
  return (room ? room.id + '#' + (room.navSig || '') + '#' + (room.origin ? r2_(room.origin.x) + ',' + r2_(room.origin.z) : '') : '') + '#' + r2_(a.x) + ',' + r2_(a.z) + '>' + r2_(b.x) + ',' + r2_(b.z);
}
/** 누적 길이 [0, l1, l1+l2, …] */
export function routeCum(pts) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return c;
}
/** 길 위 비율 u(0..1) 점 → out{x,z, dx,dz(진행 방향 단위)} */
export function routeAt(pts, cum, u, out = {}) {
  const L = cum[cum.length - 1] || 0;
  const s = Math.max(0, Math.min(1, u)) * L;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i] || a, seg = (cum[i] - cum[i - 1]) || 1;
  const k = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
  out.x = a.x + (b.x - a.x) * k; out.z = a.z + (b.z - a.z) * k;
  const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  out.dx = (b.x - a.x) / d; out.dz = (b.z - a.z) / d;
  return out;
}
/**
 * 흐르는 대시 자리(길 위 거리, agent-flow 기법): 간격 gap 마다 하나, 시간 t·속도 v 로 부모 → 자식 방향으로 흐른다.
 * 반환 = 대시 앞 끝 거리 배열(0..L). v = 0 이면 []
 */
export function dashStarts(L, t, v, gap = 4.2) {
  if (!(v > 0) || !(L > 0)) return [];
  const off = (t * v) % gap;
  const out = [];
  for (let s = off; s < L; s += gap) out.push(s);
  return out;
}
/** 라인 밝기·흐름 속도(상태별): 작업 중 밝고 빠르게, 대기 느리게, 끝남 멈춤 */
export function lineStyle(status) {
  switch (status) {
    case 'active': return { k: 0.24, v: 2.4, dash: 0.6 };
    case 'idle': return { k: 0.16, v: 0.6, dash: 0.4 };
    case 'error': return { k: 0.3, v: 0.5, dash: 0.5 };
    default: return { k: 0.09, v: 0, dash: 0 };
  }
}

// ---------------- 홀로그램 모니터 ----------------
export const MON = { OPEN: 0.32, CLOSE: 0.42, H: 1.0, MIN_PX: 64, BOOST: 1.9, TOP: 6, ASP: 1.62, LEAD_K: 1.3, POP: 0.95, POP_MAX: 3, MINI_MAX: 3 };
// 책상 고정 모니터(빌보드 아님): 화면 높이·팀장 배율·키움 상한(머리보다 낮게)·상판 위 띄움·뒤로 젖힘(rad)·책상 앞 끝에서 안쪽 거리.
// MON.H·BOOST 는 계획판(plan-core VX_MON_H·BOOST.voxel)이 크기 기준으로 함께 쓰므로 그대로 둔다.
/**
 * 기동기(복합기) 위 회차 대시보드 자리 — 빌보드 판 가운데·위 끝과 기동기 이름표 자리. pos = 장치 자리, k = BATCH.DEVICE_K.
 * 이름표는 판 위 끝 위(LABEL_GAP)에 두어 판과 겹치지 않는다. 회차 요약 숫자는 판 글이 읽히는 동안 판에만(이름표는 이름·꼬리표만).
 */
export const VX_DASH = { W: 1.6, H: 0.95, LIFT: 0.12, DX: 0.1, LABEL_GAP: 0.2 };
export function launcherDash(pos, k) {
  const x = pos.x + VX_DASH.DX * k, z = pos.z, y = 1.6 * k + VX_DASH.H / 2 + VX_DASH.LIFT;
  const top = y + VX_DASH.H / 2;
  return { x, y, z, top, label: { x, y: top + VX_DASH.LABEL_GAP, z } };
}
export const DESK_MON = { H: 1.0, LEAD_K: 1.2, FOCUS_K: 1.12, MAX_H: 1.16, LIFT: 0.1, TILT: 0.24, INSET: 0.12, MINI_W: 0.8, MINI_H: 0.52, POP_W: 0.64, POP_H: 0.4, SIDE_GAP: 0.08, BACK_A: 0.65 };
// 화면·옆 창·팝업 2배(2026-10-31 사용자 1.5배 → 2배, "아바타가 조금 가려도 괜찮아") — 위 끝이 머리 위로 조금 올라옴, 직원은 투명한 화면 뒤로 비쳐 보임
// BACK_A = 뒷면(투명 홀로그램 판을 뒤에서 봄) 불투명도 배율: 앞면 글·무늬가 좌우 거울상으로 이만큼 옅게
/**
 * 책상 고정 모니터 자세(순수). seat = {deskX, deskZ, face}, deskTop = 상판 높이, depth = 책상 깊이, H = 지금 화면 높이(열림 반영).
 * 화면(앞면, 평면 +z)은 직원 쪽(-얼굴 방향)을 보고 윗변이 직원 반대쪽으로 TILT 만큼 젖혀진다. 아래 끝 = 상판 + LIFT, 책상 앞 끝(얼굴 방향 끝) − INSET.
 * 반환: base(아래 끝 가운데)·c(가운데)·top(위 끝 높이)·n(앞면 법선, 직원 쪽·조금 위)·u(화면 위 방향)·r(화면 가로 방향)·yaw·pitch(Euler 'YXZ' = (pitch, yaw, 0))
 */
export function deskMonitorPose(seat, deskTop, depth, H, tilt = DESK_MON.TILT) {
  const face = seat.face || 0, fx = Math.sin(face), fz = Math.cos(face);
  const off = depth / 2 - DESK_MON.INSET;
  const st = Math.sin(tilt), ct = Math.cos(tilt);
  const base = { x: seat.deskX + fx * off, y: deskTop + DESK_MON.LIFT, z: seat.deskZ + fz * off };
  const u = { x: fx * st, y: ct, z: fz * st };
  const n = { x: -fx * ct, y: st, z: -fz * ct };
  const r = { x: -fz, y: 0, z: fx };
  const c = { x: base.x + u.x * H / 2, y: base.y + u.y * H / 2, z: base.z + u.z * H / 2 };
  return { base, c, top: base.y + H * ct, n, u, r, yaw: face + Math.PI, pitch: -tilt };
}
/**
 * 회의실 자리 모니터: 탁자 가운데에서 자기 쪽으로 OFF 만큼(맞은편 화면과 등을 맞대 겹치지 않게), 크기 K 배(탁자를 함께 씀).
 * deskMonitorPose 의 depth 로 바꾸면 off = depth/2 − INSET = −OFF.
 */
export const MEET_MON = { OFF: 0.35, K: 0.8 };
/** 자리 종류 → deskMonitorPose 의 depth(팀장 0.9 · 회의실 음수 = 자기 쪽 · 그 밖 0.7) */
export function monitorDepth(seat) {
  if (!seat) return 0.7;
  if (seat.kind === 'lead') return 0.9;
  if (seat.kind === 'meet') return 2 * (DESK_MON.INSET - MEET_MON.OFF);
  return 0.7;
}
/** 자리 종류 → 화면 크기 배율 */
export function monitorScale(seat) { return seat && seat.kind === 'meet' ? MEET_MON.K : 1; }
/**
 * 회의 탁자 위 소품(순수, 탁자 지역 좌표 — 가운데 0,0 · 긴 쪽 x · 앞 = +z). 자리 12 개(뒤 6 · 앞 6)마다 노트북(바닥판 + 선 화면)과
 * 자리 번호 시드로 고른 서류·머그·메모장, 가운데 줄엔 서류 더미·물병·펜꽂이·회의용 스피커. 빈 탁자로 보이지 않게.
 * 반환 [{k, x, z, s(자리 쪽 부호 −1 뒤 · +1 앞 · 0 가운데)}]
 */
export function meetTableProps() {
  const out = [];
  for (let j = 0; j < 12; j++) {
    const side = j < 6 ? -1 : 1, x = MEET_SEAT_X[j % 6];
    out.push({ k: 'laptop', x, z: side * 0.36, s: side });
    const r = (j * 7 + 3) % 5; // 결정적 변화
    if (r === 0 || r === 3) out.push({ k: 'mug', x: x + 0.55, z: side * 0.42, s: side });
    if (r === 1 || r === 3) out.push({ k: 'paper', x: x - 0.58, z: side * 0.38, s: side });
    if (r === 2) out.push({ k: 'pad', x: x - 0.56, z: side * 0.4, s: side });
  }
  for (const x of [-3.6, 0, 3.6]) out.push({ k: 'stack', x, z: 0, s: 0 });
  for (const x of [-1.8, 1.8]) out.push({ k: 'bottle', x, z: 0, s: 0 });
  out.push({ k: 'pens', x: -5.1, z: 0, s: 0 }, { k: 'speaker', x: 5.1, z: 0, s: 0 });
  return out;
}
/** 모니터를 펼칠지: 그 노드의 홀로그램 항목이 보이고(장부) 캐릭터가 자기 책상에 서 있을 때 */
export function monitorWanted(hasEntry, atDesk, gone = false) { return !gone && !!hasEntry && !!atDesk; }
/** 열림 정도 한 걸음(펼침 OPEN 초 · 접힘 CLOSE 초) */
export function stepOpen(cur, want, dt) {
  const r = want ? dt / MON.OPEN : -dt / MON.CLOSE;
  return Math.max(0, Math.min(1, cur + r));
}
/** 열림 0..1 → 화면 비율(가는 빛줄로 옆으로 퍼진 뒤 위아래로 열림 — Flow 패널과 같은 순서) */
export function openShape(k) {
  const e = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const sx = e(Math.min(1, k / 0.45));
  const sy = k < 0.45 ? 0.05 : 0.05 + 0.95 * e((k - 0.45) / 0.55);
  return { sx, sy };
}
/** 도구 호출 순간 튀어나왔다 들어가는 작은 창: 경과 u(0..1) → 위로 솟는 정도·크기 */
export function popShape(u) {
  if (u <= 0 || u >= 1) return null;
  const up = u < 0.35 ? 1 - Math.pow(1 - u / 0.35, 3) : u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
  return { up, s: Math.max(0.05, up), alpha: u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3 };
}
