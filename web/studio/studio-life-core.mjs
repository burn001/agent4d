// Poly Studio(Animals) 캐릭터의 삶 — 기분 · 수다 · 짧은 장면(순수, DOM·three 없음). .
//   복셀 오피스 상태 머신(일·걷기·자리)은 그대로 두고, 그 위에 '쉬는 동물'끼리의 작은 일만 얹는다 — 일하는 동물은 끼어들지 않음.
//   입력(프레임마다 사람 목록): { id, x, z, room, mode:'walk'|'idle'|'busy', coffee, lead, errUntil, ended:'ok'|'error'|null, hash }
//   출력(사람마다 지시, 없으면 기본): { mood -1..1, gesture(이름·null = 덮어씀, undefined = 지금 동작 그대로), recent:'cheer'|'fail'|null,
//                                      talk(입 여닫기), face:{x,z}|null(그쪽으로 몸을 돌림 — 그리기만, 상태 머신 yaw 는 그대로), emote:아이콘|null }
//   장면
//     박수   — 일을 잘 끝내고 떠나는 동물(ended ok): 본인 ♪ + 웃음, 같은 방 6 m 안 쉬는 동물 최대 4 이 그쪽을 보고 박수. 모두 기분 +
//     토닥   — 새 실패(errUntil 이 새로 늘어남): 본인 땀방울 + 기분 −, 4.5 m 안 가장 가까운 쉬는 동물이 그쪽을 보고 토닥(그쪽을 봄)
//     수다   — 쉬는 동물 둘이 4.2 m 안(옆 책상끼리 — 복셀 책상 간격 3.5 m): 6초 칸마다 짝 해시로 30% 확률 시작, 6～9초 — 말하는 쪽이 1.6초마다 바뀌고(입·아이콘), 듣는 쪽은 끄덕.
//              탕비실(coffee)이면 커피 몸짓을 그대로 둔 채 말만. 끝나면 둘 다 기분 +0.1, 30～50초 쉼
//     콧노래 — 기분이 좋은 쉬는 동물은 가끔 ♪, 처진 동물은 가끔 …
//   결정적: 시각·id 해시만 씀(Math.random 없음) — 재생·스크린샷이 같은 장면.

/** 감정 아이콘 이름(그리기는 studio-view 의 스프라이트) */
export const EMOTES = ['note', 'bang', 'ask', 'dots', 'heart', 'drop'];
const CHAT_EMOTES = ['note', 'ask', 'bang', 'dots', 'heart', 'note'];

export const LIFE = {
  MOOD_TAU: 90,       // 기분이 성향값으로 돌아가는 시간 상수(초)
  ERR_DROP: 0.35, END_LIFT: 0.5, END_ERR_DROP: 0.3, CLAP_LIFT: 0.12, CHAT_LIFT: 0.1,
  CLAP_R: 6, CLAP_MAX: 4, CLAP_DUR: 1.8,
  PAT_R: 4.5, PAT_DUR: 2.4,          // 복셀 책상 간격 3.5 m — 옆 책상까지
  CHAT_R: 4.2, CHAT_SLOT: 6, CHAT_P: 0.3, CHAT_MIN: 6, CHAT_MAX: 9, TURN: 1.6, NOD: 1.3,
  COOL_MIN: 30, COOL_MAX: 50,
  HUM_SLOT: 14, HUM_DUR: 1.8,
};

const h32 = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const u01 = (s) => (h32(s) % 10007) / 10007;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Life {
  constructor() { this.m = new Map(); this.out = new Map(); this.t = null; this._chatAt = -1e9; }

  _s(e, now) {
    let s = this.m.get(e.id);
    if (!s) {
      const base = 0.15 + (((e.hash >>> 0) % 100) / 100 - 0.5) * 0.3; // 성향: 0..0.3
      s = { base, v: base, errSeen: e.errUntil || 0, ended: e.ended || null, scene: null, emote: null, emoteUntil: 0, recent: null, recentUntil: 0, cool: now + 8 + ((e.hash >>> 0) % 13), seen: now };
      this.m.set(e.id, s);
    }
    s.seen = now;
    return s;
  }

  _emote(s, name, now, dur) { s.emote = name; s.emoteUntil = now + dur; }

  /** 한 프레임. list = 입력 목록(위 설명). 반환 Map id → 지시(객체 재사용 — 다음 step 까지만 유효) */
  step(list, now) {
    const dt = this.t == null ? 0 : clamp(now - this.t, 0, 1);
    this.t = now;
    const byId = new Map();
    for (const e of list) { byId.set(e.id, e); this._s(e, now); }
    const k = dt > 0 ? 1 - Math.exp(-dt / LIFE.MOOD_TAU) : 0;
    // 1) 사건: 새 실패 · 끝남
    for (const e of list) {
      const s = this.m.get(e.id);
      s.v += (s.base - s.v) * k;
      if ((e.errUntil || 0) > s.errSeen + 0.01) {
        s.errSeen = e.errUntil; s.v -= LIFE.ERR_DROP; this._emote(s, 'drop', now, 2.2);
        const nb = this._near(list, e, LIFE.PAT_R, 1)[0];
        if (nb) this._scene(nb, { kind: 'pat', until: now + LIFE.PAT_DUR, partner: e.id, gesture: 'pat' }, now);
      }
      if (e.ended && e.ended !== s.ended) {
        s.ended = e.ended;
        if (e.ended === 'ok') {
          s.v += LIFE.END_LIFT; this._emote(s, 'note', now, 2.6); s.recent = 'cheer'; s.recentUntil = now + 1.6;
          for (const nb of this._near(list, e, LIFE.CLAP_R, LIFE.CLAP_MAX)) {
            this._scene(nb, { kind: 'clap', until: now + LIFE.CLAP_DUR, partner: e.id, gesture: 'clap' }, now);
            this.m.get(nb.id).v += LIFE.CLAP_LIFT;
          }
        } else if (e.ended === 'error') { s.v -= LIFE.END_ERR_DROP; this._emote(s, 'dots', now, 2.2); }
      }
      s.v = clamp(s.v, -1, 1);
    }
    // 2) 장면 정리: 끝났거나 본인·짝이 더 쉬지 않으면 끝
    for (const e of list) {
      const s = this.m.get(e.id), sc = s.scene;
      if (!sc) continue;
      const p = byId.get(sc.partner);
      const alive = now < sc.until && e.mode === 'idle' && p && (sc.kind !== 'chat' || p.mode === 'idle');
      if (!alive) {
        if (sc.kind === 'chat' && now >= sc.until) s.v = clamp(s.v + LIFE.CHAT_LIFT, -1, 1);
        if (sc.kind === 'chat') s.cool = now + LIFE.COOL_MIN + u01(e.id + '|cool|' + Math.floor(now)) * (LIFE.COOL_MAX - LIFE.COOL_MIN);
        s.scene = null;
      }
    }
    // 3) 수다 시작(0.5초마다 한 번 살핌)
    if (now - this._chatAt >= 0.5) {
      this._chatAt = now;
      const slot = Math.floor(now / LIFE.CHAT_SLOT);
      for (const a of list) {
        const sa = this.m.get(a.id);
        if (a.mode !== 'idle' || sa.scene || now < sa.cool) continue;
        let best = null, bd = LIFE.CHAT_R * LIFE.CHAT_R;
        for (const b of list) {
          if (b === a || b.mode !== 'idle' || b.room !== a.room) continue;
          const sb = this.m.get(b.id);
          if (sb.scene || now < sb.cool) continue;
          const d = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
          if (d < bd) { bd = d; best = b; }
        }
        if (!best) continue;
        const key = a.id < best.id ? a.id + '|' + best.id : best.id + '|' + a.id;
        if (u01(key + '|chat|' + slot) >= LIFE.CHAT_P) { sa.cool = Math.max(sa.cool, (slot + 1) * LIFE.CHAT_SLOT); continue; } // 이번 칸은 안 함
        const until = now + LIFE.CHAT_MIN + u01(key + '|len|' + slot) * (LIFE.CHAT_MAX - LIFE.CHAT_MIN);
        const first = u01(key + '|first|' + slot) < 0.5 ? a.id : best.id;
        const seed = h32(key + '|' + slot);
        for (const [x, y] of [[a, best], [best, a]]) this._scene(x, { kind: 'chat', until, partner: y.id, t0: now, first, seed }, now);
      }
    }
    // 4) 지시 만들기
    const out = this.out; out.clear();
    for (const e of list) {
      const s = this.m.get(e.id), sc = s.scene;
      const d = { mood: s.v, gesture: undefined, recent: null, talk: false, face: null, emote: null };
      if (s.recentUntil > now) d.recent = s.recent;
      if (s.emoteUntil > now) d.emote = s.emote;
      if (sc && e.mode === 'idle') {
        const p = byId.get(sc.partner);
        if (p) d.face = { x: p.x, z: p.z };
        if (sc.kind === 'chat') {
          const turn = Math.floor((now - sc.t0) / LIFE.TURN), inTurn = now - sc.t0 - turn * LIFE.TURN;
          const speaking = (turn % 2 === 0) === (sc.first === e.id);
          d.talk = speaking;
          if (speaking) { if (!d.emote && inTurn < 1.1) d.emote = CHAT_EMOTES[(sc.seed + turn * 7) % CHAT_EMOTES.length]; d.gesture = e.coffee ? undefined : (turn === 0 && inTurn < 1.2 ? 'wave' : null); }
          else d.gesture = e.coffee ? undefined : (turn > 0 && inTurn < LIFE.NOD ? 'nod' : null);
        } else d.gesture = sc.gesture;
      } else if (e.mode === 'idle' && !d.emote) { // 콧노래·한숨
        const slot = Math.floor(now / LIFE.HUM_SLOT + ((e.hash >>> 0) % 31) / 31);
        const phase = now - (slot - ((e.hash >>> 0) % 31) / 31) * LIFE.HUM_SLOT;
        if (phase < LIFE.HUM_DUR && u01(e.id + '|hum|' + slot) < 0.35) d.emote = s.v > 0.35 ? 'note' : s.v < -0.3 ? 'dots' : null;
      }
      out.set(e.id, d);
    }
    // 5) 오래 안 보인 사람 정리
    if (list.length < this.m.size) for (const [id, s] of this.m) if (now - s.seen > 30) this.m.delete(id);
    return out;
  }

  _scene(e, sc, now) { const s = this.m.get(e.id); if (s) s.scene = sc; }

  /** e 와 같은 방, r 안의 쉬는(장면 없는) 사람 — 가까운 순 max 명 */
  _near(list, e, r, max) {
    const a = [];
    for (const b of list) {
      if (b === e || b.mode !== 'idle' || b.room !== e.room) continue;
      const s = this.m.get(b.id); if (s && s.scene) continue;
      const d = (b.x - e.x) ** 2 + (b.z - e.z) ** 2;
      if (d <= r * r) a.push([d, b]);
    }
    a.sort((x, y) => x[0] - y[0]);
    return a.slice(0, max).map((x) => x[1]);
  }
}

/** 몸 방향 보간(그리기용): 지금 각 a 를 목표 b 쪽으로 rate(1/초) 만큼 — 짧은 쪽으로 돈다 */
export function turnToward(a, b, rate, dt) {
  let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d));
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  return a + d * k;
}
