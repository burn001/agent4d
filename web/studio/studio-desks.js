// 폴리 스튜디오 책상 세트(three) — 형상은 desk-core.mjs, 묶음은 복셀 BoxBatch(인스턴스·방 회전· 페이드·주인)에 형상만 바꿔 끼움. .
//   정적: 책상 3종(방이 바뀔 때만) · 동적: 스탠드 받침·갓(꺼짐/켜짐)·머그·화분·발판(매 프레임). 종류마다 그리기 호출 하나.
import * as THREE from 'three';
import { BoxBatch } from '../voxel/props.js';
import { DESK_HEX, deskMesh, lampStemMesh, lampShadeMesh, mugMesh, plantMesh, stoolMesh } from './desk-core.mjs';

const SHAPES = {
  staff: () => deskMesh('staff'), aux: () => deskMesh('aux'), lead: () => deskMesh('lead'),
  stem: lampStemMesh, shade: () => lampShadeMesh(false), glow: () => lampShadeMesh(true), mug: mugMesh, plant: plantMesh, stool: stoolMesh,
};
const STATIC = ['staff', 'aux', 'lead'], DYN = ['stem', 'shade', 'glow', 'mug', 'plant', 'stool'];
const _c = new THREE.Color(), WHITE = new THREE.Color(0xffffff);

export class StudioDesks {
  constructor(scene) {
    this.b = {}; this.geo = {}; this.key = {};
    for (const [k, make] of Object.entries(SHAPES)) {
      const s = make(), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.key.length * 3), 3));
      this.geo[k] = g; this.key[k] = s.key;
      const mat = k === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshLambertMaterial({ vertexColors: true });
      const b = this.b[k] = new BoxBatch(mat, 32, scene, g);
      b.mesh.castShadow = true; b.mesh.receiveShadow = k !== 'glow';
    }
    this.all = Object.values(this.b);
    this.setTheme(true);
  }
  /** 테마 색을 정점 색에 굽는다 */
  setTheme(isLight) {
    if (this.light === !!isLight) return;
    this.light = !!isLight;
    const H = DESK_HEX[isLight ? 'light' : 'dark'];
    for (const k in this.geo) {
      const a = this.geo[k].attributes.color, key = this.key[k];
      for (let i = 0; i < key.length; i++) { _c.set(H[key[i]]); a.setXYZ(i, _c.r, _c.g, _c.b); }
      a.needsUpdate = true;
      const gh = this.b[k].ghost; if (gh) { const t = gh.mesh.geometry.attributes.color; t.array.set(a.array); t.needsUpdate = true; } // 반투명 묶음은 형상 사본
    }
  }
  _each(list, f) { for (const k of list) this.b[k][f](); }
  beginStatic() { this._each(STATIC, 'begin'); }
  endStatic() { this._each(STATIC, 'end'); }
  begin() { this._each(DYN, 'begin'); }
  end() { this._each(DYN, 'end'); }
  /** 모양 k 를 (x, y, z) 에. ry = 돌림, xf = 돌린 방, sy = 높이 배율, c = 곱할 색 */
  put(k, x, y, z, { ry = 0, xf = null, s = 1, sy = s, c = WHITE, id = null } = {}) {
    const b = this.b[k]; b.setXf(xf); b.box(x, y, z, s, sy, s, c, ry, id); b.xf = null;
  }
  desk(kind, x, z, k, xf) { this.put(kind, x, 0, z, { xf, c: k === 1 ? WHITE : _c.setScalar(k) }); }
  dispose() { for (const b of this.all) b.dispose(); for (const k in this.geo) this.geo[k].dispose(); this.all = []; }
}
