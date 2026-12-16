import test from 'node:test';
import assert from 'node:assert/strict';
import { ATLAS_LANDMARKS } from '../shared/world-atlas.js';
import { createRoomWorld } from '../shared/room-world.js';
import { GardenEngine } from '../src/game/engine.js';
import { tickBells } from '../src/game/course-actions.js';
import { createPlayer } from '../src/game/physics.js';
import { newAdventure } from '../src/game/adventure.js';
import { newSurvival } from '../src/game/characters.js';
import { isCrowding } from '../shared/room-terrain.js';
import { newRoomState, isValidRoomState } from '../src/game/rooms.js';
import { pathExists } from './helpers/reach.js';
import { openStore } from '../server/store.mjs';
import { ADVENTURE_GENERATION_VERSION } from '../shared/adventure-catalog.js';
import {
  COURSE_WORLDS, COURSE_LEVELS, LANDMARK_COURSE, courseForLandmark, findCourse, findRetiredCourse, nextCourseStage, isLastCourseStage,
} from '../shared/courses/catalog.js';
import { courseContinuePoint } from '../shared/courses/build-course.js';
import { findLevel } from '../shared/levels.js';

function fixedCopy(world) {
  const copy = structuredClone(world);
  for (const platform of copy.platforms) if (platform.isMoving) platform.isEnabled = false;
  return copy;
}

test('六个世界各一张地图，地标都能进到其中一个世界', () => {
  assert.equal(COURSE_WORLDS.length, 6);
  assert.equal(COURSE_LEVELS.length, 6);
  assert.equal(new Set(COURSE_LEVELS.map(stage => stage.id)).size, 6);
  assert.deepEqual(COURSE_LEVELS.map(stage => stage.id), ['course-forest', 'course-cave', 'course-mushroom', 'course-snow', 'course-sky', 'course-castle']);
  for (const landmark of ATLAS_LANDMARKS) {
    const course = courseForLandmark(landmark.id);
    assert.equal(course.id, LANDMARK_COURSE[landmark.id]);
    assert.equal(course.levels.length, 1);
  }
  assert.equal(nextCourseStage(COURSE_LEVELS[0]).id, 'course-cave');
  assert.equal(nextCourseStage(COURSE_LEVELS.at(-1)).id, COURSE_LEVELS[0].id);
  assert.equal(isLastCourseStage(COURSE_LEVELS.at(-1)), true);
  assert.equal(isLastCourseStage(COURSE_LEVELS[0]), false);
  assert.equal(findCourse('course-mushroom-2'), null);
  assert.equal(findRetiredCourse('course-mushroom-2').name, '蘑菇王国');
  assert.equal(findLevel('course-mushroom-2').structure, 'retired');
  assert.equal(findLevel('course-mushroom').id, 'course-mushroom');
});

test('每一张地图是一整条固定跳台，小红旗沿路记下，终点和藏路都跳得到', () => {
  const seen = new Set();
  for (const stage of COURSE_LEVELS) {
    const world = createRoomWorld(7, stage);
    assert.equal(findCourse(stage.id).id, stage.id);
    assert.equal(world.route, 'course');
    assert.equal(world.continuous, true);
    assert.equal(world.doors.length, 0);
    assert.equal(world.bossArenas.length, 1);
    const [arena] = world.bossArenas;
    const boss = world.enemies[arena.bossId - 1];
    assert.ok(boss.isBoss && boss.isDormant && boss.isWorldBoss);
    assert.equal(world.enemies.filter(e => e.isBoss).length, 1);
    assert.equal(new Set(boss.patterns).size, 2);
    assert.equal(arena.exitId, world.finish.id);
    assert.ok(world.platforms.some(p => p.isBossCheckpoint && p.isCheckpoint && p.x < arena.left));
    assert.equal(world.rooms.length, 1);
    assert.equal(world.version, ADVENTURE_GENERATION_VERSION);
    assert.ok(world.course.hint.includes(stage.name));
    assert.ok(world.course.hint.includes('小红旗'));
    assert.ok(world.platforms.some(platform => platform.isFinish));
    assert.ok(world.treasures.some(item => item.kind !== 'rainbow'), `${stage.id} 主路上要有一颗星星`);
    const span = world.finish.x - world.start.x;
    assert.ok(span >= 400, `${stage.id} 只有 ${span.toFixed(0)} 长，一张世界地图太短`);
    const flags = world.platforms.filter(platform => platform.isCheckpoint && !platform.isFinish && !platform.isMoving);
    assert.ok(flags.length >= 4, `${stage.id} 小红旗只有 ${flags.length} 面`);
    assert.equal(flags[0].id, world.start.id);
    for (let i = 1; i < flags.length; i++) assert.ok(flags[i].isBossCheckpoint || flags[i].x - flags[i - 1].x >= 70, `${stage.id} 红旗太密`);
    const mid = flags[2];
    assert.deepEqual(courseContinuePoint(world, mid.id), { platformId: mid.id, offsetX: 0 });
    assert.equal(courseContinuePoint(world, world.finish.id).platformId, world.start.id);
    assert.equal(courseContinuePoint(world, 99999).platformId, world.start.id);
    const signature = world.platforms.map(platform => `${platform.x.toFixed(1)},${platform.y.toFixed(1)}`).join(';');
    assert.equal(seen.has(signature), false, `${stage.id} 的路不能和别的关一样`);
    seen.add(signature);
    for (let i = 0; i < world.platforms.length; i++) for (let j = i + 1; j < world.platforms.length; j++) {
      assert.equal(isCrowding(world.platforms[i], world.platforms[j]), false, `${stage.id} 平台 ${i} 和 ${j} 挤在一起`);
    }
    const room = world.rooms[0];
    const copy = fixedCopy(world);
    const start = copy.platforms[room.startId];
    const finish = copy.platforms.find(platform => platform.isFinish);
    assert.ok(!pathExists(copy, room, start, finish), stage.id + ' 不能靠普通二段跳通关');
    // 先验证每一面鼓能走到，顶钟后再检查新铺出的路。
    for (const bell of copy.course.bells ?? []) {
      assert.ok(pathExists(copy, copy.rooms[0], start, bell.drum));
      assert.ok(!pathExists(copy, room, bell.drum, finish));
      tickBells(copy.course.bells, 1, { struckDrum: bell.drum, x: bell.x, y: bell.y - 1, vy: 5 });
      tickBells(copy.course.bells, 2);
    }
    if (copy.course.bells) assert.ok(pathExists(copy, room, start, finish));
    for (const hidden of copy.platforms.filter(platform => platform.isSecret)) {
      const approach = copy.mainPath.map(id => copy.platforms[id]).filter(t => Math.abs(t.x - hidden.x) < 12);
      assert.ok(approach.some(t => pathExists(copy, room, t, hidden)), `${stage.id} 的藏路跳不上去`);
    }
    assert.equal(isValidRoomState(newRoomState(world), world), true, stage.id);
  }
});

test('血条空了回到最近一面小红旗，不是倒下的地方', () => {
  const stage = COURSE_LEVELS.find(item => item.id === 'course-mushroom');
  const world = createRoomWorld(7, stage);
  const flag = world.platforms.filter(platform => platform.isCheckpoint && !platform.isFinish)[3];
  const player = createPlayer(flag);
  player.x = flag.x + 30;
  player.y = flag.y - 12;
  const game = Object.assign(Object.create(GardenEngine.prototype), {
    world, platforms: world.platforms, stage, levelKey: `${stage.id}:7`,
    players: [player], survival: newSurvival('sister'), adventure: newAdventure(7, 1),
    difficulty: { isFallFree: false, damage: 1 }, roomState: newRoomState(world),
    damageNumbers: [], damageSequence: 0, elapsed: 1, checkpointId: flag.id,
    keys: new Set(), touch: new Set(), jumps: [false],
    callbacks: { onSound() {}, onLifeChange() {} },
    publish() {},
    snapshot() { return { survival: this.survival }; },
  });
  game.hurt(false, 100);
  assert.equal(game.survival.phase, 'fallen');
  assert.equal(game.survival.lives, 4);
  assert.equal(game.revival.platformId, flag.id);
  assert.equal(game.revival.offsetX, 0);
});

test('传统关卡的成绩可以记下来', () => {
  const store = openStore(':memory:');
  try {
    const stage = COURSE_LEVELS[0];
    const saved = store.save({
      id: '12121212-1212-4121-8121-121212121212', levelId: stage.id, startedAt: new Date().toISOString(),
      players: 1, seed: 7, scoringVersion: 3, generationVersion: ADVENTURE_GENERATION_VERSION,
      flowers: 0, collectedIds: [], defeatedIds: [], platform: 0, seconds: 4, revision: 1, status: 'playing',
    });
    assert.equal(saved.levelId, stage.id);
    assert.equal(saved.generationVersion, ADVENTURE_GENERATION_VERSION);
    store.importRuns([{
      id: '13131313-1313-4131-8131-131313131313', levelId: 'course-mushroom-2', startedAt: '2026-12-14T02:00:00.000Z',
      players: 1, seed: 7, scoringVersion: 3, generationVersion: 19,
      flowers: 2, collectedIds: [1, 2], defeatedIds: [], platform: 0, seconds: 11, revision: 1, status: 'completed', score: 110,
    }]);
    const kept = store.report({ from: '2026-01-01', until: '2027-01-01' }).records.find(row => row.levelId === 'course-mushroom-2');
    assert.equal(kept.score, 110);
    assert.throws(() => store.save({ ...kept, id: '14141414-1414-4141-8141-141414141414', revision: 2 }), /停用/);
  } finally { store.close(); }
});
