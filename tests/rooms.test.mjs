import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS, WORLD_ACTS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';
import { createPlayer } from '../src/game/physics.js';
import { newRoomState, stepRoom, isRoomCleared, walkIntoRoom, recordCombo, recordHurt, isValidRoomState, COMBO_WINDOW } from '../src/game/rooms.js';

const STEP = 1 / 120;
const types = events => events.map(event => event.type);

test('一镜到底没有门，清完各波怪才过关', () => {
  const stage = PLAYABLE_WORLDS.find(s => s.themeId === 'sweet');
  const world = createRoomWorld(42, stage), state = newRoomState(world), room = world.rooms[0];
  assert.equal(world.doors.length, 0);
  assert.equal(world.continuous, true);
  const player = createPlayer(world.platforms[room.startId]);
  assert.deepEqual(stepRoom(world, state, player, STEP), []);
  for (const wave of [0, 1]) {
    for (const id of room.enemyIds) {
      const enemy = world.enemies[id - 1];
      if (enemy.wave === wave) Object.assign(enemy, { hp: 0, isDefeated: true, isDormant: false });
    }
    stepRoom(world, state, player, STEP);
  }
  assert.equal(isRoomCleared(state), true);
});

test('走进下一段会切换房间状态，不传送', () => {
  const stage = PLAYABLE_WORLDS.find(s => s.themeId === 'meadow');
  const world = createRoomWorld(7, stage), state = newRoomState(world);
  const next = world.rooms[1];
  walkIntoRoom(world, state, next);
  assert.equal(state.roomId, next.id);
  assert.deepEqual(state.path, [0, 1]);
});

test('三秒内连着打倒算连击，每三只给一次碎片', () => {
  const world = createRoomWorld(42, WORLD_ACTS[0]), state = newRoomState(world);
  assert.equal(recordCombo(state), false);
  assert.equal(recordCombo(state), false);
  assert.equal(recordCombo(state), true);
  state.comboLeft = 0;
  assert.equal(recordCombo(state), false);
  assert.ok(state.comboLeft <= COMBO_WINDOW);
  recordHurt(state, false, false);
  assert.equal(state.isHurt, true);
  recordHurt(state, true, true);
  assert.equal(state.isFallen, true);
  assert.equal(state.downs, 1);
});

test('房间存档对不上地图就不收', () => {
  const world = createRoomWorld(42, PLAYABLE_WORLDS.find(s => s.themeId === 'beach'));
  const state = newRoomState(world);
  assert.equal(isValidRoomState(state, world), true);
  assert.equal(isValidRoomState({ ...state, roomId: 99 }, world), false);
  assert.equal(isValidRoomState({ ...state, path: [0, 0] }, world), false);
});
