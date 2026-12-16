import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera } from 'three';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { COURSE_ATTACKS } from '../src/game/characters.js';
import { createPlayer, platformY, stepPlayer } from '../src/game/physics.js';
import { headless, run } from './helpers/headless-engine.mjs';

const controls = [
  { direction: 0 }, { direction: 1 }, { direction: 0, held: true },
  { direction: 1, held: true }, { direction: -1, held: true },
];

// 从碰到接应区的前一帧开始。重试时不再发跳跃事件，只保留原来按着的键。
function fall(w, character, safe, x, y) {
  const p = Object.assign(createPlayer(safe), {
    character, isCourse: true, x, y: y + .02, vy: -5, ground: null, isGrounded: false, coyote: 0,
  });
  let frame = 0;
  function play(seconds, keys) {
    for (let i = 0; i < seconds * 120; i++) {
      const input = { ...keys, jump: keys.jump && i === 0, course: w.course, elapsed: ++frame / 120 };
      const result = stepPlayer(p, input, w.platforms, 1/120, { minY: w.minY, isFiniteLife: true });
      assert.ok(!result.isRescued, '不应掉出地图');
    }
  }
  return { p, play };
}

for (const [id, surface] of [['snow', 'snow'], ['sky', 'cloud']]) {
  test(id + ' 从中转台下方掉到后半段，不会被送上没站过的中转台', () => {
    const w = buildCourseWorld(1, COURSE_LEVELS.find(s => s.courseWorld === id));
    const second = w.course.basins.find(b => b.retry.surface === surface);
    const first = w.course.basins.find(b => b.right === second.left);
    const safe = w.platforms.find(t => Math.abs(t.x-first.retry.x) < t.width/2);
    const { p, play } = fall(w, 'little', safe, second.left + 2, second.bottom);
    play(3, { direction: 0 });
    assert.equal(p.ground.id, safe.id);
  });
}

test('飞船港落回后被小怪打中会扣血，按着的右键和跳跃不会重新开翼', () => {
  const game = headless('room', 'course-sky');
  game.camera = new OrthographicCamera();
  game.renderer = { setSize() {} };
  game.host = { clientWidth: 1280, clientHeight: 800 };
  game.resize();
  const p = game.players[0], port = game.world.course.basins.at(-1);
  const bank = game.platforms.find(t => Math.abs(t.x-port.retry.x) < t.width/2);
  Object.assign(p, createPlayer(bank), { x: port.right-4, y: port.bottom+.02, vy: -5,
    isGrounded: false, ground: null, coyote: 0, protection: 2 });
  game.keys.add('KeyD');
  game.keys.add('Space');
  const hp = game.survival.hp;
  run(game, 9, () => {
    game.snapCamera();
    return game.survival.hp < hp;
  });
  assert.ok(game.survival.hp < hp);
  run(game, 2);
  assert.equal(p.ground?.id, bank.id);
  assert.ok(!p.gliding && Math.abs(p.x-port.retry.x) < .01);
});

for (const stage of COURSE_LEVELS.slice(0, 5)) {
  test(stage.name + ' 失手后松手或保持原按键，都只回到本段起点', () => {
    const w = buildCourseWorld(1, stage);
    const c = w.course;
    // 从两股风之间掉落，避开仍可正常借力的上升风柱。
    const spots = c.basins.map(b => ({ x: b.left + (b.right-b.left)*.72, y: b.bottom, target: b.retry }));
    for (const wind of c.returns ?? []) {
      spots.push({ x: wind.x + wind.width/2 - 1, y: wind.y, target: { x: wind.x, y: wind.y + 2 } });
    }
    for (const river of c.rivers ?? []) {
      if (river.inArena) continue;
      for (const bank of river.sand) spots.push({ x: bank.x + bank.width/2 + 1, y: river.y, bank });
    }
    assert.ok(spots.length);
    for (const { x, y, target, bank } of spots) {
      const safe = bank ? w.platforms[bank.id-1] : w.platforms.find(t =>
        Math.abs(t.x-target.x) < t.width/2 && Math.abs(platformY(t,target.x)-target.y) < .1);
      for (const character of Object.keys(COURSE_ATTACKS)) for (const keys of controls) {
        const { p, play } = fall(w, character, safe, x, y);
        const label = [character, x, JSON.stringify(keys)].join(' ');
        play(3, keys);
        const position = [p.x, p.y];
        p.knockTime = .2;
        p.knockVx = 3;
        play(4, keys);
        assert.deepEqual([p.x, p.y], position, label);
        assert.ok(!p.arc && !p.gliding && !p.rope && !p.vine && !p.sand && !p.flight, label);
        if (bank) {
          assert.equal(p.stream, bank, label);
          assert.ok(Math.abs(p.x - (bank.x - bank.width/2)) < 1);
        } else {
          assert.equal(p.ground, safe, label);
          assert.ok(Math.abs(p.x - target.x) < .25, label);
        }
        play(1/120, { direction: 0 });
        play(.1, { direction: 1 });
        assert.ok(p.x > position[0], label + ' 重新按右能出发');
      }
    }
  });
}
