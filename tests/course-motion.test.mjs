import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera } from 'three';
import { playArena } from './helpers/arena-controls.mjs';
import { headless, run } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { rescue, RULES } from '../src/game/physics.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { keyLit, ropeHeight } from '../src/game/course-motion.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { courseSurvival } from '../src/game/course-play.js';
import { newSurvival } from '../src/game/characters.js';

function start(id, who = 'sister') {
  const game = headless('room', 'course-' + id);
  const p = game.players[0];
  p.character = who;
  game.survival = courseSurvival(newSurvival(who));
  game.keys.add('KeyD');
  return { game, p, course: game.world.course };
}

for (const who of ['dad','mom','sister','little']) {
  test(who + ' 从起点连借两颗星，落在水晶顶。长按不重复触发', () => {
    const {game, p, course} = start('cave', who);
    const [a, b] = course.lights;
    run(game, 4, () => p.stream);
    game.keys.delete('KeyD');
    run(game, 1);
    assert.ok(p.stream && !p.vx);
    game.keys.add('KeyD');
    run(game, 10, () => p.x >= a.x - 4.5);
    game.keys.add('Space');
    game.jumps[0] = true;
    run(game, 1, () => p.x >= a.x - 1);
    assert.equal(p.usedLight, null);
    game.jumps[0] = true;
    run(game, 1, () => p.x >= b.x - .3);
    assert.equal(p.usedLight, a);
    game.jumps[0] = true;
    run(game, .25);
    assert.equal(p.usedLight, b);
    run(game, 1, () => p.isGrounded);
    assert.equal(p.ground.surface, 'crystal');
    assert.equal(p.isAirJumpUsed, false);
    assert.equal(p.recoveries, 0);
  });

  test(who + ' 加速下坡，提前起跳和自动离绳都能接上四段滑索', () => {
    for (const lead of [0, 2.5]) {
      const {game,p,course} = start('snow', who);
      const ropes = course.ropes.filter(r => !r.inArena && !r.launchX).slice(-4);
      const first = ropes[0], roof = game.platforms.find(q => q.x > first.x && q.surface === 'roof');
      const slope = game.platforms.findLast(q => q.x < first.x);
      rescue(p, slope, slope.x - 5);
      run(game, 2, () => p.x >= first.x - 3);
      assert.ok(p.vx > 10);
      game.jumps[0] = true;
      const seen = new Set();
      run(game, 9, () => {
        if (p.rope) {
          assert.ok(Math.abs(p.y - ropeHeight(p.rope, p.x)) < .001);
          seen.add(p.rope);
          if (p.rope.end - p.x < lead) game.jumps[0] = true;
        }
        return p.ground === roof;
      });
      assert.deepEqual([...seen], ropes);
      assert.equal(p.ground, roof);
    }
  });

  test(who + ' 起跳后按住乘风，松开就落在第二座岛上', () => {
    const {game,p,course} = start('sky', who);
    const [first, second] = course.winds;
    run(game, 3, () => p.x >= first.x - 3);
    game.jumps[0] = true;
    game.touch.add('jump');
    run(game, .25);
    assert.ok(!p.gliding);
    run(game, 3, () => p.x >= second.x);
    assert.ok(p.gliding && p.y > first.top);
    game.touch.clear();
    run(game, 1/120);
    assert.ok(!p.gliding);
    run(game, 1, () => p.isGrounded);
    assert.equal(p.ground.surface, 'island');
    assert.equal(p.ground.x, second.x + 5);
    assert.equal(p.recoveries, 0);
  });
}

test('攀墙、刹车和中途救援不会残留上一段的动作', () => {
  const {game,p,course} = start('cave');
  const wall = course.walls[0];
  game.keys.clear();
  Object.assign(p, {x:wall.x, y:wall.y + 2, isGrounded:false, ground:null, isAirJumpUsed:true, coyote:0});
  game.jumps[0] = true;
  run(game,.1);
  assert.ok(p.vy > 10);
  const snow = start('snow');
  const slope = snow.game.platforms.find(q => q.slope);
  rescue(snow.p, slope);
  snow.p.vx = 10;
  snow.game.keys = new Set(['KeyA']);
  run(snow.game, .3);
  assert.ok(snow.p.vx < 3);
  snow.p.rope = snow.course.ropes[0];
  rescue(snow.p, snow.game.world.start);
  assert.equal(snow.p.rope, null);
  assert.equal(snow.p.momentum, 0);
});

test('森林有高低两路，蘑菇长按弹得高，琴键暗着也能站稳，鼓面总能弹起', () => {
  for (const who of ['dad','mom','sister','little']) {
    const forest = start('forest', who);
    const house = forest.game.platforms.find(p => p.surface === 'house' && p.isSecret);
    assert.ok(forest.game.world.mainPath.some(i => Math.abs(forest.game.platforms[i].x - house.x) < 2));
    function landing(id, kind, held, time) {
      const {game,p} = start(id, who);
      const platform = game.platforms.find(q => q.surface === kind);
      game.keys.clear();
      if (held) game.gamepad.add('jump');
      game.elapsed = time;
      Object.assign(p,{ x:platform.x, y:platform.y+.01, vy:-3, isGrounded:false, ground:null });
      run(game, 1/120);
      return p;
    }
    assert.ok(landing('mushroom','cap',true,1).vy > landing('mushroom','cap',false,1).vy);
    const dark = landing('castle','key',false,1);
    assert.equal(keyLit(dark.ground,1),false);
    assert.ok(landing('castle','key',false,.2).vy > 13);
    assert.ok(landing('castle','drum',false,1).vy > 13);
  }
});

test('六张旧地图分别迁到新图的红旗，画片、得分和生命保留。新存档不重复迁移', () => {
  const saved = new Map();
  const storage = { removeItem:k => saved.delete(k), setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null };
  for (const stage of COURSE_LEVELS) {
    const {run, state} = roomFixture('room',stage.id);
    const {world} = headless('room',stage.id);
    delete state.courseRevision;
    state.players[0].safeX = 320;
    state.collectedIds = [1,2];
    state.supplies = [world.supplies[0].id];
    state.survival.lives = 3;
    writeAdventure(run,state,storage);
    const migrated = readAdventure(storage).state;
    const flag = world.platforms[migrated.players[0].safeId];
    assert.ok(flag.isCheckpoint && flag.id > 0);
    assert.equal(migrated.players[0].safeX, flag.x);
    assert.equal(migrated.survival.lives,3);
    assert.deepEqual(migrated.supplies,state.supplies);
    assert.deepEqual(migrated.collectedIds,state.collectedIds);
    migrated.players[0].safeX += 1;
    writeAdventure(run,migrated,storage);
    assert.equal(readAdventure(storage).state.players[0].safeX,flag.x + 1);
  }
});

// 全程只发方向、跳跃、攻击输入。离开台面前起跳，预计落点不在慢路时补二段跳。
// 过程中照常运行碰撞、机关、怪物和生命规则，不传送、不清怪、不手动设置完成状态。
test('四位家人各跑完六张连续地图，沿途不需要停下来选奖励', () => {
  for (const stage of COURSE_LEVELS) for (const who of ['dad','mom','sister','little']) {
    const { game, p } = start(stage.courseWorld, who);
    // 怪物入场和追踪距离受视野影响，用桌面窗口的实际镜头跑全程。
    game.camera = new OrthographicCamera();
    game.renderer = { setSize() {} };
    game.host = { clientWidth: 1280, clientHeight: 800 };
    game.resize();
    game.keys.add('KeyJ');
    const road = game.world.mainPath.map(i => game.platforms[i]);
    function canLand(tile) {
      if (tile.y > p.y + .1) return false;
      const time = (p.vy + Math.sqrt(p.vy ** 2 + 2 * RULES.gravity * (p.y - tile.y))) / RULES.gravity;
      return Math.abs(p.x + Math.max(0, time) * p.vx - tile.x) < tile.width / 2 + .2;
    }
    const [arena] = game.world.bossArenas;
    const boss = game.world.enemies[arena.bossId - 1];
    const c = game.world.course;
    const touched = new Set();
    run(game, 250, () => {
      game.snapCamera();
      if (game.isPaused || game.isCompleted) return true;
      if (!boss.isDormant) {
        playArena(game);
        return false;
      }
      for (const action of [p.vine, p.sand, p.usedLight, p.rope, p.glideRope]) if (action) touched.add(action);
      if (p.arc) {
        game.keys.delete('KeyA');
        game.keys.delete('KeyD');
        return false;
      }
      if (c.springs && !p.isGrounded) {
        const cap = c.springs.find(t => Math.abs(t.x - p.x) < 8 && p.y >= t.y - .2 && p.y < t.y + 7);
        if (cap) {
          const dx = cap.x + cap.spring.side * cap.width * .3 - p.x;
          game.keys.delete('KeyA');
          game.keys.delete('KeyD');
          if (Math.abs(dx) > .12) game.keys.add(dx > 0 ? 'KeyD' : 'KeyA');
          return false;
        }
      }
      game.keys.delete('KeyA');
      game.keys.add('KeyD');
      if (p.vine) {
        if (p.angle > .45) game.jumps[0] = true;
        return false;
      }
      if (stage.courseWorld === 'sky') {
        const wind = game.world.course.winds.find(w => !w.side && Math.abs(p.x - w.x) < w.width / 2 + 2);
        if (p.gliding && wind && Math.abs(p.x - wind.x) <= wind.width/2 && p.y >= wind.y && p.y < wind.top) touched.add(wind);
        if ((wind && p.y < wind.top) || (p.gliding && p.y > 4 && !road.some(canLand))) game.keys.add('Space');
        else game.keys.delete('Space');
      }
      if (c.id === 'snow') {
        if (p.boardGlide && p.x >= p.glideRope?.x) game.keys.delete('Space');
        const ramp = c.ropes.find(r => r.launchX > p.x && r.launchX - p.x < 30);
        if (p.ground && ramp && ramp.launchX - p.x < 2.3) {
          game.keys.add('Space');
          game.jumps[0] = true;
          return false;
        }
        if (p.rope || p.boardGlide || (p.ground?.slope && ramp) ||
            (!p.isGrounded && c.ropes.some(r => !r.inArena && p.x > r.x - 2 && p.x < r.end))) return false;
      }
      if (c.id === 'cave') {
        if (p.stream && p.retryDirection > 0) game.keys.delete('KeyD');
        if (p.sand || p.stream || p.flight) return false;
        if (!p.isGrounded && c.lights.some(l => !l.off && l !== p.usedLight && Math.hypot(p.x-l.x, p.y+.9-l.y) < 1.4)) {
          game.jumps[0] = true;
          return false;
        }
      }
      const bell = c.bells?.find(b => b.openedAt === null && Math.abs(p.x - b.x) < 4);
      if (bell) {
        if (p.x > bell.x - .2) game.keys.delete('KeyD');
        return false;
      }
      game.keys.add('KeyD');
      if (p.ground) {
        const thorn = game.world.hazards.some(h => h.kind === 'thorns' && h.x > p.x && h.x - p.x < 3.5);
        if (thorn) game.jumps[0] = true;
        const edge = p.ground.x + p.ground.width / 2;
        const next = road.find(tile => tile.x > edge);
        // 镜头居中后前方小怪较晚进场，平地跑到离边沿还有四分之一秒时再跳。
        if (next && edge - p.x < (p.ground.isIce ? 2 : RULES.speed * .25)
          && (next.x - next.width / 2 > edge + .5 || next.y > p.ground.y + .25)) game.jumps[0] = true;
      } else if (p.vy < -8 && !p.isAirJumpUsed && !p.rope && !road.some(canLand)) game.jumps[0] = true;
      return false;
    });
    assert.ok(game.isCompleted, `${who} / ${stage.id} 停在 ${p.x}，首领 ${boss.hp}，角色 ${game.survival.hp}`);
    assert.ok(boss.isDefeated && game.defeatedIds.includes(boss.id));
    assert.ok(p.ground.isFinish);
    for (const vine of c.vines ?? []) if (vine.shore && !vine.inArena) assert.ok(touched.has(vine));
    for (const river of c.rivers ?? []) {
      if (river.inArena) continue;
      for (const bank of river.sand) assert.ok(touched.has(bank));
      if (river.light) assert.ok(touched.has(river.light));
    }
    for (const cap of c.springs ?? []) {
      assert.equal(Math.abs(cap.lean) <= .3 ? 0 : Math.sign(cap.lean), cap.spring.side);
    }
    for (const rope of c.ropes.filter(r => r.launchX)) assert.ok(touched.has(rope) && rope.flags.some(Boolean));
    for (const wind of c.winds) if (!wind.side) assert.ok(touched.has(wind));
    for (const bell of c.bells ?? []) assert.ok(bell.keys.every(k => k.isEnabled));
    assert.equal(game.journey.pending, null);
  }
});

test('加怪前的存档保留原位置和击败记录，新增小怪只补一次', () => {
  const saved = new Map();
  const storage = { removeItem:k => saved.delete(k), setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null };
  for (const stage of COURSE_LEVELS) for (const firstVersion of [false, true]) {
    const { run, state } = roomFixture('room', stage.id);
    const { world } = headless('room', stage.id);
    const count = !firstVersion ? world.course.previousEnemyCount : ['forest','mushroom','castle'].includes(stage.courseWorld) ? 6 : 3;
    state.courseRevision = world.course.revision;
    state.enemies.length = count;
    Object.assign(state.enemies[0], { hp: 0, isDefeated: true });
    state.defeatedIds = [1];
    const flag = world.platforms.find(p => p.isCheckpoint && p.id > 0);
    Object.assign(state.players[0], { safeId: flag.id, safeX: flag.x + 1 });
    state.checkpointId = flag.id;
    writeAdventure(run, state, storage);
    const restored = readAdventure(storage).state;
    assert.equal(restored.players[0].safeX, flag.x + 1);
    assert.equal(restored.checkpointId, flag.id);
    assert.deepEqual(restored.defeatedIds, [1]);
    assert.ok(restored.enemies[0].isDefeated);
    assert.deepEqual(restored.enemies.slice(0,-1).map(e => e.id), world.rooms[0].enemyIds);
    assert.ok(restored.enemies.at(-1).isDormant);
    assert.ok(restored.enemies.slice(count,-1).every(e => !e.isDormant && !e.isDefeated));
    writeAdventure(run, restored, storage);
    assert.deepEqual(readAdventure(storage).state.enemies, restored.enemies);
  }
});
