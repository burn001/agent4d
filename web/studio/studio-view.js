// Poly Studio(Animals) 3D 렌더러 — 표현 id 'studio'. .
// 복셀 오피스(VoxelView)를 그대로 이어받고 **캐릭터만** 동물 마을 캐릭터(critter-core: 종 25 × 털색 × 옷 × 장신구, 종마다 몸 비율·걸음새)로 바꾼다.
//   사무실·가구·홀로그램 모니터·기계·로봇·말풍선·과열 김·상태 머신·길찾기·자리 예약은 손대지 않음(사용자: "배경은 오피스 유지, 캐릭터만 바꾸는 것").
//   갈고리: office.js _drawChar(ch, look, fx, L, G, far) → StudioCrowd(인스턴스 묶음, 툰·외곽선·얼굴 아틀라스)에 채움
//           _drawDynamic 을 감싸 crowd.begin()/end() · pick 은 캐릭터 캡슐 광선 판정을 먼저(상자 묶음에 사람이 없으므로)
//   동작: studio-act-core studioAct(ch, t, 속력, 배율, 기분) → Animator(motion-core) → solve(rig-core, 배율 STUDIO_SCALE) — 같은 노드 = 같은 동물(id 해시)
// 키: 눈높이(1인칭 시점 = ch.headY)·꼭대기(말풍선·감정 아이콘)를 동물마다 잼 · effort 옷(critterWithEffort)
// 가구·조명: 키 작은 동물은 책상 앞 발판(stoolOf) · 따뜻한 조명
// 삶: studio-life-core Life(기분·수다·박수·토닥·콧노래) → 몸짓·표정·몸 돌리기·감정 아이콘(스프라이트)
// 직원 고르기(cast-pref): 'people' 이면 동물 대신 사람 직원(people.js — Kenney Mini Characters, 같은 studioAct → personPlan)
//        다크 테마 탁상 조명(studio-lamps.js — 켜진 갓·빛 웅덩이 + 가까운 스탠드 몇 개에만 진짜 빛)
import * as THREE from 'three';
import { VoxelView } from '../voxel/office.js';
import { t as _t } from '../i18n.mjs';
import { solve } from './rig-core.mjs';
import { Animator } from './motion-core.mjs';
import { Face, exprOf } from './face-core.mjs';
import { StudioCrowd } from './studio-crowd.js';
import { critterOf, critterWithEffort } from './critter-core.mjs';
import { studioAct, lodOf, rayCapsule, critterMarks, stoolOf, STUDIO_SCALE } from './studio-act-core.mjs';
import { Life, EMOTES, turnToward } from './studio-life-core.mjs';
import { DESK_TOP } from '../voxel/props.js';
import { bodyRadius } from './studio-act-core.mjs';
import { Outings } from './studio-outing-core.mjs';
import { speciesOf } from './critter-core.mjs';
import { StudioPeople } from './people.js';
import { personOf, personPlan, typing, PERSON_H, MODEL_H, MODEL_SHOULDER, MODEL_EYE, MODEL_TOP } from './people-core.mjs';
import { studioCast, onStudioCast } from './cast-pref.mjs';
import { studioShadows, onStudioShadows } from './shadow-pref.mjs'; // 그림자(기본 켬)
import { SHADOW_MAP, SUN, fitShadow } from './shadow-core.mjs';
import { StudioLamps } from './studio-lamps.js';
import { lampSpot, LAMP_HEX } from './lamp-core.mjs';
import { roomFrame, endXf } from '../voxel/props.js';
import { toWorld } from '../voxel/xf.mjs';

const GREY = new THREE.Color(0x9aa0a8), HEAT = new THREE.Color(0xff6a3d);
const STOOL = new THREE.Color(0xc89a6a), STOOL_TOP = new THREE.Color(0xe0b88a), STOOL_DARK = new THREE.Color(0x8a6444);
const _ray = { o: [0, 0, 0], d: [0, 0, 0] };
const WALKING = new Set(['walk', 'leave', 'enter']);
const EMOTE_CAP = 32;
const PERSON_SCALE = PERSON_H / MODEL_H;
const LAMP_C = new THREE.Color(LAMP_HEX), LAMP_OFF = new THREE.Color(0xe9e2d4), LAMP_METAL = new THREE.Color(0x3a3d45);

/** 감정 아이콘 텍스처(흰 말풍선 원 + 기호, 테마와 무관하게 읽히게) */
function emoteTexture(name) {
  const S = 96, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.strokeStyle = '#2a2230'; g.lineWidth = 5;
  g.beginPath(); g.arc(S / 2, S / 2 - 4, S * 0.36, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(S * 0.42, S * 0.8); g.lineTo(S * 0.5, S * 0.94); g.lineTo(S * 0.58, S * 0.8); g.closePath(); g.fill(); // 꼬리
  const cx = S / 2, cy = S / 2 - 4;
  const C = { note: '#e0567a', bang: '#e8862a', ask: '#3f72d8', dots: '#6a6474', heart: '#e94f6a', drop: '#3f9ad8' }[name] || '#2a2230';
  g.fillStyle = C; g.strokeStyle = C;
  if (name === 'heart') {
    g.beginPath(); g.moveTo(cx, cy + 16); g.bezierCurveTo(cx - 30, cy - 4, cx - 14, cy - 26, cx, cy - 10); g.bezierCurveTo(cx + 14, cy - 26, cx + 30, cy - 4, cx, cy + 16); g.fill();
  } else if (name === 'drop') {
    g.beginPath(); g.moveTo(cx, cy - 22); g.bezierCurveTo(cx + 18, cy, cx + 16, cy + 18, cx, cy + 18); g.bezierCurveTo(cx - 16, cy + 18, cx - 18, cy, cx, cy - 22); g.fill();
  } else if (name === 'dots') {
    for (const dx of [-16, 0, 16]) { g.beginPath(); g.arc(cx + dx, cy + 4, 5.5, 0, Math.PI * 2); g.fill(); }
  } else {
    g.font = 'bold 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name === 'note' ? '♪' : name === 'bang' ? '!' : '?', cx, cy + 2);
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class StudioView extends VoxelView {
  static modeId = 'studio';
  static modeLabel = _t('scene.mode.studio');
  static family = 'voxel';

  constructor(container, labelContainer, opts = {}) {
    super(container, labelContainer, { ...opts, shadows: true }); // 그림자 배선은 늘, 켬/끔은 해의 castShadow 로
    this.crowd = new StudioCrowd(this.scene, { cap: 128 });
    this.crowd.setShadows(true);
    this._crit = new Map(); // ch.id → { base, C, eff, an, face, W, mk, stool, stK, lift, dyaw, lx, lz, lt, seen }
    this._drawn = [];       // 이번 프레임에 그린 사람(고르기용) {id, x, y, z, h, r}
    this._gcAt = 0;
    this.life = new Life(); this._dir = null; this._lifeIn = [];
    // 감정 아이콘 스프라이트(아이콘마다 재질 하나, 스프라이트는 돌려 씀)
    this._emoMat = Object.fromEntries(EMOTES.map((n) => [n, new THREE.SpriteMaterial({ map: emoteTexture(n), transparent: true, depthWrite: false, fog: false })]));
    this._emo = [];
    this._emoGroup = new THREE.Group(); this._emoGroup.name = 'studio-emotes'; this.scene.add(this._emoGroup);
    for (let i = 0; i < EMOTE_CAP; i++) { const s = new THREE.Sprite(this._emoMat.note); s.visible = false; s.renderOrder = 5; this._emoGroup.add(s); this._emo.push(s); }
    this._emoN = 0;
    // 책상을 떠나는 이유(도구 자리·지시·보고·대기 습관) — character-core 갈고리로 넘김(복셀 오피스엔 없음)
    const chars = this.chars, ctx = this._ctx;
    this.outings = new Outings({ chars: () => chars.values(), get: (id) => chars.get(id), species: (id) => speciesOf(id), ts: () => ctx.ts || 1 });
    const O = this.outings;
    Object.assign(ctx, {
      walkCat: (ch, tool, now) => O.walkCat(ch, tool, now),
      stayAt: (ch, now) => O.stayAt(ch, now),
      outing: (ch, now) => O.outing(ch, now),
      reportSpot: (ch) => O.reportSpot(ch),
      onReport: (ch, R) => O.onReport(ch, R, ctx.now),
      reportOk: (ch, R) => O.reportOk(ch, R),
    });
    // 사람 직원·탁상 조명
    this.people = new StudioPeople(this.scene);
    this.people.setShadows(true);
    this._ppl = new Map(); // ch.id → { model, mk, stool, stK, lift, dyaw, lx, lz, lt, seen, seed }
    this.cast = studioCast();
    this._offCast = onStudioCast((c) => { this.cast = c; this._crit.clear(); this._ppl.clear(); if (this.people) this.people.hideAll(); });
    this.lamps = new StudioLamps(this.scene);
    this.lamps.setDark(!(this.tokens && this.tokens.isLight));
    // 그림자: 해(DirectionalLight) 하나만. 끄면 그림자 패스가 아예 돌지 않는다(비용 0)
    this.dir.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP); this.dir.shadow.bias = -0.0004;
    this.dir.castShadow = studioShadows();
    this._offShadow = onStudioShadows((on) => { this.dir.castShadow = on; });
  }

  /** 그림자 범위를 카메라가 보는 바닥에 맞춤(매 프레임, 계산만) */
  _frameHook(now, dt) {
    super._frameHook(now, dt);
    const b = this.layout && this.layout.bounds; if (!this.dir.castShadow || !b) return;
    const p = this.camera.position, e = this.camera.getWorldDirection(this._shV || (this._shV = new THREE.Vector3()));
    const f = fitShadow([p.x, p.y, p.z], [e.x, e.y, e.z], b), s = this.dir.shadow, c = s.camera;
    this.dir.target.position.set(f.x, f.y, f.z); this.dir.position.set(f.x + SUN[0] * 2, f.y + SUN[1] * 2, f.z + SUN[2] * 2);
    if (this._shR !== f.R || c.right !== f.R) { this._shR = f.R; c.left = -f.R; c.right = f.R; c.top = f.R; c.bottom = -f.R; c.near = 1; c.far = 130 + f.R * 2; c.updateProjectionMatrix(); s.normalBias = f.normalBias; }
  }

  /** 지금 사람 직원으로 그리는가(모델을 다 받기 전·실패 시엔 동물) */
  _usePeople() { return this.cast === 'people' && this.people && this.people.ready; }
  /** 캐릭터 상태(동물 또는 사람) — 키 표지 mk·발판 lift 를 같은 이름으로 가짐 */
  _entry(ch) { return this._usePeople() ? this._personOf(ch) : this._critOf(ch); }

  _personOf(ch) {
    let c = this._ppl.get(ch.id);
    if (!c) {
      const sc = PERSON_SCALE;
      c = { model: personOf(ch.hash >>> 0, !!ch.lead), mk: { eye: MODEL_EYE * sc, top: MODEL_TOP * sc }, stool: stoolOf(MODEL_SHOULDER * sc, DESK_TOP), stK: 0, lift: 0,
        dyaw: ch.yaw || 0, lx: ch.pos.x, lz: ch.pos.z, lt: -1, seen: 0, seed: ((ch.hash >>> 0) % 997) / 997 };
      this._ppl.set(ch.id, c);
      ch.bodyR = 0.4; // 겹침 막기 — 큰 머리 반 폭
    }
    return c;
  }

  /** 조명: 같은 낮·밤 틀에서 조금 따뜻하게(나무·털색이 포근하게) */
  applyTheme() {
    super.applyTheme();
    const L = this.tokens && this.tokens.isLight;
    if (this.hemi) { this.hemi.color.set(L ? 0xfff3e2 : 0xd2ccf2); this.hemi.groundColor.set(L ? 0xcdbfa8 : 0x231c2c); }
    if (this.dir) { this.dir.color.set(L ? 0xffe8c8 : 0xffd9b0); this.dir.intensity = L ? 1.65 : 1.3; }
    if (this.lamps) this.lamps.setDark(!L); // 탁상 조명은 다크 테마에서만
    if (!L && this.hemi) this.hemi.intensity *= 0.82; // 밤 사무실을 조금 어둡게 — 스탠드 빛이 읽히게
  }

  _critOf(ch) {
    let c = this._crit.get(ch.id);
    if (!c) {
      const C = critterOf(ch.id, ch.lead ? 'lead' : 'staff');
      const an = new Animator(C.skel, C.seed);
      const W0 = {};
      solve(C.skel, an.update(0, { loco: 'idle', speed: 0, gesture: null, mood: { v: 0, e: 0.8 }, look: [0, 0], turnRate: 0 }), W0, { x: 0, z: 0, yaw: 0, y: 0, scale: STUDIO_SCALE });
      c = { base: C, C, eff: 0, an: new Animator(C.skel, C.seed), face: new Face(C.seed), W: {}, W0, mk: critterMarks(C.skel, W0, C.pieces, STUDIO_SCALE),
        stool: stoolOf(W0.upperArmL.p[1], DESK_TOP), stK: 0, lift: 0, dyaw: ch.yaw || 0, lx: ch.pos.x, lz: ch.pos.z, lt: -1, seen: 0 };
      this._crit.set(ch.id, c);
      ch.bodyR = bodyRadius(C.skel); // 겹침 막기(crowd-core separate)가 동물 몸집으로 간격을 잼
    }
    return c;
  }

  /** effort 옷: 단계가 바뀔 때만 갈아입힘(뼈대·동작은 그대로) */
  _dress(c, ch, now) {
    const es = this._effState(ch.id, now);
    const lv = es && es.level ? es.level : 0;
    if (lv === c.eff) return;
    c.eff = lv; c.C = critterWithEffort(c.base, lv);
    c.mk = critterMarks(c.C.skel, c.W0, c.C.pieces, STUDIO_SCALE);
  }

  /** 눈높이 = 동물 눈(발판) — 1인칭 시점(pov.js)·시선 점이 ch.headY 를 씀 */
  _look(ch) {
    const L = super._look(ch);
    const c = this._entry(ch);
    ch.headExtra = c.mk.eye + c.lift - 1.55;
    return L;
  }

  /** 말풍선 높이 = 귀·머리 장식 꼭대기 위(토끼 귀가 말풍선을 뚫지 않게) */
  _posOf(id) {
    const p = super._posOf(id);
    const ch = p && this.chars.get(id), c = ch && (this._usePeople() ? this._ppl : this._crit).get(id);
    if (c && ch.placed && ch.state !== 'gone') p.y = Math.max(this._floorY(ch) + c.lift + c.mk.top + 0.42, this.holo.monTop(ch) + 0.35);
    return p;
  }

  _lifeList() {
    const a = this._lifeIn; a.length = 0;
    for (const ch of this.chars.values()) {
      if (!ch.placed || ch.state === 'gone' || ch.offstage) continue;
      const tt = ch.target && ch.target.type;
      const busy = (ch.state === 'work' && ch.workCat) || tt === 'errand' || tt === 'oversee' || tt === 'out' || tt === 'report' || ch._ackUntil > this._now || (ch.gesture && ch.gesture.until > this._now) || ch.flinchUntil > this._now;
      const n = this.nodes.get(ch.id);
      a.push({ id: ch.id, x: ch.pos.x, z: ch.pos.z, room: ch.room ? ch.room.id : '', mode: WALKING.has(ch.state) ? 'walk' : busy ? 'busy' : 'idle',
        coffee: tt === 'break', lead: !!ch.lead, errUntil: ch.errUntil || 0, hash: ch.hash >>> 0,
        ended: n && n.status === 'done' ? 'ok' : n && n.status === 'error' ? 'error' : null });
    }
    return a;
  }

  _drawDynamic(now, dt) {
    this._now = now;
    this._dir = this.life.step(this._lifeList(), now);
    this.crowd.begin(); this._drawn.length = 0; this._emoN = 0;
    this.people.begin(); this.lamps.begin();
    super._drawDynamic(now, dt);
    this.crowd.end();
    this.people.end(now);
    this.lamps.end(this.camera.position, Math.min(0.1, Math.max(0, now - (this._lampAt ?? now)))); this._lampAt = now;
    for (let i = this._emoN; i < EMOTE_CAP; i++) this._emo[i].visible = false;
    if (now - this._gcAt > 5) { // 떠난 사람 정리
      this._gcAt = now;
      for (const [id, c] of this._crit) if (now - c.seen > 10 && !this.chars.has(id)) this._crit.delete(id);
      for (const [id, c] of this._ppl) if (now - c.seen > 10 && !this.chars.has(id)) this._ppl.delete(id);
    }
  }

  _drawChar(ch, look, fx, L, G, far) {
    const k = ch.scale(fx.now);
    if (k <= 0.002) return;
    if (this._usePeople()) return this._drawPerson(ch, fx, L, G, far, k);
    const c = this._critOf(ch), now = fx.now;
    this._dress(c, ch, now);
    const dtc = c.lt < 0 ? 0 : Math.min(0.1, Math.max(0, now - c.lt));
    const spd = dtc > 0 ? Math.hypot(ch.pos.x - c.lx, ch.pos.z - c.lz) / dtc : 0;
    c.lx = ch.pos.x; c.lz = ch.pos.z; c.lt = now; c.seen = now;
    const d = this._dir && this._dir.get(ch.id);
    const act = studioAct(ch, fx.t, spd, STUDIO_SCALE, d ? d.mood : 0);
    const walking = WALKING.has(ch.state);
    const tt = ch.target && ch.target.type, outing = tt === 'out' || tt === 'report' || tt === 'station' || ch._ackUntil > now;
    if (d && !walking && d.gesture !== undefined && !outing) act.gesture = d.gesture;
    if (d && d.recent && act.expr.recent !== 'fail') act.expr.recent = d.recent;
    // 몸 방향: 걸을 땐 상태 머신 그대로, 서 있을 땐 수다·박수 상대 쪽으로 천천히(그리기만)
    const ft = ch._faceTo && ch._faceTo.until > now ? ch._faceTo : null; // 지시·보고·놀러 온 동료 쪽으로
    const fp = ft || (!walking && d && d.face) || null;
    const goal = !walking && fp ? Math.atan2(fp.x - ch.pos.x, fp.z - ch.pos.z) : (ch.yaw || 0);
    c.dyaw = walking || c.lt < 0 ? (ch.yaw || 0) : turnToward(c.dyaw, goal, 5, dtc);
    // 발판: 책상 앞에 서 있을 때만(올라서고 내려옴 0.25초)
    const onDesk = c.stool > 0 && ch.atDesk() && !walking && !fp;
    c.stK = Math.max(0, Math.min(1, c.stK + (onDesk ? 1 : -1) * dtc / 0.25));
    c.lift = c.stool * c.stK * k;
    const P = c.an.update(dtc, { loco: act.loco, speed: act.speed, gesture: act.gesture, mood: { v: act.expr.v, e: act.expr.e }, look: [0, 0], turnRate: 0 });
    const y0 = this._floorY(ch) || 0, y = y0 + c.lift, sc = STUDIO_SCALE * k;
    solve(c.C.skel, P, c.W, { x: ch.pos.x, z: ch.pos.z, yaw: c.dyaw, y, scale: sc });
    if (c.stK > 0.02 && !far) this._stool(L, ch, y0, c.stool * c.stK * k, c.dyaw);
    const cp = this.camera.position;
    const lod = lodOf(Math.hypot(ch.pos.x - cp.x, cp.y - y, ch.pos.z - cp.z), far);
    // 색 섞기: 실패(빨강) · 떠남(회색) · 과열(주황) — 복셀 옷 물듦과 같은 신호
    let tint = null, tintK = 0;
    if (act.expr.recent === 'fail' && fx.error) { tint = fx.error; tintK = 0.35; }
    else if (ch.state === 'leave' || ch.vanishT0 != null) { tint = GREY; tintK = 0.3; }
    else if (ch._heat && ch._heat.on && ch._heat.stage >= 1) { tint = HEAT; tintK = Math.min(0.4, 0.1 * ch._heat.stage); }
    const expr = lod === 'far' ? null : c.face.update(fx.t, exprOf(act.expr), !!(d && d.talk));
    this.crowd.add(c.C, c.W, { lod, scale: sc, face: expr, props: P.props, hair: P.dyn.hair, tint, tintK });
    const H = c.C.skel.H * sc;
    this._drawn.push({ id: ch.id, x: ch.pos.x, y, z: ch.pos.z, h: H, r: Math.max(0.28, c.C.skel.dims.headW * 0.5 * sc) });
    if (d && d.emote && lod !== 'far' && ch.id !== this.povId) this._emote(d.emote, ch.pos.x, y + c.mk.top * k + 0.3 + 0.04 * Math.sin(now * 5), ch.pos.z);
    if (fx.focus || fx.hover) { // 초점·가리킴: 발밑 얇은 고리(종류 색)
      const col = fx.catColor || fx.skill, r = 0.55 * Math.max(1, H / 1.6);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; G.box(ch.pos.x + Math.sin(a) * r, y0 + 0.02, ch.pos.z + Math.cos(a) * r, 0.32 * r, 0.02, 0.06, col, a + Math.PI / 2, ch.id); }
    }
  }

  /** 사람 직원 한 명 — 동물과 같은 동작 고르기(studioAct·Life) → personPlan → people.draw */
  _drawPerson(ch, fx, L, G, far, k) {
    const c = this._personOf(ch), now = fx.now;
    const dtc = c.lt < 0 ? 0 : Math.min(0.1, Math.max(0, now - c.lt));
    const spd = dtc > 0 ? Math.hypot(ch.pos.x - c.lx, ch.pos.z - c.lz) / dtc : 0;
    c.lx = ch.pos.x; c.lz = ch.pos.z; c.lt = now; c.seen = now;
    const d = this._dir && this._dir.get(ch.id);
    const act = studioAct(ch, fx.t, spd, 1, d ? d.mood : 0);
    const walking = WALKING.has(ch.state);
    const tt = ch.target && ch.target.type, outing = tt === 'out' || tt === 'report' || tt === 'station' || ch._ackUntil > now;
    if (d && !walking && d.gesture !== undefined && !outing) act.gesture = d.gesture;
    if (d && d.recent && act.expr.recent !== 'fail') act.expr.recent = d.recent;
    const ft = ch._faceTo && ch._faceTo.until > now ? ch._faceTo : null;
    const fp = ft || (!walking && d && d.face) || null;
    const goal = !walking && fp ? Math.atan2(fp.x - ch.pos.x, fp.z - ch.pos.z) : (ch.yaw || 0);
    c.dyaw = walking || c.lt < 0 ? (ch.yaw || 0) : turnToward(c.dyaw, goal, 5, dtc);
    const onDesk = c.stool > 0 && ch.atDesk() && !walking && !fp && (typing(act.gesture) || ch.state === 'work' || ch.state === 'seated');
    c.stK = Math.max(0, Math.min(1, c.stK + (onDesk ? 1 : -1) * dtc / 0.25));
    c.lift = c.stool * c.stK * k;
    const y0 = this._floorY(ch) || 0, y = y0 + c.lift, sc = PERSON_SCALE * k;
    if (c.stK > 0.02 && !far) this._stool(L, ch, y0, c.stool * c.stK * k, c.dyaw);
    let tint = null, tintK = 0;
    if (act.expr.recent === 'fail' && fx.error) { tint = fx.error; tintK = 0.35; }
    else if (ch.state === 'leave' || ch.vanishT0 != null) { tint = GREY; tintK = 0.3; }
    else if (ch._heat && ch._heat.on && ch._heat.stage >= 1) { tint = HEAT; tintK = Math.min(0.4, 0.1 * ch._heat.stage); }
    this.people.draw(ch.id, c.model, { x: ch.pos.x, y, z: ch.pos.z, yaw: c.dyaw, scale: sc, plan: personPlan(act, 1), dt: dtc, t: fx.t, seed: c.seed, tint, tintK, now });
    const H = PERSON_H * k;
    this._drawn.push({ id: ch.id, x: ch.pos.x, y, z: ch.pos.z, h: H, r: 0.4 * k });
    if (d && d.emote && !far && ch.id !== this.povId) this._emote(d.emote, ch.pos.x, y + c.mk.top * k + 0.3 + 0.04 * Math.sin(now * 5), ch.pos.z);
    if (fx.focus || fx.hover) {
      const col = fx.catColor || fx.skill, r = 0.55 * Math.max(1, H / 1.6);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; G.box(ch.pos.x + Math.sin(a) * r, y0 + 0.02, ch.pos.z + Math.cos(a) * r, 0.32 * r, 0.02, 0.06, col, a + Math.PI / 2, ch.id); }
    }
  }

  /** 탁상 스탠드(직원 책상 + 팀장 책상) — 상자 묶음으로 몸체, 다크 테마에서 켜진 갓·빛 웅덩이·진짜 빛(lamps) */
  _drawRoomDesks(r0, B, now) {
    super._drawRoomDesks(r0, B, now);
    if (this._farAll) return;
    const r = roomFrame(r0, B), dark = this.lamps.dark, xf = r0.xf && r0.local ? r0.xf : null;
    const one = (id, ch, x, z, hw, key) => {
      const es = this._effState(id, now);
      const on = !!ch && ch.state !== 'gone' && ch.state !== 'leave';
      if (es && es.level >= 3) { // effort 스탠드가 이미 있음(— 오른쪽 뒤, 갓은 이미 켜짐): 진짜 빛만 그 자리에
        if (dark && on) { const bu = -(hw - 0.18) + 0.07, w = toWorld(xf, x + bu, z + 0.15), pw = toWorld(xf, x + bu + 0.1, z + 0.01); this.lamps.add(key, w.x, DESK_TOP + 0.41, w.z, pw.x, DESK_TOP + 0.004, pw.z, 0, 1); }
        return;
      }
      const S = lampSpot(hw), Lb = B.lit, Gb = B.glow;
      // 직원은 +z 를 봄: 왼쪽 축 = +x, 앞 = +z (vx-effort-core leftAxis(0, 1))
      const px = x + S.pole.u, pz = z + S.pole.v, top = DESK_TOP;
      Lb.box(px, top + 0.012, pz, 0.14, 0.024, 0.12, LAMP_METAL, 0, id);           // 받침
      Lb.box(px, top + 0.22, pz, 0.03, 0.4, 0.03, LAMP_METAL, 0, id);              // 기둥
      const sx = x + S.shade.u, sz = z + S.shade.v, sy = top + S.shade.y;
      Lb.box((px + sx) / 2, top + 0.42, (pz + sz) / 2, Math.abs(px - sx) + 0.03, 0.025, 0.03 + Math.abs(pz - sz), LAMP_METAL, 0, id); // 팔
      Lb.box(sx, sy + 0.035, sz, 0.17, 0.06, 0.13, LAMP_OFF, 0, id); // 갓
      if (dark && on) {
        Gb.box(sx, sy - 0.002, sz, 0.13, 0.012, 0.09, LAMP_C, 0, id);              // 켜진 전구(갓 밑)
        const w = toWorld(xf, sx, sz), pw = toWorld(xf, x + S.pool.u, z + S.pool.v);
        this.lamps.add(key, w.x, sy, w.z, pw.x, top + 0.004, pw.z, S.pool.r, 1);
      }
    };
    if (r.leadDesk && dark) { // 팀장 책상엔 정적 스탠드가 이미 있음(props.js) — 갓 밑 전구만 켜고 빛을 줌
      const id = r0.ownerId, ch = this.chars.get(id), es = this._effState(id, now);
      if (ch && ch.state !== 'gone' && ch.state !== 'leave') {
        const bx = r.leadDesk.x + 0.67, bz = r.leadDesk.z - 0.15, by = DESK_TOP + 0.37;
        if (!(es && es.level >= 3)) B.glow.box(bx, by, bz, 0.12, 0.012, 0.08, LAMP_C, 0, id); // effort 스탠드면 이미 켜짐
        const w = toWorld(xf, bx, bz), pw = toWorld(xf, bx - 0.25, bz - 0.05);
        this.lamps.add(r0.id + ':lead', w.x, by, w.z, pw.x, DESK_TOP + 0.004, pw.z, 0.4, 1);
      }
    }
    for (const d of r.desks) if (d.occupant) one(d.occupant, this.chars.get(d.occupant), d.x, d.z, d.aux ? 0.55 : 0.65, r0.id + ':' + d.x + ',' + d.z);
    endXf(B);
  }

  /** 나무 발판(칸마다 한 단 — 앞쪽 단이 낮은 계단꼴) */
  _stool(L, ch, y0, h, yaw) {
    const steps = Math.max(1, Math.round(h / 0.14)), sh = h / steps, w = 0.56;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let i = 0; i < steps; i++) {
      const top = y0 + sh * (steps - i), dep = 0.46 - i * 0.12, off = -i * 0.06; // 뒤 단이 가장 높고 앞으로 갈수록 낮게
      L.box(ch.pos.x + fx * off, y0 + (top - y0) / 2, ch.pos.z + fz * off, w, top - y0 - 0.025, dep, i === 0 ? STOOL : STOOL_DARK, yaw, ch.id);
      L.box(ch.pos.x + fx * off, top - 0.0125, ch.pos.z + fz * off, w + 0.02, 0.025, dep + 0.02, STOOL_TOP, yaw, ch.id);
    }
  }

  _emote(name, x, y, z) {
    if (this._emoN >= EMOTE_CAP) return;
    const s = this._emo[this._emoN++];
    s.material = this._emoMat[name] || this._emoMat.note;
    s.position.set(x, y, z); s.scale.set(0.46, 0.46, 1); s.visible = true;
  }

  pick(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const R = this.raycaster.ray;
    _ray.o[0] = R.origin.x; _ray.o[1] = R.origin.y; _ray.o[2] = R.origin.z; _ray.d[0] = R.direction.x; _ray.d[1] = R.direction.y; _ray.d[2] = R.direction.z;
    let best = null, bs = Infinity;
    for (const p of this._drawn) {
      if (!this.vis.has(p.id) || this._isDim(p.id) || this._isOut(p.id)) continue;
      const s = rayCapsule(_ray.o, _ray.d, p.x, p.y, p.z, p.h, p.r);
      if (s >= 0 && s < bs) { bs = s; best = p.id; }
    }
    return best || super.pick(clientX, clientY);
  }

  dispose() {
    if (this._disposed) return;
    if (this.crowd) { this.crowd.dispose(); this.crowd = null; }
    if (this._offCast) { this._offCast(); this._offCast = null; }
    if (this._offShadow) { this._offShadow(); this._offShadow = null; }
    if (this.people) { this.people.dispose(); this.people = null; }
    if (this.lamps) { this.lamps.dispose(); this.lamps = null; }
    if (this._emoMat) { for (const m of Object.values(this._emoMat)) { if (m.map) m.map.dispose(); m.dispose(); } this._emoMat = null; }
    if (this._emoGroup) { this.scene.remove(this._emoGroup); this._emoGroup = null; }
    super.dispose();
  }
}
