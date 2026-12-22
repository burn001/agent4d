// 복셀 캐릭터 상태 머신(순수, three 없음). 3D(character.js drawCharacter)와 2D 평면도(flat/voxel2d.js)가 같이 쓴다.
//   spawn ─▶ enter ─▶ seated ⇄ walk ─▶ work ─▶ walk(return) ─▶ seated
//                       └──(done/error)──▶ leave ─▶ gone
import { pathBetween, pathLength, hashStr } from './layout.js';
import { loungePath, navSpot } from './nav-core.mjs'; // 라운지 둘레 길
import { STAND_CATS, breakDecision, BREAK, superviseAct } from './office-core.mjs';
import { runOf, runWorking, runVisStatus } from '../run-core.mjs'; // 실행 중 셸

const PI = Math.PI;
const WALK_SPEED = 3.5;
const TOOL_LINGER = 0.8;     // toolEnd 뒤 최소 작업 시간(벽시계 초)
const APPEAR = 0.4, VANISH = 0.5;
const MAX_TOOLS = 16;
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Character {
  constructor(id, node, { lead = false } = {}) {
    this.id = id;
    this.node = node;
    this.lead = lead;
    this.hash = hashStr(id);
    this.side = ((this.hash % 7) - 3) / 10;    // ±0.3 옆 오프셋(겹침 완화)
    this.pos = { x: 0, z: 0 };
    this.yaw = 0;
    this.state = 'seated';      // enter|seated|walk|work|leave|gone|blink
    this.path = null; this.pi = 0;
    this.phase = (this.hash % 100) / 16;
    this.tools = [];            // {id, cat, tool, t0, end}
    this.target = null;         // {key, type:'desk'|'station', cat, spot, toolId}
    this.workCat = null;        // 지금 하는 작업 cat(없으면 앉아 쉼)
    this.inPlace = false;       // 시설 없이 제자리(머리 위 작은 상자)
    this.arrivedAt = 0;
    this.appearT0 = null; this.vanishT0 = null;
    this.endAt = null;
    this.flashUntil = 0; this.errFlashUntil = 0; this.errUntil = 0;
    this.seat = null; this.roomId = null; this.room = null;
    this.placed = false;        // 처음 자리 배정 받았는지
    this.spawnFrom = null;      // 'door'|'portal'|null(바로 앉힘)
    this.snapNext = false;      // 다음 목표로 걷지 않고 순간 이동
    this.goneAt = null;
    this.blinkEnd = 0;
    this.leaveAfter = 0;
    // 대기 동작: 도구 없이 지난 시간 → 탕비실 쉬러 가기
    this.lastBusy = null;       // 마지막으로 도구가 있던 시각
    this.breakUntil = 0;        // 팀원 커피 끝 시각
    this.cooldownUntil = 0;
    this.sup = null;            // 팀장 지휘·감독 중이면 {yaw(팀원 쪽), k(칸 안 진행)}
  }

  get present() { return this.state !== 'gone'; }

  /** old = 스냅샷·따라잡기로 넣은 이미 열려 있던 도구(시작 순간 연출 — 포털 소환 창 — 없음) */
  addTool(id, cat, tool, now, old = false) {
    if (this.tools.some((t) => t.id === id)) return;
    this.tools.push({ id, cat: cat || 'other', tool, t0: now, end: null, old: !!old });
    if (this.tools.length > MAX_TOOLS) this.tools.splice(0, this.tools.length - MAX_TOOLS);
  }
  endTool(id, ok, now) {
    const t = this.tools.find((x) => x.id === id);
    if (t && t.end == null) t.end = now;
    if (ok === false) this.errFlashUntil = now + 0.6;
    return !!t;
  }

  /** 지금 효력 있는 가장 최근 도구 */
  currentTool(now) {
    let keep = 0;
    let cur = null;
    for (let i = this.tools.length - 1; i >= 0; i--) {
      const t = this.tools[i];
      const committed = this.target && this.target.toolId === t.id && (this.state === 'walk' || this.state === 'blink' || now < this.arrivedAt + TOOL_LINGER);
      const live = t.end == null || now < t.end + TOOL_LINGER || committed;
      if (live) { keep++; if (!cur) cur = t; }
    }
    if (this.tools.length > keep + 4) this.tools = this.tools.filter((t) => t.end == null || now < t.end + TOOL_LINGER + 2);
    return cur;
  }

  /** meta.run(전경)이 도는 중이면 가상의 셸 도구(이벤트로 받은 열린 셸이 있으면 그쪽이 먼저) */
  _runTool(ctx) {
    if (ctx.clockMs == null || !runOf(this.node) || this.node.meta.run.kind !== 'fg' || !runWorking(this.node, ctx.clockMs)) return null;
    const r = this._runT || (this._runT = { id: 'run:' + this.id, cat: 'shell', tool: 'Bash', t0: 0, end: null });
    r.tool = this.node.meta.run.tool || 'Bash';
    return r;
  }

  openCount() { let n = 0; for (const t of this.tools) if (t.end == null) n++; return n; }

  placeAt(p, face) { this.pos.x = p.x; this.pos.z = p.z; if (face != null) this.yaw = face; }

  /** 등장 준비: from = {x,z}(문 밖·포털 앞) */
  spawnAt(from, now) {
    this.placeAt(from, PI);
    this.appearT0 = now;
    this.state = 'enter';
    this.target = null;
  }

  /**
   * 한 프레임. ctx = { now, dt, ts(재생 속도), room, seat, stationSpot(ch,cat)→spot|null, releaseStation(ch), onError(ch), onArrive?(ch) }
   */
  update(ctx) {
    const { now, dt } = ctx;
    const ts = ctx.ts || 1;
    const node = this.node;
    const st = node.status;
    if (this.state === 'gone') return;
    if (!ctx.seat) return;
    this.seat = ctx.seat; this.room = ctx.room;
    // 1) 처음 배치
    if (!this.placed) {
      this.placed = true;
      if (this.spawnFrom && ts < 16) this.spawnAt(this.spawnFrom, now);
      else { this.placeAt(this.seat, this.seat.face); this.state = 'seated'; if (this.spawnFrom) this.appearT0 = now; }
    }
    // 2) 퇴장
    // forceLeave: 노드가 제거됨(node-remove) — 팀장도 자리에서 일어나 문으로 걸어 나간다
    const ended = this.forceLeave || (!this.lead && (st === 'done' || st === 'error' || st === 'stopped'));
    if (ended && this.state !== 'leave') {
      if (this.endAt == null) {
        this.endAt = now;
        this.leaveAfter = now + (this.forceLeave ? 0.15 : st === 'error' ? 2.0 : 0.6) / Math.min(4, Math.max(1, ts));
        if (st === 'error') { this.errUntil = now + 2; ctx.onError && ctx.onError(this); }
      }
      // '완료 표시' 끔: 퇴장 대상이 아직 아니면(문제 있는 끝의 문턱 전·일하는 하위) 자리에 남는다 — 판정은 뷰가 exitEligible 로(ctx.held)
      const held = !this.forceLeave && ctx.held && ctx.held.has(this.id);
      if (now >= this.leaveAfter && !held && !this._reportStep(ctx)) this._startLeave(ctx);
    } else if (!ended && (this.state === 'leave' || this.endAt != null)) {
      // 재개: 퇴장 취소
      this.endAt = null; this.report = null; this._reported = false; // 보고 가던 길이면 취소(다음 판단에서 새 목표)
      if (this.state === 'leave') { this.state = 'walk'; this.target = null; this.vanishT0 = null; }
    }
    // 3) 목표
    if (this.state !== 'leave' && this.state !== 'enter' || (this.state === 'enter' && !this.target)) {
      if (this.state !== 'leave') this._decide(ctx);
    }
    // 4) 이동
    this._move(ctx);
    // 5) 퇴장 소멸
    if (this.vanishT0 != null && now - this.vanishT0 >= VANISH) { this.state = 'gone'; this.goneAt = now; ctx.releaseStation && ctx.releaseStation(this); }
    // yaw 보간
    const want = this._wantYaw();
    if (want != null) this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 10);
  }

  _wantYaw() {
    if (this.state === 'walk' || this.state === 'leave' || this.state === 'enter') {
      if (this.path && this.pi < this.path.length) {
        const q = this.path[this.pi];
        const dx = q.x - this.pos.x, dz = q.z - this.pos.z;
        if (dx * dx + dz * dz > 1e-4) return Math.atan2(dx, dz);
      }
      return null;
    }
    if (this.sup) return this.sup.yaw; // 팀원 쪽으로 몸을 돌린다
    if (this.target && this.target.spot && this.target.spot.face != null) return this.target.spot.face;
    return this.seat ? this.seat.face : null;
  }

  _decide(ctx) {
    this.sup = null;
    // 복셀 연구소(11.01.): 경사로(계단) 위를 걷는 동안은 목표를 바꾸지 않는다 — 오르다 새 도구·책상 복귀로 되돌아 내려가는(높이가 오르내리는)
    // 지그재그 없앰. 경사로를 다 지나(덱·바닥) 다음 판단에서 새 목표로. ctx.onRamp 는 LabView 만 준다(복셀 오피스 등은 그대로).
    if (ctx.onRamp && this.state === 'walk' && this.path && this.pi < this.path.length && ctx.onRamp(this)) return;
    if (this.endAt != null) { // 끝남: 하던 자리에서 마무리 후 퇴장
      // 끝난 채 붙잡혀 있는데(오류 잠깐· 완료 표시 끔) 재배치로 자리를 옮겼으면(target 비움) 새 자리로 걸어간다
      // 예전엔 옛 책상에 그대로 서 있어 그 책상을 새로 받은 직원과 한 점에 겹쳤다
      if (!this.target && this.seat && (this.state === 'seated' || this.state === 'work')) this._goTo({ key: 'desk:' + this.seat.x.toFixed(2) + ',' + this.seat.z.toFixed(2), type: 'desk', spot: this.seat, cat: null, toolId: null }, ctx);
      return;
    }
    const now = ctx.now;
    // 의뢰인 창구: 팀장이 스크린 앞으로(보고·질문) — 도구보다 먼저
    if (this.errand && this.errand.until > now && ctx.room) {
      const sp = this.errand.spot;
      const want = { key: 'errand:' + sp.x.toFixed(2) + ',' + sp.z.toFixed(2), type: 'errand', spot: sp, cat: null, toolId: null };
      ctx.releaseStation(this);
      if (!(this.target && this.target.key === want.key)) this._goTo(want, ctx);
      return;
    }
    if (this.errand) this.errand = null;
    // 라운지 방문(같은 파일 충돌): 정한 시각까지 캐비닛 앞 자리에 선다(도구보다 먼저)
    if (this.visit && this.visit.until > now && ctx.room && (ctx.room.door || ctx.room.type === 'lab')) {
      const sp = this.visit.spot;
      const want = { key: 'visit:' + sp.x.toFixed(2) + ',' + sp.z.toFixed(2), type: 'visit', spot: sp, cat: null, toolId: null };
      ctx.releaseStation(this);
      if (!(this.target && this.target.key === want.key)) this._goTo(want, ctx);
      return;
    }
    if (this.visit) this.visit = null;
    // 표현이 주는 외출(폴리 스튜디오: 팀장 지시 걸음·대기 습관). 갈고리가 없으면(복셀 오피스·연구소·2D) 그대로
    const out = ctx.outing ? ctx.outing(this, now) : null;
    if (out) {
      ctx.releaseStation(this);
      if (!(this.target && this.target.key === out.key)) this._goTo({ key: out.key, type: 'out', spot: out.spot, cat: null, toolId: null, gesture: out.gesture || null }, ctx);
      else this.target.gesture = out.gesture || null;
      return;
    }
    // 전경 셸이 오래 도는 중(meta.run fg, 정체 아님)이면 도구 이벤트를 놓쳤어도(스냅샷·재생 중간) 셸 작업으로 본다 — 커피·대기 대신 작업
    const tool = this.currentTool(now) || this._runTool(ctx);
    if (tool || this.lastBusy == null) this.lastBusy = now;
    // 쉬러 가기: 팀장은 사람 입력을 기다리는 동안, 팀원은 도구 없이 오래 생각할 때 가끔 — 탕비실 커피
    if (!tool && ctx.breakSpot) {
      const onBreak = !!(this.target && this.target.type === 'break');
      const d = breakDecision({ lead: this.lead, status: ctx.clockMs != null ? runVisStatus(this.node, ctx.clockMs) : this.node.status, idleFor: now - this.lastBusy, hash: this.hash, ts: ctx.ts || 1, now, breakUntil: this.breakUntil, cooldownUntil: this.cooldownUntil, onBreak });
      if (d === 'go' || d === 'stay') {
        if (!onBreak) {
          // 탕비실 자리(슬롯)는 시설 예약과 같은 장부 — 하던 시설 자리를 먼저 돌려주고 잡는다. 다 차면 null → 자리에서 대기 동작
          ctx.releaseStation(this);
          const sp = ctx.breakSpot(this);
          if (sp) {
            const sq = Math.max(1, Math.sqrt(ctx.ts || 1));
            if (!this.lead) { this.breakUntil = now + BREAK.STAFF_DUR / sq; this.cooldownUntil = now + BREAK.COOLDOWN; }
            else { this.breakUntil = now + BREAK.LEAD_DUR / sq; this.cooldownUntil = now + BREAK.LEAD_COOLDOWN; } // 한 번 다녀오면 긴 쿨다운
            this._goTo({ key: 'break:' + sp.x.toFixed(2) + ',' + sp.z.toFixed(2), type: 'break', spot: sp, cat: null, toolId: null }, ctx);
            return;
          }
        } else return;
      }
    }
    // 지휘·감독: 자율 루프 팀장은 도구 없이 쉴 때 가끔 책상 옆으로 나와 일하는 팀원(회차) 쪽을 가리키며 둘러본다
    if (this.lead && !tool && ctx.crewOf && ctx.overseeSpot && (ctx.ts || 1) < BREAK.MAX_TS && this.node.status !== 'error') {
      const a = superviseAct(this.hash, now);
      const crew = a.on ? ctx.crewOf(this) : null;
      // 이번 칸에 볼 팀원 하나 — 자기 책상에 있는 팀원을 먼저(그 책상 앞 통로로). 모두 자리를 비웠으면 아무나(팀장 책상 곁에서)
      let c = null;
      if (crew && crew.length) {
        let nAt = 0;
        for (const e of crew) if (e.at) nAt++;
        if (nAt) { let i = a.slot % nAt; for (const e of crew) if (e.at && i-- === 0) { c = e; break; } } else c = crew[a.slot % crew.length];
      }
      const sp = c ? ctx.overseeSpot(this, c) : null;
      if (sp) {
        ctx.releaseStation(this);
        const key = 'oversee:' + sp.x.toFixed(2) + ',' + sp.z.toFixed(2);
        if (!(this.target && this.target.key === key)) this._goTo({ key, type: 'oversee', spot: sp, cat: null, toolId: null }, ctx);
        if (this.state === 'seated') this.sup = { yaw: Math.atan2(c.x - this.pos.x, c.z - this.pos.z), k: a.k };
        return;
      }
    }
    let want;
    if (!tool && ctx.stayAt && this.target && this.target.type === 'station' && ctx.stayAt(this, now)) return; // 도구 사이 잠깐은 시설에
    if (!tool) want = { key: 'desk', type: 'desk', spot: this.seat, cat: null, toolId: null };
    else if (STAND_CATS.has(tool.cat) && !(ctx.walkCat && ctx.walkCat(this, tool, now))) want = { key: 'desk', type: 'desk', spot: this.seat, cat: tool.cat, toolId: tool.id };
    else {
      const spot = ctx.stationSpot(this, tool.cat);
      if (spot) want = { key: 'st:' + tool.cat + ':' + spot.x.toFixed(2) + ',' + spot.z.toFixed(2), type: 'station', spot, cat: tool.cat, toolId: tool.id };
      else want = { key: 'desk', type: 'desk', spot: this.seat, cat: tool.cat, toolId: tool.id, inPlace: true };
    }
    if (want.type !== 'station') ctx.releaseStation(this);
    // 자리가 바뀌었으면(재배치) 책상 목표도 새로
    const seatKey = this.seat ? this.seat.x.toFixed(2) + ',' + this.seat.z.toFixed(2) : '';
    if (want.type === 'desk') want.key = 'desk:' + seatKey;
    const same = this.target && this.target.key === want.key;
    if (same) {
      this.target.cat = want.cat; this.target.toolId = want.toolId; this.target.inPlace = !!want.inPlace;
    } else {
      this._goTo(want, ctx);
    }
    // 작업 표시
    const atTarget = this.state === 'seated' || this.state === 'work';
    if (atTarget) {
      this.workCat = this.target.cat;
      this.inPlace = !!this.target.inPlace || this.target.cat === 'other';
      this.state = this.workCat ? 'work' : 'seated';
    }
  }

  _goTo(want, ctx) {
    const ts = ctx.ts || 1;
    const now = ctx.now;
    const fromSeat = this.target && this.target.type === 'desk' && (this.state === 'seated' || this.state === 'work');
    const a = fromSeat ? this.seat : { x: this.pos.x, z: this.pos.z };
    let b = want.type === 'desk' ? this.seat : want.spot;
    this._goal = null;
    const fromVisit = this.target && this.target.type === 'visit' && !this._visitInRoom; // 연구소 방문(현장 걷기·충돌)은 방 안 길
    const inRoom = !!(ctx.room && ctx.room.type === 'lab');
    if (want.type === 'visit') this._visitInRoom = inRoom;
    this.target = want;
    this.workCat = null;
    // 이미 그 자리에 서 있으면(처음 배치 직후 등) 바로 도착 — 예전엔 자리 → 책상 옆 → 통로 → 자리로 책상을 한 바퀴 돌았다
    if (this.state !== 'enter' && Math.abs(this.pos.x - b.x) < 1e-3 && Math.abs(this.pos.z - b.z) < 1e-3) { this.snapNext = false; this._arrive(b, now); return; }
    // 라운지 방문: 방 안 → 문 → 문 밖 → 라운지 자리, 돌아올 때는 거꾸로. 문 밖 ↔ 라운지는 라운지 둘레 격자(소파·탁자·캐비닛·다른 방을 피함)
    const door = ctx.room && ctx.room.door;
    if ((this.snapNext || ts >= 16) && !(this.state === 'enter' && this.appearT0 != null && now - this.appearT0 < APPEAR)) { // 걷지 않음 — 길 계산 없이 서 있을 자리만
      this.snapNext = false;
      this._goal = want.type === 'visit' ? b : navSpot(ctx.room, b);
      this._arrive(this._goal, now);
      return;
    }
    let path;
    if (want.type === 'visit' && door && !inRoom) { this._loungeNav = this.visit && this.visit.nav || null; path = [...pathBetween(a, door, ctx.room), ...loungePath(this._loungeNav, door.out, b)]; }
    else if (fromVisit && door && want.type !== 'visit') path = [...loungePath(this._loungeNav, this.pos, door.out), ...pathBetween(door, b, ctx.room)];
    else path = pathBetween(a, b, ctx.room);
    path = joinPath(path);
    // 도착 자리 = 길 끝(목표가 가구 안이면 그 앞 접근점 — 길찾기가 거기서 멈춤)
    const end = path[path.length - 1];
    if (end && (Math.abs(end.x - b.x) > 1e-6 || Math.abs(end.z - b.z) > 1e-6)) b = { ...b, x: end.x, z: end.z };
    this._goal = b;
    const speed = WALK_SPEED * clamp(ts, 1, 6);
    const est = pathLength(path) / speed;
    if (this.state === 'enter' && this.appearT0 != null && now - this.appearT0 < APPEAR) {
      // 등장 중: 경로만 잡아 두고 이어서 걷는다
      this.path = path; this.pi = 1;
      return;
    }
    if (est < 0.05) {
      this.snapNext = false;
      this._arrive(b, now);
      return;
    }
    if (ts >= 8 && est > 1.2) { this.state = 'blink'; this.blinkEnd = now + 0.15; this.blinkTo = b; this.blinkT0 = now; return; }
    this.path = path; this.pi = 1;
    this.state = 'walk';
  }

  _arrive(b, now) {
    this.placeAt(b, b.face);
    this.path = null;
    this.arrivedAt = now;
    this.state = this.target && this.target.cat ? 'work' : 'seated';
    this.workCat = this.target ? this.target.cat : null;
    this.inPlace = !!(this.target && (this.target.inPlace || this.target.cat === 'other'));
  }

  /**
   * 끝난 뒤 퇴장 전 보고(표현 갈고리 ctx.reportSpot — 폴리 스튜디오): 팀장 곁으로 가서 dur 초 서류를 건넨 뒤 퇴장.
   * 아직 보고 중이면 true(퇴장 미룸). 갈고리가 없거나 보고할 데가 없으면 false(바로 퇴장)
   */
  _reportStep(ctx) {
    if (this._reported || !ctx.reportSpot) return false;
    const now = ctx.now;
    if (!this.report) {
      const r = ctx.reportSpot(this);
      if (!r) { this._reported = true; return false; }
      this.report = { spot: r.spot, dur: r.dur, lead: r.lead, slot: r.slot, until: null, giveUp: now + r.maxWalk };
      ctx.releaseStation(this);
      this._goTo({ key: 'report', type: 'report', spot: r.spot, cat: null, toolId: null }, ctx);
    }
    const R = this.report, there = (this.state === 'seated' || this.state === 'work') && this.target && this.target.type === 'report';
    if (there && R.until == null) { R.until = now + R.dur; ctx.onReport && ctx.onReport(this, R); }
    if ((R.until != null && now >= R.until) || (R.until == null && now > R.giveUp) || (ctx.reportOk && !ctx.reportOk(this, R))) {
      this._reported = true; this.report = null;
      return false;
    }
    return true;
  }

  _startLeave(ctx) {
    const ts = ctx.ts || 1;
    ctx.releaseStation(this);
    const door = ctx.room.door;
    const a = (this.state === 'seated' || this.state === 'work') && this.target && this.target.type === 'desk' ? this.seat : { x: this.pos.x, z: this.pos.z };
    this.state = 'leave';
    this.workCat = null;
    const inLounge = this.target && this.target.type === 'visit' && !this._visitInRoom; // 라운지에서 끝나면 방 문 밖까지 돌아와 사라짐(연구소 방문은 방 안)
    this.target = { key: 'leave', type: 'door', spot: door, cat: null, toolId: null };
    this._goal = null;
    if (ts >= 16) { this.path = null; this.vanishT0 = ctx.now; return; }
    this.path = joinPath(inLounge ? loungePath(this._loungeNav, this.pos, door.out) : [...pathBetween(a, door, ctx.room), door.out]);
    this.pi = 1;
  }

  /**
   * 걷는 길 다시(장애물이 바뀌어 남은 길이 가구·벽을 지날 때 — 복셀 연구소 기자재·책상 열 변화). 목적지는 그대로, 지금 자리에서 출발.
   * 걷기('walk') = 목표를 비워 다음 프레임 _goTo, 퇴장('leave', 방 안) = 문까지 길만 새로. 반환 = 바꿨는지
   */
  replan(room) {
    if (!this.path || !room) return false;
    if (this.state === 'walk') { this.target = null; this.path = null; return true; }
    if (this.state === 'leave' && room.door && !(this.target && this.target.type === 'visit')) {
      const door = room.door;
      this.path = joinPath([...pathBetween({ x: this.pos.x, z: this.pos.z }, door, room), door.out]);
      this.pi = 1;
      return true;
    }
    return false;
  }

  _move(ctx) {
    const { now, dt } = ctx;
    const ts = ctx.ts || 1;
    if (this.state === 'blink') {
      if (now >= this.blinkEnd) this._arrive(this.blinkTo, now);
      return;
    }
    const moving = this.state === 'walk' || this.state === 'leave' || (this.state === 'enter' && (this.appearT0 == null || now - this.appearT0 >= APPEAR * 0.6));
    if (!moving || !this.path) {
      if (this.state === 'enter' && !this.path && (this.appearT0 == null || now - this.appearT0 >= APPEAR)) { this.state = 'seated'; this.target = null; }
      return;
    }
    if (this.yieldUntil && now < this.yieldUntil && this.state !== 'enter') { // 바퀴 로봇에게 길 비켜 주기(crowd-core botYield): 제자리에 서서 다리를 모음
      const tg = Math.round(this.phase / PI) * PI, st = dt * 8;
      this.phase += Math.max(-st, Math.min(st, tg - this.phase));
      return;
    }
    const wk = this.walkK > 0 ? this.walkK : 1; // 지친 직원은 조금 느리게(vx-heat-core TiredBook 이 채움)
    let step = WALK_SPEED * clamp(ts, 1, 6) * dt * wk;
    this.phase += dt * WALK_SPEED * clamp(ts, 1, 6) * 2.4 * wk;
    while (step > 0 && this.pi < this.path.length) {
      const q = this.path[this.pi];
      const dx = q.x - this.pos.x, dz = q.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      // 밀어내기(crowd-core separate)로 길에서 비켜난 사람은 꺾이는 점 가까이서 다음 조각으로(모서리를 조금 질러 감)
      if (this.nudged && d < 0.45 && this.pi < this.path.length - 1) { this.pi++; this.nudged = false; continue; }
      if (d <= step) { this.pos.x = q.x; this.pos.z = q.z; step -= d; this.pi++; this.nudged = false; }
      else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; step = 0; }
    }
    if (this.pi >= this.path.length) {
      if (this.state === 'leave') { if (this.vanishT0 == null) this.vanishT0 = now; this.path = null; return; }
      const b = this.target && (this._goal || (this.target.type === 'desk' ? this.seat : this.target.spot));
      if (b) this._arrive(b, now); else { this.state = 'seated'; this.path = null; }
    }
  }

  /** 이사 보간: 방이 (dx, dz) 옮겨 갈 때 같이(지금 자리·걷는 길·도착 자리). 자리·시설 점은 방과 함께 옮겨짐 */
  shiftBy(dx, dz) {
    this.pos.x += dx; this.pos.z += dz;
    if (this.path) for (const p of this.path) { p.x += dx; p.z += dz; }
    if (this._goal && this._goal !== this.seat && !(this.target && this._goal === this.target.spot)) { this._goal.x += dx; this._goal.z += dz; }
    if (this.blinkTo && this.blinkTo !== this.seat && !(this.target && this.blinkTo === this.target.spot)) { this.blinkTo.x += dx; this.blinkTo.z += dz; }
  }

  /** 크기(등장 0→1, 소멸 1→0) */
  scale(now) {
    let k = 1;
    if (this.appearT0 != null) { const a = (now - this.appearT0) / APPEAR; if (a < 1) k = Math.max(0.001, easeOutBack(Math.max(0, a))); else this.appearT0 = null; }
    if (this.vanishT0 != null) k *= Math.max(0.001, 1 - (now - this.vanishT0) / VANISH);
    if (this.state === 'blink') { const u = (now - this.blinkT0) / 0.15; k *= Math.max(0.05, Math.abs(1 - 2 * u)); }
    return k;
  }

  /** 카메라가 볼 점(머리 쪽) — 스탠딩 데스크라 늘 선 키 */
  headY() { return 1.55 + (this.headExtra || 0); } // 키·머리 장식 보정(외형이 정해지면 office _look 이 채움)
  /** 자기 책상 앞에 서 있나(홀로그램 모니터를 펼칠 자리) */
  /** 가는 자리(걷는 중이면 도착할 자리, 아니면 지금 자리): 목표가 책상이면 자기 좌석, 그 밖(작업대·라운지·감독)은 그 자리, 목표 없음·등장 중·퇴장 중이면 좌석 → 없으면 지금 위치 */
  goalSpot() { if (this.state === 'leave' || this.state === 'gone') return this.seat || this.pos; /* 퇴장: 문으로 가는 걸음은 구도를 넓히지 않음(자리에서 사라지는 것으로) */ const t = this.target; const b = t ? (t.type === 'desk' ? this.seat : t.spot) : this.seat; return b || this.pos; }
  atDesk() { return (this.state === 'seated' || this.state === 'work') && !!this.target && this.target.type === 'desk'; }
}

/** 이어 붙인 길: 점 복사(방 객체의 점을 공유하지 않게 — 이사 보간 shiftBy) · 겹친 점 빼기 */
function joinPath(pts) {
  const r = [];
  for (const p of pts) { const l = r[r.length - 1]; if (!l || Math.abs(l.x - p.x) > 1e-9 || Math.abs(l.z - p.z) > 1e-9) r.push({ x: p.x, z: p.z }); }
  return r;
}

const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

/** 팀장 lead 와 같은 방에서 자율 루프 팀원 책상(seat.kind 'op')에 있는 일하는 팀원들(out 재사용)
 *  항목 = {x, z(지금 위치), lx, lz(그 책상의 방 지역 좌표, 책상 앞 통로 감독 자리)}, 캐릭터마다 객체 하나를 다시 씀 */
export function crewSpots(chars, lead, out = []) {
  out.length = 0;
  for (const c of chars) {
    if (c === lead || c.room !== lead.room || !c.seat || c.seat.kind !== 'op') continue;
    if (c.state === 'gone' || c.state === 'leave' || c.endAt != null) continue;
    const e = c._crewE || (c._crewE = {});
    e.x = c.pos.x; e.z = c.pos.z;
    const at = c.atDesk(); // 자리를 비웠으면(시설로 걸어감) 책상 앞에 서도 빈 책상 — 책상 좌표를 주지 않아 예전 자리(팀장 책상 곁)에서 가리킴
    e.lx = at ? c.seat.deskLX : undefined; e.lz = at ? c.seat.deskLZ : undefined; e.at = at;
    out.push(e);
  }
  return out;
}
