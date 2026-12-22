// Poly Studio 화풍(순수, three 없음) — 같은 리그·모션·스킨 위에 비율·머리 모양·눈·음영·외곽선을 묶어 바꾼다.
//   설계: design.md-B (2026-12-11 "귀여운 느낌이 너무 없다" → 시안 4종 비교).
//   한 사람의 화풍은 스켈레톤(skel.style)에 실린다 → 리그(비율)·모션(걸음새)·스킨(부위)·렌더러(음영·외곽선)가 같은 값을 본다.
//
//   heads   등신(머리 높이 = 키 / heads)      hScale  키 배수(머리가 커지면 몸을 조금 줄여 사무실 가구와 맞춤)
//   headW   머리 폭 배수                       round   둥근 머리(턱선 대신 볼이 통통한 윤곽, 머리카락 껍질도 같은 윤곽)
//   limbR   팔 굵기 배수 · legR 다리 굵기 배수  legK    다리 길이 배수(나머지는 몸통으로)
//     (다리를 팔만큼 굵히면 골반·배가 따라 커져 하체가 비대해짐 — 다리는 사람 비율 가까이, 12.11.)
//   shoulder 어깨 폭 배수                      bodyD   몸통 앞뒤 두께 배수(콩 모양)
//   neck    목 길이 배수                       hand    'box' 손바닥+엄지 | 'mitt' 동그란 손
//   foot    신발 크기 배수                     ears    귀 크기 배수(0 = 없음)
//   eye·eyeV 표정 아틀라스 눈 모양(face-atlas)·눈 높이(머리 높이 비, 안경 자리)
//   shade   'flat' 각진 면 | 'smooth' 매끈 | 'toon' 두세 단 만화 음영
//   outline 외곽선 두께(세계 단위, 0 = 없음)   pastel  옷 색을 흰색 쪽으로 섞는 정도
//   bounce  걸을 때 위아래 출렁임 배수         armAmp  팔 흔들기 배수
//   stride  걷기 보폭 배수(다리가 짧은 화풍은 조금 넓게 — 종종걸음이 너무 잦지 않게)
export const STYLES = {
  real: {
    name: '사람 5등신', note: '지금 시안 — 각진 로우폴리, 점 눈',
    heads: 5, hScale: 1, headW: 1, round: false, limbR: 1, legR: 1, legK: 1, shoulder: 1, bodyD: 1, neck: 1,
    hand: 'box', foot: 1, ears: 1, eye: 'dot', eyeV: 0.5, shade: 'flat', outline: 0, pastel: 0, bounce: 1, armAmp: 1, stride: 1,
  },
  soft: {
    name: '말랑 4등신', note: '둥근 머리·반짝 눈·매끈한 음영',
    heads: 4, hScale: 0.93, headW: 1.1, round: true, limbR: 1.12, legR: 1.0, legK: 0.94, shoulder: 0.94, bodyD: 1.06, neck: 0.55,
    hand: 'mitt', foot: 1.15, ears: 0.8, eye: 'shine', eyeV: 0.45, shade: 'smooth', outline: 0, pastel: 0.1, bounce: 1.35, armAmp: 1.15, stride: 1.06,
  },
  chibi: {
    name: '꼬마 3등신', note: '큰 머리·큰 눈·짧은 팔다리·외곽선',
    heads: 3, hScale: 0.84, headW: 1.2, round: true, limbR: 1.22, legR: 1.05, legK: 0.86, shoulder: 0.92, bodyD: 1.1, neck: 0.3,
    hand: 'mitt', foot: 1.35, ears: 0.6, eye: 'big', eyeV: 0.42, shade: 'toon', outline: 0.007, pastel: 0.16, bounce: 1.7, armAmp: 1.3, stride: 1.16,
  },
  toy: {
    name: '장난감 3.5등신', note: '콩 눈·통통한 몸·만화 음영',
    heads: 3.5, hScale: 0.88, headW: 1.16, round: true, limbR: 1.2, legR: 1.08, legK: 0.9, shoulder: 0.94, bodyD: 1.14, neck: 0.35,
    hand: 'mitt', foot: 1.25, ears: 0.7, eye: 'bean', eyeV: 0.45, shade: 'toon', outline: 0, pastel: 0.06, bounce: 1.5, armAmp: 1.2, stride: 1.12,
  },
};
export const STYLE_IDS = Object.keys(STYLES);
const DEFAULT_STYLE = 'real';
/** 표정 아틀라스의 눈 모양(행 묶음 순서) */
export const EYE_STYLES = ['dot', 'shine', 'big', 'bean', 'paw', 'patch']; // paw·patch = 동물 마을(critter-core) — 동그란 눈·ω 입·밝은 주둥이, patch 는 눈 둘레 검은 무늬(판다·너구리)

export function styleOf(id) { return (id && typeof id === 'object') ? id : STYLES[id] || STYLES[DEFAULT_STYLE]; }

/** '#rrggbb' 를 흰색 쪽으로 k 만큼 섞기(파스텔) */
export function pastel(hex, k) {
  if (!k || typeof hex !== 'string' || hex[0] !== '#') return hex;
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(c + (255 - c) * k);
  return '#' + ((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1);
}
