// Poly Studio 모션(순수, three 없음) — 절차적 동작 · 층 섞기 · 다리 IK · 기분 자세 · 2차 움직임.
//   설계: design.md. 리그 규약은 rig-core.mjs 머리말.
//
//   층(위에서 아래로 덮음)
//     1. 하체(loco)  : idle · walk(→ 뛰기, 2.0～2.6 m/s 에서 속도로 섞음) · run(뛰기, 2.7 m/s 이상) · sit — 뿌리 이동 + 발목 목표(몸 기준) → 2관절 IK 로 허벅지·무릎·발
//     2. 상체(loco 기본) : 걷기 팔 흔들기 · 서서 쉬는 팔 · 앉아 쉬는 팔
//     3. 몸짓(gesture) : type·point·give·carry·nod·cheer·clap·stretch·scratch·pat·wave·think·bow·raise·coffee·shrug·phone·sleepy
//                        상체 가림(mask upper). cheer·bow 는 서 있을 때만 하체 일부(뿌리 높이·숙임)도 씀(mask full)
//     4. 더함(additive): 숨쉬기 · 기분 자세(처짐·폄) · 시선(가슴·목·머리 나눔) · 회전 기울기 · 머리카락 스프링
//   전환은 층마다 0.22초 교차 섞기. 같은 입력(dt 순서·시드)이면 같은 출력 — 재생 결정적.
//   걷기 위상은 이동 거리로 진행(φ += v·dt / 보폭) → 디딤발이 바닥에 붙어 미끄러지지 않는다.

import { LOWER } from './rig-core.mjs';

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const smoother = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const frac = (x) => x - Math.floor(x);

/** 시드 고정 부드러운 잡음(-1..1) — 사인 세 개 합 */
export function noise1(seed, t) {
  const a = 1 + (seed % 7) * 0.13, b = 1.7 + (seed % 11) * 0.07, c = 2.9 + (seed % 5) * 0.11;
  const p = (seed % 97) * 0.37;
  return (Math.sin(t * a + p) * 0.5 + Math.sin(t * b + p * 1.7) * 0.3 + Math.sin(t * c + p * 2.3) * 0.2);
}

// ── 걸음새(성별·체형) ───────────────────────────────────────────────
export function gaitOf(skel) {
  const d = skel.dims, f = skel.sex === 'f';
  const leg = d.thigh + d.shin + d.ankle;
  const g = {
    leg,
    armAmp: f ? 0.36 : 0.44,          // 팔 흔들기(rad)
    elbow: f ? 0.32 : 0.26,           // 팔꿈치 기본 굽힘
    sway: f ? 0.07 : 0.04,            // 골반 기울기(rz)
    twist: f ? 0.13 : 0.08,           // 골반 비틀기(ry)
    shift: f ? 0.22 : 0.3,            // 디딤발 쪽으로 몸 옮김(엉덩 반폭 배수)
    stanceW: f ? -0.012 : 0.012,      // 발 사이 너비 보정(+ 바깥)
    bob: 1,                           // 위아래 출렁임 배수
    clear: 0.07,                      // 흔들발 들림(다리 길이 배수)
    lean: 0.035,                      // 걷기 앞 기울기
    armOut: f ? 0.07 : 0.1,           // 팔 벌림(몸통 비키기)
  };
  if (skel.build === 'sturdy') { g.armAmp *= 0.85; g.sway *= 1.35; g.twist *= 0.8; g.stanceW += 0.02; g.armOut += 0.05; g.bob = 0.85; }
  if (skel.build === 'slim') { g.armAmp *= 1.06; g.armOut -= 0.015; g.bob = 1.1; }
  const st = skel.style; // 화풍: 귀여운 쪽일수록 통통 튀고 팔을 크게, 굵은 팔은 몸에서 조금 벌림
  g.strideK = 1;
  if (st) { // 동물 마을 종별 걸음새(critter-core SPECIES.body): 골반 흔들림·비틀기·앞 기울기·팔 벌림·발 들기·뒤뚱·깡충·발 간격·꼬리 흔들기
    g.sway *= st.sway ?? 1; g.twist *= st.twist ?? 1; g.lean += st.lean ?? 0; g.armOut += st.armOut ?? 0; g.clear *= st.clear ?? 1;
    g.waddle = st.waddle ?? 0; g.hop = st.hop ?? 0; g.stanceW += st.stanceW ?? 0; g.wag = st.wag ?? 0; g.elbow += st.elbow ?? 0;
  }
  if (st) { g.strideK = st.stride ?? 1; g.bob *= st.bounce ?? 1; g.armAmp *= st.armAmp ?? 1; g.armOut += ((st.limbR ?? 1) - 1) * 0.09; g.clear *= 1 + ((st.bounce ?? 1) - 1) * 0.3; }
  return g;
}
/** 속도(세계 단위/초) → 한 주기 보폭(두 걸음). 걷기는 속도에 따라 늘고, 2.0～2.6 에서 뛰기로 넘어감 */
export function strideOf(g, v) {
  const walk = g.leg * (1.05 + 0.33 * Math.min(v, 1.8)) * (g.strideK ?? 1); // 다리가 짧은 만화 비율 → 걸음을 잦게(1.3 m/s 에서 분당 ~135걸음)
  const jog = g.leg * (2.25 + 0.35 * clamp(v - 2.3, 0, 2));
  return lerp(walk, jog, jogWeight(v));
}
export const jogWeight = (v) => smooth((v - 2.0) / 0.6);

// ── 다리 IK(시상면) ─────────────────────────────────────────────────
/** 허벅지 a·정강이 b, 발목 목표 (z 앞, y 위 — 엉덩관절 기준) → {hip(rx), knee(rx), reach(실제 닿은 거리 비)} */
export function legIK(a, b, z, y) {
  let d = Math.hypot(z, y);
  const dmax = (a + b) * 0.9995, dmin = Math.abs(a - b) + 1e-3;
  const reach = d / (a + b);
  d = clamp(d, dmin, dmax);
  const alpha = Math.atan2(z, -y);
  const beta = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const knee = PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  return { hip: -(alpha + beta), knee, reach };
}

// ── 하체 동작: 뿌리 + 발목 목표 ─────────────────────────────────────
// 결과 L = { root:{x,y,z,pitch,roll,yaw}, hips:[rx,ry,rz], feet:{L:{x,z,y,tilt}, R:{…}}, swing:{L,R} }
//   발목 목표는 '엉덩관절 아래 바닥' 기준 — x 바깥(+L 쪽 부호 그대로), z 앞, y 바닥에서 높이(발목 높이 제외)
function lowerBlank() {
  return { root: { x: 0, y: 0, z: 0, pitch: 0, roll: 0 }, hipH: 0, hips: [0, 0, 0], spine: [0, 0, 0], feet: { L: { x: 0, z: 0, y: 0, tilt: 0 }, R: { x: 0, z: 0, y: 0, tilt: 0 } } };
}

function lowerIdle(ctx, o) {
  const { skel, g, t, seed } = ctx, d = skel.dims;
  // 몸무게 옮기기: 6～10초마다 한쪽 다리로(부드럽게 넘어가고 머묾)
  const per = 6 + (seed % 5);
  const k = frac(t / per + (seed % 13) / 13);
  const side = Math.floor(t / per + (seed % 13) / 13) % 2 ? 1 : -1;
  const w = side * smooth(k / 0.18) * (1 - smooth((k - 0.82) / 0.18)); // -1..1, 머묾
  o.hipH = g.leg * 0.985 - Math.abs(w) * 0.006;
  o.root.x = w * d.hipHalf * 0.55;
  o.hips[2] = w * 0.05; o.hips[1] = w * 0.04;
  o.spine[2] = -w * 0.04;
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, free = w * sg < -0.2; // 몸무게가 반대쪽이면 쉬는 다리
    const f = o.feet[s];
    f.x = g.stanceW + (free ? 0.03 * Math.abs(w) : 0);
    f.z = free ? 0.05 * Math.abs(w) : 0;
    f.y = 0; f.tilt = 0;
    f.free = free ? Math.abs(w) : 0;
  }
}

function lowerWalk(ctx, o) {
  const { skel, g, v, phase } = ctx, d = skel.dims;
  const wj = jogWeight(v);                 // 0 걷기 … 1 뛰기
  const S = strideOf(g, v);
  const sf = lerp(0.6, 0.31, wj);          // 디딤 비율(뛰기는 0.31 → 두 발이 다 뜨는 구간이 생김)
  const L2 = d.thigh + d.shin;             // 엉덩관절 → 발목
  const front = lerp(0.42, 0.36, wj);      // 디딤 구간 중 엉덩관절 앞쪽 몫 — 앞으로 덜 뻗고 뒤로 밀어 냄(과보폭 막음)
  const toeArm = d.foot * 0.62;            // 발끝 → 발목(뒤꿈치 들 때 발목이 오르는 팔 길이)
  // ── 엉덩관절 높이 ──
  //   걷기: 디딤 중간에 가장 높고(무릎 13°), 두 발 디딤에서 낮음 — 앞발이 닿을 만큼만 낮춤, 출렁임은 다리 길이 4% 이내(×화풍 통통)
  const hMid = d.ankle + L2 * 0.993;
  const zF = S * sf * front;
  const reachH = d.ankle + Math.sqrt(Math.max(1e-6, (L2 * 0.996) ** 2 - zF * zF));
  const bobW = Math.max(hMid - reachH, g.leg * 0.025 * g.bob);
  const walkH = hMid - Math.min(bobW, g.leg * (0.06 + (g.hop ?? 0) * 0.07)) * (1 + Math.cos(4 * PI * phase)) / 2; // hop: 깡충(토끼·개구리)
  //   뛰기: 디딤 중간에 가장 낮고(무릎 ~45° 웅크림), 뜬 구간 가운데서 가장 높음
  const q = frac(phase * 2);              // 한 걸음 안 위상 — 0 = 앞발 닿음
  const runAmp = L2 * 0.04 * (1 + ((g.bob ?? 1) - 1) * 0.5);
  const runH = d.ankle + L2 * 0.955 - runAmp * Math.cos(TAU * (q - sf / 2));
  o.hipH = lerp(walkH, runH, wj);
  // ── 몸통 ──
  const c = Math.cos(TAU * phase), s1 = Math.sin(TAU * phase);
  o.root.x = g.shift * d.hipHalf * s1 * (1 - wj * 0.7);
  o.hips[2] = g.sway * s1 * (1 - wj * 0.5);
  if (g.waddle) { // 뒤뚱(오리·펭귄·통통한 몸): 골반을 디딤발 쪽으로 크게 기울이고(허벅지에서 되돌려 발은 제자리) 상체는 같은 쪽으로 따라 기움
    o.hips[2] += g.waddle * s1 * (1 - wj * 0.6); o.spine[2] -= g.waddle * 0.55 * s1 * (1 - wj * 0.6);
  }
  o.hips[1] = -g.twist * c * (1 + wj * 0.4);
  o.root.pitch = 0;
  o.spine[0] = g.lean + 0.02 * Math.min(v, 1.8) + wj * 0.12;
  const hipAnkle = o.hipH - d.ankle;
  // 디딤발이 닿으려면 발목이 얼마나 올라야 하나(뒤꿈치 들기) — 다리가 늘어나 발이 미끄러지지 않게
  const needLift = (z) => Math.max(0, hipAnkle - Math.sqrt(Math.max(0, (L2 * 0.997) ** 2 - z * z)));
  for (const side of ['L', 'R']) {
    const p = frac(phase + (side === 'L' ? 0 : 0.5));
    const f = o.feet[side];
    f.x = g.stanceW;
    const zLand = S * sf * front, zOff = -S * sf * (1 - front);
    if (p < sf) { // 디딤: 몸에 대해 일정 속도로 뒤로(바닥에 붙음)
      const u = p / sf;
      f.z = zLand - S * sf * u;
      let tilt = 0;
      if (u < 0.14) tilt = -0.24 * (1 - u / 0.14) * (1 - wj);                 // 뒤꿈치 닿음(뛰기는 발 앞쪽으로 닿음)
      const r = clamp((u - lerp(0.62, 0.5, wj)) / (1 - lerp(0.62, 0.5, wj)), 0, 1);
      let lift = toeArm * Math.sin(0.65 * r * r);                             // 뒤꿈치 듦(밀어 내기)
      lift = Math.max(lift, needLift(f.z));
      if (lift > 0) tilt = Math.max(tilt, Math.asin(clamp(lift / toeArm, 0, 1)));
      f.y = lift; f.tilt = tilt; f.swing = 0;
    } else { // 흔들: 뒤 → 앞. 시작은 디딤 끝 높이·각도에서 이어 받음(툭 끊기지 않게)
      const u = (p - sf) / (1 - sf);
      const lift0 = Math.max(toeArm * Math.sin(0.65), needLift(zOff));
      const tilt0 = Math.asin(clamp(lift0 / toeArm, 0, 1));
      // 앞뒤: 에르미트 곡선 — 떼는 순간과 닿는 순간 몸에 대한 발 속도를 디딤 속도(-S)에 맞춤 → 땅에서 발이 멈춘 채 닿음(미끄럼 없음),
      //   중간에 닿을 자리보다 조금 앞으로 나갔다 당겨 디딤(자연스러운 다리 끌어당김)
      const m = -S * (1 - sf) * lerp(0.75, 1, wj), u2 = u * u, u3 = u2 * u;
      f.z = (2 * u3 - 3 * u2 + 1) * zOff + (u3 - 2 * u2 + u) * m + (-2 * u3 + 3 * u2) * zLand + (u3 - u2) * m;
      const fade = lift0 * (1 - smooth(u / 0.45));
      // 걷기: 흔들 앞쪽에서 발목을 들어 무릎이 ~60° 굽음 + 바닥 비킴 / 뛰기: 뒤꿈치를 엉덩이 쪽으로 차올림 → 무릎 앞으로
      const yWalk = g.leg * (0.075 * Math.sin(PI * clamp(u / 0.7, 0, 1)) + g.clear * 0.5 * Math.pow(Math.sin(PI * u), 0.7));
      const yRun = L2 * (0.4 * Math.pow(Math.sin(PI * clamp(u / 0.78, 0, 1)), 1.3) * (1 - 0.3 * u) + 0.07 * Math.sin(PI * u)); // 닿기 직전까지 살짝 떠 무릎이 펴진 채 내딛지 않게
      f.y = Math.max(fade, lerp(yWalk, yRun, wj) * (1 + ((g.bob ?? 1) - 1) * 0.15));
      f.tilt = lerp(tilt0, lerp(-0.22, 0.05, wj), smooth(u * 1.3)) - lerp(0.12, 0.3, wj) * Math.sin(PI * u);
      f.swing = Math.sin(PI * u);
    }
  }
}

/** 이 사람에게 맞는 의자 방석 높이(사무용 의자처럼 다리에 맞춤): 무릎(허벅지 중심 높이)에서 정강이가 내려와 발이 닿는 높이.
 *  둥근 화풍(머리 크고 몸 짧음)은 앉은 눈높이가 책상 위 화면 위(deskH + 0.44, 얼굴 전체가 보이게)로 오도록 의자를 올리고 발은 띄움(대롱대롱) */
export function seatHeightOf(skel, deskH = 0.735) {
  const d = skel.dims;
  const legFit = d.shin + d.ankle - d.thighR * 0.95 - 0.004;
  let seat = Math.max(0.3, legFit);
  if (skel.style && skel.style.round) {
    const eyes = d.thighR * 0.95 + (skel.rootY - skel.hipY) + d.spine + d.chest + d.neck + skel.headH * 0.45; // 방석 → 앉은 눈높이
    seat = Math.max(seat, deskH + 0.44 - eyes);
  }
  return Math.min(0.56, seat);
}

function lowerSit(ctx, o) {
  const { skel, g, t, seed, seatH } = ctx, d = skel.dims;
  // seatH = 방석 윗면 높이. 허벅지 아랫면이 방석에 얹히도록 엉덩관절은 허벅지 반지름만큼 위
  const hs = (seatH ?? 0.46) + d.thighR * 0.95;
  o.hipH = hs;
  // 다리가 짧으면(귀여운 화풍) 의자 앞쪽에 걸터앉음 — 무릎이 방석 앞끝(seatFront, 의자 중심에서)보다 앞에 와야 정강이가 방석을 안 뚫음
  o.root.z = Math.max(-d.thighR * 0.4, (ctx.seatFront ?? 0.22) + d.shinR * 1.1 - d.thigh * 0.97);
  o.spine[0] = -0.04;
  // 다리 꼬기(앉아 쉬는 사람의 30%, 40초 주기 중 절반)
  const crossOK = ctx.crossLegs && (seed % 10) < 4;
  const per = 40, k = frac(t / per + (seed % 17) / 17);
  const cross = crossOK ? smooth((k - 0.1) / 0.06) * (1 - smooth((k - 0.55) / 0.06)) : 0;
  const knee = skel.sex === 'f' ? 0.0 : 0.035;
  for (const side of ['L', 'R']) {
    const f = o.feet[side];
    f.x = knee + g.stanceW * 0.5;
    // 허벅지는 방석 위에 수평(아랫면이 방석에 얹힘 — 기울이면 방석 앞쪽을 뚫음). 정강이가 길면 발을 앞으로 내밀어 바닥에,
    //   짧으면(귀여운 화풍) 무릎 바로 아래로 내려 발을 띄움(대롱대롱)
    const drop = hs - d.ankle, wob = 0.012 * noise1(seed + (side === 'L' ? 3 : 5), t * 0.2);
    if (d.shin * 0.995 >= drop) { f.z = d.thigh * 0.995 + Math.sqrt(Math.max(0, d.shin * d.shin * 0.99 - drop * drop)) + wob; f.y = 0; f.tilt = 0; }
    else { f.z = d.thigh * 0.995 + wob; f.y = drop - d.shin * 0.995; f.tilt = -0.25; }
  }
  if (cross > 0) { // 오른다리를 왼무릎 위로
    const f = o.feet.R;
    f.x = lerp(f.x, -(d.hipHalf * 2.1), cross);   // -는 몸 안쪽(오른쪽 다리 기준 바깥 부호 반대로 다룸)
    f.z = lerp(f.z, d.thigh * 0.95, cross);
    f.y = lerp(0, hs - d.ankle + d.thighR * 0.9 - d.shin * 0.15, cross);
    f.tilt = lerp(0, 0.45, cross);
    f.cross = cross;
  }
  // 발 까딱(다리를 안 꼬았을 때 가끔)
  if (!cross) { const tap = Math.max(0, Math.sin(t * 7.5)) * smooth(noise1(seed + 9, t * 0.15) * 2 - 1); o.feet.L.tilt = 0.18 * tap; }
}

// ── 상체 동작 ───────────────────────────────────────────────────────
// 상체 쪽 결과는 rot 표(뼈 → [rx,ry,rz])에 씀. side: L=+1, R=-1
function armRest(R, g, sx = 0) {
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    R['upperArm' + s] = [0.04, 0, sg * (g.armOut + sx)];
    R['foreArm' + s] = [-g.elbow * 0.55, sg * 0.15, 0];
    R['hand' + s] = [-0.08, 0, sg * 0.05];
  }
}
function upperWalk(ctx, R) {
  const { g, v, phase } = ctx;
  const wj = jogWeight(v);
  const amp = g.armAmp * clamp(0.5 + v * 0.3, 0.4, 1.35) * (ctx.energy ?? 1);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const p = frac(phase + (s === 'L' ? 0 : 0.5)); // 같은 쪽 다리 위상: 다리가 앞이면 팔은 뒤
    const c = Math.cos(TAU * p);
    // 걷기: 팔은 앞보다 뒤로 조금 더(어깨에서 늘어진 진자), 앞으로 갈 때 팔꿈치가 더 굽음
    // 뛰기: 팔꿈치 ~85° 고정, 손이 몸 가운데 쪽으로 오며 힘 있게 앞뒤로 침
    R['upperArm' + s] = [amp * c * lerp(1, 1.15, wj) + lerp(0.04, -0.12, wj), -sg * lerp(0.05, 0.12, wj) * c, sg * (g.armOut * lerp(1, 0.55, wj) + 0.02)];
    R['foreArm' + s] = [-(lerp(g.elbow * 0.8, 1.5, wj) + lerp(0.3, 0.15, wj) * Math.max(0, -c)), sg * lerp(0.12, 0.38, wj), 0];
    R['hand' + s] = [lerp(-0.1, 0.1, wj), 0, sg * 0.06];
  }
  const c = Math.cos(TAU * phase);
  R.chest = [0, g.twist * lerp(1.5, 2.2, wj) * c, 0];
  R.neck = [0, -g.twist * 0.4 * c, 0];
  R.head = [-0.02 - wj * 0.09, -g.twist * lerp(0.55, 0.9, wj) * c, 0]; // 앞으로 숙인 만큼 고개를 들어 시선 수평
}
function upperIdle(ctx, R) {
  armRest(R, ctx.g);
  const { t, seed } = ctx;
  R.head = [0.04 * noise1(seed + 1, t * 0.35), 0.18 * noise1(seed + 2, t * 0.22), 0.03 * noise1(seed + 4, t * 0.3)];
}
function upperSit(ctx, R) {
  // 책상에 팔 올려 둠(타자 전 자세)
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    R['upperArm' + s] = [-0.32, 0, sg * (ctx.g.armOut + 0.06)];
    R['foreArm' + s] = [-1.05, sg * 0.28, 0];
    R['hand' + s] = [0.15, 0, sg * 0.1];
  }
  R.head = [0.06 + 0.03 * noise1(ctx.seed + 1, ctx.t * 0.3), 0.12 * noise1(ctx.seed + 2, ctx.t * 0.2), 0];
}

/** 몸짓 표 — loop: 계속 되풀이, dur: 한 번 하고 끝나는 길이(초), mask: upper | full */
export const GESTURES = {
  type: { loop: true, mask: 'upper' },       // 앉아서 타자
  typeStand: { loop: true, mask: 'upper' },  // 서서 작업대 조작
  point: { loop: true, mask: 'upper' },      // 가리키기(지시)
  give: { loop: true, mask: 'upper', prop: 'paper' },   // 두 손으로 건넴
  carry: { loop: true, mask: 'upper', prop: 'paper' },  // 서류 들고 걷기
  nod: { dur: 1.4, mask: 'upper' },          // 끄덕(보고 받음)
  cheer: { dur: 1.8, mask: 'full' },         // 두 팔 번쩍 + 뜀
  clap: { dur: 1.6, mask: 'upper' },
  stretch: { dur: 3.2, mask: 'upper' },      // 기지개
  scratch: { dur: 2.2, mask: 'upper' },      // 머리 긁기(막힘)
  pat: { dur: 1.8, mask: 'upper' },          // 어깨 토닥(위로)
  wave: { dur: 1.6, mask: 'upper' },         // 손 흔들기(인사)
  think: { loop: true, mask: 'upper' },      // 턱 괴고 생각
  bow: { dur: 1.5, mask: 'full' },           // 고개 숙여 인사
  raise: { loop: true, mask: 'upper' },      // 손 들기(답 기다림)
  coffee: { loop: true, mask: 'upper', prop: 'cup' },   // 컵 들고 마심
  shrug: { dur: 1.3, mask: 'upper' },
  phone: { loop: true, mask: 'upper', prop: 'phone' },  // 휴대폰 봄
  sleepy: { loop: true, mask: 'upper' },     // 꾸벅꾸벅
};

function gestureRot(name, ctx, R, lo) {
  const { t, seed, g } = ctx; // t = 몸짓 시작 뒤 시간
  const T = ctx.T;            // 전역 시간(되풀이 잔떨림)
  const one = GESTURES[name] && GESTURES[name].dur ? clamp(t / GESTURES[name].dur, 0, 1) : 0;
  const env = GESTURES[name] && GESTURES[name].dur ? smooth(one / 0.15) * (1 - smooth((one - 0.82) / 0.18)) : 1; // 한 번짜리 들고 내림
  switch (name) {
    case 'type': case 'typeStand': {
      const st = name === 'typeStand';
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        const tap = Math.max(0, Math.sin(T * 17 + (s === 'L' ? 0 : 1.9) + (seed % 5))) * (0.5 + 0.5 * Math.max(0, noise1(seed + (s === 'L' ? 11 : 13), T * 1.3)));
        R['upperArm' + s] = [st ? -0.5 : -0.36, 0, sg * (g.armOut + 0.07)];
        R['foreArm' + s] = [(st ? -1.05 : -1.12) - 0.07 * tap, sg * 0.34, 0];
        R['hand' + s] = [0.22 + 0.16 * tap, 0, sg * 0.12];
      }
      R.spine = [0.05, 0, 0]; R.chest = [st ? 0.06 : 0.04, 0, 0];
      R.head = [0.14 + 0.03 * noise1(seed + 6, T * 0.5), 0.1 * noise1(seed + 7, T * 0.25), 0];
      break;
    }
    case 'point': {
      R.upperArmR = [-1.38, 0.1, -0.22]; R.foreArmR = [-0.12, 0, 0]; R.handR = [0.1, 0, 0];
      R.upperArmL = [0.05, 0, g.armOut + 0.05]; R.foreArmL = [-0.35, 0, 0];
      R.chest = [0, -0.18, 0]; R.head = [-0.04, -0.28, 0];
      const pulse = 0.05 * Math.sin(T * 4);
      R.upperArmR[0] += pulse;
      break;
    }
    case 'give': case 'carry': {
      const give = name === 'give';
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        R['upperArm' + s] = [give ? -0.92 : -0.42, 0, sg * (g.armOut - 0.02)];
        R['foreArm' + s] = [give ? -0.62 : -1.18, -sg * 0.45, 0];
        R['hand' + s] = [give ? -0.15 : 0.1, 0, -sg * 0.2];
      }
      if (give) { R.spine = [0.1, 0, 0]; R.head = [0.18, 0, 0]; }
      else R.head = [0.06, 0, 0];
      break;
    }
    case 'nod': {
      armRest(R, g);
      R.head = [0.06 + 0.24 * env * Math.max(0, Math.sin(t * TAU * 1.5)), 0, 0];
      break;
    }
    case 'cheer': {
      const up = env;
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        const wig = 0.12 * Math.sin(t * 14 + (s === 'L' ? 0 : 1));
        R['upperArm' + s] = [lerp(0, -2.7, up), 0, sg * lerp(g.armOut, 0.42, up) + wig * up];
        R['foreArm' + s] = [lerp(-0.3, -0.25, up), 0, 0];
        R['hand' + s] = [0, 0, sg * 0.2];
      }
      R.chest = [-0.12 * up, 0, 0]; R.head = [-0.2 * up, 0, 0];
      if (lo) { // 웅크렸다 뜀 두 번
        const c = (t % 0.9) / 0.9;
        const jump = c < 0.3 ? -0.07 * smooth(c / 0.3) : c < 0.65 ? -0.07 + 0.19 * Math.sin(PI * (c - 0.3) / 0.35) : -0.07 * (1 - smooth((c - 0.65) / 0.35));
        lo.hipH += jump * env * (t < 1.8 ? 1 : 0);
        if (jump > 0) for (const s of ['L', 'R']) lo.feet[s].tilt = 0.4 * (jump / 0.12);
      }
      break;
    }
    case 'clap': {
      const c = Math.sin(t * TAU * 3.2);
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        R['upperArm' + s] = [-0.7 * env, sg * 0.1, sg * (0.18 - 0.1 * env) ];
        R['foreArm' + s] = [-1.1 * env - 0.2, -sg * (0.55 + 0.25 * c) * env, 0];
        R['hand' + s] = [0, 0, -sg * 0.5 * env];
      }
      R.head = [-0.05 * env, 0, 0];
      break;
    }
    case 'stretch': {
      const lean = Math.sin(PI * one);
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        R['upperArm' + s] = [-2.85 * env, 0, sg * 0.18 * env];
        R['foreArm' + s] = [-0.9 * env, sg * 0.4, 0];
        R['hand' + s] = [0, 0, -sg * 0.6 * env];
      }
      R.spine = [-0.14 * lean, 0, 0.08 * Math.sin(TAU * one)]; R.chest = [-0.1 * lean, 0, 0]; R.head = [-0.22 * lean, 0, 0];
      break;
    }
    case 'scratch': {
      armRest(R, g);
      const sc = Math.sin(t * TAU * 4) * 0.12;
      R.upperArmR = [-2.2 * env, 0.3, -0.75 * env]; R.foreArmR = [-1.75 * env + sc, 0.2, 0]; R.handR = [0.3, 0, 0];
      R.head = [0.1 * env, -0.12 * env, 0.12 * env];
      break;
    }
    case 'pat': {
      armRest(R, g);
      const p = Math.max(0, Math.sin(t * TAU * 2)) * 0.18;
      R.upperArmR = [-1.25 * env, -0.25, -0.1]; R.foreArmR = [(-0.35 - p) * env, 0, 0]; R.handR = [0.35 * env, 0, 0];
      R.head = [0.12 * env, -0.1, 0.08];
      break;
    }
    case 'wave': {
      armRest(R, g);
      const w = Math.sin(t * TAU * 2.2) * 0.35;
      R.upperArmR = [-0.4 * env, 0, -1.35 * env]; R.foreArmR = [-1.2 * env, 0, w * env]; R.handR = [0, 0, 0];
      R.head = [-0.04, -0.15, 0.06];
      break;
    }
    case 'think': {
      R.upperArmR = [-0.55, 0.3, -0.05]; R.foreArmR = [-2.35, 0.25, 0]; R.handR = [0.4, 0, 0];
      R.upperArmL = [-0.35, -0.6, 0.2]; R.foreArmL = [-1.45, -0.9, 0]; R.handL = [0, 0, 0];
      R.head = [0.08 + 0.03 * noise1(seed, T * 0.4), -0.1, 0.12];
      break;
    }
    case 'bow': {
      armRest(R, g, -0.04);
      const b = Math.sin(PI * one) * env;
      R.spine = [0.38 * b, 0, 0]; R.chest = [0.12 * b, 0, 0]; R.head = [0.25 * b, 0, 0];
      if (lo) lo.root.z -= 0.04 * b;
      break;
    }
    case 'raise': {
      armRest(R, g);
      const w = 0.12 * Math.sin(T * TAU * 1.1);
      R.upperArmR = [-2.95, 0, -0.12 + w]; R.foreArmR = [-0.15, 0, 0]; R.handR = [0, 0, -w];
      R.head = [-0.08, -0.08, 0.05];
      break;
    }
    case 'coffee': {
      armRest(R, g);
      const sip = smooth((Math.sin(T * 0.7 + seed) - 0.6) / 0.3); // 가끔 들어 마심
      R.upperArmR = [-0.35 - 0.5 * sip, 0.2, -0.05]; R.foreArmR = [-1.5 - 0.6 * sip, 0.45, 0]; R.handR = [0, 0, 0.3];
      R.head = [0.04 - 0.22 * sip, 0, 0];
      break;
    }
    case 'shrug': {
      for (const s of ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        R['shoulder' + s] = [0, 0, sg * 0.3 * env];
        R['upperArm' + s] = [-0.15 * env, 0, sg * (g.armOut + 0.25 * env)];
        R['foreArm' + s] = [-1.3 * env, sg * -0.6 * env, 0];
        R['hand' + s] = [0, sg * 0.6 * env, 0];
      }
      R.head = [0, 0, 0.14 * env];
      break;
    }
    case 'phone': {
      R.upperArmR = [-0.3, 0.2, -0.04]; R.foreArmR = [-1.55, 0.6, 0]; R.handR = [0.2, 0, 0.4];
      R.upperArmL = [0.02, 0, g.armOut]; R.foreArmL = [-0.3, 0, 0];
      R.head = [0.32, 0.05, 0];
      const swipe = Math.max(0, Math.sin(T * 3 + seed)) * 0.12;
      R.handR[2] += swipe;
      break;
    }
    case 'sleepy': {
      armRest(R, g);
      const c = frac(T / 5.5 + (seed % 7) / 7);
      const drop = c < 0.8 ? smooth(c / 0.8) : 1 - smooth((c - 0.8) / 0.05); // 천천히 떨구다 퍼뜩
      R.head = [0.5 * drop, 0, 0.1 * drop]; R.neck = [0.15 * drop, 0, 0];
      break;
    }
  }
  return env;
}

// ── 섞기 도우미 ──────────────────────────────────────────────────────
function blendRot(dst, src, k, mask = null) {
  for (const b in src) {
    if (mask && !mask.has(b)) continue;
    const s = src[b], d = dst[b] || (dst[b] = [0, 0, 0]);
    d[0] = lerp(d[0], s[0], k); d[1] = lerp(d[1], s[1], k); d[2] = lerp(d[2], s[2], k);
  }
  if (k >= 1) return;
  // src 에 없는 뼈는 0 쪽으로(가림 안에서만)
  for (const b in dst) if (!src[b] && (!mask || mask.has(b))) { const d = dst[b]; d[0] *= 1 - k; d[1] *= 1 - k; d[2] *= 1 - k; }
}
function blendLower(a, b, k) {
  const o = lowerBlank();
  o.hipH = lerp(a.hipH, b.hipH, k);
  for (const key of ['x', 'y', 'z', 'pitch', 'roll']) o.root[key] = lerp(a.root[key] || 0, b.root[key] || 0, k);
  for (let i = 0; i < 3; i++) { o.hips[i] = lerp(a.hips[i], b.hips[i], k); o.spine[i] = lerp(a.spine[i], b.spine[i], k); }
  for (const s of ['L', 'R']) for (const key of ['x', 'z', 'y', 'tilt', 'swing', 'free', 'cross']) o.feet[s][key] = lerp(a.feet[s][key] || 0, b.feet[s][key] || 0, k);
  return o;
}

/** 하체 결과 → rot·root (IK) */
export function lowerToPose(skel, lo, P) {
  const d = skel.dims;
  P.root = { x: lo.root.x, y: lo.hipH - skel.hipY, z: lo.root.z, pitch: lo.root.pitch, roll: lo.root.roll };
  P.rot.hips = [lo.hips[0], lo.hips[1], lo.hips[2]];
  P.rot.spine = [lo.spine[0], lo.spine[1], lo.spine[2]];
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, f = lo.feet[s];
    const y = -(lo.hipH) + d.ankle + (f.y || 0);
    const z = f.z || 0;
    const ik = legIK(d.thigh, d.shin, z, y);
    // 바깥 벌림: 몸 옮김(root.x)을 되돌려 발을 제자리에. x>0 = 그 다리의 바깥
    const out = sg * (f.x || 0) - lo.root.x;
    const dl = Math.hypot(z, y);
    const rz = Math.atan2(out, dl) - lo.hips[2];
    P.rot['thigh' + s] = [ik.hip - lo.hips[0] - lo.root.pitch, -lo.hips[1] * 0.9, rz];
    P.rot['shin' + s] = [ik.knee, 0, 0];
    P.rot['foot' + s] = [(f.tilt || 0) - (ik.hip + ik.knee), 0, -rz * 0.6];
    P.reach = P.reach || {}; P.reach[s] = ik.reach;
  }
}

// ── 애니메이터 ──────────────────────────────────────────────────────
const XF = 0.22; // 교차 섞기 시간(초)

export class Animator {
  /** @param skel makeSkeleton 결과 @param seed 정수(노드 id 해시) */
  constructor(skel, seed = 1) {
    this.skel = skel; this.g = gaitOf(skel); this.seed = seed >>> 0;
    this.T = 0; this.phase = 0;
    this.loco = 'idle'; this.locoPrev = null; this.locoK = 1;
    this.gest = null; this.gestPrev = null; this.gestK = 1; this.gestT = 0; this.gestPrevT = 0;
    this.speed = 0;
    this.look = [0, 0]; this.lookV = [0, 0];
    this.hair = [0, 0]; this.hairV = [0, 0]; this._lastHipH = null; this._lastV = 0; this._vy = 0;
    this.lean = 0;
    this.pose = { root: {}, rot: {}, props: null, dyn: { hair: this.hair } };
  }
  /** 지금 몸짓을 바꿈(같으면 그대로). 한 번짜리가 끝나면 null 로 돌아감 */
  setGesture(name) {
    name = name && GESTURES[name] ? name : null;
    if (name === this.gest) return;
    this.gestPrev = this.gest; this.gestPrevT = this.gestT; this.gest = name; this.gestT = 0; this.gestK = 0;
  }
  setLoco(name) {
    if (name === this.loco) return;
    this.locoPrev = this.loco; this.loco = name; this.locoK = 0;
  }
  /**
   * @param dt 초(재생이면 가상 시간)
   * @param inp {loco, speed, gesture, mood:{v,e}, look:[yaw,pitch], turnRate, seatH(방석 윗면), seatFront(방석 앞끝, 의자 중심에서), crossLegs}
   */
  update(dt, inp = {}) {
    dt = clamp(dt, 0, 0.1);
    this.T += dt;
    if (inp.loco) this.setLoco(inp.loco);
    if (inp.gesture !== undefined) this.setGesture(inp.gesture);
    const v = this.loco === 'walk' ? Math.max(0.05, inp.speed ?? 1.4) : this.loco === 'run' ? Math.max(2.7, inp.speed ?? 3.2) : 0;
    this.speed = v;
    if (v > 0) this.phase = frac(this.phase + (v * dt) / strideOf(this.g, v));
    this.locoK = Math.min(1, this.locoK + dt / XF);
    this.gestK = Math.min(1, this.gestK + dt / XF);
    this.gestT += dt; this.gestPrevT += dt;
    const G = this.gest && GESTURES[this.gest];
    if (G && G.dur && this.gestT >= G.dur) this.setGesture(null);

    const mood = inp.mood || { v: 0, e: 1 };
    const ctx = { skel: this.skel, g: this.g, t: this.T, T: this.T, seed: this.seed, v, phase: this.phase, seatH: inp.seatH, seatFront: inp.seatFront, crossLegs: inp.crossLegs !== false, energy: lerp(0.75, 1.1, mood.e ?? 1) };

    // 1. 하체
    const lowerOf = (name) => { const o = lowerBlank(); (name === 'walk' || name === 'run' ? lowerWalk : name === 'sit' ? lowerSit : lowerIdle)(ctx, o); return o; };
    let lo = lowerOf(this.loco);
    if (this.locoK < 1 && this.locoPrev) lo = blendLower(lowerOf(this.locoPrev), lo, smooth(this.locoK));

    // 2. 상체 기본
    const upperOf = (name) => { const R = {}; (name === 'walk' || name === 'run' ? upperWalk : name === 'sit' ? upperSit : upperIdle)(ctx, R); return R; };
    const R = upperOf(this.loco);
    if (this.locoK < 1 && this.locoPrev) { const Rp = upperOf(this.locoPrev); const k = smooth(this.locoK); const out = {}; blendRot(out, Rp, 1); blendRot(out, R, k); Object.assign(R, out); }

    // 3. 몸짓(상체 가림, 서 있을 때 full 은 하체 뿌리도)
    const standing = this.loco === 'idle';
    const applyG = (name, t, k) => {
      if (!name || k <= 0) return;
      const Rg = {}; const c2 = { ...ctx, t };
      const full = GESTURES[name].mask === 'full' && standing;
      const loG = full ? blendLower(lo, lo, 0) : null;
      gestureRot(name, c2, Rg, loG);
      // 걷는 동안 상체 몸짓은 팔만 가리고 걷기 몸통 흔들림은 남김
      blendRot(R, Rg, k, this.loco === 'walk' || this.loco === 'run' ? new Set(['shoulderL', 'shoulderR', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'head', 'neck']) : null);
      if (loG) { const m = blendLower(lo, loG, k); lo.hipH = m.hipH; lo.root = m.root; for (const s of ['L', 'R']) lo.feet[s].tilt = m.feet[s].tilt; }
    };
    if (this.gestK < 1 && this.gestPrev) applyG(this.gestPrev, this.gestPrevT, 1 - smooth(this.gestK));
    applyG(this.gest, this.gestT, smooth(this.gestK));

    // 4. 더함 — 기분 자세·숨·시선·회전 기울기
    const P = this.pose; P.rot = {};
    lowerToPose(this.skel, lo, P);
    for (const b in R) {
      if (LOWER.has(b) && b !== 'hips') continue;
      const cur = P.rot[b] || [0, 0, 0];
      const r = R[b];
      P.rot[b] = b === 'spine' ? [cur[0] + r[0], cur[1] + r[1], cur[2] + r[2]] : [r[0], r[1], r[2]];
    }
    const add = (b, x, y = 0, z = 0) => { const r = P.rot[b] || (P.rot[b] = [0, 0, 0]); r[0] += x; r[1] += y; r[2] += z; };
    const sad = clamp(-(mood.v ?? 0), 0, 1) * 0.75 + (1 - clamp(mood.e ?? 1, 0, 1)) * 0.5;
    const glad = clamp(mood.v ?? 0, 0, 1);
    add('chest', 0.15 * sad - 0.06 * glad); add('neck', 0.08 * sad); add('head', 0.1 * sad - 0.05 * glad);
    add('shoulderL', 0, 0, -0.07 * sad + 0.02 * glad); add('shoulderR', 0, 0, 0.07 * sad - 0.02 * glad);
    const br = Math.sin(TAU * this.T / lerp(4.2, 3.2, clamp(mood.e ?? 1, 0, 1)) + this.seed);
    add('chest', -0.014 * br); add('shoulderL', 0, 0, 0.01 * br); add('shoulderR', 0, 0, -0.01 * br);
    // 시선(머리가 먼저, 몸이 따라옴): 임계 감쇠 스프링
    const want = inp.look || [0, 0];
    const lyaw = clamp((want[0] || 0) + (inp.turnRate || 0) * 0.22, -1.3, 1.3), lpit = clamp(want[1] || 0, -0.5, 0.5);
    const w0 = 14;
    for (let i = 0; i < 2; i++) {
      const tgt = i ? lpit : lyaw;
      const a = w0 * w0 * (tgt - this.look[i]) - 2 * w0 * this.lookV[i];
      this.lookV[i] += a * dt; this.look[i] += this.lookV[i] * dt;
    }
    add('chest', 0, this.look[0] * 0.2); add('neck', this.look[1] * 0.35, this.look[0] * 0.3); add('head', this.look[1] * 0.65, this.look[0] * 0.5);
    // 돌 때 안쪽으로 기울기
    const tl = clamp(-(inp.turnRate || 0) * v * 0.04, -0.12, 0.12);
    this.lean = lerp(this.lean, tl, 1 - Math.exp(-dt * 8));
    P.root.roll = (P.root.roll || 0) + this.lean;
    // 머리카락 스프링: 위아래 가속·앞뒤 가속에 늦게 따라옴
    if (this._lastHipH != null && dt > 0) {
      const vy = (lo.hipH - this._lastHipH) / dt, ay = (vy - this._vy) / dt, ax = (v - this._lastV) / dt;
      this._vy = vy;
      const k = 60, c = 7;
      // 입력 상한: 위아래 출렁임 ±0.22, 속도 변화 ±0.15, 달리는 바람 ≤ 0.16 — 머리카락이 막대처럼 뜨지 않게
      const fx = clamp(-ay * 0.0025, -0.22, 0.22) + clamp(-ax * 0.04, -0.15, 0.15) + Math.min(0.16, v * 0.06);
      const fz = clamp(-this.lean * 1.5, -0.2, 0.2) + (this.g.wag ? this.g.wag * Math.sin(this.T * 9 + this.seed) : 0); // wag: 꼬리 흔들기(강아지)
      this.hairV[0] += (k * (fx - this.hair[0]) - c * this.hairV[0]) * dt; this.hair[0] = clamp(this.hair[0] + this.hairV[0] * dt, -0.3, 0.45);
      this.hairV[1] += (k * (fz - this.hair[1]) - c * this.hairV[1]) * dt; this.hair[1] = clamp(this.hair[1] + this.hairV[1] * dt, -0.25, 0.25);
    }
    this._lastHipH = lo.hipH; this._lastV = v;
    P.props = G && G.prop ? G.prop : null;
    P.loco = this.loco; P.gesture = this.gest;
    return P;
  }
}

