import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';
import { ADVENTURE_GENERATION_VERSION } from '../shared/adventure-catalog.js';
import { LAYER, isCrowding } from '../shared/room-terrain.js';
import { pathExists } from './helpers/reach.js';
import { createPlayer, stepPlayer } from '../src/game/physics.js';
import { moveCampaignPlatforms } from '../src/game/combat.js';

const SEEDS = [1, 42, 2026];
const FIELD = new Set(['sweet', 'beach', 'meadow', 'cartoon', 'desert']);

test('地图第 20 版：一镜到底、无门', () => {
  assert.equal(ADVENTURE_GENERATION_VERSION, 20);
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = `${stage.name} ${seed}`;
    assert.equal(world.version, 20, label);
    assert.equal(world.continuous, true, label);
    assert.equal(world.doors.length, 0, label + ' 不应有门');
    assert.ok(world.rooms.some(room => room.kind === 'boss') || stage.themeId === 'forest', label + ' 要有首领');
    for (const room of world.rooms) {
      if (room.kind !== 'boss') assert.equal(room.reward, null, label + ' ' + room.name);
    }
  }
});

test('野外主题：主路居中，上下支路都有落脚面，能走到关底', () => {
  for (const stage of PLAYABLE_WORLDS.filter(s => FIELD.has(s.themeId))) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = `${stage.name} ${seed}`;
    assert.equal(world.rooms.length, 2, label);
    assert.deepEqual(world.rooms.map(r => r.kind), ['battle', 'boss'], label);
    const trail = world.rooms[0];
    const pads = trail.platformIds.map(id => world.platforms[id]);
    const mid = pads.filter(p => Math.abs(p.y) <= LAYER);
    const high = pads.filter(p => p.y >= LAYER * 2);
    const low = pads.filter(p => p.y <= -LAYER * 2);
    assert.ok(mid.length >= 8, label + ' 主路太少 ' + mid.length);
    assert.ok(high.length >= 6, label + ' 高路太少 ' + high.length);
    assert.ok(low.length >= 6, label + ' 低路太少 ' + low.length);
    const start = world.platforms[trail.startId];
    const exit = world.platforms[trail.exitId];
    assert.ok(pathExists(world, trail, start, exit), label + ' 主路走不到出口');
    assert.ok(pathExists(world, trail, start, high[0]), label + ' 上不到高路');
    assert.ok(pathExists(world, trail, start, low[0]), label + ' 下不到低路');
    assert.ok(trail.right + 8 >= world.rooms[1].left, label + ' 长路应紧挨首领场');
  }
});

test('野外长路以固定跳台为主，另有一座升降台和一艘渡船可以乘载', () => {
  const dt = 1 / 120;
  for (const stage of PLAYABLE_WORLDS.filter(s => FIELD.has(s.themeId))) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = `${stage.name} ${seed}`;
    const trail = world.rooms[0];
    const pads = trail.platformIds.map(id => world.platforms[id]);
    const rides = pads.filter(p => p.isMoving);
    const lift = rides.find(p => p.axis === 'y');
    const ferry = rides.find(p => p.axis === 'x');
    assert.equal(rides.length, 2, label + ' 只留两处移动台');
    assert.ok(lift && ferry, label);
    assert.equal(lift.isOneWay, true, label + ' 升降台要能从下方跳上来');
    assert.equal(ferry.isOneWay, true, label + ' 渡船要能从下方跳上来');
    assert.ok(world.lifts.includes(lift) && world.lifts.includes(ferry), label + ' 移动台要进升降列表');
    assert.ok(pads.filter(p => !p.isMoving).length > rides.length * 8, label + ' 固定台应占绝大多数');
    for (let i = 0; i < pads.length; i++) for (let j = i + 1; j < pads.length; j++) {
      assert.equal(isCrowding(pads[i], pads[j]), false, `${label} 平台 ${pads[i].id} 和 ${pads[j].id} 贴得太近`);
    }
    const rider = createPlayer(lift);
    const feet = rider.y;
    moveCampaignPlatforms([lift], lift.period / 2);
    stepPlayer(rider, { direction: 0, jump: false, drop: false }, pads, dt, { minY: -80, isFiniteLife: true });
    assert.equal(rider.ground, lift, label + ' 人要留在升降台上');
    assert.ok(rider.y > feet + 4, label + ' 升降台要把人带高');
    const sailor = createPlayer(ferry);
    const x0 = sailor.x;
    moveCampaignPlatforms([ferry], ferry.period / 2);
    stepPlayer(sailor, { direction: 0, jump: false, drop: false }, pads, dt, { minY: -80, isFiniteLife: true });
    assert.equal(sailor.ground, ferry, label + ' 人要留在渡船上');
    assert.ok(sailor.x > x0 + 10, label + ' 渡船要把人带走');
  }
});

test('野外战斗段有两波怪，途中有宝物或补给', () => {
  for (const stage of PLAYABLE_WORLDS.filter(s => FIELD.has(s.themeId))) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = `${stage.name} ${seed}`;
    const trail = world.rooms[0];
    assert.equal(trail.waves, 2, label);
    assert.ok(trail.enemyIds.length >= 4, label + ' 怪太少');
    assert.ok(world.treasures.some(t => t.roomId === 0), label + ' 要有宝物');
    assert.ok(world.supplies.some(s => s.roomId === 0 || String(s.id).includes(':0:')), label + ' 要有补给');
  }
});
