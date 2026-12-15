import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { fieldThemes } from '../shared/trails/themes.js';
import { LAYER } from '../shared/room-terrain.js';
import { pathExists } from './helpers/reach.js';
import { openStore } from '../server/store.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { readAdventure } from '../src/game/save.js';

test('野外连续关：三层可达、无门、能走到关底', () => {
  for (const theme of fieldThemes) {
    const stage = PLAYABLE_WORLDS.find(s => s.themeId === theme.theme);
    assert.ok(stage, theme.id);
    for (const seed of [1, 42]) {
      const world = createRoomWorld(seed, stage);
      const label = `${stage.id} ${seed}`;
      assert.equal(world.continuous, true, label);
      assert.equal(world.doors.length, 0, label);
      assert.equal(world.rooms.length, 2, label);
      assert.equal(world.rooms.at(-1).kind, 'boss', label);
      const trail = world.rooms[0];
      const pads = trail.platformIds.map(id => world.platforms[id]);
      const start = world.platforms[trail.startId];
      const exit = world.platforms[trail.exitId];
      const high = pads.filter(p => p.y >= LAYER * 2);
      const low = pads.filter(p => p.y <= -LAYER * 2);
      assert.ok(pathExists(world, trail, start, exit), label + ' 走不到出口');
      assert.ok(high.length && pathExists(world, trail, start, high[0]), label + ' 上不到高路');
      assert.ok(low.length && pathExists(world, trail, start, low[0]), label + ' 下不到低路');
      assert.ok(trail.right - trail.left > 200, label + ' 长路太短');
    }
  }
});

test('野外连续关：途中有宝物与补给，首领前可续关', () => {
  const store = openStore(':memory:');
  try {
    for (const theme of fieldThemes) {
      const stage = PLAYABLE_WORLDS.find(s => s.themeId === theme.theme);
      const world = createRoomWorld(42, stage);
      assert.ok(world.treasures.some(t => t.roomId === 0), stage.id);
      assert.ok(world.supplies.length >= 1, stage.id);
      const fixture = roomFixture('boss', stage.id, { seed: 42 });
      const saved = readAdventure({ getItem: () => JSON.stringify(fixture), removeItem() {} });
      assert.ok(saved, stage.id + ' 首领前可以续关');
      assert.equal(store.save(fixture.run).levelId, stage.id);
    }
  } finally {
    store.close();
  }
});

test('连续长路主路台从起点能走到出口', () => {
  for (const theme of fieldThemes) {
    const stage = PLAYABLE_WORLDS.find(s => s.themeId === theme.theme);
    const world = createRoomWorld(42, stage);
    const trail = world.rooms[0];
    const start = world.platforms[trail.startId];
    const mid = trail.platformIds
      .map(id => world.platforms[id])
      .filter(p => Math.abs(p.y) <= LAYER)
      .sort((a, b) => a.x - b.x);
    assert.ok(mid.length >= 8, stage.id);
    for (const pad of mid) {
      assert.ok(pathExists(world, trail, start, pad), `${stage.id} 主路台 ${pad.id} @${pad.x}`);
    }
  }
});
