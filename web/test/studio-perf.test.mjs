// node --test web/test/studio-perf.test.mjs 속도 개선 — 빨라졌어도 결과는 예전과 같아야 하는 것들
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { navPath, navClear, navJob, navBlockedMask, roomNav, _resetLabNavCache } from '../voxel/nav-core.mjs';
import { keepRoute, reuseRoute } from '../voxel/route-keep-core.mjs';
import { computeOffice, pathBetween } from '../voxel/layout.js';
import { floorRoute } from '../voxel/office-core.mjs';
import { rotateOffice } from '../voxel/xf.mjs';
import { separate, CROWD } from '../voxel/crowd-core.mjs';
import { ringTable } from '../voxel/vx-heat-core.mjs';
import { solve, writeTRS, qRot, qMul, qEuler, BONES, PARENT, FAR_BONES } from '../studio/rig-core.mjs';
import { critterOf, critterWithEffort, SPECIES_IDS } from '../studio/critter-core.mjs';
import { drawPlan, LO_GEOS } from '../studio/skin-core.mjs';
import { Animator } from '../studio/motion-core.mjs';
import { fitReusable, FIT_REUSE } from '../camera-core.mjs';
import { tlShouldDraw } from '../timeline.mjs';

const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const bx = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
const box = (id, W, D, navBoxes, o = {}) => ({ id, type: 'lab', origin: { x: 0, z: 0 }, bounds: { minX: 0, maxX: W, minZ: 0, maxZ: D }, navBoxes, navSig: id, ...o });
const clutter = (r, W, D) => Array.from({ length: Math.round((W * D) / 13) }, () => bx(r() * W, r() * D, 0.5 + r() * 3, 0.5 + r() * 2));

test('둘러막힌 자리로 가는 길은 격자를 다 훑지 않고 없음(null)', () => {
  const room = box('isle', 24, 24, [bx(12, 10, 4.4, 0.4), bx(12, 14, 4.4, 0.4), bx(10, 12, 0.4, 4.4), bx(14, 12, 0.4, 4.4)]);
  assert.equal(navPath({ x: 2, z: 2 }, { x: 12, z: 12 }, room), null);
  assert.ok(pathBetween({ x: 2, z: 2 }, { x: 12, z: 12 }, room).length >= 2, '예전 통로 규칙으로 물러섬');
  assert.ok(navPath({ x: 2, z: 2 }, { x: 22, z: 22 }, room));
});

test('나눠 찾은 길 = 한 번에 찾은 길(사이에 다른 길을 찾아도)', () => {
  const r = rng(5), J = navJob(400); let slices = 0;
  for (let k = 0; k < 8; k++) {
    const W = 20 + r() * 40, D = 20 + r() * 40, nb = clutter(r, W, D), a = box('a' + k, W, D, [...nb]), b = box('b' + k, W, D, [...nb]);
    _resetLabNavCache(); roomNav(a); _resetLabNavCache(); roomNav(b);
    for (let i = 0; i < 12; i++) {
      const p = { x: r() * W, z: r() * D }, q = { x: r() * W, z: r() * D };
      let y, g = 0;
      while ((y = navPath(p, q, b, false, null, J)) === undefined) { slices++; if (++g % 3 === 0) navPath(q, { x: r() * W, z: r() * D }, a); }
      assert.deepEqual(y, navPath(p, q, a));
    }
  }
  assert.ok(slices > 50, '실제로 나눠 찾음');
});

test('navClear = 상자까지 거리(밖 = 최소 거리, 안 = 음수 깊이)', () => {
  const r = rng(9), nb = clutter(r, 20, 20), room = box('clr', 20, 20, nb), nav = roomNav(room);
  for (let i = 0; i < 400; i++) {
    const x = r() * 20, z = r() * 20; let m = Infinity;
    for (const b of nav.boxes) { const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ); m = Math.min(m, dx > 0 || dz > 0 ? Math.hypot(dx, dz) : -Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z)); }
    assert.ok(Math.abs(navClear(room, x, z) - m) < 1e-9);
  }
});

test('방 서명은 제자리에서 고쳐도 바뀜(문자열을 아껴도 옛 격자를 쓰지 않음)', () => {
  const lay = computeOffice([{ id: 'm', parentId: null, kind: 'main', status: 'active', order: 0 }, { id: 'a', parentId: 'm', kind: 'subagent', status: 'active', order: 1 }]), R = lay.rooms[0];
  const n0 = roomNav(R); assert.equal(roomNav(R), n0);
  R.navSig = 'x1'; const n1 = roomNav(R); assert.notEqual(n1, n0);
  R.bays = ['p']; const n2 = roomNav(R); assert.notEqual(n2, n1);
  R.bays[0] = 'q'; assert.notEqual(roomNav(R), n2);
});

const office = (n) => { let o = 0; const L = [{ id: 'm', parentId: null, kind: 'main', status: 'active', order: o++ }]; for (let i = 0; i < n; i++) L.push({ id: 'a' + i, parentId: i > 8 && i % 3 === 0 ? 'a' + (i % 8) : 'm', kind: 'subagent', status: 'active', order: o++ }); return [L, computeOffice(L)]; };
test('바닥 라인 이어 쓰기: 직원이 늘어도 막히지 않은 길만, 끝점은 지금 자리와 정확히 같음 · 옮긴 방·돌린 방', () => {
  for (const k of [0, 1]) {
    const mk = (n) => { const [L, lay] = office(n); return [L, k ? rotateOffice(lay, k) || lay : lay]; };
    const [L, A] = mk(14), [, B] = mk(26);
    let used = 0, all = 0;
    for (const x of L) {
      if (!x.parentId) continue;
      const Ra = A.rooms[0], Rb = B.rooms[0], a = A.seat.get(x.parentId), b = A.seat.get(x.id), a2 = B.seat.get(x.parentId), b2 = B.seat.get(x.id);
      if (!a || !b || !a2 || !b2) continue;
      const pts = floorRoute(a, b, Ra), keep = keepRoute(a, b, Ra, pts); all++;
      if (!keep) continue;
      assert.equal(reuseRoute(keep, pts, a, b, Ra), pts, '같은 배치면 같은 배열 그대로');
      const re = reuseRoute(keep, pts, a2, b2, Rb);
      if (!re) continue;
      used++;
      assert.ok(Math.hypot(re[0].x - a2.x, re[0].z - a2.z) < 1e-5 && Math.hypot(re.at(-1).x - b2.x, re.at(-1).z - b2.z) < 0.9);
      const m = navBlockedMask(Rb, re); for (let i = 0; i < m.length; i++) assert.ok(!m[i] || keep.mask[i], '새로 막힌 자리를 지나지 않음');
    }
    assert.ok(all > 8 && used > 0, `이어 쓴 길 ${used}/${all}`);
  }
});
test('바닥 라인 이어 쓰기: 길 위에 가구가 생기면 버림 · 방이 통째로 옮겨지면 점도 같이 · 격자 길이 없던 라인은 적어 두지 않음', () => {
  const a = { x: 2, z: 2 }, b = { x: 18, z: 2 }, R0 = box('r', 20, 20, []), pts = floorRoute(a, b, R0), keep = keepRoute(a, b, R0, pts);
  assert.equal(reuseRoute(keep, pts, a, b, box('r', 20, 20, [bx(10, 2, 1, 1)], { navSig: 'w' })), null);
  assert.equal(reuseRoute(keep, pts, a, { x: 17, z: 2 }, R0), null, '끝점이 바뀜');
  const R1 = box('r', 0, 0, [], { origin: { x: 5, z: -3 }, bounds: { minX: 5, maxX: 25, minZ: -3, maxZ: 17 }, navSig: 'mv' });
  assert.deepEqual(reuseRoute(keep, pts, { x: 7, z: -1 }, { x: 23, z: -1 }, R1), pts.map((p) => ({ x: p.x + 5, z: p.z - 3 })));
  const isle = box('i', 20, 20, [bx(10, 8, 4.4, 0.4), bx(10, 12, 4.4, 0.4), bx(8, 10, 0.4, 4.4), bx(12, 10, 0.4, 4.4)]), c = { x: 10, z: 10 };
  assert.equal(keepRoute(a, c, isle, floorRoute(a, c, isle)), null);
});

test('separate: 멀리 떨어진 두 무리를 함께 계산 = 따로 계산(먼 짝은 서로 영향 없음)', () => {
  const room = box('sep', 200, 60, []), mk = () => { const r = rng(3), L = []; for (let g = 0; g < 2; g++) for (let i = 0; i < 25; i++) { const x = g * 120 + 5 + r() * 6, z = 5 + r() * 6, w = r() < 0.5; L.push({ g, id: g + '-' + i, hash: i, placed: true, room, state: w ? 'walk' : r() < 0.6 ? 'seated' : 'work', pos: { x, z }, path: w ? [{ x, z }, { x: x + r() * 8 - 4, z: z + 6 }] : null, pi: 1, seat: { x, z }, target: { type: r() < 0.5 ? 'desk' : 'break', spot: { x, z } }, bodyR: 0.3 + r() * 0.4 }); } return L; };
  const all = mk(), sp = mk(); let moved = false;
  for (let f = 0; f < 30; f++) { moved = separate(all, 1 / 60, CROWD) || moved; separate(sp.filter((c) => !c.g), 1 / 60, CROWD); separate(sp.filter((c) => c.g), 1 / 60, CROWD); }
  assert.ok(moved);
  all.forEach((c, i) => assert.ok(Math.abs(c.pos.x - sp[i].pos.x) < 1e-9 && Math.abs(c.pos.z - sp[i].pos.z) < 1e-9, c.id));
});

test('과열 고리 표 = 조각마다 계산한 자리·y축 회전', () => {
  const T = ringTable(20);
  for (let i = 0; i < 20; i++) { const an = (i / 20) * Math.PI * 2, q = qEuler(0, -an - Math.PI / 2, 0), v = qRot(q, [1, 0, 0]); assert.ok(Math.abs(T.c[i] - Math.cos(an)) < 1e-12 && Math.abs(v[0] - T.qc[i]) < 1e-12 && Math.abs(v[2] + T.qs[i]) < 1e-12); }
});

test('먼 모습은 그릴 뼈만 풀어도 같은 자리 · 먼 조각의 뼈와 조상이 모두 목록에 있음(모든 종·옷)', () => {
  for (const sp of SPECIES_IDS) for (const lv of [0, 1, 3, 4]) {
    const C = critterWithEffort(critterOf('p' + lv, 'staff', { species: sp }), lv);
    for (const p of C.far) for (let b = p.bone; b; b = PARENT[b]) assert.ok(FAR_BONES.includes(b), sp + ' ' + b);
    const P = new Animator(C.skel, C.seed).update(0.4, { loco: 'walk', speed: 1, gesture: null, mood: { v: 0, e: 0.8 }, look: [0, 0], turnRate: 0 }), base = { x: 3, z: -2, yaw: 1.1, y: 0.2, scale: 0.9 };
    const A = solve(C.skel, P, {}, base), B = solve(C.skel, P, {}, base, FAR_BONES);
    for (const b of FAR_BONES) assert.deepEqual(B[b], A[b]);
    assert.equal(Object.keys(B).length, BONES.length);
  }
});

test('그리기 계획 = 조각을 하나씩 거른 것과 같음 · 놓임 행렬 = 크기 → 회전 → 이동', () => {
  const C = critterOf('pl', 'staff');
  for (const lod of ['near', 'mid', 'far']) {
    const L = lod === 'far' ? C.far : C.pieces, want = L.map((p, i) => [p, i]).filter(([p]) => lod !== 'mid' || p.core), got = drawPlan(L, lod);
    assert.deepEqual(got.map((e) => e.i), want.map((x) => x[1]));
    for (const e of got) { assert.equal(e.key, lod !== 'near' && LO_GEOS.has(e.p.geo) ? e.p.geo + ':lo' : e.p.geo); if (e.p.rot) assert.deepEqual(e.rot, qEuler(...e.p.rot)); else assert.equal(e.rot, null); }
  }
  const q = qMul(qEuler(0.3, 1.2, -0.4), qEuler(-0.7, 0.1, 0.2)), a = new Float64Array(32), v = [0.4, -0.8, 1.3], s = [2, 0.5, 1.5], w = qRot(q, v.map((x, i) => x * s[i]));
  writeTRS(a, 16, 5, 6, 7, q, ...s);
  for (let r = 0; r < 3; r++) assert.ok(Math.abs(a[16 + r] * v[0] + a[20 + r] * v[1] + a[24 + r] * v[2] + a[28 + r] - w[r] - [5, 6, 7][r]) < 1e-9);
});

test('옷 색은 조각 배열마다 — 갈아입은 뒤 옛 색 배열을 물려받지 않음', () => {
  const src = readFileSync(new URL('../studio/studio-crowd.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /C\._cols|C\._farCols/); assert.match(src, /this\._plans\.get\(list\)/);
  const C = critterOf('cl', 'staff'), D = critterWithEffort(C, 4);
  assert.notEqual(D.pieces, C.pieces); assert.notEqual(D.far, C.far);
});

test('전체 맞춤 구도 재사용: 0.1초 안·같은 장면만 — 비행·되감기·노드 수·퇴장 연출·설정이 바뀌면 다시 잼', () => {
  const hold = {}, c = {}, prefs = {}, s = { key: 'g', hold, c, now: 10, fly: false, n: 5, settling: false, fov: 50, aspect: 1.7, prefs, h: 800, min: 3 }, f = { n: 4 };
  assert.ok(fitReusable(s, { ...s, now: 10.05 }, f));
  for (const o of [{ now: 10.001 + FIT_REUSE }, { now: 9.9 }, { fly: true }, { n: 6 }, { settling: true }, { fov: 40 }, { aspect: 1 }, { prefs: {} }, { h: 700 }, { min: 4 }, { key: 'x' }, { hold: {} }, { c: {} }, { c: null }]) assert.equal(fitReusable(s, { ...s, now: 10.05, ...o }, f), false, JSON.stringify(o));
  assert.equal(fitReusable(s, { ...s, now: 10.05 }, { n: 0 }), false); assert.equal(fitReusable(null, s, f), false);
});

test('이벤트 띠: 숨은 동안만 그리지 않음(ui-tidy.css 와 같은 조건)', () => {
  const cl = (...a) => ({ contains: (x) => a.includes(x) });
  assert.equal(tlShouldDraw(cl('ui-tidy')), false);
  for (const a of [[], ['ui-tidy', 'tl-show'], ['ui-tidy', 'replaying']]) assert.equal(tlShouldDraw(cl(...a)), true);
  assert.match(readFileSync(new URL('../ui-tidy.css', import.meta.url), 'utf8'), /body\.ui-tidy:not\(\.replaying\):not\(\.tl-show\) #timeline/);
});

test('사람 모델은 사람 직원을 고를 때만 받음(만들 때 받지 않음)', () => {
  const p = readFileSync(new URL('../studio/people.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), v = readFileSync(new URL('../studio/studio-view.js', import.meta.url), 'utf8');
  const ctor = p.slice(p.indexOf('  constructor(parent)'), p.indexOf('\n  }\n', p.indexOf('  constructor(parent)')));
  assert.doesNotMatch(ctor, /load\(|ensure\(/);
  assert.equal(v.match(/people\.ensure\(\)/g).length, 2);
  assert.match(v, /if \(this\.cast === 'people'\) this\.people\.ensure\(\)/); assert.match(v, /if \(c === 'people'\) this\.people\.ensure\(\)/);
});
