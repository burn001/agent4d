// 셰이더 비동기 컴파일: 첫 그리기·스냅숏 뒤 compileAsync 동안 그리기를 건너뜀, 실패·없음·오래 걸림이면 그냥 그림
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glWarm, GL_WARM } from '../gl-warm.mjs';

function fake({ compile = true } = {}) {
  const r = { draws: 0, compiles: 0, resolve: null, render() { this.draws++; } };
  if (compile) r.compileAsync = () => { r.compiles++; return new Promise((res, rej) => { r.resolve = res; r.reject = rej; }); };
  return r;
}
const tick = () => new Promise((r) => setImmediate(r));

test('§166 첫 그리기는 미리 컴파일이 끝날 때까지 건너뛰고, 다시(again) 부르면 한 번 더', async () => {
  const r = fake(); const w = glWarm(r, { now: () => 0 });
  r.render({}, {}); r.render({}, {});
  assert.equal(r.draws, 0); assert.equal(r.compiles, 1); assert.equal(w.state(), 'compiling');
  r.resolve(); await tick();
  r.render({}, {}); assert.equal(r.draws, 1);
  w.again(); r.render({}, {}); assert.equal(r.compiles, 2); assert.equal(r.draws, 1);
  r.reject(new Error('x')); await tick();
  r.render({}, {}); assert.equal(r.draws, 2, '실패해도 그린다');
  assert.equal(glWarm(r), w, '한 번만 감싼다');
});

test('§166 compileAsync 가 없거나 오래 걸리면 그냥 그린다', () => {
  const r0 = fake({ compile: false }); glWarm(r0);
  r0.render({}, {}); assert.equal(r0.draws, 1);
  let t = 0; const r = fake(); glWarm(r, { now: () => t });
  r.render({}, {}); assert.equal(r.draws, 0);
  t = GL_WARM.MAX_MS + 1; r.render({}, {}); assert.equal(r.draws, 1);
});
