import test from 'node:test';
import assert from 'node:assert/strict';
import {
  at,
  distance,
  move,
  roads,
  solid,
  start,
  triggers,
  toward,
  visible,
  stones,
  reachable,
} from '../src/zombie/town.js';
import { facades } from '../src/zombie/scenery.js';
import { newGame, step } from '../src/zombie/simulation.js';
import { readTown, saveTown, townKey } from '../src/zombie/save.js';

test('20 段跨区路逐段沿路心双向走，不允许靠绕行全镇通过', () => {
  const s = newGame();
  s.open.fill(true);
  assert.equal(roads.length, 20);
  for (const [i, { points }] of roads.entries()) {
    for (const path of [points, points.toReversed()]) {
      const p = { ...path[0] };
      assert.ok(reachable(p, start, s), '起点 ' + i);
      for (const end of path.slice(1)) {
        const n = Math.ceil(distance(p, end) / 4);
        const dx = (end.x - p.x) / n,
          dy = (end.y - p.y) / n;
        for (let j = 0; j < n; j++) move(p, dx, dy, s);
        assert.ok(distance(p, end) < 0.01, '路段 ' + i + ' 在 ' + JSON.stringify(end) + ' 前被挡住');
      }
    }
  }
});

test('站房、桥边民居、摊位、货箱和花坛都挡住脚底，普通跳跃也不能穿过站房', () => {
  const s = newGame();
  s.open.fill(true);
  for (const b of facades) assert.ok(solid(b.x, b.y, 0, s), b.id);
  for (const [zone, x, y] of [
    [7, 225, 18],
    [7, 185, 137],
    [7, 239, 178],
    [5, 96, 122],
    [4, 305, 92],
  ]) {
    const p = at(zone, x, y);
    assert.ok(solid(p.x, p.y, 0, s), [zone, x, y].join());
  }
  Object.assign(s.player, at(7, 218, 87));
  assert.ok(!solid(s.player.x, s.player.y, 0, s));
  for (let i = 0; i < 90; i++) step(s, { y: -1, jump: i === 10 }, 1 / 60);
  assert.ok(s.player.y >= at(7, 218, 72).y);
});

test('九区追兵从引诱点追到机关，不在墙角打转或绕到别区', () => {
  const from = [
    [179, 208],
    [174, 158],
    [311, 178],
    [78, 161],
    [179, 153],
    [65, 185],
    [460.519, 176.992],
    [212, 213],
    [222, 238],
  ];
  const s = newGame();
  for (const [i, pos] of from.entries()) {
    const p = at(i, ...pos),
      goal = triggers[i];
    let steps = 0;
    while (distance(p, goal) > 4 && steps++ < 1000) {
      assert.equal(solid(p.x, p.y, 0, s), false, '追兵在障碍里 ' + i);
      const next = toward(p, goal, s);
      const d = distance(p, next) || 1;
      move(p, ((next.x - p.x) * 1.6) / d, ((next.y - p.y) * 1.6) / d, s);
    }
    assert.ok(distance(p, goal) <= 4, '追兵没有追到 ' + i);
  }
  assert.equal(visible(at(6, 455.934, 165.178), triggers[6], s), false);
});

test('磨坊水涨时溪石不能平走，玩家能从东岸沿浅槽把追兵引到闸前', () => {
  const s = newGame();
  for (const a of stones[0].slice(1, -1)) assert.ok(solid(a.x, a.y, 0, s));
  Object.assign(s.player, at(2, 292, 142));
  for (const [x, y] of [
    [268, 160],
    [245, 163],
    [220, 156],
    [201, 141],
    [205, 131],
    [166, 99],
  ]) {
    const goal = at(2, x, y);
    for (let i = 0; i < 90 && distance(s.player, goal) > 5; i++)
      step(s, { x: goal.x - s.player.x, y: goal.y - s.player.y }, 1 / 60);
    assert.ok(distance(s.player, goal) <= 5, '浅槽在 ' + [x, y] + ' 前断开');
  }
  assert.equal(s.traps[2].phase, 'warn');
});

test('旧存档位于新墙内时就近落到路面，保留夜晚和血量，新版仍拒绝墙内存档', t => {
  const old = newGame('mom');
  delete old.streetRevision;
  Object.assign(old, { night: 2, hp: 36, elapsed: 97 });
  Object.assign(old.player, at(7, 225, 18));
  const values = new Map([[townKey, JSON.stringify(old)]]);
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) },
  });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved);
    else delete globalThis.localStorage;
  });
  const restored = readTown();
  assert.deepEqual([restored.night, restored.hp, restored.elapsed, restored.character], [2, 36, 97, 'mom']);
  assert.ok(distance(old.player, restored.player) < 400);
  assert.ok(reachable(restored.player, start, restored));
  assert.ok(saveTown(restored));
  assert.deepEqual(readTown(), restored);
  Object.assign(restored.player, old.player);
  assert.equal(saveTown(restored), false);
});
