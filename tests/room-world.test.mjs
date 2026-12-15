import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_ACTS, PLAYABLE_WORLDS } from '../shared/levels.js';
import { ADVENTURE_GENERATION_VERSION } from '../shared/adventure-catalog.js';
import { ROOM_KINDS, createRoomWorld } from '../shared/room-world.js';
import { ELITE_TRAITS } from '../shared/monster-roles.js';

const SEEDS = [1, 42, 137, 999];

test('第 20 版：连续推进、无门', () => {
  assert.equal(ADVENTURE_GENERATION_VERSION, 20);
  for (const act of WORLD_ACTS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, act);
    assert.equal(world.version, 20);
    assert.equal(world.continuous, true);
    assert.equal(world.doors.length, 0);
    assert.equal(world.rooms.at(-1).kind, 'boss');
    assert.equal(world.rooms.every(room => ROOM_KINDS[room.kind]), true);
    assert.deepEqual(world.rooms.map(room => room.depth), world.rooms.map((_, i) => i));
    for (const room of world.rooms) {
      if (room.kind !== 'boss') assert.equal(room.reward, null);
    }
  }
});

test('可玩世界同样一镜到底', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of [1, 42]) {
    const world = createRoomWorld(seed, stage);
    assert.equal(world.continuous, true, stage.id);
    assert.equal(world.doors.length, 0, stage.id);
  }
});

test('同一个种子生成同一张图，换种子会变', () => {
  for (const act of WORLD_ACTS) {
    assert.deepEqual(createRoomWorld(42, act), createRoomWorld(42, act));
    const plans = new Set(SEEDS.concat(7, 2024, 31337).map(seed => createRoomWorld(seed, act).signature));
    assert.ok(plans.size >= 2, `${act.id} 只有 ${plans.size} 种排法`);
  }
});

test('怪、宝物和平台都归在自己的房间里', () => {
  for (const act of WORLD_ACTS) {
    const world = createRoomWorld(137, act);
    for (const room of world.rooms) {
      for (const id of room.platformIds) {
        const platform = world.platforms[id];
        assert.equal(platform.roomId, room.id);
      }
      for (const id of [...room.enemyIds, ...room.childIds]) {
        const enemy = world.enemies[id - 1];
        assert.equal(enemy.roomId, room.id);
      }
    }
    assert.equal(world.enemies.every(enemy => Number.isInteger(enemy.roomId)), true);
    assert.equal(world.treasures.every(item => Number.isInteger(item.roomId)), true);
  }
});

test('战斗房分波出怪；精英带一种特点', () => {
  for (const act of WORLD_ACTS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, act);
    for (const room of world.rooms) {
      if (!['battle', 'elite'].includes(room.kind)) continue;
      assert.ok(room.waves >= 1, `${act.id} ${seed} ${room.name}`);
      for (const id of room.enemyIds) {
        const enemy = world.enemies[id - 1];
        assert.ok(Number.isInteger(enemy.wave));
        if (enemy.wave > 0) assert.equal(enemy.isDormant, true);
      }
      if (room.kind === 'elite') {
        const elites = room.enemyIds.map(id => world.enemies[id - 1]).filter(e => e.isElite);
        if (elites.length) assert.ok(ELITE_TRAITS[elites[0].trait]);
      }
    }
  }
});
