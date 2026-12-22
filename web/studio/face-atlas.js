// Poly Studio 표정 아틀라스(캔버스) — face-core.mjs 의 EXPRS × 눈 모양(style-core EYE_STYLES). 배경 투명, 특징만 제 색으로 그림.
//   눈 모양: dot 점 눈(사람 5등신) · shine 반짝 눈(말랑) · big 큰 눈(꼬마) · bean 콩 눈(장난감). 모양마다 2행(표정 16칸).
//   칸 안 좌표: u 0..1(왼→오, 캐릭터의 오른쪽이 u 작은 쪽 — 화면에서 보는 그대로), v 0..1(턱 → 정수리). 캔버스 y = (1 - v)·칸.
//   머리 형상(studio-geo head·headR)이 앞면을 x → u = 0.5 + x, y → v = y 로 평면 투영한다.
import { EXPRS, ATLAS, faceCell } from './face-core.mjs';
import { EYE_STYLES } from './style-core.mjs';

const INK = '#2a1f1d', MOUTH = '#6e2a2e', TONGUE = '#e0727a', SWEAT = '#8fd3ff', WHITE = '#ffffff', IRIS = '#6b4a3a';

/** 눈 모양별 얼굴 배치·크기. ey 눈 높이 · du 눈 간격(반) · rx/ry 눈 반지름 · brow 눈썹 높이 · mouth 입 높이 · ms 입 크기
 *  blushV/blushDU 홍조 자리 · blush 늘 있는 홍조 세기 · shine 하이라이트 수 · iris 눈동자 색 · browK 눈썹(0 = 표정 때만) */
const FACES = {
  dot: { ey: 0.5, du: 0.135, rx: 0.034, ry: 0.046, brow: 0.615, mouth: 0.255, ms: 1, blushV: 0.375, blushDU: 0.215, blush: 0, blushR: [0.05, 0.026], shine: 0, iris: null, browK: 1, browW: 0.05 },
  shine: { ey: 0.44, du: 0.15, rx: 0.046, ry: 0.062, brow: 0.565, mouth: 0.225, ms: 0.85, blushV: 0.335, blushDU: 0.24, blush: 0.55, blushR: [0.055, 0.03], shine: 1, iris: null, browK: 1, browW: 0.04 },
  big: { ey: 0.41, du: 0.165, rx: 0.064, ry: 0.088, brow: 0.56, mouth: 0.19, ms: 0.75, blushV: 0.3, blushDU: 0.27, blush: 0.85, blushR: [0.058, 0.032], shine: 2, iris: IRIS, browK: 0.8, browW: 0.04 },
  bean: { ey: 0.45, du: 0.14, rx: 0.026, ry: 0.052, brow: 0.57, mouth: 0.245, ms: 0.8, blushV: 0.34, blushDU: 0.235, blush: 0.9, blushR: [0.045, 0.032], shine: 0, iris: null, browK: 0, browW: 0.035 },
  // 동물 마을: 동그랗고 반짝이는 눈, 평소 입은 ω, 털색 위에 밝은 주둥이(반투명 흰색이라 어느 털색에도 어울림)
  paw: { ey: 0.48, du: 0.175, rx: 0.058, ry: 0.067, brow: 0.6, mouth: 0.245, ms: 0.75, blushV: 0.35, blushDU: 0.27, blush: 0.75, blushR: [0.055, 0.03], shine: 2, iris: null, browK: 0, browW: 0.035, muzzle: [0.3, 0.12, 0.085], neutral: 'cat' },
  patch: { ey: 0.48, du: 0.175, rx: 0.056, ry: 0.064, brow: 0.62, mouth: 0.245, ms: 0.75, blushV: 0.34, blushDU: 0.28, blush: 0.6, blushR: [0.05, 0.028], shine: 2, iris: null, browK: 0, browW: 0.035, muzzle: [0.3, 0.12, 0.085], neutral: 'cat', patch: '#2c2a33' },
};

export function drawAtlas(canvas = null) {
  const { cols, rows, cell } = ATLAS;
  const cv = canvas || (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cols * cell, rows * cell) : document.createElement('canvas'));
  cv.width = cols * cell; cv.height = rows * cell;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  for (const eye of EYE_STYLES) EXPRS.forEach((e) => {
    const [col, row] = faceCell(e, eye);
    g.save(); g.translate(col * cell, row * cell); g.scale(cell, cell);
    g.beginPath(); g.rect(0.03, 0.03, 0.94, 0.94); g.clip(); // 가장자리 여백은 늘 투명
    drawFace(g, e, FACES[eye]);
    g.restore();
  });
  return cv;
}

const P = (u, v) => [u, 1 - v];
function ell(g, u, v, rx, ry, fill, rot = 0) { const [x, y] = P(u, v); g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
function stroke(g, w, c = INK) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
function path(g, pts) { g.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = P(u, v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); }
function quad(g, a, c, b) { const [x0, y0] = P(...a), [cx, cy] = P(...c), [x1, y1] = P(...b); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); }

/** 열린 눈 — 점(타원), 큰 눈은 눈동자 색 + 하이라이트 둘, 반짝 눈은 하이라이트 하나 */
function eyeOpen(g, sg, F, { h = 1, look = 0, big = 1 } = {}) {
  const u = 0.5 + sg * F.du + look, rx = F.rx * big, ry = F.ry * h * big;
  if (F.patch) ell(g, u, F.ey, rx * 1.28, ry * 1.24, WHITE); // 무늬 위에서도 눈이 보이게 흰 테
  ell(g, u, F.ey, rx, ry, INK);
  if (F.iris) ell(g, u, F.ey - ry * 0.28, rx * 0.72, ry * 0.55, F.iris);
  if (F.shine >= 1 && h > 0.6) ell(g, u - rx * 0.32, F.ey + ry * 0.38, rx * 0.36, ry * 0.3, WHITE);
  if (F.shine >= 2 && h > 0.6) ell(g, u + rx * 0.35, F.ey - ry * 0.42, rx * 0.17, ry * 0.14, WHITE);
}
function eyeClosed(g, sg, F, happy = false) {
  const u = 0.5 + sg * F.du, w = Math.max(0.036, F.rx * 1.05), k = F.ry / 0.046;
  if (happy) quad(g, [u - w, F.ey - 0.01 * k], [u, F.ey + 0.05 * k], [u + w, F.ey - 0.01 * k]);
  else quad(g, [u - w, F.ey + 0.005], [u, F.ey - 0.03 * k], [u + w, F.ey + 0.005]);
  stroke(g, 0.015 + (k - 1) * 0.004, F.patch ? WHITE : INK);
}
function eyeHalf(g, sg, F) { // 졸린 눈: 아래 반만
  const u = 0.5 + sg * F.du, w = Math.max(0.037, F.rx * 1.08);
  if (F.patch) ell(g, u, F.ey - F.ry * 0.26, w * 1.25, F.ry * 0.7, WHITE);
  ell(g, u, F.ey - F.ry * 0.26, w, F.ry * 0.55, INK);
  path(g, [[u - w * 1.2, F.ey + 0.006], [u + w * 1.2, F.ey + 0.006]]); stroke(g, 0.016, F.patch ? WHITE : INK);
}
/** 눈썹. tilt > 0 = 안쪽이 올라감(걱정), < 0 = 안쪽이 내려감(단호). force = 눈썹 없는 얼굴도 이 표정엔 그림 */
function brow(g, sg, F, { up = 0, tilt = 0, force = false } = {}) {
  if (!F.browK && !force) return;
  const u = 0.5 + sg * F.du, v = F.brow + up, w = F.browW;
  path(g, [[u - sg * w * 0.9, v + tilt * 0.03], [u + sg * w * 0.9, v - tilt * 0.01]]); stroke(g, 0.017 * (F.browK || 0.8));
}
function blush(g, F, k = 0) {
  const a = Math.min(1, Math.max(F.blush, k));
  if (a <= 0) return;
  for (const sg of [1, -1]) ell(g, 0.5 + sg * F.blushDU, F.blushV, F.blushR[0] * (0.85 + 0.2 * a), F.blushR[1] * (0.85 + 0.2 * a), `rgba(255,120,130,${(0.22 + 0.2 * a).toFixed(3)})`);
}

function mouth(g, kind, F) {
  const m = F.mouth, s = F.ms, X = (dx) => 0.5 + dx * s, Y = (dy) => m + dy * s;
  switch (kind) {
    case 'line': path(g, [[X(-0.04), m], [X(0.04), m]]); stroke(g, 0.014); break;
    case 'smile': quad(g, [X(-0.06), Y(0.012)], [0.5, Y(-0.03)], [X(0.06), Y(0.012)]); stroke(g, 0.015); break;
    case 'grin': { // 웃으며 벌림(D 모양)
      path(g, [[X(-0.08), Y(0.02)], [X(0.08), Y(0.02)]]); const [cx, cy] = P(0.5, Y(-0.07)), [x1, y1] = P(X(-0.08), Y(0.02));
      g.quadraticCurveTo(cx, cy, x1, y1); g.closePath(); g.fillStyle = MOUTH; g.fill();
      ell(g, 0.5, Y(-0.028), 0.03 * s, 0.014 * s, TONGUE); break;
    }
    case 'open': ell(g, 0.5, m, 0.03 * s, 0.026 * s, MOUTH); ell(g, 0.5, Y(-0.012), 0.02 * s, 0.009 * s, TONGUE); break;
    case 'o': ell(g, 0.5, Y(-0.005), 0.022 * s, 0.03 * s, MOUTH); break;
    case 'frown': quad(g, [X(-0.05), Y(-0.016)], [0.5, Y(0.018)], [X(0.05), Y(-0.016)]); stroke(g, 0.015); break;
    case 'wavy': path(g, [[X(-0.06), m], [X(-0.03), Y(0.012)], [0.5, m], [X(0.03), Y(0.012)], [X(0.06), m]]); stroke(g, 0.013); break;
    case 'tight': path(g, [[X(-0.06), Y(0.006)], [X(-0.02), Y(-0.006)], [X(0.02), Y(0.006)], [X(0.06), Y(-0.006)]]); stroke(g, 0.014); break;
    case 'small': quad(g, [X(-0.03), Y(0.005)], [0.5, Y(-0.012)], [X(0.03), Y(0.005)]); stroke(g, 0.013); break;
    case 'cat': path(g, [[X(-0.05), Y(0.01)], [X(-0.025), Y(-0.01)], [0.5, Y(0.005)], [X(0.025), Y(-0.01)], [X(0.05), Y(0.01)]]); stroke(g, 0.013); break;
  }
}
function sweat(g, F) { ell(g, 0.5 + F.du + 0.09, F.ey + 0.14, 0.022, 0.032, SWEAT); }

function drawFace(g, e, F) {
  const both = (f) => { f(1); f(-1); };
  if (F.muzzle) { const [v, rx, ry] = F.muzzle; ell(g, 0.5, v, rx, ry, 'rgba(255,255,255,0.42)'); } // 밝은 주둥이
  if (F.patch) for (const sg of [1, -1]) ell(g, 0.5 + sg * (F.du + 0.012), F.ey - 0.012, F.rx * 1.95, F.ry * 1.75, F.patch, sg * 0.45); // 판다·너구리 눈 무늬
  blush(g, F, { happy: 1, laugh: 1.15, smile: 0.7, talkHappy: 0.7, closedHappy: 0.8 }[e] || 0); // 홍조는 눈·입 아래(먼저)
  switch (e) {
    case 'neutral': both((s) => { eyeOpen(g, s, F); brow(g, s, F); }); mouth(g, F.neutral || 'small', F); break;
    case 'focus': both((s) => { eyeOpen(g, s, F, { h: 0.7 }); brow(g, s, F, { up: -0.012, tilt: -0.5, force: true }); }); mouth(g, 'line', F); break;
    case 'happy': both((s) => { eyeClosed(g, s, F, true); brow(g, s, F, { up: 0.012 }); }); mouth(g, 'smile', F); break;
    case 'laugh': both((s) => { eyeClosed(g, s, F, true); brow(g, s, F, { up: 0.02 }); }); mouth(g, 'grin', F); break;
    case 'smile': both((s) => { eyeOpen(g, s, F); brow(g, s, F, { up: 0.006 }); }); mouth(g, 'smile', F); break;
    case 'surprise': both((s) => { eyeOpen(g, s, F, { big: 1.25 }); brow(g, s, F, { up: 0.035, force: true }); }); mouth(g, 'o', F); sweat(g, F); break;
    case 'worried': both((s) => { eyeOpen(g, s, F, { h: 0.9 }); brow(g, s, F, { tilt: 1.1, up: 0.01, force: true }); }); mouth(g, 'wavy', F); sweat(g, F); break;
    case 'sad': both((s) => { eyeOpen(g, s, F, { h: 0.8 }); brow(g, s, F, { tilt: 1.3, force: true }); }); mouth(g, 'frown', F); break;
    case 'sleepy': both((s) => { eyeHalf(g, s, F); brow(g, s, F, { up: -0.008 }); }); mouth(g, 'o', F); break;
    case 'curious': eyeOpen(g, 1, F, { big: 1.18 }); eyeOpen(g, -1, F, { h: 0.85 }); brow(g, 1, F, { up: 0.03, force: true }); brow(g, -1, F, { tilt: -0.3, force: true }); mouth(g, 'cat', F); break;
    case 'wince': both((s) => { eyeClosed(g, s, F); brow(g, s, F, { tilt: 1.2, up: -0.005, force: true }); }); mouth(g, 'tight', F); sweat(g, F); break;
    case 'determined': both((s) => { eyeOpen(g, s, F, { h: 0.85 }); brow(g, s, F, { tilt: -1.1, up: -0.008, force: true }); }); mouth(g, 'line', F); break;
    case 'blink': both((s) => { eyeClosed(g, s, F); brow(g, s, F); }); mouth(g, F.neutral || 'small', F); break;
    case 'talk': both((s) => { eyeOpen(g, s, F); brow(g, s, F, { up: 0.008 }); }); mouth(g, 'open', F); break;
    case 'talkHappy': both((s) => { eyeOpen(g, s, F); brow(g, s, F, { up: 0.012 }); }); mouth(g, 'grin', F); break;
    case 'closedHappy': both((s) => { eyeClosed(g, s, F, true); brow(g, s, F, { up: 0.012 }); }); mouth(g, 'smile', F); break;
  }
}
