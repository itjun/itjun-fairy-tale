import test from 'node:test';
import assert from 'node:assert/strict';
import { bossBaseline, bossTargetHp, bossToughness, bossMaxHp, BOSS_LIVES_BASE } from '../shared/boss-health.js';
import { WORLD_ACTS, findStage } from '../shared/levels.js';
import { currentBoss } from '../src/game/bosses.js';
import { headless } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { writeAdventure, readAdventure } from '../src/game/save.js';

// 2026-12-11 用户确认：血瓶可以一直叠加，命多了首领也要跟着变厚。
test('命数越多首领越厚：默认五条不加厚，多一条加 2%，最多加 30%', () => {
  assert.equal(BOSS_LIVES_BASE, 5);
  assert.equal(bossToughness(1, 5), 1);
  assert.equal(bossToughness(1, 6), 1.02);
  assert.equal(bossToughness(1, 10), 1.1);
  assert.equal(bossToughness(1, 20), 1.3, '20 条命封顶 30%');
  assert.equal(bossToughness(1, 999), 1.3, '再多的命也不超过 30%');
  assert.equal(bossToughness(100, 5), 1.8, '武器叠满仍是 1.8 倍');
  assert.equal(bossToughness(100, 20), 2.1, '武器与命数一起叠');
  assert.equal(bossToughness(1, 3), 1, '命少时不减厚，最低就是基准');
});

test('首领血量按命数换算，存档上限跟着放宽', () => {
  const stage = WORLD_ACTS[0], baseline = bossBaseline(stage);
  assert.equal(bossTargetHp(stage, 1, 1, 5), baseline);
  assert.equal(bossTargetHp(stage, 1, 1, 10), Math.round(baseline * 1.1));
  assert.equal(bossMaxHp(stage, 1), Math.round(baseline * 2.1));
  assert.ok(bossMaxHp(stage, 1) >= bossTargetHp(stage, 100, 1, 999));
});

test('开局命数多时首领当场加厚，默认五条命就是基准血量', () => {
  const strip = game => { game.adventure.growth = { collected: 0, power: 0, hearts: 0 }; game.adventure.effects = {}; game.adventure.weaponRanks = {}; };
  const plain = headless('boss', 'forest-world');
  strip(plain);
  plain.tick();
  const base = bossBaseline(plain.stage);
  assert.equal(currentBoss(plain.world).maxHp, base, '五条命不加厚');
  const rich = headless('boss', 'forest-world');
  strip(rich);
  rich.survival.lives = 12;
  rich.tick();
  assert.equal(currentBoss(rich.world).maxHp, Math.round(base * 1.14), '12 条命加厚 14%');
});

test('加厚后的首领血量能存能读，超出上限的存档不收', () => {
  const levelId = WORLD_ACTS[0].id, fixture = roomFixture('boss', levelId), stage = findStage(levelId);
  const map = new Map(), storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
  const boss = fixture.state.enemies.find(enemy => fixture.state.enemies[enemy.id - 1].isBoss);
  const top = bossMaxHp(stage, fixture.state.adventure.cycle || 1);
  boss.maxHp = top; boss.hp = top;
  writeAdventure(fixture.run, fixture.state, storage);
  assert.ok(readAdventure(storage), '加厚到上限的首领血量能读回来');
  boss.maxHp = top + 1; boss.hp = top + 1;
  writeAdventure(fixture.run, fixture.state, storage);
  assert.equal(readAdventure(storage), null, '超过上限的存档不收');
});
