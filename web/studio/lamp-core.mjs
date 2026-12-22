// 폴리 스튜디오 탁상 조명(다크 테마) — 순수 규칙(DOM·three 없음). .
//   보이는 빛은 값싸게: 켜진 갓·전구(빛 묶음 상자) + 상판 위 빛 웅덩이(가산 원판 인스턴스) — 책상이 수십 개여도 그리기 호출 일정.
//   진짜 빛(PointLight)은 몇 개만: 카메라에 가까운 켜진 스탠드에 돌려 씀(옮겨 갈 땐 세기를 부드럽게).

/** 스탠드 놓는 자리(책상 지역 좌표 u = 왼쪽 축, v = 앞쪽 축 — vx-effort-core deskProps 와 같은 축). effort 스탠드(오른쪽 뒤)와 겹치지 않게 왼쪽 뒤 */
export function lampSpot(hw = 0.65) {
  const u = hw - 0.13, v = 0.2;
  return {
    pole: { u, v },
    shade: { u: u - 0.17, v: v - 0.06, y: 0.43 }, // 갓: 기둥 위에서 팔이 안쪽 앞으로
    pool: { u: u - 0.3, v: -0.06, r: Math.min(0.38, hw * 0.55) }, // 빛 웅덩이(상판 위) 가운데·반지름
  };
}

/** 빛 색(따뜻한 2700K 쯤) */
export const LAMP_HEX = 0xffc47a;

/**
 * 진짜 빛을 줄 스탠드 고르기. lamps = [{ key, x, z, on }], (cx, cz) = 카메라(또는 시선 점), n = 빛 수,
 * prev = 지난 프레임에 고른 key 집합(옮겨 다니며 깜빡이지 않게 — 지금 고른 것보다 15% 안쪽이면 유지).
 * 반환 = 고른 lamp 배열(가까운 순).
 */
export function pickLights(lamps, cx, cz, n, prev = null) {
  const on = [];
  for (const L of lamps) if (L.on) on.push({ L, d: (L.x - cx) ** 2 + (L.z - cz) ** 2 });
  on.sort((a, b) => a.d - b.d || (a.L.key < b.L.key ? -1 : a.L.key > b.L.key ? 1 : 0));
  if (on.length <= n) return on.map((o) => o.L);
  const pick = on.slice(0, n);
  if (prev && prev.size) {
    const edge = pick[n - 1].d * 1.15 * 1.15; // 거리 15% 여유(제곱)
    for (const o of on.slice(n)) {
      if (o.d > edge) break;
      if (!prev.has(o.L.key)) continue;
      // 고른 것 중 지난번에 없던 가장 먼 것과 바꿈
      for (let i = pick.length - 1; i >= 0; i--) if (!prev.has(pick[i].L.key)) { pick[i] = o; break; }
    }
    pick.sort((a, b) => a.d - b.d);
  }
  return pick.map((o) => o.L);
}
