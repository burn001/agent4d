// 폴리 스튜디오 직원 고르기 — 'animals'(동물 마을, 기본) | 'people'(사람 직원, Kenney Mini Characters).
// 저장 'ccviz.studioCast', URL ?cast=animals|people 은 이번 접속만(저장 안 함). ⚙ 메뉴 줄·StudioView 가 같은 값을 본다(구독).
const KEY = 'ccviz.studioCast';
export const CASTS = ['animals', 'people'];
const subs = new Set();

export function normCast(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (s === 'people' || s === 'person' || s === 'humans' || s === 'human' || s === '사람') return 'people';
  if (s === 'animals' || s === 'animal' || s === 'critters' || s === '동물') return 'animals';
  return null;
}
function readUrl() { try { return normCast(new URLSearchParams(location.search).get('cast')); } catch { return null; } }
function readStored() { try { return normCast(localStorage.getItem(KEY)); } catch { return null; } }

let cur = (() => {
  const u = typeof location !== 'undefined' ? readUrl() : null; if (u) return u;
  const s = typeof localStorage !== 'undefined' ? readStored() : null; return s || 'animals';
})();

export const studioCast = () => cur;
/** persist false = 이번 접속만 */
export function setStudioCast(v, { persist = true } = {}) {
  const c = normCast(v); if (!c) return false;
  if (persist) { try { localStorage.setItem(KEY, c); } catch { /* 저장 못 해도 이번 접속은 바뀜 */ } }
  if (c === cur) return true;
  cur = c;
  for (const f of subs) { try { f(cur); } catch { /* 구독자 오류 무시 */ } }
  return true;
}
export function onStudioCast(f) { subs.add(f); return () => subs.delete(f); }
