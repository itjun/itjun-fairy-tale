import test from 'node:test';
import assert from 'node:assert/strict';
import { headless } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { placePaintedPlayer, syncPaintedCourse } from '../src/game/painted-course.js';
import { followRoad } from './helpers/painted-run.mjs';
import { paintedMap } from '../shared/courses/painted-map.js';
import { paintedContains } from '../shared/courses/painted-ground.js';
import { PAINTED_DETOURS, PAINTED_ROUTES } from '../shared/courses/painted-routes.js';

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

function walk(game, path, reverse = false) {
  const id = game.world.course.id;
  const player = game.players[0];
  followRoad(id, player.painted, path, (dx, dy) => {
    game.keys.clear();
    for (const code of ['KeyJ', dx && (dx > 0 ? 'KeyD' : 'KeyA'), dy && (dy > 0 ? 'KeyS' : 'KeyW')]) {
      if (code) game.keyDown({ code, preventDefault() {} });
    }
    game.elapsed += 1 / 120;
    game.tick();
  }, reverse);
  game.keys.clear();
}

function enterBranch(game, index) {
  const id = game.world.course.id;
  const path = paintedMap(id).paths.find(link => link.to === 10 + index);
  const origin = paintedMap(id).origins[path.from];
  const [[u, v]] = path.points;
  const player = game.players[0];
  placePaintedPlayer(player, { scene: path.from, u: u - origin.u, v: v - origin.v });
  // 城堡的岔路可能在琴桥对面，模拟已顶钟到达入口。
  if (id === 'castle') player.painted.bells.add(path.from);
  syncPaintedCourse(game.world, player);
  walk(game, path);
  return path;
}

function flagPainted(game, player) {
  const home = game.world.platforms[player.safe?.id ?? player.safeId];
  return home?.painted || game.world.start.painted;
}

test('藏路读档按入口段回去，不回到第一段', () => {
  for (const stage of COURSE_LEVELS) {
    const id = stage.courseWorld;
    for (const [index, door] of PAINTED_DETOURS[id].entries()) {
      let game = headless('room', stage.id);
      const player = game.players[0];
      const path = enterBranch(game, index);
      assert.equal(player.painted.scene, 10 + index, id);
      const saved = JSON.parse(JSON.stringify(game.exportState()));
      const [u, v] = [player.painted.u, player.painted.v];
      assert.equal(saved.players[0].painted.detourFrom, undefined);
      game = headless('room', stage.id);
      game.restoreState(saved);
      const resumed = game.players[0];
      assert.equal(resumed.painted.scene, 10 + index);
      assert.equal(resumed.painted.detourFrom, door.from, `${id} 藏路 ${index} 的入口`);
      assert.ok(Math.hypot(u - resumed.painted.u, v - resumed.painted.v) < 1);
      walk(game, path, true);
      assert.equal(resumed.painted.scene, door.from, `${id} 从藏路 ${index} 回到入口段`);
    }
  }
});

test('腾空和飞越悬崖记下安全陆地，落地保留脚下', () => {
  const game = headless('room', 'course-forest');
  const player = game.players[0];
  const shore = PAINTED_ROUTES.forest[0][0][1];
  placePaintedPlayer(player, { scene: 1, u: shore[0], v: shore[1] });
  player.painted.safe = { scene: 1, u: shore[0] + 4, v: shore[1] };
  player.painted.grounded = true;
  player.painted.flight = null;
  player.painted.vine = null;
  player.painted.rope = null;
  const landed = game.exportState().players[0].painted;
  assert.equal(landed.u, player.painted.u);
  assert.equal(landed.v, player.painted.v);
  assert.notEqual(landed.u, player.painted.safe.u);

  player.painted.grounded = false;
  player.painted.u = 210;
  player.painted.v = 145;
  const air = game.exportState().players[0].painted;
  assert.equal(air.scene, player.painted.safe.scene);
  assert.equal(air.u, player.painted.safe.u);
  assert.equal(air.v, player.painted.safe.v);
  assert.equal(paintedContains('forest', air.scene, air.u, air.v), true);
  assert.equal(paintedContains('forest', 1, 210, 145), false);

  player.painted.grounded = true;
  player.painted.flight = { u: 210, v: 145 };
  player.painted.u = 210;
  player.painted.v = 145;
  const crossing = game.exportState().players[0].painted;
  assert.equal(crossing.u, player.painted.safe.u);
  assert.equal(crossing.v, player.painted.safe.v);

  const next = headless('room', 'course-forest');
  next.restoreState(game.exportState());
  assert.equal(next.players[0].painted.u, player.painted.safe.u);
  assert.equal(paintedContains('forest', next.players[0].painted.scene, next.players[0].painted.u, next.players[0].painted.v), true);
});

test('坏坐标、坏钟和没有原画坐标的旧档都不会崩，人回到红旗', () => {
  const game = headless('room', 'course-castle');
  const player = game.players[0];
  player.painted.bells = new Set([2, 4]);
  const saved = JSON.parse(JSON.stringify(game.exportState()));
  assert.deepEqual(saved.players[0].painted.bells, [2, 4]);
  const resumed = headless('room', 'course-castle');
  resumed.restoreState(saved);
  assert.ok(resumed.players[0].painted.bells instanceof Set);
  assert.deepEqual([...resumed.players[0].painted.bells], [2, 4]);

  const flag = flagPainted(resumed, resumed.players[0]);
  const broken = JSON.parse(JSON.stringify(saved));
  broken.players[0].painted = { scene: 99, u: 0, v: 0, bells: { 1: true } };
  assert.doesNotThrow(() => resumed.restoreState(broken));
  assert.equal(resumed.players[0].painted.scene, flag.scene);
  assert.equal(resumed.players[0].painted.u, flag.u);
  assert.equal(resumed.players[0].painted.detourFrom, 1);

  broken.players[0].painted = { scene: 1, u: -30, v: -30, bells: 7 };
  assert.doesNotThrow(() => resumed.restoreState(broken));
  assert.equal(resumed.players[0].painted.scene, flag.scene);
  assert.ok(paintedContains('castle', resumed.players[0].painted.scene, resumed.players[0].painted.u, resumed.players[0].painted.v));

  const { run, state } = roomFixture('room', 'course-castle');
  assert.equal(state.players[0].painted, undefined);
  const storage = memory();
  writeAdventure(run, state, storage);
  const loaded = readAdventure(storage);
  assert.ok(loaded);
  assert.doesNotThrow(() => game.restoreState(loaded.state));
  assert.ok(paintedContains('castle', game.players[0].painted.scene, game.players[0].painted.u, game.players[0].painted.v));
});

test('六张图在主路和藏路的弯道上存档，读档后站在原地', () => {
  for (const stage of COURSE_LEVELS) {
    const map = paintedMap(stage.courseWorld);
    for (const road of map.paths) {
      const game = headless('room', stage.id);
      const player = game.players[0];
      const [x, y] = road.points[Math.floor(road.points.length / 2)];
      const origin = map.origins[road.from];
      const foot = { scene: road.from, pathTo: road.to, u: x - origin.u, v: y - origin.v };
      placePaintedPlayer(player, foot);
      syncPaintedCourse(game.world, player);
      const { run } = roomFixture('room', stage.id);
      const store = memory();
      writeAdventure(run, game.exportState(), store);
      const saved = readAdventure(store);
      const label = stage.id + ' → ' + road.to;
      assert.ok(saved, label);
      const next = headless('room', stage.id);
      next.restoreState(saved.state);
      const after = next.players[0];
      for (const key of Object.keys(foot)) assert.equal(after.painted[key], foot[key], label);
      assert.ok(Math.hypot(after.x - player.x, after.y - player.y) < .001, label);
    }
  }
});

test('连接路的坏坐标和错路编号退回红旗', () => {
  const game = headless('room', 'course-cave');
  const saved = game.exportState();
  const home = flagPainted(game, game.players[0]);
  for (const pathTo of [2, 9, 100]) {
    saved.players[0].painted = { scene: 1, pathTo, u: 10000, v: -99999 };
    game.restoreState(saved);
    const b = game.players[0].painted;
    assert.deepEqual([b.scene, b.u, b.v, b.pathTo], [home.scene, home.u, home.v, 0]);
  }
});

test('藏路存档的首领保留世界坐标，旧档中藏起来的首领也能读回', () => {
  const stage = COURSE_LEVELS[0];
  const id = stage.courseWorld;
  const door = PAINTED_DETOURS[id][0];
  const game = headless('room', stage.id);
  const player = game.players[0];
  enterBranch(game, 0);
  assert.equal(player.painted.scene, 10);
  const saved = JSON.parse(JSON.stringify(game.exportState()));
  const boss = saved.enemies.find((enemy, index) => game.world.enemies[index].isBoss);
  assert.ok(game.world.enemies.find(enemy => enemy.isBoss).isDormant);
  assert.ok(saved.enemies.every(enemy => Number.isFinite(enemy.y) && enemy.y !== -400));
  const { run, state: legacy } = roomFixture('room', stage.id);
  const storage = memory();
  writeAdventure(run, saved, storage);
  assert.equal(readAdventure(storage)?.state.enemies.find(e => e.id === boss.id)?.y, boss.y);
  // 旧档首领和攻击预警都使用第九幅的局部坐标，休眠时再隐藏到 y = -400。
  const home = legacy.enemies.find(e => e.isBoss);
  Object.assign(boss, { x: home.x, warningX: home.warningX, warningY: home.warningY });
  for (const enemy of saved.enemies) enemy.y = -400;
  writeAdventure(run, saved, storage);
  const loaded = readAdventure(storage);
  assert.ok(loaded, '隐藏怪不该把整份存档判掉');
  const loadedBoss = loaded.state.enemies.find((enemy, index) => game.world.enemies[index].isBoss);
  assert.ok(loadedBoss.y > -40);
  const resumed = headless('room', stage.id);
  assert.doesNotThrow(() => resumed.restoreState(loaded.state));
  assert.equal(resumed.players[0].painted.scene, 10);
  assert.equal(resumed.players[0].painted.detourFrom, door.from);
  assert.ok(paintedContains(id, 10, resumed.players[0].painted.u, resumed.players[0].painted.v));
});
