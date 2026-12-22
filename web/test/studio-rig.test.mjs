// Poly Studio 리그·모션·스킨·얼굴 순수 코어 시험 (design-office2-20261211)
import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES, STYLE_IDS, EYE_STYLES, pastel } from '../studio/style-core.mjs';
import { BONES, PARENT, makeSkeleton, baseSkeletons, solve, qEuler, qRot, SEXES, BUILDS, HEADS } from '../studio/rig-core.mjs';
import { Animator, GESTURES, legIK, strideOf, gaitOf, seatHeightOf } from '../studio/motion-core.mjs';
import { characterOf, piecesOf, farPiecesOf, GEOS, HAIR, TOP } from '../studio/skin-core.mjs';
import { EXPRS, faceCell, exprOf, Face, ATLAS } from '../studio/face-core.mjs';
import { HAIR_STYLES, TOPS, BOTTOMS, appearance } from '../voxel/appearance-core.mjs';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≉ ${b} (±${eps})`);

test('스켈레톤: 기본형 6종 · 뼈 19개 · 부모가 먼저 · 성별·체형 차이', () => {
  const all = baseSkeletons();
  assert.equal(all.length, SEXES.length * BUILDS.length);
  assert.equal(BONES.length, 19);
  for (const b of BONES) if (PARENT[b]) assert.ok(BONES.indexOf(PARENT[b]) < BONES.indexOf(b), b);
  assert.equal(HEADS, 5, '기본 5등신(사용자 결정)');
  const m = makeSkeleton('m'), f = makeSkeleton('f'), st = makeSkeleton('m', 'sturdy'), sl = makeSkeleton('m', 'slim');
  assert.ok(f.H < m.H, '여성 기본 키가 작음');
  assert.ok(f.dims.shoulderHalf < m.dims.shoulderHalf && f.dims.pelvisHalf > m.dims.pelvisHalf, '어깨·골반 비율');
  assert.ok(st.dims.shoulderHalf > m.dims.shoulderHalf && st.dims.thighR > m.dims.thighR && sl.dims.armR < m.dims.armR, '체형 폭·굵기');
  // 쉬는 자세: 머리 꼭대기 = 키, 발목 높이 = ankle
  const W = solve(m, { root: {}, rot: {} });
  near(W.head.p[1] + m.headH, m.H, 1e-6, '머리 꼭대기');
  near(W.footL.p[1], m.dims.ankle, 1e-6, '발목');
  assert.ok(W.upperArmL.p[0] > 0 && W.upperArmR.p[0] < 0, '+X = 왼쪽');
});

test('회전 규약: 다리 rx<0 앞으로 · 무릎 rx>0 뒤로 · 왼팔 rz>0 바깥 · 척추 rx>0 앞으로 숙임', () => {
  const s = makeSkeleton('m');
  const W0 = solve(s, { root: {}, rot: {} });
  const W1 = solve(s, { root: {}, rot: { thighL: [-0.5, 0, 0] } });
  assert.ok(W1.footL.p[2] > W0.footL.p[2] + 0.1);
  const W2 = solve(s, { root: {}, rot: { shinL: [0.8, 0, 0] } });
  assert.ok(W2.footL.p[2] < W0.footL.p[2] - 0.1);
  const W3 = solve(s, { root: {}, rot: { upperArmL: [0, 0, 0.8] } });
  assert.ok(W3.foreArmL.p[0] > W0.foreArmL.p[0] + 0.1);
  const W4 = solve(s, { root: {}, rot: { upperArmR: [0, 0, -0.8] } });
  assert.ok(W4.foreArmR.p[0] < W0.foreArmR.p[0] - 0.1);
  const W5 = solve(s, { root: {}, rot: { spine: [0.4, 0, 0] } });
  assert.ok(W5.head.p[2] > W0.head.p[2] + 0.1);
  // 쿼터니언 회전이 단위 길이를 지킴
  const v = qRot(qEuler(0.3, -1.1, 0.7), [0, -1, 0]);
  near(Math.hypot(...v), 1, 1e-9);
});

test('다리 IK: 풀이 → FK 발목이 목표에 닿음(1mm), 닿지 않는 목표는 쭉 편 다리', () => {
  const s = makeSkeleton('f', 'sturdy'), d = s.dims;
  const hipJ = (W) => { const t = W.thighL.p; return t; };
  for (const [z, y] of [[0, -0.6], [0.2, -0.55], [-0.15, -0.62], [0.33, -0.4], [0.05, -0.3]]) {
    const ik = legIK(d.thigh, d.shin, z, y);
    const W = solve(s, { root: {}, rot: { thighL: [ik.hip, 0, 0], shinL: [ik.knee, 0, 0] } });
    const h = hipJ(W);
    near(W.footL.p[2] - h[2], z, 1e-3, `z(${z},${y})`);
    near(W.footL.p[1] - h[1], y, 1e-3, `y(${z},${y})`);
    assert.ok(ik.knee >= 0, '무릎은 앞으로만 굽음');
  }
  const far = legIK(d.thigh, d.shin, 0, -5);
  assert.ok(far.knee < 0.1 && far.reach > 1);
});

function run(skel, frames, inp, dt = 1 / 60, seed = 7, base = { x: 0, z: 0, yaw: 0 }, move = 0) {
  const an = new Animator(skel, seed);
  const out = [];
  let z = base.z;
  for (let i = 0; i < frames; i++) {
    const P = an.update(dt, typeof inp === 'function' ? inp(i * dt) : inp);
    z += move * dt;
    out.push(solve(skel, P, {}, { ...base, z }));
    out[out.length - 1]._P = JSON.parse(JSON.stringify(P));
  }
  return out;
}

test('서기: 몸무게를 옮겨도 두 발목이 바닥 높이(1cm) · 쉬는 다리는 살짝 들림만', () => {
  for (const sk of baseSkeletons()) {
    const fr = run(sk, 60 * 12, { loco: 'idle' });
    for (const W of fr.slice(30)) for (const s of ['L', 'R']) {
      assert.ok(W['foot' + s].p[1] >= sk.dims.ankle - 0.01, `${sk.sex}:${sk.build} 발이 바닥 아래`);
      assert.ok(W['foot' + s].p[1] <= sk.dims.ankle + 0.03, `${sk.sex}:${sk.build} 발이 너무 뜸`);
    }
  }
});

test('걷기: 디딤발이 바닥에 붙음(미끄럼 ≤ 2.5cm) · 발이 바닥을 뚫지 않음 · 속도마다', () => {
  for (const sk of [makeSkeleton('m'), makeSkeleton('f', 'slim'), makeSkeleton('m', 'sturdy')]) {
    for (const v of [0.9, 1.4, 1.9]) {
      const fr = run(sk, 60 * 6, { loco: 'walk', speed: v }, 1 / 60, 3, { x: 0, z: 0, yaw: 0 }, v);
      let worst = 0;
      for (const s of ['L', 'R']) {
        let z0 = null;
        for (const W of fr.slice(40)) {
          const f = W['foot' + s].p;
          assert.ok(f[1] >= sk.dims.ankle - 0.02, `발이 바닥 아래 ${f[1]}`);
          const down = f[1] < sk.dims.ankle + 0.004;
          if (down) { if (z0 == null) z0 = f[2]; worst = Math.max(worst, Math.abs(f[2] - z0)); } else z0 = null;
        }
      }
      assert.ok(worst <= 0.025, `${sk.sex}:${sk.build} v${v} 미끄럼 ${worst.toFixed(3)}`);
    }
  }
});

test('걷기 자연스러움: 위아래 출렁임 ≤ 다리 6% · 디딤 중간 무릎 ≤ 30° · 흔들 무릎 ≥ 45°(모든 화풍)', () => {
  for (const st of STYLE_IDS) {
    const sk = makeSkeleton('m', 'average', { style: st });
    const an = new Animator(sk, 5);
    let lo = 9, hi = -9, stanceKnee = 0, swingKnee = 0;
    for (let i = 0; i < 60 * 4; i++) {
      const P = an.update(1 / 60, { loco: 'walk', speed: 1.3 });
      if (i < 60) continue;
      const h = P.root.y; lo = Math.min(lo, h); hi = Math.max(hi, h);
      const p = an.phase; // 왼발: 0～0.6 디딤
      if (p > 0.2 && p < 0.4) stanceKnee = Math.max(stanceKnee, P.rot.shinL[0]);
      if (p > 0.6) swingKnee = Math.max(swingKnee, P.rot.shinL[0]);
    }
    const leg = gaitOf(sk).leg;
    assert.ok(hi - lo <= leg * 0.06 + 1e-3, `${st} 출렁임 ${((hi - lo) / leg).toFixed(3)}`);
    assert.ok(stanceKnee <= 30 * Math.PI / 180, `${st} 디딤 무릎 ${(stanceKnee * 57.3).toFixed(0)}°`);
    assert.ok(swingKnee >= 45 * Math.PI / 180, `${st} 흔들 무릎 ${(swingKnee * 57.3).toFixed(0)}°`);
  }
});

test('뛰기: 두 발이 다 뜨는 구간 · 디딤발 미끄럼 ≤ 3cm · 바닥 안 뚫음 · 팔꿈치 ≥ 70°(모든 화풍)', () => {
  for (const st of STYLE_IDS) for (const sx of ['m', 'f']) {
    const sk = makeSkeleton(sx, 'average', { style: st });
    const v = 3.2;
    const fr = run(sk, 60 * 4, { loco: 'run', speed: v }, 1 / 120, 3, { x: 0, z: 0, yaw: 0 }, v);
    let flight = 0, worst = 0;
    const z0 = { L: null, R: null };
    for (const W of fr.slice(60)) {
      const up = (s) => W['foot' + s].p[1] > sk.dims.ankle + 0.01;
      if (up('L') && up('R')) flight++;
      for (const s of ['L', 'R']) {
        const f = W['foot' + s].p;
        assert.ok(f[1] >= sk.dims.ankle - 0.02, `${st}:${sx} 발이 바닥 아래`);
        if (f[1] < sk.dims.ankle + 0.004) { if (z0[s] == null) z0[s] = f[2]; worst = Math.max(worst, Math.abs(f[2] - z0[s])); } else z0[s] = null;
      }
    }
    assert.ok(flight > 10, `${st}:${sx} 뜬 구간 없음`);
    assert.ok(worst <= 0.03, `${st}:${sx} 미끄럼 ${worst.toFixed(3)}`);
    assert.ok(-fr.at(-1)._P.rot.foreArmL[0] >= 70 * Math.PI / 180, `${st}:${sx} 팔꿈치`);
  }
});

test('걸음새: 빠를수록 보폭이 길고, 여성은 골반 흔들림이 큼', () => {
  const m = gaitOf(makeSkeleton('m')), f = gaitOf(makeSkeleton('f'));
  assert.ok(strideOf(m, 1.8) > strideOf(m, 1.0) && strideOf(m, 3) > strideOf(m, 1.8));
  assert.ok(f.sway > m.sway && f.twist > m.twist);
});

test('앉기: 엉덩관절이 의자 높이 · 발은 바닥 · 무릎은 앞', () => {
  const sk = makeSkeleton('m');
  const seat = seatHeightOf(sk);
  const fr = run(sk, 120, { loco: 'sit', seatH: seat, crossLegs: false });
  const W = fr.at(-1);
  near(W.thighL.p[1], seat + sk.dims.thighR * 0.95, 0.01, '엉덩관절(허벅지 아랫면 = 방석 윗면)');
  near(W.shinL.p[1], W.thighL.p[1], 0.02, '허벅지 수평(방석을 안 뚫음)');
  for (const s of ['L', 'R']) {
    near(W['foot' + s].p[1], sk.dims.ankle, 0.012, '발 바닥');
    assert.ok(W['shin' + s].p[2] > W['thigh' + s].p[2] + sk.dims.thigh * 0.7, '무릎이 앞');
  }
});

test('앉기(모든 화풍): 의자 높이는 다리에 맞춤 · 허벅지가 방석에 얹히고 무릎이 방석 앞끝보다 앞 · 발은 바닥 아래로 안 감', () => {
  for (const st of STYLE_IDS) for (const sex of SEXES) for (const build of BUILDS) {
    const sk = makeSkeleton(sex, build, { style: st });
    const seat = seatHeightOf(sk);
    const fr = run(sk, 120, { loco: 'sit', seatH: seat, seatFront: 0.22, crossLegs: false });
    const W = fr.at(-1), d = sk.dims;
    for (const s of ['L', 'R']) {
      assert.ok(W['thigh' + s].p[1] - d.thighR >= seat - 0.012, `${st} ${sex}${build} 허벅지 아랫면이 방석 위`);
      assert.ok(W['shin' + s].p[2] >= 0.22 + d.shinR * 0.9, `${st} ${sex}${build} 무릎이 방석 앞끝 앞 (${W['shin' + s].p[2].toFixed(3)})`);
      assert.ok(W['foot' + s].p[1] >= d.ankle - 0.012, `${st} 발이 바닥 아래로 안 감`);
    }
  }
});

test('몸짓: 모든 몸짓 × 서기·걷기·앉기에서 유한한 값 · 한 번짜리는 끝나면 null', () => {
  const sk = makeSkeleton('f');
  for (const g of Object.keys(GESTURES)) for (const loco of ['idle', 'walk', 'sit']) {
    const an = new Animator(sk, 11);
    for (let i = 0; i < 60 * 4; i++) {
      const P = an.update(1 / 60, { loco, speed: 1.2, gesture: i === 0 ? g : undefined, seatH: 0.46 });
      for (const b in P.rot) for (const x of P.rot[b]) assert.ok(Number.isFinite(x), `${g}/${loco}/${b}`);
      for (const k in P.root) assert.ok(Number.isFinite(P.root[k]), `${g}/${loco}/root.${k}`);
    }
    if (GESTURES[g].dur) assert.equal(an.gest, null, `${g} 끝`);
    else assert.equal(an.gest, g);
  }
});

test('결정성: 같은 시드·같은 dt 순서면 같은 자세', () => {
  const sk = makeSkeleton('m', 'slim');
  const seq = (t) => ({ loco: t < 2 ? 'walk' : t < 3 ? 'idle' : 'sit', speed: 1.3, gesture: t > 3.5 ? 'type' : null, mood: { v: -0.4, e: 0.5 }, look: [0.4, 0.1] });
  const a = run(sk, 300, seq, 1 / 50, 99), b = run(sk, 300, seq, 1 / 50, 99);
  assert.deepEqual(a.at(-1)._P, b.at(-1)._P);
  const c = run(sk, 300, seq, 1 / 50, 98);
  assert.notDeepEqual(a.at(-1)._P.rot.head, c.at(-1)._P.rot.head, '시드가 다르면 잔움직임이 다름');
});

test('기분 자세: 시무룩하면 가슴·머리가 숙여짐', () => {
  const sk = makeSkeleton('m');
  const sad = run(sk, 30, { loco: 'idle', mood: { v: -1, e: 0.2 } }).at(-1)._P, glad = run(sk, 30, { loco: 'idle', mood: { v: 1, e: 1 } }).at(-1)._P;
  assert.ok(sad.rot.chest[0] > glad.rot.chest[0] + 0.15);
});

test('스킨: 모든 머리 모양·윗옷·아래옷이 부위를 만들고, 뼈·형상·색이 유효', () => {
  const styles = new Set([...Object.values(HAIR_STYLES.m).flat(), ...Object.values(HAIR_STYLES.f).flat()]);
  for (const h of styles) assert.ok(HAIR[h], `머리 ${h}`);
  for (const t of new Set(Object.values(TOPS).flat())) assert.ok(TOP[t], `윗옷 ${t}`);
  const roles = ['lead', 'annex', 'staff', 'wf', 'operator', 'guest'];
  const seen = { hair: new Set(), top: new Set(), bottom: new Set() };
  for (let i = 0; i < 600; i++) {
    const C = characterOf('n' + i, roles[i % roles.length]);
    seen.hair.add(C.A.hairStyle); seen.top.add(C.A.top); seen.bottom.add(C.A.bottom);
    for (const p of [...C.pieces, ...C.far]) {
      assert.ok(BONES.includes(p.bone), p.bone);
      assert.ok(GEOS.includes(p.geo), p.geo);
      assert.match(p.color, /^#[0-9a-f]{6}$/i);
      for (const x of [...p.at, ...p.size]) assert.ok(Number.isFinite(x));
    }
    assert.equal(C.pieces.filter((p) => p.face).length, 1, '얼굴은 하나');
    assert.ok(C.pieces.filter((p) => !p.prop).length <= 70, '부위 수 상한');
    assert.equal(C.far.length, 6);
  }
  assert.ok(seen.hair.size >= 12 && seen.top.size >= 10 && seen.bottom.size >= 6, '변형이 고루 나옴');
  // 같은 노드 = 같은 사람(복셀 오피스 외형과 같음)
  assert.deepEqual(characterOf('abc', 'staff').A, appearance('abc', 'staff'));
});

test('얼굴: 눈 모양마다 한 벌 — 표정 칸이 겹치지 않고 아틀라스를 꽉 채움 · 기분 → 표정 · 깜빡임 결정적', () => {
  const seen = new Set();
  for (const eye of EYE_STYLES) for (const e of EXPRS) {
    const [c, r] = faceCell(e, eye);
    assert.ok(c >= 0 && c < ATLAS.cols && r >= 0 && r < ATLAS.rows);
    seen.add(c + ',' + r);
  }
  assert.equal(seen.size, EXPRS.length * EYE_STYLES.length);
  assert.equal(ATLAS.cols * ATLAS.rows, seen.size, '빈 칸 없음');
  assert.deepEqual(faceCell('happy'), faceCell('happy', 'dot'), '기본 눈 = 점 눈');
  assert.equal(exprOf({ recent: 'cheer' }), 'laugh');
  assert.equal(exprOf({ waiting: true }), 'curious');
  assert.equal(exprOf({ e: 0.1 }), 'sleepy');
  assert.equal(exprOf({ v: -0.8 }), 'sad');
  assert.equal(exprOf({ working: true }), 'focus');
  const seq = (seed) => { const f = new Face(seed); const o = []; for (let t = 0; t < 20; t += 0.05) o.push(f.update(t, 'neutral', t > 10 && t < 12)); return o; };
  assert.deepEqual(seq(5), seq(5));
  const s = seq(5);
  assert.ok(s.includes('blink') && s.includes('talk'), '깜빡임·말하는 입');
  assert.ok(s.filter((x) => x === 'blink').length < s.length * 0.12, '깜빡임은 짧게');
});

test('화풍: 시안 4종 — 등신·비율이 화풍대로, 기본(real)은 그대로, 걷기 발이 바닥에 붙음 · 눈 모양·형상 키가 맞음', () => {
  const base = makeSkeleton('m', 'average');
  assert.deepEqual(makeSkeleton('m', 'average', { style: 'real' }).dims, base.dims, 'real = 지금 시안과 같음');
  for (const id of STYLE_IDS) {
    const st = STYLES[id];
    assert.ok(EYE_STYLES.includes(st.eye), id + ' 눈 모양');
    for (const sex of SEXES) for (const build of BUILDS) {
      const sk = makeSkeleton(sex, build, { style: id });
      assert.ok(Math.abs(sk.H / sk.headH - st.heads) < 1e-9, id + ' 등신');
      // 몸 길이 합은 머리 아래 높이와 같음(다리·목을 줄인 만큼 몸통으로)
      const d = sk.dims, sum = d.ankle + d.shin + d.thigh + d.pelvis + d.spine + d.chest + d.neck;
      assert.ok(Math.abs(sum - (sk.H - sk.headH)) < 1e-9, id + ' 몸 길이 합');
      const an = new Animator(sk, 7), W = {};
      let minY = 9;
      for (let i = 0; i < 90; i++) {
        const P = an.update(1 / 30, { loco: 'walk', speed: 1.2, mood: { v: 0, e: 0.8 } });
        solve(sk, P, W, { x: 0, z: 0, yaw: 0, y: 0 });
        if (i > 30) minY = Math.min(minY, W.footL.p[1], W.footR.p[1]);
      }
      assert.ok(Number.isFinite(minY) && minY > -0.02 && minY < d.ankle * 1.6, `${id} ${sex}${build} 발 높이 ${minY.toFixed(3)}`);
    }
  }
  assert.ok(makeSkeleton('m', 'average', { style: 'chibi' }).headH > base.headH * 1.3, '꼬마는 머리가 큼');
  const C = characterOf('style-x', 'staff', { style: 'chibi' });
  assert.ok(C.pieces.some((p) => p.geo === 'headR') && !C.pieces.some((p) => p.geo === 'head'), '둥근 머리');
  assert.ok(C.pieces.every((p) => !/^cap[TSBL]$/.test(p.geo)), '머리카락 껍질도 둥근 판');
  assert.ok(C.pieces.every((p) => GEOS.includes(p.geo)), '모든 형상 키가 목록에 있음');
  assert.equal(pastel('#000000', 0.5), '#808080');
});


// ── 동물 마을(critter-core) ──
import { critterOf, SPECIES, SPECIES_IDS, speciesOf } from '../studio/critter-core.mjs';
test('동물 마을: 종 24+ · 모든 종이 유효한 조각(형상·수치) · 같은 id 는 같은 캐릭터 · 머리카락 없음', () => {
  assert.ok(SPECIES_IDS.length >= 24);
  for (const sp of SPECIES_IDS) for (let k = 0; k < 4; k++) {
    const c = critterOf('t-' + sp + k, k ? 'staff' : 'lead', { species: sp });
    assert.equal(c.species, sp);
    for (const p of c.pieces) {
      assert.ok(GEOS.includes(p.geo), `${sp} 형상 ${p.geo}`);
      assert.ok([...p.at, ...p.size].every(Number.isFinite), `${sp} 수치`);
      assert.ok(/^#[0-9a-f]{6}$/i.test(p.color), `${sp} 색 ${p.color}`);
    }
    assert.ok(!c.pieces.some((p) => p.hairCap), `${sp} 머리카락`);
    assert.ok(c.pieces.some((p) => p.face), `${sp} 얼굴`);
    assert.ok(['paw', 'patch'].includes(c.skel.style.eye));
  }
  const a = critterOf('same', 'staff'), b = critterOf('same', 'staff');
  assert.deepEqual(a.pieces, b.pieces);
  assert.equal(speciesOf('same'), a.species);
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(speciesOf('n' + i));
  assert.ok(seen.size >= 20, '종이 고루 나옴');
});

test('동물 마을: 서기·걷기 발이 바닥 · 앉기 허벅지가 방석 위(모든 종)', () => {
  for (const sp of SPECIES_IDS) {
    const sk = critterOf('w-' + sp, 'staff', { species: sp }).skel;
    for (const W of run(sk, 120, { loco: 'walk', speed: 1.2 }, 1 / 60, 3, { x: 0, z: 0, yaw: 0 }, 1.2).slice(30))
      for (const s of ['L', 'R']) assert.ok(W['foot' + s].p[1] >= sk.dims.ankle - 0.02, `${sp} 발이 바닥 아래`);
    const seat = seatHeightOf(sk);
    const W = run(sk, 120, { loco: 'sit', seatH: seat, seatFront: 0.22, crossLegs: false }).at(-1);
    assert.ok(W.thighL.p[1] - sk.dims.thighR >= seat - 0.015, `${sp} 허벅지가 방석을 뚫음`);
  }
});

test('동물 마을: 종마다 몸 비율·걸음새가 다름(펭귄 통통·짧은 다리·뒤뚱, 사슴 긴 다리, 토끼 깡충, 코끼리 큼, 원숭이 긴 팔)', () => {
  const avg = (sp, f) => { let s = 0; for (let k = 0; k < 12; k++) s += f(critterOf('b-' + sp + k, 'staff', { species: sp }).skel); return s / 12; };
  const legRatio = (s) => (s.dims.thigh + s.dims.shin) / s.H, belly = (s) => s.dims.waistHalf / s.H, arm = (s) => (s.dims.upperArm + s.dims.foreArm) / s.H;
  assert.ok(avg('deer', legRatio) > avg('cat', legRatio) && avg('cat', legRatio) > avg('penguin', legRatio) * 1.4, '다리 길이: 사슴 > 고양이 > 펭귄');
  assert.ok(avg('penguin', belly) > avg('cat', belly) * 1.4 && avg('hamster', belly) > avg('fox', belly) * 1.25, '배 둘레: 펭귄·햄스터 통통');
  assert.ok(avg('elephant', (s) => s.H) > avg('hamster', (s) => s.H) * 1.3, '키: 코끼리 > 햄스터');
  assert.ok(avg('monkey', arm) > avg('cat', arm) * 1.15, '팔: 원숭이 길게');
  const g = (sp) => gaitOf(critterOf('g-' + sp, 'staff', { species: sp }).skel);
  assert.ok(g('penguin').waddle > 0.1 && g('duck').waddle > 0.1 && !g('deer').waddle, '뒤뚱: 펭귄·오리');
  assert.ok(g('rabbit').hop > 0 && g('frog').hop > 0 && !g('cat').hop, '깡충: 토끼·개구리');
  assert.ok(g('dog').wag > 0, '꼬리 흔들기: 강아지');
  assert.ok(strideOf(g('deer'), 1.0) > strideOf(g('penguin'), 1.0) * 1.5, '보폭: 사슴 ≫ 펭귄');
});
