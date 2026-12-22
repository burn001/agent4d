// 컨텍스트 게이지 순수 규칙: 급락 감지·패널 메모·게이지 대상·문구·기준선·mock 합성. 신호 열화는 폐지 — 과열 단계는 heat.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  gaugeLevel, isCtxDrop, ctxNote, bandOf, NOTE_BANDS, pickGaugeNode, ctxShort, ctxTitle, fmtTokens, heatName, baseOf, grownOf, FALLBACK_BASE,
} from '../ctx-core.mjs';
import { MockCtx, MOCK_LIMIT, SUB_TIERS } from '../ctx-mock.mjs';
import { heatStageOf } from '../heat-core.mjs';

const C = (pct, extra = {}) => ({ used: pct * 2000, limit: 200000, pct, estimated: false, basis: 'family', ...extra });

// (2026-12-09) 색·패널 줄·급락은 과열 단계와 같은 기준 — autocompact 기준(창의 40%) 대비 %. 숫자(pct)는 창 대비 그대로
test('게이지 색: 과열 단계를 따름(창 대비 28% 과열 → warn · 36% 위험 → danger)', () => {
  assert.deepEqual([11.9, 27.9, 28, 35.9, 36, 90].map(gaugeLevel), ['ok', 'ok', 'warn', 'warn', 'danger', 'danger']);
  assert.equal(gaugeLevel(null), 'none');
  for (const p of [5, 12, 20, 28, 33, 36, 40, 70]) assert.equal(gaugeLevel(p), ['ok', 'ok', 'warn', 'danger'][heatStageOf(p)], `${p}%`);
});


test('급락 감지: compact 같은 큰 하락만, 작은 흔들림·낮은 구간은 아님', () => {
  assert.equal(isCtxDrop(C(85), C(12)), true);
  assert.equal(isCtxDrop(C(40), C(22)), true);
  assert.equal(isCtxDrop(C(60), C(50)), false);   // 10%p
  assert.equal(isCtxDrop(C(11.9), C(2)), false);  // 이전이 창 12%(기준 대비 30%) 미만
  assert.equal(isCtxDrop(C(50), C(36)), false);   // 이전의 70% 보다 높음
  assert.equal(isCtxDrop(C(16), C(9)), true);     // 기준 대비 40 → 22.5(17.5%p) — 낮은 수동 compact 도 잡음
  assert.equal(isCtxDrop(C(20), C(15)), false);   // 기준 대비 12.5%p(15%p 미만)
  assert.equal(isCtxDrop(C(39), C(4)), true);     // autocompact 직후 모양
  assert.equal(isCtxDrop(null, C(5)), false);
});

test('패널 메모: 과열 단계 경계(창 12·28·36%)를 넘을 때와 급락만', () => {
  assert.deepEqual(NOTE_BANDS, [12, 28, 36]);
  assert.deepEqual([0, 11.9, 12, 20, 28, 36, 90].map(bandOf), [0, 0, 1, 1, 2, 3, 3]);
  assert.equal(ctxNote(C(16), C(18)), null);
  assert.deepEqual(ctxNote(C(27), C(29)), { kind: 'up', pct: 29, level: 'warn', stage: 2 });
  assert.equal(ctxNote(C(29), C(30)), null);
  assert.deepEqual(ctxNote(C(35), C(37)), { kind: 'up', pct: 37, level: 'danger', stage: 3 });
  assert.deepEqual(ctxNote(C(37), C(4)), { kind: 'drop', from: 37, to: 4 });
  assert.deepEqual(ctxNote(null, C(22)), { kind: 'up', pct: 22, level: 'ok', stage: 1 });
});

test('게이지 대상: 포커스 → 단일 세션 루트 → 고른 세션 → 범위 안 최고', () => {
  const nodes = new Map([
    ['s:a', { id: 's:a', kind: 'main', projectId: 'p1', meta: { ctx: C(30) } }],
    ['s:b', { id: 's:b', kind: 'main', projectId: 'p2', meta: { ctx: C(80) } }],
    ['a:x', { id: 'a:x', kind: 'subagent', parentId: 's:a', projectId: 'p1', meta: { ctx: C(95) } }],
    ['b:y', { id: 'b:y', kind: 'bash-bg', parentId: 's:a', meta: {} }],
  ]);
  const roots = [{ sessionId: 'a' }, { sessionId: 'b' }];
  assert.deepEqual(pickGaugeNode({ nodes, focusId: 'a:x', streamAll: true, roots }), { id: 'a:x', why: 'focus' });
  assert.deepEqual(pickGaugeNode({ nodes, focusId: 'b:y', root: 's:a' }), { id: 's:a', why: 'root' });
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'session', sessionId: 'a' }, roots }), { id: 's:a', why: 'session' });
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'all' }, roots }), { id: 's:b', why: 'max' });
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'project', projectId: 'p1' }, roots }), { id: 's:a', why: 'max' });
  assert.equal(pickGaugeNode({ nodes: new Map(), root: 's:z' }), null);
});

test('§39.9 게이지 대상: /clear 앞 세션(지난 메인)의 큰 값은 최고 후보에서 빠지고 live 루트만', () => {
  // 실측 모양(2026-10-24): 옛 3e2b 40.9%(recent) · 새 b076 11.1%(live, clearedFrom 3e2b) · 다른 프로젝트 9.1%(live)
  const nodes = new Map([
    ['s:old', { id: 's:old', kind: 'main', projectId: 'w', meta: { ctx: C(40.9) } }],
    ['s:new', { id: 's:new', kind: 'main', projectId: 'w', meta: { clearedFrom: 'old', ctx: C(11.1) } }],
    ['s:alr', { id: 's:alr', kind: 'main', projectId: 'q', meta: { ctx: C(9.1) } }],
  ]);
  const roots = [
    { sessionId: 'old', projectId: 'w', live: false, tier: 'recent' },
    { sessionId: 'alr', projectId: 'q', live: true, tier: 'live' },
    { sessionId: 'new', projectId: 'w', live: true, tier: 'live' },
  ];
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'project', projectId: 'w' }, roots }), { id: 's:new', why: 'max' });
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'all' }, roots }), { id: 's:new', why: 'max' });
  // /clear 직후 새 세션에 아직 응답(값)이 없으면 옛 값을 보이지 않고 비운다(—)
  const fresh = new Map(nodes); fresh.set('s:new', { id: 's:new', kind: 'main', projectId: 'w', meta: { clearedFrom: 'old' } });
  assert.equal(pickGaugeNode({ nodes: fresh, streamAll: true, sel: { scope: 'project', projectId: 'w' }, roots }), null);
  // 새 루트가 아직 허브에 안 붙었어도(옛 루트가 live 로 남은 짧은 틈) clearedFrom 이 없으면 옛 값 — 붙는 순간 바뀐다
  // 고른 세션이 옛 세션이면 사용자가 고른 것이므로 그대로
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'session', sessionId: 'old' }, roots }), { id: 's:old', why: 'session' });
  // live 루트가 하나도 없으면(모두 지난 세션) 예전처럼 그중 최고 — 단 /clear 로 이어진 앞 세션은 빼고
  const past = roots.map((r) => ({ ...r, live: false, tier: 'recent' }));
  assert.deepEqual(pickGaugeNode({ nodes, streamAll: true, sel: { scope: 'all' }, roots: past }), { id: 's:new', why: 'max' });
});

test('표시 문구: 토큰 줄임·추정 표시·툴팁', () => {
  assert.equal(fmtTokens(84_321), '84k');
  assert.equal(fmtTokens(1_000_000), '1M');
  assert.equal(fmtTokens(1_250_000), '1.3M');
  // 2026-12-09: 주 숫자 = 자동 압축 기준(창의 40%) 대비 %, 창 대비 %·토큰을 함께
  assert.equal(ctxShort({ used: 84_000, limit: 200_000, pct: 42, estimated: true }), '105% · 창 42% · 84k/200k?');
  assert.equal(ctxShort({ used: 360_000, limit: 1_000_000, pct: 36, estimated: false }), '90% · 창 36% · 360k/1M');
  assert.match(ctxTitle({ used: 360_000, limit: 1_000_000, pct: 36 }), /^컨텍스트 90%\(자동 압축 기준 대비\) · 창 36% \(360,000 \/ 1,000,000 토큰\)\n/);
  assert.match(ctxTitle(C(37)), /에이전트 과열: 위험/);
  assert.match(ctxTitle(C(29)), /에이전트 과열: 과열/);
  assert.match(ctxTitle(C(20)), /에이전트 과열: 데움/);
  assert.match(ctxTitle(C(10)), /에이전트 과열: 평상/);
  assert.doesNotMatch(ctxTitle(C(92)), /열화|정리 권장/);
  assert.match(ctxTitle({ ...C(20), basis: 'default', estimated: true }), /추정/);
});

test('mock 합성: 결정적, 메인은 오르다 기준 대비 97%(창 38.8%) 넘으면 12%(창 4.8%) 로(급락), 재생 배열은 seq 재부여', () => {
  const nodes = new Map();
  const mc = new MockCtx();
  const add = { type: 'node-add', nodeId: 's:m', ts: 't', node: { id: 's:m', kind: 'main', parentId: null } };
  nodes.set('s:m', add.node);
  const first = mc.after(add, (id) => nodes.get(id));
  assert.equal(first[0].patch.meta.ctx.pct, 2.4); // 기준 대비 6%
  let last = 2.4, drops = 0, top = 0;
  for (let i = 0; i < 200; i++) {
    const [u] = mc.after({ type: 'text', nodeId: 's:m', ts: 't' }, (id) => nodes.get(id));
    const p = u.patch.meta.ctx.pct;
    if (isCtxDrop({ pct: last }, { pct: p })) { drops++; assert.equal(p, 4.8); }
    last = p; top = Math.max(top, p);
  }
  assert.ok(drops >= 1);
  assert.ok(top <= 38.8 && heatStageOf(top) === 3, `메인 최고 ${top}% — 위험까지 오르고 autocompact(40%) 앞에서 compact`);
  assert.equal(mc.after({ type: 'output', nodeId: 's:m' }, (id) => nodes.get(id)).length, 0);
  const evs = new MockCtx().inject([{ seq: 1, ts: 'a', ...add }, { seq: 2, ts: 'b', type: 'tool-start', nodeId: 's:m' }]);
  assert.deepEqual(evs.map((e) => e.seq), [1, 2, 3, 4]);
  assert.equal(evs[3].patch.meta.ctx.used, Math.round(MOCK_LIMIT * 0.4 * 0.07));
  // 전체 보기: 메인마다 다른 시작 수준
  const ov = new MockCtx({ roots: true });
  const snap = ov.seed({ nodes: ['s:1', 's:2', 's:3', 's:4', 's:5', 's:6'].map((id) => ({ id, kind: 'main', meta: {} })) });
  assert.ok(new Set(snap.nodes.map((n) => n.meta.ctx.pct)).size >= 2);
});

test('영어 화면(§86): 툴팁·과열 단계 이름·창 근거·천 단위(Intl)', async () => {
  const { _setLangForTest } = await import('../i18n.mjs');
  _setLangForTest('en');
  try {
    const t = ctxTitle({ used: 184_000, limit: 200_000, pct: 92, basis: 'default', estimated: true });
    assert.match(t, /^Context 230% of the autocompact point · 92% of the window \(184,000 \/ 200,000 tokens\)\nWindow size: no evidence → default 200k \(estimated\)\nAgent heat: Critical\n/);
    assert.equal(heatName(1), 'Warming');
    assert.equal(ctxShort({ used: 72_000, limit: 200_000, pct: 36 }), '90% · win 36% · 72k/200k');
    assert.equal(ctxTitle(null), 'No context data');
  } finally { _setLangForTest('ko'); }
  assert.equal(heatName(heatStageOf(30)), '과열'); // 창 30% = 기준 대비 75%
});

test('기준선(카드·툴팁 표시): 서버 base → 본 최솟값 → min(지금, 60k)', () => {
  assert.equal(baseOf({ used: 150_000, base: 63_000 }), 63_000);
  assert.equal(baseOf({ used: 150_000 }, 70_000), 70_000);
  assert.equal(baseOf({ used: 150_000 }), FALLBACK_BASE);
  assert.equal(baseOf({ used: 20_000 }), 20_000);
  assert.equal(grownOf({ used: 150_000, base: 63_000 }), 87_000);
  assert.equal(grownOf(null), 0);
});

test('§127 mock: 하위 에이전트는 나타난 순서대로 오름·기준 대비 60·80·95%(창 24·32·38%) 갈래, ?ctx= 고정이면 메인은 그대로', () => {
  assert.deepEqual(SUB_TIERS, [null, 0.6, 0.8, 0.95]);
  const nodes = new Map();
  const mc = new MockCtx({ mainStart: 0.85, mainStep: 0 });
  const get = (id) => nodes.get(id);
  const addEv = (m, id, kind, parentId) => { const node = { id, kind, parentId }; nodes.set(id, node); return m.after({ type: 'node-add', nodeId: id, ts: 't', node }, get)[0].patch.meta.ctx.pct; };
  assert.equal(addEv(mc, 's:m', 'main', null), 34); // ?ctx=85 = 기준 대비 85%(과열)
  assert.equal(heatStageOf(34), 2);
  const subs = ['a:1', 'a:2', 'a:3', 'a:4', 'a:5', 'a:6'].map((id) => addEv(mc, id, 'subagent', 's:m'));
  assert.ok(subs[0] < 8 && subs[4] < 8);
  assert.deepEqual([subs[1], subs[2], subs[3], subs[5]], [24, 32, 38, 24]);
  assert.deepEqual(subs.map(heatStageOf), [0, 1, 2, 3, 0, 1]);
  // 메인은 ?ctx= 고정 — 응답이 와도 갱신 없음, 60·80% 갈래도 머묾, 95% 갈래는 기어 올라 99% 넘으면 compact(식음)
  for (const id of ['s:m', 'a:2', 'a:3']) assert.equal(mc.after({ type: 'text', nodeId: id }, get).length, 0);
  let p = 38, dropped = false;
  for (let i = 0; i < 40 && !dropped; i++) { const n = mc.after({ type: 'text', nodeId: 'a:4' }, get)[0].patch.meta.ctx.pct; if (n < p) dropped = true; p = n; }
  assert.ok(dropped && p === 4.8);
  // 결정적: 같은 순서면 같은 값
  const mc2 = new MockCtx({ mainStart: 0.85, mainStep: 0 });
  const again = ['a:1', 'a:2', 'a:3', 'a:4'].map((id) => addEv(mc2, id, 'subagent', 's:m'));
  assert.deepEqual(again, subs.slice(0, 4));
});

test('창을 모르는 모델(basis unknown, limit·pct null): 비율·패널 줄·과열 없이 토큰 수만', async () => {
  const { heatOf, NO_HEAT } = await import('../heat-core.mjs');
  const U = { used: 179_000, limit: null, pct: null, estimated: false, basis: 'unknown' };
  assert.equal(gaugeLevel(U.pct), 'none');
  assert.equal(ctxNote(null, U), null);
  assert.equal(ctxNote(C(85), U), null);
  assert.equal(isCtxDrop(C(85), U), false);
  assert.equal(heatOf(U), NO_HEAT);
  const s = ctxShort(U);
  assert.ok(s.startsWith('179k · ') && !s.includes('%') && !s.includes('?'), s);
  const t = ctxTitle(U);
  assert.ok(t.includes('179,000') && !t.includes('null'), t);
});

test('§127.2 한 기준: 게이지 색·패널 구간·흐름 고리 색·카드 표·생각 풍선이 모두 heatStageOf 와 같은 자리에서 바뀜', async () => {
  const { ctxTone, ctxFrac } = await import('../flowview/shape-core.mjs');
  const { HEAT_STAGES, ctxEffPctOf } = await import('../heat-core.mjs');
  const { thoughtOf } = await import('../voxel/quip-core.mjs');
  for (let p = 0; p <= 60; p += 0.25) {
    const s = heatStageOf(p);
    assert.equal(bandOf(p), s, `bandOf ${p}`);
    assert.equal(gaugeLevel(p), ['ok', 'ok', 'warn', 'danger'][s], `gaugeLevel ${p}`);
    assert.equal(ctxTone(ctxFrac({ meta: { ctx: { used: p, limit: 100 } } })), Math.min(2, s), `ctxTone ${p}`);
    let row = 0; for (const x of HEAT_STAGES) if (p >= x.winMin) row = x.stage;
    assert.equal(row, s, `카드 표 ${p}`);
    const q = thoughtOf({ state: 'seated', status: 'active', fails: 0, ctxPct: ctxEffPctOf({ pct: p }) }, 0);
    assert.equal(q === 'ctx.90' ? 3 : q === 'ctx.70' ? 2 : null, s >= 2 ? s : null, `생각 풍선 ${p}`);
  }
});

test('2026-12-09 표기: 주 숫자·막대 = 자동 압축 기준 대비 %(막대만 100 에서 자름), 세션 표식·패널 숫자도 같은 축', async () => {
  const { ctxPctText, ctxBarPct, ctxAcPct } = await import('../ctx-core.mjs');
  const { acPctOf, AUTOCOMPACT_PCT } = await import('../heat-core.mjs');
  const { sessBadgeHtml } = await import('../session-core.mjs');
  assert.equal(AUTOCOMPACT_PCT, 40);
  assert.equal(acPctOf(36), 90); assert.equal(acPctOf(4.8), 12); assert.equal(acPctOf(50), 125); assert.equal(acPctOf(null), null); assert.equal(acPctOf(-1), 0);
  assert.equal(ctxPctText(C(36)), '90%');
  assert.equal(ctxPctText(C(2)), '5%');
  assert.equal(ctxPctText(C(1.4)), '3.5%');
  assert.equal(ctxPctText(C(50)), '125%'); // 넘으면 그대로 적는다
  assert.equal(ctxBarPct(C(36)), 90);
  assert.equal(ctxBarPct(C(50)), 100); // 막대는 100 에서 자름
  assert.equal(ctxBarPct({ used: 1, limit: null, pct: null }), 0);
  assert.equal(ctxAcPct(null), null);
  assert.equal(ctxPctText({ used: 1, limit: null, pct: null }), '—');
  // 게이지 숫자가 과열 단계표와 같은 축: 숫자 30·70·90 에서 단계가 바뀜
  for (const [w, s] of [[11.9, 0], [12, 1], [28, 2], [36, 3]]) assert.equal(heatStageOf(w), s, `창 ${w}%`);
  const b = sessBadgeHtml(0, { used: 72_000, limit: 200_000, pct: 36 });
  assert.match(b, />90%<\/span>/);
  assert.match(b, /title="[^"]*90% · 창 36% · 72k\/200k/);
});

test('2026-12-09 표기: ?ctx=·mock 수준이 화면 숫자와 일치(수준 85 → 게이지 85%)', async () => {
  const { ctxPctText } = await import('../ctx-core.mjs');
  const { winPctOf } = await import('../heat-core.mjs');
  for (const lv of [6, 30, 60, 80, 85, 95, 97]) assert.equal(ctxPctText({ pct: Math.round(winPctOf(lv) * 10) / 10, limit: 200_000, used: 1 }), lv + '%', `수준 ${lv}`);
  const mc = new MockCtx();
  const nodes = new Map([['s:m', { id: 's:m', kind: 'main', parentId: null }]]);
  const [u] = mc.after({ type: 'node-add', nodeId: 's:m', ts: 't', node: nodes.get('s:m') }, (id) => nodes.get(id));
  assert.equal(ctxPctText(u.patch.meta.ctx), '6%'); // mock 메인 시작 수준 6 = 화면 6%
});
