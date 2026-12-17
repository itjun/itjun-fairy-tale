import test from 'node:test';
import assert from 'node:assert/strict';
import { townLayer } from '../src/zombie/view.js';
import { signposts, terrain } from '../src/zombie/paint.js';
import { buildings, facades, medallions, roadside } from '../src/zombie/scenery.js';
import { distance, roads, signs, tile } from '../src/zombie/town.js';

test('转动镜头时脚底随地面转，人物、跳跃高度和路牌箭头保持屏幕偏移', () => {
  const p = signs[0];
  const frame = { x: p.x - 300, y: p.y - 250, w: 800, h: 500 };
  for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    const items = {};
    const engine = {
      draw(id, x, y, w, h, rotation) {
        items[id] ??= { x, y, rotation };
      },
    };
    const { ground, sprite } = townLayer(engine, frame, angle);
    ground('floor', p.x, p.y, 100, 100);
    sprite('hero', p, 0, -54, 100, 108);
    sprite('jump', p, 0, -154, 100, 108);
    signposts(sprite, { angle, player: p });
    const floor = items.floor;
    assert.ok(Math.abs(floor.x - (p.x + 100 - 100 * Math.cos(angle))) < 1e-8);
    assert.ok(Math.abs(floor.y - (p.y + 100 * Math.sin(angle))) < 1e-8);
    assert.ok(Math.abs(floor.rotation + angle) < 1e-8);
    for (const [id, dx, dy] of [['hero', 0, -54], ['jump', 0, -154], ['sign' + p.zone, 0, -45], ['arrow', 95, -59]]) {
      assert.ok(Math.abs(items[id].x - floor.x - dx) < 1e-8, id);
      assert.ok(Math.abs(items[id].y - floor.y - dy) < 1e-8, id);
    }
    assert.equal(items.hero.rotation, 0);
    assert.equal(items.arrow.rotation, p.angle - angle - Math.PI / 2);
  }
});

test('各区建筑随地面换位置，完整转一圈始终正立', () => {
  const frame = { x: -2400, y: -5520, w: 24000, h: 24000 };
  for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2]) {
    const items = new Map();
    const engine = {
      draw(id, x, y, w, h, rotation) {
        items.set(id, { x, y, rotation });
      },
    };
    const { ground, sprite } = townLayer(engine, frame, angle);
    buildings(sprite, { player: { x: 0, y: 0 }, angle });
    for (const b of facades) {
      ground('floor', b.x, b.y, 3000, 3000);
      const floor = items.get('floor');
      const isClock = b.id === 'building1-0';
      const item = items.get(isClock ? 'clock' : b.id);
      assert.equal(item.rotation, 0);
      assert.equal(item.x, floor.x);
      assert.ok(Math.abs(item.y - floor.y + (isClock ? 100 : 0)) < 1e-8);
    }
  }
});

test('跨区道路沿途有灯，花砖在路面，灯柱和花坛都在可通行范围外', () => {
  const lamps = roadside.filter(p => p.id === 'lamp');
  for (const { points, r } of roads) {
    assert.ok(points.some(p => lamps.some(l => distance(p, l) < r + 100)));
  }
  assert.ok(medallions.length > 0 && medallions.every(p => tile(p.x, p.y) === 1));
  for (const p of roadside) assert.equal(tile(p.x, p.y), 0, p.id);
});

test('车头跟着铁轨前进，转向后烟囱仍在行进方向前端', async () => {
  const { newGame } = await import('../src/zombie/simulation.js');
  const { triggers } = await import('../src/zombie/town.js');
  const s = newGame();
  Object.assign(s.player, triggers[7]);
  const frame = { x: s.player.x - 1500, y: s.player.y - 1500, w: 3000, h: 3000 };
  for (const angle of [0, Math.PI / 2, Math.PI]) {
    s.angle = angle;
    const positions = [];
    const engine = {
      draw(id, x, y, w, h, rotation) {
        if (id === 'prop7') positions.push({ x, y, w, rotation });
      },
    };
    const { ground, sprite } = townLayer(engine, frame, angle);
    for (const timer of [1.2, 1.1]) {
      Object.assign(s.traps[7], { phase: 'active', timer });
      terrain(ground, sprite, s, 0, () => {});
    }
    const [a, b] = positions;
    const forward = (b.x - a.x) * Math.cos(a.rotation) + (b.y - a.y) * Math.sin(a.rotation);
    assert.ok(forward * a.w > 0);
  }
});
