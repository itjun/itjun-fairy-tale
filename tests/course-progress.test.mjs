import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { headless } from './helpers/headless-engine.mjs';

test('六张地图按角色当前路程显示进度，只有通关才显示 100%', () => {
  for (const stage of COURSE_LEVELS) {
    const game = headless('room', stage.id);
    // 使用真实的界面快照，替换测试引擎只返回生命的简版。
    delete game.snapshot;
    const { start, finish } = game.world;
    const player = game.players[0];
    assert.equal(game.snapshot().courseName, stage.name);
    assert.equal(game.snapshot().coursePercent, 0);
    player.x = start.x + (finish.x - start.x) * .756;
    assert.equal(game.snapshot().coursePercent, 75);
    game.distance = Math.floor(player.x);
    player.x = start.x + (finish.x - start.x) * .256;
    assert.equal(game.snapshot().coursePercent, 25);
    player.x = finish.x + 1;
    assert.equal(game.snapshot().coursePercent, 99);
    game.isCompleted = true;
    player.x = finish.x - .6;
    assert.equal(game.snapshot().coursePercent, 100);
  }
});
