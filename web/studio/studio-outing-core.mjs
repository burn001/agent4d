// Poly Studio(Animals) — 책상을 떠나는 이유(순수, DOM·three 없음). .
//   "에이전트들이 자기 책상에만 붙어 있어 심심하다"(사용자 12.12.) → 1차: 움직임마다 실제 상태에 이유를 붙인다(아무 데나 돌아다니면
//   일하는 에이전트가 노는 것처럼 보여 화면이 거짓말을 한다).
//   ① 도구 자리: 읽기 → 책장 · 검색 → 문서고 · 웹 → 뒤 벽 스크린(방에 이미 있는 시설 자리 room.stations). 짧은 한 번은 책상에서
//      (START 초 이어질 때만), 도구가 잠깐 끊겨도 STAY 초는 시설에 머묾(왔다 갔다 안 함)
//   ② 지시·보고: 팀원(하위)이 처음 자리에 앉으면 팀장이 그 책상 앞으로 가서 가리키며 일을 줌(팀장이 Agent 도구로 기다리는 동안만),
//      팀원이 잘 끝나면 퇴장 전에 팀장 책상 앞으로 가서 서류를 건넴(팀장은 끄덕)
//   ③ 대기 습관: 사람 입력을 기다리는(idle) 동안 동물마다 — 졸기(창가) · 동료 책상 놀러 가기 · 뒤뚱 산책. 습관 없는 동물은 예전처럼 탕비실 커피
//   character-core 갈고리: ctx.walkCat · ctx.stayAt · ctx.outing · ctx.reportSpot/onReport/reportOk (복셀 오피스·연구소·2D 는 갈고리 없음 = 그대로)
import { navClear } from '../voxel/nav-core.mjs';
import { roomPoint, overseeSpot } from '../voxel/office-core.mjs';
import { windowWall, xfAngle } from '../voxel/xf.mjs';
import { LEAD_DESK, SEAT_BACK } from '../voxel/layout.js';

export const OUT = {
  WALK_CATS: new Set(['read', 'search', 'web']),
  START: 0.7,        // 같은 도구가 이만큼 이어지면 시설로(0.7초 안에 끝나는 한 번은 책상에서)
  STAY: 4,           // 도구가 끊겨도 이만큼은 시설에(다음 읽기·검색이 곧 이어지는 동안 책상과 오가지 않게)
  BRIEF: 4,          // 팀장이 새 팀원 책상 앞에서 일을 주는 시간(도착 뒤)
  BRIEF_WALK: 8,     // 이 안에 못 가면 그만
  BRIEF_Q: 3,        // 한꺼번에 여럿 생기면 최근 셋만
  REPORT: 2.6,       // 끝난 팀원이 팀장 책상 앞에서 서류를 건네는 시간
  REPORT_WALK: 7,
  HABIT_STAFF: 3,    // 팀원: 입력 대기 이만큼 지나면 습관 — 탕비실 커피(BREAK.WAIT_AFTER 4초)보다 먼저(습관 있는 동물은 습관, 없는 동물은 커피)
  HABIT_LEAD: 20,    // 팀장: 입력 대기 이만큼 지나면(커피는 3분 뒤)
  HABIT_COOL: 18,    // 습관 한 번 뒤 자리에서 쉬는 시간
  NAP: 14, VISIT: 5.5, VISITS: 2, STROLL_PAUSE: 1.6, STROLL_N: 3, ARRIVE_MAX: 10,
  MAX_TS: 8,         // 이 배속 이상이면 외출 없음(복셀 오피스 쉬러 가기와 같은 문턱)
};

/** 동물 → 대기 습관. 없는 동물(토끼·양·소·호랑이·코끼리…)은 예전처럼 탕비실 커피 */
export const HABIT = {
  cat: 'nap', koala: 'nap', lion: 'nap', panda: 'nap', owl: 'nap', hamster: 'nap', bear: 'nap',
  dog: 'visit', monkey: 'visit', raccoon: 'visit', fox: 'visit', squirrel: 'visit', mouse: 'visit', pig: 'visit',
  penguin: 'stroll', duck: 'stroll', frog: 'stroll', hedgehog: 'stroll', deer: 'stroll',
};

const STATION_GESTURE = { read: 'carry', search: 'typeStand', web: 'think' };
/** 시설에서 하는 몸짓(책장 = 책 들고 읽기, 문서고 = 서랍 뒤지기, 스크린 = 턱 괴고 봄). 없으면 null */
export const stationGesture = (cat) => STATION_GESTURE[cat] || null;

const rotOf = (room) => xfAngle(room.xf && room.local ? room.xf : null);
const there = (ch, key) => (ch.state === 'seated' || ch.state === 'work') && !!ch.target && ch.target.key === key;
const onStage = (c) => c && c.placed && !c.offstage && c.state !== 'gone' && c.state !== 'leave' && c.endAt == null;

/** 끝난 팀원이 서는 팀장 책상 앞 자리 i(0 = 오른쪽 앞, 1 = 왼쪽 앞, 2·3 = 한 걸음 더 바깥) — 팀장 자리(책상 뒤)를 봄 */
export function reportSpot(room, i = 0) {
  if (!room || room.type !== 'office' || !room.leadDesk) return null;
  const SIDE = [0.75, -0.75, 1.6, -1.6], F = 1.25;
  const sx = SIDE[i % SIDE.length];
  const p = roomPoint(room, LEAD_DESK.x + sx, LEAD_DESK.z + F);
  p.face = Math.atan2(-sx, -(F + SEAT_BACK)) + rotOf(room);
  return p;
}

/** 창가 졸 자리(창이 있는 벽 안쪽 한 줄, 가구·시설·팀장 책상에서 떨어진 곳만). 방마다 한 번 */
export function napSpots(room) {
  if (!room || room.type !== 'office') return [];
  if (room._napSpots) return room._napSpots;
  const back = windowWall(room) === 'back', lz = back ? -7.75 : 7.55, rot = rotOf(room);
  const st = Object.values(room.stations || {}).flat();
  const lead = roomPoint(room, LEAD_DESK.x, LEAD_DESK.z);
  const out = [];
  for (let lx = -10; lx <= 10; lx += 1.1) {
    const p = roomPoint(room, lx, lz, !back);
    if (!(navClear(room, p.x, p.z) >= 0.45)) continue;
    if (Math.hypot(p.x - lead.x, p.z - lead.z) < 2.2) continue;
    if (st.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 1.2)) continue;
    if (room.door && Math.hypot(room.door.x - p.x, room.door.z - p.z) < 1.6) continue;
    p.face = (back ? Math.PI : 0) + rot; // 창 쪽을 봄
    out.push(p);
  }
  room._napSpots = out;
  return out;
}

/** 뒤뚱 산책 들를 점(통로 한가운데 — 가구에서 0.8 m 넘게 떨어진 칸). 방마다 한 번 */
export function strollSpots(room) {
  if (!room || room.type !== 'office') return [];
  if (room._strollSpots) return room._strollSpots;
  const out = [];
  for (let lx = -9; lx <= 9; lx += 1.5) for (let lz = -5.5; lz <= 7; lz += 1.25) {
    const p = roomPoint(room, lx, lz);
    if (navClear(room, p.x, p.z) >= 0.8) out.push(p);
  }
  room._strollSpots = out;
  return out;
}

/**
 * 외출 장부. deps = { chars(): Iterable<Character>, get(id): Character|undefined, species(id): string, ts(): number }.
 * 결정은 모두 시각·해시로(같은 입력 = 같은 결과), 상태는 캐릭터에 붙인다(_brief·_briefQ·_habit·_faceTo·_ackUntil).
 */
export class Outings {
  constructor(deps) { this.d = deps; this.napBy = new Map(); /* room id → Map(spot idx → ch id) */ }

  /** ① STAND_CATS 도구인데도 시설로 걸어갈지 */
  walkCat(ch, tool, now) {
    if (!OUT.WALK_CATS.has(tool.cat) || this.d.ts() >= OUT.MAX_TS || !ch.room || ch.room.type !== 'office') return false;
    const going = ch.target && ch.target.type === 'station' && ch.target.cat === tool.cat;
    if (!going && now - (tool.t0 ?? now) < OUT.START) return false;
    ch._stayUntil = now + OUT.STAY;
    return true;
  }

  /** ① 도구가 끊긴 잠깐 시설에 머물지 */
  stayAt(ch, now) { return OUT.WALK_CATS.has(ch.target.cat) && now < (ch._stayUntil || 0); }

  /** ②·③ 지금 갈 외출 자리 {key, spot, gesture} | null */
  outing(ch, now) {
    const room = ch.room;
    if (!room || room.type !== 'office' || this.d.ts() >= OUT.MAX_TS || ch.endAt != null) { this._endHabit(ch, now, false); ch._brief = null; return null; }
    const tool = ch.currentTool(now);
    if (!ch.lead) this._noteNewcomer(ch, now);
    const b = ch.lead ? this._brief(ch, tool, now) : null;
    if (b) return b;
    return this._habit(ch, tool, now);
  }

  // ───────────── ② 지시 ─────────────
  _noteNewcomer(ch, now) {
    if (ch._briefNoted || !ch.atDesk() || ch.node.status !== 'active') return;
    ch._briefNoted = true;
    const L = ch.node.parentId && this._char(ch.node.parentId);
    if (!L || !L.lead || L.room !== ch.room || !onStage(L)) return;
    const q = L._briefQ || (L._briefQ = []);
    q.push({ id: ch.id, at: now });
    while (q.length > OUT.BRIEF_Q) q.shift();
  }

  _brief(L, tool, now) {
    const B = L._brief;
    if (B) {
      const c = this._char(B.id);
      const done = !onStage(c) || !c.atDesk() || (B.until != null && now >= B.until) || (B.until == null && now > B.giveUp) || L.node.status === 'error';
      if (done) { L._brief = null; if (c) c._faceTo = null; }
      else {
        if (B.until == null && there(L, B.key)) B.until = now + OUT.BRIEF;
        if (B.until != null) c._faceTo = { x: L.pos.x, z: L.pos.z, until: B.until };
        return { key: B.key, spot: B.spot, gesture: B.until != null ? 'point' : null };
      }
    }
    // 팀장이 하위를 기다리는 동안(Agent·Workflow 도구) 또는 손이 빌 때만 — 다른 도구를 쓰는 중이면 책상에서
    if (tool && tool.cat !== 'agent' && tool.cat !== 'workflow') return null;
    const q = L._briefQ;
    while (q && q.length) {
      const e = q.shift(), c = this._char(e.id);
      if (!onStage(c) || !c.atDesk() || c.room !== L.room || now - e.at > 20) continue;
      const sp = overseeSpot(L.room, { lx: c.seat.deskLX, lz: c.seat.deskLZ });
      if (!sp) continue;
      L._brief = { id: c.id, spot: sp, key: 'brief:' + c.id, until: null, giveUp: now + OUT.BRIEF_WALK };
      return { key: L._brief.key, spot: sp, gesture: null };
    }
    return null;
  }

  // ───────────── ② 보고 ─────────────
  reportSpot(ch) {
    if (this.d.ts() >= OUT.MAX_TS || ch.forceLeave || ch.node.status !== 'done' || !ch.room || ch.room.type !== 'office') return null;
    if (!ch.placed || ch.offstage || ch.state === 'enter' || ch.state === 'blink') return null;
    const L = ch.node.parentId && this._char(ch.node.parentId);
    if (!L || !L.lead || L.room !== ch.room || !onStage(L) || !(L.state === 'seated' || L.state === 'work' || L.state === 'walk')) return null; // 팀장이 걷는 중(지시 마치고 돌아오는 길)이어도 책상 앞에서 기다림
    // 다른 보고자가 쓰는 자리는 피함(앞 두 자리 → 바깥 두 자리)
    const used = new Set();
    for (const c of this.d.chars()) if (c !== ch && c.report && c.report.lead === L.id) used.add(c.report.slot);
    let slot = 0;
    while (used.has(slot) && slot < 4) slot++;
    if (slot >= 4) return null;
    const sp = reportSpot(ch.room, slot);
    if (!sp) return null;
    return { spot: sp, dur: OUT.REPORT, lead: L.id, slot, maxWalk: OUT.REPORT_WALK };
  }

  onReport(ch, R, now) {
    const L = this._char(R.lead);
    if (!L) return;
    L._ackUntil = now + 1.4;
    if (L.atDesk()) L._faceTo = { x: ch.pos.x, z: ch.pos.z, until: now + R.dur }; // 다른 팀원에게 지시하는 중이면 끄덕이기만
  }

  reportOk(ch, R) { const L = this._char(R.lead); return !!L && L.state !== 'gone'; }

  // ───────────── ③ 대기 습관 ─────────────
  _habit(ch, tool, now) {
    const H = ch._habit;
    const waiting = !tool && ch.node.status === 'idle';
    if (H) {
      if (!waiting) { this._endHabit(ch, now, true); return null; }
      const r = this._habitStep(ch, H, now);
      if (r) return r;
      this._endHabit(ch, now, true);
      return null;
    }
    if (!waiting || now < (ch._habitCool || 0) || (ch.target && ch.target.type === 'break')) return null; // 커피 마시는 중엔 끼어들지 않음
    const kind = HABIT[this.d.species(ch.id)];
    if (!kind) return null;
    const idleFor = now - (ch.lastBusy ?? now);
    if (idleFor < (ch.lead ? OUT.HABIT_LEAD : OUT.HABIT_STAFF)) return null;
    const legs = this._plan(ch, kind, now);
    if (!legs || !legs.length) { ch._habitCool = now + OUT.HABIT_COOL; return null; }
    ch._habit = { kind, legs, i: 0, at: null, t0: now };
    return this._habitStep(ch, ch._habit, now);
  }

  /** 습관 다리들: [{key, spot, dur, gesture(t) , who?}] */
  _plan(ch, kind, now) {
    const room = ch.room, h = ch.hash >>> 0, round = Math.floor(now / 60);
    if (kind === 'nap') {
      const S = napSpots(room);
      if (!S.length) return null;
      const taken = this._napTaken(room);
      for (let k = 0; k < S.length; k++) {
        const i = (h + k * 7 + round) % S.length;
        const who = taken.get(i);
        if (who && who !== ch.id && this._char(who) && this._char(who)._habit) continue;
        taken.set(i, ch.id);
        return [{ key: 'nap:' + i, spot: S[i], dur: OUT.NAP, gest: () => 'sleepy', nap: i }];
      }
      return null;
    }
    if (kind === 'visit') {
      const mates = [];
      for (const c of this.d.chars()) if (c !== ch && c.room === room && onStage(c) && c.atDesk() && c.seat && Number.isFinite(c.seat.deskLX)) mates.push(c);
      if (!mates.length) return null;
      mates.sort((a, b) => (a.hash >>> 0) - (b.hash >>> 0));
      const legs = [];
      for (let k = 0; k < Math.min(OUT.VISITS, mates.length); k++) {
        const c = mates[(h + round + k * 3) % mates.length];
        if (legs.some((l) => l.who === c.id)) continue;
        const sp = overseeSpot(room, { lx: c.seat.deskLX, lz: c.seat.deskLZ });
        if (sp) legs.push({ key: 'visit:' + c.id, spot: sp, dur: OUT.VISIT, who: c.id, gest: (t) => (t < 1.6 ? 'wave' : Math.floor(t / 2.2) % 2 ? 'nod' : null) });
      }
      return legs;
    }
    if (kind === 'stroll') {
      const S = strollSpots(room);
      if (S.length < 2) return null;
      const legs = [];
      for (let k = 0; k < OUT.STROLL_N; k++) {
        const i = (h * 13 + round * 5 + k * 11) % S.length;
        if (!legs.some((l) => l.i === i)) legs.push({ key: 'stroll:' + i, spot: { ...S[i], face: null }, dur: OUT.STROLL_PAUSE, i, gest: () => null });
      }
      return legs;
    }
    return null;
  }

  _habitStep(ch, H, now) {
    while (H.i < H.legs.length) {
      const leg = H.legs[H.i];
      if (leg.who) { const c = this._char(leg.who); if (!onStage(c) || !c.atDesk()) { H.i++; H.at = null; continue; } }
      if (H.at == null && there(ch, leg.key)) H.at = now;
      if (H.at == null && now - (H.legT0 ?? (H.legT0 = now)) > OUT.ARRIVE_MAX) { H.i++; H.legT0 = null; continue; }
      if (H.at != null && now - H.at >= leg.dur) { H.i++; H.at = null; H.legT0 = null; continue; }
      if (H.at != null && leg.who) { const c = this._char(leg.who); c._faceTo = { x: ch.pos.x, z: ch.pos.z, until: now + 0.5 }; }
      return { key: leg.key, spot: leg.spot, gesture: H.at != null ? leg.gest(now - H.at) : null };
    }
    return null;
  }

  _endHabit(ch, now, cool) {
    const H = ch._habit;
    if (!H) return;
    ch._habit = null;
    if (cool) ch._habitCool = now + OUT.HABIT_COOL;
    for (const leg of H.legs) if (leg.nap != null && ch.room) { const m = this._napTaken(ch.room); if (m.get(leg.nap) === ch.id) m.delete(leg.nap); }
  }

  _napTaken(room) { let m = this.napBy.get(room.id); if (!m) { m = new Map(); this.napBy.set(room.id, m); } return m; }
  _char(id) { return this.d.get(id) || null; }
}
