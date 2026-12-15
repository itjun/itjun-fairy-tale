import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';

// 镜子点亮的光桥留在旧的沙漠洞窟生成器里。现在从地图走进的沙漠是连续跳台，不再铺五座光桥。
for (const stage of ['desert-oasis-springs', 'desert-oasis-springs-terraces']) {
  test(stage + '：连续路上没有光桥，终点旗还在', () => {
    const world = createRoomWorld(42, stage);
    assert.equal(world.platforms.filter(platform => platform.skin === 'sunlight').length, 0);
    assert.equal(world.rooms.reduce((count, room) => count + (room.stops?.length || 0), 0), 0);
    assert.ok(world.platforms.some(platform => platform.isFinish));
  });
}
