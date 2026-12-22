// 폴리 스튜디오 그림자: 값 읽기·기본 켬·범위(가까우면 선명, 멀면 배치 전체, 격자 맞춤)
import test from 'node:test';
import assert from 'node:assert/strict';
import { normShadow, fitShadow, SHADOW_MAP } from '../studio/shadow-core.mjs';
import { studioShadows } from '../studio/shadow-pref.mjs';

const B = { minX: -60, maxX: 60, minZ: -40, maxZ: 40 };
const look = (az, el) => [-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)];

test('값 읽기와 기본값(켬)', () => {
  assert.equal(normShadow('1'), true); assert.equal(normShadow('off'), false); assert.equal(normShadow('x'), null); assert.equal(normShadow(null), null);
  assert.equal(studioShadows(), true);
});
test('가까이 보면 좁고 선명하게, 멀면 배치 상자 전체', () => {
  const near = fitShadow([0, 6, 10], look(0, 0.5), B), far = fitShadow([0, 120, 160], look(0, 0.64), B);
  assert.ok(near.R < 50 && near.texel < 0.05, `가까움 R ${near.R}`);
  assert.ok(near.R >= 6 / Math.sin(0.5) * 2.4, '보는 곳 둘레를 덮음');
  assert.ok(far.R > Math.hypot(60, 40) && far.R < 90, `멂 R ${far.R}`);
  assert.ok(Math.hypot(far.x, far.y, far.z) < 0.2, '배치 가운데');
  assert.ok(near.normalBias < far.normalBias && far.normalBias <= 0.12);
});
test('조금 움직이면 범위는 그대로이고 자리는 그림자 픽셀 단위로만 옮김', () => {
  const a = fitShadow([0, 6, 10], look(0, 0.5), B), b = fitShadow([0.004, 6, 10], look(0, 0.5), B);
  assert.equal(a.R, b.R); assert.equal(a.texel, (2 * a.R) / SHADOW_MAP);
  const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert.ok(d < 0.006 || Math.abs(d - a.texel) < a.texel * 0.5, `옮김 ${d}`);
});
test('수평에 가까운 시선(1인칭)도 유한', () => {
  const f = fitShadow([0, 1.2, 0], [0, 0, -1], B);
  for (const k of ['x', 'y', 'z', 'R', 'texel']) assert.ok(Number.isFinite(f[k]), k);
});
