import test from 'node:test';
import assert from 'node:assert/strict';
import { headless, run } from './helpers/headless-engine.mjs';
import { RULES } from '../src/game/physics.js';
import { CHARACTERS, COURSE_ATTACKS } from '../src/game/characters.js';
import { paintedContains, paintedMarks } from '../shared/courses/painted-ground.js';
import { paintedMap } from '../shared/courses/painted-map.js';
import { paintWorld, placePaintedPlayer } from '../src/game/painted-course.js';
import { PAINTED_DETOURS, PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';

function open(id) {
  const game = headless('room', id);
  const player = game.players[0];
  player.isCourse = true;
  return { game, player };
}

function press(game, code) {
  game.keyDown({ code, preventDefault() {}, repeat: false });
}

function assertOnRoad(stage, player) {
  const body = player.painted;
  assert.equal(body.grounded, true, stage.id);
  assert.equal(body.hop, 0, stage.id);
  assert.equal(player.z, 0, stage.id);
  assert.equal(player.vz, 0, stage.id);
  assert.equal(player.isGrounded, true, stage.id);
  assert.equal(paintedContains(stage.courseWorld, body.scene, body.u, body.v), true, stage.id);
  const foot = paintWorld(stage.courseWorld, body.scene, body.u, body.v, 0);
  assert.ok(Math.abs(player.x - foot.x) < 1e-9, stage.id);
  assert.ok(Math.abs(player.y - foot.y) < 1e-9, stage.id);
}

test('六张图 W、S 沿画面上下走且不跳，斜向和超量输入把速度收成一步', () => {
  for (const stage of COURSE_LEVELS) {
    for (const code of ['KeyW', 'KeyS']) {
      const { game, player } = open(stage.id);
      const before = { u: player.painted.u, v: player.painted.v };
      press(game, code);
      run(game, 0.35);
      const moved = Math.hypot(player.painted.u - before.u, player.painted.v - before.v);
      assert.ok(moved > 8, `${stage.id} ${code} 几乎没动 ${moved}`);
      if (code === 'KeyW') assert.ok(player.painted.v < before.v - 4, stage.id + ' 向上没有往画面上方走');
      if (code === 'KeyS') assert.ok(player.painted.v > before.v + 4, stage.id + ' 向下没有往画面下方走');
      assert.equal(game.jumps[0], false);
      assert.equal(player.painted.scene < 10, true);
      assertOnRoad(stage, player);
    }
    const { game, player } = open(stage.id);
    press(game, 'KeyW');
    press(game, 'KeyD');
    run(game, 1 / 120);
    const body = player.painted;
    const step = RULES.speed / Math.SQRT2;
    assert.ok(Math.abs(body.vx - step) < 1e-9, stage.id);
    assert.ok(Math.abs(body.vy - step) < 1e-9, stage.id);
    assert.ok(Math.abs(Math.hypot(body.vx, body.vy) - RULES.speed) < 1e-9, stage.id);
    assert.equal(player.vx, body.vx);
    assert.equal(player.vy, 0);
    assert.equal(player.vz, 0);
    assertOnRoad(stage, player);
  }
  const { game, player } = open('course-forest');
  game.gamepadDirection = 2;
  game.gamepadVertical = -2;
  run(game, 1 / 120);
  assert.ok(Math.abs(Math.hypot(player.painted.vx, player.painted.vy) - RULES.speed) < 1e-9);
  assert.ok(player.painted.vx > 0 && player.painted.vy < 0);
  assert.ok(Math.abs(Math.abs(player.painted.vx) - Math.abs(player.painted.vy)) < 1e-9);
  game.keys.clear();
  game.gamepadDirection = -1.5;
  game.gamepadVertical = 0.5;
  run(game, 1 / 120);
  assert.ok(Math.abs(Math.hypot(player.painted.vx, player.painted.vy) - RULES.speed) < 1e-9);
  assert.ok(player.painted.vx < 0);
  game.gamepadDirection = 0.4;
  game.gamepadVertical = 0.3;
  run(game, 1 / 120);
  assert.ok(Math.abs(player.painted.vx - 0.4 * RULES.speed) < 1e-9);
  assert.ok(Math.abs(player.painted.vy - 0.3 * RULES.speed) < 1e-9);
  assert.ok(Math.hypot(player.painted.vx, player.painted.vy) < RULES.speed - 1);
});

test('手柄纵轴和触屏上下只在路面上移动，下不触发跳跃', () => {
  const { game, player } = open('course-forest');
  const z0 = player.z;
  game.setGamepadInput({ direction: 0, vertical: 1, actions: new Set() });
  const up = player.painted.v;
  run(game, 0.25);
  assert.ok(player.painted.v < up - 8);
  assert.equal(game.jumps[0], false);
  assert.equal(player.painted.grounded, true);
  assert.equal(player.z, z0);
  game.setGamepadInput({ direction: 0, vertical: 0, actions: new Set(['down']) });
  const down = player.painted.v;
  run(game, 0.2);
  assert.ok(player.painted.v > down + 6);
  assert.equal(game.jumps[0], false);
  assert.equal(player.painted.grounded, true);
  assert.equal(paintedContains('forest', player.painted.scene, player.painted.u, player.painted.v), true);

  game.releaseGamepad();
  game.setTouch('up', true);
  const touchUp = player.painted.v;
  run(game, 0.2);
  assert.ok(player.painted.v < touchUp - 6);
  assert.equal(game.jumps[0], false);
  game.setTouch('up', false);
  game.setTouch('drop', true);
  const touchDown = player.painted.v;
  run(game, 0.2);
  assert.ok(player.painted.v > touchDown + 6);
  assert.equal(game.jumps[0], false);
  assert.equal(player.painted.grounded, true);
  assert.equal(player.z, 0);

  game.setTouch('drop', false);
  game.setTouch('jump', true);
  run(game, 1 / 120);
  assert.equal(player.painted.grounded, false);
  assert.ok(player.painted.hop > 0);
  game.setTouch('jump', false);
  for (let frame = 0; frame < 160 && !player.painted.grounded; frame++) run(game, 1 / 120);
  assert.equal(player.painted.grounded, true);

  game.setGamepadInput({ direction: 0, vertical: 0, actions: new Set(['confirm']) });
  assert.equal(game.jumps[0], true);
  run(game, 1 / 120);
  assert.equal(player.painted.grounded, false);
  const mul = COURSE_ATTACKS[player.character].jump / 100;
  assert.ok(Math.abs(player.painted.hopV - (RULES.jump * mul - RULES.gravity / 120)) < 1e-9);
});

test('六张主路都要往画面上下走，藏路是另一幅，站在主路上踩不到', () => {
  for (const stage of COURSE_LEVELS) {
    const id = stage.courseWorld;
    let minU = 400;
    let maxU = 0;
    let minV = 225;
    let maxV = 0;
    for (const scene of PAINTED_ROUTES[id].slice(0, 8)) {
      for (const line of scene) {
        for (const [u, v] of line) {
          minU = Math.min(minU, u);
          maxU = Math.max(maxU, u);
          minV = Math.min(minV, v);
          maxV = Math.max(maxV, v);
        }
      }
    }
    assert.ok(maxU - minU > 100, stage.id + ' 主路没有左右展开');
    assert.ok(maxV - minV > 80, stage.id + ' 主路没有前后纵深');
    assert.equal(PAINTED_DETOURS[id].length, 3);
    for (const [index, door] of PAINTED_DETOURS[id].entries()) {
      const marks = paintedMarks(id, door.from).filter(item => item.kind === 'door');
      assert.equal(marks.length >= 1, true, stage.id + ' 藏路没有落在主路上的入口');
      for (const mark of marks) assert.equal(paintedContains(id, door.from, mark.u, mark.v), true, stage.id);
      const secret = PAINTED_ROUTES[id][9 + index][0];
      const spot = secret[Math.min(1, secret.length - 1)];
      assert.equal(paintedContains(id, 10 + index, spot[0], spot[1]), true, stage.id);
      assert.notEqual(door.from, 10 + index);
    }
    const { game, player } = open(stage.id);
    assert.ok(player.painted.scene < 10);
    assert.equal(player.z, 0);
    player.z = 4;
    press(game, 'KeyW');
    run(game, 0.3);
    assert.ok(player.painted.scene < 10, stage.id + ' 只改变深度不该走进藏路');
    assert.equal(player.z, 0);
    assertOnRoad(stage, player);
  }
});

test('四人的起跳和二段跳按各自加成，世界坐标跟原画落点走', () => {
  const peaks = {};
  for (const id of Object.keys(CHARACTERS)) {
    const { game, player } = open('course-forest');
    game.survival.character = id;
    player.character = id;
    placePaintedPlayer(player, game.world.start.painted);
    const mul = COURSE_ATTACKS[id].jump / 100;
    const launch = RULES.jump * mul - RULES.gravity / 120;
    game.jumps[0] = true;
    run(game, 1 / 120);
    assert.equal(player.painted.grounded, false, id);
    assert.equal(player.painted.airUsed, false, id);
    assert.ok(Math.abs(player.painted.hopV - launch) < 1e-9, id);
    let peak = player.painted.hop;
    for (let frame = 0; frame < 200 && !player.painted.grounded; frame++) {
      run(game, 1 / 120);
      peak = Math.max(peak, player.painted.hop);
      const spot = paintWorld('forest', player.painted.scene, player.painted.u, player.painted.v, Math.max(0, player.painted.hop));
      assert.ok(Math.abs(player.x - spot.x) < 1e-9, id);
      assert.ok(Math.abs(player.y - spot.y) < 1e-9, id);
      assert.equal(player.z, 0);
    }
    const expected = (RULES.jump * mul) ** 2 / (2 * RULES.gravity);
    assert.ok(Math.abs(peak - expected) < 0.08, `${id} 跳高 ${peak}，期望约 ${expected}`);
    peaks[id] = peak;
    assert.equal(player.painted.grounded, true, id);
    assertOnRoad({ id: 'course-forest', courseWorld: 'forest' }, player);

    placePaintedPlayer(player, game.world.start.painted);
    game.jumps[0] = true;
    run(game, 0.2);
    assert.equal(player.painted.grounded, false, id);
    game.jumps[0] = true;
    run(game, 1 / 120);
    assert.equal(player.painted.airUsed, true, id);
    assert.ok(Math.abs(player.painted.hopV - launch) < 1e-9, id + ' 二段跳');
    const spent = player.painted.hopV;
    game.jumps[0] = true;
    run(game, 1 / 120);
    assert.ok(player.painted.hopV < spent, id + ' 第三次跳不该再刷新');
  }
  assert.ok(peaks.dad < peaks.mom && peaks.mom < peaks.sister && peaks.sister < peaks.little);
});

test('存档记下原画落点，腾空记安全点，没有原画坐标时回到红旗', () => {
  const { game, player } = open('course-cave');
  press(game, 'KeyD');
  run(game, 0.3);
  game.keys.delete('KeyD');
  assertOnRoad({ id: 'course-cave', courseWorld: 'cave' }, player);
  const landed = game.exportState();
  const foot = landed.players[0].painted;
  assert.equal(foot.scene, player.painted.scene);
  assert.equal(foot.u, player.painted.u);
  assert.equal(foot.v, player.painted.v);
  assert.equal(foot.pathTo, undefined);
  landed.players[0].safeZ = 99;
  const next = open('course-cave');
  next.game.restoreState(landed);
  assert.equal(next.player.painted.u, foot.u);
  assert.equal(next.player.painted.v, foot.v);
  assert.equal(next.player.painted.scene, foot.scene);
  assert.equal(next.player.z, 0);
  assert.equal(paintedContains('cave', foot.scene, next.player.painted.u, next.player.painted.v), true);

  press(game, 'KeyD');
  run(game, 0.15);
  press(game, 'Space');
  game.keys.delete('Space');
  run(game, 0.12);
  assert.equal(player.painted.grounded, false);
  assert.ok(Math.abs(player.painted.u - player.painted.safe.u) > 2);
  const air = game.exportState();
  assert.equal(air.players[0].painted.u, player.painted.safe.u);
  assert.equal(air.players[0].painted.v, player.painted.safe.v);
  assert.equal(paintedContains('cave', air.players[0].painted.scene, air.players[0].painted.u, air.players[0].painted.v), true);
  next.game.restoreState(air);
  assert.equal(next.player.painted.u, player.painted.safe.u);
  assert.equal(next.player.painted.grounded, true);
  assert.equal(next.player.z, 0);

  const home = game.platforms[landed.players[0].safeId];
  delete landed.players[0].painted;
  delete landed.players[0].safeZ;
  next.game.restoreState(landed);
  assert.equal(next.player.painted.scene, home.painted.scene);
  assert.equal(next.player.painted.u, home.painted.u);
  assert.equal(next.player.painted.v, home.painted.v);
  assert.equal(next.player.z, 0);
  assert.equal(next.player.painted.u === foot.u && next.player.painted.v === foot.v, false);
  assert.equal(paintedContains('cave', next.player.painted.scene, next.player.painted.u, next.player.painted.v), true);
});

test('连接路上的落点连同 pathTo 一起保存，画外坐标也能读回来', () => {
  const { game, player } = open('course-cave');
  const [u, v] = paintedMap('cave').paths.find(path => path.to === 2).points[2];
  assert.ok(u > 400 || v > 225);
  player.painted.pathTo = 2;
  player.painted.scene = 1;
  player.painted.u = u;
  player.painted.v = v;
  player.painted.grounded = true;
  player.painted.safe = { scene: 1, u, v, pathTo: 2 };
  const saved = game.exportState();
  assert.equal(saved.players[0].painted.pathTo, 2);
  assert.equal(saved.players[0].painted.u, u);
  const next = open('course-cave');
  next.game.restoreState(saved);
  assert.equal(next.player.painted.pathTo, 2);
  assert.equal(next.player.painted.scene, 1);
  assert.equal(next.player.painted.u, u);
  assert.equal(next.player.painted.v, v);
  const foot = paintWorld('cave', 1, u, v);
  assert.ok(Math.abs(next.player.x - foot.x) < 1e-6);
  assert.ok(Math.abs(next.player.y - foot.y) < 1e-6);
});

test('走到另一幅时怪和宝物留在世界坐标，不清空', () => {
  const { game, player } = open('course-cave');
  const enemy = game.world.enemies.find(item => !item.isBoss && item.paintedScene && item.paintedScene !== player.painted.scene);
  const elapsed = enemy.elapsed || 0;
  const home = paintWorld('cave', enemy.paintedScene, enemy.paintedU, enemy.paintedV);
  assert.ok(Math.abs(enemy.x - home.x) < 1e-6);
  assert.notEqual(enemy.y, -400);
  const scene = player.painted.scene === 1 ? 2 : 1;
  placePaintedPlayer(player, { scene, u: 200, v: 110 });
  run(game, 1 / 120);
  assert.equal(player.painted.scene, scene);
  assert.ok(Math.abs(enemy.x - home.x) < 1e-6);
  assert.ok(Math.abs(enemy.y - home.y) < 1e-6);
  assert.ok(enemy.elapsed >= elapsed);
  const piece = [...game.world.supplies, ...game.world.treasures].find(item => item.painted && item.painted.scene !== player.painted.scene);
  const spot = paintWorld('cave', piece.painted.scene, piece.painted.u, piece.painted.v);
  assert.ok(Math.abs(piece.x - spot.x) < 1e-6);
  assert.notEqual(piece.y, -400);
});
