import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { createRoomWorld } from '../shared/room-world.js';
import { fieldHint, stepField } from '../shared/trails/field-progress.js';
import { addFieldViews } from '../src/game/field-views.js';
import { addForestViews } from '../src/game/forest-view.js';
import { createPlayer } from '../src/game/physics.js';

function hintViews(world, player) {
  const signs = [];
  const engine = {
    world, players: [player], elapsed: 1, isReducedMotion: true,
    spriteMaterial: () => ({}), sprite: material => Object.assign(new Object3D(), { material }),
  };
  return {
    engine, items: [], signs, glow: () => new Object3D(),
    paper(x, y) {
      const mesh = new Object3D();
      mesh.position.set(x, y, 0);
      signs.push(mesh);
      return { mesh, draw() {} };
    },
    visibleSigns(state) {
      for (const item of this.items) item.update(state, item.roomId === state.roomId);
      return signs.filter(sign => {
        let isVisible = false;
        sign.traverseVisible(() => { isVisible = true; });
        return isVisible;
      });
    },
  };
}

test('甜品城堡现在是一条连续的路，不再按订单摆交货点', () => {
  const world = createRoomWorld(42, 'sweet-banquet');
  assert.equal(world.rooms.some(room => room.name === '悬空甜品车' || room.name === '饼干烤坊'), false);
  assert.equal(world.rooms.reduce((count, room) => count + (room.stops?.length || 0), 0), 0);
  assert.ok(world.platforms.some(platform => platform.isFinish));
  assert.equal(fieldHint(world, { roomId: 0, field: {} }, createPlayer(world.start), 0), '');
});

test('树根先集齐萤火虫才显示点灯提示，点灯后才显示下一处机关', () => {
  const world = createRoomWorld(42, 'forest-rescue');
  const [lamp, bridge] = world.forest.trails.roots.map(stop => world.platforms[stop.platformId]);
  const player = createPlayer(bridge), state = { roomId: 0, forest: { roots: 0, crown: 0, lights: 0 } };
  const views = hintViews(world, player);
  addForestViews(views);
  const visibleAt = pad => {
    Object.assign(player, createPlayer(pad));
    return views.visibleSigns(state).some(sign => sign.position.x === pad.x && sign.position.y === pad.y + 3.1);
  };
  assert.equal(visibleAt(bridge), false);
  state.forest.lights = 3;
  assert.equal(visibleAt(lamp), false);
  state.forest.lights = 7;
  assert.equal(visibleAt(lamp), true);
  state.forest.roots = 1;
  assert.equal(visibleAt(lamp), false);
  assert.equal(visibleAt(bridge), true);
});

test('连续甜品路上站在起点不会弹出旧烤炉提示', () => {
  const world = createRoomWorld(42, 'sweet-banquet-terraces');
  const player = createPlayer(world.start);
  assert.equal(stepField(world, { roomId: 0, field: {} }, player, 1), null);
  assert.equal(fieldHint(world, { roomId: 0, field: {} }, player, 1), '');
});
