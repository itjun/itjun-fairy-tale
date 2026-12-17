import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, command } from '../src/zombie/simulation.js';
import {
  move,
  toward,
  spring,
  bell,
  districts,
  district,
  solid,
  inWind,
  inWater,
  shore,
  distance,
} from '../src/zombie/town.js';
import { readTown, saveTown, townKey } from '../src/zombie/save.js';

const tick = (state, input = {}, frames = 60) => {
  for (let i = 0; i < frames; i += 1) step(state, input, 1 / 60);
  return state;
};
const withStorage = (run, initial = {}) => {
  const values = new Map(Object.entries(initial));
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    values,
  };
  try {
    return run(values);
  } finally {
    delete globalThis.localStorage;
  }
};

test('四位家人都能按方向移动，攻击只在按住时发招', () => {
  for (const character of ['dad', 'mom', 'sister', 'little']) {
    const state = newGame(character);
    const start = { ...state.player };
    tick(state, { x: 1, y: -1 });
    assert.notDeepEqual(state.player, start, `${character} should move`);
    assert.equal(state.shots.length, 0, 'moving without attack must not fire');
    tick(state, { attack: true }, 1);
    assert.ok(state.shots.length > 0, `${character} should attack while held`);
  }
});

test('拾够星星进入升级暂停，选择并确认只学会所选本领', () => {
  const state = newGame();
  state.stars = 7;
  state.drops.push({ x: state.player.x, y: state.player.y, kind: 'star' });
  tick(state, {}, 1);
  assert.equal(state.phase, 'upgrade');
  const elapsed = state.elapsed;
  tick(state, { attack: true }, 60);
  assert.equal(state.elapsed, elapsed, 'upgrade selection pauses play time');
  assert.equal(command(state, 'power'), state);
  assert.equal(state.skills.power, 1);
  assert.equal(state.phase, 'playing');
});

test('本领选择可分别提升攻击、防护和跑图能力', () => {
  for (const skill of ['power', 'shield', 'magnet']) {
    const state = newGame();
    state.phase = 'upgrade';
    command(state, skill);
    assert.equal(state.skills[skill], 1);
    assert.equal(state.phase, 'playing');
  }
});

test('倒地暂停时间，有命时原地复活并推开周围僵尸', () => {
  const state = newGame();
  state.phase = 'fallen';
  state.lives = 4;
  state.enemies.push({ x: state.player.x + 20, y: state.player.y, kind: 'walker' });
  const elapsed = state.elapsed;
  tick(state, {}, 60);
  assert.equal(state.elapsed, elapsed);
  command(state, 'revive');
  assert.equal(state.phase, 'playing');
  assert.equal(state.hp, 100);
  assert.equal(state.lives, 4);
  assert.equal(state.player.x, 2400);
  assert.ok(Math.hypot(state.enemies[0].x - state.player.x, state.enemies[0].y - state.player.y) > 200);
});

test('最后一条命耗尽后结束冒险，不能继续复活', () => {
  const state = newGame();
  state.lives = 1;
  state.hp = 1;
  state.enemies.push({
    x: state.player.x + 20,
    y: state.player.y,
    kind: 'walker',
    id: 1,
    hp: 26,
    ready: 1000,
    stun: 0,
    charge: 0,
    flash: 0,
    warningUntil: 0,
    walk: 0,
    facing: 1,
  });
  tick(state, {}, 1);
  assert.equal(state.phase, 'over');
  assert.equal(state.lives, 0);
  command(state, 'revive');
  assert.equal(state.phase, 'over');
});

test('撑满五分钟进入天亮并记录整晚，下一晚保留命数本领且增加僵尸', () => {
  const state = newGame('sister', 2);
  state.elapsed = 300 - 1 / 60;
  state.lives = 3;
  state.skills.shield = 2;
  tick(state, {}, 1);
  assert.equal(state.phase, 'dawn');
  assert.equal(state.best, 2);
  command(state, 'next');
  assert.equal(state.night, 2);
  assert.equal(state.lives, 3);
  assert.equal(state.skills.shield, 2);
  assert.equal(state.best, 2);
  const random = mock.method(Math, 'random', () => 0.37);
  const countForNight = night => {
    const sample = newGame('sister');
    sample.night = night;
    tick(sample, {}, 60 * 12);
    return sample.enemies.length + sample.warnings.length;
  };
  const firstNight = countForNight(1),
    secondNight = countForNight(2);
  random.mock.restore();
  assert.ok(firstNight > 0, 'first night sample must include real spawns');
  assert.ok(secondNight > firstNight, `night two should spawn more (${secondNight} vs ${firstNight})`);
});

test('新开一局独立清空本局进度并保留最好纪录', () => {
  const state = newGame('mom', 4);
  state.night = 3;
  state.stars = 23;
  state.lives = 1;
  state.skills.magnet = 3;
  const fresh = newGame('dad', state.best);
  assert.equal(fresh.character, 'dad');
  assert.equal(fresh.night, 1);
  assert.equal(fresh.stars, 0);
  assert.equal(fresh.lives, 5);
  assert.equal(fresh.skills.magnet, 0);
  assert.equal(fresh.best, 4);
});

test('最后一分钟出现大僵尸，并在落圈前给出预警时间', t => {
  t.mock.method(Math, 'random', () => 0);
  const state = newGame();
  state.elapsed = 240;
  state.spawnTime = 10;
  tick(state, {}, 1);
  const boss = state.enemies.find(enemy => enemy.kind === 'boss');
  assert.ok(boss, 'boss should enter at the one-minute mark');
  assert.equal(boss.warningUntil, 0, 'boss begins outside its stomp range');
  for (let i = 0; i < 60 * 20 && boss.warningUntil === 0; i++) step(state, {}, 1 / 60);
  assert.ok(boss.warningUntil > state.elapsed, 'boss warns after approaching');
  state.player.x = boss.x + 200;
  state.player.y = boss.y;
  const hp = state.hp;
  for (let i = 0; i < 60 * 2; i++) step(state, {}, 1 / 60);
  assert.equal(state.hp, hp, 'standing outside the marked circle avoids stomp damage');
});

test('小镇九区各有固定编号，桥、水、风道、海岸和障碍按地形坐标判定', () => {
  assert.equal(districts.length, 9);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++)
      assert.equal(district({ x: col * 1600 + 100, y: row * 1080 + 100 }), row * 3 + col);
  assert.equal(solid(4000, 700), true);
  assert.equal(solid(4000, 1350), false);
  assert.equal(inWind({ x: 800, y: 600 }), true);
  assert.equal(inWater({ x: 3500, y: 575 + 45 * Math.cos(3500 / 110) }), true);
  assert.ok(shore(3000, 2) < shore(3000, 0));
});

test('敌人接近会造成伤害，心形掉落恢复血量，攻击会追踪并命中近处敌人', () => {
  const state = newGame('sister');
  state.hp = 60;
  state.enemies.push({
    x: state.player.x + 60,
    y: state.player.y,
    kind: 'walker',
    id: 1,
    hp: 26,
    ready: 1000,
    stun: 0,
    charge: 0,
    flash: 0,
    warningUntil: 0,
    walk: 0,
    facing: 1,
  });
  tick(state, {}, 1);
  assert.ok(state.hp < 60);
  state.enemies.length = 0;
  state.hp = 60;
  state.drops.push({ x: state.player.x, y: state.player.y, kind: 'heart' });
  tick(state, {}, 1);
  assert.equal(state.hp, 100);
  state.enemies.push({
    x: state.player.x + 130,
    y: state.player.y,
    kind: 'walker',
    id: 2,
    hp: 26,
    ready: 1000,
    stun: 0,
    charge: 0,
    flash: 0,
    warningUntil: 0,
    walk: 0,
    facing: 1,
  });
  tick(state, { attack: true }, 100);
  assert.equal(state.enemies.length, 0);
  assert.ok(state.drops.some(drop => drop.kind === 'star'));
});

test('逐帧运行 300 秒在固定时刻天亮，不提前结算', () => {
  const state = newGame();
  state.elapsed = 300 - 2 / 60;
  tick(state, {}, 1);
  assert.equal(state.phase, 'playing');
  tick(state, {}, 1);
  assert.equal(state.elapsed, 300);
  assert.equal(state.phase, 'dawn');
});

test('整晚主动移动攻击，处理升级，僵尸追近且大僵尸跺脚预警后天亮', () => {
  const state = newGame('sister');
  let upgrades = 0,
    closeCalls = 0,
    bossWarnings = 0;
  let seed = 0x12345678;
  const random = mock.method(Math, 'random', () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  });
  for (let frame = 0; frame < 60 * 360 && state.phase !== 'dawn' && state.phase !== 'over'; frame++) {
    if (state.phase === 'upgrade') {
      command(state, ['power', 'shield', 'magnet'][upgrades % 3]);
      upgrades++;
    } else if (state.phase === 'fallen') {
      command(state, 'revive');
    } else {
      if (state.enemies.some(enemy => enemy.kind !== 'boss' && distance(enemy, state.player) < 170)) closeCalls++;
      if (state.enemies.some(enemy => enemy.kind === 'boss' && enemy.warningUntil > state.elapsed)) bossWarnings++;
      step(state, { x: Math.sin(frame / 80), y: Math.cos(frame / 95), attack: true }, 1 / 60);
    }
  }
  assert.equal(state.elapsed, 300);
  assert.equal(state.phase, 'dawn');
  assert.ok(upgrades > 0);
  assert.ok(closeCalls > 0, 'at least one zombie should get close during the night');
  assert.ok(bossWarnings > 0, 'boss should warn of a stomp during the final minute');
  random.mock.restore();
});

test('小镇存档使用独立键，保存恢复本镇进度且不碰其他存档', () =>
  withStorage(values => {
    const state = newGame('mom', 3);
    state.phase = 'paused';
    values.set('garden-active-adventure-v1', 'unrelated-adventure');
    assert.equal(saveTown(state), true);
    assert.equal(values.get(townKey), JSON.stringify(state));
    assert.equal(values.get('garden-active-adventure-v1'), 'unrelated-adventure');
    assert.deepEqual(readTown(), state);
  }));

test('升级、倒地和天亮状态都可存档恢复；无效或损坏数据被拒绝', () =>
  withStorage(values => {
    for (const phase of ['upgrade', 'fallen', 'dawn']) {
      const state = newGame();
      state.phase = phase;
      if (phase === 'fallen') state.hp = 0;
      if (phase === 'upgrade') state.stars = 0;
      if (phase === 'dawn') {
        state.elapsed = 300;
        state.best = 1;
      }
      assert.equal(saveTown(state), true, phase);
      assert.equal(readTown().phase, phase);
    }
    values.set(townKey, '{broken');
    assert.equal(readTown(), null);
    const invalid = newGame();
    invalid.player.x = -20;
    assert.equal(saveTown(invalid), false);
  }));

test('存档写入失败会返回 false，既有其他存档保持不变', () => {
  const values = new Map([['garden-active-adventure-v1', 'untouched']]);
  globalThis.localStorage = {
    getItem(key) {
      return values.get(key);
    },
    setItem(key) {
      if (key === townKey) throw new Error('quota');
      values.delete(key);
    },
  };
  try {
    assert.equal(saveTown(newGame()), false);
    assert.equal(values.get('garden-active-adventure-v1'), 'untouched');
  } finally {
    delete globalThis.localStorage;
  }
});

test('追兵绕开河岸和果树的拐角，经过两座桥也能追到人', () => {
  for (const [x, y, a, b] of [
    [4420, 1350, 3900, 2790],
    [810, 2730, 3610, 1900],
    [3869, 1500, 810, 2730],
    [3650, 1320, 4500, 1320],
    [4500, 1900, 3650, 1900],
  ]) {
    const from = { x, y },
      dest = { x: a, y: b };
    for (let i = 0; i < 3000 && distance(from, dest) > 8; i++) {
      const target = toward(from, dest),
        d = distance(from, target) || 1;
      move(from, ((target.x - from.x) / d) * 3, ((target.y - from.y) / d) * 3);
      assert.ok(!solid(from.x, from.y));
    }
    assert.ok(distance(from, dest) < 8);
  }
});

test('踩铃只震晕附近小僵尸，蹦床越过追兵，涨潮不伤人', t => {
  t.mock.method(Math, 'random', () => 0);
  const s = newGame();
  tick(s, {}, 60);
  const z = s.enemies[0];
  Object.assign(s.player, bell);
  Object.assign(z, { x: bell.x + 160, y: bell.y });
  tick(s, {}, 1);
  assert.ok(z.stun > 2);
  assert.ok(s.bellTime > 11);
  Object.assign(s.player, spring);
  tick(s, { x: 1 }, 1);
  assert.ok(s.player.leap > 0);
  tick(s, {}, 35);
  assert.equal(s.player.leap, 0);
  assert.ok(s.player.x > spring.x + 350);
  const x = shore(2970, 0) - 2;
  Object.assign(s.player, { x, y: 2970 });
  s.elapsed = 5.5;
  tick(s, {}, 20);
  assert.ok(s.player.x < x - 80);
  assert.equal(s.hp, 100);
});

test('同一段麦田顺风加速，水槽放水时减速', () => {
  function travel(x, y, elapsed) {
    const s = newGame();
    Object.assign(s.player, { x, y });
    s.elapsed = elapsed;
    tick(s, { x: 1 }, 24);
    return s.player.x - x;
  }
  assert.ok(travel(700, 600, 1) > travel(700, 600, 7));
  assert.ok(travel(3350, 612, 1) < travel(3350, 612, 8));
});

test('大僵尸的预警圈固定在原地，留在圈内才会扣血', t => {
  t.mock.method(Math, 'random', () => 0);
  const s = newGame();
  s.elapsed = 240;
  s.spawnTime = 12;
  tick(s, {}, 78);
  const boss = s.enemies.find(z => z.kind === 'boss');
  const point = { x: boss.x, y: boss.y };
  assert.ok(boss.warningUntil > s.elapsed);
  tick(s, { x: 1 }, 18);
  assert.equal(distance(point, boss), 0);
  assert.equal(s.hp, 100);
  tick(s, {}, 75);
  assert.equal(s.hp, 70);
});
