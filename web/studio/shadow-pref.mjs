// 폴리 스튜디오 그림자 켬/끔 — 기본 켬. 저장 'ccviz.studioShadows', URL ?shadows=1|0 은 이번 접속만.
import { normShadow } from './shadow-core.mjs';
const KEY = 'ccviz.studioShadows';
const subs = new Set();
let cur = (() => {
  try { const u = normShadow(new URLSearchParams(location.search).get('shadows')); if (u != null) return u; } catch { /* 브라우저 밖 */ }
  try { const s = normShadow(localStorage.getItem(KEY)); if (s != null) return s; } catch { /* 저장소 없음 */ }
  return true;
})();
export const studioShadows = () => cur;
export function setStudioShadows(on) {
  cur = !!on;
  try { localStorage.setItem(KEY, cur ? '1' : '0'); } catch { /* 저장 못 해도 이번 접속은 바뀜 */ }
  for (const f of subs) { try { f(cur); } catch { /* 구독자 오류 무시 */ } }
}
export function onStudioShadows(f) { subs.add(f); return () => subs.delete(f); }
