import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { LAYER } from '../shared/room-terrain.js';
import { REGION_RULES, REGION_STEP, assignRegions, isRegionLayoutForward, layerOf, platformsInLayer, regionAt, regionCountFor, regionIndexOfRoom, regionOfRoom, regionProgress } from '../shared/regions.js';
import { enterDoor, isValidRoomState, newRoomState, walkIntoRoom } from '../src/game/rooms.js';

const SEED = 20261210;
const SINGLE_ROOM = PLAYABLE_WORLDS.filter(stage => stage.id === 'forest-rescue-terraces');
const MULTI_ROOM = PLAYABLE_WORLDS.filter(stage => stage.id !== 'forest-rescue-terraces');

test('区域数量按房间数算出来', () => {
  assert.equal(regionCountFor(0), 0);
  assert.equal(regionCountFor(1), 1);
  assert.equal(regionCountFor(4), 2);
  assert.equal(regionCountFor(12), 4);
  assert.equal(regionCountFor(30), REGION_RULES.max);
  assert.equal(regionIndexOfRoom(0), 0);
  assert.equal(regionIndexOfRoom(5), 1);
  assert.equal(regionIndexOfRoom(11), 3);
});

test('每个世界的房间都归入区域，一镜到底世界区域数随房间数走', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    const expected = regionCountFor(world.rooms.length);
    assert.equal(world.regions.length, expected, `${stage.id}：切了 ${world.regions.length} 个区域，期望 ${expected}`);
    if (!world.continuous) {
      assert.ok(world.regions.length >= REGION_RULES.min && world.regions.length <= REGION_RULES.max,
        `${stage.id}：切了 ${world.regions.length} 个区域`);
    }
    const roomIds = world.regions.flatMap(region => region.roomIds);
    assert.deepEqual(roomIds, world.rooms.map(room => room.id), `${stage.id}：区域里的房间不连续`);
    for (const region of world.regions) {
      assert.ok(region.entry && region.exit, `${stage.id}：区域 ${region.id} 缺入口或出口`);
      assert.ok(region.right > region.left, `${stage.id}：区域 ${region.id} 是空的`);
    }
  }
});

test('只有一间房的森林关单独算一个区域', () => {
  for (const stage of SINGLE_ROOM) {
    const world = createRoomWorld(SEED, stage);
    assert.equal(world.rooms.length, 1);
    assert.equal(world.regions.length, 1);
  }
});

test('区域从左到右排列、互不重叠', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(SEED, stage);
    assert.equal(isRegionLayoutForward(world), true, `${stage.id}：区域没有从左到右排开`);
    for (let i = 1; i < world.regions.length; i++) {
      assert.ok(world.regions[i].left >= world.regions[i - 1].right, `${stage.id}：区域 ${i} 和 ${i - 1} 叠在一起`);
    }
  }
});

test('每块台和每间房都标了区域与层', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(SEED, stage);
    for (const platform of world.platforms) {
      assert.ok(Number.isInteger(platform.regionId), `${stage.id}：台 ${platform.id} 没有区域号`);
      assert.ok(Number.isInteger(platform.layerId), `${stage.id}：台 ${platform.id} 没有层号`);
      const region = world.regions[platform.regionId];
      assert.ok(region, `${stage.id}：台 ${platform.id} 的区域不存在`);
      assert.ok(platform.x >= region.left - 0.001 && platform.x <= region.right + 0.001,
        `${stage.id}：台 ${platform.id} 不在自己的区域里`);
    }
    for (const room of world.rooms) {
      assert.equal(regionOfRoom(world, room.id)?.id, room.regionId, `${stage.id}：房 ${room.id} 的区域对不上`);
    }
  }
});

test('每层不超过 4 层，高度带多时并进同一层', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      assert.ok(region.layers.length >= 1 && region.layers.length <= REGION_RULES.maxLayers,
        `${stage.id}：区域 ${region.id} 有 ${region.layers.length} 层`);
      const ids = region.layers.flatMap(layer => layer.platformIds);
      assert.equal(ids.length, region.platformIds.length, `${stage.id}：区域 ${region.id} 的台有漏标`);
      assert.equal(new Set(ids).size, ids.length, `${stage.id}：区域 ${region.id} 的台重复了`);
    }
  }
});

test('区域与层的反查和标注一致', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      const middle = (region.left + region.right) / 2;
      assert.equal(regionAt(world, middle)?.id, region.id, `${stage.id}：区域 ${region.id} 中点查不到`);
      for (const layer of region.layers) {
        const platforms = platformsInLayer(world, region.id, layer.id);
        assert.equal(platforms.length, layer.platformIds.length);
        for (const platform of platforms) {
          assert.equal(layerOf(world, platform.id)?.id, layer.id, `${stage.id}：台 ${platform.id} 的层反查不对`);
          assert.equal(platform.layerId, layer.id);
        }
      }
    }
  }
});

test('房间状态带着区域号；一镜到底走进下一段后跟着换区域', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    const state = newRoomState(world);
    assert.equal(state.regionId, world.rooms[0].regionId);
    assert.equal(isValidRoomState(state, world), true);
    if (world.rooms.length < 2) continue;
    const room = world.rooms[1];
    if (world.continuous) {
      walkIntoRoom(world, state, room);
    } else {
      const door = world.doors.find(item => item.targetRoomId === room.id);
      if (!door) continue;
      enterDoor(world, state, door);
    }
    assert.equal(state.roomId, room.id);
    assert.equal(state.regionId, room.regionId, `${stage.id}：换段后区域号没跟着换`);
    assert.equal(regionProgress(world, state).regionId, room.regionId);
  }
});

test('存档里的区域号和当前这间房对不上就作废', () => {
  const stage = MULTI_ROOM[0];
  const world = createRoomWorld(SEED, stage);
  const state = newRoomState(world);
  state.regionId = state.regionId + 1;
  assert.equal(isValidRoomState(state, world), false);
});

test('每个区域都有 2~4 层，没有只剩一层的区域', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      assert.ok(region.layers.length >= 2, `${stage.id}：区域 ${region.id} 只有 ${region.layers.length} 层`);
    }
  }
});

test('区域一层层叠高，同一区域的房间在同一层楼面', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    world.regions.forEach((region, index) => {
      assert.equal(region.floor, index * REGION_STEP, `${stage.id}：区域 ${index} 的楼面不对`);
      const offsets = new Set(region.roomIds.map(id => world.rooms[id].yOffset));
      assert.equal(offsets.size, 1, `${stage.id}：区域 ${index} 里的房间不在同一层`);
    });
  }
});

test('区域之间只往前走，门不往回指', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    for (const door of world.doors) {
      const from = world.rooms[door.roomId], to = world.rooms[door.targetRoomId];
      assert.ok(to.regionId >= from.regionId, `${stage.id}：门从区域 ${from.regionId} 退回 ${to.regionId}`);
      assert.ok(to.id > from.id, `${stage.id}：门指回前面的房间`);
    }
  }
});

test('区域之间没有回头路：跨区域捷径一张都没有', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      assert.deepEqual(region.crossRegionShortcuts, [], `${stage.id}：区域 ${region.id} 出现了跨区域回头路`);
    }
  }
});

test('每个区域都算出层间连通，连接都落在同一个区域里', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      assert.ok(region.layerLinks.length > 0, `${stage.id}：区域 ${region.id} 没有层间连接`);
      for (const link of region.layerLinks) {
        const from = world.platforms[link.from], to = world.platforms[link.to];
        assert.ok(from && to, `${stage.id}：区域 ${region.id} 的连接指向不存在的台`);
        assert.equal(from.regionId, region.id);
        assert.equal(to.regionId, region.id);
        assert.notEqual(from.layerId, to.layerId, '层间连接的两端不该在同一层');
        assert.ok(Math.abs(from.x - to.x) - (from.width + to.width) / 2 <= 3.5, '连接的两端跳不过去');
      }
    }
  }
});

test('区域之间没有回头路：跨区域捷径一张都没有', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    for (const region of world.regions) {
      assert.deepEqual(region.crossRegionShortcuts, [], `${stage.id}：区域 ${region.id} 出现了跨区域回头路`);
      for (const shortcut of region.shortcuts) {
        const from = world.platforms[shortcut.from], to = world.platforms[shortcut.to];
        assert.ok(from && to);
        assert.equal(from.regionId, region.id, '捷径只能留在同一个区域里');
        assert.equal(to.regionId, region.id);
        assert.ok(shortcut.skipped >= 12, '捷径要能省下一大段路');
      }
    }
  }
});

test('重新标一次区域结果一样', () => {
  const stage = MULTI_ROOM[0];
  const world = createRoomWorld(SEED, stage);
  const before = JSON.stringify(world.regions.map(region => [region.id, region.roomIds, region.layers.map(layer => layer.platformIds)]));
  assignRegions(world);
  const after = JSON.stringify(world.regions.map(region => [region.id, region.roomIds, region.layers.map(layer => layer.platformIds)]));
  assert.equal(after, before);
});
