// 셰이더 비동기 컴파일 — 첫 그리기와 큰 스냅숏 직후, 그 장면의 셰이더를 renderer.compileAsync 로
// 미리 컴파일하는 동안 그리기를 건너뛴다. 예전엔 첫 render 가 셰이더 29개를 한꺼번에 컴파일해 화면 전체가 ≈3초 멈췄다
// (탭·패널·스크롤까지). 이제 GPU 드라이버가 뒤에서 컴파일(KHR_parallel_shader_compile)하는 동안 페이지는 움직인다.
//   · compileAsync 가 없는 three·실패·MAX_MS 넘김이면 그냥 그린다(늦어도 지금과 같음)
//   · DOM·three 를 직접 쓰지 않는다(시험은 가짜 renderer)

export const GL_WARM = { MAX_MS: 4000 };

/** renderer.render 를 감싼다(한 번만). 돌려준 객체 .again() = 다음 그리기 전에 다시 미리 컴파일 */
export function glWarm(renderer, { now = () => performance.now() } = {}) {
  if (!renderer || typeof renderer.render !== 'function') return { again() {}, state: () => 'none' };
  if (renderer.__glWarm) return renderer.__glWarm;
  const orig = renderer.render.bind(renderer);
  let want = true, busy = false, since = 0;
  renderer.render = (scene, camera) => {
    if (busy && now() - since > GL_WARM.MAX_MS) busy = false; // 오래 걸리면 기다리지 않고 그린다
    if (want && !busy && typeof renderer.compileAsync === 'function' && scene && camera) {
      want = false; busy = true; since = now();
      let p;
      try { p = renderer.compileAsync(scene, camera); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') { p.then(() => { busy = false; }, () => { busy = false; }); return; }
      busy = false;
    }
    if (busy) return; // 컴파일 중 — 앞 화면을 그대로 둔다
    want = false;
    return orig(scene, camera);
  };
  const api = { again() { want = true; }, state: () => (busy ? 'compiling' : want ? 'pending' : 'idle') };
  renderer.__glWarm = api;
  return api;
}
