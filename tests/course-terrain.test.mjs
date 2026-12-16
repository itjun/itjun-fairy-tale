import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { rescue } from '../src/game/physics.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { ropeHeight } from '../src/game/course-motion.js';
import { handHeight, sandHeight, vineTip } from '../src/game/course-actions.js';
import { headless, run } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';

const frame = 1 / 120;
const profiles = {
  forest: [2,-4,-12,-3,4,-3,-8,5],
  cave: [-3,-9,-17,-19,-6,3,-10,-2],
  mushroom: [2,10,1,-5,6,14,-1,5],
  snow: [-4,-12,-9,-5,-16,-12,-21,-10],
  sky: [2,15,9,3,7,18,11,5],
  castle: [3,9,13,6,1,12,17,4],
};

function roundTrip(record, state) {
  const store = new Map();
  const storage = { getItem: k => store.get(k), removeItem: k => store.delete(k), setItem: (k,v) => store.set(k,v) };
  writeAdventure(record, state, storage);
  return readAdventure(storage)?.state;
}

test('设计稿的 48 个地标都在通关主路上，画片也落在这八个高度', () => {
  for (const stage of COURSE_LEVELS) {
    const world = buildCourseWorld(1, stage);
    const stops = world.course.landmarks.map(m => world.platforms[m.platformId]);
    assert.deepEqual(stops.map(p => p.y), profiles[stage.courseWorld]);
    const secretStops = {
      forest: [2,4,7], cave: [2,5,7], mushroom: [2,4,6],
      snow: [2,4,7], sky: [2,4,6], castle: [2,5,7],
    };
    const hidden = world.platforms.filter(p => p.isSecret);
    assert.deepEqual(hidden.map(p => stops.findIndex(end => p.x <= end.x + end.width/2) + 1), secretStops[stage.courseWorld]);
    const pieces = world.supplies.filter(s => s.kind === 'piece').slice(0,8);
    for (const [i, p] of stops.entries()) {
      assert.ok(world.mainPath.includes(p.id) && !p.isSecret && !p.inArena);
      assert.ok(!i || p.x > stops[i-1].x);
      assert.equal(pieces[i].platformId, p.id);
    }
    assert.ok(world.treasures.every((t,i) => t.id === i+1));
    assert.equal(world.treasures.filter(t => t.kind === 'rainbow').length, 3);
  }
});

test('走到溪心起跳能自动抓藤，等到前摆再松手，落在对岸', () => {
  const game = headless('room','course-forest'), p = game.players[0];
  const { vines, landmarks } = game.world.course;
  rescue(p, game.platforms[landmarks[2].platformId]);
  game.keys.add('KeyD');
  run(game, .65);
  game.jumps[0] = true;
  run(game, 2, () => p.vine && p.angle > .45);
  assert.equal(p.vine, vines[1]);
  const tip = vineTip(p.vine, p.angle);
  assert.ok(Math.hypot(tip.x - p.x, tip.y - p.y - handHeight(p)) < .01);
  game.jumps[0] = true;
  run(game, frame);
  assert.ok(!p.vine && p.vy > 0);
  run(game, 2, () => p.isGrounded);
  assert.ok(p.ground === vines[1].shore);
});

test('暗河接住落水，重新按右入沙后能连续冲过三片沙坡', () => {
  const game = headless('room','course-cave'), p = game.players[0];
  const river = game.world.course.rivers.find(r => r.sand.length === 3);
  rescue(p, game.platforms[river.sand[0].id-1]);
  game.keys.add('KeyD');
  run(game, 2, () => p.stream);
  assert.equal(p.y, river.y);
  assert.equal(p.stream, river.sand[0]);
  game.keys.delete('KeyD');
  run(game, 1);
  assert.equal(p.stream, river.sand[0]);
  game.keys.add('KeyD');
  for (const bank of river.sand) {
    run(game, 2, () => p.sand);
    assert.equal(p.sand, bank);
    run(game, .08);
    assert.ok(p.y < sandHeight(bank, p.x) && p.vx > 8);
    run(game, 1, () => !p.sand);
    assert.ok(p.vy > 10 && p.x > bank.x);
  }
  assert.equal(game.survival.hp, 100);
  assert.equal(p.recoveries, 1);
});

test('错过沙尾会被回流带回本段，按跳跃可以提前冲出', () => {
  const game = headless('room','course-cave'), p = game.players[0];
  const river = game.world.course.rivers.find(r => r.sand.length === 3), bank = river.sand[1];
  Object.assign(p, { x: bank.x+6.5, y: river.y+.1, vy: -5, ground: null, isGrounded: false, safe: bank });
  run(game,.15);
  assert.equal(p.stream,bank);
  run(game,2,()=>!p.vx);
  game.keys.add('KeyD');
  run(game,2,()=>p.sand);
  assert.equal(p.sand,bank);
  game.jumps[0] = true;
  run(game,frame);
  assert.ok(!p.sand && p.x < bank.x && p.vy > 13);
});

test('金菇左右两边朝外斜弹，伞心竖直弹起', () => {
  for (const dir of [-1,0,1]) {
    const game = headless('room','course-mushroom'), p = game.players[0];
    const rim = game.world.course.landmarks[3].platformId;
    const gold = game.platforms.find(tile => tile.id > rim && tile.surface === 'cap');
    Object.assign(p, { x: gold.x + dir*3, y: gold.y+.02, vy: -5, ground: null, isGrounded: false });
    run(game,.09);
    assert.ok(p.vy > 10);
    assert.equal(Math.sign(p.x-gold.x),dir);
    assert.equal(Math.sign(gold.lean),dir);
  }
});

test('雪板从坡尾滑翔到绳上，脚下压弯，只有滑过的彩旗掉落', () => {
  const game = headless('room','course-snow'), p = game.players[0];
  const { ropes, landmarks } = game.world.course;
  const rope = ropes.find(r => r.launchX);
  rescue(p,game.platforms[landmarks[1].platformId-2]);
  game.keys.add('KeyD');
  run(game,4,()=>p.x >= rope.launchX - 2);
  game.keys.add('Space');
  game.jumps[0] = true;
  run(game,1,()=>p.boardGlide);
  assert.ok(p.boardGlide && p.vx > 8);
  run(game,3,()=>p.x >= rope.x);
  game.keys.delete('Space');
  run(game,2,()=>p.rope && p.x > rope.x+12);
  assert.equal(p.rope,rope);
  assert.ok(rope.flags.some(Boolean));
  assert.ok(!rope.flags[15]);
  assert.ok(p.y < ropeHeight({...rope,loadX:null},p.x));
  game.jumps[0] = true;
  run(game,frame);
  assert.ok(!p.rope && rope.loadX === null);
});

test('两处高风柱都能用滑翔翼升过崖口，松开跳跃落在高岛', () => {
  for (const n of [0,4]) {
    const game = headless('room','course-sky'), p = game.players[0];
    const course = game.world.course;
    const base = game.platforms[course.landmarks[n].platformId+2];
    const wind = course.winds.find(w => w.x > base.x);
    rescue(p,base);
    game.keys.add('KeyD');
    run(game,.55);
    game.jumps[0] = true;
    game.keys.add('Space');
    run(game,5,()=>p.x > wind.x + wind.width/2);
    assert.ok(p.gliding && p.y >= wind.top-1);
    game.keys.delete('Space');
    run(game,1.5,()=>p.isGrounded);
    assert.ok(!p.gliding && p.ground?.surface === 'island' && p.y >= base.y+12);
  }
});

test('踩鼓顶钟逐键铺路，两面钟互不影响，读档后踏板仍然可用', () => {
  const game = headless('room','course-castle'), p = game.players[0];
  const [first,second] = game.world.course.bells;
  assert.ok(first.keys.every(k => !k.isEnabled));
  Object.assign(p,{x:first.x, y:first.drum.y+.05, vy:-2, ground:null, isGrounded:false});
  run(game,1,()=>first.openedAt!==null);
  assert.ok(first.openedAt > 0);
  run(game,.21);
  assert.deepEqual(first.keys.map(k=>k.isEnabled),[true,false]);
  run(game,.4);
  assert.ok(first.keys.every(k=>k.isEnabled));
  assert.ok(second.keys.every(k=>!k.isEnabled));
  const {run:record} = roomFixture('room','course-castle');
  const state = roundTrip(record,game.exportState());
  const restored = headless('room','course-castle');
  restored.restoreState(state);
  assert.deepEqual(restored.world.course.bells.map(b=>b.keys.every(k=>k.isEnabled)),[true,false,false,false]);
  assert.equal(roundTrip(record,{...state,rungBells:[state.elapsed+10,null,null,null]}),undefined);
});

for (const revision of [2, 3]) test('第' + revision + '版进行中的六图按原路程回到新红旗，已得分和已击败的怪物不重置', () => {
  for (const stage of COURSE_LEVELS) {
    const {run:record,state} = roomFixture('room',stage.id);
    const world = buildCourseWorld(record.seed,stage);
    state.courseRevision = revision;
    state.players[0].safeX = 450;
    state.players[0].safeId = 50;
    state.collectedIds = [1,5];
    state.defeatedIds = [1];
    state.supplies = [world.supplies.find(s=>s.kind==='piece').id];
    Object.assign(state.enemies[0], {hp:0,isDefeated:true,x:400});
    const loaded = roundTrip(record,state);
    assert.equal(loaded.courseRevision,4);
    assert.equal(loaded.players[0].safeId,loaded.checkpointId);
    const flag = world.platforms[loaded.checkpointId];
    assert.ok(flag.isCheckpoint && flag.x > 8 && flag.x < 500);
    assert.equal(loaded.players[0].safeX,flag.x);
    assert.deepEqual(loaded.collectedIds,state.collectedIds);
    assert.deepEqual(loaded.defeatedIds,[1]);
    assert.equal(loaded.enemies[0].x,world.enemies[0].x);
    assert.deepEqual(loaded.supplies,state.supplies);
    assert.deepEqual(roundTrip(record,loaded),loaded);
  }
});
