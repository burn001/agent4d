// node --test web/test/studio-view.test.mjs   폴리 스튜디오(Poly Studio, 표현 id 'studio') 등록·동작 고르기·고르기 판정
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studioAct, lodOf, rayCapsule, STUDIO_SCALE, RUN_AT, STUDIO_LOD } from '../studio/studio-act-core.mjs';
import { GESTURES } from '../studio/motion-core.mjs';
import { RENDERERS, RENDERER_ORDER, RENDERER_FAMILY, normRenderer, renderer2dFor, familyOf } from '../renderers.js';
import { CTL_COMMANDS } from '../control-core.mjs';

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const ch0 = (o = {}) => ({ state: 'seated', target: null, workCat: null, hash: 12345, errUntil: 0, errFlashUntil: 0, flinchUntil: 0, readUntil: 0, cmdUntil: 0, ...o });

test('등록: ?view=studio · 별칭 · 계열 voxel · 2D 판 없음(3D 만) · ctl view studio', () => {
  assert.ok(RENDERERS.studio && RENDERER_ORDER.includes('studio'));
  assert.equal(RENDERER_FAMILY.studio, 'voxel'); assert.equal(familyOf('studio'), 'voxel');
  for (const a of ['studio', 'polystudio', 'poly-studio', 'animals', '스튜디오']) assert.equal(normRenderer(a), 'studio');
  assert.equal(renderer2dFor('studio'), null, '§170 복셀 계열은 2D 판 없음');
  assert.ok(CTL_COMMANDS.view.values.includes('studio')); assert.equal(CTL_COMMANDS.view.alias.polystudio, 'studio');
});

test('갈고리: office.js 는 캐릭터를 _drawChar 한 곳으로 그림(기본 = 복셀 사람 그대로) · StudioView 가 덮어씀', () => {
  const off = src('../voxel/office.js'), sv = src('../studio/studio-view.js');
  assert.match(off, /_drawChar\(ch, look, fx, L, G, far\) \{ if \(far\) drawCharacterFar\(ch, look, fx, L\); else drawCharacter\(ch, look, fx, L, G\); \}/);
  assert.equal((off.match(/this\._drawChar\(ch, this\._look\(ch\), fx, L, G, (true|false)\)/g) || []).length, 2);
  assert.match(sv, /class StudioView extends VoxelView/);
  assert.match(sv, /static modeId = 'studio'/);
  assert.match(sv, /_drawChar\(ch, look, fx, L, G, far\) \{/);
});

test('studioAct: 걷기·뛰기(배율로 나눈 속력) · 책상 작업 몸짓 · 탕비실 커피 · 의뢰 · 감독 · 실패 표정 · 과열', () => {
  const w = studioAct(ch0({ state: 'walk' }), 1, 1.0);
  assert.equal(w.loco, 'walk'); assert.ok(Math.abs(w.speed - 1.0 / STUDIO_SCALE) < 1e-9);
  assert.equal(studioAct(ch0({ state: 'walk' }), 1, 3.5).loco, 3.5 / STUDIO_SCALE >= RUN_AT ? 'run' : 'walk');
  assert.equal(studioAct(ch0({ state: 'walk' }), 1, 0).loco, 'idle');
  const desk = { type: 'desk' };
  assert.equal(studioAct(ch0({ state: 'work', target: desk, workCat: 'shell' }), 1).gesture, 'typeStand');
  assert.equal(studioAct(ch0({ state: 'work', target: desk, workCat: 'search' }), 1).gesture, 'think');
  assert.ok(studioAct(ch0({ state: 'work', target: desk, workCat: 'edit' }), 1).expr.working);
  assert.equal(studioAct(ch0({ target: { type: 'break' } }), 1).gesture, 'coffee');
  assert.equal(studioAct(ch0({ target: { type: 'errand' }, errand: { kind: 'ask' } }), 1).gesture, 'raise');
  assert.equal(studioAct(ch0({ target: { type: 'errand' }, errand: { kind: 'report' } }), 1).gesture, 'give');
  assert.equal(studioAct(ch0({ target: { type: 'oversee' } }), 1).gesture, 'point');
  assert.equal(studioAct(ch0({ errUntil: 5 }), 1).expr.recent, 'fail');
  const hot = studioAct(ch0({ _heat: { on: true, stage: 3 } }), 1);
  assert.equal(hot.gesture, 'sleepy'); assert.ok(hot.expr.v < 0);
  // 모든 결과 몸짓은 motion-core 에 있는 이름
  const seen = new Set();
  for (const st of ['seated', 'work', 'walk']) for (const tt of [null, 'desk', 'break', 'errand', 'oversee']) for (const cat of [null, 'shell', 'web', 'task', 'zzz'])
    for (let t = 0; t < 60; t += 1.7) { const a = studioAct(ch0({ state: st, target: tt ? { type: tt } : null, workCat: cat, errand: tt === 'errand' ? { kind: 'watch' } : null }), t, 0.5); if (a.gesture) seen.add(a.gesture); }
  for (const g of seen) assert.ok(GESTURES[g], g);
});

test('쉬는 몸짓은 결정적(같은 사람·같은 시각 = 같은 몸짓)', () => {
  const a = [], b = [];
  for (let t = 0; t < 40; t += 0.9) { a.push(studioAct(ch0(), t).gesture); b.push(studioAct(ch0(), t).gesture); }
  assert.deepEqual(a, b);
  assert.ok(new Set(a).size >= 2, '가끔 몸짓을 바꿈');
});

test('lodOf · rayCapsule', () => {
  assert.equal(lodOf(STUDIO_LOD.near - 1), 'near'); assert.equal(lodOf(STUDIO_LOD.near + 1), 'mid'); assert.equal(lodOf(STUDIO_LOD.mid + 1), 'far'); assert.equal(lodOf(1, true), 'far');
  // 앞에서 몸통을 향한 광선은 맞고, 머리 위로 지나가는 광선은 빗나감
  assert.ok(rayCapsule([0, 1, 10], [0, 0, -1], 0, 0, 0, 1.6, 0.3) > 9);
  assert.equal(rayCapsule([0, 2.5, 10], [0, 0, -1], 0, 0, 0, 1.6, 0.3), -1);
  assert.equal(rayCapsule([1, 1, 10], [0, 0, -1], 0, 0, 0, 1.6, 0.3), -1);
  // 위에서 비스듬히 내려다보는 광선(복셀 오피스 카메라)
  const d = [0, -0.6, -0.8];
  assert.ok(rayCapsule([0, 8, 10.5], d, 0, 0, 0, 1.6, 0.3) > 0);
});

// ---- 키·옷·발판·삶 ----
import { critterOf, critterDress, critterWithEffort, SPECIES_IDS } from '../studio/critter-core.mjs';
import { critterMarks, stoolOf, STOOL_STEP } from '../studio/studio-act-core.mjs';
import { Life, LIFE, EMOTES, turnToward } from '../studio/studio-life-core.mjs';
import { Animator } from '../studio/motion-core.mjs';
import { solve } from '../studio/rig-core.mjs';

const rest = (C) => { const an = new Animator(C.skel, C.seed), W = {}; solve(C.skel, an.update(0, { loco: 'idle', speed: 0, gesture: null, mood: { v: 0, e: 0.8 }, look: [0, 0], turnRate: 0 }), W, { x: 0, z: 0, yaw: 0, y: 0, scale: STUDIO_SCALE }); return W; };

test('§162.1 키 표지: 모든 종 눈 < 꼭대기, 토끼는 귀만큼 꼭대기가 높음', () => {
  for (const sp of SPECIES_IDS) {
    const C = critterOf('k1', 'staff', { species: sp }), W = rest(C), m = critterMarks(C.skel, W, C.pieces, STUDIO_SCALE);
    assert.ok(m.eye > 0.5 && m.eye < m.top, sp);
    assert.ok(m.top < 2.6, sp);
  }
  const rb = critterOf('k1', 'staff', { species: 'rabbit' }), mr = critterMarks(rb.skel, rest(rb), rb.pieces, STUDIO_SCALE);
  assert.ok(mr.top - mr.eye > 0.45, '토끼 귀는 눈 위로 길게');
});

test('§162.1 effort 옷: low 반팔·반바지, high 가디건, xhigh·max 정장+넥타이, medium·없음 = 그대로 · 뼈대 같음', () => {
  const C = critterOf('a:eff1', 'staff', { species: 'cat' });
  assert.equal(critterWithEffort(C, 2), C); assert.equal(critterWithEffort(C, 0), C);
  const lo = critterWithEffort(C, 1), hi = critterWithEffort(C, 3), mx = critterWithEffort(C, 4);
  assert.equal(lo.A.top, C.A.cls === 'formal' ? 'polo' : 'tee');
  assert.equal(hi.A.top, 'cardigan');
  assert.equal(mx.A.top, 'suit3'); assert.ok(['tie', 'bow'].includes(mx.A.neck)); assert.equal(mx.A.overalls, false);
  for (const x of [lo, hi, mx]) assert.equal(x.skel, C.skel);
  assert.deepEqual(critterDress(C.A, 4), critterDress(C.A, 4), '결정적');
  const bun = critterWithEffort(critterOf('a:eff1', 'staff', { species: 'rabbit' }), 4);
  assert.equal(bun.A.phones, null, '토끼 귀에는 헤드셋 없음');
});

test('§162.2 발판: 어깨가 낮을수록 높게(0～3칸), 큰 동물은 없음', () => {
  assert.equal(stoolOf(1.1), 0); assert.equal(stoolOf(0.62), 3 * STOOL_STEP); assert.ok(stoolOf(0.87) > 0 && stoolOf(0.87) < stoolOf(0.7));
  const ham = critterOf('s1', 'staff', { species: 'hamster' }), ele = critterOf('s1', 'staff', { species: 'elephant' });
  assert.ok(stoolOf(rest(ham).upperArmL.p[1]) >= 2 * STOOL_STEP); assert.equal(stoolOf(rest(ele).upperArmL.p[1]), 0);
});

const E = (id, o = {}) => ({ id, x: 0, z: 0, room: 'r', mode: 'idle', coffee: false, lead: false, errUntil: 0, ended: null, hash: 7, ...o });

test('§162.3 박수: 일을 끝낸 동물 = ♪ + 웃음, 가까운 쉬는 동물은 그쪽을 보고 박수, 일하는 동물은 끼지 않음', () => {
  const L = new Life();
  const a = E('a', { mode: 'walk' }), b = E('b', { x: 2 }), c = E('c', { x: -3, mode: 'busy' }), far = E('f', { x: 30 });
  L.step([a, b, c, far], 1);
  const o = L.step([{ ...a, ended: 'ok' }, b, c, far], 1.1);
  assert.equal(o.get('a').emote, 'note'); assert.equal(o.get('a').recent, 'cheer');
  assert.equal(o.get('b').gesture, 'clap'); assert.deepEqual(o.get('b').face, { x: 0, z: 0 });
  assert.equal(o.get('c').gesture, undefined); assert.equal(o.get('f').gesture, undefined);
  assert.ok(o.get('a').mood > 0.4);
  const o2 = L.step([a, b, c, far], 1.1 + LIFE.CLAP_DUR + 0.1);
  assert.equal(o2.get('b').gesture, undefined, '박수는 끝남');
});

test('§162.3 토닥: 새 실패 = 땀방울·기분 −, 가장 가까운 쉬는 동물이 토닥', () => {
  const L = new Life();
  const a = E('a', { mode: 'busy' }), b = E('b', { x: 1.5 }), c = E('c', { x: 3.5 });
  L.step([a, b, c], 1);
  const m0 = L.m.get('a').v;
  const o = L.step([{ ...a, errUntil: 3 }, b, c], 1.05);
  assert.equal(o.get('a').emote, 'drop'); assert.ok(o.get('a').mood < m0);
  assert.equal(o.get('b').gesture, 'pat'); assert.equal(o.get('c').gesture, undefined);
  const o2 = L.step([{ ...a, errUntil: 3 }, b, c], 1.1);
  assert.equal(o2.get('c').gesture, undefined, '같은 실패로 두 번 부르지 않음');
});

test('§162.3 수다: 쉬는 둘이 가까우면 언젠가 시작 — 번갈아 말하고(입) 서로 봄, 한쪽이 일하러 가면 끝 · 결정적', () => {
  const run = () => {
    const L = new Life(); const log = [];
    for (let t = 0; t < 240; t += 0.25) {
      const o = L.step([E('p', { x: 0, hash: 3 }), E('q', { x: 1.8, hash: 11 })], t);
      const p = o.get('p'), q = o.get('q');
      if (p.talk || q.talk) log.push([t, p.talk, q.talk, !!p.face, !!q.face]);
    }
    return log;
  };
  const a = run(), b = run();
  assert.ok(a.length > 0, '4분 안에 수다를 함'); assert.deepEqual(a, b);
  for (const [, pt, qt, pf, qf] of a) { assert.ok(!(pt && qt), '동시에 말하지 않음'); assert.ok(pf && qf, '서로 봄'); }
  // 한쪽이 바빠지면 끝
  const L = new Life(); let started = -1;
  for (let t = 0; t < 240 && started < 0; t += 0.25) { const o = L.step([E('p', { hash: 3 }), E('q', { x: 1.8, hash: 11 })], t); if (o.get('p').talk || o.get('q').talk) started = t; }
  const o = L.step([E('p', { hash: 3 }), E('q', { x: 1.8, hash: 11, mode: 'busy' })], started + 0.3);
  assert.ok(!o.get('p').talk && !o.get('p').face);
  // 멀면 하지 않음
  const L2 = new Life(); let any = false;
  for (let t = 0; t < 120; t += 0.25) { const o2 = L2.step([E('p'), E('q', { x: 6 })], t); if (o2.get('p').talk || o2.get('q').talk) any = true; }
  assert.equal(any, false);
});

test('§162.3 감정 아이콘·몸 돌리기 보간', () => {
  assert.deepEqual(EMOTES, ['note', 'bang', 'ask', 'dots', 'heart', 'drop']);
  assert.ok(Math.abs(turnToward(3.0, -3.0, 5, 10) - (-3.0 + 2 * Math.PI)) < 1e-3 || Math.abs(Math.sin(turnToward(3.0, -3.0, 5, 10) + 3.0)) < 1e-3, '짧은 쪽');
  assert.equal(turnToward(1, 2, 5, 0), 1);
});

test('studioAct 기분: 좋으면 표정 기분값↑·쉬는 몸짓 목록이 바뀜', () => {
  assert.ok(studioAct(ch0(), 1, 0, STUDIO_SCALE, 0.8).expr.v > studioAct(ch0(), 1, 0, STUDIO_SCALE, -0.8).expr.v);
  const hp = new Set(), lw = new Set();
  for (let t = 0; t < 80; t += 1.1) { hp.add(studioAct(ch0(), t, 0, STUDIO_SCALE, 0.8).gesture); lw.add(studioAct(ch0(), t, 0, STUDIO_SCALE, -0.8).gesture); }
  assert.ok(hp.has('wave') || hp.has('stretch')); assert.ok(lw.has('scratch') || lw.has('shrug'));
  for (const g of [...hp, ...lw]) if (g) assert.ok(GESTURES[g], g);
});
