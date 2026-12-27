// 바닥 라인 길 이어 쓰기(순수) — 배치가 바뀔 때마다 모든 라인의 길을 다시 찾지 않게, 앞서 찾은 길을 새 배치에서도 써도 되는지 가린다.
//   같은 방·같은 방향·방 원점 기준 같은 두 끝점이고, 길이 지나는 자리에 새로 막힌 곳이 없으면 그대로(방이 통째로 옮겨졌으면 점만 옮겨) 쓴다.
//   가구가 치워져 더 짧은 길이 생긴 경우는 여기서 알 수 없다 → vx-flow 가 배치가 잠잠해진 뒤 한 번 더 찾아 새 계산과 같게 맞춘다.
import { navPath, navBase, navBlockedMask } from './nav-core.mjs';
import { quarter, rotXZ } from './xf.mjs';

const EPS = 1e-6;
const near = (a, b) => Math.abs(a - b) < EPS;
/** 세계 점 → 방 원점 기준(돌리기 전) 좌표 */
function rel(room, p) {
  const base = navBase(room), o = base.origin, xf = room.xf;
  const l = base !== room ? rotXZ(p.x, p.z, -quarter(xf.k), xf.px, xf.pz) : p;
  return { x: l.x - o.x, z: l.z - o.z };
}
const turn = (room) => (navBase(room) !== room ? quarter(room.xf.k) : 0);

/** 막 찾은 길 pts 를 다음 배치에서 이어 쓸 수 있게 적어 둘 것. 격자 길이 없어 예전 통로 규칙으로 물러선 길이면 null(배치마다 다시 찾음) */
export function keepRoute(a, b, room, pts) {
  if (!room || !room.bounds || !room.origin || !navPath(a, b, room)) return null;
  const mask = navBlockedMask(room, pts);
  return mask && { rid: room.id, k: turn(room), a: rel(room, a), b: rel(room, b), wx: a.x, wz: a.z, mask };
}
/** 적어 둔 길(keep, pts)을 지금 방·끝점에 써도 되면 점 배열(그대로 또는 옮긴 것), 안 되면 null */
export function reuseRoute(keep, pts, a, b, room) {
  if (!keep || !room || !room.origin || keep.rid !== room.id || keep.k !== turn(room)) return null;
  const A = rel(room, a), B = rel(room, b);
  if (!near(A.x, keep.a.x) || !near(A.z, keep.a.z) || !near(B.x, keep.b.x) || !near(B.z, keep.b.z)) return null;
  const dx = a.x - keep.wx, dz = a.z - keep.wz;
  const out = near(dx, 0) && near(dz, 0) ? pts : pts.map((p) => ({ x: p.x + dx, z: p.z + dz }));
  const m = navBlockedMask(room, out);
  if (!m || m.length !== keep.mask.length) return null;
  for (let i = 0; i < m.length; i++) if (m[i] && !keep.mask[i]) return null; // 새로 막힌 자리를 지남
  return out;
}
