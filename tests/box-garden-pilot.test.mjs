import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { newRoomState } from '../src/game/rooms.js';
import { pushInWind } from '../shared/trails/wind.js';
import { createPlayer, platformY, stepPlayer } from '../src/game/physics.js';
import { LAYER, isCrowding } from '../shared/room-terrain.js';

// 风车草地的连通试点：一条单向回廊。
// 用时全部用真实物理模型跑出来：跳一次量一次，风吹一次算一次。
const WORLD = 'meadow-kite-post-terraces';
const SEEDS = [1, 42];
const CHARACTERS = ['dad', 'mom', 'sister', 'little'];

// 从 from 所在的台跳（或被风吹）到 to。返回用时秒数与落点 x，走不通返回 null。
function hop(from, to, tiles, room, state, character) {
  const dt = 1 / 120, dx = to.x - from.x;
  const edge = Math.sign(dx) * Math.min(Math.abs(dx), from.width / 2 - 0.42);
  if (Math.abs(dx - edge) > to.width / 2 + (room.wind ? 27 : 12) || to.y - from.y > (room.wind ? 21 : 9.1)) return null;
  let best = null;
  for (const offset of [edge, 0]) for (const second of [46, 68, 23, -1]) {
    const p = createPlayer(from, offset);
    if (character) p.character = character;
    p.y = platformY(from, p.x);
    let left = false, landed = false;
    for (let i = 0; i < (room.wind ? 700 : 300); i++) {
      if (room.wind) pushInWind(room, state.field, p, dt);
      const direction = Math.abs(to.x - p.x) < .06 ? 0 : Math.sign(to.x - p.x);
      stepPlayer(p, { direction, jump: second >= 0 && (i === 0 || i === second), drop: second === -1 && i === 0 },
        tiles, dt, { minX: room.left, maxX: room.right, minY: room.fallY, isFiniteLife: true });
      if (p.ground === to) { landed = true; const time = (i + 1) * dt; if (!best || time < best.time) best = { time, x: p.x }; break; }
      if ((left && p.isGrounded) || p.y < room.fallY) break;
      left ||= !p.isGrounded;
    }
    if (!landed) continue;
  }
  return best;
}

// 顺着给定的台子走一遍，返回总用时与跳数。
function route(tiles, room, state, waypoints, character) {
  let time = 0, hops = 0;
  for (let i = 0; i + 1 < waypoints.length; i++) {
    const step = hop(waypoints[i], waypoints[i + 1], tiles, room, state, character);
    if (!step) return { time: Infinity, hops, at: i };
    time += step.time; hops++;
  }
  return { time, hops, at: -1 };
}

// 在这些台之间找最快的一条路，用时当权重。
function fastest(tiles, room, state, from, to, allow = () => true) {
  const cache = new Map();
  const cost = (a, b) => {
    const key = a.id + '>' + b.id;
    if (!cache.has(key)) cache.set(key, hop(a, b, tiles, room, state));
    return cache.get(key);
  };
  const dist = new Map([[from.id, 0]]), prev = new Map(), todo = [from];
  while (todo.length) {
    todo.sort((a, b) => (dist.get(a.id) ?? Infinity) - (dist.get(b.id) ?? Infinity));
    const cur = todo.shift();
    for (const next of tiles) {
      if (next.id === cur.id || !allow(next)) continue;
      const step = cost(cur, next);
      if (!step) continue;
      const total = (dist.get(cur.id) ?? Infinity) + step.time;
      if (total < (dist.get(next.id) ?? Infinity)) {
        dist.set(next.id, total); prev.set(next.id, cur);
        if (!todo.includes(next)) todo.push(next);
      }
    }
  }
  if (!dist.has(to.id)) return null;
  const path = [to];
  while (path[0].id !== from.id) {
    const p = prev.get(path[0].id);
    if (!p) return null;
    path.unshift(p);
  }
  return { time: dist.get(to.id), path };
}

// 房间里的台子之间不能贴在一起：左右重叠的上下至少差一层，同层的要留出看得清的缝。
function clearanceIssues(tiles) {
  const issues = [];
  for (const [i, a] of tiles.entries()) for (const b of tiles.slice(i + 1)) {
    if (a.isMoving || b.isMoving) continue;
    const overlap = Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2);
    if (overlap > 0.05 && Math.abs(a.y - b.y) < LAYER - 0.21) issues.push(`${a.id}/${b.id} 左右重叠 ${overlap.toFixed(1)}`);
    if (Math.abs(a.y - b.y) < 2.4 - 1e-6 && Math.abs(a.x - b.x) - (a.width + b.width) / 2 < 1.1 - 1e-6)
      issues.push(`${a.id}/${b.id} 同层只剩 ${(Math.abs(a.x - b.x) - (a.width + b.width) / 2).toFixed(2)} 的缝`);
    if (isCrowding(a, b)) issues.push(`${a.id}/${b.id} 贴太近`);
  }
  return issues;
}

// 一间房里的局部坐标：主路第一块台就是这一间的原点。
function localOf(room, platform) {
  const road = room.platformIds.map(id => room.world.platforms[id]).filter(p => p.isTrail).sort((a, b) => a.x - b.x);
  return platform.x - road[0].x;
}

function meadow(seed) {
  const world = createRoomWorld(seed, WORLD);
  const state = newRoomState(world);
  const room = name => world.rooms.find(r => r.name === name);
  const tiles = r => r.platformIds.map(id => world.platforms[id]);
  const trail = r => tiles(r).filter(p => p.isTrail).sort((a, b) => a.x - b.x);
  const at = (list, x) => list.find(p => Math.abs(p.x - x) < 0.01);
  return { world, state, room, tiles, trail, at };
}

// 风车机房的回廊两端。
function millGate(seed) {
  const { state, room, tiles, trail } = meadow(seed);
  const mill = room('风车机房'), list = tiles(mill), road = trail(mill);
  const origin = road[0].x;
  return {
    state, mill, list, road, origin,
    from: road.find(p => Math.abs(p.x - origin - 46) < 0.01),
    to: road.find(p => Math.abs(p.x - origin - 88) < 0.01),
    shelf: list.filter(p => p.isShelf).sort((a, b) => a.x - b.x),
  };
}

test('风车机房的回廊：从主路下去、沿回廊绕一圈再爬回主路，比主路慢但慢得有限', () => {
  for (const seed of SEEDS) {
    const { state, mill, list, road, origin, from, to, shelf } = millGate(seed);
    assert.equal(shelf.length, 5, '风车机房要有五块回廊台（两块底台 + 三级台阶）');
    const loop = route(list, mill, state, [from, ...shelf, to]);
    assert.ok(isFinite(loop.time), `风车机房回廊走不通（种子 ${seed}）`);
    assert.ok(loop.hops >= 6, '回廊要走六跳以上');
    const main = route(list, mill, state, [from, ...road.filter(p => p.x > from.x && p.x < to.x), to]);
    assert.ok(isFinite(main.time), '主路要能走到');
    const ratio = loop.time / main.time;
    assert.ok(ratio >= 1.5 && ratio <= 2, `回廊要是主路的 1.5~2 倍（现在是 ${ratio.toFixed(2)} 倍，${loop.time.toFixed(2)} 秒 vs ${main.time.toFixed(2)} 秒）`);
    const quickest = fastest(list, mill, state, from, to);
    assert.ok(quickest.time <= main.time + 1e-6, '主路始终是更快的那条，回廊是绕路不是捷径');
    assert.deepEqual(clearanceIssues(list), [], '回廊不能贴着别的台');
  }
});

test('回廊只走通一个方向：从主路另一头下来往回走，爬不回主路', () => {
  for (const seed of SEEDS) {
    const { state, mill, list, road, from, to, shelf } = millGate(seed);
    const back = route(list, mill, state, [to, ...shelf.slice().reverse(), from]);
    assert.ok(!isFinite(back.time), `从主路另一头倒着走回廊应该走不通（种子 ${seed}）`);
    // 回廊底比主路 floor[2] 低 8.6，四个角色最高的二段跳（妹妹 7.89）都够不回去。
    for (const character of CHARACTERS) {
      for (const tile of shelf.filter(p => p.y === shelf[0].y)) {
        assert.equal(hop(tile, from, list, mill, state, character), null, `${character} 不该从回廊底跳回 floor[2]`);
        for (const target of road) {
          assert.equal(hop(tile, target, list, mill, state, character), null, `${character} 不该从回廊底跳回主路 ${target.id}`);
        }
      }
    }
  }
});

test('回廊上的回报给足：两枚彩虹、一颗爱心，外加一条命和一个回血包', () => {
  for (const seed of SEEDS) {
    const { world, room, tiles } = meadow(seed);
    const mill = room('风车机房');
    const loopTiles = tiles(mill).filter(p => p.isLoop);
    assert.ok(loopTiles.length >= 5, '回廊的台子要标成回廊');
    const kinds = world.treasures.filter(t => t.roomId === mill.id && loopTiles.some(p => p.id === t.platformId)).map(t => t.kind);
    assert.deepEqual(kinds.sort(), ['heart', 'rainbow', 'rainbow'], '回廊上要摆两枚彩虹和一颗爱心');
    const supplies = world.supplies.filter(s => loopTiles.some(p => p.id === s.platformId)).map(s => s.kind);
    assert.deepEqual(supplies.sort(), ['life', 'medkit'], '回廊上要有一条命和一个回血包');
  }
});

test('新地形没有新增主路断点：主路的台仍按顺序走得到', () => {
  // 改地形之前就有的断点：草地邮局主路 32 和 140 两处（与箱庭试点无关）。
  for (const seed of SEEDS) {
    const { state, room, tiles, trail } = meadow(seed);
    for (const name of ['风车机房', '草地邮局']) {
      const r = room(name), list = tiles(r), road = trail(r);
      const origin = road[0].x;
      const broken = [];
      for (let i = 0; i + 1 < road.length; i++) {
        if (!hop(road[i], road[i + 1], list, r, state)) broken.push(Math.round(road[i + 1].x - origin));
      }
      const known = name === '草地邮局' ? [32, 140] : [];
      assert.deepEqual(broken.filter(x => !known.includes(x)), [], `${name} 多了主路断点（种子 ${seed}）`);
    }
  }
});
