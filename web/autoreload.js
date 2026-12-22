// 서버의 웹 파일이 바뀌면 열린 화면 자동 새로고침 — 실행 쪽(판단은 autoreload-core.mjs).
//   const ar = mountAutoReload({ isReplaying: () => bool, notice: (html, ms) => void }); ar.newBuild(build)
// 문구는 이 모듈 안 작은 표(영·한) — 공용 i18n 사전은 건드리지 않는다(control.js 와 같은 방식).
import { AUTO_RELOAD, reloadGate, typingIn } from './autoreload-core.mjs';
import { lang } from './i18n.mjs';

const K_OFF = 'ccviz.autoReload', K_LAST = 'ccviz.autoReload.at';
const TXT = {
  en: { now: 'New version — reloading…', replay: 'New version available — the page reloads when you finish this replay.', typing: 'New version available — the page reloads when you finish typing.', off: 'New version available — reload the page to use it.' },
  ko: { now: '새 버전 — 새로고침합니다…', replay: '새 버전이 있습니다 — 재생을 마치면 새로고침합니다.', typing: '새 버전이 있습니다 — 입력을 마치면 새로고침합니다.', off: '새 버전이 있습니다 — 새로고침하면 적용됩니다.' },
};
const tx = (k) => (TXT[lang()] || TXT.en)[k] || TXT.en[k];
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
const ssSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* 저장소 없음 */ } };

export function mountAutoReload({ isReplaying = () => false, notice = () => {} } = {}) {
  let want = false, timer = 0, told = '';
  function tick() {
    timer = 0;
    if (!want) return;
    const g = reloadGate({ off: lsGet(K_OFF) === 'off', replaying: isReplaying(), typing: typingIn(document.activeElement),
      lastReloadAt: Number(ssGet(K_LAST)) || 0, now: Date.now() });
    if (g === 'go') {
      notice(tx('now'), AUTO_RELOAD.DELAY_MS + 2000);
      ssSet(K_LAST, String(Date.now()));
      setTimeout(() => location.reload(), document.hidden ? 0 : AUTO_RELOAD.DELAY_MS);
      want = false;
      return;
    }
    if (g === 'off') { if (told !== 'off') notice(tx('off'), 8000); told = 'off'; want = false; return; }
    if ((g === 'replay' || g === 'typing') && told !== g) { notice(tx(g), 6000); told = g; }
    timer = setTimeout(tick, AUTO_RELOAD.RETRY_MS);
  }
  return {
    /** 새 빌드를 알게 됨 */
    newBuild() { want = true; if (!timer) tick(); },
  };
}
