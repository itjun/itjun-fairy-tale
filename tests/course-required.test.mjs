import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { COURSE_ATTACKS } from '../src/game/characters.js';
import { createPlayer, platformY, RULES, stepPlayer } from '../src/game/physics.js';
import { handHeight, vineTip } from '../src/game/course-actions.js';

// 给普通跳跃最有利的条件，包含最高的一跳、完整的二段跳、离岸宽限和两侧碰撞半径。
// 两段抛物线各自在顶点消耗 v/g 秒。多飞 t 秒，平分到两段时损失的高度最少，为 gt²/4。
// 允许从斜坡最高点出发、落在最低点，不扣除离岸后的下坠，不要求玩家精确控制落点。
function reachableByJumps(world, from) {
  const { speed, gravity, jump, radius, coyote } = RULES;
  const first = jump * Math.sqrt(Math.max(...Object.values(COURSE_ATTACKS).map(c => c.jump))/100);
  const peak = (first**2 + jump**2) / (2*gravity);
  const tilt = p => Math.abs(p.slope || 0) * p.width/2;
  const seen = new Set([from]);
  for (const a of seen) for (const b of world.platforms) {
    if (seen.has(b) || b.isEnabled === false) continue;
    const gap = Math.abs(a.x-b.x) - (a.width+b.width)/2 - 2*radius;
    const extra = Math.max(0, gap/speed - coyote - (first+jump)/gravity);
    if (b.y - a.y - tilt(a) - tilt(b) <= peak - gravity*extra**2/4 + .02) seen.add(b);
  }
  return seen;
}

for (const stage of COURSE_LEVELS) test(stage.name + ' 每处关键跨越都不能沿主路或藏路二段跳绕行', () => {
  const w = buildCourseWorld(1, stage), c = w.course;
  const road = w.mainPath.map(i => w.platforms[i]).filter(t => t.isEnabled !== false);
  const blocked = [];
  for (const [i, p] of road.entries()) {
    if (p.inArena || p.isFinish) continue;
    if (!reachableByJumps(w, p).has(road[i+1])) blocked.push(p);
  }
  const expected = {
    forest: ['land','root','root','bridge'],
    cave: ['sand','sand'],
    mushroom: ['cap','cap','cap','cap'],
    snow: ['snow','snow','snow'],
    sky: ['cloud','island','cloud','island'],
    castle: ['drum','drum','drum','drum'],
  };
  assert.deepEqual(blocked.map(t => t.surface), expected[c.id]);
  for (const bell of c.bells ?? []) assert.ok(blocked.includes(bell.drum));
  for (const vine of c.vines ?? []) if (vine.shore && !vine.inArena) {
    assert.ok(blocked.includes(road[road.indexOf(vine.shore)-1]));
  }
});

const dt = 1/120;
function attempt(w, character, tile, x) {
  const p = Object.assign(createPlayer(tile, x-tile.x), { isCourse: true, character });
  let frame = 0;
  function advance(seconds, stop, controls = {}) {
    for (let i=0; i<seconds*120; i++) {
      const input = { direction: 1, course: w.course, elapsed: ++frame*dt, ...controls, jump: controls.jump && i === 0 };
      const { isRescued } = stepPlayer(p, input, w.platforms, dt, { minY: w.minY, isFiniteLife: true });
      assert.ok(!isRescued, '本段重试不能落出地图');
      if (stop()) return;
    }
    assert.fail(character + ' ' + w.course.id + ' 未到预期位置 ' + p.x + ', ' + p.y);
  }
  return { p, advance };
}

for (const character of Object.keys(COURSE_ATTACKS)) {
  test(character + ' 走下溪岸回原处，单跳抓藤能来回摆荡再落上树桩', () => {
    const w = buildCourseWorld(1, COURSE_LEVELS[0]);
    const vine = w.course.vines[0], basin = w.course.basins[0], bank = w.platforms[1];
    const {p, advance} = attempt(w, character, bank, basin.left-1.5);
    advance(2, () => p.arc?.isReturn);
    advance(2, () => p.ground === bank, { direction: 0 });
    assert.ok(p.x < basin.left);
    advance(1, () => p.x >= basin.left-1.5);
    advance(1, () => p.vine === vine, {jump:true});
    for (const sign of [1,-1,1]) {
      advance(3, () => p.angle*sign > .55);
      const tip = vineTip(vine,p.angle);
      assert.ok(Math.hypot(tip.x-p.x, tip.y-p.y-handHeight(p)) < .01);
    }
    advance(2, () => p.ground === vine.shore, {jump:true});
  });

  test(character + ' 沙尾不按跳跃就回流，再破沙借光登上高台', () => {
    const w = buildCourseWorld(1, COURSE_LEVELS[1]);
    const river = w.course.rivers.find(r => r.light);
    const bank = river.sand[0];
    const { p, advance } = attempt(w, character, w.platforms[bank.id-1], river.x-1);
    advance(1, () => p.stream === bank);
    advance(2, () => !p.vx, { direction: 0 });
    advance(2, () => p.sand === bank);
    advance(3, () => p.stream === bank, {held:true});
    advance(4, () => !p.vx, { direction: 0 });
    advance(4, () => p.sand === bank);
    advance(3, () => Math.hypot(p.x-river.light.x,p.y+.9-river.light.y)<1.5);
    advance(1.3, () => p.isGrounded, {jump:true});
    assert.equal(p.ground.x, river.light.nextX);
  });

  test(character + ' 冰沟慢跳和只带坡速都落到雪窝，回坡后可重新滑翔上索', () => {
    const w = buildCourseWorld(1, COURSE_LEVELS[3]);
    const rope = w.course.ropes.find(r => r.launchX);
    const ramp = w.platforms[w.course.landmarks[1].platformId];
    const { p, advance } = attempt(w, character, ramp, rope.launchX-2);
    for (const slow of [true, false]) {
      assert.equal(p.vx < 7, slow);
      advance(3, () => p.arc?.isReturn, {jump:true, held:slow});
      advance(2, () => p.isGrounded, { direction: 0 });
      assert.ok(p.ground.slope < 0);
      assert.equal(p.y,platformY(p.ground,p.x));
      advance(4, () => p.x >= rope.launchX-2);
    }
    advance(3, () => p.x >= rope.x, {jump:true,held:true});
    assert.ok(p.boardGlide);
    advance(1, () => p.rope === rope);
  });
}

test('提前用掉二段跳也跨不过开场的溪，回流期间连按跳跃不会冲向对岸', () => {
  for (const character of Object.keys(COURSE_ATTACKS)) {
    const w = buildCourseWorld(1, COURSE_LEVELS[0]), bank = w.platforms[1];
    const { left, right } = w.course.basins[0];
    const {p, advance} = attempt(w, character, bank, left-4);
    advance(1, () => p.x >= left-1, {jump:true});
    advance(2, () => p.arc?.isReturn, {jump:true});
    assert.ok(p.x < right && !p.vine);
    advance(2, () => p.ground === bank, {jump:true});
  }
});

test('踩错半边不能上山头，踩右侧斑点能飞过沟', () => {
  const w = buildCourseWorld(1, COURSE_LEVELS[2]), wide = w.course.springs[0];
  const hill = w.platforms[wide.id+1];
  for (const side of [-1, 0, 1]) {
    const {p, advance} = attempt(w, 'little', wide, wide.x+side*3);
    Object.assign(p, { y: wide.y+.01, vy: -2, ground: null, isGrounded: false });
    advance(1, () => p.vy > 0, {direction:0});
    if (side === 1) advance(2, () => p.ground === hill);
    else {
      assert.equal(p.arc, null);
      advance(1, () => p.vy < 0);
      advance(1, () => p.vy < 0, {jump:true});
      assert.ok(p.y < hill.y);
    }
  }
});

test('两股风之间落空时回本侧，港口只用二段跳会被云窝送回', () => {
  const w = buildCourseWorld(1, COURSE_LEVELS[4]);
  for (const b of w.course.basins) {
    const tile = w.platforms.find(t => t.y === b.retry.y && Math.abs(b.retry.x-t.x) <= t.width/2);
    const {p, advance} = attempt(w, 'little', tile, tile.x+tile.width/2-.5);
    advance(1, () => p.vy < 0, {jump:true});
    advance(3, () => p.arc?.isReturn, {jump:true});
    advance(2, () => p.ground === tile);
    assert.ok(!p.gliding);
  }
});

test('只从门厅琴键跳到钟下，没踩鼓不能开桥', () => {
  const w = buildCourseWorld(1, COURSE_LEVELS[5]), bell = w.course.bells[0];
  const key = w.platforms[bell.drum.id-1];
  const {p, advance} = attempt(w, 'little', key, key.x+key.width/2-.5);
  advance(1, () => p.vy < 1, {jump:true});
  assert.ok(Math.abs(p.x-bell.x)<4 && p.y+2>bell.y);
  assert.ok(!p.struckDrum && bell.openedAt === null && bell.keys.every(k => !k.isEnabled));
});

for (const character of Object.keys(COURSE_ATTACKS)) {
  test(character + ' 四座琴桥落空后停在鼓座起跳点，自己跳上鼓顶钟才铺桥', () => {
    const w = buildCourseWorld(1, COURSE_LEVELS[5]);
    for (const bell of w.course.bells) {
      const base = w.platforms.find(t => t.surface === 'keyboard' && Math.abs(t.x - bell.x) < 8);
      const startX = base.x + 1;
      const { p, advance } = attempt(w, character, base, startX);
      advance(1, () => p.vy < 0, { jump: true });
      advance(3, () => p.arc?.isReturn, { jump: true });
      advance(2, () => !p.arc, { direction: 0 });
      let idleFrames = 0;
      advance(2, () => ++idleFrames === 240, { direction: 0 });
      assert.equal(bell.openedAt, null);
      assert.ok(bell.keys.every(k => !k.isEnabled));
      assert.equal(p.ground, base);
      assert.ok(Math.abs(p.x - startX) < .01);
      assert.ok(!p.struckDrum);

      advance(1, () => p.x <= bell.x + 1, { jump: true, direction: -1 });
      advance(1, () => p.struckDrum === bell.drum, { direction: 0 });
      assert.equal(bell.openedAt, null);
      advance(1, () => bell.openedAt !== null, { direction: 0 });
      assert.ok(p.vy > 0 && p.y + 2 >= bell.y);
      advance(1, () => bell.keys.every(k => k.isEnabled), { direction: 0 });
    }
  });
}
