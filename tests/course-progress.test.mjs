import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { headless } from './helpers/headless-engine.mjs';

test('六张地图按角色当前路程显示进度，只有通关才显示 100%', () => {
  for (const stage of COURSE_LEVELS) {
    const game = headless('room', stage.id);
    // 使用真实的界面快照，替换测试引擎只返回生命的简版。
    delete game.snapshot;
    const player = game.players[0];
    assert.equal(game.snapshot().courseName, stage.name);
    player.painted = { scene: 1, along: 0, detourFrom: 1 };
    assert.equal(game.snapshot().coursePercent, 0);
    player.painted = { scene: 7, along: 0, detourFrom: 1 };
    assert.equal(game.snapshot().coursePercent, 75);
    player.painted = { scene: 3, along: 0, detourFrom: 1 };
    assert.equal(game.snapshot().coursePercent, 25);
    player.painted = { scene: 9, along: 1, detourFrom: 1 };
    assert.equal(game.snapshot().coursePercent, 99);
    game.isCompleted = true;
    assert.equal(game.snapshot().coursePercent, 100);
  }
});
