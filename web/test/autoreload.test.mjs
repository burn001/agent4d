// 서버의 웹 파일이 바뀌면 열린 화면 자동 새로고침 — 판단(재생·입력 중엔 미룸, 끄기, 되풀이 막기)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewBuild, reloadGate, typingIn, AUTO_RELOAD } from '../autoreload-core.mjs';

test('§165 새 빌드 판단', () => {
  assert.equal(isNewBuild('a1', 'b2'), true);
  assert.equal(isNewBuild('a1', 'a1'), false);
  assert.equal(isNewBuild(null, 'b2'), false, '첫 값이 없으면(처음 받음) 새 빌드 아님');
  assert.equal(isNewBuild('a1', undefined), false, '옛 서버(build 없음)');
});

test('§165 새로고침 문: 재생 중·입력 중·직전 새로고침이면 미룸, 끄면 알림만', () => {
  const s = { off: false, replaying: false, typing: false, lastReloadAt: 0, now: 100_000 };
  assert.equal(reloadGate(s), 'go');
  assert.equal(reloadGate({ ...s, replaying: true }), 'replay');
  assert.equal(reloadGate({ ...s, typing: true }), 'typing');
  assert.equal(reloadGate({ ...s, off: true }), 'off');
  assert.equal(reloadGate({ ...s, lastReloadAt: s.now - 1000 }), 'recent');
  assert.equal(reloadGate({ ...s, lastReloadAt: s.now - AUTO_RELOAD.MIN_GAP_MS - 1 }), 'go');
});

test('§165 입력 중: 글상자·글 입력란에 내용이 있을 때만(단추·체크·빈 칸은 아님)', () => {
  assert.equal(typingIn(null), false);
  assert.equal(typingIn({ tagName: 'TEXTAREA', value: 'hi' }), true);
  assert.equal(typingIn({ tagName: 'TEXTAREA', value: '' }), false);
  assert.equal(typingIn({ tagName: 'INPUT', type: 'text', value: 'x' }), true);
  assert.equal(typingIn({ tagName: 'INPUT', type: 'checkbox', value: 'on' }), false);
  assert.equal(typingIn({ tagName: 'DIV', isContentEditable: true, textContent: ' 글 ' }), true);
  assert.equal(typingIn({ tagName: 'BUTTON' }), false);
});
