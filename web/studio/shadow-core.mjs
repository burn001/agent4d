// 폴리 스튜디오 그림자 — 순수 규칙: 켬/끔 값 읽기 + 그림자 맵이 덮을 범위.
// 넓은 사무실 전체를 한 장에 담으면 픽셀이 커져 바닥에 줄무늬가 생긴다. 그래서 카메라가 보는 바닥 둘레만 덮고(가까울수록 선명),
// 범위는 단계로만 바뀌고 자리는 그림자 픽셀 격자에 맞춘다(카메라가 움직여도 가장자리가 떨리지 않게).
export const SHADOW_MAP = 2048;
export const SUN = [26, 48, 34];      // 해의 방향(복셀 오피스 배치와 같은 값)
export const REACH = 2.5;             // 덮는 반지름 = 카메라 ~ 바라보는 바닥 거리 × 이 값
const R_MIN = 14, STEP = 1.25;

/** '1'·'on' → true, '0'·'off' → false, 그 밖 null */
export function normShadow(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return s === '1' || s === 'on' || s === 'true' ? true : s === '0' || s === 'off' || s === 'false' ? false : null;
}

const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const L = norm(SUN), RX = norm(cross([0, 1, 0], L)), UP = cross(L, RX);

/**
 * 그림자 카메라 자리. cam = 카메라 위치 [x,y,z], dir = 보는 방향(단위), bounds = 배치 상자 {minX,maxX,minZ,maxZ}
 * → { x, y, z(가운데), R(반 폭), texel(픽셀 한 칸의 세계 크기), normalBias }
 */
export function fitShadow(cam, dir, bounds, map = SHADOW_MAP) {
  const bx = (bounds.minX + bounds.maxX) / 2, bz = (bounds.minZ + bounds.maxZ) / 2;
  const bR = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2 + 6;
  const h = Math.max(1, cam[1]);
  const d = dir[1] < -0.12 ? h / -dir[1] : h / 0.12; // 바라보는 바닥까지(수평에 가까우면 한도)
  let R = R_MIN; while (R < d * REACH) R *= STEP;
  let c = [cam[0] + dir[0] * d, 0, cam[2] + dir[2] * d];
  if (R >= bR) { R = bR; c = [bx, 0, bz]; }
  const texel = (2 * R) / map;
  const u = Math.round(dot(c, RX) / texel) * texel, v = Math.round(dot(c, UP) / texel) * texel, w = dot(c, L);
  return { x: RX[0] * u + UP[0] * v + L[0] * w, y: RX[1] * u + UP[1] * v + L[1] * w, z: RX[2] * u + UP[2] * v + L[2] * w, R, texel, normalBias: Math.min(0.12, texel * 1.6) };
}
