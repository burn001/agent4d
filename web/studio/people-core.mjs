// 폴리 스튜디오 사람 직원(Kenney Mini Characters, CC0) — 순수 규칙(DOM·three 없음). .
//   studioAct(studio-act-core)가 고른 동작 { loco, speed, gesture } → 바탕 클립(GLB 안 32개 중 하나) + 덧씌우는 팔·머리 몸짓 + 손 소품.
//   Kenney 뼈는 7개(root·torso·head·arm-left·arm-right·leg-left·leg-right, 쉬는 자세 = 회전 없음 = T자, 팔꿈치 없음)라
//   클립에 없는 몸짓(손 흔들기·박수·가리키기·기지개·턱 괴기…)은 팔 전체를 어깨에서 돌려 만든다 — 팔이 가리킬 방향 벡터로 적음.
//   축(모델 공간 = 뼈 지역 공간): +x = 캐릭터 왼쪽, +y = 위, +z = 앞. 쉬는 자세에서 왼팔은 +x, 오른팔은 −x 로 뻗어 있다.

/** 모델(파일 이름 character-<성>-<글자>). 팀장은 정장 차림 둘 중에서, 팀원은 나머지 열 중에서(같은 노드 = 같은 사람).
 *  경찰 모자 차림(male-c)은 사무실에 어울리지 않아 뺌. */
export const LEAD_PEOPLE = ['male-d', 'female-d'];
export const STAFF_PEOPLE = ['male-a', 'male-b', 'male-e', 'male-f', 'female-a', 'female-b', 'female-c', 'female-e', 'female-f'];
export const PEOPLE = [...LEAD_PEOPLE, ...STAFF_PEOPLE]; // 불러올 모델

/** 모델 원래 키(0.671)를 이 키(m)로 — 머리가 몸 반이라 복셀 사람(1.7)보다 작게 해야 사무실 비율이 맞음, 책상은 발판으로 */
export const PERSON_H = 1.35;
export const MODEL_H = 0.6713;
/** 모델 단위 표지: 어깨(팔 뼈) 높이·눈·머리 꼭대기 */
export const MODEL_SHOULDER = 0.2878, MODEL_EYE = 0.47, MODEL_TOP = MODEL_H;
/** 걷기 클립 재생 1배일 때 세계 속력(m/s, 키 PERSON_H 기준) — 발이 미끄러지지 않게 재생 속도를 맞춘다 */
export const WALK_V = 1.25, SPRINT_V = 2.6, SPRINT_AT = 1.9;

/** 노드 해시 → 모델 이름 */
export function personOf(hash, lead = false) {
  const h = hash >>> 0;
  const list = lead ? LEAD_PEOPLE : STAFF_PEOPLE;
  return list[h % list.length];
}

const SIT_LIKE = new Set(['type', 'typeStand']);

/**
 * 동작 계획. act = studioAct 결과(speed 는 스켈레톤 단위 — scale 을 곱해 세계 속력으로), scale = 그 배율.
 * 반환 { clip, ts(재생 배율), over(덧씌울 몸짓 | null), prop('cup'|'paper'|'phone'|null) }
 */
export function personPlan(act, scale = 1) {
  const g = act.gesture || null;
  if (act.loco === 'walk' || act.loco === 'run') {
    const v = Math.max(0, (act.speed || 0) * scale);
    const sprint = act.loco === 'run' || v >= SPRINT_AT;
    const ts = sprint ? clamp(v / SPRINT_V, 0.7, 1.6) : clamp(v / WALK_V, 0.45, 1.6);
    const carry = g === 'carry' ? 'paper' : g === 'coffee' ? 'cup' : null;
    return { clip: sprint ? 'sprint' : 'walk', ts, over: carry ? (carry === 'paper' ? 'holdBoth' : 'holdRight') : null, prop: carry };
  }
  switch (g) {
    case 'type': case 'typeStand': return { clip: 'holding-both', ts: 1, over: 'type', prop: null };
    case 'point': return { clip: 'idle', ts: 1, over: 'point', prop: null };
    case 'give': return { clip: 'holding-both', ts: 1, over: 'give', prop: 'paper' };
    case 'carry': return { clip: 'holding-both', ts: 1, over: null, prop: 'paper' };
    case 'nod': return { clip: 'emote-yes', ts: 1, over: null, prop: null };
    case 'shrug': return { clip: 'emote-no', ts: 1, over: null, prop: null };
    case 'cheer': return { clip: 'jump', ts: 0.7, over: 'armsUp', prop: null };
    case 'clap': return { clip: 'idle', ts: 1, over: 'clap', prop: null };
    case 'stretch': return { clip: 'idle', ts: 1, over: 'armsUp', prop: null };
    case 'scratch': return { clip: 'idle', ts: 1, over: 'scratch', prop: null };
    case 'pat': return { clip: 'interact-right', ts: 0.8, over: null, prop: null };
    case 'wave': return { clip: 'idle', ts: 1, over: 'wave', prop: null };
    case 'think': return { clip: 'idle', ts: 1, over: 'think', prop: null };
    case 'bow': return { clip: 'idle', ts: 1, over: 'bow', prop: null };
    case 'raise': return { clip: 'idle', ts: 1, over: 'raise', prop: null };
    case 'coffee': return { clip: 'holding-right', ts: 1, over: 'sip', prop: 'cup' };
    case 'phone': return { clip: 'holding-right', ts: 1, over: 'phone', prop: 'phone' };
    case 'sleepy': return { clip: 'idle', ts: 0.6, over: 'sleepy', prop: null };
    default: return { clip: 'idle', ts: 1, over: null, prop: null };
  }
}

/** 서서 타자 치는 몸짓인가(발판에 올라서는 자세) */
export const typing = (g) => SIT_LIKE.has(g);

/**
 * 덧씌울 몸짓의 뼈별 목표 — t = 몸짓 시각(초), seed = 사람마다 다른 위상.
 *   armL·armR = 팔이 가리킬 방향(모델 공간 단위 벡터 [x, y, z] — +x 왼쪽·+y 위·+z 앞). 쉬는 자세(T자: 왼팔 +x, 오른팔 −x)에서 그 방향으로 돌린다.
 *   head·torso = 오일러 [x, y, z] 라디안(쉬는 자세 = 0, +x = 앞으로 숙임).
 * 반환 { armL?, armR?, head?, torso? } — 없는 뼈는 클립 그대로.
 */
export function overlayPose(name, t, seed = 0) {
  const s = Math.sin, ph = seed * 1.7;
  switch (name) {
    case 'type': { // 두 팔 앞 아래로 — 번갈아 톡톡(왼·오 반 박자 차이)
      const a = 0.08 * Math.max(0, s(t * 11 + ph)), b = 0.08 * Math.max(0, s(t * 11 + ph + Math.PI));
      return { armL: [0.18, -0.38 + a, 0.9], armR: [-0.18, -0.38 + b, 0.9], head: [0.18, 0, 0] };
    }
    case 'holdBoth': return { armL: [0.22, -0.45, 0.86], armR: [-0.22, -0.45, 0.86] };
    case 'holdRight': return { armR: [-0.18, -0.5, 0.85] };
    case 'give': { const b = 0.05 * s(t * 2 + ph); return { armL: [0.2, -0.12 + b, 0.97], armR: [-0.2, -0.12 + b, 0.97] }; }
    case 'point': return { armR: [-0.32 + 0.04 * s(t * 3 + ph), 0.18, 0.93], head: [-0.05, -0.2, 0] };
    case 'armsUp': { const w = 0.08 * s(t * 6); return { armL: [0.62 + w, 0.78, 0.05], armR: [-0.62 - w, 0.78, 0.05] }; }
    case 'clap': { // 두 팔 앞으로, 안쪽으로 모았다 벌렸다
      const c = 0.06 + 0.34 * (0.5 + 0.5 * s(t * 14 + ph));
      return { armL: [c, -0.15, 0.97], armR: [-c, -0.15, 0.97] };
    }
    case 'scratch': return { armR: [-0.25 + 0.08 * s(t * 9 + ph), 0.8, 0.25], head: [0.05, 0, -0.12] };
    case 'wave': return { armR: [-0.55 + 0.4 * s(t * 8 + ph), 0.82, 0.15] };
    case 'think': return { armR: [-0.05, 0.5, 0.86], head: [0.12, 0.1, 0.1 + 0.03 * s(t * 1.5 + ph)] };
    case 'bow': return { torso: [0.45, 0, 0], head: [0.2, 0, 0] };
    case 'raise': return { armR: [-0.6 + 0.04 * s(t * 2.5 + ph), 0.8, 0.12] }; // 큰 머리에 가리지 않게 조금 바깥으로
    case 'sip': { // 컵을 들고 있다가 가끔 입으로(5초마다 1.2초)
      const u = ((t + seed * 3) % 5) / 1.2, up = u < 1 ? s(u * Math.PI) : 0;
      return { armR: [-0.18 + 0.12 * up, -0.5 + 1.05 * up, 0.85 - 0.1 * up], head: [-0.15 * up, 0, 0] };
    }
    case 'phone': return { armR: [0.05, -0.25, 0.97], head: [0.38, 0, 0] };
    case 'sleepy': { // 고개가 천천히 떨어졌다 번쩍
      const u = ((t + seed * 2) % 3.2) / 3.2, d = u < 0.85 ? u / 0.85 : 1 - (u - 0.85) / 0.15;
      return { head: [0.15 + 0.4 * d, 0, 0], torso: [0.06 * d, 0, 0] };
    }
    default: return null;
  }
}

/** 쉬는 자세(T자)의 팔 방향 */
export const ARM_REST = { armL: [1, 0, 0], armR: [-1, 0, 0] };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
