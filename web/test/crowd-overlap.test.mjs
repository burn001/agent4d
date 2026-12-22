// node --test web/test/crowd-overlap.test.mjs 캐릭터 겹침 막기(복셀 오피스·연구소·폴리 스튜디오, 3D·2D 공용 crowd-core) — 순수
//   몸 반지름(ch.bodyR) · 책상에 선 사람 곁 지나가기(넓은 쪽으로·한도 확장·선 사람도 조금 물러섬) · 엇갈림(늦게 닿는 쪽 양보·물러섬)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separate, botYield, bodyROf, CROWD } from '../voxel/crowd-core.mjs';
import { computeOffice } from '../voxel/layout.js';
import { navClear } from '../voxel/nav-core.mjs';
import { bodyRadius, STUDIO_SCALE } from '../studio/studio-act-core.mjs';
import { critterOf } from '../studio/critter-core.mjs';

const ROOM = { id: 'r' }; // 가구 없는 방(navClear = 무한)
const W = (id, st, path, room = ROOM, o = {}) => ({ id, state: st, placed: true, room, pos: { x: path[0].x, z: path[0].z }, path, pi: 1, hash: id.length * 7 + id.charCodeAt(0), target: { type: 'desk' }, ...o });
const S = (id, x, z, room = ROOM, o = {}) => ({ id, state: 'work', placed: true, room, pos: { x, z }, seat: { x, z }, path: null, pi: 0, hash: 3, target: { type: 'desk' }, ...o });

/** Character._move 를 줄인 이동(다음 점으로 3.5 m/s, 양보 중이면 섬 — enter 는 못 멈춤) + separate + botYield. 반환 = 쌍 최소 거리 */
function sim(chars, sec = 5, dt = 1 / 50) {
  let min = Infinity, now = 0;
  for (let t = 0; t < sec; t += dt) {
    now += dt;
    for (const c of chars) {
      if (!c.path || c.pi >= c.path.length) continue;
      if (now < (c.yieldUntil || 0) && c.state !== 'enter') continue;
      let step = 3.5 * dt;
      while (step > 0 && c.pi < c.path.length) {
        const q = c.path[c.pi], dx = q.x - c.pos.x, dz = q.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d <= step) { c.pos.x = q.x; c.pos.z = q.z; step -= d; c.pi++; } else { c.pos.x += (dx / d) * step; c.pos.z += (dz / d) * step; step = 0; }
      }
    }
    separate(chars, dt); botYield(chars, [], now, dt);
    for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) min = Math.min(min, Math.hypot(chars[i].pos.x - chars[j].pos.x, chars[i].pos.z - chars[j].pos.z));
  }
  return min;
}

test('몸 반지름: 없으면 사람(MIN_D/2), 동물은 몸집대로 — 큰 동물 둘은 사람보다 멀리 벌어짐', () => {
  assert.equal(bodyROf({}), CROWD.MIN_D / 2);
  const ele = bodyRadius(critterOf('x', 'staff', { species: 'elephant' }).skel), sq = bodyRadius(critterOf('x', 'staff', { species: 'squirrel' }).skel);
  assert.ok(ele > 0.45 && sq >= 0.3 && sq < ele, `${ele} ${sq}`);
  assert.equal(bodyRadius(critterOf('x', 'staff', { species: 'elephant' }).skel, STUDIO_SCALE), ele);
  const a = { id: 'a', state: 'seated', placed: true, room: ROOM, pos: { x: 0, z: 0 }, target: { type: 'break', spot: { x: 0, z: 0 } }, bodyR: ele, hash: 1 };
  const b = { id: 'b', state: 'seated', placed: true, room: ROOM, pos: { x: 0.6, z: 0 }, target: { type: 'break', spot: { x: 0.6, z: 0 } }, bodyR: ele, hash: 2 };
  for (let i = 0; i < 200; i++) separate([a, b], 0.02);
  assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > 0.6 + 0.2, '사람 간격(0.72)보다 더 벌어짐(밀림 한도 안)');
});

test('책상에 선 사람 곁: 길이 그 자리를 지나도 몸이 겹치지 않게 비켜 감(한도 MAX_OFF 를 넘어)', () => {
  const s = S('s', 0, 0), w = W('w', 'walk', [{ x: 0, z: -5 }, { x: 0, z: 5 }]);
  const m = sim([w, s]);
  assert.ok(m >= 0.62, `최소 거리 ${m.toFixed(2)}(예전 0.42 — 길이 선 사람 자리를 그대로 지남)`);
  assert.ok(w.pi >= 2, '끝까지 감 ' + JSON.stringify([w.pi, w.pos, w.path.at(-1)]));
});

test('정면 · 직각 엇갈림 · 문에서 나오는 사람(enter)과 엇갈림: 관통하지 않음', () => {
  assert.ok(sim([W('a', 'walk', [{ x: 0, z: -5 }, { x: 0, z: 5 }]), W('b', 'walk', [{ x: 0.05, z: 5 }, { x: 0.05, z: -5 }])]) >= CROWD.MIN_D - 0.05);
  const a = W('a', 'walk', [{ x: 0, z: -4 }, { x: 0, z: 6 }]), b = W('b', 'walk', [{ x: -4, z: 0.1 }, { x: 6, z: 0.1 }]);
  assert.ok(sim([a, b]) >= CROWD.MIN_D - 0.05, '직각');
  assert.ok(a.pi >= 2 && b.pi >= 2, '둘 다 끝까지(교착 없음)');
  const c = W('c', 'enter', [{ x: 0, z: -4 }, { x: 0, z: 6 }]), d = W('d', 'walk', [{ x: -4, z: 0.1 }, { x: 6, z: 0.1 }]);
  assert.ok(sim([c, d]) >= CROWD.MIN_D - 0.05, 'enter 는 못 멈추니 상대가 양보');
});

test('엇갈림 양보는 한쪽만(둘 다 서지 않음)', () => {
  const a = W('a', 'walk', [{ x: 0, z: -1.6 }, { x: 0, z: 6 }]), b = W('b', 'walk', [{ x: -1.3, z: 0 }, { x: 6, z: 0 }]);
  botYield([a, b], [], 1, 0.02);
  assert.equal([a, b].filter((c) => (c.yieldUntil || 0) > 1).length, 1);
  assert.ok((a.yieldUntil || 0) > 1, '교차점에 늦게 닿는 쪽(a: 1.6 m)이 섬');
});

test('실제 오피스 책상 줄: 줄을 따라 걷는 사람이 선 사람들을 지나도 책상으로 밀려 들어가지 않고 겹침이 작음', () => {
  const nodes = [{ id: 'm', kind: 'main', status: 'active', order: 0 }];
  for (let i = 0; i < 10; i++) nodes.push({ id: 'a' + i, parentId: 'm', kind: 'subagent', status: 'active', order: i + 1 });
  const lay = computeOffice(nodes, 'm'), room = lay.rooms[0];
  const seats = nodes.slice(1).map((n) => lay.seat.get(n.id)).filter(Boolean);
  // 같은 z 줄의 자리 셋 이상
  const rows = new Map(); for (const s of seats) { const k = s.z.toFixed(2); rows.set(k, [...(rows.get(k) || []), s]); }
  const row = [...rows.values()].sort((a, b) => b.length - a.length)[0];
  assert.ok(row.length >= 3);
  row.sort((a, b) => a.x - b.x);
  const standers = row.slice(1, -1).map((s, i) => S('s' + i, s.x, s.z, room));
  const first = row[0], last = row[row.length - 1];
  const w = W('w', 'walk', [{ x: first.x, z: first.z }, { x: last.x, z: last.z }], room);
  let inDesk = 0, min = Infinity;
  for (let k = 0; k < 10; k++) { // 0.5초씩 끊어 재며 진행(12 m)
    min = Math.min(min, sim([w, ...standers], 0.5));
    if (navClear(room, w.pos.x, w.pos.z) < -0.02) inDesk++;
  }
  assert.equal(inDesk, 0, '책상 안으로 밀려 들어가지 않음');
  assert.ok(min >= 0.5, `최소 거리 ${min.toFixed(2)}(예전 0.42)`);
  assert.ok(w.pi >= 2, '끝까지 감 ' + JSON.stringify([w.pi, w.pos, w.path.at(-1)]));
  for (const s of standers) assert.ok(Math.hypot(s.pos.x - s.seat.x, s.pos.z - s.seat.z) <= CROWD.PIN_YIELD + 1e-6, '선 사람은 조금만 물러섬');
});

test('§163.1 책상 줄을 따라 마주 오는 둘: 한 사람만 넓은 쪽으로 미리 비켜 섬 — 같은 쪽으로 비켜 다시 부딪히지 않고, 책상으로 밀리지 않음', () => {
  const nodes = [{ id: 'm', kind: 'main', status: 'active', order: 0 }];
  for (let i = 0; i < 10; i++) nodes.push({ id: 'a' + i, parentId: 'm', kind: 'subagent', status: 'active', order: i + 1 });
  const lay = computeOffice(nodes, 'm'), room = lay.rooms[0];
  const seats = nodes.slice(1).map((n) => lay.seat.get(n.id)).filter(Boolean);
  const rows = new Map(); for (const s of seats) { const k = s.z.toFixed(2); rows.set(k, [...(rows.get(k) || []), s]); }
  const row = [...rows.values()].sort((a, b) => b.length - a.length)[0].sort((a, b) => a.x - b.x);
  const L = row[0], R = row[row.length - 1], z = L.z;
  for (const big of [false, true]) {
    const o = big ? { bodyR: 0.5 } : {};
    const a = W('ha', 'walk', [{ x: L.x, z }, { x: R.x, z }], room, o), b = W('hb', 'leave', [{ x: R.x, z }, { x: L.x, z }], room, o);
    let min = Infinity, inDesk = 0;
    for (let k = 0; k < 10; k++) { min = Math.min(min, sim([a, b], 0.4)); for (const c of [a, b]) if (navClear(room, c.pos.x, c.pos.z) < -0.02) inDesk++; }
    const need = big ? 1.0 : CROWD.MIN_D;
    assert.ok(min >= need - 0.05, `${big ? '큰 동물' : '사람'} 최소 거리 ${min.toFixed(2)}`);
    assert.equal(inDesk, 0);
    assert.ok(a.pi >= 2 && b.pi >= 2, '둘 다 끝까지');
  }
});

test('§164 같은 쪽으로 한 길에 합류하는 둘(나란히·앞뒤): 한쪽만 잠깐 멈춤 — 둘 다 서서 막히지 않음', () => {
  const room = { id: 'r' };
  for (const [ax, bx] of [[1.17, 1.1], [1.1, 1.17], [1.5, 1.1], [1.1, 1.5], [1.1, 1.1]]) {
    const A = { id: 's:lead', state: 'leave', room, pos: { x: ax, z: -0.4 }, path: [{ x: 0, z: -0.5 }, { x: 7.8, z: 0.5 }], pi: 1 };
    const B = { id: 'a:kid', state: 'leave', room, pos: { x: bx, z: 0 }, path: [{ x: 0, z: 0 }, { x: 7.8, z: -0.1 }], pi: 1 };
    botYield([A, B], [], 10, 1 / 60);
    const n = (A.yieldUntil > 10 ? 1 : 0) + (B.yieldUntil > 10 ? 1 : 0);
    assert.equal(n, 1, `${ax},${bx}`);
  }
  // 몸 간격 밖이면 아무도 멈추지 않음
  const A = { id: 's:lead', state: 'walk', room, pos: { x: 0, z: 0 }, path: [{ x: 0, z: 0 }, { x: 8, z: 0 }], pi: 1 };
  const B = { id: 'a:kid', state: 'walk', room, pos: { x: 1.2, z: 0 }, path: [{ x: 0, z: 0 }, { x: 8, z: 0 }], pi: 1 };
  botYield([A, B], [], 10, 1 / 60);
  assert.ok(!(A.yieldUntil > 10) && !(B.yieldUntil > 10));
});
