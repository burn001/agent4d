// 폴리 스튜디오 사람 직원 렌더러(three) — Kenney Mini Characters 1(CC0, web/assets/people). .
//   사람마다 GLB 장면 사본(SkeletonUtils.clone, 형상·텍스처 공유) + AnimationMixer.
//   한 프레임: begin() → draw(id, model, opts) × 사람 수 → end()(이번 프레임에 안 그린 사람 숨김, 10초 지나면 정리).
//   동작: people-core personPlan → 바탕 클립 교차 페이드(0.25초) + overlayPose 팔·머리 덧씌우기(무게 부드럽게) + 손 소품.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { PEOPLE, MODEL_H, overlayPose, ARM_REST } from './people-core.mjs';

const BASE = new URL('../assets/people/', import.meta.url).href;
const BONES = ['root', 'torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right'];
const OVER_KEY = { armL: 'arm-left', armR: 'arm-right', head: 'head', torso: 'torso' };
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _white = new THREE.Color(1, 1, 1), _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** 손 소품(작은 상자·원기둥) — 오른팔 뼈 끝(손, 뼈 지역 x = handX — T자라 팔은 −x 로 뻗음)에 붙임.
 *  팔을 앞으로 내밀면(−x → +z, y 축 둘레 회전) 뼈 지역 y 는 그대로 위, 지역 −z 가 몸 안쪽 */
function makeProps(handX) {
  const M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const g = new THREE.Group();
  const cup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.019, 0.05, 10), M(0xf4efe6));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 10), M(0x5a3a22)); top.position.y = 0.024;
  cup.add(body, top); cup.position.set(handX + 0.01, 0.035, 0);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.004, 0.12), M(0xfbfaf6)); paper.position.set(handX + 0.005, 0.03, -0.08);
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, 0.035), M(0x22262e)); phone.position.set(handX + 0.01, 0.03, -0.01); phone.rotation.z = -0.5;
  for (const m of [body, top, paper, phone]) m.castShadow = true;
  g.add(cup, paper, phone);
  return { group: g, cup, paper, phone };
}

export class StudioPeople {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.name = 'studio-people';
    parent.add(this.group);
    this.src = new Map();   // 모델 → { scene, clips, handY }
    this.inst = new Map();  // 사람 id → 인스턴스
    this.ready = false; this.failed = false;
    this.castShadow = false;
    this._seen = 0;
    this._loading = null; this._gone = false;
  }

  /** 모델 11개(약 2.8 MB)는 사람 직원을 처음 고를 때만 받음. 받는 중·받은 뒤엔 다시 받지 않고, 실패했으면 다음에 고를 때 다시 시도 */
  ensure() {
    if (!this.ready && !this._loading) this._loading = this._load().finally(() => { this._loading = null; });
    return this._loading;
  }

  async _load() {
    this.failed = false;
    const loader = new GLTFLoader();
    loader.setPath(BASE);
    try {
      const all = await Promise.all(PEOPLE.map((n) => loader.loadAsync(`character-${n}.glb`).then((g) => [n, g])));
      if (this._gone) { for (const [, g] of all) freeScene(g.scene); return; } // 받는 사이 화면을 닫음
      for (const [n, g] of all) {
        g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
        this.src.set(n, { scene: g.scene, clips: g.animations, handX: handOffset(g.scene) });
      }
      this.ready = true;
    } catch (e) {
      this.failed = true;
      console.warn('[studio-people] 모델을 불러오지 못함 — 동물 직원으로 그림', e);
    }
  }

  setShadows(on) { this.castShadow = !!on; for (const I of this.inst.values()) I.root.traverse((o) => { if (o.isMesh) o.castShadow = this.castShadow; }); }

  _make(id, model) {
    const S = this.src.get(model) || this.src.get(PEOPLE[0]);
    const root = skClone(S.scene);
    const mats = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = this.castShadow;
      let m = mats.get(o.material); if (!m) { m = o.material.clone(); mats.set(o.material, m); }
      o.material = m;
    });
    const bones = {}; root.traverse((o) => { if (BONES.includes(o.name)) bones[o.name] = o; });
    const rest = {}; for (const k of BONES) if (bones[k]) rest[k] = { q: bones[k].quaternion.clone(), p: bones[k].position.clone() };
    const props = makeProps(S.handX);
    if (bones['arm-right']) bones['arm-right'].add(props.group);
    const wrap = new THREE.Group(); wrap.add(root); this.group.add(wrap);
    const mixer = new THREE.AnimationMixer(root);
    const I = { id, model, wrap, root, bones, rest, props, mats: [...mats.values()], mixer, clips: S.clips, cur: null, curName: '', over: null, overW: 0, overT: 0, overPose: null, seen: 0, tintKey: '' };
    this.inst.set(id, I);
    return I;
  }

  begin() { this._frame = (this._frame || 0) + 1; }

  /**
   * id·model = 사람, o = { x, y, z, yaw, scale(배율 — 키 = MODEL_H × scale), plan(personPlan), dt, t, seed, tint, tintK, now }
   */
  draw(id, model, o) {
    if (!this.ready) return false;
    let I = this.inst.get(id);
    if (I && I.model !== model) { this._drop(I); I = null; }
    if (!I) I = this._make(id, model);
    I.seen = o.now; I.frame = this._frame;
    I.wrap.visible = true;
    I.wrap.position.set(o.x, o.y, o.z);
    I.wrap.rotation.y = o.yaw;
    I.wrap.scale.setScalar(o.scale);
    const P = o.plan;
    // 바탕 클립: 바뀔 때만 교차 페이드
    if (P.clip !== I.curName) {
      const clip = I.clips.find((c) => c.name === P.clip) || I.clips.find((c) => c.name === 'idle');
      const a = I.mixer.clipAction(clip);
      a.reset(); a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(1).fadeIn(I.cur ? 0.25 : 0).play();
      if (I.cur && I.cur !== a) I.cur.fadeOut(0.25);
      I.cur = a; I.curName = P.clip;
    }
    I.cur.setEffectiveTimeScale(P.ts);
    // 쉬는 자세로 되돌린 뒤 클립 적용(클립이 안 건드리는 뼈에 지난 프레임 덧씌움이 쌓이지 않게)
    for (const k in I.rest) { const b = I.bones[k]; b.quaternion.copy(I.rest[k].q); b.position.copy(I.rest[k].p); }
    I.mixer.update(o.dt);
    // 덧씌우기: 몸짓이 바뀌면 무게 0 에서 다시(0.2초에 들어오고 0.25초에 빠짐)
    if (P.over !== I.over) { if (P.over) { I.overT = 0; I.overPose = P.over; } I.over = P.over; }
    I.overW = P.over ? Math.min(1, I.overW + o.dt / 0.2) : Math.max(0, I.overW - o.dt / 0.25);
    if (I.overW > 0 && I.overPose) {
      I.overT += o.dt;
      const pose = overlayPose(I.overPose, I.overT, o.seed || 0);
      if (pose) for (const k in pose) {
        const b = I.bones[OVER_KEY[k]]; if (!b) continue;
        const r = pose[k];
        if (ARM_REST[k]) _q.setFromUnitVectors(_a.fromArray(ARM_REST[k]), _b.fromArray(r).normalize()); // 팔: T자 → 그 방향
        else _q.setFromEuler(_e.set(r[0], r[1], r[2], 'XYZ'));
        b.quaternion.slerp(_q, ease(I.overW));
      }
    } else if (!P.over) I.overPose = null;
    // 소품
    const pr = I.props;
    pr.cup.visible = P.prop === 'cup'; pr.paper.visible = P.prop === 'paper'; pr.phone.visible = P.prop === 'phone';
    // 색 섞기(실패·떠남·과열)
    const tk = o.tint && o.tintK > 0 ? o.tint.getHexString() + o.tintK.toFixed(2) : '';
    if (tk !== I.tintKey) { I.tintKey = tk; for (const m of I.mats) { m.color.copy(_white); if (tk) m.color.lerp(o.tint, o.tintK); } }
    return true;
  }

  /** 이번 프레임에 안 그린 사람은 숨기고, 오래 안 보인 사람은 정리 */
  end(now) {
    for (const I of this.inst.values()) {
      if (I.frame === this._frame) continue;
      I.wrap.visible = false;
      if (now - I.seen > 10) this._drop(I);
    }
  }

  hideAll() { for (const I of this.inst.values()) I.wrap.visible = false; }

  _drop(I) {
    I.mixer.stopAllAction(); I.mixer.uncacheRoot(I.root);
    this.group.remove(I.wrap);
    for (const m of I.mats) m.dispose();
    this.inst.delete(I.id);
  }

  dispose() {
    this._gone = true;
    for (const I of [...this.inst.values()]) this._drop(I);
    for (const S of this.src.values()) freeScene(S.scene);
    this.src.clear(); this.ready = false;
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

const freeScene = (s) => s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; if (m.map) m.map.dispose(); m.dispose(); } });
const ease = (x) => x * x * (3 - 2 * x);

/** 오른손 위치(오른팔 뼈 기준 x, 모델 단위) — 오른팔 뼈에 크게 묶인 꼭짓점 중 가장 바깥(−x, T자 팔 끝) */
function handOffset(scene) {
  let mesh = null; scene.traverse((o) => { if (o.isSkinnedMesh && !mesh && o.skeleton.bones.some((b) => b.name === 'arm-right')) mesh = o; });
  if (!mesh) return -0.26;
  const bi = mesh.skeleton.bones.findIndex((b) => b.name === 'arm-right');
  const P = mesh.geometry.attributes.position, SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
  if (!SI || !SW) return -0.26;
  scene.updateMatrixWorld(true);
  const bw = mesh.skeleton.bones[bi].getWorldPosition(new THREE.Vector3());
  const v = new THREE.Vector3(); let lo = Infinity;
  for (let i = 0; i < P.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi) w += SW.getComponent(i, k);
    if (w < 0.5) continue;
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
    lo = Math.min(lo, v.x);
  }
  return Number.isFinite(lo) ? lo - bw.x + 0.03 : -0.26;
}

export { MODEL_H };
