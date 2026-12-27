// 폴리 스튜디오 책상 세트: 면 수 예산·면 방향·치수·소품 자리·effort 소품 나누기
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../studio/desk-core.mjs';
import { deskProps } from '../voxel/vx-effort-core.mjs';

const SET = { desk: D.deskMesh('staff'), stem: D.lampStemMesh(), shade: D.lampShadeMesh(), mug: D.mugMesh(), plant: D.plantMesh(), stool: D.stoolMesh() };
const ALL = { ...SET, aux: D.deskMesh('aux'), lead: D.deskMesh('lead'), glow: D.lampShadeMesh(true) };
const box = (m) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; m.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); return { lo, hi }; };

test('한 세트 1,100 삼각형 이하(시안 표시용 약 21,700)', () => {
  const n = Object.values(SET).reduce((a, m) => a + m.tris, 0);
  assert.ok(n <= 1100, `세트 ${n}`);
  assert.ok(D.deskMesh('lead').tris <= 420);
});
test('값이 유한하고 법선은 단위 길이 — 면 방향과 어긋나지 않음, 색 이름은 두 테마에 다 있음', () => {
  for (const [k, m] of Object.entries(ALL)) {
    assert.equal(m.pos.length, m.nor.length); assert.equal(m.key.length * 3, m.pos.length);
    for (let t = 0; t < m.tris; t++) {
      const p = (i) => [...m.pos.subarray(t * 9 + i * 3, t * 9 + i * 3 + 3)], a = p(0), b = p(1), c = p(2);
      const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (let i = 0; i < 3; i++) {
        const n = m.nor.subarray(t * 9 + i * 3, t * 9 + i * 3 + 3);
        assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4, k); assert.ok(f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0, `${k} 면 ${t}`);
      }
    }
    for (const c of new Set(m.key)) for (const th of ['light', 'dark']) assert.match(D.DESK_HEX[th][c] || '', /^#[0-9a-f]{6}$/, `${k} ${c}`);
  }
});
test('면이 바깥을 봄: 부피(부호)가 양수', () => {
  for (const [k, m] of Object.entries(ALL)) {
    let vol = 0; const p = m.pos;
    for (let i = 0; i < p.length; i += 9) vol += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
    assert.ok(vol > 0, `${k} ${vol}`);
  }
});
test('치수 = 기존 책상(길찾기·모니터·발광대가 같은 값을 씀)', () => {
  for (const k of ['staff', 'aux', 'lead']) {
    const { lo, hi } = box(D.deskMesh(k)), S = D.DESK_SIZE[k];
    assert.ok(Math.abs(hi[0] - lo[0] - S.w) < 1e-6 && Math.abs(hi[2] - lo[2] - S.d) < 1e-6, k);
    assert.ok(Math.abs(lo[1]) < 1e-6 && Math.abs(hi[1] - D.DESK_Y) < 1e-6, k);
  }
  const s = box(SET.stool); assert.ok(Math.abs(s.lo[1]) < 1e-6 && s.hi[1] < 1.02, '발판 높이 1(그릴 때 늘임)');
});
test('소품 자리: 상판 안, 발광대·서로와 겹치지 않음', () => {
  for (const k of ['staff', 'aux', 'lead']) {
    const S = D.deskSpots(k), { w, d } = D.DESK_SIZE[k], strip = w * 0.275;
    for (const [n, r] of [['lamp', 0.115], ['plant', 0.075], ['mug', 0.05]]) {
      const q = S[n]; assert.ok(Math.abs(q.u) + r <= w / 2 + 1e-9 && Math.abs(q.v) + r <= d / 2 + 1e-9, `${k} ${n} 상판 안`);
      const foot = n === 'lamp' ? 0.075 : r;
      assert.ok(Math.abs(q.u) - foot >= strip || q.v + foot <= d / 2 - 0.145, `${k} ${n} 발광대`);
    }
    assert.ok(Math.hypot(S.lamp.u - S.mug.u, S.lamp.v - S.mug.v) > 0.125, `${k} 스탠드·머그`);
  }
});
test('effort 소품 나누기: 머그·스탠드는 모델로, 서류·캔은 상자로', () => {
  const S = D.deskSpots('staff'), at = (lv) => D.splitProps(deskProps(lv, { hw: 0.65 }), lv, S);
  assert.deepEqual(D.splitProps(null, 0, S), { items: [], mugs: [S.mug], plant: true, lamp: null });
  assert.equal(at(1).mugs.length, 0); assert.equal(at(1).items.length, 1);
  const h = at(3); assert.equal(h.mugs.length, 1); assert.ok(h.lamp && h.plant); assert.ok(h.items.every((i) => i.c !== 'mug' && !i.pole && !i.bulb)); assert.ok(h.items.some((i) => i.pool) && h.items.some((i) => i.c === 'paper'));
  const x = at(4); assert.equal(x.mugs.length, 2); assert.equal(x.plant, false);
});
