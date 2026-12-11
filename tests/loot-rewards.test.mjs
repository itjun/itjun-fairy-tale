import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomWorld } from '../shared/room-world.js';
import { WORLD_ACTS } from '../shared/levels.js';
import { starterAdventure, recommendedStarter } from '../src/game/starter-build.js';
import { newCombatLoot, rollCombatLoot, lootPosition, chooseLifeLoot, canChooseLife, LIFE_CHOICES, LOOT_EVERY, LOOT_MAX } from '../src/game/combat-loot.js';
import { newSurvival, INITIAL_LIVES } from '../src/game/characters.js';
import { doorChoices } from '../src/game/room-rewards.js';
import { RARITY_FRAGMENTS } from '../shared/combat-catalog.js';

function dropped(seed = 42) {
  const world = createRoomWorld(seed, WORLD_ACTS[0]), loot = newCombatLoot();
  const adventure = starterAdventure(seed, recommendedStarter('sister'));
  const player = { x: world.start.x, y: world.start.y, safe: world.start }, defeated = [];
  for (const enemy of world.enemies.filter(e => !e.isBoss && !e.parentId && !e.isSummoned)) {
    defeated.push(enemy.id); enemy.hp = 0; enemy.isDefeated = true;
    rollCombatLoot(loot, world, enemy, player, adventure);
  }
  return { world, loot, player, defeated, adventure };
}

test('每五只小怪掉一份补给，一章最多四份，生存辅助加强都能选', () => {
  const { loot, defeated, adventure } = dropped();
  assert.equal(loot.drops.length, Math.min(LOOT_MAX, Math.floor(defeated.length / LOOT_EVERY)));
  assert.equal(defeated.indexOf(loot.drops[0].enemyId), LOOT_EVERY - 1, '第五只小怪第一次掉落');
  assert.ok(loot.drops.every(drop => drop.skill), '每份补给都带一个本领');
  assert.deepEqual(Object.keys(LIFE_CHOICES), ['heal', 'heart', 'life', 'reserve', 'skill']);
  const survival = newSurvival(), enemyId = loot.drops[0].enemyId;
  loot.pendingId = enemyId;
  survival.hp = 40;
  assert.equal(chooseLifeLoot(loot, adventure, survival, enemyId, 'heal'), true);
  assert.equal(survival.hp, 90, '回血药包回 50');
  const second = loot.drops[1].enemyId;
  loot.pendingId = second;
  assert.equal(chooseLifeLoot(loot, adventure, survival, second, 'life'), true);
  assert.equal(survival.lives, 6, '血瓶加一条命：默认 5 条再加 1 条');
  const third = loot.drops[2].enemyId;
  loot.pendingId = third;
  assert.equal(chooseLifeLoot(loot, adventure, survival, third, 'skill'), true);
  assert.equal(Object.keys(adventure.upgrades).length > 0, true, '本领当场学会');
  const fourth = loot.drops[3].enemyId;
  loot.pendingId = fourth;
  assert.equal(chooseLifeLoot(loot, adventure, survival, fourth, 'heart'), true);
  assert.equal(survival.maxHp, 120, '血量上限 +20');
  const point = lootPosition(dropped().world, loot.drops[0]);
  assert.ok(Number.isFinite(point.x));
});

test('血瓶默认 5 条，奖励里可以一直叠加、不设上限', () => {
  assert.equal(INITIAL_LIVES, 5, '默认 5 条命');
  const survival = newSurvival();
  assert.equal(survival.lives, 5);
  const { loot, adventure } = dropped();
  const enemyId = loot.drops[0].enemyId;
  loot.pendingId = enemyId;
  survival.lives = 40;
  assert.equal(canChooseLife('life', adventure, survival), true, '血瓶没有上限');
  assert.equal(chooseLifeLoot(loot, adventure, survival, enemyId, 'life'), true);
  assert.equal(survival.lives, 41, '继续往上叠');
});

test('首领奖励给成长材料与生存补给，碎片按偏高值', () => {
  const adventure = starterAdventure(42, recommendedStarter('sister'));
  const survival = newSurvival();
  const boss = doorChoices(adventure, 'room:test:1', 'boss', survival);
  assert.equal(boss[0].rarity, 'legendary');
  assert.ok(boss.some(choice => choice.type === 'growth'), '首领奖励带成长材料');
  const elite = doorChoices(adventure, 'room:test:2', 'elite', survival);
  assert.ok(elite.length >= 3);
  assert.ok(RARITY_FRAGMENTS.legendary >= 10 && RARITY_FRAGMENTS.epic >= 6, '碎片按偏高值');
});
