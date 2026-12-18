import test from 'node:test';
import assert from 'node:assert/strict';
import { headless, run } from './helpers/headless-engine.mjs';

const dt = 1 / 120;
const shotAt = player => ({
  x: player.x + 0.4, y: player.y + 0.8, z: player.z || 0,
  vx: 0, vy: 0, age: 0, gravity: 0, isActive: true, damage: 10,
});

test('原画地形的受伤保护会走完，挨打后重新保护也会走完', () => {
  const game = headless('room', 'course-forest');
  const player = game.players[0];
  assert.equal(player.protection, 2);
  assert.equal(player.knockTime, 0);

  const opened = player.protection;
  run(game, dt);
  assert.ok(Math.abs(player.protection - (opened - dt)) < 1e-9, `开局保护每步应只扣一个 dt，实际 ${player.protection}`);
  assert.equal(player.knockTime, 0);

  const hp = game.survival.hp;
  run(game, 3);
  assert.equal(player.protection, 0);
  assert.equal(player.knockTime, 0);
  assert.equal(game.survival.hp, hp);

  game.enemyShots = [shotAt(player)];
  run(game, dt);
  assert.ok(game.survival.hp < hp);
  assert.equal(player.protection, 1);
  assert.equal(player.knockTime, 0.2);

  const shielded = game.survival.hp;
  const guard = player.protection;
  const knock = player.knockTime;
  game.enemyShots = [shotAt(player)];
  run(game, dt);
  assert.equal(game.survival.hp, shielded);
  assert.ok(Math.abs(player.protection - (guard - dt)) < 1e-9, `重新保护每步应只扣一个 dt，实际 ${player.protection}`);
  assert.ok(Math.abs(player.knockTime - (knock - dt)) < 1e-9, `击退每步应只扣一个 dt，实际 ${player.knockTime}`);

  for (const shot of game.enemyShots) shot.isActive = false;
  run(game, 1.2);
  assert.equal(player.protection, 0);
  assert.equal(player.knockTime, 0);

  const after = game.survival.hp;
  game.enemyShots = [shotAt(player)];
  run(game, dt);
  assert.ok(game.survival.hp < after);
  assert.ok(player.protection > 0);
  assert.ok(player.knockTime > 0);
});
