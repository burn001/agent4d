// Poly Studio 군중 렌더러(three) — 부위 종류마다 InstancedMesh 하나, 사람 수와 무관하게 그리기 호출이 일정.
//   설계: design.md. 한 프레임: begin → add(C, W, opts) × 사람 수 → end.
//   C = skin-core characterOf 결과, W = rig-core solve 결과(뼈 세계 위치·회전).
//   얼굴: 머리 인스턴스 속성 faceCell(아틀라스 칸 UV 오프셋). 셰이더는 피부색 위에 텍스처를 알파로 섞는다(특징은 제 색).
//   화풍(style-core): 음영 flat·smooth·toon 마다 재질이 다르고, 외곽선은 같은 인스턴스 행렬을 쓰는 뒷면 껍질(inverted hull).
//   그래서 InstancedMesh 는 (형상, 음영, 외곽선) 묶음마다 하나 — 한 화풍만 쓰면 지금과 같은 수.
import * as THREE from 'three';
import { geometry, trisOf } from './studio-geo.js';
import { drawPlan } from './skin-core.mjs';
import { CELL_SCALE, cellUV, faceCell } from './face-core.mjs';
import { drawAtlas } from './face-atlas.js';
import { qMul, qEuler, qRot, writeTRS } from './rig-core.mjs';

const _qa = [0, 0, 0, 1], _qb = [0, 0, 0, 1], _v = [0, 0, 0];

export class StudioCrowd {
  constructor(parent, { cap = 256 } = {}) {
    this.group = new THREE.Group(); this.group.name = 'studio-crowd';
    parent.add(this.group);
    this.cap0 = cap;
    this.meshes = new Map();
    this.slots = new Map();      // 묶음 키 → {ink, mesh}: 용량이 늘어 mesh 가 바뀌어도 계획은 그대로
    this._plans = new WeakMap(); // 조각 배열 → {near, mid, far}
    const grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1); // 만화 음영 3단
    grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true; this.grad = grad;
    this.mats = {
      flat: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      smooth: new THREE.MeshLambertMaterial({ vertexColors: true }),
      toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }),
    };
    this.body = this.mats.flat;
    const tex = new THREE.CanvasTexture(drawAtlas());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlas = tex;
    const faceMat = (M, shade) => { const m = M; m.onBeforeCompile = faceHook; m.customProgramCacheKey = () => 'studio-face-' + shade; return m; };
    const faceHook = (sh) => {
      sh.vertexShader = 'attribute vec2 faceCell;\n' + sh.vertexShader.replace('#include <uv_vertex>',
        `#include <uv_vertex>\n  vMapUv = uv * vec2(${CELL_SCALE[0].toFixed(6)}, ${CELL_SCALE[1].toFixed(6)}) + faceCell;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  { vec4 fc = texture2D( map, vMapUv ); diffuseColor.rgb = mix( diffuseColor.rgb, fc.rgb, fc.a ); }');
    };
    this.faces = {
      flat: faceMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: tex }), 'flat'),
      smooth: faceMat(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }), 'smooth'),
      toon: faceMat(new THREE.MeshToonMaterial({ vertexColors: true, map: tex, gradientMap: grad }), 'toon'),
    };
    this.face = this.faces.flat;
    // 외곽선: 뒷면만, 법선 방향(보기 공간)으로 두께만큼 밀어낸 껍질
    this.inkU = { value: 0.007 };
    this.ink = new THREE.MeshBasicMaterial({ color: 0x2a2230, side: THREE.BackSide });
    this.ink.onBeforeCompile = (sh) => {
      sh.uniforms.inkW = this.inkU; // 화풍의 outline 두께(한 화면 한 값 — 마지막에 그린 화풍)
      sh.vertexShader = 'uniform float inkW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 sc = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
    vec3 nI = normalize( mat3( modelViewMatrix ) * mat3( instanceMatrix ) * ( normal / ( sc * sc ) ) ); // 늘인 인스턴스의 법선(역전치)
    mvPosition.xyz += nI * inkW * ( 1.0 + 0.04 * max( 0.0, -mvPosition.z - 4.0 ) ); gl_Position = projectionMatrix * mvPosition; }`);
    };
    this.ink.customProgramCacheKey = () => 'studio-ink';
    this.castShadow = false;
    this.stats = { people: 0, draws: 0, tris: 0, instances: 0 };
  }
  setShadows(on) { this.castShadow = !!on; for (const m of this.meshes.values()) { m.castShadow = this.castShadow; m.receiveShadow = false; } }

  /** gkey = 형상 키(':lo' 포함), shade = 'flat'|'smooth'|'toon', ink = 외곽선 여부 */
  _mesh(gkey, shade = 'flat', ink = false) {
    const key = gkey + '|' + shade + (ink ? '|o' : '');
    let M = this.meshes.get(key);
    if (M && M.userData.n < M.userData.cap) return M;
    const cap = M ? M.userData.cap * 2 : this.cap0;
    const g = geometry(shade === 'flat' && !ink ? gkey : gkey + '~s');
    const isHead = gkey.startsWith('head');
    let geo = g;
    if (isHead) { geo = g.clone(); geo.setAttribute('faceCell', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2)); }
    const mesh = new THREE.InstancedMesh(geo, isHead ? this.faces[shade] : this.mats[shade], cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = this.castShadow;
    mesh.userData = { key, cap, n: 0, tris: trisOf(gkey), head: isHead };
    if (ink) { // 같은 행렬 버퍼를 쓰는 외곽선 껍질
      const o = new THREE.InstancedMesh(g, this.ink, cap);
      o.instanceMatrix = mesh.instanceMatrix; o.frustumCulled = false; o.castShadow = false;
      mesh.userData.ink = o; this.group.add(o);
    }
    if (M) { // 커지기: 지금 프레임에 쓴 것 옮김
      mesh.instanceMatrix.array.set(M.instanceMatrix.array); mesh.instanceColor.array.set(M.instanceColor.array);
      if (isHead) mesh.geometry.attributes.faceCell.array.set(M.geometry.attributes.faceCell.array);
      mesh.userData.n = M.userData.n;
      this.group.remove(M); M.dispose(); if (M.userData.head) M.geometry.dispose();
      if (M.userData.ink) { this.group.remove(M.userData.ink); M.userData.ink.dispose(); }
    }
    this.group.add(mesh); this.meshes.set(key, mesh); this._slot(gkey, shade, ink).mesh = mesh;
    return mesh;
  }

  begin() { for (const m of this.meshes.values()) m.userData.n = 0; this.stats.people = 0; }

  /**
   * @param C  characterOf(...) 결과
   * @param W  solve 결과
   * @param o  { lod:'near'|'mid'|'far', scale, face:'neutral'…, props:'paper'|…, hair:[rx,rz], tint:THREE.Color|null(흐림 섞기), tintK }
   */
  add(C, W, o = {}) {
    const lod = o.lod || 'near', sc = o.scale ?? 1;
    if (sc <= 0.002) return;
    this.stats.people++;
    const list = lod === 'far' ? C.far : C.pieces;
    const ST = C.skel.style || {}, shade = lod === 'far' ? 'flat' : ST.shade || 'flat', ink = lod === 'near' && ST.outline > 0;
    if (ink) this.inkU.value = ST.outline;
    const cell = lod === 'far' ? null : faceCell(o.face || 'neutral', ST.eye || 'dot'), fc = cell && cellUV(cell[0], cell[1]);
    const hair = o.hair || null, tint = o.tint && o.tintK > 0 ? o.tint : null, tk = o.tintK, props = o.props;
    const plan = this._plan(list, lod, shade, ink);
    for (let k = 0; k < plan.length; k++) {
      const e = plan[k], p = e.p;
      if (p.prop && p.prop !== props) continue;
      const slot = e.slot;
      let M = slot.mesh;
      if (!M || M.userData.n >= M.userData.cap) M = this._mesh(e.key, shade, slot.ink);
      const n = M.userData.n++, B = W[p.bone], sz = p.size;
      // 회전: 뼈 · 부위 고정 회전 · 머리카락 스프링
      let q = B.q;
      if (p.dyn && hair) { const r = p.rot; q = qMul(B.q, r ? qEuler(r[0] + hair[0], r[1], r[2] + hair[1], _qa) : qEuler(hair[0], 0, hair[1], _qa), _qb); }
      else if (e.rot) q = qMul(B.q, e.rot, _qb);
      qRot(B.q, p.at, _v);
      writeTRS(M.instanceMatrix.array, n * 16, B.p[0] + _v[0] * sc, B.p[1] + _v[1] * sc, B.p[2] + _v[2] * sc, q, sz[0] * sc, sz[1] * sc, sz[2] * sc);
      const c = e.col, A = M.instanceColor.array, j = n * 3;
      if (tint) { A[j] = c.r + (tint.r - c.r) * tk; A[j + 1] = c.g + (tint.g - c.g) * tk; A[j + 2] = c.b + (tint.b - c.b) * tk; } else { A[j] = c.r; A[j + 1] = c.g; A[j + 2] = c.b; }
      if (M.userData.head) { const a = M.geometry.attributes.faceCell.array; a[n * 2] = fc[0]; a[n * 2 + 1] = fc[1]; }
    }
  }

  /** 조각 배열마다 한 번 만드는 계획(skin-core drawPlan) + 색 + 그릴 묶음 자리(slot). 배열이 열쇠라 옷을 갈아입으면(새 배열) 새로 만든다 */
  _plan(list, lod, shade, ink) {
    let P = this._plans.get(list);
    if (!P) this._plans.set(list, (P = {}));
    let pl = P[lod];
    if (pl && pl.shade === shade && pl.ink === ink) return pl;
    pl = P[lod] = drawPlan(list, lod);
    pl.shade = shade; pl.ink = ink;
    for (const e of pl) { e.slot = this._slot(e.key, shade, ink && !e.p.minor); e.col = new THREE.Color(e.p.color); }
    return pl;
  }
  _slot(gkey, shade, ink) {
    const key = gkey + '|' + shade + (ink ? '|o' : '');
    let s = this.slots.get(key);
    if (!s) this.slots.set(key, (s = { ink, mesh: this.meshes.get(key) || null }));
    return s;
  }

  end() {
    let draws = 0, tris = 0, inst = 0;
    for (const m of this.meshes.values()) {
      const n = m.userData.n;
      m.count = n; m.visible = n > 0;
      if (m.userData.ink) { m.userData.ink.count = n; m.userData.ink.visible = n > 0; if (n > 0) { draws++; tris += n * m.userData.tris; } }
      if (n > 0) {
        draws++; tris += n * m.userData.tris; inst += n;
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
        if (m.userData.head) m.geometry.attributes.faceCell.needsUpdate = true;
      }
    }
    Object.assign(this.stats, { draws, tris, instances: inst });
    return this.stats;
  }

  dispose() {
    for (const m of this.meshes.values()) { this.group.remove(m); m.dispose(); if (m.userData.head) m.geometry.dispose(); if (m.userData.ink) { this.group.remove(m.userData.ink); m.userData.ink.dispose(); } }
    this.meshes.clear(); this.slots.clear(); this._plans = new WeakMap(); this.atlas.dispose(); this.grad.dispose(); this.ink.dispose();
    for (const m of [...Object.values(this.mats), ...Object.values(this.faces)]) m.dispose();
    this.group.parent && this.group.parent.remove(this.group);
  }
}
