import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { fireCourseAttack } from '../src/game/course-play.js';
import { COURSE_ATTACKS, newSurvival } from '../src/game/characters.js';
import { stepAdventureWave } from '../src/game/adventure-combat.js';
import { restoreProjectiles, saveProjectiles } from '../src/game/projectile-state.js';
import { stepAdventureEnemies } from '../src/game/adventure-enemies.js';
import { bossStatus } from '../src/game/bosses.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { placePaintedPlayer } from '../src/game/painted-course.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { headless, run } from './helpers/headless-engine.mjs';

function standOnScene(game, scene) {
  const line = PAINTED_ROUTES[game.world.course.id][scene - 1][0];
  const pt = line[Math.min(1, line.length - 1)];
  placePaintedPlayer(game.players[0], { scene, u: pt[0], v: pt[1] });
}

const bounds = { left: -18, right: 18, top: 10, bottom: -10 };
const shot = (x, y = 1.05) => ({ x, y, vx: 0, vy: 0, age: 0, gravity: 0, isActive: true });
const monster = x => ({ id: x, x, y: 0, width: 1, height: 2, hp: 100, combatVersion: 2 });

test('四件武器擦边能打怪和挡弹，越过边缘就不命中，旧存档也用新范围', () => {
  for (const [id, radius] of Object.entries({dad:.85, mom:.975, sister:1.6, little:.945})) {
    const player = { x:0, y:0, facing:1 };
    const [wave] = fireCourseAttack(player, 0, bounds, id);
    stepAdventureWave(wave, [], [], .25, .25, player);
    const saved = saveProjectiles([wave], []);
    saved.waves[0].radius = id === 'sister' ? .8 : .7;
    for (const w of [wave, restoreProjectiles(saved).waves[0]]) {
      for (const gap of [.02, -.02]) {
        const enemy = {...monster(w.x), y:w.y + radius + gap};
        const hostile = shot(w.x, enemy.y + .35);
        const attack = structuredClone(w);
        const block = structuredClone(w);
        // 取短时间步，避免自动追踪在这一步内转向越过测试边界。
        stepAdventureWave(attack, [enemy], [], 1/600, .26, player);
        stepAdventureWave(block, [], [], 1/600, .26, player, [hostile]);
        assert.equal(enemy.hp < 100, gap < 0, id + ' 打怪');
        assert.equal(!hostile.isActive, gap < 0, id + ' 挡弹');
      }
    }
  }
});

test('四人都能对冲高速迎面弹，只消掉先碰到的一发，不开花、不折返', () => {
  for (const character of ['dad','mom','sister','little']) for (const facing of [-1,1]) {
    const player = { x: 0, y: 0, facing };
    const [wave] = fireCourseAttack(player, 0, bounds, character);
    if (wave.isWindingUp) stepAdventureWave(wave, [], [], .15, .15, player);
    // 第三发放在飞来骨出手时的旋转范围上方。
    const shots = [shot(7*facing), { ...shot(-2*facing), previousX: 4*facing }, shot(2*facing, 5)];
    const target = monster(5*facing);
    const result = stepAdventureWave(wave, [target], [], .25, .4, player, shots);
    assert.deepEqual(shots.map(s => s.isActive), [true, false, true], character);
    assert.ok(wave.clash && !wave.isActive && !wave.burst && !wave.isReturning);
    assert.deepEqual(result, { hits: [], spawned: [] });
    assert.equal(target.hp, 100);
  }
});

test('放大后飞来骨一离手就能挡住上方的近弹，后面的迎面弹仍在', () => {
  const player = { x:0, y:0, facing:1 };
  const [wave] = fireCourseAttack(player, 0, bounds, 'sister');
  stepAdventureWave(wave, [], [], .15, .15, player);
  const shots = [shot(7), { ...shot(-2), previousX:4 }, shot(2, 4)];
  stepAdventureWave(wave, [monster(5)], [], .25, .4, player, shots);
  assert.deepEqual(shots.map(s => s.isActive), [true, true, false]);
  assert.ok(wave.clash && !wave.isActive && !wave.isReturning);
});

test('雪花先打到近处小怪后消失，后排不受伤', () => {
  const player = { x: 0, y: 0, facing: 1 };
  const [wave] = fireCourseAttack(player, 0, bounds, 'dad');
  const targets = [{...monster(8),hp:120}, monster(2)];
  const hostile = { ...shot(5,1.5), bossId: 10 };
  stepAdventureWave(wave, targets, [], .3, .3, player, [hostile]);
  assert.deepEqual(targets.map(e => e.hp), [120, 73]);
  assert.equal(wave.isActive, false);
  assert.equal(hostile.isActive, true);
});

test('爸爸原地连发，挡住迎面弹后仍有雪花能打到小怪', () => {
  // 用固定节奏模拟多只怪轮流发射，覆盖旧雪花的 0.70 秒间隔和 0.50 秒的出手下限。
  for (const gap of [84, 60]) {
    const player = { x: 0, y: 0, facing: 1 };
    const enemy = monster(10);
    const dt = 1 / 120;
    let waves = [], shots = [], clashes = 0;
    for (let frame = 0; frame < 6 * 120 && !enemy.isDefeated; frame++) {
      const time = frame * dt;
      if (frame % gap === 0) shots.push({ ...shot(enemy.x), vx: -5 });
      stepAdventureEnemies([], [player], dt, time, shots);
      waves.push(...fireCourseAttack(player, time, bounds, 'dad'));
      for (const wave of waves) {
        stepAdventureWave(wave, [enemy], [], dt, time, player, shots);
        if (wave.clash) clashes++;
      }
      waves = waves.filter(w => w.isActive);
      shots = shots.filter(s => s.isActive);
    }
    assert.ok(clashes >= 3, '保留雪花与敌弹一对一抵消');
    assert.ok(enemy.hp < 100, `每 ${gap / 120} 秒一发时不应持续僵持`);
  }
});

test('回程飞来骨对冲后不会接回。漏过的敌弹仍能打中角色', () => {
  const player = { x: 0, y: 0, facing: 1 };
  const [wave] = fireCourseAttack(player, 0, bounds, 'sister');
  stepAdventureWave(wave, [], [], .65, .65, player);
  const hostile = shot(12);
  stepAdventureWave(wave, [], [], .25, .9, player, [hostile]);
  assert.ok(wave.isReturning && !wave.isActive && !hostile.isActive);
  assert.equal(player.caughtAt, undefined);

  const g = headless('room', 'course-forest');
  const p = g.players[0];
  p.protection = 0;
  g.waves = fireCourseAttack(p, g.elapsed, bounds, 'dad');
  const snow = g.waves[0];
  stepAdventureWave(snow, [], [], .15, .15, p);
  g.enemyShots = [shot(snow.x, snow.y)];
  run(g, 1/120);
  assert.equal(g.survival.hp, 100);
  assert.ok(!g.waves.length && !g.enemyShots.length);
  g.enemyShots = [shot(p.x + .4, p.y + .8)];
  run(g, 1/120);
  assert.ok(g.survival.hp < 100);
});

function roundTrip(record, state) {
  const saved = new Map();
  const storage = { removeItem:k => saved.delete(k), setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null };
  writeAdventure(record, state, storage);
  return readAdventure(storage)?.state;
}

test('四人选角后在出手时存档，继续后保留血条和同一轮的三路追踪', () => {
  const {run: record, state: initial} = roomFixture('room','course-forest');
  for (const [id, attack] of Object.entries(COURSE_ATTACKS)) {
    const game = headless('room','course-forest');
    game.restoreState({...initial, survival:newSurvival(id)});
    game.adventure.rainbowRemaining = 15;
    game.attackPresses.add('KeyJ');
    run(game,.06);
    const state = roundTrip(record,game.exportState());
    assert.ok(state, id);
    const next = headless('room','course-forest');
    next.restoreState(state);
    assert.deepEqual([next.survival.character,next.survival.hp,next.survival.maxHp],[id,attack.hp,attack.hp]);
    assert.equal(next.waves.length,3);
    assert.ok(next.waves.every(w => w.kind === attack.kind && w.isWindingUp && w.volley === next.waves[0].volley));
    run(next,.12);
    assert.ok(next.waves.some(w => !w.isWindingUp));
  }
});

test('六位首领会预告、出招。保存后继续同一场战斗，复活回场外并保留首领剩余血量', () => {
  const names = new Set(), patterns = new Set();
  for (const stage of COURSE_LEVELS) {
    const g = headless('room', stage.id), p = g.players[0];
    const [arena] = g.world.bossArenas;
    const boss = g.world.enemies[arena.bossId-1];
    names.add(boss.name);
    patterns.add(boss.patterns.join(','));
    standOnScene(g, 9);
    g.survival.character = p.character = 'dad';
    g.keys.add('KeyJ');
    run(g, 2, () => bossStatus(g.world, g.elapsed)?.warning);
    assert.ok(bossStatus(g.world, g.elapsed).warning && boss.hp === boss.maxHp, stage.id);
    const { run: record } = roomFixture('room', stage.id);
    const state = roundTrip(record, g.exportState());
    assert.ok(state, stage.id);
    const next = headless('room', stage.id);
    next.restoreState(state);
    const restored = next.world.enemies[boss.id - 1];
    assert.equal(restored.hp, boss.hp);
    assert.equal(restored.attackTime, boss.attackTime);
    assert.equal(restored.warningX, boss.warningX);
    next.keys.add('KeyJ');
    const stages = new Set();
    const id = next.world.course.id;
    run(next, 40, () => {
      stages.add(restored.attackStage);
      const body = next.players[0].painted;
      next.players[0].protection = 1;
      if (id === 'sky') next.keys.add('Space');
      if (id === 'castle' && body && restored.paintedU != null) {
        const want = restored.progress === 0 ? -1 : 1;
        const side = Math.sign(body.u - restored.paintedU) || 1;
        next.keys.delete('KeyA');
        next.keys.delete('KeyD');
        if (side !== want) next.keys.add(want < 0 ? 'KeyA' : 'KeyD');
        else if (restored.attackStage === 'attack' && body.grounded) next.jumps[0] = true;
      } else if (body?.grounded && (restored.attackStage === 'attack' || restored.attackStage === 'warning')) {
        next.jumps[0] = true;
      }
      return restored.hp < restored.maxHp && restored.attackStage === 'weak';
    });
    assert.ok(stages.has('weak') && restored.hp < restored.maxHp, stage.id);
    const resumed = roundTrip(record,next.exportState());
    assert.equal(resumed.enemies.at(-1).hp,restored.hp);
    assert.equal(resumed.enemies.at(-1).attackStage,'weak');
    next.players[0].protection = 0;
    const hp = restored.hp;
    next.hurt(false, 200);
    assert.ok(next.revive());
    assert.equal(next.players[0].painted.scene, 8, stage.id);
    assert.equal(next.players[0].safe.id, arena.checkpointId, stage.id);
    assert.ok(next.players[0].safe?.isCheckpoint);
    assert.ok(restored.isDormant && restored.hp === hp && !next.enemyShots.length);
  }
  assert.equal(names.size, 6);
  assert.equal(patterns.size, 6);
});

test('旧版通关局沿用原分数，不补首领分。新版没有击败首领不能保存通关', () => {
  const { run: record, state } = roomFixture('room', 'course-forest');
  const { world } = headless('room', 'course-forest');
  record.status = 'completed';
  state.isCompleted = true;
  state.courseRevision = 2;
  const gate = world.platforms.find(p => p.isBossCheckpoint);
  Object.assign(state.players[0], { safeId: gate.id, safeX: gate.x });
  assert.equal(roundTrip(record, state), undefined);
  state.enemies.length = world.course.previousEnemyCount;
  assert.deepEqual(roundTrip(record,state).defeatedIds, []);
});

test('旧首领场地存档回到战前旗，保留已打掉的血量，已获胜的局到终点', () => {
  for (const stage of COURSE_LEVELS) for (const done of [false,true]) {
    const { run:record,state } = roomFixture('room',stage.id);
    const {world} = headless('room',stage.id);
    const [a] = world.bossArenas;
    delete state.arenaRevision;
    const boss = state.enemies.at(-1);
    Object.assign(boss,{hp:done ? 0 : 37,isDormant:false,isDefeated:done,x:a.left+16});
    if (done) state.defeatedIds.push(boss.id);
    Object.assign(state.players[0],{safeId:a.checkpointId+2,safeX:a.left+18});
    const restored = roundTrip(record,state);
    assert.equal(restored.players[0].safeId,done ? a.exitId : a.checkpointId);
    assert.equal(restored.enemies.at(-1).hp,boss.hp);
    assert.equal(restored.enemies.at(-1).isDormant,!done);
    assert.deepEqual(roundTrip(record,restored).enemies,restored.enemies);
  }
});

test('六场地形各不相同，站在入口只按攻击不能过关', () => {
  const shapes = new Set();
  for (const stage of COURSE_LEVELS) {
    const g = headless('room',stage.id);
    const boss = g.world.enemies.at(-1);
    shapes.add(JSON.stringify(PAINTED_ROUTES[stage.courseWorld][8]));
    standOnScene(g, 9);
    g.keys.add('KeyJ');
    run(g, 2);
    assert.ok(!boss.isDormant && boss.hp === boss.maxHp, stage.id);
    assert.equal(g.isCompleted, false, stage.id);
  }
  assert.equal(shapes.size,6);
});
