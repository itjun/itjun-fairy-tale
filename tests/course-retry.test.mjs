import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { COURSE_ATTACKS } from '../src/game/characters.js';
import { placePaintedPlayer } from '../src/game/painted-course.js';
import { headless, run } from './helpers/headless-engine.mjs';

const controls = [
  { direction: 0 }, { direction: 1 }, { direction: 0, held: true },
  { direction: 1, held: true }, { direction: -1, held: true },
];

function roadPoint(id) {
  const line = PAINTED_ROUTES[id][0][0];
  for (let i = 0; i < line.length - 1; i++) {
    if (line[i + 1][0] > line[i][0] + 12) {
      return { scene: 1, u: (line[i][0] + line[i + 1][0]) / 2, v: (line[i][1] + line[i + 1][1]) / 2 };
    }
  }
  return { scene: 1, u: line[0][0], v: line[0][1] };
}

function hold(game, keys) {
  game.keys.clear();
  if (keys.direction > 0) game.keys.add('KeyD');
  if (keys.direction < 0) game.keys.add('KeyA');
  if (keys.held) game.keys.add('Space');
}

function slip(game) {
  const body = game.players[0].painted;
  body.u = -80;
  body.v = -80;
  body.grounded = false;
  body.hop = 0;
  body.hopV = -1;
  body.gliding = false;
  body.vine = null;
  body.rope = null;
  body.sand = false;
  body.flight = null;
}

for (const id of ['snow', 'sky']) {
  test(id + ' 从空处掉下去，回到刚才站稳的落点，不会被送到后面的画面', () => {
    const stage = COURSE_LEVELS.find(item => item.courseWorld === id);
    const game = headless('room', stage.id);
    const home = roadPoint(id);
    placePaintedPlayer(game.players[0], home);
    game.players[0].painted.scene = 6;
    slip(game);
    game.players[0].painted.safe = { ...home };
    run(game, 0.2);
    const body = game.players[0].painted;
    assert.equal(body.scene, 1);
    assert.ok(Math.hypot(body.u - home.u, body.v - home.v) < 1);
    assert.ok(!body.gliding && !body.rope && !body.vine);
  });
}

test('飞船港落回后被小怪打中会扣血，按着的右键和跳跃不会重新开翼', () => {
  const game = headless('room', 'course-sky');
  const foe = game.world.enemies.find(enemy => !enemy.isBoss && enemy.paintedScene === 1);
  const home = { scene: foe.paintedScene, u: foe.paintedU, v: foe.paintedV };
  placePaintedPlayer(game.players[0], home);
  hold(game, { direction: 1, held: true });
  slip(game);
  game.players[0].painted.safe = { ...home };
  run(game, 0.2);
  const hp = game.survival.hp;
  run(game, 8, () => game.survival.hp < hp);
  const body = game.players[0].painted;
  assert.ok(game.survival.hp < hp);
  assert.ok(!body.gliding && !game.players[0].gliding);
  assert.equal(body.scene, home.scene);
  assert.ok(Math.hypot(body.u - home.u, body.v - home.v) < 1);
});

for (const stage of COURSE_LEVELS.slice(0, 5)) {
  test(stage.name + ' 失手后松手或保持原按键，都只回到本段起点', () => {
    const home = roadPoint(stage.courseWorld);
    for (const character of Object.keys(COURSE_ATTACKS)) {
      const game = headless('room', stage.id);
      game.players[0].character = character;
      game.survival.character = character;
      for (const keys of controls) {
        const label = [character, JSON.stringify(keys)].join(' ');
        game.survival.hp = game.survival.maxHp;
        game.survival.phase = 'alive';
        game.survival.lives = 5;
        game.isPaused = false;
        placePaintedPlayer(game.players[0], home);
        hold(game, keys);
        slip(game);
        game.players[0].painted.safe = { ...home };
        run(game, 0.25);
        const body = game.players[0].painted;
        assert.equal(body.scene, home.scene, label);
        assert.ok(Math.hypot(body.u - home.u, body.v - home.v) < 1, label);
        assert.ok(!body.gliding && !body.rope && !body.vine && !body.sand && !body.flight, label);
        const stuck = [body.u, body.v];
        game.players[0].knockTime = 0.2;
        game.players[0].knockVx = 3;
        run(game, 0.2);
        assert.deepEqual([body.u, body.v], stuck, label);
        game.keys.clear();
        run(game, 1 / 120);
        game.keys.add('KeyD');
        run(game, 0.25);
        assert.ok(Math.hypot(body.u - home.u, body.v - home.v) > 0.4, label + ' 重新按右能出发');
      }
    }
  });
}
