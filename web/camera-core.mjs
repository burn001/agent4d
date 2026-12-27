// 자동 카메라의 순수 부분: 후보 판정·대상 고르기·대상 잃음 판정·대체 대상·프레임 점 맞추기.
// three·DOM 에 의존하지 않는다(좌표는 {x,y,z} 만 읽음) — node --test 로 시험한다.
import { runCamBonus, runWorking } from './run-core.mjs'; // 오래 도는 셸 가산점
import { IXFX } from './ix-core.mjs'; // git 붙잡기 잔광 = github 효과 잔광

export const WINDOW = 20;       // 점수 창(초)
export const STALE_DWELL = 3;   // 대상이 끝나거나 조용해졌을 때 이 시간(초)은 머문 뒤(비행 1.6초 포함) 일하는 노드로 넘어간다

export const ENDED = (st) => st === 'done' || st === 'stopped';

/**
 * 자동 카메라 깊이 — 따라가기·포커스(노드 클릭)·섬 투어를 더 가깝게. 3D(camera.js)·2D(flat/camera2d.js) 공용, 조정은 여기서만.
 * 수동 줌 한계(OrbitControls minDistance·2D D_MIN)는 그대로이고, 자동 카메라는 그보다 가까이 가지 않는다(`autoFloor`).
 * - NODE_KIDS: 노드 샷(넓은 구도 아님)에 함께 담는 보이는 자식 수 — 대상에 가까운 순(예전 24개, 순서대로). 활동 자손은 수와 무관하게 늘 담는다
 * - NODE_K: 노드 샷 거리 배율(3D 경계구 거리식에 곱함, 예전 1)
 * - NODE_MIN_R_K: 노드 샷 최소 반지름(minR·2D MIN_R)에 곱함(예전 1 — 노드가 몇 개 안 되면 이 바닥에 걸려 더 못 다가갔다)
 * - NODE_MARGIN_2D: 2D 노드 샷 맞춤 거리 여유(예전 1.1)
 */
export const ZOOM = { NODE_KIDS: 8, NODE_K: 0.85, NODE_MIN_R_K: 0.8, NODE_MARGIN_2D: 1.0 }; // CLUSTER_NODES(섬 샷 = 섬 노드 + 방 모서리)는 shotFitScope 로 대체

/** 자동 카메라 거리 바닥: 수동 줌 최소 거리보다 가까이 가지 않는다 */
export const autoFloor = (d, manualMin) => Math.max(d, manualMin || 0);

/** 노드 샷에 담을 자식: 대상 p 에 가까운 순으로 n 개(같으면 원래 순서) */
export function nearestKids(kids, posOf, p, n) {
  if (kids.length <= n) return kids.slice();
  const d2 = (k) => { const q = posOf(k); return q ? (q.x - p.x) ** 2 + ((q.y || 0) - (p.y || 0)) ** 2 + (q.z - p.z) ** 2 : Infinity; };
  return kids.map((k, i) => [k, d2(k), i]).sort((a, b) => (a[1] - b[1]) || (a[2] - b[2])).slice(0, n).map((x) => x[0]);
}

/** 화면에 보이는 노드인가: 퇴장(gone·exiting)·전체 보기 숨김·다른 프로젝트 희미(scopeK<0.5)·복셀 희미(dim)가 아님 */
export function isShown(v, dim = false) {
  if (!v || dim) return false;
  if (v.hidden || v.gone || (v.exiting != null)) return false;
  if (v.scopeK != null && v.scopeK < 0.5) return false;
  if (v.projOut) return false; // 나가는(숨는) 프로젝트는 페이드가 끝나기 전에도 카메라 후보가 아님
  return true;
}

/**
 * 카메라 대상이 될 수 있는가(= 지금 화면에 보이는가) — 사용자 입력('Follow my prompts')·git 붙잡기·
 * 활동 따라가기·맞춤이 모두 이 판정 하나를 쓴다. 3D camera.js · 2D camera2d.js 공용.
 * - isShown(숨김·퇴장·희미·나가는 프로젝트 아님) + 표시 고르기로 숨긴 세션(hide 에 's:<rootSessionId>' — 복셀은 세션별 projOut 이 없다)
 * - scope = 디렉터 범위 {mode, focusProject, focusSession}: 'all' 이면 세션 선택 = 그 트리, 프로젝트 선택 = 그 섬, 전체 = 섬이 있는 노드.
 *   생략(null)하면 범위는 따지지 않는다(보이는가만). pid = 그 노드의 섬(프로젝트) id
 */
export function camVisible(v, { dim = false, hide = null, scope = null, pid = null } = {}) {
  if (!isShown(v, dim)) return false;
  const rs = v.node && v.node.rootSessionId;
  if (hide && hide.size && rs && hide.has('s:' + rs)) return false;
  if (!scope || scope.mode !== 'all') return true;
  if (scope.focusSession) return rs === scope.focusSession;
  return !!pid && (!scope.focusProject || pid === scope.focusProject);
}

/** 범위 밖·숨긴 노드 자리에 연출(파동·고리·빛 구)을 띄우지 않는다 — 렌더러 vis 항목 기준(페이드로 나가는 중도 안 띄움) */
export function fxShown(v) { return !!v && !v.hidden && !v.gone && !v.projOut; }

/** 지금 활동 중인가: 열린 도구가 있거나, 끝나지 않은 노드가 active 이거나 최근 WINDOW 초 안에 이벤트 */
export function isLive(v, lastEventAt, now, clockMs = Date.now()) {
  const open = v.icons ? v.icons.size || 0 : 0;
  if (open > 0) return true;
  const st = v.node && v.node.status;
  if (ENDED(st)) return false; // 끝난 노드는 곧 퇴장하므로 후보에서 뺀다(마지막 이벤트가 최근이어도)
  if (st === 'active') return true;
  if (runningShell(v, clockMs)) return true; // 조용히 오래 도는 셸(이벤트 없음)
  return lastEventAt != null && now - lastEventAt < WINDOW;
}

/** 점수 = 최근 WINDOW 초 이벤트 수 + 열린 도구 × 2 + (5초 안 새 노드면 5) */
export function scoreOf(times, open, addedAt, now) {
  let n = 0;
  if (times) for (let i = times.length - 1; i >= 0 && now - times[i] < WINDOW; i--) n++;
  const add = addedAt != null && now - addedAt < 5 ? 5 : 0;
  return n + (open || 0) * 2 + add;
}

/**
 * 후보 [id, score] 중 최고 점수. 직전 대상은 건너뛰되, 다음 후보 점수가 0 이면(=조용한 노드) 직전 대상을 유지한다
 * — 예전엔 활동 중인 노드가 하나뿐이면 8초마다 조용한 노드로 넘어가 활동 노드를 놓쳤다.
 */
export function pickBest(list, prevTarget) {
  if (!list || !list.length) return null;
  const s = list.slice().sort((x, y) => (y[1] - x[1]) || (x[0] < y[0] ? -1 : 1));
  let pick = s[0][0];
  if (s.length > 1 && pick === prevTarget && (s[1][1] > 0 || s[0][1] <= 0)) pick = s[1][0];
  return pick;
}

/**
 * 지금 샷을 잃었나. view 는 {has, vis, clusterTarget?, isDim?} 모양.
 * 노드 샷: 사라짐(node-remove)·숨김·퇴장 중·희미. 클러스터 샷: 섬이 사라짐.
 */
export function shotLost(view, shot, dim) {
  if (!shot) return true;
  if (shot.type === 'node') {
    if (!view.has(shot.id)) return true;
    return !isShown(view.vis.get(shot.id), dim ? dim(shot.id) : false);
  }
  if (shot.type === 'cluster') return !(view.clusterTarget && view.clusterTarget(shot.pid));
  return false;
}

export const QUIET = 4;        // 이 시간(초) 동안 이벤트·열린 도구가 없으면 '조용함'

/** 지금 일하는 중인가: 열린 도구가 있거나 QUIET 초 안에 이벤트 */
export function isBusy(v, lastAt, now, clockMs = Date.now()) {
  const open = v && v.icons ? v.icons.size || 0 : 0;
  return open > 0 || (lastAt != null && now - lastAt < QUIET) || runningShell(v, clockMs); // 조용히 도는 셸도 일하는 중
}

/**
 * 고르기 점수: 지금 일하는 노드(열린 도구·QUIET 초 안 이벤트·status active)만 scoreOf, 아니면 0.
 * 예전엔 WINDOW(20초) 창의 이벤트 수를 그대로 써서, 짧은 알림 턴이 끝나 쉬는 섬이 잦은 이벤트 몫으로 20초 넘게 뽑혔다
 * (계속 도는 다른 프로젝트 러너는 열린 도구 ×2 뿐이라 졌다)
 */
export function workScore(v, times, addedAt, lastAt, now, clockMs = Date.now()) {
  const open = v && v.icons ? v.icons.size || 0 : 0;
  const st = v && v.node && v.node.status;
  const run = runningShell(v, clockMs);
  if (!(open > 0 || st === 'active' || run || (lastAt != null && now - lastAt < QUIET))) return 0;
  return scoreOf(times, open, addedAt, now) + (run ? runBonus(v, clockMs) : 0);
}

/**
 * 실행 중 셸(meta.run, 정체 아님)인가 — 박동 이벤트가 없어 이벤트 수 점수로는 늘 0 에 가깝다.
 * clockMs = 렌더러 시계(라이브 = 지금, 재생 = 가상 시계)
 */
export function runningShell(v, clockMs = Date.now()) {
  const n = v && v.node;
  return !!(n && n.meta && n.meta.run) && runWorking(n, clockMs);
}
/** 실행 중 셸 가산점: 경과 30초마다 +1, 상한 6(정체·끝남 0) — run-core runCamBonus */
export function runBonus(v, clockMs = Date.now()) {
  const n = v && v.node;
  return n && n.meta && n.meta.run ? runCamBonus(n, clockMs) : 0;
}

/**
 * 조용해진 대상에서 넘어갈 일하는 노드가 있나: list = [{id, pid, busy}](범위 안 활동 노드), id·pid = 지금 대상(섬 샷이면 id null).
 * 같은 섬에 일하는 노드가 있으면 그 섬 안에서만, 그 섬이 통째로 쉬면 다른 섬의 일하는 노드도 — 반환 'same' | 'other' | null
 */
export function busyAlt(list, id, pid) {
  let other = false;
  for (const x of list) {
    if (x.id === id || !x.busy) continue;
    if (!pid || x.pid === pid) return 'same';
    other = true;
  }
  return other ? 'other' : null;
}

/**
 * 대상이 끝났거나 조용해졌는데(STALE_DWELL 이상 머묾) 다른 노드가 지금 일하고 있으면 넘어간다.
 * 예전엔 8초 박자가 올 때까지 조용한 대상만 확대해 비추고, 일하는 노드는 화면 밖에 있었다.
 */
export function shotStale(v, lastAt, since, now, otherBusy, clockMs = Date.now()) {
  if (!v || !otherBusy || now - since < STALE_DWELL) return false;
  if (isBusy(v, lastAt, now, clockMs)) return false;
  return true;
}

/** 대상이 사라졌을 때 이어서 볼 조상: parentOf(id) 를 따라 올라가 처음 보이는 노드 */
export function shownAncestor(id, parentOf, isShownId, maxDepth = 64) {
  let p = parentOf(id);
  for (let i = 0; p && i < maxDepth; i++) {
    if (isShownId(p)) return p;
    p = parentOf(p);
  }
  return null;
}

const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * 프레임 점 맞추기: pts = [{p:{x,y,z}, r, must?}] 중 must(대상·활동 노드)를 먼저, 나머지는 중심에 가까운 순으로
 * 반지름 rMax 를 넘지 않는 만큼만 넣는다. 첫 점(대상)은 늘 들어간다.
 * → 거리 상한(distMax)에 걸려 경계구가 화면을 넘칠 때, 대상이 화면 밖으로 밀려나던 것을 막는다.
 * 반환 {center:{x,y,z}, r, used}
 */
export function fitFrame(pts, rMax) {
  if (!pts.length) return null;
  const used = [pts[0]];
  const box = { lo: { ...pts[0].p }, hi: { ...pts[0].p } };
  const grow = (b, p) => ({ lo: { x: Math.min(b.lo.x, p.x), y: Math.min(b.lo.y, p.y), z: Math.min(b.lo.z, p.z) }, hi: { x: Math.max(b.hi.x, p.x), y: Math.max(b.hi.y, p.y), z: Math.max(b.hi.z, p.z) } });
  const mid = (b) => ({ x: (b.lo.x + b.hi.x) / 2, y: (b.lo.y + b.hi.y) / 2, z: (b.lo.z + b.hi.z) / 2 });
  const radius = (set, c) => { let r = 0; for (const q of set) r = Math.max(r, d3(q.p, c) + q.r); return r; };
  // 빠른 길: 전부 들어가면 예전 계산(전체 상자 중심·경계구)과 같다
  let all = box;
  for (let i = 1; i < pts.length; i++) all = grow(all, pts[i].p);
  const ca = mid(all), ra = radius(pts, ca);
  if (ra <= rMax) return { center: ca, r: ra, used: pts.length };
  let cur = box;
  const tryAdd = (q) => {
    const nb = grow(cur, q.p);
    const c = mid(nb);
    const r = radius(used.concat([q]), c);
    if (r <= rMax) { used.push(q); cur = nb; return true; }
    return false;
  };
  const rest = pts.slice(1);
  const must = rest.filter((q) => q.must);
  const fill = rest.filter((q) => !q.must);
  const anchor = pts[0].p;
  must.sort((a, b) => d3(a.p, anchor) - d3(b.p, anchor));
  for (const q of must) tryAdd(q);
  const c0 = mid(cur);
  fill.sort((a, b) => d3(a.p, c0) - d3(b.p, c0));
  for (const q of fill) tryAdd(q);
  const center = mid(cur);
  return { center, r: radius(used, center), used: used.length };
}

/**
 * 비행 중 자세: 시선점은 직선 보간, 카메라는 시선점 기준 방향(정규화 보간)·거리(로그 보간)로 옮긴다.
 * 섬 사이처럼 멀리 옮길 때는 가운데에서 살짝 물러나(호) 양쪽이 잠깐이라도 같이 보이게 한다.
 * 예전엔 카메라 위치를 직선 보간해 중간에 시선점에 너무 붙거나 엉뚱한 곳을 보는 프레임이 있었다.
 * 반환 {tgt:{x,y,z}, pos:{x,y,z}} — e=0 이면 출발 자세, e=1 이면 도착 자세와 같다.
 */
export function flightPose(fromTgt, fromPos, toCenter, toDir, toDist, e) {
  const L = (a, b) => a + (b - a) * e;
  const tgt = { x: L(fromTgt.x, toCenter.x), y: L(fromTgt.y, toCenter.y), z: L(fromTgt.z, toCenter.z) };
  let ox = fromPos.x - fromTgt.x, oy = fromPos.y - fromTgt.y, oz = fromPos.z - fromTgt.z;
  const d0 = Math.hypot(ox, oy, oz) || 1e-6;
  ox /= d0; oy /= d0; oz /= d0;
  let dx = L(ox, toDir.x), dy = L(oy, toDir.y), dz = L(oz, toDir.z);
  const dl = Math.hypot(dx, dy, dz);
  if (dl < 1e-6) { dx = toDir.x; dy = toDir.y; dz = toDir.z; } else { dx /= dl; dy /= dl; dz /= dl; }
  const d1 = Math.max(1e-6, toDist);
  const travel = d3(fromTgt, toCenter);
  const hop = Math.min(1.5, travel / (2 * Math.max(d0, d1)));
  const dist = Math.exp(L(Math.log(d0), Math.log(d1))) * (1 + hop * Math.sin(Math.PI * e));
  return { tgt, pos: { x: tgt.x + dx * dist, y: tgt.y + dy * dist, z: tgt.z + dz * dist } };
}

// ---------------- 전체 맞춤(기본 자동 카메라) ----------------

/**
 * 맞춤 상수(3D camera.js·2D flat/camera2d.js 공용, 조정은 여기서만).
 * - M: 화면 여백(가로·세로 각각 화면 반폭·반높이의 6%) — 상단 바·실황 패널은 무대 밖, 하단 타임라인·재생 막대·라벨 자리는 safeBand 로 이미 뺌
 * - NODE_K·NODE_PAD: 맞춤 점 반지름 = 노드 반지름 × NODE_K + NODE_PAD(예전 3D 1.15·0.9, 2D 1.3·1.6 — 패널·라벨 자리를 뭉뚱그린 덧댐이었다)
 * - MIN_R_K: 노드 하나만 남았을 때 바닥 반지름 = 표현의 minR × MIN_R_K(예전 1 — 노드 하나여도 멀리 머물렀다)
 * - PANEL_KEEP: 닫힌 도구 패널 자리를 이 시간(초)만큼 더 담아 둔다(패널이 열리고 닫힐 때마다 줌이 출렁이지 않게). LABEL_KEEP: 노드 라벨(글이 자주 바뀜)은 짧게
 * - GROW: 지금 구도로 필요한 거리가 이 배를 넘을 때만 바로 물러남(여백 6% 안의 작은 넘침은 기다림). HEADROOM: 다시 맞출 때 더 물러나는 여유(예전 1.03 — GROW 가 대신함)
 * - SHRINK: 필요한 거리가 지금의 이 배보다 작은 상태가 2초 이어지면 다가감(예전 0.86 — 14% 헐거워도 그대로였다)
 * - FAST_SHRINK·FAST_HOLD: 필요한 거리가 지금의 FAST_SHRINK 배 아래로 크게 줄면(활성 집합이 바뀜) 2초 대신 FAST_HOLD 초 뒤 다가감
 */
export const FIT = { M: 0.06, NODE_K: 1.1, NODE_PAD: 0.35, MIN_R_K: 0.6, PANEL_KEEP: 4, LABEL_KEEP: 1, PANEL_PAD: 0.12, GROW: 1.03, HEADROOM: 1.0, SHRINK: 0.9, FAST_SHRINK: 0.62, FAST_HOLD: 0.8 };

/** 맞춤에서 '활성' 노드: 끝나지 않았고(done·stopped 아님) 작업 중(active)이거나 열린 도구가 있다 */
export function isFitActive(v, open = 0, clockMs = Date.now()) {
  const st = v && v.node && v.node.status;
  if (ENDED(st)) return false;
  return open > 0 || st === 'active' || runningShell(v, clockMs); // 오래 도는 셸도 활성
}

/** 맞춤 대상 고르기: list = [[id, active]](이미 보이는·범위 안 노드만). 활성이 하나라도 있으면 활성만, 없으면 전부 */
export function pickFitIds(list) {
  const act = list.filter((x) => x[1]).map((x) => x[0]);
  return act.length ? act : list.map((x) => x[0]);
}

/**
 * 조망 샷 맞춤 범위: 전체 보기의 '전체 조망'(overview)·프로젝트 섬(cluster) 샷도 '구도: 전체'와 같은 맞춤 점
 * (범위 안 활성 노드 + 도구 패널·라벨)으로 맞춘다 — 섬 상자·바닥판·작업 대상 층·복셀 방 모서리는 담지 않음(잘려도 됨).
 * 반환 {pid, sid}(null = 그 조건 없음) | null(해당 없음: 노드 샷·맞춤 샷·단일 세션 보기)
 */
export function shotFitScope(shot, scope) {
  if (!shot || !scope || scope.mode !== 'all') return null;
  if (shot.type === 'cluster') return shot.pid ? { pid: shot.pid, sid: null } : null;
  if (shot.type === 'overview') return { pid: scope.focusProject || null, sid: scope.focusSession || null };
  return null;
}

/**
 * 노드별 패널 자리 기억: 노드 기준 화면 평면 오프셋 상자 {x0, x1, y0, y1}(3D = 카메라 오른쪽·위, 2D = 세계 x·z)를
 * 0.5초 칸으로 모아 keep 초 동안의 합집합을 돌려준다 — 짧게 열렸다 닫히는 도구 패널마다 줌이 드나들지 않게.
 */
export class PanelMemo {
  constructor(keep = FIT.PANEL_KEEP, bucket = 0.5) { this.keep = keep; this.bucket = bucket; this.m = new Map(); }
  clear() { this.m.clear(); }
  /** 이번 프레임의 노드 id → 상자(없으면 넣지 않음) */
  put(id, now, b) {
    if (!b) return;
    const k = Math.floor(now / this.bucket);
    let a = this.m.get(id);
    if (!a) { a = []; this.m.set(id, a); }
    const last = a[a.length - 1];
    if (last && last.k === k) { const o = last.b; o.x0 = Math.min(o.x0, b.x0); o.x1 = Math.max(o.x1, b.x1); o.y0 = Math.min(o.y0, b.y0); o.y1 = Math.max(o.y1, b.y1); }
    else a.push({ k, b: { ...b } });
  }
  /** keep 초 안에 본 상자들의 합집합(없으면 null). 오래된 칸은 지운다 */
  get(id, now) {
    const a = this.m.get(id);
    if (!a) return null;
    const k0 = Math.floor((now - this.keep) / this.bucket);
    while (a.length && a[0].k < k0) a.shift();
    if (!a.length) { this.m.delete(id); return null; }
    const u = { ...a[0].b };
    for (let i = 1; i < a.length; i++) { const o = a[i].b; u.x0 = Math.min(u.x0, o.x0); u.x1 = Math.max(u.x1, o.x1); u.y0 = Math.min(u.y0, o.y0); u.y1 = Math.max(u.y1, o.y1); }
    return u;
  }
}

/** 오프셋 상자 b 를 노드 자리 p 기준 네 모서리 점으로(R·U = 화면 오른쪽·위 단위벡터, 2D 는 R=(1,0,0)·U=(0,0,1)) */
export function boxCorners(p, b, R, U, r = FIT.PANEL_PAD) {
  const out = [];
  for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) out.push({ p: { x: p.x + R.x * x + U.x * y, y: (p.y || 0) + R.y * x + U.y * y, z: p.z + R.z * x + U.z * y }, r, panel: true });
  return out;
}

/** 점들의 축 정렬 상자 중심 */
export function boxCenter(pts) {
  if (!pts.length) return { x: 0, y: 0, z: 0 };
  let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity;
  for (const { p } of pts) {
    if (p.x < lx) lx = p.x; if (p.y < ly) ly = p.y; if (p.z < lz) lz = p.z;
    if (p.x > hx) hx = p.x; if (p.y > hy) hy = p.y; if (p.z > hz) hz = p.z;
  }
  return { x: (lx + hx) / 2, y: (ly + hy) / 2, z: (lz + hz) / 2 };
}

/**
 * 시선점 c, 카메라 기저(R 오른쪽·U 위·F 앞, 단위벡터)에서 모든 점 {p, r, e?} 이 화면 안(가로 tanH·세로 tanV, 여백 반영한 반화각 탄젠트)에
 * 들어오는 최소 카메라 거리. 카메라 = c − F·D, 점의 깊이 = D + (p−c)·F.
 * e = {l, r, t, b}(선택): 점 둘레에 화면 크기가 고정된 것(DOM 라벨 등)이 나가는 몫 — 반화각 탄젠트 단위(px × tan(fov/2) / (H/2)).
 * 그 방향의 화면 끝을 그만큼 당겨서 본다(거리가 바뀌어도 화면 크기가 같으므로 세계 반지름으로 넣으면 다가갈 때 과하게 남는다).
 */
const EMIN = 0.15; // 화면 고정 몫이 화면 끝을 이만큼(반화각 비율) 넘게 먹으면 더 줄이지 않음(라벨이 화면보다 넓을 때 무한대 방지)
export function requiredDist(pts, c, R, U, F, tanH, tanV, vOff = 0) {
  let D = 0;
  const vt0 = tanV + vOff, vb0 = tanV - vOff; // vOff: 맞춤 띠 가운데의 세로 자리(반화각 탄젠트, 위) — 띠 위·아래 끝까지
  for (const { p, r, e } of pts) {
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
    const x = dx * R.x + dy * R.y + dz * R.z;
    const y = dx * U.x + dy * U.y + dz * U.z;
    const z = dx * F.x + dy * F.y + dz * F.z;
    let need;
    if (!e && !vOff) need = Math.max((Math.abs(x) + r) / tanH - z, (Math.abs(y) + r) / tanV - z, r - z + 1);
    else {
      const E = e || { l: 0, r: 0, t: 0, b: 0 };
      const hr = Math.max(tanH * EMIN, tanH - E.r), hl = Math.max(tanH * EMIN, tanH - E.l), vt = Math.max(tanV * EMIN, vt0 - E.t), vb = Math.max(tanV * EMIN, vb0 - E.b);
      need = Math.max((x + r) / hr - z, (r - x) / hl - z, (y + r) / vt - z, (r - y) / vb - z, r - z + 1);
    }
    if (need > D) D = need;
  }
  return D;
}

/**
 * 투영 상자 맞춤: 원근에서는 3D 상자 중심이 화면 가운데가 아니라 한쪽이 남는다. 지금 중심·거리로 점들을 투영해
 * 화면 상자(반지름·화면 고정 몫 e 포함)의 가운데가 화면 가운데에 오도록 시선점을 옮기고 거리를 다시 구하기를 iters 번.
 * 결과: 가로나 세로 중 한쪽이 여백(tanH·tanV) 끝까지 꽉 찬다. vOff = 띠 가운데 세로 자리(— 시선점을 나중에 옮기면 원근 때문에
 * 가까운 점이 더 많이 밀려 아래가 비었다). 반환 {c, D}
 */
export function refineFit(pts, c0, R, U, F, tanH, tanV, iters = 3, vOff = 0, mass = false) {
  let c = { x: c0.x, y: c0.y, z: c0.z };
  let D = requiredDist(pts, c, R, U, F, tanH, tanV, vOff);
  for (let it = 0; it < iters && pts.length; it++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { p, r, e } of pts) {
      const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
      const x = dx * R.x + dy * R.y + dz * R.z, y = dx * U.x + dy * U.y + dz * U.z, z = dx * F.x + dy * F.y + dz * F.z;
      const depth = Math.max(1e-3, D + z);
      x0 = Math.min(x0, (x - r) / depth - (e ? e.l : 0)); x1 = Math.max(x1, (x + r) / depth + (e ? e.r : 0));
      y0 = Math.min(y0, (y - r) / depth - (e ? e.b : 0)); y1 = Math.max(y1, (y + r) / depth + (e ? e.t : 0));
    }
    const mx = ((x0 + x1) / 2) * D, my = ((y0 + y1) / 2 - vOff) * D; // 화면(띠) 가운데 어긋남(시선점 깊이 평면의 세계 거리)
    if (Math.abs(mx) < 1e-4 && Math.abs(my) < 1e-4) break;
    c = { x: c.x + R.x * mx + U.x * my, y: c.y + R.y * mx + U.y * my, z: c.z + R.z * mx + U.z * my };
    D = requiredDist(pts, c, R, U, F, tanH, tanV, vOff);
  }
  if (!mass || !pts.length) return { c, D };
  // 시각 무게중심: 에이전트·도구 패널을 화면에서 차지하는 넓이(w, 없으면 노드 r²)로 가중한 투영 중심을 화면(띠) 가운데로.
  // 상자 가운데에서 그쪽으로 옮기되, 다 담는 거리가 MASS_GROW 배를 넘으면 덜 옮김(고정 비율 없음)
  let sw = 0, sx = 0, sy = 0;
  for (const q of pts) {
    const w = q.w != null ? q.w : q.aux ? 0 : q.r * q.r;
    if (!(w > 0)) continue;
    const dx = q.p.x - c.x, dy = q.p.y - c.y, dz = q.p.z - c.z;
    const depth = Math.max(1e-3, D + dx * F.x + dy * F.y + dz * F.z), k = w / (depth * depth);
    sw += k; sx += k * (dx * R.x + dy * R.y + dz * R.z) / depth; sy += k * (dx * U.x + dy * U.y + dz * U.z) / depth;
  }
  if (!(sw > 0)) return { c, D };
  const shx = (sx / sw) * D, shy = (sy / sw - vOff) * D;
  for (const k of [1, 0.75, 0.5, 0.25]) {
    const ck = { x: c.x + (R.x * shx + U.x * shy) * k, y: c.y + (R.y * shx + U.y * shy) * k, z: c.z + (R.z * shx + U.z * shy) * k };
    const Dk = requiredDist(pts, ck, R, U, F, tanH, tanV, vOff);
    if (Dk <= D * MASS_GROW) return { c: ck, D: Dk };
  }
  return { c, D };
}
export const MASS_GROW = 1.15;

/** 화면 px 상자(노드 화면 자리 기준 {x0, x1, y0, y1}, y 아래 +)를 화면 고정 몫 e(단위 = unit px 당 1)로 */
export function pxToE(b, unit) {
  if (!b) return null;
  return { l: Math.max(0, -b.x0) / unit, r: Math.max(0, b.x1) / unit, t: Math.max(0, -b.y0) / unit, b: Math.max(0, b.y1) / unit };
}

/** 앞서 잰 전체 맞춤 구도(f, 그때 상태 a)를 지금 상태 b 에서 그대로 써도 되는가 — 0.1초 안이고 비행 중이 아니며 장면·화면·설정이 그대로일 때만 */
export const FIT_REUSE = 0.1;
export function fitReusable(a, b, f) {
  if (!a || !f || !(f.n > 0) || b.fly || a.fly || !b.c) return false;
  const d = b.now - a.now;
  return d >= 0 && d < FIT_REUSE && a.key === b.key && a.hold === b.hold && a.c === b.c && a.n === b.n && a.settling === b.settling
    && a.fov === b.fov && a.aspect === b.aspect && a.prefs === b.prefs && a.h === b.h && a.min === b.min;
}

/**
 * 맞춤 구도 유지(히스테리시스): 노드 추가·퇴장으로 경계가 조금 바뀌면 움직이지 않는다.
 * - 지금 구도(중심 c·거리 D)로 다 못 담으면(필요 거리 > D × grow) 바로 다시 맞춤(여유 headroom 을 두어 조금 더 멀리)
 * - 필요한 거리가 D × shrink 보다 작은 상태가 hold 초 이어지면 다가감
 * - 이상적인 중심이 D × shift 넘게 벗어난 상태가 hold 초 이어지면 중심만 옮김(거리도 다시 계산)
 * step() 은 바뀌었으면 true.
 */
export class FitHold {
  constructor({ grow = FIT.GROW, shrink = FIT.SHRINK, shift = 0.12, hold = 2.0, headroom = FIT.HEADROOM, maxFreeze = 6, fastShrink = FIT.FAST_SHRINK, fastHold = FIT.FAST_HOLD } = {}) { // 꽉 차게(3% 넘치면 바로 물러남, 10% 넘게 헐거우면 2초 뒤·38% 넘게면 0.8초 뒤 다가감)
    Object.assign(this, { grow, shrink, shift, hold, headroom, maxFreeze, fastShrink, fastHold });
    this.c = null; this.D = 0; this._since = null; this.changes = 0;
  }
  reset() { this.c = null; this.D = 0; this._since = null; this._settle = false; this._frozenAt = null; }
  /**
   * want = {c, D}(이상적인 중심·거리), reqHere = 지금 중심에서 필요한 거리, dmin·dmax = 거리 범위.
   * freeze(퇴장 연출 중): 넘칠 때(새 노드가 화면 밖)만 다시 맞추고, 줄이기·중심 옮기기는 미룬다. 연출이 끝난 첫 걸음에서
   * 한 번만 — 느슨하면 기다리지 않고 바로 — 다시 맞춘다(연출 도중 줌 출렁임 없음). 퇴장이 끊이지 않고 이어져 maxFreeze 초를
   * 넘기면 미루기를 그만두고 평소 규칙(hold)으로 — 바쁜 장면에서 카메라가 영영 줄지 않는 일이 없게
   */
  step(now, want, reqHere, dmin = 0, dmax = Infinity, { freeze = false } = {}) {
    const clamp = (d) => Math.max(dmin, Math.min(dmax, d));
    const commit = () => { this.c = { ...want.c }; this.D = clamp(want.D * this.headroom); this._since = null; this._settle = false; this.changes++; return true; };
    if (!this.c) return commit();
    if (reqHere > this.D * this.grow + 1e-9 && this.D < dmax - 1e-9) return commit();
    if (freeze) {
      if (this._frozenAt == null) this._frozenAt = now;
      if (now - this._frozenAt < this.maxFreeze) { this._settle = true; this._since = null; return false; }
      this._settle = false; // 너무 길게 이어짐: 평소 규칙
    } else this._frozenAt = null;
    const off = Math.hypot(want.c.x - this.c.x, want.c.y - this.c.y, want.c.z - this.c.z);
    const nd = clamp(want.D * this.headroom);
    const loose = nd < this.D * this.shrink || off > this.D * this.shift;
    const settle = this._settle; this._settle = false;
    if (!loose) { this._since = null; return false; }
    if (settle) return commit();
    if (this._since == null) this._since = now;
    // 활성 집합이 바뀌어 필요한 거리가 크게 줄면(fastShrink 배 아래) 짧게만 기다린다
    if (now - this._since >= (nd < this.D * this.fastShrink ? Math.min(this.hold, this.fastHold) : this.hold)) return commit();
    return false;
  }
}

// ---------------- 회차 사이 자리 붙잡기(기동기 루프) ----------------
/**
 * 자율 루프(기동기 → 러너 → 회차 claude -p)는 회차가 끝나는 순간(프로세스 종료) 회차 노드가 맞춤 활성 집합에서 빠지고, 몇 초 뒤
 * 다음 회차가 **같은 사슬 자리**에 뜬다. 그 사이 '구도: 전체'는 기동기·러너만으로 좁혀(필요 거리 약 0.6～0.8배 → FitHold 2초 뒤 다가감)
 * 다음 회차가 뜨자마자 다시 넓혔다(GROW 즉시) — 회차마다 한 번씩 들어갔다 나오는 움찔거림.
 * 기동기가 아직 활성인데(서버: 회차가 돌면 active, 아니면 마지막 회차 활동 + 60초까지) 진행 중 회차가 없으면, 그 기동기의 마지막
 * 진행 회차 자리(그때의 맞춤 점)를 맞춤에 남긴다. 기동기가 쉬거나(대기·끝남) 범위에서 빠지면 버림. 진행 중 회차가 다시 있으면 그 자리로 갱신.
 */
export const isCycleNode = (n) => !!(n && (n.kind === 'claude-p' || (n.meta && n.meta.cycle != null)));
export class CycleSlots {
  constructor() { this.m = new Map(); }
  clear() { this.m.clear(); }
  /**
   * list = [[id, active]](범위 안 보이는 노드), nodeOf(id) → 서버 노드, ptOf(id) → 그 노드 맞춤 점 {p, r, e?}(없으면 null).
   * 반환: 더할 맞춤 점 배열(진행 중 회차가 없는 활성 기동기마다 마지막 회차 자리 하나)
   */
  step(list, nodeOf, ptOf) {
    const act = new Set();
    for (const [id, a] of list) if (a) act.add(id);
    const launcherOf = (id) => {
      let n = nodeOf(id);
      for (let i = 0; n && i < 8; i++) { if (n.meta && n.meta.launcher) return n.id; n = n.parentId ? nodeOf(n.parentId) : null; }
      return null;
    };
    const live = new Set();
    for (const id of act) {
      if (!isCycleNode(nodeOf(id))) continue;
      const L = launcherOf(id), q = L && ptOf(id);
      if (!q || live.has(L)) continue;
      this.m.set(L, { p: { x: q.p.x, y: q.p.y || 0, z: q.p.z }, r: q.r, e: q.e ? { ...q.e } : undefined });
      live.add(L);
    }
    const out = [];
    for (const [L, s] of this.m) {
      if (!act.has(L)) { this.m.delete(L); continue; }
      if (!live.has(L)) { const q = { p: { ...s.p }, r: s.r, slot: true }; if (s.e) q.e = { ...s.e }; out.push(q); }
    }
    return out;
  }
}

// ---------------- 좁은 구도(노드 샷·초점·따라가기) 목표 붙잡기 ----------------
/**
 * 노드 샷 구도(중심·거리)는 매 프레임 그 노드 + 가까운 자식 + 일하는 하위 노드 + 라벨 자리로 다시 재서, 상태가 바뀔 때마다(작업 중 ↔ 쉼,
 * 노드 추가·퇴장, 라벨 등장·퇴장) 조금씩 바뀌었다 — 좁은 구도일수록 같은 변화가 화면 비율로 커서 카메라가 움찔거렸다. ShotHold 는 정한 구도를 붙잡는다.
 * 어긋남은 **화면 비율**(보이는 반높이 unit 대비)로 잰다 — 3D 는 거리 × tan(반화각), 2D 는 반높이 D 그대로.
 *  - 같은 샷에서 중심 어긋남 < DB_C · 거리 비가 [SHRINK, GROW] 안이면 **그대로**(데드밴드)
 *  - 더 넓어야 하면(GROW 배 넘게 — 잘림) 곧바로(여유 HEAD 배), 크기는 그대로인데 중심이 JUMP 넘게 옮겨졌으면(다시 배치) 곧바로
 *  - 그 밖(조금 어긋남·좁혀도 됨)은 HOLD 초 동안 계속 그럴 때만(히스테리시스) — 범위가 넓어지는 쪽은 즉시, 좁아지는 쪽은 지연
 * x = 함께 붙잡는 값(띠 가운데 yc 등) — 정할 때만 바꾸고, 그것만 바뀌어서는 다시 정하지 않음.
 * 정한 구도로 가는 길은 렌더러의 기존 감쇠(lerp·dampTo)·진행 중 비행이 맡는다(보간을 새로 시작하지 않음). 샷 열쇠가 바뀌면 바로 새 구도.
 */
export const SHOT_HOLD = { DB_C: 0.08, GROW: 1.04, SHRINK: 0.88, HOLD: 2.0, JUMP: 0.5, HEAD: 1.06 };
export const shotKey = (s) => (s ? 'n:' + s.id + (s.wide ? ':w' : '') + (s.git ? ':g' : '') + (s.prompt ? ':p' : '') : '');
export class ShotHold {
  constructor(o = {}) { Object.assign(this, SHOT_HOLD, o); this.reset(); }
  reset() { this.key = null; this.c = null; this.D = 0; this.x = null; this._since = null; this.commits = 0; }
  /** key = 샷 열쇠, c = {x,y?,z}, D = 거리(3D) 또는 반높이(2D), unit = 화면 반높이의 세계 길이(기본 D), x = 함께 붙잡는 값 → 붙잡은 {c, D, x, moved} */
  step(now, key, c, D, unit = D, x = null) {
    const out = (moved) => ({ c: this.c, D: this.D, x: this.x, moved });
    const commit = (head = 1) => { this.key = key; this.c = { x: c.x, y: c.y || 0, z: c.z }; this.D = D * head; this.x = x; this._u = unit / (D || 1); this._since = null; this.commits++; return out(true); };
    if (key !== this.key || !this.c || !(this.D > 0) || !(D > 0)) return commit();
    const u = Math.max(1e-6, this.D * (this._u || 1)); // 붙잡은 구도의 화면 반높이
    const off = Math.hypot(c.x - this.c.x, (c.y || 0) - this.c.y, c.z - this.c.z) / u;
    const r = D / this.D;
    if (r > this.GROW) return commit(this.HEAD); // 넓힐 때는 여유 HEAD 배 — 조금씩 넓어지는 구도(걸어가는 자식)가 계단처럼 여러 번 다시 정하지 않게
    if (off > this.JUMP && r >= this.SHRINK) return commit(); // 좁혀지는 구도(무엇이 빠짐)는 중심이 크게 옮겨도 지연
    if (off > this.DB_C || r < this.SHRINK) {
      if (this._since == null) this._since = now;
      if (now - this._since >= this.HOLD) return commit();
    } else this._since = null;
    return out(false);
  }
}

// ---------------- 화면 아래 덮개를 뺀 맞춤 띠 ----------------
/**
 * 무대 높이 H 중 위 top·아래 bottom px 가 덮였을 때(이벤트 띠·매크로 타임라인·재생 막대·라벨 자리) 보이는 띠.
 * k = 띠 높이 / H(세로 반화각에 곱함), yc = 띠 가운데의 화면 세로 위치(NDC, 위 +). 너무 덮이면 띠를 화면 40% 로 묶는다.
 */
export function safeBand(H, top = 0, bottom = 0) {
  H = Math.max(1, H || 1);
  let t = Math.max(0, top || 0), b = Math.max(0, bottom || 0);
  const room = H * 0.6;
  if (t + b > room) { const s = room / (t + b); t *= s; b *= s; }
  return { k: (H - t - b) / H, yc: (b - t) / H };
}

/**
 * 무대 상자 st 와 덮개 상자들(DOMRect 비슷한 {top, bottom, left, right})로 무대 위·아래가 덮인 px.
 * 무대 아래쪽 절반에 걸친 덮개는 아래, 위쪽 절반은 위로 센다. 가로로 무대와 겹치지 않으면 무시.
 */
export function overlayInsets(st, rects) {
  let top = 0, bottom = 0;
  const mid = (st.top + st.bottom) / 2;
  for (const r of rects) {
    if (!r || r.bottom - r.top <= 0 || r.right <= st.left || r.left >= st.right) continue;
    if (r.bottom <= st.top || r.top >= st.bottom) continue;
    if (r.top >= mid || r.bottom >= st.bottom - 1) bottom = Math.max(bottom, st.bottom - r.top);
    else if (r.bottom <= mid) top = Math.max(top, r.bottom - st.top);
  }
  return { top, bottom };
}

/**
 * 입력 때 카메라를 메인으로 옮길지('Follow my prompts', 예전 — 빛줄기는 0.3.0 에서 없앰, 카메라 이동만 남음):
 * 켬 + 자동 카메라 켬 + 최근 수동 조작 없음 + 상세 팝업 없음 + 노드 있음. 재생 배속이 크면 짧게(>2× → 0.45초), 8× 이상이면 옮기지 않는다.
 * 반환 {move, dur, hold}
 */
export const PROMPT_CAM = { dur: 0.75, short: 0.45, hold: 2.5 };
export function promptCamPlan({ follow = true, enabled = true, manual = false, hold = false, dragging = false, has = true, speed = 1, paused = false } = {}) {
  const no = { move: false, dur: 0, hold: 0 };
  if (!follow || !enabled || manual || hold || dragging || !has || paused || speed >= 8) return no;
  return { move: true, dur: speed > 2 ? PROMPT_CAM.short : PROMPT_CAM.dur, hold: PROMPT_CAM.hold };
}

// ---------------- git 동작 붙잡기 ----------------
/**
 * commit·push 같은 git 동작이 시작되면(서버 ix {cat:'github'}) 그 동작이 끝나고 효과 잔광(github 3.6초 ÷ √배속,
 * 실패의 붉은 깜빡임도 이 안)이 끝날 때까지 자동 카메라가 그 노드를 잡고 있는다. 연출은 늘리지 않는다.
 * - OPS: 붙잡는 op(조회성 pr-view·api·repo·run·release·CI pr-checks 는 제외 — 기다리기만 길다)
 * - MAX: 끝(tool-end 등)을 기다리는 상한(초, 렌더러 시계 = 재생이면 가상 시간). 끝난 뒤 잔광은 상한과 무관하게 마저
 * - SKIP_SPEED: 재생 배속이 이 이상이면 붙잡지 않음(2～8배속은 잔광이 ÷√배속으로 짧아짐)
 * - N: '구도: 전체'에서 동시에 담는 수(최근 순). '따라가기'는 가장 최근 하나
 * - FLY: 붙잡을 때 비행 시간(초). 풀릴 때는 원래 규칙의 복귀 비행(맞춤 1.6초)
 * - KEEP: 기억하는 최대 수(오래된 것부터 버림)
 */
export const GIT_HOLD = { OPS: ['commit', 'push', 'pull', 'fetch', 'clone', 'merge', 'rebase', 'tag', 'pr-create', 'pr-merge'], MAX: 20, SKIP_SPEED: 8, N: 3, FLY: 1.0, KEEP: 8 };
const GIT_OPS = new Set(GIT_HOLD.OPS);
const ENDED3 = (s) => s === 'done' || s === 'error' || s === 'stopped';

/** 붙잡은 뒤 끝나고 머무는 잔광(초, 실시간) — IxModel 의 github 잔광과 같은 식 */
export const gitLinger = (speed = 1) => IXFX.LINGER.github / Math.max(1, Math.sqrt(speed || 1));

/** 이 이벤트가 붙잡기를 시작하나: github 범주 tool-start(대상 op) · quiet(스크럽·밀린 이벤트)·서버 묶음(batch)·몰림 정리(coalesced)·8배속↑ 아님 */
export function gitHoldStarts(ev, { quiet = false, batch = false, speed = 1 } = {}) {
  if (!ev || ev.type !== 'tool-start' || !ev.ix || ev.ix.cat !== 'github' || !GIT_OPS.has(ev.ix.op)) return false;
  if (ev.ix.phase && ev.ix.phase !== 'start') return false;
  if (quiet || batch || ev.coalesced > 1 || !((speed || 1) < GIT_HOLD.SKIP_SPEED)) return false;
  return !!(ev.nodeId && ev.toolUseId);
}

/**
 * git 붙잡기 장부(순수). 열쇠 = 도구 호출 id. now = 실시간 초(잔광), vnow = 렌더러 시계 ms(상한 — 재생이면 가상 시계).
 * 끝: 같은 호출의 tool-end(백그라운드로 띄운 것은 그 출력의 phase 'end'·띄운 노드가 끝날 때) · tool-summary(몰림 정리) · 호출한 노드가 끝남.
 * node-remove 면 지움.
 */
export class GitHold {
  constructor() { this.m = new Map(); this.seq = 0; }
  clear() { this.m.clear(); }
  get size() { return this.m.size; }
  /** 반환: 장부가 바뀌었나 */
  event(ev, now, vnow, opts = {}) {
    if (!ev) return false;
    const m = this.m;
    if (gitHoldStarts(ev, opts)) {
      m.delete(ev.toolUseId);
      m.set(ev.toolUseId, { key: ev.toolUseId, id: ev.nodeId, op: ev.ix.op, t0: now, v0: vnow, seq: ++this.seq, tEnd: null, ok: null, bg: false, bgNode: null, lin: gitLinger(opts.speed) });
      while (m.size > GIT_HOLD.KEEP) m.delete(m.keys().next().value);
      return true;
    }
    if (!m.size) return false;
    const end = (h, ok) => { if (!h || h.tEnd != null) return false; h.tEnd = now; h.ok = ok; return true; };
    let hit = false;
    switch (ev.type) {
      case 'tool-end': {
        const h = m.get(ev.toolUseId);
        if (!h) return false;
        if (ev.ix && ev.ix.bg && ev.ix.phase !== 'end') { h.bg = true; return false; } // 백그라운드로 띄움: 끝은 나중(출력·노드)
        return end(h, ev.ok !== false && !(ev.ix && ev.ix.ok === false));
      }
      case 'tool-summary':
        for (const id of ev.ids || []) hit = end(m.get(id), true) || hit;
        return hit;
      case 'output':
        if (ev.ix && ev.ix.phase === 'end' && ev.ix.ref) return end(m.get(ev.ix.ref), ev.ix.ok !== false);
        return false;
      case 'node-add': {
        const tu = ev.node && ev.node.meta && ev.node.meta.toolUseId, h = tu && m.get(tu);
        if (h) { h.bgNode = ev.node.id; h.bg = true; }
        return false;
      }
      case 'node-update':
        if (!ev.patch || !ENDED3(ev.patch.status)) return false;
        for (const h of m.values()) if (h.bgNode === ev.nodeId || (h.id === ev.nodeId && !h.bg)) hit = end(h, ev.patch.status !== 'error') || hit;
        return hit;
      case 'node-remove': {
        const ids = new Set(ev.ids || [ev.nodeId]);
        for (const [k, h] of m) if (ids.has(h.id)) { m.delete(k); hit = true; }
        return hit;
      }
    }
    return false;
  }
  /** 지금 붙잡는 것(최근 순). 끝난 뒤 잔광이 지났거나, 끝을 MAX 초(렌더러 시계) 넘게 못 받았으면 지운다 */
  active(now, vnow) {
    const out = [];
    for (const [k, h] of this.m) {
      const gone = h.tEnd != null ? now - h.tEnd >= h.lin : (vnow - h.v0) / 1000 > GIT_HOLD.MAX;
      if (gone) { this.m.delete(k); continue; }
      out.push(h);
    }
    return out.sort((a, b) => b.seq - a.seq);
  }
}

/**
 * 이번 프레임에 붙잡을 것(우선순위): 자동 카메라 꺼짐·수동 조작(10초 규칙)·상세 팝업 머묾·입력 따라가기 중이면 없음.
 * list = GitHold.active 결과, ok(id) = 화면에 보이고 지금 범위(프로젝트·세션 선택) 안인가. follow = '구도: 따라가기'(가장 최근 하나).
 * 겹침: 가장 최근 것이 기준이고, '구도: 전체'면 그것과 같은 무리(group(id) — 같은 세션 트리)의 다른 동작만 함께 담는다(최대 N)
 * 서브에이전트 commit 과 메인 push 처럼 한 일의 단계는 같이, 다른 섬·세션의 동작은 넣지 않아(넣으면 구도가 넓어져 붙잡는 뜻이 없다) 가장 최근 것으로
 */
export function gitHoldPick(list, { enabled = true, auto = true, inspect = false, prompt = false, follow = false } = {}, ok = () => true, group = null) {
  if (!enabled || !auto || inspect || prompt || !list || !list.length) return [];
  const out = [];
  let g0;
  for (const h of list) {
    if (!ok(h.id)) continue;
    if (out.length) { if (follow) break; if (!group || group(h.id) !== g0) continue; }
    else g0 = group ? group(h.id) : null;
    out.push(h);
    if (out.length >= (follow ? 1 : GIT_HOLD.N)) break;
  }
  return out;
}

/** 칩에 쓸 짧은 이름: 'git push' · PR 생성·병합은 사전 열쇠(t 함수) */
export function gitHoldLabel(op, tr = null) {
  if (op === 'pr-create') return tr ? tr('prCreate') : 'PR create';
  if (op === 'pr-merge') return tr ? tr('prMerge') : 'PR merge';
  return 'git ' + op;
}

// ---------------- 방위각 풀기(복셀) ----------------
/** 방위각을 azCenter ± azRange 에 묶는가 — azFree(복셀)면 묶지 않는다(azCenter·azRange 는 첫 자리·섬 배치 계산에만) */
export const azRanged = (pr) => !!pr && pr.azCenter != null && pr.azRange != null && !pr.azFree;
/** 한 방향 360° 돌기 한 걸음(rad): io = {spin(도/초), minK(바쁠 때도 도는 몫 0..1)}, calmK = 쉼 정도 0..1 */
export function spinStep(io, calmK, dt) {
  if (!io || !(io.spin > 0) || !(dt > 0)) return 0;
  const lo = Math.max(0, Math.min(1, io.minK ?? 0)), k = lo + (1 - lo) * Math.max(0, Math.min(1, calmK || 0));
  return ((io.spin * Math.PI) / 180) * k * dt;
}
/** 순환 샷 n 번째(1부터)의 방위 돌림(rad): 늘 같은 쪽으로 step 도 — 몇 샷이면 앞·옆·뒤를 다 돈다 */
export function shotYawStep(stepDeg, n) {
  if (!stepDeg || !(n >= 1)) return 0;
  return (stepDeg * Math.PI) / 180;
}
