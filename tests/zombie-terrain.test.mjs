import test from 'node:test';
import assert from 'node:assert/strict';
import { at, triggers, solid, gates, stones, distance, start, reachable } from '../src/zombie/town.js';
import { newGame, step, command } from '../src/zombie/simulation.js';
import { readTown, saveTown } from '../src/zombie/save.js';

const tick = (state, input = {}, frames = 1) => {
  for (let i = 0; i < frames; i += 1) step(state, input, 1 / 60);
  return state;
};
const withStorage = run => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
  try {
    return run();
  } finally {
    delete globalThis.localStorage;
  }
};

test('第七稿九区局部坐标映射到镇内，机关触发点可站立', () => {
  assert.equal(triggers.length, 9);
  for (let i = 0; i < 9; i += 1) {
    assert.ok(triggers[i] && Number.isFinite(triggers[i].x) && Number.isFinite(triggers[i].y), `zone ${i}`);
    const p = triggers[i];
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.equal(solid(p.x, p.y), false, `zone ${i} trigger should be reachable`);
  }
});

test('暂停与读档保留机关阶段和九区开门状态', () => {
  withStorage(() => {
    const s = newGame();
    s.spawnTime = 100;
    s.traps[2].phase = 'warn';
    s.traps[2].timer = 0.7;
    s.open[4] = true;
    command(s, 'pause');
    assert.equal(saveTown(s), true);
    const resumed = readTown();
    assert.equal(resumed.traps[2].phase, 'warn');
    assert.equal(resumed.traps[2].timer, 0.7);
    assert.equal(resumed.open[4], true);
    tick(resumed, {}, 60);
    assert.equal(resumed.traps[2].timer, 0.7, 'paused simulation must not advance trap timer');
    command(resumed, 'resume');
    assert.equal(resumed.phase, 'playing');
  });
});

function stage(i, kind = 'walker', position) {
  const s = newGame();
  s.spawnTime = 100;
  s.elapsed = 8;
  Object.assign(s.player, triggers[i]);
  const marks = [
    [237, 163],
    [245, 166],
    [264, 155],
    [126, 143],
    [182, 152],
    [174, 186],
    [348, 153],
    [277, 213],
    [224, 242],
  ];
  const z = {
    ...at(i, ...(position || marks[i])),
    id: 1,
    kind,
    hp: kind === 'boss' ? 980 : 36,
    ready: 100,
    stun: 10,
    charge: 0,
    flash: 0,
    warningUntil: 0,
    walk: 0,
    facing: 1,
  };
  s.enemies = [z];
  return s;
}

test('九区击败范围内追兵只结算一颗星，机关可复用，临时水路和桥面复位', () => {
  for (let i = 0; i < 9; i++) {
    const s = stage(i);
    tick(s);
    assert.equal(s.traps[i].phase, 'warn', 'zone ' + i);
    tick(s, {}, 290);
    assert.equal(s.traps[i].count, 1, 'zone ' + i);
    assert.equal(s.enemies.length, 0);
    assert.equal(s.stars + s.drops.length, 1);
    if (i === 5) assert.equal(s.traps[i].phase, 'active');
    else assert.equal(s.open[i], true, 'zone ' + i);
    tick(s, {}, 615);
    if (i < 8) assert.equal(s.traps[i].phase, 'ready', 'zone ' + i);
    if (i === 2) assert.equal(s.open[i], false);
    if (i === 5) assert.equal(solid(at(5, 174, 186).x, at(5, 174, 186).y, 0, s), false);
    if (i === 3) assert.ok(s.cat);
  }
});

test('人留在桥面或轨道就等待，离开后才清道，红桥始终可走', () => {
  for (const i of [5, 7]) {
    const s = stage(i);
    tick(s);
    Object.assign(s.player, { x: s.enemies[0].x, y: s.enemies[0].y });
    tick(s, {}, 130);
    assert.equal(s.traps[i].phase, 'warn');
    assert.equal(s.enemies.length, 1);
    Object.assign(s.player, triggers[i]);
    tick(s, {}, 60);
    assert.equal(s.traps[i].phase, 'active');
    if (i === 5) {
      const p = at(5, 173, 186);
      assert.ok(solid(p.x, p.y, 0, s));
      assert.ok(reachable(at(5, 68, 187), at(5, 277, 91), s));
    }
    tick(s, {}, 46);
    assert.equal(s.enemies.length, 0);
  }
});

test('大脚受伤但不被秒杀，水中青蛙上岸，门板挡正面的苹果，木马软垫只弹回', () => {
  for (const i of [2, 5, 8]) {
    const s = stage(i, 'frog');
    tick(s, {}, 245);
    assert.equal(s.enemies.length, 1);
    assert.equal(s.enemies[0].hp, 36);
    assert.ok(!solid(s.enemies[0].x, s.enemies[0].y, 0, s));
  }
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    const s = stage(i, 'boss');
    tick(s, {}, 214);
    assert.equal(s.enemies[0].hp, 825, 'zone ' + i);
  }
  const s = stage(3, 'door');
  tick(s, {}, 180);
  assert.equal(s.enemies.length, 1);
  const back = stage(3, 'door');
  back.enemies[0].facing = -1;
  tick(back, {}, 180);
  assert.equal(back.enemies.length, 0);
  const soft = stage(6, 'walker', [326, 141]);
  tick(soft, {}, 180);
  assert.equal(soft.enemies.length, 1);
});

test('喷泉要撞墙才击败，列车不扫站台，钟摆外圈只晕，鼓手被击败后减速', () => {
  for (const [i, p] of [
    [4, [283, 147]],
    [7, [251, 141]],
    [1, [117, 139]],
  ]) {
    const s = stage(i, 'walker', p);
    tick(s, {}, 160);
    assert.equal(s.enemies.length, 1);
    if (i === 4) assert.equal(s.open[4], false);
  }
  const s = stage(7, 'drummer');
  s.enemies.push({ ...s.enemies[0], ...at(7, 254, 150), id: 2, kind: 'walker' });
  tick(s, {}, 146);
  assert.equal(s.enemies.length, 1);
  assert.ok(s.enemies[0].slow > 0);
});

test('溪石和礁石逐跳往返，方向偏离留在原地，按住不连跳，半空与落点可续玩', () =>
  withStorage(() => {
    for (const line of stones) {
      let s = newGame();
      s.spawnTime = 100;
      Object.assign(s.player, line[0]);
      tick(s, { jump: true, y: -1 }, 40);
      assert.equal(distance(s.player, line[0]), 0);
      for (const dest of [...line.slice(1), ...line.slice(0, -1).reverse()]) {
        tick(s, {}, 1);
        const input = { jump: true, x: dest.x - s.player.x, y: dest.y - s.player.y };
        tick(s, input, 12);
        assert.ok(s.player.leap > 0);
        assert.ok(saveTown(s));
        s = readTown();
        tick(s, { jump: true }, 60);
        assert.ok(distance(s.player, dest) < 0.001);
        assert.ok(saveTown(s));
        s = readTown();
      }
      assert.ok(!s.player.stone);
    }
  }));

test('旧图续玩保留本局和纪录，新一晚重置地形并保留本领', () =>
  withStorage(() => {
    const old = newGame('dad', 3);
    old.version = 1;
    old.phase = 'paused';
    old.elapsed = 164;
    old.lives = 3;
    old.hp = 70;
    old.skills.power = 2;
    Object.assign(old.player, { x: 2400, y: 1680 });
    delete old.traps;
    delete old.open;
    localStorage.setItem('garden-zombie-town-v1', JSON.stringify(old));
    const s = readTown();
    assert.equal(s.version, 2);
    assert.equal(s.best, 3);
    assert.equal(s.hp, 70);
    assert.equal(s.elapsed, 164);
    assert.equal(distance(s.player, start), 0);
    assert.equal(s.lives, 3);
    s.phase = 'dawn';
    s.open[4] = true;
    s.cat = true;
    command(s, 'next');
    assert.ok(s.open.every(v => !v));
    assert.equal(s.cat, false);
    assert.equal(s.skills.power, 2);
  }));

test('转动镜头后向右按键按画面方向移动，回正恢复北向', () => {
  const s = newGame();
  tick(s, { drag: Math.PI / 2, x: 1 }, 1);
  assert.ok(s.player.y > start.y);
  assert.equal(s.player.x, start.x);
  tick(s, { reset: true, x: 1 });
  assert.ok(s.player.x > start.x);
  assert.equal(s.angle, 0);
});

test('大脚跺开裂墙并击败普通追兵', () => {
  const s = stage(4, 'boss');
  const a = at(4, 160, 161);
  Object.assign(s.player, a);
  Object.assign(s.enemies[0], a, { warningUntil: 7, stun: 0 });
  s.enemies.push({ ...s.enemies[0], kind: 'walker', id: 2, hp: 36, warningUntil: 0 });
  tick(s);
  assert.ok(s.open[4]);
  assert.ok(!solid(gates[4].x, gates[4].y, 0, s));
  assert.equal(s.enemies.length, 1);
});

test('汽笛两闪后清掉分镜里的五只移动追兵，站台和大脚不受汽笛定身影响', () => {
  const s = stage(7);
  const walker = { ...s.enemies[0], stun: 0, ready: 0 };
  s.enemies = [[208, 214], [243, 211], [277, 213], [311, 211], [344, 214]].map(
    ([x, y], i) => ({ ...walker, ...at(7, x, y), id: i + 1 }),
  );
  tick(s, {}, 46);
  assert.equal(s.traps[7].phase, 'active');
  tick(s, {}, 50);
  assert.equal(s.traps[7].count, 5);
  assert.equal(s.stars + s.drops.length, 5);
  assert.equal(s.hp, newGame().hp);
  const outside = stage(7);
  outside.enemies = [
    { ...walker, ...at(7, 251, 141) },
    { ...walker, id: 2, kind: 'boss', hp: 980 },
  ];
  tick(outside);
  assert.ok(outside.enemies.every(z => !z.stun));
});
