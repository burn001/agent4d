// 폴리 스튜디오: 책상을 떠나는 이유 — 도구 자리(책장·문서고·스크린)·팀장 지시·끝난 팀원 보고·대기 습관(졸기·놀러 가기·산책)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeOffice } from '../voxel/layout.js';
import { rotateOffice } from '../voxel/xf.mjs';
import { Character } from '../voxel/character-core.mjs';
import { SpotBook, takeStation, releaseSpot } from '../voxel/crowd-core.mjs';
import { navClear } from '../voxel/nav-core.mjs';
import { Outings, OUT, HABIT, napSpots, strollSpots, reportSpot } from '../studio/studio-outing-core.mjs';
import { speciesOf } from '../studio/critter-core.mjs';
import { studioAct } from '../studio/studio-act-core.mjs';

/** 동물 종류가 sp 인 id(id 해시로 정해짐) */
function idOf(sp, pre) { for (let i = 0; i < 5000; i++) { const id = `${pre}${i}`; if (speciesOf(id) === sp) return id; } throw new Error(sp); }

function world({ kids = 3, k = 0, ids = null, leadId = 'm' } = {}) {
  const kidIds = ids || Array.from({ length: kids }, (_, i) => 'a' + i);
  const nodes = [{ id: leadId, kind: 'main', status: 'active', order: 0, parentId: null }];
  kidIds.forEach((id, i) => nodes.push({ id, parentId: leadId, kind: 'subagent', status: 'active', order: i + 1 }));
  const lay = computeOffice(nodes, leadId);
  if (k) rotateOffice(lay, k, 0, 0);
  const room = lay.rooms[0], book = new SpotBook(), chars = new Map();
  for (const n of nodes) { const c = new Character(n.id, n, { lead: n.id === leadId }); c.room = room; chars.set(n.id, c); }
  const ctx = { now: 0, dt: 0.05, ts: 1, room, seat: null,
    stationSpot: (c, cat) => takeStation(book, c, cat), releaseStation: (c) => releaseSpot(book, c) };
  const O = new Outings({ chars: () => chars.values(), get: (id) => chars.get(id), species: speciesOf, ts: () => ctx.ts });
  Object.assign(ctx, { walkCat: (c, t, now) => O.walkCat(c, t, now), stayAt: (c, now) => O.stayAt(c, now), outing: (c, now) => O.outing(c, now),
    reportSpot: (c) => O.reportSpot(c), onReport: (c, R) => O.onReport(c, R, ctx.now), reportOk: (c, R) => O.reportOk(c, R) });
  const run = (sec, each) => { for (let t = 0; t < sec - 1e-9; t += ctx.dt) { ctx.now += ctx.dt; for (const c of chars.values()) { if (c.state === 'gone') continue; ctx.room = room; ctx.seat = lay.seat.get(c.id); c.seat = ctx.seat; c.update(ctx); } if (each) each(); } };
  return { lay, room, chars, ctx, run, O, nodes };
}

test('§164 ① 읽기를 이어 하면 책장으로 — 짧은 한 번은 책상에서, 끊겨도 STAY 초 머문 뒤 책상으로', () => {
  const { chars, ctx, run, room } = world({ kids: 1 });
  const a = chars.get('a0');
  run(3);
  assert.ok(a.atDesk());
  a.addTool('r1', 'read', 'Read', ctx.now); run(0.4); a.endTool('r1', true, ctx.now); run(0.1);
  assert.ok(a.atDesk(), '0.7초 안에 끝난 읽기는 책상에서');
  run(2);
  a.addTool('r2', 'read', 'Read', ctx.now); run(1.0);
  assert.equal(a.target.type, 'station'); assert.equal(a.target.cat, 'read');
  run(6);
  const st = room.stations.read[0];
  assert.ok(Math.hypot(a.pos.x - st.x, a.pos.z - st.z) < 0.6, '책장 앞에 섬');
  assert.equal(studioAct(a, ctx.now).gesture, 'carry', '책장에서는 책을 들고 읽음');
  a.endTool('r2', true, ctx.now); run(OUT.STAY - 1.5);
  assert.equal(a.target.type, 'station', '도구가 끊겨도 잠깐은 책장에');
  run(3);
  assert.equal(a.target.type, 'desk', 'STAY 뒤 책상으로');
  // 셸·편집은 여전히 책상
  run(8); a.addTool('s', 'shell', 'Bash', ctx.now); run(2); assert.ok(a.atDesk());
});

test('§164 ② 새 팀원이 앉으면 팀장이 그 책상 앞에서 가리키며 일을 줌(Agent 도구로 기다리는 동안) → 자리로', () => {
  const { chars, ctx, run } = world({ kids: 1 });
  const m = chars.get('m'), a = chars.get('a0');
  m.addTool('t', 'agent', 'Agent', 0);
  let briefed = false, pointed = false, faced = false;
  run(14, () => {
    if (m.target && m.target.type === 'out' && m.target.key === 'brief:a0') briefed = true;
    if (m.target && m.target.gesture === 'point' && m.state !== 'walk') pointed = true;
    if (a._faceTo && a._faceTo.until > ctx.now) faced = true;
  });
  assert.ok(briefed && pointed, '팀장이 팀원 책상 앞으로 가서 가리킴');
  assert.ok(faced, '팀원은 팀장 쪽으로 몸을 돌림');
  run(10);
  assert.notEqual(m.target.type, 'out', '지시 뒤 돌아감');
  // 다른 도구를 쓰는 중에 생긴 팀원은 지시하러 가지 않음
  const w2 = world({ kids: 1 });
  w2.chars.get('m').addTool('e', 'edit', 'Edit', 0);
  let went = false;
  w2.run(12, () => { const t = w2.chars.get('m').target; if (t && t.type === 'out') went = true; });
  assert.ok(!went);
});

test('§164 ② 잘 끝난 팀원은 퇴장 전 팀장 책상 앞에서 서류를 건넴 — 팀장 끄덕 · 오류·팀장 없음이면 바로 퇴장', () => {
  const { chars, ctx, run, room } = world({ kids: 2 });
  const m = chars.get('m'), a = chars.get('a0'), b = chars.get('a1');
  run(4);
  a.node.status = 'done';
  let reported = false, acked = false, gave = false;
  run(14, () => {
    if (a.target && a.target.type === 'report' && a.state !== 'walk') { reported = true; if (studioAct(a, ctx.now).gesture === 'give') gave = true; }
    if (m._ackUntil > ctx.now && studioAct(m, ctx.now).gesture === 'nod') acked = true;
  });
  assert.ok(reported && gave, '팀장 책상 앞에서 서류를 건넴');
  assert.ok(acked, '팀장 끄덕');
  assert.ok(a.state === 'leave' || a.state === 'gone', '보고 뒤 퇴장');
  const sp = reportSpot(room, 0);
  assert.ok(navClear(room, sp.x, sp.z) > 0.2);
  b.node.status = 'error';
  let rep2 = false;
  run(8, () => { if (b.target && b.target.type === 'report') rep2 = true; });
  assert.ok(!rep2 && (b.state === 'leave' || b.state === 'gone'), '오류는 보고 없이');
});

test('§164 ③ 입력 대기 습관: 고양이 = 창가에서 졸기, 강아지 = 동료 책상 놀러 감, 펭귄 = 산책, 토끼 = 습관 없음(커피) · 일이 오면 바로 자리로', () => {
  assert.equal(HABIT.cat, 'nap'); assert.equal(HABIT.dog, 'visit'); assert.equal(HABIT.penguin, 'stroll'); assert.equal(HABIT.rabbit, undefined);
  const cat = idOf('cat', 'c'), dog = idOf('dog', 'd'), pen = idOf('penguin', 'p'), rab = idOf('rabbit', 'r');
  const { chars, ctx, run } = world({ ids: [cat, dog, pen, rab, 'w0'] });
  run(3);
  for (const id of [cat, dog, pen, rab]) chars.get(id).node.status = 'idle';
  chars.get('w0').addTool('x', 'edit', 'Edit', ctx.now); // 놀러 갈 일하는 동료
  const seen = { nap: false, sleepy: false, visit: false, wave: false, stroll: 0, rabOut: false };
  const strollKeys = new Set();
  run(24, () => {
    const C = chars.get(cat), D = chars.get(dog), P = chars.get(pen), R = chars.get(rab);
    if (C.target && C.target.type === 'out' && C.target.key.startsWith('nap:')) { seen.nap = true; if (C.state !== 'walk' && studioAct(C, ctx.now).gesture === 'sleepy') seen.sleepy = true; }
    if (D.target && D.target.type === 'out' && D.target.key.startsWith('visit:')) { seen.visit = true; if (D.target.gesture === 'wave') seen.wave = true; }
    if (P.target && P.target.type === 'out' && P.target.key.startsWith('stroll:')) strollKeys.add(P.target.key);
    if (R.target && R.target.type === 'out') seen.rabOut = true;
  });
  assert.ok(seen.nap && seen.sleepy, '고양이가 창가에서 졺');
  assert.ok(seen.visit && seen.wave, '강아지가 동료 책상에 가서 손 흔듦');
  assert.ok(strollKeys.size >= 2, '펭귄이 여러 점을 들르며 산책');
  assert.ok(!seen.rabOut, '토끼는 습관 없음(탕비실 커피 몫)');
  // 일이 오면 습관을 멈추고 자리로
  const C = chars.get(cat);
  C.node.status = 'active'; C.addTool('y', 'edit', 'Edit', ctx.now); run(6);
  assert.ok(C.atDesk(), '일이 오면 책상');
  assert.equal(C._habit, null);
});

test('§164 빠른 재생(8배 이상)·회의실이면 외출 없음', () => {
  const { chars, ctx, run } = world({ ids: [idOf('cat', 'c')] });
  ctx.ts = 8;
  const c = [...chars.values()][1];
  run(2); c.node.status = 'idle'; run(12);
  assert.notEqual(c.target && c.target.type, 'out');
});

test('§164 창가 졸 자리·산책 점: 방 안·가구 밖, 돌린 방(1～3 사분)도', () => {
  for (const k of [0, 1, 2, 3]) {
    const { room } = world({ kids: 6, k });
    const N = napSpots(room), S = strollSpots(room);
    assert.ok(N.length >= 3, `nap k=${k} ${N.length}`); assert.ok(S.length >= 6, `stroll k=${k}`);
    const b = room.bounds;
    for (const p of [...N, ...S]) {
      assert.ok(p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ, `in room k=${k}`);
      assert.ok(navClear(room, p.x, p.z) >= 0.45, `clear k=${k}`);
    }
    for (let i = 0; i < 4; i++) { const p = reportSpot(room, i); assert.ok(navClear(room, p.x, p.z) > 0.15, `report ${i} k=${k} ${navClear(room, p.x, p.z)}`); }
  }
});
