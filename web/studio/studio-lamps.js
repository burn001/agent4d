// 폴리 스튜디오 탁상 조명(three) — 다크 테마에서만 켬. . 규칙은 lamp-core.mjs.
//   빛 웅덩이: 둥근 그러데이션 원판 InstancedMesh 하나(가산 혼합, 깊이 안 씀) — 상판 위·바닥 앞 옅은 번짐.
//   진짜 빛: PointLight NL 개를 처음부터 장면에 두고(빛 수가 바뀌면 모든 재질 셰이더를 다시 만들므로) 세기만 바꿔 돌려 씀.
import * as THREE from 'three';
import { pickLights, LAMP_HEX } from './lamp-core.mjs';

const NL = 6;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function poolTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class StudioLamps {
  constructor(scene, { cap = 256 } = {}) {
    this.scene = scene;
    this.tex = poolTexture();
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, color: LAMP_HEX, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.count = 0; this.mesh.name = 'studio-lamp-pools';
    scene.add(this.mesh);
    this.lights = [];
    for (let i = 0; i < NL; i++) {
      const L = new THREE.PointLight(LAMP_HEX, 0, 3.4, 2);
      L.castShadow = false; L.userData.key = null; L.userData.k = 0;
      scene.add(L); this.lights.push(L);
    }
    this.list = []; this.n = 0; this.dark = false; this._prev = new Set();
    this._c = new THREE.Color();
  }

  setDark(on) { this.dark = !!on; if (!on) { this.mesh.count = 0; for (const L of this.lights) { L.intensity = 0; L.userData.key = null; L.userData.k = 0; } } }

  begin() { this.list.length = 0; this.n = 0; }

  /** 스탠드 하나(세계 좌표): key, 전구 (bx, by, bz), 웅덩이 가운데 (px, py, pz)·반지름 r, k = 밝기 0..1(켜짐·끄는 중) */
  add(key, bx, by, bz, px, py, pz, r, k = 1) {
    if (!this.dark) return;
    this.list.push({ key, x: bx, y: by, z: bz, on: k > 0.05, k });
    if (k <= 0.01 || r <= 0) return;
    const c = this._c.setRGB(k, k, k);
    this._pool(px, py, pz, r * 2, c);                                  // 상판 위
  }
  _pool(x, y, z, size, c) {
    if (this.n >= this.cap) return;
    _p.set(x, y, z); _s.set(size, size, 1); _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(this.n, _m); this.mesh.setColorAt(this.n, c); this.n++;
  }

  /** cam = 카메라 위치(빛을 가까운 스탠드에), dt = 초 */
  end(cam, dt) {
    if (!this.dark) return;
    this.mesh.count = this.n;
    if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    const want = pickLights(this.list, cam.x, cam.z, NL, this._prev);
    const wantKeys = new Set(want.map((w) => w.key));
    // 이미 그 스탠드를 맡은 빛은 그대로, 나머지 빛은 빈 스탠드로 옮김(세기 0 에서 다시 켬)
    const free = [];
    for (const L of this.lights) if (!L.userData.key || !wantKeys.has(L.userData.key)) free.push(L);
    const held = new Set(this.lights.filter((L) => L.userData.key && wantKeys.has(L.userData.key)).map((L) => L.userData.key));
    for (const w of want) {
      let L = this.lights.find((l) => l.userData.key === w.key);
      if (!L && !held.has(w.key)) { L = free.shift(); if (L) { L.userData.key = w.key; L.userData.k = 0; } }
      if (L) { L.position.set(w.x, w.y - 0.04, w.z); L.userData.target = w.k; }
    }
    for (const L of this.lights) {
      const tgt = L.userData.key && wantKeys.has(L.userData.key) ? L.userData.target ?? 1 : 0;
      L.userData.k += (tgt - L.userData.k) * Math.min(1, dt * 4);
      if (tgt === 0 && L.userData.k < 0.01) { L.userData.k = 0; L.userData.key = null; }
      L.intensity = 2.4 * L.userData.k;
    }
    this._prev = wantKeys;
  }

  dispose() {
    this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); this.mesh.dispose();
    for (const L of this.lights) { this.scene.remove(L); L.dispose(); }
    this.lights.length = 0;
  }
}
