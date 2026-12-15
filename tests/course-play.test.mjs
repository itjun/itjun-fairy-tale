import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { fireCourseAttack, courseSurvival, courseAdventure } from '../src/game/course-play.js';
import { stepAdventureWave } from '../src/game/adventure-combat.js';
import { newSurvival, bloomAtHit } from '../src/game/characters.js';
import { saveProjectiles, restoreProjectiles } from '../src/game/projectile-state.js';
import { takeRoomSupply } from '../src/game/hazards.js';
import { recordAlbum, emptyAlbum, albumPieces, mergeAlbums, isValidAlbum } from '../src/album/album.js';
import { headless, run } from './helpers/headless-engine.mjs';

const bounds = { left: -18, right: 18 };
const hero = () => ({ x: 0, y: 0, facing: 1 });
const target = x => ({ id: x, x, y: 0, width: 1.5, height: 2, combatVersion: 2, hp: 100 });

test('四人各有一招，按住连发。彩虹加宽光波，其他招式变三发', () => {
  for (const [id, kind] of Object.entries({ dad: 'blade', mom: 'bubble', sister: 'boomerang', little: 'moonblade' })) {
    const game = headless('room', 'course-forest');
    game.survival = newSurvival(id);
    game.keys.add('KeyJ');
    run(game, .2);
    assert.deepEqual(game.waves.map(w => w.kind), [kind]);
    run(game, .22);
    assert.ok(game.waves.some(w => w.age < .1));
    assert.equal(game.survival.attacks, 0);
    const burst = fireCourseAttack(hero(), 0, bounds, id, true);
    if (id === 'dad') assert.ok(burst[0].radius > 1);
    else assert.equal(burst.length, 3);
  }
});

test('飞来骨去回各打一次，读档后仍回到移动中的姐姐手上', () => {
  const player = hero(), enemies = [target(3), target(6)];
  let [wave] = fireCourseAttack(player, 0, bounds, 'sister');
  const hits = [];
  for (let i = 0; i < 140 && wave.isActive; i++) {
    if (i === 8 || i === 42 || i === 98) [wave] = restoreProjectiles(saveProjectiles([wave], [])).waves;
    if (i === 58) player.x = -2;
    const result = stepAdventureWave(wave, enemies, [], 1/120, i/120, player);
    hits.push(...result.hits.map(hit => hit.enemy.id));
  }
  assert.deepEqual(hits, [3,6,6,3]);
  assert.equal(wave.isActive, false);
  assert.ok(Math.abs(wave.x - player.x) < .01);
});

test('飞来骨向左右追上移动中的高处小怪，再往下追下一只，到屏幕边才回手', () => {
  for (const facing of [-1, 1]) {
    const player = { ...hero(), facing };
    const high = { ...target(8 * facing), y: 3 };
    const low = { ...target(16 * facing), y: -2 };
    let [wave] = fireCourseAttack(player, 0, bounds, 'sister');
    const hits = [];
    for (let i = 0; i < 100 && !wave.isReturning; i++) {
      if (i === 29) [wave] = restoreProjectiles(saveProjectiles([wave], [])).waves;
      high.y += .04;
      high.x += facing * .025;
      const result = stepAdventureWave(wave, [low, high], [], 1/120, i/120, player);
      hits.push(...result.hits.map(h => h.enemy.id));
    }
    assert.deepEqual(hits, [high.id, low.id]);
    assert.ok(Math.abs(wave.x - 18 * facing) < .01);
    assert.ok(wave.isReturning);
    player.y = 4;
    for (let i = 0; i < 80 && wave.isActive; i++) stepAdventureWave(wave, [high, low], [], 1/120, 1+i/120, player);
    assert.ok(!wave.isActive);
    assert.ok(Math.hypot(wave.x - player.x, wave.y - player.y - 1.05) < .01);
  }
});

test('飞来骨忽略身后、屏外和藏起来的小怪，目标消失后能改追下一只', () => {
  const player = hero();
  const [wave] = fireCourseAttack(player, 0, { ...bounds, bottom: -6, top: 7 }, 'sister');
  const ignored = [
    { ...target(-4), y: 3 }, { ...target(4), y: 8 }, { ...target(22), y: 4 },
    { ...target(5), y: 3, isHidden: true }, { ...target(6), y: 3, isDormant: true },
    { ...target(7), y: 3, isDefeated: true },
  ];
  stepAdventureWave(wave, ignored, [], .2, .2, player);
  assert.equal(wave.y, 1.05);
  const high = { ...target(10), y: 4 }, low = { ...target(15), y: -4 };
  const enemies = [...ignored, high, low];
  stepAdventureWave(wave, enemies, [], .04, .24, player);
  assert.ok(wave.y > 1.05);
  high.isHidden = true;
  for (let i = 0; i < 50 && !wave.isReturning; i++) stepAdventureWave(wave, enemies, [], 1/120, .24+i/120, player);
  assert.equal(low.hp, 76);
  assert.equal(high.hp, 100);
});

test('姐姐引臂时还没出手，甩出时跟随跳跃高度，朝按键时的方向飞', () => {
  const player = hero(), enemy = target(1.5);
  const [wave] = fireCourseAttack(player, 0, bounds, 'sister');
  player.x = 1;
  player.facing = -1;
  stepAdventureWave(wave, [enemy], [], .08, .08, player);
  assert.equal(enemy.hp, 100);
  player.y = 3;
  stepAdventureWave(wave, [enemy], [], .1, .18, player);
  assert.ok(wave.x > player.x && wave.y > player.y);
  assert.equal(enemy.hp, 100);
});

test('飞来骨左右都飞到当前画面边缘再回来，跟随镜头和窗口变化，彩虹三发也一样', () => {
  for (const facing of [-1, 1]) {
    const game = headless('room', 'course-forest');
    game.survival = newSurvival('sister');
    game.adventure.rainbowRemaining = 10;
    const player = game.players[0];
    player.facing = facing;
    game.cameraX = player.x;
    game.camera.right = 16;
    game.attackPresses.add('KeyJ');
    run(game, .22);
    assert.equal(game.waves.length, 3);
    game.cameraX += facing * 4;
    game.camera.right = 24;
    const edge = game.cameraX + facing * game.camera.right;
    run(game, 1, () => game.waves.some(w => w.isReturning));
    assert.equal(game.waves.length, 3);
    for (const wave of game.waves) {
      assert.equal(wave.isReturning, true);
      assert.ok(Math.abs(wave.x - edge) < .01);
    }
    run(game, 1);
    assert.equal(game.waves.length, 0);
  }
});

test('彩虹三发只在甩出时响一次，暂停和读档不抢先出手或重复发声', () => {
  const game = headless('room', 'course-forest');
  game.survival = newSurvival('sister');
  game.adventure.rainbowRemaining = 10;
  const sounds = [];
  game.callbacks.onSound = sound => { if (sound === 'boomerang:fire') sounds.push(sound); };
  game.attackPresses.add('KeyJ');
  run(game, .08);
  game.pause(true);
  run(game, 1);
  const saved = game.exportState();
  assert.equal(sounds.length, 0);
  game.restoreState(saved);
  game.pause(false);
  run(game, .12);
  assert.equal(sounds.length, 1);
  assert.equal(game.waves.length, 3);
  game.restoreState(game.exportState());
  run(game, .2);
  assert.equal(sounds.length, 1);
});

test('爸爸的光波贯穿，妈妈的泡泡开花减速，妹妹的月牙追向高台', () => {
  const player = hero(), enemies = [target(3), target(6)];
  const shoot = id => fireCourseAttack(hero(), 0, bounds, id)[0];
  assert.equal(stepAdventureWave(shoot('dad'), enemies, [], .2, .2, player).hits.length, 2);
  const wave = shoot('mom');
  const { hits } = stepAdventureWave(wave, enemies, [], .2, .2, player);
  bloomAtHit(wave, hits, enemies, .2);
  assert.equal(enemies[1].slowUntil, 2.2);
  const crescent = shoot('little');
  stepAdventureWave(crescent, [{...target(5), y: 3}], [], .03, .03, player);
  assert.ok(crescent.headingY > 0);
});

test('六图各三种怪，八块主路画片和三块藏路画片，固定补给不重领，画册按地点合并', () => {
  let album = emptyAlbum();
  for (const stage of COURSE_LEVELS) {
    const world = buildCourseWorld(42, stage);
    assert.equal(new Set(world.enemies.filter(e => !e.isBoss).map(e=>e.kind)).size, 3);
    assert.deepEqual(world.supplies, buildCourseWorld(110, stage).supplies);
    const pieces = world.supplies.filter(s => s.kind === 'piece');
    assert.equal(pieces.length, 11);
    assert.equal(pieces.filter(p => world.platforms[p.platformId].isSecret).length, 3);
    const claimed = [], state = newSurvival();
    for (const item of world.supplies) {
      const safe = world.platforms[item.platformId];
      assert.ok(!safe.isMoving && !safe.isCrumbling && !safe.isCheckpoint && !safe.slope);
      const take = () => takeRoomSupply(world, claimed, {x:item.x,y:safe.y,safe}, state);
      if (item.kind === 'medkit') {
        assert.equal(take(), null);
        state.hp = 50;
      }
      assert.equal(take(), item);
      assert.equal(take(), null);
      if (item.kind === 'piece') {
        const event = { type:'piece', id:item.id };
        album = recordAlbum(album,event).album;
        assert.equal(recordAlbum(album,event).gained, 0);
      }
    }
    assert.equal(state.hp, 100);
    assert.equal(state.lives, 6);
  }
  assert.equal(albumPieces(mergeAlbums(album,album)), 66);
  assert.ok(isValidAlbum(album));
  assert.ok(!isValidAlbum({...album,coursePieces:['piece:forest:11']}));
});

test('旧局按比例保留血量与命数，清掉搭配。拾取、打怪和通关都不再发强化', () => {
  const saved = {...newSurvival('dad'), hp: 80, maxHp: 160, lives: 3, attacks: 3, shieldRemaining: 12};
  assert.deepEqual(courseSurvival(saved), {...newSurvival('dad'), hp: 50, lives: 3});
  const game = headless('room','course-forest');
  game.survival = courseSurvival(saved);
  game.adventure = courseAdventure(game.seed,{cycle:4, upgrades:{feather:1}, rainbowRemaining:12});
  game.hurt(false, 10);
  assert.equal(game.survival.hp,40);
  assert.equal(game.adventure.cycle,1);
  assert.deepEqual(game.adventure.upgrades,{});
  const growth = structuredClone(game.adventure.growth);
  for (const t of game.world.treasures) {
    const ground = game.platforms[t.platformId];
    Object.assign(game.players[0], {ground, safe:ground, x:t.x, y:ground.y, isGrounded:true});
    run(game,1/120);
  }
  assert.ok(game.adventure.rainbowRemaining > 14);
  const remaining = game.adventure.rainbowRemaining;
  game.pause(true);
  run(game, 2);
  assert.equal(game.adventure.rainbowRemaining, remaining);
  game.pause(false);
  for (const enemy of game.world.enemies) if (!enemy.isBoss) game.rewardEnemy(enemy);
  assert.equal(game.combatLoot.pendingId, null);
  assert.equal(game.adventure.resources.balance, 0);
  const ground = game.world.finish;
  Object.assign(game.players[0], {ground, safe:ground, x:ground.x, y:ground.y, isGrounded:true});
  run(game,1/120);
  assert.ok(!game.isCompleted);
  const boss = game.world.enemies.find(e => e.isBoss);
  Object.assign(boss, { hp: 0, isDefeated: true });
  game.rewardEnemy(boss);
  run(game,1/120);
  assert.ok(game.isCompleted);
  assert.equal(game.journey.pending, null);
  assert.deepEqual(game.adventure.growth, growth);
});

test('每张地图分八段，每段有四到六只怪，每张图四只精英，避开旗子、补给和陷阱', () => {
  for (const stage of COURSE_LEVELS) {
    const world = buildCourseWorld(42, stage);
    const enemies = world.enemies.filter(e => !e.isBoss);
    const elites = enemies.filter(e => e.isElite);
    assert.equal(elites.length, 4);
    assert.deepEqual(new Set(elites.map(e => e.trait)), new Set(['fast','big','shield']));
    assert.ok(elites.every(e => e.hp >= 54 && e.showBar));
    const perKind = stage.courseWorld === 'snow' ? 14 : 12;
    assert.equal(enemies.length, perKind * 3, stage.name);
    const occupied = new Set([...world.hazards, ...world.supplies, ...world.treasures].map(o => o.platformId));
    for (const group of Object.values(Object.groupBy(enemies, e => e.kind))) {
      assert.equal(group.length, perKind);
    }
    assert.deepEqual(world.rooms[0].enemyIds, enemies.map(e => e.id));
    for (const e of enemies) {
      const p = world.platforms[e.platformId];
      assert.ok(!e.isDormant && !e.isDefeated && e.wave === 0);
      assert.ok(!p.isCheckpoint && !p.isSecret && !p.slope && !occupied.has(p.id), stage.name + p.id);
      assert.ok(e.minX < p.x && p.x < e.maxX);
      occupied.add(p.id);
    }
    const xs = enemies.map(e => e.x).sort((a,b) => a-b);
    let start = world.start.x;
    for (const end of world.supplies.filter(s => s.kind === 'piece' && !world.platforms[s.platformId].isSecret)) {
      const count = xs.filter(x => x > start && x < end.x).length;
      assert.ok(count >= 4 && count <= 6, stage.name + ' ' + end.id);
      start = end.x;
    }
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i-1] >= 7 && xs[i] - xs[i-1] <= 60, stage.name);
  }
});
