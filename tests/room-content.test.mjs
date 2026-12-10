import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS } from '../shared/levels.js';
import { createRoomWorld, spotPosition } from '../shared/room-world.js';
import { ELITE_TRAITS } from '../shared/monster-roles.js';
import { SHOP_STALLS } from '../shared/trails/battle-room.js';
import { newAdventure, newJourney } from '../src/game/adventure.js';
import { newSurvival } from '../src/game/characters.js';
import { buyStall, SHOP_ITEMS } from '../src/game/room-rewards.js';
import { newRoomState, stallAt, stepRoom } from '../src/game/rooms.js';
import { createPlayer } from '../src/game/physics.js';
import { pathExists } from './helpers/reach.js';

const SEEDS = [1, 42, 2026];
const CHOICES = ['weapon', 'upgrade', 'spell'];

// 房间里放几处机关：按平台归属算，起点、出口和门口不放。
function trapsOf(world, room) {
  const ids = new Set(room.platformIds);
  return world.hazards.filter(hazard => ids.has(hazard.platformId));
}

test('每个可玩世界都有两场战斗房、一间精英房、一间小铺和一间宝箱房', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const kinds = world.rooms.map(room => room.kind);
    const count = kind => kinds.filter(item => item === kind).length;
    const label = stage.name + ' ' + seed;
    if (stage.themeId === 'forest') {
      // 蘑菇森林是一整间救援大厅，不再分房：用带特点的精英怪和机关补内容。
      assert.equal(world.rooms.length, 1, label);
      assert.ok(world.enemies.filter(enemy => enemy.isElite).length >= 2, label + ' 精英怪');
      assert.ok(trapsOf(world, world.rooms[0]).length >= 4, label + ' 机关');
      // 森林只有一间房，选卡由救援完成时直接给，门口不挂门牌。
      assert.equal(world.rooms[0].reward, null, label);
    } else {
      assert.ok(count('battle') >= 2, label + ' 战斗房 ' + count('battle'));
      assert.ok(count('elite') >= 1, label + ' 精英房 ' + count('elite'));
      assert.ok(count('shop') >= 1, label + ' 小店 ' + count('shop'));
      assert.ok(count('puzzle') >= 1, label + ' 宝箱房 ' + count('puzzle'));
      // 武器／本领／大招三种门牌每个世界各出现一次。
      for (const reward of CHOICES) {
        assert.equal(world.rooms.filter(room => room.reward === reward).length, 1, label + ' ' + reward);
      }
    }
    // 相邻两间不连着打：战斗房、精英房、小店和宝箱房各自都要隔开。
    const solo = ['battle', 'elite', 'shop', 'puzzle'];
    for (let index = 1; index < kinds.length; index++) {
      if (!solo.includes(kinds[index])) continue;
      assert.notEqual(kinds[index], kinds[index - 1], label + ' 第 ' + index + ' 间和上一间重了');
    }
    // 战斗房和精英房都要有机关，小店和宝箱房不放。
    for (const room of world.rooms) {
      const traps = trapsOf(world, room).length;
      if (room.kind === 'battle' || room.kind === 'elite') assert.ok(traps >= 2, label + ' ' + room.name + ' 机关 ' + traps);
      if (room.kind === 'shop' || room.kind === 'puzzle') assert.equal(traps, 0, label + ' ' + room.name);
    }
  }
});

test('精英房有一只带特点的大怪，小店四个摊位，宝箱房六张牌', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = stage.name + ' ' + seed;
    for (const room of world.rooms) {
      if (room.kind === 'elite') {
        const elites = room.enemyIds.map(id => world.enemies[id - 1]).filter(enemy => enemy.isElite);
        assert.equal(elites.length, 1, label + ' ' + room.name);
        assert.ok(ELITE_TRAITS[elites[0].trait], label + ' ' + elites[0].trait);
        assert.equal(elites[0].showBar, true, label + ' 精英要显示血条');
      }
      if (room.kind === 'shop') {
        assert.deepEqual(room.stalls.map(stall => stall.id), SHOP_STALLS, label + ' ' + room.name);
        assert.ok(room.floorId !== undefined, label + ' 摊位要有台面');
        for (const stall of room.stalls) assert.equal(stall.platformId, room.floorId, label);
      }
      if (room.kind === 'puzzle') {
        assert.equal(room.puzzle.kind, 'cards', label + ' ' + room.name);
        assert.equal(room.puzzle.cards.length, 6, label + ' 牌数');
        assert.deepEqual([...new Set(room.puzzle.cards.map(card => card.face))].sort(), [0, 1, 2], label + ' 牌面');
      }
    }
  }
});

test('小铺里站到摊位前就能买到东西，宝箱房翻牌能过关开门', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = stage.name + ' ' + seed;
    for (const room of world.rooms) {
      if (room.kind === 'shop') {
        const adventure = newAdventure(seed);
        adventure.resources.balance = 20;
        const journey = newJourney();
        const state = newRoomState(world);
        state.roomId = room.id;
        const survival = newSurvival('sister');
        survival.hp = Math.max(1, survival.maxHp - 10);
        const floor = world.platforms[room.floorId];
        for (const stall of room.stalls) {
          const player = createPlayer(floor, stall.offsetX);
          const found = stallAt(world, state, player);
          assert.equal(found?.id, stall.id, label + ' ' + room.name);
        }
        const player = createPlayer(floor, room.stalls[0].offsetX);
        const bought = buyStall(adventure, survival, state, room.stalls[0].id);
        assert.ok(bought, label + ' ' + room.name + ' 买不到');
        assert.equal(adventure.resources.balance, 20 - SHOP_ITEMS[room.stalls[0].id].price, label);
      }
      if (room.kind === 'puzzle') {
        const state = newRoomState(world);
        state.roomId = room.id;
        // 进门时房间进度会自己开一份谜题牌面。
        state.puzzle = { open: [], matched: [], closeLeft: 0 };
        const pairs = new Map();
        for (const [index, card] of room.puzzle.cards.entries()) {
          if (!pairs.has(card.face)) pairs.set(card.face, []);
          pairs.get(card.face).push(index);
        }
        for (const indices of pairs.values()) {
          for (const index of indices) {
            const spot = spotPosition(world, room.puzzle.cards[index]);
            const player = { x: spot.x, y: spot.y - 1.7 + .1, vy: 1, isGrounded: false, ground: null };
            stepRoom(world, state, player, 1 / 120);
          }
        }
        assert.equal(state.puzzle.matched.length, 6, label + ' ' + room.name + ' 没配完');
        assert.ok(state.cleared.includes(room.id), label + ' ' + room.name + ' 没过关');
      }
    }
  }
});

test('每间战斗房都有两波怪，怪都有落脚点', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = stage.name + ' ' + seed;
    for (const room of world.rooms) {
      if (room.kind !== 'battle' && room.kind !== 'elite') continue;
      assert.equal(room.waves, 2, label + ' ' + room.name);
      assert.equal(room.encounters.length, 2, label + ' ' + room.name);
      const waves = new Set(room.enemyIds.map(id => world.enemies[id - 1].wave));
      assert.deepEqual([...waves].sort(), [0, 1], label + ' ' + room.name);
      for (const enemy of room.enemyIds.map(id => world.enemies[id - 1])) {
        assert.ok(world.platforms[enemy.platformId], label + ' 怪要有落脚点');
      }
    }
  }
});

test('小铺台面和宝箱台面都能从房间起点走到，也走得到出口', () => {
  for (const stage of PLAYABLE_WORLDS) for (const seed of SEEDS) {
    const world = createRoomWorld(seed, stage);
    const label = stage.name + ' ' + seed;
    for (const room of world.rooms) {
      if (room.kind !== 'shop' && room.kind !== 'puzzle') continue;
      const start = world.platforms[room.startId];
      const floor = world.platforms[room.floorId];
      assert.ok(pathExists(world, room, start, floor), label + ' ' + room.name + ' 走不到台面');
      assert.ok(pathExists(world, room, floor, world.platforms[room.exitId]), label + ' ' + room.name + ' 走不到出口');
    }
  }
});
