import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_MAPS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';

test('关卡不再生成热气球补给', () => {
  for (const stage of WORLD_MAPS) {
    const world = createRoomWorld(42, stage);
    const balloons = world.supplies.filter(item => item.kind === 'hotAirBalloon');
    assert.equal(balloons.length, 0, stage.id);
  }
});
