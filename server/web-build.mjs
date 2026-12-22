// 웹 빌드 지문 — 서버가 내보내는 web/ 파일이 바뀌면(커밋·브랜치 전환·agent4d update·서버 재기동 뒤 새 코드)
// 열린 화면이 알아서 새로고침하도록, 화면 등록 이벤트(ctl-hello)와 변경 알림(ctl-build)에 실을 짧은 id 를 만든다.
//   · 지문 = 패키지 버전 + web/ 아래 파일(점 파일·test/ 제외)의 경로·크기·수정 시각 → sha1 앞 12자. 480 파일 ≈ 15 ms(stat 만, 읽지 않음)
//   · 바뀐 값이 두 번 연속(POLL 간격) 같을 때만 알린다 — 파일을 여러 개 고치는 도중(반쯤 바뀐 상태)에 새로고침하지 않게
//   · 화면이 하나도 없으면 확인하지 않는다(타이머는 unref)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const WEB_BUILD = { POLL_MS: 5000 };

/** web/ 지문(동기). 못 읽는 파일·폴더는 건너뜀 */
export function webFingerprint(root, version = '') {
  const h = crypto.createHash('sha1');
  h.update(String(version));
  const walk = (dir, rel) => {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of ents) {
      if (e.name.startsWith('.') || (!rel && e.name === 'test')) continue;
      const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { walk(p, r); continue; }
      let st;
      try { st = fs.statSync(p); } catch { continue; }
      h.update(`${r}\0${st.size}\0${Math.round(st.mtimeMs)}\n`);
    }
  };
  walk(root, '');
  return h.digest('hex').slice(0, 12);
}

/** 지문 감시. onChange(id) = 안정된 새 지문. active() 가 false 면 확인을 건너뜀 */
export class WebBuild {
  constructor({ root, version = '', pollMs = WEB_BUILD.POLL_MS, active = () => true, onChange = () => {}, fingerprint = webFingerprint } = {}) {
    this.root = root; this.version = version; this.active = active; this.onChange = onChange; this.fp = fingerprint;
    this.id = this.fp(root, version);
    this._cand = null;
    this.timer = pollMs > 0 ? setInterval(() => this.poll(), pollMs) : null;
    this.timer?.unref?.();
  }

  /** 한 번 확인. 새 지문이 두 번 연속 같으면 채택하고 true */
  poll() {
    if (!this.active()) { this._cand = null; return false; }
    const v = this.fp(this.root, this.version);
    if (v === this.id) { this._cand = null; return false; }
    if (this._cand !== v) { this._cand = v; return false; } // 아직 바뀌는 중일 수 있음 — 다음 확인에서 같으면 채택
    this.id = v; this._cand = null;
    try { this.onChange(v); } catch { /* 알림 실패는 무시 */ }
    return true;
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
