// 복셀 오피스 겹침 막기 — 순수(three·DOM 없음). 3D(office.js)와 2D 평면도(flat/voxel2d.js)가 같이 쓴다
// (node --test 대상: web/test/vx-crowd.test.mjs).
//   · SpotBook: 시설 자리(슬롯) 예약 장부 — 방마다 누가 어느 시설의 몇 번째 자리에 서 있는지. 도착(요청) 순서대로 앞 번호부터,
//     다른 시설 예약 자리와 SLOT_GAP 안이면 건너뛴다(탕비실 둘레 ↔ 도구 상자 대기 줄처럼 시설끼리 붙은 곳). 다 차면 null
//     → 부르는 쪽이 대체 행동(제자리 작업·자리에서 기지개). 떠나면 release
//   · separate: 가벼운 밀어내기 — 같은 방(또는 같은 라운지 방문)의 두 캐릭터가 MIN_D 보다 가까우면 서로 반씩 민다(책상에 선 사람은
//     움직이지 않음). 밀린 거리는 기준점(걷는 중 = 지금 길 위 가장 가까운 점, 서 있으면 목표 자리)에서 MAX_OFF 안으로 묶어
//     벽·가구를 뚫지 않게 하고, 겹침이 풀리면 서 있던 사람은 기준점으로 천천히 돌아온다. 걷는 사람은 앞뒤로 밀지 않고 진행 방향
//     오른쪽으로 비켜 선다(마주 오는 둘은 서로 반대쪽 → 관통 대신 스쳐 지나감, 뒤따르는 둘은 나란히)

import { breakSlots } from './office-core.mjs';
import { navClear } from './nav-core.mjs';

const BOT_OFF = 0.9, BOT_CLR = 0.25; // 바퀴 로봇 곁 밀림 한도 · 가구와 떨어질 거리

export const CROWD = {
  SLOT_GAP: 0.8,   // 다른 시설 예약 자리와 이보다 가까운 후보는 건너뜀
  MIN_D: 0.72,     // 두 캐릭터 중심 최소 거리(몸통 폭 ≈ 0.6)
  WALK_D: 1.15,    // 둘 중 하나라도 걷는 중이면 이 거리부터 비켜 서기 시작(마주 오면 한 프레임에 지나쳐 버리므로 미리)
  PUSH_V: 4.5,     // 초당 최대 밀림(세계 단위) — 걸음(3.5)보다 커야 뒤따르는 사람이 앞사람을 뚫지 않는다
  BACK_V: 1.2,     // 겹침이 풀린 뒤 기준점으로 돌아오는 비율(초당)
  MAX_OFF: 0.42,   // 기준점에서 이보다 멀리 밀지 않음(통로·시설 앞을 벗어나지 않게)
  ARRIVE_R: 1.0,   // 마지막 조각에서 목적지까지 이 안이면 '도착 중' — 밀리지 않음(자리는 SpotBook 이 이미 갈라 놓음)
  CORNER: 0.45,    // 밀려난 사람은 꺾이는 점에 이만큼 가까워지면 다음 조각으로(밀림 ↔ 길 되돌아오기 맞버팀 방지, Character._move)
  PIN_OFF: 1.4,    // 책상에 선(밀리지 않는) 사람 곁을 지나는 걷는 사람은 몸이 겹치지 않을 만큼 이 한도까지 비켜 섬(가구에서 PIN_CLR 이상 떨어진 자리일 때만)
  PIN_CLR: 0.25,
  PIN_W: 0.35,     // 책상에 선 사람도 걷는 사람이 좁은 통로로 지나가면 겹친 만큼의 이 비율을 물러섬(최대 PIN_YIELD) — 통로가 몸 둘 폭보다 좁을 때
  PIN_YIELD: 0.22,
  HEAD_D: 2.6,     // 마주 오는 둘은 이 거리부터 미리 비켜 섬
};
/** 몸 반지름(캐릭터마다 다를 수 있음 — 폴리 스튜디오 동물은 ch.bodyR). 없으면 사람 몸통 MIN_D/2 */
export const bodyROf = (ch, opt = CROWD) => (ch && ch.bodyR > 0 ? ch.bodyR : opt.MIN_D / 2);

export class SpotBook {
  constructor() { this.rooms = new Map(); this.byId = new Map(); }
  /**
   * id 가 room 의 key 시설 자리 하나를 잡는다. cands = 후보 자리 배열(앞이 먼저 — 접근점 → 대기 줄). 이미 같은 시설을 잡고 있으면 그 자리.
   * 반환 = {roomId, key, id, idx, spot} | null(다 참)
   */
  take(roomId, key, id, cands, gap = CROWD.SLOT_GAP) {
    const cur = this.byId.get(id);
    if (cur && cur.roomId === roomId && cur.key === key) return cur;
    this.release(id);
    if (!cands || !cands.length) return null;
    let m = this.rooms.get(roomId);
    if (!m) { m = new Map(); this.rooms.set(roomId, m); }
    const g2 = gap * gap;
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      if (!c) continue;
      let ok = true;
      for (const r of m.values()) {
        if (r.key === key) { if (r.idx === i) { ok = false; break; } continue; } // 같은 시설 안 자리 간격은 설계값
        const dx = r.spot.x - c.x, dz = r.spot.z - c.z;
        if (dx * dx + dz * dz < g2) { ok = false; break; }
      }
      if (!ok) continue;
      const r = { roomId, key, id, idx: i, spot: c };
      m.set(id, r); this.byId.set(id, r);
      return r;
    }
    return null;
  }
  release(id) {
    const r = this.byId.get(id);
    if (!r) return;
    this.byId.delete(id);
    const m = this.rooms.get(r.roomId);
    if (m) { m.delete(id); if (!m.size) this.rooms.delete(r.roomId); }
  }
  /** 방이 옮겨졌으면 그 방 예약을 모두 비움 */
  dropRoom(roomId) {
    const m = this.rooms.get(roomId);
    if (!m) return;
    for (const id of m.keys()) this.byId.delete(id);
    this.rooms.delete(roomId);
  }
  clear() { this.rooms.clear(); this.byId.clear(); }
  get(id) { return this.byId.get(id) || null; }
  /** room·key 의 idx 번째 자리를 잡은 id(없으면 null) */
  holder(roomId, key, idx) {
    const m = this.rooms.get(roomId);
    if (m) for (const r of m.values()) if (r.key === key && r.idx === idx) return r.id;
    return null;
  }
  count(roomId, key) {
    const m = this.rooms.get(roomId);
    let n = 0;
    if (m) for (const r of m.values()) if (r.key === key) n++;
    return n;
  }
}

/** 방의 cat 시설 후보 자리(접근점 → 대기 줄). 방 객체에 기억 */
export function stationCands(room, cat) {
  if (!room || !room.stations || !room.stations[cat]) return null;
  const memo = room._stCands || (room._stCands = {});
  return memo[cat] || (memo[cat] = [...room.stations[cat], ...((room.queues && room.queues[cat]) || [])]);
}

/** 시설 자리 잡기(3D·2D 공용): cat 시설의 빈 자리(접근점 → 대기 줄). 다 차면 null(제자리 작업). ch.station = 예약 */
export function takeStation(book, ch, cat) {
  const room = ch.room, cands = stationCands(room, cat);
  if (!cands) return null;
  const r = book.take(room.spotRoomId || room.id, cat === 'workflow' ? 'agent' : cat, ch.id, cands); // 연구소 구역 방끼리 시설 공유(spotRoomId)
  ch.station = r;
  return r ? r.spot : null;
}
/** 탕비실 자리 잡기: 머신 앞 → 둘레. 다 차면 null(자리에서 대기 동작) */
export function takeBreak(book, ch) {
  const room = ch.room, cands = breakSlots(room);
  if (!cands) return null;
  const r = book.take(room.spotRoomId || room.id, 'break', ch.id, cands);
  ch.station = r;
  return r ? r.spot : null;
}
export function releaseSpot(book, ch) { book.release(ch.id); ch.station = null; }

const isWalk = (ch) => ch.state === 'walk' || ch.state === 'leave' || ch.state === 'enter';
/** 책상(자기 자리)에 선 사람·깜빡 이동 중은 밀리지 않음 */
function pinned(ch) {
  if (ch.state === 'blink') return true;
  if ((ch.state === 'seated' || ch.state === 'work') && (!ch.target || ch.target.type === 'desk' || ch.target.type === 'door')) return true;
  return false;
}
/** 기준점: 걷는 중이면 지금 길 조각 위 가장 가까운 점(+ 진행 방향 ux·uz), 서 있으면 목표 자리 */
function anchorOf(ch, out) {
  out.walk = false; out.ux = 0; out.uz = 0; out.arrive = false;
  if (isWalk(ch) && ch.path && ch.pi > 0 && ch.pi < ch.path.length) {
    // 목적지 코앞(ARRIVE_R 안, 마지막 조각)이면 밀지 않는다 — 옆 자리(0.9 간격)에 선 사람에게 밀려 영영 못 닿는 일을 막음
    const end = ch.path[ch.path.length - 1];
    if (ch.state === 'walk' && ch.pi === ch.path.length - 1 && Math.hypot(end.x - ch.pos.x, end.z - ch.pos.z) < CROWD.ARRIVE_R) out.arrive = true;
    const a = ch.path[ch.pi - 1], b = ch.path[ch.pi];
    const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
    const k = L2 > 1e-9 ? Math.max(0, Math.min(1, ((ch.pos.x - a.x) * vx + (ch.pos.z - a.z) * vz) / L2)) : 0;
    out.x = a.x + vx * k; out.z = a.z + vz * k; out.walk = true;
    if (L2 > 1e-9) { const L = Math.sqrt(L2); out.ux = vx / L; out.uz = vz / L; }
    return out;
  }
  const s = ch.target && (ch.target.type === 'desk' ? ch.seat : ch.target.spot);
  if (s && Number.isFinite(s.x)) { out.x = s.x; out.z = s.z; return out; }
  out.x = ch.pos.x; out.z = ch.pos.z;
  return out;
}
const dotOf = (A, B) => A.ux * B.ux + A.uz * B.uz;
let FRAME = 0; // separate 호출 수(마주침 결정 유지용)
/** 마주 오는 a·b 중 비켜 설 사람·쪽: 두 프레임 안에 정한 것이 있으면 그대로(비켜 서는 동안 여유가 바뀌어 뒤집히지 않게) */
function headPlan(a, b, A, B) {
  const k = a.id < b.id ? a : b, p = k._head;
  const other = k === a ? b.id : a.id;
  if (p && p.o === other && p.f >= FRAME - 2) { p.f = FRAME; return p; }
  const sa = sideRoom(a, A, b), sb = sideRoom(b, B, a);
  const ma = sa.room > sb.room + 1e-6 || (Math.abs(sa.room - sb.room) <= 1e-6 && a.id < b.id);
  const S = ma ? sa : sb;
  return (k._head = { o: other, m: ma ? a.id : b.id, x: S.x, z: S.z, f: FRAME });
}
/**
 * 마주 오는 상대(o)를 비켜 설 쪽: 진행 방향 오른쪽·왼쪽 0.5 m 의 가구 여유(navClear) 중 — 이미 상대가 한쪽에 있으면 그 반대쪽(여유가 PIN_CLR 이상일 때),
 * 아니면 더 넓은 쪽. 반환 {x, z(단위 벡터), room(그쪽 여유)}
 */
function sideRoom(c, A, o) {
  const rx = -A.uz, rz = A.ux, k = 0.5;
  const cR = c.room ? navClear(c.room, c.pos.x + rx * k, c.pos.z + rz * k) : Infinity, cL = c.room ? navClear(c.room, c.pos.x - rx * k, c.pos.z - rz * k) : Infinity;
  const lat = (o.pos.x - c.pos.x) * rx + (o.pos.z - c.pos.z) * rz;
  let sg;
  if (Math.abs(lat) > 0.05 && (lat > 0 ? cL : cR) >= CROWD.PIN_CLR) sg = lat > 0 ? -1 : 1;
  else sg = cL > cR + 1e-6 ? -1 : 1;
  const room = Math.min(sg > 0 ? cR : cL, 9);
  return { x: rx * sg, z: rz * sg, room };
}
/** 짝 고르기: 같은 방이거나 둘 다 라운지 방문 중(방 밖) */
const together = (a, b) => (a.room && b.room && a.room === b.room) || (a.target && b.target && a.target.type === 'visit' && b.target.type === 'visit');

/**
 * 가벼운 밀어내기 한 걸음(순수). chars = 캐릭터 반복 가능 객체, dt = 초, speed = 걸음 배속(재생 1～6). 반환 = 누군가 움직였나.
 * 짝마다 겹친 만큼을 무게(밀리는 쪽 1, 책상 0)로 나눠 미루고 한꺼번에 적용(순서 무관). 같은 점이면 id 순서로 방향을 정한다(결정적).
 * 걷는 사람은 밀림의 앞뒤 성분을 진행 방향 오른쪽 비켜 서기로 바꾼다(앞뒤로 밀면 길을 되돌아가거나 관통). 같은 쪽으로 걷는 둘은 앞뒤로 벌어짐
 */
/** solid(ch, x, z) → true 면 그 자리로는 밀지 않음(가구·벽 안 — 복셀 연구소처럼 큰 방은 nav-core navSolid, 없으면 예전대로) */
export function separate(chars, dt, opt = CROWD, speed = 1, solid = null, obs = null) {
  const list = [];
  for (const ch of chars) {
    if (!ch || ch.state === 'gone' || !ch.placed || ch.offstage || !ch.room) continue;
    if (ch.vanishT0 != null) continue;
    list.push(ch);
  }
  const nObs = obs ? obs.length : 0;
  FRAME++;
  if ((list.length < 2 && !nObs) || !(dt > 0)) return false;
  const n = list.length;
  const px = new Float64Array(n), pz = new Float64Array(n), hit = new Uint8Array(n);
  const anc = list.map((c) => anchorOf(c, {}));
  const pin = list.map((c) => pinned(c));
  const w = list.map((c, i) => (pin[i] || anc[i].arrive ? 0 : 1));
  const wo = nObs ? new Uint8Array(n) : null; // 바퀴 로봇에 밀린 사람(도착 중이어도 — 로봇 곁에 닿은 채 도착하지 않게)
  const rr = list.map((c) => bodyROf(c, opt)), pinNeed = new Float64Array(n), yl = new Uint8Array(n); // 몸 반지름 · 책상에 선 사람을 비켜 가는 데 필요한 기준점 거리
  // 걷는 사람의 밀림: 앞뒤 성분 → 진행 방향 오른쪽(rx·rz = (-uz, ux)) 비켜 서기. 마주 오는 둘은 서로 반대쪽으로 비켜 스쳐 지나간다
  const push = (i, mx, mz, follow, toPath = false) => {
    const A = anc[i];
    if (A.walk && !follow) {
      const along = mx * A.ux + mz * A.uz;
      mx -= along * A.ux; mz -= along * A.uz;
      const side = Math.abs(along), rx = -A.uz, rz = A.ux;
      const lat = mx * rx + mz * rz;
      let sg = lat < -1e-6 ? -1 : 1; // 이미 옆으로 밀리는 쪽이 있으면 그쪽, 없으면 오른쪽
      if (!toPath && Math.abs(lat) < side * 0.5 && list[i].room) { // 거의 정면(길이 선 사람 자리를 지남): 가구에서 더 먼 쪽으로 비켜 섬(오른쪽이 책상이면 왼쪽)
        const c = list[i], k = 0.45, rm = c.room;
        const cR = navClear(rm, c.pos.x + rx * k, c.pos.z + rz * k), cL = navClear(rm, c.pos.x - rx * k, c.pos.z - rz * k);
        if (Math.abs(lat) < 1e-6 || Math.min(cR, cL) < opt.PIN_CLR) sg = cL > cR + 1e-6 ? -1 : 1;
      }
      if (toPath && Math.abs(lat) < side * 0.5) { // 바퀴 로봇이 거의 정면: 길에서 이미 밀려난 쪽이 아니라 길 쪽으로 돌아 지나감(밀림 한도에 걸려 로봇을 뚫지 않게)
        const c = list[i], off = (c.pos.x - A.x) * rx + (c.pos.z - A.z) * rz;
        if (Math.abs(off) > 0.05) sg = off > 0 ? -1 : 1;
      }
      mx += rx * side * sg; mz += rz * side * sg;
    }
    px[i] += mx; pz[i] += mz;
  };
  // 짝 추리기: 둘 다 밀리지 않는 짝(책상에 선 사람끼리)은 돌지 않고, 가장 큰 상호작용 거리보다 먼 짝은 거리만 보고 넘김 — 짝을 보는 순서(i < j)는 그대로
  const X = new Float64Array(n), Z = new Float64Array(n), mv = [];
  let rMax = 0;
  for (let i = 0; i < n; i++) { X[i] = list[i].pos.x; Z[i] = list[i].pos.z; if (rr[i] > rMax) rMax = rr[i]; if (w[i]) mv.push(i); }
  const reach = Math.max(opt.HEAD_D, Math.max(opt.WALK_D, opt.MIN_D) + Math.max(0, 2 * rMax - opt.MIN_D) + 0.1), reach2 = reach * reach;
  let m0 = 0;
  for (let i = 0; i < n; i++) {
    const a = list[i], wi = w[i], xi = X[i], zi = Z[i];
    while (m0 < mv.length && mv[m0] <= i) m0++;
    const end = wi ? n : mv.length;
    for (let q = wi ? i + 1 : m0; q < end; q++) {
      const j = wi ? q : mv[q], ex = X[j] - xi, ez = Z[j] - zi;
      if (ex * ex + ez * ez > reach2) continue;
      const b = list[j];
      if (!together(a, b)) continue;
      const body = Math.max(opt.MIN_D, rr[i] + rr[j]); // 두 몸이 닿는 거리(큰 동물은 사람보다 멀리)
      const md = (anc[i].walk && !anc[i].arrive) || (anc[j].walk && !anc[j].arrive) ? opt.WALK_D + (body - opt.MIN_D) : body;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz, near = md + 0.1;
      // 마주 오는 둘(진행 방향 내적 < −0.5): 둘이 합쳐 7 m/s 로 다가와 WALK_D(1.15)에서 시작하면 0.16초 — 옆으로 반밖에 못 비킴.
      //   HEAD_D 앞에서부터, 옆 공간이 더 넓은 한 사람만(둘 다 '넓은 쪽'을 고르면 같은 쪽으로 비켜 다시 부딪힘) 몸 간격만큼 비켜 섬. 고른 사람·쪽은 지나칠 때까지 유지
      if (anc[i].walk && anc[j].walk && !anc[i].arrive && !anc[j].arrive && w[i] && w[j] && dotOf(anc[i], anc[j]) < -0.5 && d2 < opt.HEAD_D * opt.HEAD_D
        && dx * anc[i].ux + dz * anc[i].uz > -0.15 && -(dx * anc[j].ux + dz * anc[j].uz) > -0.15) {
        const hd = headPlan(a, b, anc[i], anc[j]);
        const m = hd.m === a.id ? i : j, o = m === i ? b : a, me = list[m];
        const want = body + 0.06, latSep = (me.pos.x - o.pos.x) * hd.x + (me.pos.z - o.pos.z) * hd.z;
        if (want > latSep) {
          // 비켜 설 쪽이 가구에 막혀(팀장 책상 곁 등) 모자라면 나머지는 상대가 반대쪽으로 — 둘이 서로 반대쪽이라 같은 쪽으로 비켜 부딪히지 않음
          const need = want - latSep, room = me.room;
          let can = need;
          if (room) for (let k = 0.1; k <= need + 1e-9; k += 0.1) if (navClear(room, me.pos.x + hd.x * k, me.pos.z + hd.z * k) < opt.PIN_CLR + rr[m] * 0.5) { can = Math.max(0, k - 0.1); break; }
          push(m, hd.x * can, hd.z * can, true);
          if (can < need - 0.05) { const n = m === i ? j : i; push(n, -hd.x * (need - can), -hd.z * (need - can), true); pinNeed[n] = Math.max(pinNeed[n], want); }
        }
        pinNeed[m] = Math.max(pinNeed[m], want);
        hit[i] = hit[j] = 1;
        continue;
      }
      if (d2 >= near * near) continue;
      hit[i] = hit[j] = 1; // 막 벌어진 짝은 기준점으로 되돌리지 않음(되돌리면 다시 겹쳐 떨림)
      if (d2 >= md * md) continue;
      const d = Math.sqrt(d2);
      let ux, uz;
      if (d < 1e-4) { // 같은 점: 두 해시·id 순서로 정한 방향(결정적)
        const h = (((a.hash || 0) ^ (b.hash || 0)) >>> 0) % 360, s = a.id < b.id ? 1 : -1;
        ux = Math.cos(h * Math.PI / 180) * s; uz = Math.sin(h * Math.PI / 180) * s;
      } else { ux = dx / d; uz = dz / d; }
      const over = md - d, ws = w[i] + w[j];
      // 한쪽이 책상에 선 사람(무게 0)이면 걷는 쪽이 몸이 겹치지 않을 만큼 길에서 더 비켜 설 수 있게(MAX_OFF 에 걸려 0.42 겹친 채 지나가던 것)
      if (!w[j] && anc[i].walk) { const q = Math.hypot(b.pos.x - anc[i].x, b.pos.z - anc[i].z); pinNeed[i] = Math.max(pinNeed[i], body + 0.06 - q); }
      if (!w[i] && anc[j].walk) { const q = Math.hypot(a.pos.x - anc[j].x, a.pos.z - anc[j].z); pinNeed[j] = Math.max(pinNeed[j], body + 0.06 - q); }
      // 같은 쪽으로 걷는 둘(뒤따름)은 앞뒤로 벌어져 줄을 서고, 그 밖(마주 옴·서 있는 사람 곁)은 걷는 쪽이 비켜 선다
      const follow = anc[i].walk && anc[j].walk && anc[i].ux * anc[j].ux + anc[i].uz * anc[j].uz > 0.5;
      if (follow) { // 뒤에 오는 사람만 겹친 만큼 물러남(앞사람은 그대로) — 프레임이 성겨도 한 걸음보다 크게 벌어짐
        const jAhead = anc[i].ux * ux + anc[i].uz * uz >= 0;
        if (jAhead) push(i, -ux * over, -uz * over, true); else push(j, ux * over, uz * over, true);
        continue;
      }
      // 비스듬히·직각으로 엇갈리는 둘: 옆으로 밀면 서로 상대의 진행 방향으로 밀려 그대로 관통 — 상대가 제 앞에 더 놓인 쪽이 제 길 뒤로 물러섬
      const dotIJ = anc[i].ux * anc[j].ux + anc[i].uz * anc[j].uz;
      if (anc[i].walk && anc[j].walk && !anc[i].arrive && !anc[j].arrive && w[i] && w[j] && Math.abs(dotIJ) <= 0.5) {
        const fi = ux * anc[i].ux + uz * anc[i].uz, fj = -(ux * anc[j].ux + uz * anc[j].uz);
        if (fi >= fj) push(i, -anc[i].ux * over, -anc[i].uz * over, true); else push(j, -anc[j].ux * over, -anc[j].uz * over, true);
        continue;
      }
      push(i, -ux * over * w[i] / ws, -uz * over * w[i] / ws, false);
      push(j, ux * over * w[j] / ws, uz * over * w[j] / ws, false);
      // 책상에 선 사람(깜빡 이동 제외)은 곁을 지나는 걷는 사람에게 조금 물러섬
      if (pin[i] && list[i].state !== 'blink' && anc[j].walk && !anc[j].arrive) { px[i] -= ux * over * opt.PIN_W; pz[i] -= uz * over * opt.PIN_W; yl[i] = 1; }
      if (pin[j] && list[j].state !== 'blink' && anc[i].walk && !anc[i].arrive) { px[j] += ux * over * opt.PIN_W; pz[j] += uz * over * opt.PIN_W; yl[j] = 1; }
    }
  }
  // 바퀴 로봇(obs = [{x,z,r,roomId}]) = 밀리지 않는 몸: 곁의 직원만 민다(걷는 사람은 위와 같이 옆으로 비켜 섬)
  if (nObs) for (let i = 0; i < n; i++) {
    if (pin[i]) continue;
    const arr = !w[i]; // 도착 코앞: 움직이는 로봇에만 밀림(멈춰 일하는 로봇 곁이 목적지면 그 자리에 섬 — 밀면 영영 못 닿음)
    const a = list[i], rid = a.room.id;
    for (let k = 0; k < nObs; k++) {
      const o = obs[k];
      if (o.roomId !== rid || (o.ahead && anc[i].walk) || (arr && !o.moving)) continue; // 기다리는 로봇 앞 점(ahead)은 서 있는 사람만 민다(걷는 사람은 옆을 지나감)
      const md = (anc[i].walk && !anc[i].arrive ? opt.WALK_D - 0.72 : 0) + Math.max(0.3, rr[i] - 0.06) + (o.r ?? 0.42) + 0.04;
      const dx = a.pos.x - o.x, dz = a.pos.z - o.z, d2 = dx * dx + dz * dz, near = md + 0.1;
      if (d2 < (md + 0.4) * (md + 0.4)) wo[i] |= 2; // 로봇 곁(밀림 한도를 줄여 로봇 쪽으로 끌려 들어가지 않게)
      if (d2 >= near * near) continue;
      hit[i] = 1;
      if (d2 >= md * md) continue;
      const d = Math.sqrt(d2);
      const ux = d < 1e-4 ? 1 : dx / d, uz = d < 1e-4 ? 0 : dz / d;
      push(i, ux * (md - d), uz * (md - d), false, true);
      wo[i] |= 1;
    }
  }
  const cap = opt.PUSH_V * Math.max(1, speed) * dt; // 빨리 감기면 걸음이 빨라진 만큼(재생 배속 1～6)
  let moved = false;
  for (let i = 0; i < n; i++) {
    if (!w[i] && !(wo && (wo[i] & 1)) && !(pin[i] && (yl[i] || hit[i] || Math.hypot(list[i].pos.x - anc[i].x, list[i].pos.z - anc[i].z) > 1e-4))) continue;
    const ch = list[i], A = anc[i];
    let mx = px[i], mz = pz[i];
    const m = Math.hypot(mx, mz);
    if (m > cap) { mx *= cap / m; mz *= cap / m; }
    let x = ch.pos.x + mx, z = ch.pos.z + mz;
    if (!hit[i]) { // 겹침이 풀렸으면 기준점(서 있던 자리 · 길 한가운데)으로 천천히
      const k = Math.min(1, opt.BACK_V * dt * (A.walk ? 1.5 : 4));
      x += (A.x - x) * k; z += (A.z - z) * k;
    }
    const ox = x - A.x, oz = z - A.z, o = Math.hypot(ox, oz);
    // 바퀴 로봇에 밀린 걷는 사람은 BOT_OFF 까지(로봇을 돌아 지나가게 — MAX_OFF 에 걸려 차체를 뚫었다), 가구·벽 곁(BOT_CLR 안)으로는 MAX_OFF 까지만
    let mo = pin[i] ? opt.PIN_YIELD : wo && (wo[i] & 1) && A.walk && o > opt.MAX_OFF && navClear(ch.room, x, z) >= BOT_CLR ? BOT_OFF : opt.MAX_OFF;
    // 로봇에 밀려 MAX_OFF 밖에 있던 사람은 한도로 한 번에 끌려오지 않음(예전: 가구 곁·길 꺾임에서 0.9 → 0.42 순간 이동 → 기다리는 로봇 쪽으로 들어가 0.35 까지 붙음).
    //   로봇 곁이면 지금 벗어난 만큼 유지, 아니면 밀림 속도(cap)로 천천히 돌아옴
    if (o > mo && wo && A.walk) { const po = Math.hypot(ch.pos.x - A.x, ch.pos.z - A.z); if (po > mo) mo = Math.min(BOT_OFF, wo[i] & 2 ? po : Math.max(mo, po - cap)); }
    // 책상에 선 사람 곁: 몸이 겹치지 않을 만큼(가구에서 PIN_CLR 떨어진 자리면 PIN_OFF 까지). 벗어나 있던 만큼은 밀림 속도로 천천히 돌아옴
    if (A.walk && o > mo) {
      const po = Math.hypot(ch.pos.x - A.x, ch.pos.z - A.z);
      const want = pinNeed[i] > 0 ? Math.min(opt.PIN_OFF, pinNeed[i]) : po > opt.MAX_OFF ? Math.max(opt.MAX_OFF, po - cap) : 0;
      if (want > mo && navClear(ch.room, x, z) >= opt.PIN_CLR) mo = Math.min(Math.max(want, mo), Math.max(o, mo));
    }
    if (o > mo) { x = A.x + ox * mo / o; z = A.z + oz * mo / o; }
    if (solid && solid(ch, x, z) && !solid(ch, ch.pos.x, ch.pos.z)) continue; // 밀려서 가구·벽 안으로 들어가지 않게
    if (!solid && (pin[i] || (A.walk && pinNeed[i] > 0)) && navClear(ch.room, x, z) < 0 && navClear(ch.room, ch.pos.x, ch.pos.z) >= 0) continue; // 오피스도: 선 사람을 비켜 가다 책상 안으로 들어가지 않게
    if (Math.abs(x - ch.pos.x) > 1e-5 || Math.abs(z - ch.pos.z) > 1e-5) { ch.pos.x = x; ch.pos.z = z; moved = true; if (A.walk) ch.nudged = true; }
  }
  return moved;
}

/**
 * 걷는 직원이 바퀴 로봇에게 길을 비켜 줌(잠깐 멈춤) — 순수. 3D(office.js)·2D(voxel2d.js) 공용.
 *   obs = [{x,z,r,roomId,prio,fx,fz}] 바퀴 로봇(prio = 열린 호출을 들고 출동 중 — vx-bot-core roverPrio, fx·fz = 진행 방향)
 *   걷는 직원의 진행 방향 앞 LOOK 안·옆 간격 HALF 안에 우선 로봇(지금 자리 또는 곧 갈 자리)이 있으면 ch.yieldUntil 까지 멈춘다(한 번 멈추면 적어도 MIN).
 *   이미 NEAR 안으로 붙었으면 멈추지 않는다(멈추면 로봇 길을 막음 — 걸어서 빠져나감). 로봇이 멈춰 기다리는 중이면 우선 아님(roverObstacles).
 *   o.path = [x0,z0, x1,z1, …] 로봇 길 위 앞 점(— 꺾이는 길을 따라 미리 봄, 없으면 fx·fz 곧은 앞)
 *   우선순위(교착 없음): 우선 로봇은 옆 비킴이 되면 멈춘 직원 곁을 지나가고, 모자라면 멈춘다 — 멈춘 로봇은 우선이 아니라 직원이 먼저 지나간다.
 *   직원은 우선 아닌 로봇을 기다리지 않는다(로봇이 기다림).
 *   막힘 상한: 멈춘 시간이 MAX 를 넘으면 FREE 동안 양보하지 않고 걷는다(밀어내기 separate 가 옆으로 비켜 세움). 시간은 배속(1～6)으로 나눔.
 *   반환 = 지금 멈춘 직원 수
 */
export const YIELD = { LOOK: 1.4, HALF: 0.8, MIN: 0.3, MAX: 1.5, FREE: 1.5, DECAY: 0.5, NEAR: 0.75, BEHIND_D: 1.25, PASS: 0.8, HOLD_MAX: 6 }; // BEHIND_D 멈춘 로봇 앞뒤에서 멈출 거리 · PASS 로봇 곁 지나갈 자리 · HOLD_MAX 멈춘 로봇 때문에 기다리는 상한(초)
const PREDICT = [0, 0.6, 1.2]; // 로봇 진행 방향(fx·fz) 앞 거리(o.path 가 없을 때)
/**
 * 엇갈림 양보(순수): 걷는 둘이 비스듬히·직각으로 엇갈려 곧 같은 점을 지나면(도착 시차 < 몸 간격) 그 점에 늦게 닿는 쪽이 잠깐 멈춤.
 *   마주 오는 둘(비켜 섬)·뒤따르는 둘(줄 서기)은 separate 가 맡음. 'enter' 는 멈추지 못하므로(Character._move) 상대가 앞서 있어도 몸 간격 밖이면 대신 멈춤.
 *   이미 멈춘 상대 때문에는 멈추지 않음(둘 다 서는 일 없음). 반환 = 멈출지
 */
export const CROSS = { NEAR: 2.6, LOOK: 2.4, DOT_FOLLOW: 0.5, DOT_HEAD: -0.7, SIN_MIN: 0.3, PAD: 0.15 };
function crossBlock(me, ws, now, opt = CROSS) {
  if (me.ch.state === 'enter') return false;
  const a = me.ch, rid = a.room && a.room.id;
  for (const o of ws) {
    if (o === me || !o.ch.room || o.ch.room.id !== rid) continue;
    const b = o.ch;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    if (dx * dx + dz * dz > opt.NEAR * opt.NEAR) continue;
    const dot = me.ux * o.ux + me.uz * o.uz;
    // 같은 쪽으로 걷다 한 길로 합류(끝난 팀원과 퇴장하는 팀장이 같은 순간 문으로 등): 뒤에 오는 쪽이 앞사람 몸 간격 안이면 잠깐 멈춤
    //   (separate 의 줄 서기 밀림은 두 기준점이 한 길 위라 옆 한도 MAX_OFF 에 걸려 0.2 까지 붙었다). 앞사람이 멈춰 있어도 그 뒤에서 기다림
    if (dot > opt.DOT_FOLLOW) {
      // 앞뒤는 둘의 평균 진행 방향으로 잼(둘이 서로를 '뒤'로 보고 함께 멈추지 않게 — 반대칭), 나란히(0.05 안)면 id 큰 쪽만
      let mx = me.ux + o.ux, mz = me.uz + o.uz; const mL = Math.hypot(mx, mz) || 1; mx /= mL; mz /= mL;
      const body = Math.max(CROWD.MIN_D, bodyROf(a) + bodyROf(b)), f = dx * mx + dz * mz;
      if ((f > 0.05 || (f > -0.05 && f <= 0.05 && a.id > b.id)) && f < body + opt.PAD && Math.abs(dx * -mz + dz * mx) < body) return true;
      continue;
    }
    if (now < (b.yieldUntil || 0) && b.state !== 'enter') continue;
    if (dot > opt.DOT_FOLLOW || dot < opt.DOT_HEAD) continue;
    const cr = me.ux * o.uz - me.uz * o.ux;
    if (Math.abs(cr) < opt.SIN_MIN) continue;
    // a + u·ta = b + v·tb
    const ta = (dx * o.uz - dz * o.ux) / cr, tb = (dx * me.uz - dz * me.ux) / cr;
    const body = Math.max(CROWD.MIN_D, bodyROf(a) + bodyROf(b));
    if (ta < -0.1 || ta > opt.LOOK || tb < -body || tb > opt.LOOK + body) continue;
    if (Math.abs(ta - tb) >= body + opt.PAD) continue; // 시차가 넉넉하면 그냥 지나감
    const later = ta > tb + 1e-6 || (Math.abs(ta - tb) <= 1e-6 && a.id > b.id);
    if (later || (b.state === 'enter' && ta > body * 0.8)) return true;
  }
  return false;
}

export function botYield(chars, obs, now, dt, speed = 1, opt = YIELD) {
  const k = Math.min(6, Math.max(1, speed));
  let n = 0;
  const ws = []; // 걷는 사람과 지금 진행 방향
  for (const ch of chars) {
    if (!ch || !ch.room || !(isWalk(ch) && ch.path && ch.pi > 0 && ch.pi < ch.path.length && ch.vanishT0 == null)) continue;
    const q = ch.path[ch.pi], vx = q.x - ch.pos.x, vz = q.z - ch.pos.z, L = Math.hypot(vx, vz);
    if (L > 1e-6) ws.push({ ch, ux: vx / L, uz: vz / L });
  }
  const wOf = new Map(ws.map((w) => [w.ch, w]));
  for (const ch of chars) {
    if (!ch || !ch.room) continue;
    const walking = isWalk(ch) && ch.path && ch.pi > 0 && ch.pi < ch.path.length && ch.vanishT0 == null;
    if (!walking) { if (ch.yieldT) ch.yieldT = 0; if (ch.yieldUntil) ch.yieldUntil = 0; continue; }
    let block = false, hold = false; // hold = 멈춘 로봇 때문(막힘 상한 MAX 를 세지 않음 — 로봇이 먼저 풀어 줌)
    if (obs && obs.length && !(now < (ch.yieldFree || 0))) {
      const q = ch.path[ch.pi], vx = q.x - ch.pos.x, vz = q.z - ch.pos.z, L = Math.hypot(vx, vz);
      if (L > 1e-6) {
        const ux = vx / L, uz = vz / L, rid = ch.room.id;
        for (const o of obs) {
          if (o.roomId !== rid) continue;
          if (!o.prio) { // 우선 아닌(멈춰 기다리는) 로봇이라도 내가 그 뒤·옆 뒤에서 차체로 걸어 들어가면 멈춤 — 로봇은 제 뒤 직원을 기다리지 않으므로 서로 막힘 없음(좁은 통로에서 0.16 까지 붙음)
            if (o.ahead || !o.moving) continue;
            const dx = o.x - ch.pos.x, dz = o.z - ch.pos.z, f = dx * ux + dz * uz, lat = dx * -uz + dz * ux, back = -(dx * (o.fx || 0) + dz * (o.fz || 0));
            if (!(f > 0 && f < opt.BEHIND_D && Math.abs(lat) < opt.HALF)) continue;
            if (back < -0.45) { block = true; hold = true; break; }
            // 멈춰 기다리는 로봇 앞으로 마주 걸어옴: 옆으로 돌아 지나갈 틈(로봇 곁 PASS 자리가 가구와 0.3)이 양쪽 다 없으면 멈춤(좁은 통로 — 지나가면 차체에 0.3 까지 붙음).
            //   로봇은 막힘 풀기(다시 찾기 → 뒤로 비켜 섬)로 먼저 풀어 줌
            if (o.waiting && back > 0.3) {
              const nx = -uz, nz = ux, P = opt.PASS;
              if (navClear(ch.room, o.x + nx * P, o.z + nz * P) < 0.3 && navClear(ch.room, o.x - nx * P, o.z - nz * P) < 0.3) { block = true; hold = true; break; }
            }
            continue;
          }
          if (Math.hypot(o.x - ch.pos.x, o.z - ch.pos.z) < opt.NEAR) continue; // 이미 붙어 있으면 멈추지 않고 빠져나감(멈추면 로봇 길을 막음)
          const np = o.path ? o.path.length / 2 : 0; // 로봇 길 위 앞 점(꺾이는 길 — 모퉁이를 돌아 들어오는 로봇도 미리 봄)
          for (let a = 0; a < (np ? np + 1 : PREDICT.length); a++) { // 지금 자리 + 로봇이 곧 갈 자리(옆에서 가로질러 오는 로봇도 길에 들어서기 전에 멈춤)
            const px = np ? (a ? o.path[a * 2 - 2] : o.x) : o.x + (o.fx || 0) * PREDICT[a], pz = np ? (a ? o.path[a * 2 - 1] : o.z) : o.z + (o.fz || 0) * PREDICT[a];
            const dx = px - ch.pos.x, dz = pz - ch.pos.z, f = dx * ux + dz * uz;
            if (f <= 0 || f > opt.LOOK) continue;
            if (Math.abs(dx * -uz + dz * ux) < opt.HALF) { block = true; break; }
          }
          if (block) break;
        }
      }
    }
    if (!block && ws.length > 1 && !(now < (ch.yieldFree || 0))) { const me = wOf.get(ch); if (me && crossBlock(me, ws, now)) block = true; }
    if (block) {
      const was = now < (ch.yieldUntil || 0);
      ch.yieldUntil = Math.max(ch.yieldUntil || 0, now + (was ? Math.max(dt * 1.5, 0.05) : opt.MIN / k));
      if (!hold) ch.yieldT = (ch.yieldT || 0) + dt * k;
      else if ((ch.holdT = (ch.holdT || 0) + dt * k) > opt.HOLD_MAX) { ch.yieldT = opt.MAX + 1e-3; ch.holdT = 0; } // 멈춘 로봇 때문이면 HOLD_MAX 까지(로봇 쪽 풀기가 끝내 안 되면 상한으로)
      if (ch.yieldT > opt.MAX) { ch.yieldFree = now + opt.FREE / k; ch.yieldUntil = 0; ch.yieldT = 0; ch.yieldOver = (ch.yieldOver || 0) + 1; }
    } else { if (ch.yieldT) ch.yieldT = Math.max(0, ch.yieldT - dt * k * opt.DECAY); if (ch.holdT) ch.holdT = 0; }
    if (now < (ch.yieldUntil || 0)) n++;
  }
  return n;
}
