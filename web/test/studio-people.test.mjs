// node --test web/test/studio-people.test.mjs   폴리 스튜디오 사람 직원(Kenney Mini Characters)·직원 고르기·다크 탁상 조명
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PEOPLE, LEAD_PEOPLE, STAFF_PEOPLE, personOf, personPlan, overlayPose, typing, ARM_REST, PERSON_H, MODEL_H, SPRINT_AT } from '../studio/people-core.mjs';
import { GESTURES } from '../studio/motion-core.mjs';
import { normCast, CASTS } from '../studio/cast-pref.mjs';
import { lampSpot, pickLights } from '../studio/lamp-core.mjs';

const asset = (p) => new URL('../assets/people/' + p, import.meta.url);
/** GLB 안 클립 이름(JSON 덩어리만 읽음) */
function clipsOf(file) {
  const b = readFileSync(asset(file));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  return new Set((j.animations || []).map((a) => a.name));
}

test('모델: 불러올 GLB·텍스처·라이선스가 다 있고, 팀장(정장)·팀원 목록이 겹치지 않음', () => {
  for (const n of PEOPLE) assert.ok(existsSync(asset(`character-${n}.glb`)), n);
  assert.ok(existsSync(asset('Textures/colormap.png')));
  assert.match(readFileSync(asset('License.txt'), 'utf8'), /Creative Commons Zero, CC0/);
  assert.equal(PEOPLE.length, LEAD_PEOPLE.length + STAFF_PEOPLE.length);
  for (const n of LEAD_PEOPLE) assert.ok(!STAFF_PEOPLE.includes(n));
  assert.ok(!PEOPLE.includes('male-c'), '경찰 모자 차림은 사무실에서 뺌');
});

test('같은 노드 = 같은 사람(해시로 결정), 팀장은 정장 둘 중에서', () => {
  for (const h of [0, 1, 7, 12345, 0xffffffff]) {
    assert.equal(personOf(h), personOf(h));
    assert.ok(STAFF_PEOPLE.includes(personOf(h)));
    assert.ok(LEAD_PEOPLE.includes(personOf(h, true)));
  }
  assert.ok(new Set([...Array(40).keys()].map((h) => personOf(h))).size >= 6, '여러 사람이 고루 나옴');
});

test('동작 계획: 모든 몸짓이 GLB 에 있는 클립으로, 덧씌움은 다 그릴 수 있는 값', () => {
  const clips = clipsOf('character-male-a.glb');
  const all = [null, ...Object.keys(GESTURES)];
  for (const g of all) {
    const P = personPlan({ loco: 'idle', speed: 0, gesture: g });
    assert.ok(clips.has(P.clip), `${g} → ${P.clip}`);
    assert.ok(P.ts > 0);
    if (P.over) {
      for (const t of [0, 0.37, 2.5, 9.1]) {
        const o = overlayPose(P.over, t, 0.4);
        assert.ok(o, P.over);
        for (const [k, v] of Object.entries(o)) {
          assert.equal(v.length, 3); for (const x of v) assert.ok(Number.isFinite(x), `${P.over}.${k}`);
          if (ARM_REST[k]) assert.ok(Math.hypot(...v) > 0.3, '팔 방향 벡터는 0 이 아님');
        }
      }
    }
  }
  // 다른 모델도 같은 클립 이름(뼈 7개 공통 리그)
  for (const n of PEOPLE) { const c = clipsOf(`character-${n}.glb`); for (const k of ['idle', 'walk', 'sprint', 'holding-both', 'emote-yes']) assert.ok(c.has(k), `${n} ${k}`); }
});

test('걷기·뛰기: 세계 속력으로 고르고 재생 속도를 맞춤, 서류·커피는 들고 걸음', () => {
  const w = personPlan({ loco: 'walk', speed: 1.0, gesture: null });
  assert.equal(w.clip, 'walk'); assert.ok(w.ts > 0.6 && w.ts < 1.0);
  const s = personPlan({ loco: 'walk', speed: SPRINT_AT + 0.5, gesture: null });
  assert.equal(s.clip, 'sprint');
  assert.equal(personPlan({ loco: 'run', speed: 1.0, gesture: null }).clip, 'sprint');
  assert.equal(personPlan({ loco: 'walk', speed: 3.5 / 1.3, gesture: null }, 1.3).clip, 'sprint', 'scale 을 곱해 세계 속력으로');
  const c = personPlan({ loco: 'walk', speed: 1, gesture: 'carry' }); assert.equal(c.prop, 'paper'); assert.equal(c.over, 'holdBoth');
  const k = personPlan({ loco: 'walk', speed: 1, gesture: 'coffee' }); assert.equal(k.prop, 'cup');
  assert.equal(personPlan({ loco: 'idle', speed: 0, gesture: 'phone' }).prop, 'phone');
  assert.ok(typing('typeStand') && typing('type') && !typing('coffee'));
});

test('키: 꼬마 비율(머리가 큼)이라 복셀 사람보다 작게', () => {
  assert.ok(PERSON_H < 1.7 && PERSON_H > 1.1);
  assert.ok(Math.abs(MODEL_H - 0.6713) < 0.01);
});

test('직원 고르기: 값 정규화(사람·동물 별칭), 모르는 값은 null', () => {
  assert.deepEqual(CASTS, ['animals', 'people']);
  for (const a of ['people', 'People', 'human', '사람']) assert.equal(normCast(a), 'people');
  for (const a of ['animals', 'critters', '동물']) assert.equal(normCast(a), 'animals');
  for (const a of ['', null, 'robots']) assert.equal(normCast(a), null);
});

test('탁상 조명 자리: 상판 안, effort 스탠드(오른쪽 뒤)와 반대쪽', () => {
  for (const hw of [0.55, 0.65]) {
    const S = lampSpot(hw);
    assert.ok(S.pole.u > 0 && S.pole.u < hw, '왼쪽(+u) 상판 안');
    assert.ok(Math.abs(S.pool.u) + S.pool.r <= hw + 0.05, '빛 웅덩이가 상판을 크게 넘지 않음');
    assert.ok(Math.abs(S.pole.v) < 0.35);
  }
});

test('진짜 빛 고르기: 가까운 켜진 스탠드 n 개, 꺼진 것 제외, 경계에선 지난번 것을 유지', () => {
  const lamps = [...Array(10).keys()].map((i) => ({ key: 'k' + i, x: i, z: 0, on: i !== 1 }));
  const a = pickLights(lamps, 0, 0, 3);
  assert.deepEqual(a.map((l) => l.key), ['k0', 'k2', 'k3']);
  assert.equal(pickLights(lamps, 0, 0, 20).length, 9);
  // 카메라가 조금 움직여 k4 가 k3 보다 아주 조금 가까워져도 지난번 k3 을 유지(깜빡임 방지)
  const near = [{ key: 'a', x: 0, z: 0, on: true }, { key: 'b', x: 1, z: 0, on: true }, { key: 'c', x: 2.0, z: 0, on: true }, { key: 'd', x: 2.05, z: 0, on: true }];
  const prev = new Set(['a', 'b', 'd']);
  assert.deepEqual(pickLights(near, 0, 0, 3, prev).map((l) => l.key).sort(), ['a', 'b', 'd']);
  // 멀리 벗어나면 바뀜
  const far = near.map((l) => (l.key === 'd' ? { ...l, x: 9 } : l));
  assert.deepEqual(pickLights(far, 0, 0, 3, prev).map((l) => l.key), ['a', 'b', 'c']);
});
