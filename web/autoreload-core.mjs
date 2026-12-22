// 서버의 웹 파일이 바뀌면 열린 화면 자동 새로고침 — 판단(순수)
//   서버가 화면 등록 이벤트(ctl-hello)·변경 알림(ctl-build)에 웹 빌드 지문(build)을 싣는다. 처음 받은 값이 이 페이지의 빌드,
//   다른 값이 오면 새 빌드. 서버 재기동 뒤 다시 연결될 때도 ctl-hello 로 비교된다(agent4d update·브랜치 전환·커밋).
//   새로고침을 미루는 때: 세션 재생 중(재생 위치를 잃음 — 재생을 마치면), 글을 입력하는 중(Interactive 입력란 등 — 입력이 끝나면),
//   직전 새로고침 MIN_GAP 안(같은 빌드로 되풀이하지 않게). 사용자가 끄면(localStorage ccviz.autoReload = 'off') 알림만.

export const AUTO_RELOAD = { DELAY_MS: 1500, RETRY_MS: 4000, MIN_GAP_MS: 15_000 };

/** 이 페이지 빌드(first) 와 받은 빌드(next) 로 새 빌드인지 */
export function isNewBuild(first, next) {
  return typeof first === 'string' && typeof next === 'string' && !!first && !!next && first !== next;
}

/**
 * 지금 새로고침해도 되는지. s = {off, replaying, typing, lastReloadAt, now}
 * @returns {'go'|'off'|'replay'|'typing'|'recent'}
 */
export function reloadGate(s) {
  if (s.off) return 'off';
  if (s.replaying) return 'replay';
  if (s.typing) return 'typing';
  if (s.lastReloadAt && s.now - s.lastReloadAt < AUTO_RELOAD.MIN_GAP_MS) return 'recent';
  return 'go';
}

/** 글 입력 중인지(입력란·글상자·편집 가능 요소에 초점이 있고 내용이 있음) — el = document.activeElement */
export function typingIn(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && !/^(button|checkbox|radio|range|submit|reset|color)$/i.test(el.type || ''))) return String(el.value || '').length > 0;
  return !!el.isContentEditable && String(el.textContent || '').trim().length > 0;
}
