// 웹 빌드 지문 — 서버의 웹 파일이 바뀌면 열린 화면 자동 새로고침(지문·안정 확인·ctl-hello/ctl-build 알림)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { webFingerprint, WebBuild } from '../web-build.mjs';
import { ControlHub } from '../control.mjs';

function tmpWeb() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ccviz-webbuild-'));
  fs.mkdirSync(path.join(d, 'sub')); fs.mkdirSync(path.join(d, 'test'));
  fs.writeFileSync(path.join(d, 'app.js'), 'a'); fs.writeFileSync(path.join(d, 'sub', 'x.mjs'), 'x'); fs.writeFileSync(path.join(d, 'test', 't.test.mjs'), 't');
  return d;
}
const touch = (f, s, ms) => { fs.writeFileSync(f, s); const t = new Date(ms); fs.utimesSync(f, t, t); };

test('§165 지문: 웹 파일 내용·크기·수정 시각·버전이 바뀌면 달라지고, 점 파일·test/ 는 무시', () => {
  const d = tmpWeb();
  try {
    const a = webFingerprint(d, '1.0.0');
    assert.match(a, /^[0-9a-f]{12}$/);
    assert.equal(webFingerprint(d, '1.0.0'), a, '같은 파일 = 같은 지문');
    assert.notEqual(webFingerprint(d, '1.0.1'), a, '버전');
    touch(path.join(d, 'test', 't.test.mjs'), 'tt', Date.now() + 5000);
    fs.writeFileSync(path.join(d, '.hidden'), 'h');
    assert.equal(webFingerprint(d, '1.0.0'), a, 'test/·점 파일은 무시');
    touch(path.join(d, 'sub', 'x.mjs'), 'xy', Date.now() + 9000);
    assert.notEqual(webFingerprint(d, '1.0.0'), a, '하위 폴더 파일');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('§165 감시: 새 지문이 두 번 연속 같을 때만 알림(고치는 도중엔 안 함) · 화면이 없으면 확인 안 함', () => {
  let v = 'A', active = true; const seen = [];
  const w = new WebBuild({ root: '/x', pollMs: 0, fingerprint: () => v, active: () => active, onChange: (b) => seen.push(b) });
  assert.equal(w.id, 'A');
  assert.equal(w.poll(), false);
  v = 'B'; assert.equal(w.poll(), false, '처음 본 새 값은 후보');
  v = 'C'; assert.equal(w.poll(), false, '또 바뀜 — 아직 고치는 중');
  assert.equal(w.poll(), true); assert.deepEqual(seen, ['C']); assert.equal(w.id, 'C');
  active = false; v = 'D'; w.poll(); w.poll();
  assert.deepEqual(seen, ['C'], '화면이 없으면 확인하지 않음');
  w.stop();
});

function fakeConn() {
  const out = [];
  const listeners = {};
  const req = { headers: {}, socket: { remoteAddress: '127.0.0.1' }, on: (ev, f) => { listeners[ev] = f; } };
  const res = { headersSent: true, writableEnded: false, destroyed: false, statusCode: 200, write: (s) => { out.push(s); return true; }, on: () => {} };
  return { req, res, out, close: () => listeners.close && listeners.close() };
}
const events = (out, name) => out.join('').split('\n\n').filter((b) => b.includes(`event: ${name}`)).map((b) => JSON.parse(b.split('\n').find((l) => l.startsWith('data: ')).slice(6)));

test('§165 ControlHub: ctl-hello 에 build, 바뀌면 연결된 모든 화면에 ctl-build', () => {
  const hub = new ControlHub({ log: () => {} });
  hub.setBuild('aaaaaaaaaaaa');
  const c1 = fakeConn(), c2 = fakeConn();
  hub.attach(c1.req, c1.res, new URL('http://x/events?client=abcd12-ab'));
  hub.attach(c2.req, c2.res, new URL('http://x/events?client=efgh34-cd'));
  assert.equal(events(c1.out, 'ctl-hello')[0].build, 'aaaaaaaaaaaa');
  assert.equal(hub.setBuild('aaaaaaaaaaaa'), 0, '같은 값이면 알리지 않음');
  assert.equal(hub.setBuild('bbbbbbbbbbbb'), 2);
  assert.equal(events(c1.out, 'ctl-build')[0].build, 'bbbbbbbbbbbb');
  assert.equal(events(c2.out, 'ctl-build')[0].build, 'bbbbbbbbbbbb');
  // 서버 재기동 뒤 다시 연결 = 새 ctl-hello 에 새 build
  const c3 = fakeConn();
  hub.attach(c3.req, c3.res, new URL('http://x/events?client=abcd12-ab'));
  assert.equal(events(c3.out, 'ctl-hello')[0].build, 'bbbbbbbbbbbb');
});
