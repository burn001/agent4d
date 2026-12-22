// 첫 기동 속도 — 전체 보기 허브가 큰 세션을 다 읽을 때까지 첫 화면을 막지 않음(budgetMs·loading·loaded),
// claude -p 출처 찾기는 셸 도구 줄만 꺼냄(shellLines — 줄을 통째로 쪼개던 것과 같은 답). 합성 데이터만
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OverviewHub } from '../overview.mjs';
import { Graph } from '../graph.mjs';
import { shellLines } from '../launcher.mjs';

function rtOf(sid) {
  const g = new Graph({ rootSessionId: sid });
  const ts = new Date().toISOString();
  g.addNode({ id: `s:${sid}`, parentId: null, kind: 'main', label: sid, startedAt: ts, lastActivityAt: ts, sessionId: sid, depth: 0, meta: {} }, ts);
  return { graph: g };
}

test('§166 허브: budgetMs 만 기다리고 돌아와 붙은 루트만 스냅숏(loading), 나머지는 node-add · 끝나면 projects loaded', async () => {
  let release = null;
  const source = {
    desired: async () => ({ roots: [{ sessionId: 'fast', projectId: 'p', live: true }, { sessionId: 'slow', projectId: 'p', live: true }] }),
    acquire: (sid) => (sid === 'fast' ? Promise.resolve(rtOf(sid)) : new Promise((r) => { release = () => r(rtOf(sid)); })),
    release() {},
    projects: async () => [{ projectId: 'p', name: 'p' }],
  };
  const hub = new OverviewHub({ source, intervalMs: 60_000, sleepMs: 60_000 });
  try {
    const t0 = Date.now();
    await hub.wake({ budgetMs: 80 });
    assert.ok(Date.now() - t0 < 1000, '느린 세션을 기다리지 않음');
    const s1 = hub.snapshot();
    assert.equal(s1.loading, true);
    assert.deepEqual(s1.nodes.map((n) => n.id), ['s:fast']);
    const evs = [], projs = [];
    hub.subscribe({ inactive: false, onEvent: (e) => evs.push(e), onProjects: (p) => projs.push(p) });
    release();
    for (let i = 0; i < 50 && !projs.some((p) => p.loaded); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(evs.some((e) => e.type === 'node-add' && e.nodeId === 's:slow'), '늦은 루트는 node-add 로');
    assert.ok(projs.some((p) => p.loaded), '첫 계산이 끝나면 loaded');
    assert.equal(hub.snapshot().loading, undefined);
  } finally { hub.stop(); }
});

test('§166 shellLines: 셸 도구 줄만, 청크 경계의 미완성 줄을 이어 붙임', () => {
  const L = (name, x) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input: { command: x } }] } });
  const text = [L('Read', 'a'), L('Bash', 'nohup ./run.sh &'), '{"type":"user"}', L('PowerShell', 'Start-Process x'), L('Bash', 'ls')].join('\n') + '\n' + L('Bash', 'tail');
  const all = Buffer.from(text);
  const want = text.split('\n').slice(0, -1).filter((l) => /"name":"(Bash|PowerShell)"/.test(l));
  for (const cut of [0, 7, 40, 150, all.length - 5, all.length]) {
    const c = { rest: '' }, got = [];
    for (const part of [all.subarray(0, cut), all.subarray(cut)]) if (part.length) got.push(...shellLines(c, part, part.length));
    assert.deepEqual(got, want, `cut ${cut}`);
    assert.equal(c.rest, L('Bash', 'tail'), '끝의 미완성 줄은 rest');
  }
});
