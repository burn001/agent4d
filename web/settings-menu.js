// UI 정리: 상단 바는 꼭 필요한 것만 두고 나머지 조작은 ⚙ 설정 메뉴 하나로 옮긴다.
//  · 상단 바: 로고 · 연결 점(글자 없이, title 로 설명) · 프로젝트 선택 · 재생 · [빈칸] · 컨텍스트 알약 · 한도 게이지(작은 묶음) · 소리 · ⚙
//  · ⚙ 메뉴: 표현(흐름·Planet·복셀 / 3D·2D) · 카메라(자동 카메라·구도) · 표시(완료 표시·배경·범례·RAM 게이지·테마) · 소리(안내 — 조작은 소리 팝업) · 실시간 일시정지 · 언어
// 기존 버튼 DOM 을 그대로 옮긴다(id·이벤트·저장값·URL 파라미터 그대로 — 기능 삭제 없음). 메뉴는 키보드로 열고(Enter/Space)
// Esc 로 닫으며(⚙ 로 포커스 복귀), 열면 첫 조작으로 포커스, 밖을 누르거나 포커스가 밖으로 나가면 닫힌다. 좁은 화면은 화면 폭 시트.
// 화면 아래 타임라인(매크로·이벤트 띠)은 평소 숨기고(자리는 그대로 — 카메라 맞춤이 튀지 않게) 재생 중·마우스를 올렸을 때·포커스가 들어왔을 때만 보인다.

import { t, lang, langPref, setLangPref } from './i18n.mjs';
import { quipsOn, setQuipsOn, onQuips } from './voxel/quip-pref.mjs'; // 복셀 생각·말풍선
import { stencilOn, setStencilOn, onStencil } from './voxel/stencil-pref.mjs'; // 복셀 바닥 스텐실
import { studioCast, setStudioCast, onStudioCast } from './studio/cast-pref.mjs'; // 폴리 스튜디오 직원(동물·사람)
import { studioShadows, setStudioShadows, onStudioShadows } from './studio/shadow-pref.mjs'; // 폴리 스튜디오 그림자
import { labWalkOn, setLabWalkOn, onLabWalk } from './lab/lab-pref.mjs'; // 복셀 연구소 현장 걷기
import { dangerAlertsOn, setDangerAlertsOn, onDangerAlerts } from './danger-pref.mjs'; // 위험 동작 경고
import { memGaugeOn, setMemGaugeOn, onMemGauge } from './sysmem-pref.mjs'; // 시스템 메모리 게이지
import { panelSide, setPanelSide, onPanelSide } from './panel-side.mjs'; // 패널 위치

const $ = (id) => document.getElementById(id);

function ensureCss() {
  if (document.querySelector('link[data-ccviz="ui-tidy"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./ui-tidy.css', import.meta.url).href;
  l.dataset.ccviz = 'ui-tidy';
  document.head.appendChild(l);
}

/** 설정 메뉴 줄 하나(제목 + 조작들) */
function row(label, nodes) {
  const r = document.createElement('div');
  r.className = 'sm-row';
  const h = document.createElement('span');
  h.className = 'sm-k';
  h.textContent = label;
  const c = document.createElement('div');
  c.className = 'sm-v';
  for (const n of nodes) if (n) c.appendChild(n);
  r.append(h, c);
  return c.childNodes.length ? r : null;
}

/** 언어 고르기: 자동 · English · 한국어 — 언어 이름은 그 언어 자신의 표기, 고르면 저장 후 새로고침(상태는 URL·저장값으로 이어짐) */
function langButtons() {
  const pref = langPref();
  const wrap = document.createElement('div');
  wrap.className = 'sm-lang'; wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', t('core.settings.row.lang'));
  wrap.title = t('core.lang.title');
  for (const p of ['auto', 'en', 'ko']) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tb'; b.dataset.lang = p;
    b.textContent = p === 'auto' ? t('core.lang.auto') : t('core.lang.' + p);
    if (p !== 'auto') b.lang = p;
    if (p === 'auto') b.title = t('core.lang.autoIs', { name: t('core.lang.' + lang()) });
    b.setAttribute('aria-pressed', String(p === pref));
    b.addEventListener('click', () => {
      for (const x of wrap.children) x.setAttribute('aria-pressed', String(x === b));
      setLangPref(p);
    });
    wrap.appendChild(b);
  }
  return [wrap];
}

/** 패널 위치: 오른쪽(기본) · 왼쪽 — 기기별 저장 'ccviz.panelSide' */
function panelSideButtons() {
  const wrap = document.createElement('div');
  wrap.className = 'sm-lang'; wrap.id = 'sm-panel-side'; wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', t('core.settings.row.panel'));
  wrap.title = t('core.panel.title');
  const btns = {};
  for (const s of ['right', 'left']) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tb'; b.dataset.side = s; b.textContent = t('core.panel.' + s);
    b.addEventListener('click', () => setPanelSide(s));
    btns[s] = b; wrap.appendChild(b);
  }
  const sync = () => { for (const s of ['right', 'left']) btns[s].setAttribute('aria-pressed', String(panelSide() === s)); };
  onPanelSide(sync); sync();
  return [wrap];
}

/** 생각·말풍선 켬/끔(복셀 전용, 저장 'ccviz.quips') — ctl quips 로 바뀌어도 글이 따라감 */
function quipsButton() {
  const b = document.createElement('button');
  b.id = 'btn-quips'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.quips.title');
  const sync = () => { const on = quipsOn(); b.textContent = t(on ? 'core.quips.on' : 'core.quips.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setQuipsOn(!quipsOn()));
  onQuips(sync); sync();
  return b;
}

/** 복셀 연구소 현장 걷기 켬/끔(연구소 전용, 저장 'ccviz.labwalk') — ctl labwalk 로 바뀌어도 글이 따라감 */
function labWalkButton() {
  const b = document.createElement('button');
  b.id = 'btn-labwalk'; b.type = 'button'; b.className = 'tb';
  b.title = t('lab.walk.title');
  const sync = () => { const on = labWalkOn(); b.textContent = t(on ? 'lab.walk.on' : 'lab.walk.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setLabWalkOn(!labWalkOn()));
  onLabWalk(sync); sync();
  return b;
}

/** 상단 바 RAM 게이지 켬/끔(저장 'ccviz.mem', 기본 켬) */
function memButton() {
  const b = document.createElement('button');
  b.id = 'btn-mem'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.mem.title');
  const sync = () => { const on = memGaugeOn(); b.textContent = t(on ? 'core.mem.on' : 'core.mem.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setMemGaugeOn(!memGaugeOn()));
  onMemGauge(sync); sync();
  return b;
}

/** 위험 동작 경고(Force push·Force delete 등 붉은 경고) 켬/끔(저장 'ccviz.danger', 기본 끔) */
function dangerButton() {
  const b = document.createElement('button');
  b.id = 'btn-danger'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.danger.title');
  const sync = () => { const on = dangerAlertsOn(); b.textContent = t(on ? 'core.danger.on' : 'core.danger.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setDangerAlertsOn(!dangerAlertsOn()));
  onDangerAlerts(sync); sync();
  return b;
}

/** 바닥 스텐실(프로젝트 이름) 켬/끔(복셀 전용, 저장 'ccviz.stencil') */
function stencilButton() {
  const b = document.createElement('button');
  b.id = 'btn-stencil'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.stencil.title');
  const sync = () => { const on = stencilOn(); b.textContent = t(on ? 'core.stencil.on' : 'core.stencil.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setStencilOn(!stencilOn()));
  onStencil(sync); sync();
  return b;
}

/** 폴리 스튜디오 직원: 동물 ↔ 사람(저장 'ccviz.studioCast') */
function castButton() {
  const b = document.createElement('button');
  b.id = 'btn-cast'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.cast.title');
  const sync = () => { const c = studioCast(); b.textContent = t(c === 'people' ? 'core.cast.people' : 'core.cast.animals'); b.setAttribute('aria-pressed', String(c === 'people')); };
  b.addEventListener('click', () => setStudioCast(studioCast() === 'people' ? 'animals' : 'people'));
  onStudioCast(sync); sync();
  return b;
}

/** 폴리 스튜디오 그림자: 켬(기본) ↔ 끔(저장 'ccviz.studioShadows') */
function shadowButton() {
  const b = document.createElement('button');
  b.id = 'btn-studio-shadow'; b.type = 'button'; b.className = 'tb';
  b.title = t('core.shadow.title');
  const sync = () => { const on = studioShadows(); b.textContent = t(on ? 'core.shadow.on' : 'core.shadow.off'); b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => setStudioShadows(!studioShadows()));
  onStudioShadows(sync); sync();
  return b;
}

export function mountSettings() {
  ensureCss();
  const top = $('topbar');
  if (!top || $('btn-settings')) return null;
  document.body.classList.add('ui-tidy');

  // ── 상단 바 오른쪽: 소리 · ⚙ ──
  const btn = document.createElement('button');
  btn.id = 'btn-settings'; btn.type = 'button'; btn.className = 'tb';
  btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'settings-menu');
  btn.setAttribute('aria-label', t('core.settings')); btn.title = t('core.settings.title');
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const sound = $('btn-sound');
  top.appendChild(sound || document.createTextNode(''));
  top.appendChild(btn);

  // ── 메뉴 ──
  const menu = document.createElement('div');
  menu.id = 'settings-menu'; menu.hidden = true;
  menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', t('core.settings'));
  const view = $('btn-view');
  const viewNode = view && view.parentNode && view.parentNode.classList && view.parentNode.classList.contains('vsel') ? view.parentNode : view;
  // 소리(음량·곡·재생 방식)는 소리 설정 팝업(소리 버튼 옆 ♪, 소리를 켜면 나타남)으로 옮겼다 — 여기는 안내 한 줄
  const soundNote = document.createElement('span');
  soundNote.className = 'sm-note';
  soundNote.textContent = t('core.settings.soundNote');
  const rows = [
    row(t('core.settings.row.view'), [viewNode]),
    row(t('core.settings.row.camera'), [$('btn-camera'), $('btn-cam-mode'), $('btn-follow-prompt'), $('btn-pov')]),
    row(t('core.settings.row.display'), [$('btn-done'), $('btn-env'), $('btn-legend'), memButton(), dangerButton()]),
    row(t('core.settings.row.panel'), panelSideButtons()),
    row(t('core.settings.row.quips'), [quipsButton(), stencilButton()]),
    row(t('core.settings.row.lab'), [labWalkButton()]),
    row(t('core.settings.row.studio'), [castButton(), shadowButton()]), // // 복셀 연구소: 작업 대상 층은 표시 줄(기본 켬) · 현장 걷기
    row(t('core.settings.row.theme'), [$('btn-theme')]),
    row(t('core.settings.row.sound'), [soundNote]),
    row(t('core.settings.row.live'), [$('btn-pause')]),
    row(t('core.settings.row.lang'), langButtons()),
  ].filter(Boolean);
  const hint = document.createElement('p');
  hint.className = 'sm-hint';
  hint.textContent = t('core.settings.hint');
  // 버전: 메뉴 맨 아래 작게(서버 /healthz 의 version — package.json)
  // 새 릴리스가 있으면(healthz update.newer) 버전 옆에 작은 점 + 'vA.B.C available' 링크(Release 페이지, 새 탭)
  const ver = document.createElement('p');
  ver.className = 'sm-ver';
  ver.hidden = true;
  fetch('./healthz', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.version) return;
    const cur = document.createElement('span');
    cur.className = 'sm-ver-cur';
    cur.textContent = 'v' + j.version;
    const u = j.update;
    if (u && u.newer && typeof u.latest === 'string' && /^https:\/\/github\.com\//.test(String(u.url || ''))) {
      const a = document.createElement('a');
      a.className = 'sm-upd';
      a.href = u.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = t('core.update.title');
      const dot = document.createElement('span');
      dot.className = 'sm-upd-dot';
      dot.setAttribute('aria-hidden', 'true');
      a.append(dot, document.createTextNode(t('core.update.available', { v: 'v' + u.latest })));
      ver.append(a);
    }
    ver.append(cur);
    ver.hidden = false;
  }).catch(() => {});
  menu.append(...rows, hint, ver);
  document.body.appendChild(menu);
  const more = top.querySelector('.tb-more');
  if (more && !more.querySelector('button, input, select')) more.hidden = true;

  const focusables = () => [...menu.querySelectorAll('button, input, select, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hidden && !x.disabled && x.offsetParent !== null);
  function place() {
    const r = btn.getBoundingClientRect();
    menu.style.top = Math.round(r.bottom + 8) + 'px';
    menu.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
  }
  function setOpen(on, { focus = true } = {}) {
    if (on === !menu.hidden) return;
    menu.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    btn.classList.toggle('on', on);
    if (on) { place(); if (focus) { const f = focusables()[0]; if (f) f.focus(); } }
    else if (focus && menu.contains(document.activeElement)) btn.focus();
  }
  btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(menu.hidden); });
  document.addEventListener('pointerdown', (e) => {
    if (menu.hidden || menu.contains(e.target) || btn.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.vsel-pop')) return; // 표현 고르기 펼침(메뉴 안에서 연 것)
    setOpen(false, { focus: false });
  });
  document.addEventListener('keydown', (e) => {
    if (menu.hidden || e.key !== 'Escape') return;
    // 표현 고르기 펼침이 열려 있으면 그것부터 닫히게 둔다(그 모듈이 Esc 를 받음)
    const vb = $('btn-view');
    if (vb && vb.getAttribute('aria-expanded') === 'true') return;
    e.preventDefault(); setOpen(false);
  }, true); // 캡처: 표현 고르기가 Esc 로 먼저 닫혀 상태가 바뀌기 전에 본다
  menu.addEventListener('focusout', (e) => {
    const to = e.relatedTarget;
    if (to && !menu.contains(to) && to !== btn && !(to.closest && to.closest('.vsel'))) setOpen(false, { focus: false });
  });
  addEventListener('resize', () => { if (!menu.hidden) place(); });

  // ── 화면 아래 타임라인: 평소 숨김, 재생 중·마우스·포커스일 때만 ──
  const zone = document.createElement('button');
  zone.id = 'tl-zone'; zone.type = 'button';
  zone.setAttribute('aria-label', t('core.tl.expand')); zone.title = t('core.tl.title');
  document.body.appendChild(zone);
  let hideT = 0;
  const show = () => { clearTimeout(hideT); document.body.classList.add('tl-show'); };
  const hideSoon = () => { clearTimeout(hideT); hideT = setTimeout(() => { if (!document.querySelector('#timeline:hover, #macro-tl:hover, #macro-tl:focus-within, #timeline:focus-within, #tl-zone:hover')) document.body.classList.remove('tl-show'); }, 700); };
  for (const el of [zone, $('timeline'), $('macro-tl')]) {
    if (!el) continue;
    el.addEventListener('pointerenter', show);
    el.addEventListener('pointerleave', hideSoon);
    el.addEventListener('focusin', show);
    el.addEventListener('focusout', hideSoon);
  }
  zone.addEventListener('click', () => { if (document.body.classList.contains('tl-show')) document.body.classList.remove('tl-show'); else show(); });

  return { open: () => setOpen(true), close: () => setOpen(false), get isOpen() { return !menu.hidden; }, menu, button: btn };
}
