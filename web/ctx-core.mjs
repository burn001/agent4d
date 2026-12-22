// 컨텍스트 사용률 게이지의 순수 규칙. DOM·three 없음 — node --test 대상.
// 신호 열화는 2026-10-30 폐지 — 에이전트별 과열 표현(heat-core.mjs)으로 대체.
import { WARN_PCT, DANGER_PCT } from './limits.js';
import { t as tr, fmtNum } from './i18n.mjs';
import { HEAT_STAGES, heatStageOf, acPctOf } from './heat-core.mjs';

export { WARN_PCT, DANGER_PCT };

// 2026-12-09: 색·패널 줄·급락 판정은 과열 단계와 같은 기준 — autocompact 기준(창의 AUTOCOMPACT_PCT 40%) 대비 %.
// 2026-12-09 사용자 결정(표기): 화면 주 숫자·게이지 막대도 자동 압축 기준 대비 %(acPctOf — 100 을 넘으면 그대로 적고 막대만 100 에서 자름).
// 창 대비 %·토큰 수는 툴팁·카드·패널 줄에 함께 적는다(ctxShort `90% · 창 36% · 360k/1M`). meta.ctx.pct 자체는 그대로 창 대비.

/** 급락(compact) 판정에 쓰는 이전 값 하한(autocompact 기준 대비 %, 창 대비 12%) — 이보다 낮던 세션의 하락은 패널에 '정리' 줄을 남기지 않는다 */
export const DROP_MIN_PCT = 30;
/** 급락으로 볼 최소 하락 폭(autocompact 기준 대비 %p, 창 대비 6%p) */
export const DROP_MIN_FALL = 15;

/** 게이지 색 단계: 과열 단계를 따른다(과열 ↑ warn, 위험 ↑ danger — 창 대비 28%·36%). 값이 없으면 none */
export function gaugeLevel(pct) {
  if (pct == null || !Number.isFinite(Number(pct))) return 'none';
  const s = heatStageOf(pct);
  return s >= 3 ? 'danger' : s >= 2 ? 'warn' : 'ok';
}

/** 창 대비 % → autocompact 기준 대비 %(자르지 않음 — 급락 폭 비교용) */
const effRaw = (pct) => acPctOf(pct) ?? 0;
/**
 * 급락(= /compact·자동 compact, 같은 세션에서 컨텍스트가 크게 줄어듦) 판정.
 * autocompact 기준 대비로 이전 30%(DROP_MIN_PCT) 이상에서 15%p(DROP_MIN_FALL) 넘게, 그리고 이전의 70% 이하로 떨어졌을 때
 * (창 대비로는 이전 12% 이상·6%p 이상 하락).
 */
export function isCtxDrop(prev, next) {
  if (!prev || !next || !Number.isFinite(prev.pct) || !Number.isFinite(next.pct)) return false; // pct null(창 모름)은 급락 아님
  const a = effRaw(prev.pct), b = effRaw(next.pct);
  return a >= DROP_MIN_PCT && a - b >= DROP_MIN_FALL && next.pct <= prev.pct * 0.7;
}

/** 패널에 줄을 남길 구간 = 과열 단계 경계(창 대비 12·28·36%, 넘을 때만 — 매 응답마다 줄이 생기지 않게) */
export const NOTE_BANDS = HEAT_STAGES.slice(1).map((x) => x.winMin);
export const bandOf = (pct) => heatStageOf(pct);

/**
 * node-update 의 ctx 변화 → 패널 줄 메모. 없으면 null.
 * @returns {{kind:'drop', from, to} | {kind:'up', pct, level} | null}
 */
export function ctxNote(prev, next) {
  if (!next || !Number.isFinite(next.pct)) return null; // 창을 모르면 패널 줄 없음
  if (isCtxDrop(prev, next)) return { kind: 'drop', from: prev.pct, to: next.pct };
  const b0 = prev ? bandOf(prev.pct) : 0, b1 = bandOf(next.pct);
  if (b1 > b0) return { kind: 'up', pct: next.pct, level: gaugeLevel(next.pct), stage: b1 };
  return null;
}

export function fmtTokens(n) {
  if (n == null || !isFinite(n)) return '—';
  if (n >= 1e6) return (Math.round(n / 1e5) / 10).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return Math.round(n / 1000) + 'k';
  return String(Math.round(n));
}
export function pctText(p) {
  if (p == null || !isFinite(p)) return '—';
  return (p >= 10 ? Math.round(p) : Math.round(p * 10) / 10) + '%';
}
/** 표기용 기준 대비 %(자르지 않음). 창을 모르면 null */
export const ctxAcPct = (c) => (c && c.pct != null ? acPctOf(c.pct) : null);
/** 주 숫자: 자동 압축 기준 대비 % 글자(`90%`, 넘으면 `113%`). 값이 없으면 '—' */
export const ctxPctText = (c) => pctText(ctxAcPct(c));
/** 게이지 막대 길이(0～100, 기준 대비 % 를 100 에서 자름) */
export function ctxBarPct(c) {
  const a = ctxAcPct(c);
  return a == null ? 0 : Math.min(100, a);
}
// 창 크기 근거(tag·observed·family·unknown, 옛 기록 default) → 사전 sound.ctx.basis.<키>
const basisText = (b) => (['tag', 'observed', 'family', 'default', 'unknown'].includes(b) ? tr(`sound.ctx.basis.${b}`) : '');
/** 짧은 표시: `90% · 창 36% · 360k/1M` — 기준 대비 % · 창 대비 % · 토큰 (추정이면 분모 뒤 `?`) */
export function ctxShort(c) {
  if (!c) return '';
  if (!c.limit || c.pct == null) return `${fmtTokens(c.used)} · ${tr('sound.ctx.winUnknown')}`; // 창을 모름 — 비율 없이 토큰 수만
  return `${ctxPctText(c)} · ${tr('sound.ctx.win', { p: pctText(c.pct) })} · ${fmtTokens(c.used)}/${fmtTokens(c.limit)}${c.estimated ? '?' : ''}`;
}
/** 툴팁 여러 줄: 사용량(자동 압축 기준 대비 % · 창 대비 % · 토큰) · 창 근거 · 과열 단계 · 출처 */
export function ctxTitle(c, name = '') {
  if (!c) return name ? `${name}\n${tr('sound.ctx.none')}` : tr('sound.ctx.none');
  return [
    name && name,
    c.limit && c.pct != null ? tr('sound.ctx.t.used', { ac: ctxPctText(c), pct: pctText(c.pct), used: fmtNum(Number(c.used)), limit: fmtNum(Number(c.limit)) }) : tr('sound.ctx.t.usedUnknown', { used: fmtNum(Number(c.used)) }),
    tr('sound.ctx.t.window', { basis: basisText(c.basis) || (c.estimated ? tr('sound.ctx.estimated') : '') }),
    tr('sound.ctx.t.heat', { stage: heatName(heatStageOf(c.pct)) }),
    tr('sound.ctx.t.source'),
  ].filter(Boolean).join('\n');
}
/** 과열 단계 이름(지금 언어): 평상·데움·과열·위험 */
export const heatName = (stage) => tr(`sound.ctx.heat.${HEAT_STAGES[Math.max(0, Math.min(3, stage | 0))].key}`);

const SESSION_KINDS = new Set(['main', 'claude-p']);
/**
 * 상단 바 게이지가 보여 줄 노드.
 * 1) 포커스 노드(값이 있으면) 2) 단일 세션: 루트 3) 전체 보기: 고른 세션 메인 → 고른 프로젝트(또는 전체) 메인 중 가장 높은 것
 * @param {{nodes:Map, focusId?, root?, streamAll?, sel?, roots?:Array}} s
 * @returns {{id:string, why:'focus'|'root'|'session'|'max'}|null}
 */
export function pickGaugeNode({ nodes, focusId = null, root = null, streamAll = false, sel = null, roots = [] }) {
  const has = (id) => { const n = id && nodes.get(id); return n && n.meta && n.meta.ctx ? n : null; };
  if (has(focusId)) return { id: focusId, why: 'focus' };
  if (!streamAll) return has(root) ? { id: root, why: 'root' } : null;
  if (sel && sel.scope === 'session' && has('s:' + sel.sessionId)) return { id: 's:' + sel.sessionId, why: 'session' };
  const fp = sel && sel.scope !== 'all' ? sel.projectId || null : null;
  // /clear 로 끝난 앞 세션(새 메인 meta.clearedFrom)과, live 루트가 하나라도 있으면 지난(recent) 루트는 후보에서 뺀다.
  // 예전엔 /clear 앞 세션이 '지난 메인'으로 10분(살아 있는 기동기가 있으면 더) 머무는 동안 그 큰 값이 '최고'로 남았다.
  const cleared = new Set();
  for (const n of nodes.values()) { const cf = n && n.meta && n.meta.clearedFrom; if (cf) cleared.add('s:' + cf); }
  const inScope = (r) => !fp || !r.projectId || r.projectId === fp;
  const liveOnly = roots.some((r) => r.live === true && !r.orphanSdk && inScope(r));
  let best = null;
  const cand = roots.length ? roots.filter((r) => !liveOnly || r.live === true).map((r) => 's:' + r.sessionId) : [...nodes.keys()];
  for (const id of cand) {
    const n = has(id);
    if (!n || !SESSION_KINDS.has(n.kind) || (n.parentId && !roots.length) || cleared.has(id)) continue;
    if (fp && n.projectId && n.projectId !== fp) continue;
    if (!best || n.meta.ctx.pct > best.meta.ctx.pct) best = n;
  }
  return best ? { id: best.id, why: 'max' } : null;
}

// ── 기준선(첫 유효 응답 usage) — 카드·툴팁의 '시작 63k · 늘어난 양 +152k' 표시용(예전 degrade-core.mjs 에서 옮김) ──
// compact 뒤에도 원래 기준선을 유지하되 그보다 작아지면 낮춘다(= 지금까지 본 최솟값).
/** 기준선을 모를 때(서버가 base 를 안 보낸 예전 값·세션 중간에 처음 본 스냅샷) 쓰는 상한 — 첫 응답 실측 중앙값 근처 */
export const FALLBACK_BASE = 60e3;
/** 기준선: 서버 base → 이 화면에서 본 최솟값(seen) → min(지금 값, FALLBACK_BASE) */
export function baseOf(c, seen = null) {
  if (!c) return 0;
  const u = Number(c.used) || 0;
  if (c.base != null && isFinite(c.base)) return Math.min(u, c.base);
  if (seen != null && isFinite(seen)) return Math.min(u, seen);
  return Math.min(u, FALLBACK_BASE);
}
export const grownOf = (c, seen = null) => (c ? Math.max(0, (Number(c.used) || 0) - baseOf(c, seen)) : 0);
