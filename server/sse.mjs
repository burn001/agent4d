// SSE 송신·heartbeat
import { externalEv, externalSnap } from './artifacts.mjs'; // 외부 링크: 작업 대상 경로 접기
import { SseOut } from './sse-out.mjs'; // 이벤트 몰림 조절(병합·backpressure·넘치면 snapshot · 몰림 모드 정리·batch)
const PING_MS = 15_000;

export function sseHeaders(extra = {}) {
  return {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
    ...extra,
  };
}

export function formatEvent(event, data, id) {
  let s = '';
  if (event) s += `event: ${event}\n`;
  if (id != null) s += `id: ${id}\n`;
  s += `data: ${JSON.stringify(data)}\n\n`; // JSON.stringify 는 줄바꿈을 \n 으로 이스케이프 → 한 줄
  return s;
}

/** 묶음 이벤트(`event: batch`, data {events:[…]}, id = 마지막 seq) — 받을 줄 아는 웹(`&batch=1`)에만. 아니면 이벤트마다 ev */
function batchOf(url, X) {
  if (url.searchParams.get('batch') !== '1') return null;
  return (evs, id) => formatEvent('batch', { events: evs.map(X) }, id);
}

/**
 * /events 처리. manager 는 resolve/acquire/release/onAuto 를 가진다.
 * @param {{headers?:object}} opts
 */
export async function handleEvents(req, res, url, manager, opts = {}) {
  const param = url.searchParams.get('session') || 'auto';
  const sinceRaw = url.searchParams.get('since') ?? req.headers['last-event-id'];
  const since = sinceRaw != null && sinceRaw !== '' ? Number(sinceRaw) : NaN;

  let sid = await manager.resolve(param);
  let rt = null;
  if (sid) {
    try { rt = await manager.acquire(sid); } catch { rt = null; }
  }
  if (!rt) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', ...(opts.headers || {}) });
    res.end(JSON.stringify({ error: 'not_found' }));
    return;
  }

  req.socket.setNoDelay?.(true);
  req.socket.setTimeout?.(0);
  res.writeHead(200, sseHeaders(opts.headers));
  res.write('retry: 3000\n\n');

  let closed = false;
  let unsub = null;
  const X = wrapX(opts.external ? externalEv : (e) => e, opts.clean), XS = wrapX(opts.external ? externalSnap : (s) => s, opts.clean);
  const snapOf = (g) => formatEvent('snapshot', XS(g.snapshot()), g.lastSeq);
  const out = new SseOut(res, { format: (e) => formatEvent('ev', X(e), e.seq), formatBatch: batchOf(url, X), resync: () => snapOf(rt.graph), ...(opts.sseOut || {}) });
  const write = (s) => { if (!closed) out.raw(s); };
  const send = (e) => { if (!closed) out.event(e); };

  const attach = (runtime, allowSince) => {
    const g = runtime.graph;
    const evs = allowSince ? g.eventsSince(since) : null;
    if (evs) for (const e of evs) send(e);
    else write(snapOf(g));
    unsub = g.subscribe(send);
  };
  attach(rt, true);
  const limitsOff = attachLimits(write, opts.limits);
  const memOff = attachMem(write, opts.mem);

  let autoUnsub = null;
  if (param === 'auto' && manager.onAuto) {
    autoUnsub = manager.onAuto(async (newSid) => {
      if (closed || newSid === sid) return;
      let next;
      try { next = await manager.acquire(newSid); } catch { return; }
      if (closed) { manager.release(next); return; }
      unsub?.();
      manager.release(rt);
      rt = next; sid = newSid;
      write(formatEvent('root', { sessionId: newSid }));
      attach(rt, false);
    });
  }

  const ping = setInterval(() => write(': ping\n\n'), PING_MS);
  const guardOff = attachGuard(res, opts.guard, () => cleanup());
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    guardOff();
    out.close();
    unsub?.();
    autoUnsub?.();
    limitsOff();
    memOff();
    manager.release(rt);
  };
  req.on('close', cleanup);
  res.on('error', cleanup);
}

/** 정리 함수를 X 뒤에 붙인다(없으면 X 그대로) */
function wrapX(X, clean) { return clean ? (e) => clean(X(e)) : X; }

/** 공유 링크 연결 감시: guard 가 거짓(폐기·만료)이 되면 스트림을 닫는다. 5초마다 확인 */
function attachGuard(res, guard, onEnd) {
  if (typeof guard !== 'function') return () => {};
  const iv = setInterval(() => {
    let ok = false;
    try { ok = !!guard(); } catch { ok = false; }
    if (!ok) { clearInterval(iv); try { res.end(); } catch {} onEnd(); }
  }, 5000);
  iv.unref?.();
  return () => clearInterval(iv);
}

/** 3차: 연결 직후 limits 한 번 + 값이 바뀔 때. id 없음. 보는 사람 수에 넣는다 */
function attachLimits(write, limits) {
  if (!limits) return () => {};
  const offViewer = limits.addViewer();
  let off = () => {};
  Promise.resolve(limits.get({ waitMs: 0 })).then((cur) => write(formatEvent('limits', cur))).catch(() => {});
  off = limits.onChange((cur) => write(formatEvent('limits', cur)));
  return () => { off(); offViewer(); };
}

/** 시스템 메모리: 연결 직후 지금 값 한 번 + 의미 있게 바뀔 때. 값만({used,total,pct}), id 없음 */
function attachMem(write, mem) {
  if (!mem) return () => {};
  const cur = mem.current();
  if (cur) write(formatEvent('mem', cur));
  return mem.onChange((v) => write(formatEvent('mem', v)));
}

/**
 * 3차: /events?scope=all&since=<hseq>. hub 는 OverviewHub. 기본 구독자만(비활성 세션은 장면에 싣지 않는다)
 * snapshot(전체 보기 형식) → ev(id = hseq) · projects · limits · mem · 15초 ping
 */
/** 전체 보기 SSE 가 첫 스냅숏 전에 허브의 첫 계산을 기다리는 최대 시간 */
export const OVERVIEW_FIRST_MS = 1500;

export async function handleOverviewEvents(req, res, url, hub, opts = {}) {
  const sinceRaw = url.searchParams.get('since') ?? req.headers['last-event-id'];
  const since = sinceRaw != null && sinceRaw !== '' ? Number(sinceRaw) : NaN;
  await hub.wake({ budgetMs: opts.firstMs ?? OVERVIEW_FIRST_MS }); // 첫 화면을 큰 세션 읽기에 막히지 않게(나머지는 node-add 로)
  req.socket.setNoDelay?.(true);
  req.socket.setTimeout?.(0);
  res.writeHead(200, sseHeaders(opts.headers));
  res.write('retry: 3000\n\n');
  let closed = false;
  // 공유 링크: keep(허브 이벤트 거르기, 원본으로 판정)·snapFilter·projFilter(범위 거르기) 뒤 clean(데이터 잠금)
  const keep = opts.keep || (() => true);
  const SF = opts.snapFilter || ((s) => s), PF = opts.projFilter || ((p) => p), C = opts.clean || ((x) => x);
  const X = wrapX(opts.external ? externalEv : (e) => e, opts.clean), XS0 = opts.external ? externalSnap : (s) => s;
  const XS = (s) => C(XS0(SF(s)));
  const out = new SseOut(res, { format: (e) => formatEvent('ev', X(e), e.seq), formatBatch: batchOf(url, X), resync: () => formatEvent('snapshot', XS(hub.snapshot()), hub.hseq), ...(opts.sseOut || {}) });
  const write = (s) => { if (!closed) out.raw(s); };
  const send = (e) => { if (!closed && keep(e)) out.event(e); };
  const sub = {
    inactive: false,
    onEvent: send,
    onProjects: (p) => write(formatEvent('projects', C(PF(p)))),
  };
  // 스냅샷과 구독을 같은 틱에 해서 사이 이벤트를 놓치지 않는다
  const evs = hub.eventsSince(since);
  if (evs) for (const e of evs) send(e);
  else write(formatEvent('snapshot', XS(hub.snapshot()), hub.hseq));
  const unsub = hub.subscribe(sub);
  if (evs) write(formatEvent('projects', C(PF({ projects: hub.projectsState.projects, roots: hub.rootsPayload() }))));
  const limitsOff = attachLimits(write, opts.limits);
  const memOff = attachMem(write, opts.mem);
  const ping = setInterval(() => write(': ping\n\n'), PING_MS);
  const guardOff = attachGuard(res, opts.guard, () => cleanup());
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    guardOff();
    out.close();
    unsub();
    limitsOff();
    memOff();
  };
  req.on('close', cleanup);
  res.on('error', cleanup);
}
