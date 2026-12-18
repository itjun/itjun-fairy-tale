import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { paintedContains } from '../shared/courses/painted-ground.js';
import { placePaintedPlayer } from '../src/game/painted-course.js';
import { headless } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';

const frame = 1 / 120;
const profiles = {
  forest: [2,-4,-12,-3,4,-3,-8,5],
  cave: [-3,-9,-17,-19,-6,3,-10,-2],
  mushroom: [2,10,1,-5,6,14,-1,5],
  snow: [-4,-12,-9,-5,-16,-12,-21,-10],
  sky: [2,15,9,3,7,18,11,5],
  castle: [3,9,13,6,1,12,17,4],
};

function roundTrip(record, state) {
  const store = new Map();
  const storage = { getItem: k => store.get(k), removeItem: k => store.delete(k), setItem: (k,v) => store.set(k,v) };
  writeAdventure(record, state, storage);
  return readAdventure(storage)?.state;
}

function press(game, code) {
  game.keyDown({ code, preventDefault() {} });
}

function release(game, code) {
  game.keys.delete(code);
  game.heldKeys.delete(code);
}

function tick(game) {
  game.elapsed += frame;
  game.tick();
}

function steer(game, u, v) {
  const body = game.players[0].painted;
  for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) if (game.keys.has(code)) release(game, code);
  const dx = u - body.u;
  const dy = v - body.v;
  if (dx > 1.5) press(game, 'KeyD');
  else if (dx < -1.5) press(game, 'KeyA');
  if (dy < -1.5) press(game, 'KeyW');
  else if (dy > 1.5) press(game, 'KeyS');
}

function boot(id, scene, u, v) {
  const game = headless('room', 'course-' + id);
  placePaintedPlayer(game.players[0], { scene, u, v }, game.players[0].safe);
  return game;
}

test('设计稿的 48 个地标都在通关主路上，画片也落在这八个高度', () => {
  for (const stage of COURSE_LEVELS) {
    const world = buildCourseWorld(1, stage);
    const stops = world.course.landmarks.map(m => world.platforms[m.platformId]);
    assert.deepEqual(stops.map(p => p.y), profiles[stage.courseWorld]);
    const secretStops = {
      forest: [2,4,7], cave: [2,5,7], mushroom: [2,4,6],
      snow: [2,4,7], sky: [2,4,6], castle: [2,5,7],
    };
    const hidden = world.platforms.filter(p => p.isSecret);
    assert.deepEqual(hidden.map(p => stops.findIndex(end => p.x <= end.x + end.width/2) + 1), secretStops[stage.courseWorld]);
    const pieces = world.supplies.filter(s => s.kind === 'piece').slice(0,8);
    for (const [i, p] of stops.entries()) {
      assert.ok(world.mainPath.includes(p.id) && !p.isSecret && !p.inArena);
      assert.ok(!i || p.x > stops[i-1].x);
      assert.equal(pieces[i].platformId, p.id);
    }
    assert.ok(world.treasures.every((t,i) => t.id === i+1));
    assert.equal(world.treasures.filter(t => t.kind === 'rainbow').length, 3);
  }
});

test('走到藤边起跳会抓住，荡到前面再跳，落在对岸', () => {
  const lip = PAINTED_ROUTES.forest[0][0].at(-1);
  const far = PAINTED_ROUTES.forest[0][1][0];
  const game = boot('forest', 1, lip[0] - 10, lip[1]);
  const body = game.players[0].painted;
  const hp = game.survival.hp;
  let isGrabbed = false;
  let maxPhase = 0;
  let isLanded = false;
  for (let i = 0; i < 600 && !game.isPaused; i++) {
    steer(game, far[0], far[1]);
    const phase = body.vine ? Math.abs(Math.sin(body.vine.age * Math.PI / body.vine.period)) : 0;
    maxPhase = Math.max(maxPhase, phase);
    if (i === 15 || (body.vine && phase > 0.72 && !game.keys.has('Space'))) press(game, 'Space');
    if (body.vine && phase > 0.72 && game.keys.has('Space')) release(game, 'Space');
    tick(game);
    if (body.vine) isGrabbed = true;
    if (isGrabbed && !body.vine && !body.flight && body.grounded && body.u > 260) {
      isLanded = true;
      break;
    }
  }
  assert.equal(isGrabbed, true);
  assert.ok(maxPhase > 0.72, `摆幅 ${maxPhase}`);
  assert.equal(isLanded, true);
  assert.equal(game.players[0].vine, null);
  assert.equal(paintedContains('forest', 1, body.u, body.v), true);
  assert.ok(body.u > 270);
  assert.equal(game.survival.hp, hp);
  assert.equal(game.isPaused, false);
});

test('两处星光都要自己跳过去，站稳后再按跳跃不会再飞', () => {
  for (const scene of [4, 5]) {
    const lines = PAINTED_ROUTES.cave[scene - 1];
    const from = lines[0].at(-1);
    const to = lines[1][0];
    const game = boot('cave', scene, from[0] - 12, from[1]);
    const body = game.players[0].painted;
    const hp = game.survival.hp;
    let isLit = false;
    for (let i = 0; i < 500 && !game.isPaused; i++) {
      steer(game, to[0], to[1]);
      if (body.grounded && !isLit && Math.hypot(body.u - from[0], body.v - from[1]) < 18) press(game, 'Space');
      tick(game);
      if (body.usedLight) isLit = true;
      if (isLit && body.grounded && !body.flight) break;
    }
    assert.equal(isLit, true, `第 ${scene} 幅`);
    assert.equal(body.flight, null);
    assert.equal(paintedContains('cave', scene, body.u, body.v), true);
    assert.ok(Math.hypot(body.u - to[0], body.v - to[1]) < 8, `落在 ${body.u},${body.v}`);
    for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space']) release(game, code);
    const landed = body.u;
    press(game, 'Space');
    for (let i = 0; i < 90 && !game.isPaused; i++) tick(game);
    assert.equal(body.flight, null);
    assert.equal(body.usedLight, true);
    assert.equal(body.scene, scene);
    assert.ok(Math.abs(body.u - landed) < 20);
    assert.equal(game.survival.hp, hp);
  }
});

test('第三幅按 L 钻进弯沙，顺着 L 走，再按跳跃冲出来', () => {
  const sand = PAINTED_ROUTES.cave[2][0];
  const game = boot('cave', 3, sand[0][0] + 6, sand[0][1]);
  const body = game.players[0].painted;
  press(game, 'KeyL');
  let isRight = false;
  let isReturned = false;
  for (let n = 1; n <= 7; n++) {
    for (let i = 0; i < 360 && body.scene === 3 && !body.retry && !game.isPaused; i++) {
      if (Math.hypot(sand[n][0] - body.u, sand[n][1] - body.v) < 8) break;
      steer(game, sand[n][0], sand[n][1]);
      tick(game);
      if (body.sand && body.u > 220 && body.v < 50) isRight = true;
      if (isRight && body.sand && body.u < 150 && body.v > 90) isReturned = true;
    }
  }
  assert.equal(isRight, true);
  assert.equal(isReturned, true);
  assert.equal(body.sand, true);
  assert.equal(body.scene, 3);
  assert.equal(game.survival.phase, 'alive');
  release(game, 'KeyL');
  for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) release(game, code);
  press(game, 'Space');
  tick(game);
  assert.equal(body.sand, false);
  assert.equal(body.grounded, false);
  assert.equal(body.scene, 3);
  assert.ok(body.hopV > 10, `冲出速度 ${body.hopV}`);
  assert.equal(game.isPaused, false);
});

test('落到金菇边上会斜弹，落到伞心停住', () => {
  const cap = PAINTED_ROUTES.mushroom[0][1];
  const next = PAINTED_ROUTES.mushroom[0][2][0];
  function land(pt) {
    const game = boot('mushroom', 1, pt[0], pt[1]);
    const body = game.players[0].painted;
    press(game, 'Space');
    for (let i = 0; i < 180 && !game.isPaused; i++) {
      tick(game);
      release(game, 'Space');
      if (body.flight || (i > 20 && body.grounded && !body.flight)) break;
    }
    return { game, body };
  }
  const stayed = land(cap[1]);
  assert.equal(stayed.body.flight, null);
  assert.equal(stayed.body.grounded, true);
  assert.ok(Math.hypot(stayed.body.u - cap[1][0], stayed.body.v - cap[1][1]) < 1);
  assert.equal(stayed.game.survival.hp, 100);

  const back = land(cap[0]);
  assert.ok(back.body.flight);
  assert.ok(back.body.flight.u < cap[0][0]);
  assert.ok(Math.hypot(back.body.flight.u - next[0], back.body.flight.v - next[1]) > 40);

  const forward = land(cap[2]);
  assert.ok(forward.body.flight);
  assert.ok(Math.hypot(forward.body.flight.u - next[0], forward.body.flight.v - next[1]) < 5);
  assert.ok(Math.abs(forward.body.flight.u - cap[2][0]) > 20 && Math.abs(forward.body.flight.v - cap[2][1]) > 20);
  assert.equal(forward.game.isPaused, false);
});

test('跑起来跳上滑索，绳子会被压弯，然后落到对岸', () => {
  const from = PAINTED_ROUTES.snow[2][0].at(-1);
  const to = PAINTED_ROUTES.snow[2][1][0];
  const [u, v] = PAINTED_ROUTES.snow[2][0].at(-2);
  assert.ok(paintedContains('snow', 3, u, v));
  const game = boot('snow', 3, u, v);
  const body = game.players[0].painted;
  const hp = game.survival.hp;
  let isRoped = false;
  let sag = 0;
  for (let i = 0; i < 800 && !game.isPaused; i++) {
    const near = body.grounded && !isRoped && Math.hypot(body.u - from[0], body.v - from[1]) < 16;
    const aim = body.grounded && !near ? from : to;
    steer(game, aim[0], aim[1]);
    if (near || !body.grounded) press(game, 'Space');
    if (body.rope) {
      isRoped = true;
      const t = Math.min(1, body.rope.age / body.rope.dur);
      const straight = body.rope.sv + (body.rope.to[1] - body.rope.sv) * t;
      sag = Math.max(sag, straight - body.v);
    }
    tick(game);
    if (isRoped && body.grounded && !body.rope && !body.flight && body.u > 250) break;
  }
  assert.equal(isRoped, true);
  assert.ok(sag > 10, `下压 ${sag}`);
  assert.equal(body.rope, null);
  assert.equal(body.grounded, true);
  assert.equal(paintedContains('snow', 3, body.u, body.v), true);
  assert.ok(body.u > 250);
  assert.equal(game.survival.hp, hp);
});

test('雪坡上改按反方向，冲劲会掉下去', () => {
  const spot = PAINTED_ROUTES.snow[0][0][2];
  const game = boot('snow', 1, spot[0], spot[1]);
  const body = game.players[0].painted;
  press(game, 'KeyD');
  for (let i = 0; i < 90; i++) tick(game);
  assert.ok(body.momentum > 8, `跑起来 ${body.momentum}`);
  assert.equal(body.scene, 1);
  release(game, 'KeyD');
  press(game, 'KeyA');
  for (let i = 0; i < 8; i++) tick(game);
  assert.ok(body.momentum < 2, `刹住 ${body.momentum}`);
  assert.equal(game.survival.hp, 100);
});

test('按住跳跃滑过天空缺口，飞到对岸后松开就落在岛上', () => {
  const from = PAINTED_ROUTES.sky[0][0].at(-1);
  const to = PAINTED_ROUTES.sky[0][1][0];
  const game = boot('sky', 1, from[0] - 16, from[1]);
  const body = game.players[0].painted;
  let isGliding = false;
  let isReleased = false;
  for (let i = 0; i < 900 && !game.isPaused; i++) {
    steer(game, to[0], to[1]);
    if (body.grounded && !isGliding && Math.hypot(body.u - from[0], body.v - from[1]) < 14) press(game, 'Space');
    if (!body.grounded && body.u < 290 && !game.keys.has('Space')) press(game, 'Space');
    if (body.gliding) isGliding = true;
    if (isGliding && body.u > 290 && game.keys.has('Space')) {
      release(game, 'Space');
      isReleased = true;
    }
    tick(game);
    if (isReleased && body.grounded && !body.gliding && !body.flight) break;
  }
  assert.equal(isGliding, true);
  assert.equal(isReleased, true);
  assert.equal(body.gliding, false);
  assert.equal(body.grounded, true);
  assert.equal(paintedContains('sky', 1, body.u, body.v), true);
  assert.ok(body.u > 290, `落在 ${body.u}`);
  assert.equal(game.survival.phase, 'alive');
  assert.equal(game.isPaused, false);
});

test('踩鼓顶钟只铺开这一幅的桥，另一幅不动，读档后桥还在，坏的钟点存档读不回来', () => {
  const drum = PAINTED_ROUTES.castle[0][0].at(-1);
  const game = boot('castle', 1, drum[0] - 2, drum[1]);
  const body = game.players[0].painted;
  press(game, 'KeyD');
  press(game, 'Space');
  tick(game);
  assert.deepEqual([...body.bells], [1]);
  assert.equal(body.flight == null, false);
  for (let i = 0; i < 160 && (body.flight || !body.grounded) && !game.isPaused; i++) tick(game);
  assert.equal(body.grounded, true);
  assert.equal(paintedContains('castle', 1, body.u, body.v), true);
  release(game, 'Space');
  const opened = body.u;
  for (let i = 0; i < 40; i++) tick(game);
  assert.ok(body.u > opened + 8, `桥上 ${body.u}`);
  assert.deepEqual([...body.bells], [1]);

  const locked = PAINTED_ROUTES.castle[3][2][0];
  placePaintedPlayer(game.players[0], { scene: 4, u: PAINTED_ROUTES.castle[3][0][0][0], v: PAINTED_ROUTES.castle[3][0][0][1] }, game.players[0].safe);
  assert.deepEqual([...body.bells], [1]);
  for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space']) release(game, code);
  for (let i = 0; i < 80 && !game.isPaused; i++) {
    steer(game, locked[0], locked[1]);
    if (i === 10) press(game, 'Space');
    tick(game);
  }
  assert.deepEqual([...body.bells], [1]);
  assert.ok(Math.hypot(body.u - locked[0], body.v - locked[1]) > 20, `走到锁住的桥 ${body.u},${body.v}`);

  for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space']) release(game, code);
  placePaintedPlayer(game.players[0], { scene: 4, u: 333, v: 41 }, game.players[0].safe);
  press(game, 'KeyA');
  press(game, 'Space');
  tick(game);
  assert.deepEqual([...body.bells], [1, 4]);
  for (let i = 0; i < 160 && (body.flight || !body.grounded); i++) tick(game);
  assert.equal(body.grounded, true);
  assert.ok(Math.hypot(body.u - locked[0], body.v - locked[1]) < 12, `第二幅桥 ${body.u},${body.v}`);
  assert.equal(paintedContains('castle', 4, body.u, body.v), true);

  const { run: record } = roomFixture('room', 'course-castle');
  const state = roundTrip(record, game.exportState());
  assert.deepEqual(state.players[0].painted.bells, [1, 4]);
  const restored = headless('room', 'course-castle');
  restored.restoreState(state);
  const saved = restored.players[0].painted;
  assert.ok(saved.bells instanceof Set);
  assert.deepEqual([...saved.bells], [1, 4]);
  assert.equal(paintedContains('castle', saved.scene, saved.u, saved.v), true);
  assert.equal(roundTrip(record, { ...state, rungBells: [state.elapsed + 10, null, null, null] }), undefined);
});

test('掉出路面会扣血并回到落脚点，按着原方向不会自己走', () => {
  const game = boot('forest', 1, 40, 200);
  const body = game.players[0].painted;
  const hp = game.survival.hp;
  press(game, 'KeyS');
  press(game, 'Space');
  let isBack = false;
  for (let i = 0; i < 250 && !game.isPaused; i++) {
    tick(game);
    if (body.retry) {
      isBack = true;
      break;
    }
  }
  assert.equal(isBack, true);
  assert.equal(body.u, 40);
  assert.equal(body.v, 200);
  assert.deepEqual(body.retry, { x: 0, y: -1 });
  assert.equal(body.momentum, 0);
  assert.equal(body.vine, null);
  assert.equal(body.rope, null);
  assert.equal(game.survival.hp, hp - 25);
  assert.equal(game.players[0].recoveries, 0);
  const held = body.u;
  for (let i = 0; i < 30; i++) tick(game);
  assert.equal(body.u, held);
  assert.ok(body.retry);
  release(game, 'KeyS');
  release(game, 'Space');
  tick(game);
  assert.equal(body.retry, null);
  press(game, 'KeyD');
  const before = body.u;
  tick(game);
  assert.ok(body.u > before);
  assert.equal(game.isPaused, false);
});

for (const revision of [2, 3]) test('第' + revision + '版进行中的六图按原路程回到新红旗，已得分和已击败的怪物不重置', () => {
  for (const stage of COURSE_LEVELS) {
    const {run:record,state} = roomFixture('room',stage.id);
    const world = buildCourseWorld(record.seed,stage);
    state.courseRevision = revision;
    state.players[0].safeX = 450;
    state.players[0].safeId = 50;
    state.collectedIds = [1,5];
    state.defeatedIds = [1];
    state.supplies = [world.supplies.find(s=>s.kind==='piece').id];
    Object.assign(state.enemies[0], {hp:0,isDefeated:true,x:400});
    const loaded = roundTrip(record,state);
    assert.equal(loaded.courseRevision,5);
    assert.equal(loaded.players[0].safeId,loaded.checkpointId);
    const flag = world.platforms[loaded.checkpointId];
    assert.ok(flag.isCheckpoint && flag.x > 8 && flag.x < 500);
    assert.equal(loaded.players[0].safeX,flag.x);
    assert.deepEqual(loaded.collectedIds,state.collectedIds);
    assert.deepEqual(loaded.defeatedIds,[1]);
    assert.equal(loaded.enemies[0].x,world.enemies[0].x);
    assert.deepEqual(loaded.supplies,state.supplies);
    assert.deepEqual(roundTrip(record,loaded),loaded);
  }
});
