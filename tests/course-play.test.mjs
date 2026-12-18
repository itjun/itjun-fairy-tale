import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { fireCourseAttack, courseSurvival, courseAdventure } from '../src/game/course-play.js';
import { createPlayer, stepPlayer } from '../src/game/physics.js';
import { stepAdventureWave } from '../src/game/adventure-combat.js';
import { newSurvival, COURSE_ATTACKS, isValidSurvival } from '../src/game/characters.js';
import { saveProjectiles, restoreProjectiles } from '../src/game/projectile-state.js';
import { takeRoomSupply } from '../src/game/hazards.js';
import { recordAlbum, emptyAlbum, albumPieces, mergeAlbums, isValidAlbum } from '../src/album/album.js';
import { headless, run } from './helpers/headless-engine.mjs';
import { playPainted } from './helpers/painted-run.mjs';
import { ensurePaintedPlayer, placePaintedPlayer } from '../src/game/painted-course.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';

const bounds = { left: -18, right: 18 };
const hero = () => ({ x: 0, y: 0, facing: 1 });
const target = x => ({ id: x, x, y: 0, width: 1.5, height: 2, combatVersion: 2, hp: 100 });

test('四人按各自的间隔连发，彩虹都变三发，跳得高的血条短', () => {
  for (const [id, kind, damage, interval, hp, jump] of [
    ['dad','snowflake',27,.45,120,100], ['mom','fireball',18,.30,110,107],
    ['sister','boomerang',30,.55,100,114], ['little','moonblade',24,.40,90,121],
  ]) {
    const game = headless('room','course-forest');
    game.pause(true);
    game.elapsed=game.players[0].nextShot=0;
    assert.equal(game.selectCharacter(id),true);
    assert.equal(game.players[0].character,id);
    game.pause(false);
    assert.equal(game.survival.maxHp,hp);
    assert.equal(game.survival.hp,hp);
    assert.ok(isValidSurvival(game.survival));
    game.keys.add('KeyJ');
    run(game, .2);
    assert.deepEqual(game.waves.map(w=>w.kind), [kind]);
    assert.equal(game.waves[0].damage, damage);
    assert.equal(COURSE_ATTACKS[id].interval,interval);
    // 飞来骨按两次回程中一次估算，四人的基础输出都以每秒 60 点为准。
    const average = damage + (COURSE_ATTACKS[id].returnDamage ?? 0) / 2;
    assert.ok(Math.abs(average / interval - 60) < 1e-6);
    run(game,(Math.round(interval*120)-24)/120);
    assert.ok(!game.waves.some(w=>w.age<.01));
    run(game,2/120);
    assert.ok(game.waves.some(w=>w.age<.01));
    assert.equal(game.survival.attacks,0);
    assert.equal(fireCourseAttack(hero(),0,bounds,id,true).length,3);
    const floor={id:0,x:0,y:0,width:10};
    const p={...createPlayer(floor),character:id,isCourse:true};
    const input={direction:0,jump:true};
    stepPlayer(p,input,[floor],1/120);
    assert.ok(Math.abs((p.vy+23/120)**2/12.6**2-jump/100)<1e-6);
    stepPlayer(p,input,[floor],1/120);
    assert.equal(p.vy,12.6-23/120);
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
  assert.deepEqual(enemies.map(e=>e.hp),[64,64]);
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

test('飞来骨能拐回来追近处高低差大的敌人，越过目标的横坐标也不丢失', () => {
  for (const facing of [-1, 1]) for (const y of [-6, 7]) {
    const player = { ...hero(), facing };
    const enemy = { ...target(2 * facing), y, isBoss: y > 0 };
    let [wave] = fireCourseAttack(player, 0, { ...bounds, bottom: -10, top: 10 }, 'sister');
    let isHitOnWayOut = false, isPastTarget = false;
    for (let i = 0; i < 180 && wave.isActive; i++) {
      if (!wave.isReturning) enemy.x -= facing * .015;
      else player.x -= facing * .04;
      const result = stepAdventureWave(wave, [enemy], [], 1/120, i/120, player);
      if (wave.isReturning) continue;
      if (result.hits.length) isHitOnWayOut = true;
      if (!isHitOnWayOut && !isPastTarget && (wave.x - enemy.x) * facing > 0) {
        isPastTarget = true;
        assert.equal(wave.targetId, enemy.id);
        [wave] = restoreProjectiles(saveProjectiles([wave], [])).waves;
      }
    }
    assert.ok(isPastTarget && isHitOnWayOut);
    assert.ok(player.caughtAt > 0);
    assert.ok(Math.hypot(wave.x - player.x, wave.y - player.y - 1.05) < .01);
  }
});

test('飞来骨忽略屏外和藏起来的小怪，目标消失后能改追下一只', () => {
  const player = hero();
  const [wave] = fireCourseAttack(player, 0, { ...bounds, bottom: -6, top: 7 }, 'sister');
  const ignored = [
    { ...target(4), y: 8 }, { ...target(22), y: 4 },
    { ...target(5), y: 3, isHidden: true }, { ...target(6), y: 3, isDormant: true },
    { ...target(7), y: 3, isDefeated: true },
  ];
  stepAdventureWave(wave, ignored, [], .2, .2, player);
  assert.ok(ignored.every(enemy => enemy.hp === 100));
  assert.equal(wave.targetId ?? null, null);
  const high = { ...target(10), y: 4 }, low = { ...target(15), y: -4 };
  const enemies = [...ignored, high, low];
  stepAdventureWave(wave, enemies, [], .04, .24, player);
  assert.ok(wave.y > wave.gripY);
  high.isHidden = true;
  for (let i = 0; i < 50 && !wave.isReturning; i++) stepAdventureWave(wave, enemies, [], 1/120, .24+i/120, player);
  assert.equal(low.hp, 70);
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

test('飞来骨左右都追原画上的小怪，不在旧镜头边上折返，彩虹三发也一样', () => {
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
    run(game, .5);
    assert.equal(game.waves.length, 3);
    for (const wave of game.waves) {
      assert.ok(wave.isActive);
      assert.ok(Math.abs(wave.x - edge) > 1);
    }
    run(game, 2);
    assert.ok(game.waves.some(wave => wave.targetId != null) || game.world.enemies.some(enemy => !enemy.isBoss && enemy.hp < enemy.maxHp));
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

test('四人的跳台武器先追最近的小怪，弱点出现后改追首领', () => {
  for (const id of ['dad', 'mom', 'little', 'sister']) {
    const expected = -1;
    const enemies=[target(5),{...target(12),hp:150},{...target(8),y:5},target(-1)];
    const [w]=fireCourseAttack(hero(),0,bounds,id);
    stepAdventureWave(w,enemies,[],.16,.16,hero());
    assert.equal(w.targetId,expected);
    const boss={...target(15),y:2,isBoss:true,attackStage:'weak'};
    stepAdventureWave(w,[...enemies,boss],[],.01,.17,hero());
    assert.equal(w.targetId,boss.id);
    boss.isHidden=true;
    for(let i=0;i<180 && w.isActive;i++) stepAdventureWave(w,enemies,[],1/120,.17+i/120,hero());
    if(id==='sister')continue;
    assert.ok(enemies.some(e => e.hp < (e.id === 12 ? 150 : 100)), id);
  }
});

test('彩虹分头追，存读档后同一目标每轮只算一次，飞来骨回程补 6 点',()=>{
  for(const id of Object.keys(COURSE_ATTACKS)){
    let waves=fireCourseAttack(hero(),0,bounds,id,true);
    const targets=[target(6),{...target(9),y:4},target(13)];
    for(const w of waves)stepAdventureWave(w,targets,[],.16,.16,hero());
    assert.equal(new Set(waves.map(w=>w.targetId)).size,3);
    const enemy=targets[0];
    for(let i=0;i<360;i++){
      if(i===5||i===35||i===62)waves=restoreProjectiles(JSON.parse(JSON.stringify(saveProjectiles(waves,[])))).waves;
      for(const w of waves)stepAdventureWave(w,[enemy],[],1/120,.16+i/120,hero());
    }
    assert.equal(enemy.hp,100-COURSE_ATTACKS[id].damage-(id==='sister'?6:0),id);
  }
});

test('六图路边爱心满血也能捡，受伤最多回 50，读档后不能重领', () => {
  for (const stage of COURSE_LEVELS) {
    const hearts = buildCourseWorld(42, stage).supplies.filter(item => item.kind === 'medkit');
    assert.ok(hearts.length > 0);
    for (const heart of hearts) for (const hp of [100, 20, 95]) {
      const game = headless('room', stage.id);
      const live = game.world.supplies.find(item => item.id === heart.id);
      for (const item of game.world.supplies) {
        if (item.id === live.id) continue;
        item.painted = { scene: live.painted.scene === 1 ? 2 : 1, u: -400, v: -400 };
      }
      placePaintedPlayer(game.players[0], live.painted, game.platforms[live.platformId]);
      game.survival.hp = hp;
      run(game, 1 / 60);
      assert.equal(game.supplyViews.get(heart.id).visible, false, heart.id);
      assert.deepEqual(game.claimedSupplies, [heart.id]);
      assert.equal(game.survival.hp, Math.min(hp + 50, game.survival.maxHp));
      assert.equal(game.survival.lives, 5);

      const resumed = headless('room', stage.id);
      resumed.restoreState(game.exportState());
      for (const item of resumed.world.supplies) {
        if (item.id !== heart.id) item.painted = { scene: 1, u: -400, v: -400 };
      }
      assert.equal(resumed.supplyViews.get(heart.id).visible, false);
      resumed.survival.hp = 30;
      run(resumed, 1 / 60);
      assert.equal(resumed.survival.hp, 30);
      assert.deepEqual(resumed.claimedSupplies, [heart.id]);
    }
  }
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
      const take = () => takeRoomSupply(world, claimed, {x:item.x,y:safe.y,z:item.z || 0,safe}, state);
      if (item.kind === 'medkit') state.hp = 50;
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
  assert.deepEqual(courseSurvival(saved), {...newSurvival('dad'), hp: 60, maxHp:120, lives: 3});
  const game = headless('room','course-forest');
  game.survival = courseSurvival(saved);
  game.adventure = courseAdventure(game.seed,{cycle:4, upgrades:{feather:1}, rainbowRemaining:12});
  game.hurt(false, 10);
  assert.equal(game.survival.hp,50);
  assert.equal(game.adventure.cycle,1);
  assert.deepEqual(game.adventure.upgrades,{});
  const growth = structuredClone(game.adventure.growth);
  for (const t of game.world.treasures) {
    placePaintedPlayer(game.players[0], t.painted, game.platforms[t.platformId]);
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
  const pushExit = () => {
    const lines = PAINTED_ROUTES.forest[8];
    const line = lines[lines.length - 1];
    const tip = line[line.length - 1];
    const prev = line[line.length - 2];
    const dx = tip[0] - prev[0];
    const dy = tip[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    placePaintedPlayer(game.players[0], { scene: 9, u: tip[0] - dx / len * 6, v: tip[1] - dy / len * 6 });
    game.keys.clear();
    game.keys.add(Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'KeyD' : 'KeyA') : (dy >= 0 ? 'KeyS' : 'KeyW'));
    game.survival.phase = 'alive';
    game.isPaused = false;
    run(game, .5);
  };
  pushExit();
  assert.ok(!game.isCompleted);
  const boss = game.world.enemies.find(e => e.isBoss);
  Object.assign(boss, { hp: 0, isDefeated: true });
  game.rewardEnemy(boss);
  pushExit();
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
    // 抓藤、滑索、暗河等连续动作期间没有地面可供巡逻。
    const { basins, rivers = [] } = world.course;
    const gaps = [...basins, ...rivers.map(r => ({ left: r.x, right: r.end }))];
    for (let i = 1; i < xs.length; i++) {
      const distance = xs[i] - xs[i-1];
      const crossing = gaps.reduce((sum, g) => sum + Math.max(0, Math.min(xs[i], g.right) - Math.max(xs[i-1], g.left)), 0);
      assert.ok(distance >= 7 && distance - crossing <= 60, stage.name);
    }
  }
});

test('四位家人按原画路面真实通关', () => {
  const marks = {
    forest: used => used.vine,
    cave: used => used.sand || used.light,
    mushroom: used => used.bounce,
    snow: used => used.rope || used.glide,
    sky: used => used.glide,
    castle: used => used.bell,
  };
  for (const who of ['sister', 'mom', 'little', 'dad']) {
    for (const stage of COURSE_LEVELS) {
      const game = headless('room', stage.id);
      game.players[0].character = who;
      game.survival = courseSurvival(newSurvival(who));
      ensurePaintedPlayer(game.world, game.players[0]);
      const result = playPainted(game, stage.courseWorld);
      const label = `${who} ${stage.courseWorld} 第${result.scene}幅 hp ${result.hp} 首领 ${result.boss}`;
      assert.equal(result.done, true, label);
      assert.equal(result.boss, 0, label);
      assert.equal(result.scene, 9, label);
      assert.ok(marks[stage.courseWorld](result.used), label + ' ' + JSON.stringify(result.used));
    }
  }
});
