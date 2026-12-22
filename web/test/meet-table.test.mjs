// 회의실 탁자 소품·자리 모니터(순수 규칙)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meetTableProps, monitorDepth, monitorScale, deskMonitorPose, DESK_MON, MEET_MON } from '../voxel/office-core.mjs';
import { MEET_SEAT_X } from '../voxel/layout.js';

test('회의 탁자: 자리 12 개마다 노트북 하나, 모두 탁자(11×1.2) 안', () => {
  const ps = meetTableProps();
  const laptops = ps.filter((p) => p.k === 'laptop');
  assert.equal(laptops.length, 12);
  for (const x of MEET_SEAT_X) for (const s of [-1, 1]) assert.ok(laptops.some((p) => p.x === x && p.s === s));
  for (const p of ps) { assert.ok(Math.abs(p.x) <= 5.5, p.k); assert.ok(Math.abs(p.z) <= 0.6, p.k); }
  assert.ok(ps.some((p) => p.k === 'stack') && ps.some((p) => p.k === 'mug'));
  assert.deepEqual(meetTableProps(), ps); // 결정적
});

test('회의실 자리 모니터: 자기 쪽에 서고 맞은편 화면과 겹치지 않음, 작게', () => {
  const H = DESK_MON.H * monitorScale({ kind: 'meet' });
  assert.equal(monitorScale({ kind: 'meet' }), MEET_MON.K);
  assert.equal(monitorScale({ kind: 'grid' }), 1);
  assert.equal(monitorDepth({ kind: 'lead' }), 0.9);
  assert.equal(monitorDepth({ kind: 'grid' }), 0.7);
  const back = deskMonitorPose({ kind: 'meet', deskX: 0, deskZ: 0, face: 0 }, 0.92, monitorDepth({ kind: 'meet' }), H);
  const front = deskMonitorPose({ kind: 'meet', deskX: 0, deskZ: 0, face: Math.PI }, 0.92, monitorDepth({ kind: 'meet' }), H);
  assert.ok(Math.abs(back.base.z + MEET_MON.OFF) < 1e-9);
  assert.ok(Math.abs(front.base.z - MEET_MON.OFF) < 1e-9);
  const topZ = (P) => P.base.z + P.u.z * H;
  assert.ok(topZ(back) < topZ(front) - 0.05, '젖힌 위 끝도 서로 넘지 않음');
});
