import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';

// 悬空甜品车是旧机关长图上的运输任务。一镜到底之后城堡关不再摆那辆车。
for (const stage of ['sweet-banquet', 'sweet-banquet-terraces']) {
  test(stage + '：是一条能走到终点的路，不再有悬空甜品车', () => {
    const world = createRoomWorld(42, stage);
    assert.equal(world.rooms.some(room => room.name === '悬空甜品车'), false);
    assert.equal(world.rooms.reduce((count, room) => count + (room.stops?.length || 0), 0), 0);
    assert.ok(world.platforms.some(platform => platform.isFinish));
    assert.ok(world.platforms[0].x < world.finish.x);
  });
}
