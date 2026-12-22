// Poly Studio 얼굴(순수, three·DOM 없음) — 표정 목록 · 아틀라스 칸 · 기분 → 표정 · 깜빡임·말하는 입.
//   설계: design.md. 그리기는 face-atlas.js(캔버스), 붙이기는 studio-crowd.js(머리 인스턴스 속성 faceCell).
//   얼굴은 단순한 만화체(점 눈·선 입·눈썹, 2026-12-11 사용자 결정 — 남녀 화풍 구분 없음). 눈 모양은 화풍(style-core)마다 한 벌.
//   아틀라스 = 8열 × (2행 × 눈 모양 수). 칸마다 투명 여백(머리 뒤쪽 UV 가 여기를 가리킴).

import { EYE_STYLES } from './style-core.mjs';

export const EXPRS = [
  'neutral', 'focus', 'happy', 'laugh', 'smile', 'surprise', 'worried', 'sad',
  'sleepy', 'curious', 'wince', 'determined', 'blink', 'talk', 'talkHappy', 'closedHappy',
];
const ROWS_PER = 2;
export const ATLAS = { cols: 8, rows: ROWS_PER * EYE_STYLES.length, cell: 128 };
/** 표정 이름 + 눈 모양 → [열, 행] */
export function faceCell(expr, eye = 'dot') {
  let i = EXPRS.indexOf(expr); if (i < 0) i = 0;
  const k = Math.max(0, EYE_STYLES.indexOf(eye));
  return [i % ATLAS.cols, Math.floor(i / ATLAS.cols) + k * ROWS_PER];
}
/** 칸 → UV 오프셋(텍스처 flipY = 위가 v 1) */
export function cellUV(col, row) { return [col / ATLAS.cols, 1 - (row + 1) / ATLAS.rows]; }
export const CELL_SCALE = [1 / ATLAS.cols, 1 / ATLAS.rows];

/** 깜빡일 때 눈 감은 칸(표정마다 어울리는 감은 눈) */
const BLINK_OF = { happy: 'closedHappy', laugh: 'closedHappy', smile: 'closedHappy', talkHappy: 'closedHappy' };

/**
 * 기분·상황 → 기본 표정.
 * @param m { v: 기분 -1..1, e: 에너지 0..1, working, waiting(답 기다림), stuck, recent:'ok'|'fail'|'cheer'|null }
 */
export function exprOf(m = {}) {
  const v = m.v ?? 0, e = m.e ?? 1;
  if (m.recent === 'cheer') return 'laugh';
  if (m.recent === 'fail') return 'wince';
  if (m.waiting) return 'curious';
  if (m.stuck) return 'worried';
  if (e < 0.22) return 'sleepy';
  if (v < -0.45) return 'sad';
  if (v < -0.15) return m.working ? 'determined' : 'worried';
  if (m.working) return v > 0.35 ? 'smile' : 'focus';
  if (v > 0.45) return 'happy';
  if (v > 0.15) return 'smile';
  return 'neutral';
}

/**
 * 얼굴 상태(사람마다 하나). 깜빡임은 시드 고정 간격(2.5～6초, 가끔 두 번), 말하는 동안 입을 0.11～0.16초마다 여닫음.
 * update(t, base, talking) → 표정 이름
 */
export class Face {
  constructor(seed = 1) {
    this.seed = seed >>> 0; this.next = 1 + (this.seed % 300) / 100; this.until = 0; this.n = 0;
    this.mouthT = 0; this.mouthOpen = false;
  }
  _r() { this.n++; const x = Math.sin(this.seed * 12.9898 + this.n * 78.233) * 43758.5453; return x - Math.floor(x); }
  update(t, base = 'neutral', talking = false) {
    if (t >= this.next) {
      this.until = t + 0.12;
      const dbl = this._r() < 0.18;
      this.next = t + (dbl ? 0.28 : 2.5 + this._r() * 3.5);
    }
    if (t < this.until && base !== 'sleepy' && base !== 'closedHappy') return BLINK_OF[base] || 'blink';
    if (talking) {
      if (t >= this.mouthT) { this.mouthOpen = !this.mouthOpen; this.mouthT = t + 0.11 + this._r() * 0.05; }
      if (this.mouthOpen) return base === 'happy' || base === 'smile' || base === 'laugh' ? 'talkHappy' : 'talk';
    }
    return base;
  }
}

