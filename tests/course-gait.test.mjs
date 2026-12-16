import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/game/characters.js';
import { COURSE_PLAYER_SCALE } from '../src/game/course-play.js';
import { gaitPose, movementFrame, swingArms } from '../src/game/family-gait.js';
import { skeleton, familyIndex } from '../src/game/family-motion.js';
import { createPlayer, stepPlayer } from '../src/game/physics.js';
import { headless, run } from './helpers/headless-engine.mjs';

for (const [id, character] of Object.entries(CHARACTERS)) {
  const size = character.height * COURSE_PLAYER_SCALE;
  test(character.name + ' 左右走完整一轮，支撑脚交替，手脚反向摆动，松键收脚', () => {
    for (const direction of [-1, 1]) {
      const game = headless('room', 'course-forest');
      const p = game.players[0];
      p.character = game.survival.character = id;
      game.keys.add(direction === -1 ? 'KeyA' : 'KeyD');
      const frames = new Map();
      for (let i = 0; i < 48; i++) {
        run(game, 1 / 120);
        const motion = movementFrame(p, size, 'forest', false);
        assert.equal(motion.direction, direction);
        const gait = gaitPose(motion, direction);
        const pose = skeleton(0, familyIndex[id]);
        swingArms(pose, gait);
        assert.equal(Math.min(...gait.feet.map(foot => foot[1])), 0);
        frames.set(motion.frame, { ...gait, hand: pose.hand[0] });
      }
      assert.equal(frames.size, 8);
      assert.ok(frames.get(2).feet[0][1] > 0 && frames.get(6).feet[1][1] > 0);
      assert.ok(frames.get(0).feet[1][0] > frames.get(4).feet[1][0]);
      assert.ok(frames.get(0).hand < frames.get(4).hand);
      game.keys.clear();
      run(game, 1 / 120);
      assert.equal(movementFrame(p, size, 'forest', false), null);
    }
  });
}

test('直跳和左右斜跳都先收腿再伸腿，镜像朝向跟随实际水平运动', () => {
  for (const direction of [0, -1, 1]) {
    const game = headless('room', 'course-forest');
    const p = game.players[0];
    game.jumps[0] = true;
    if (direction) game.keys.add(direction === 1 ? 'KeyD' : 'KeyA');
    run(game, .15);
    const up = movementFrame(p, 3, 'forest', false);
    run(game, .6);
    const down = movementFrame(p, 3, 'forest', false);
    assert.equal(up.direction, direction);
    assert.equal(down.direction, direction);
    const rise = gaitPose(up, p.facing), fall = gaitPose(down, p.facing);
    assert.ok(rise.feet.every((foot, i) => foot[1] > fall.feet[i][1]));
    assert.equal(rise.lean === 0, direction === 0);
    assert.equal(fall.lean === 0, direction === 0);
  }
});

test('顶住边界、平台带动和击退不走步，减少动态效果时保持同一迈步姿势', () => {
  const platform = { x: 0, y: 0, width: 10, isMoving: true, deltaX: .02 };
  const p = createPlayer(platform);
  const step = (direction, maxX) => stepPlayer(p, { direction, course: { id: 'forest' } }, [platform], 1 / 120, { maxX });
  step(0);
  assert.equal(p.walkDistance, 0);
  step(1, p.x + platform.deltaX);
  assert.equal(movementFrame(p, 3, 'forest', false), null);
  step(1);
  const first = movementFrame(p, 3, 'forest', true);
  for (let i = 0; i < 12; i++) step(1);
  assert.deepEqual(movementFrame(p, 3, 'forest', true), first);
  p.knockTime = .2;
  p.knockVx = -4;
  step(1);
  assert.equal(movementFrame(p, 3, 'forest', false), null);
});

test('滑雪和各世界借力动作不套用普通步态', () => {
  const p = { vx: 6, vy: -1, walkDistance: 2 };
  assert.equal(movementFrame({ ...p, isGrounded: true }, 3, 'snow', false), null);
  for (const action of ['gliding', 'vine', 'flight', 'sand', 'stream', 'rope', 'grip']) {
    assert.equal(movementFrame({ ...p, [action]: true }, 3, 'forest', false), null);
  }
});
