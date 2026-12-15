import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { LAYER } from '../shared/room-terrain.js';
import { pathExists } from './helpers/reach.js';

// 第 16 版起风车草地改为连续三层路；原「风车机房单向回廊」试点已并入一镜到底布局。
const SEEDS = [1, 42];

test('风车草地：主路居中，高路低路都能从起点到达', () => {
  for (const seed of SEEDS) {
    const world = createRoomWorld(seed, 'meadow-kite-post-terraces');
    const trail = world.rooms[0];
    const pads = trail.platformIds.map(id => world.platforms[id]);
    const start = world.platforms[trail.startId];
    const mid = pads.filter(p => Math.abs(p.y) <= LAYER);
    const high = pads.filter(p => p.y >= LAYER * 2);
    const low = pads.filter(p => p.y <= -LAYER * 2);
    assert.ok(mid.length >= 8, `主路 ${mid.length}`);
    assert.ok(high.length >= 6, `高路 ${high.length}`);
    assert.ok(low.length >= 6, `低路 ${low.length}`);
    assert.ok(pathExists(world, trail, start, world.platforms[trail.exitId]));
    assert.ok(pathExists(world, trail, start, high[0]));
    assert.ok(pathExists(world, trail, start, low[0]));
  }
});

test('风车草地：一镜到底无门，接关底首领', () => {
  const world = createRoomWorld(42, 'meadow-kite-post-terraces');
  assert.equal(world.continuous, true);
  assert.equal(world.doors.length, 0);
  assert.deepEqual(world.rooms.map(r => r.kind), ['battle', 'boss']);
  assert.ok(world.treasures.some(t => t.roomId === 0));
  assert.ok(world.supplies.some(s => s.roomId === 0 || String(s.id).includes(':0:')));
});
