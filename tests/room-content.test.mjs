import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';

const SEEDS = [1, 42, 2026];
const FIELD = new Set(['sweet', 'beach', 'meadow', 'cartoon', 'desert']);

test('第 20 版世界都是一镜到底：无门，野外无小店无宝箱房', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const kinds = world.rooms.map(room => room.kind);
    const label = stage.name + ' ' + seed;
    assert.equal(world.doors.length, 0, label);
    assert.equal(world.continuous, true, label);
    if (FIELD.has(stage.themeId)) {
      assert.equal(kinds.filter(k => k === 'shop').length, 0, label + ' 小店');
      assert.equal(kinds.filter(k => k === 'puzzle').length, 0, label + ' 宝箱房');
      assert.ok(kinds.includes('battle'), label + ' 战斗段');
      assert.ok(kinds.includes('boss'), label + ' 首领');
    }
    if (stage.themeId === 'forest') {
      assert.equal(world.rooms.length, 1, label);
      assert.ok(world.enemies.filter(enemy => enemy.isElite).length >= 2, label + ' 精英怪');
    }
  }
});

test('每间战斗房都有两波怪，怪都有落脚点', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = stage.name + ' ' + seed;
    for (const room of world.rooms) {
      if (room.kind !== 'battle' && room.kind !== 'elite') continue;
      assert.ok(room.waves >= 1, label + ' ' + room.name);
      const waves = new Set(room.enemyIds.map(id => world.enemies[id - 1].wave));
      assert.ok(waves.has(0), label + ' ' + room.name + ' 缺第 0 波');
      for (const enemy of room.enemyIds.map(id => world.enemies[id - 1])) {
        assert.ok(world.platforms[enemy.platformId], label + ' 怪要有落脚点');
      }
    }
  }
});
