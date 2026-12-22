// 로봇 충전소 — 바퀴 로봇은 충전소 칸에서 나가 랙에서 일하고 같은 칸으로 돌아온다(나타남·사라짐 없이), 출동하지 않은 칸엔 세워 둔 로봇
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BotBook } from '../voxel/vx-bot-core.mjs';
import { botDock, dockBay, dockBays, makeBotEnv, roverObstacles, botRack } from '../voxel/vx-bot-place.mjs';
import { navClear } from '../voxel/nav-core.mjs';
import { computeOffice } from '../voxel/layout.js';
import { rotateOffice } from '../voxel/xf.mjs';

let ord = 0;
const N = (id, parentId, kind) => ({ id, parentId, kind, status: 'active', order: ord++ });
function office(k = 0) {
  ord = 0;
  const L = [N('s:main', null, 'main')];
  for (let i = 0; i < 6; i++) L.push(N('a:' + i, 's:main', 'subagent'));
  L.push(N('w:1', 's:main', 'workflow'), N('a:w1', 'w:1', 'workflow-agent'), N('a:w2', 'w:1', 'workflow-agent'));
  const lay = computeOffice(L, 's:main', null);
  if (k) rotateOffice(lay, k, 0, 0);
  return lay;
}
function fakeView(lay) {
  const chars = new Map();
  for (const [id, seat] of lay.seat) {
    const room = lay.rooms.find((r) => r.id === seat.roomId);
    chars.set(id, { id, room, seat, pos: { x: seat.x, z: seat.z }, state: 'work', placed: true, offstage: false });
  }
  return { chars, _now: 0, ts: 1, _layoutVer: 0, rooms: lay.rooms, roomsById: new Map(lay.rooms.map((r) => [r.id, r])) };
}

test('§167 충전소 칸: 사무실·회의실 모두, 돌린 방(1～3 사분)도 방 안·가구 밖(차체가 들어감), 칸 둘', () => {
  for (const k of [0, 1, 2, 3]) {
    const lay = office(k);
    for (const room of lay.rooms) {
      const d = botDock(room);
      assert.ok(d, `${room.type} k=${k}`);
      assert.equal(d.bays.length, 2);
      const b = room.bounds;
      for (const bay of d.bays) {
        assert.ok(bay.x > b.minX + 0.4 && bay.x < b.maxX - 0.4 && bay.z > b.minZ + 0.4 && bay.z < b.maxZ - 0.4, `in room ${room.type} k=${k}`);
        assert.ok(navClear(room, bay.x, bay.z) >= 0.36, `clear ${room.type} k=${k} ${navClear(room, bay.x, bay.z).toFixed(2)}`);
        // 코(yaw)는 벽 쪽
        assert.ok(Math.abs(Math.sin(bay.yaw) - d.face.x) < 1e-9 && Math.abs(Math.cos(bay.yaw) - d.face.z) < 1e-9);
      }
      assert.equal(botDock(room), d, '같은 배치면 기억한 값');
    }
  }
});

test('§167 바퀴 로봇: 충전소 칸에서 나가 랙에서 일하고 같은 칸으로 돌아옴 — 나타남·사라짐 없이, 칸은 그동안 비었다가 다시 세워 둠', () => {
  const lay = office(), view = fakeView(lay), book = new BotBook(), env = makeBotEnv(view, book);
  const id = [...view.chars.keys()].find((k) => view.chars.get(k).seat.kind === 'grid' && view.chars.get(k).room.type === 'office');
  const room = view.chars.get(id).room, bay0 = dockBay(room, 0), rack = botRack(room);
  book.start(id, 't1', 'shell', 0, { roomId: room.id });
  const b = book.bots.get(id + '|rover');
  const seen = new Set(); let minAppear = 1, nearRack = Infinity, t = 0;
  const bays = [];
  for (; t < 30; t += 1 / 60) {
    if (t > 3 && b.jobs.size) book.end(id, 't1', true, t);
    book.step(t, 1 / 60, 1, env);
    dockBays(view.rooms, book, bays);
    if (b.state === 'gone') break;
    seen.add(b.state);
    if (b.p) { minAppear = Math.min(minAppear, b.appear ?? 1); nearRack = Math.min(nearRack, Math.hypot(b.p.x - rack.ax, b.p.z - rack.az)); }
    if (b.state === 'launch' && b.p) assert.ok(Math.hypot(b.p.x - bay0.x, b.p.z - bay0.z) < 1e-6, '칸에서 출발');
    if (b.state === 'work') assert.equal(bays.find((e) => e.room === room && e.bay.i === 0).parked, false, '출동 중엔 칸이 빔');
  }
  assert.equal(b.state, 'gone', '돌아와 칸에 섬');
  assert.equal(b.docked, true);
  assert.ok(seen.has('work') && seen.has('back') && seen.has('land'), [...seen].join(','));
  assert.equal(minAppear, 1, '충전소 로봇은 작아지며 나타나거나 사라지지 않음');
  assert.ok(nearRack < 1.2, `랙 앞까지 감 ${nearRack.toFixed(2)}`);
  assert.ok(Math.hypot(b.p.x - bay0.x, b.p.z - bay0.z) < 0.15, '같은 칸으로 돌아옴');
  book.step(t + 0.1, 0.1, 1, env); // 장부에서 빠짐
  dockBays(view.rooms, book, bays);
  assert.ok(bays.filter((e) => e.room === room).every((e) => e.parked), '다시 세워 둠');
});

test('§167 직원이 떠나도(노드 지움) 바퀴 로봇은 사라지지 않고 충전소로 돌아감 · 세워 둔 로봇은 직원에게 밀리지 않는 몸', () => {
  const lay = office(), view = fakeView(lay), book = new BotBook(), env = makeBotEnv(view, book);
  const id = [...view.chars.keys()].find((k) => view.chars.get(k).seat.kind === 'grid' && view.chars.get(k).room.type === 'office');
  const room = view.chars.get(id).room, bay0 = dockBay(room, 0);
  book.start(id, 't1', 'shell', 0, { roomId: room.id });
  const b = book.bots.get(id + '|rover');
  let t = 0;
  for (; t < 2; t += 1 / 60) book.step(t, 1 / 60, 1, env);
  assert.equal(b.state, 'out');
  view.chars.delete(id); book.dropNode(id, t);
  let vanished = false;
  for (; t < 30 && b.state !== 'gone'; t += 1 / 60) { book.step(t, 1 / 60, 1, env); if (b.state === 'vanish') vanished = true; }
  assert.equal(vanished, false);
  assert.ok(Math.hypot(b.p.x - bay0.x, b.p.z - bay0.z) < 0.15, '칸으로 돌아옴');
  const bays = dockBays(view.rooms, new BotBook());
  const obs = roverObstacles(new BotBook(), [], 0, bays);
  assert.equal(obs.length, bays.length, '세워 둔 로봇 = 몸');
  assert.ok(obs.every((o) => !o.moving && !o.prio && o.r > 0.3));
});
