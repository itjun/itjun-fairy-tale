import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { REGION_RULES, assignRegions, isRegionLayoutForward, layerOf, platformsInLayer, regionAt, regionCountFor, regionOfRoom, regionProgress } from '../shared/regions.js';
import { enterDoor, isValidRoomState, newRoomState } from '../src/game/rooms.js';

const SEED = 20261210;
const SINGLE_ROOM = PLAYABLE_WORLDS.filter(stage => stage.id === 'forest-rescue-terraces');
const MULTI_ROOM = PLAYABLE_WORLDS.filter(stage => stage.id !== 'forest-rescue-terraces');
// 现在的地形大多只有一层，阶段 1 重新生成纵向箱庭后这个数只会往下走。
const SINGLE_LAYER_BASELINE = 13;

test('区域数量按房间数算出来', () => {
  assert.equal(regionCountFor(0), 0);
  assert.equal(regionCountFor(1), 1);
  assert.equal(regionCountFor(4), 2);
  assert.equal(regionCountFor(12), 5);
  assert.equal(regionCountFor(30), REGION_RULES.max);
});

test('每个世界切成 4~6 个区域，房间连续且全部归入', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    assert.ok(world.regions.length >= REGION_RULES.min && world.regions.length <= REGION_RULES.max,
      `${stage.id}：切了 ${world.regions.length} 个区域`);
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

test('层数不超过 4 层，高度带多时并进同一层', () => {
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

test('房间状态带着区域号，进门后跟着换区域', () => {
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    const state = newRoomState(world);
    assert.equal(state.regionId, world.rooms[0].regionId);
    assert.equal(isValidRoomState(state, world), true);
    const door = world.doors.find(item => item.targetRoomId !== undefined);
    if (!door) continue;
    const room = world.rooms[door.targetRoomId];
    enterDoor(world, state, door);
    assert.equal(state.roomId, room.id);
    assert.equal(state.regionId, room.regionId, `${stage.id}：进门后区域号没跟着换`);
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

test('单层区域不增加', () => {
  let single = 0;
  for (const stage of MULTI_ROOM) {
    const world = createRoomWorld(SEED, stage);
    single += world.regions.filter(region => region.layers.length < 2).length;
  }
  assert.ok(single <= SINGLE_LAYER_BASELINE, `只有一层的区域变成 ${single} 个，比基线 ${SINGLE_LAYER_BASELINE} 还多`);
});

test('重新标一次区域结果一样', () => {
  const stage = MULTI_ROOM[0];
  const world = createRoomWorld(SEED, stage);
  const before = JSON.stringify(world.regions.map(region => [region.id, region.roomIds, region.layers.map(layer => layer.platformIds)]));
  assignRegions(world);
  const after = JSON.stringify(world.regions.map(region => [region.id, region.roomIds, region.layers.map(layer => layer.platformIds)]));
  assert.equal(after, before);
});
