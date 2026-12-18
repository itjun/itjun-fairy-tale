import test from 'node:test';
import assert from 'node:assert/strict';
import { family } from '../src/zombie/campaign/family.js';
import {
  level,
  tick,
  go,
  aim,
  dodge,
  inDanger,
  skill,
  skillRange,
  inSkillRange,
  monster,
  steer,
  fire,
  fly,
  march,
  TOWER_RANGE,
} from '../src/zombie/campaign/battle.js';
import { encode, decode, saveCampaign, readCampaign, campaignKey } from '../src/zombie/campaign/save.js';
import { turn, gaitKinds } from '../src/zombie/campaign/gait.js';
import { heroPose, heroMotion } from '../src/zombie/campaign/hero.js';
import { xy, dist, journey } from '../src/zombie/campaign/town.js';

test('四位家人八向起停、按 J 出手并命中、反向移动放 K 后转回走路方向', (t) => {
  const held = new Set();
  for (const id in family) {
    const s = level(0, null, id),
      dt = 1 / 60;
    const base = xy(
      s.g.cells.find((n) => {
        const p = xy(n);
        return (
          dist(p, s.gate) > 90 &&
          Array.from({ length: 8 }, (_, i) =>
            s.g.ok(p.x + 20 * Math.cos((i * turn) / 8), p.y + 15 * Math.sin((i * turn) / 8)),
          ).every(Boolean)
        );
      }),
    );
    for (let i = 0; i < 8; i++) {
      const a = (turn * i) / 8,
        dx = Math.round(Math.cos(a)),
        dy = Math.round(Math.sin(a));
      const h = s.hero;
      Object.assign(h, base);
      if (dx) held.add(dx > 0 ? 'd' : 'a');
      if (dy) held.add(dy > 0 ? 's' : 'w');
      const old = h.stride;
      for (let f = 0; f < 10; f++) steer(s, dt, held);
      assert.equal(h.dir, i);
      assert(h.isMoving && h.stride !== old);
      held.clear();
      const foot = h.stride;
      steer(s, dt, held);
      assert(!h.isMoving && foot === h.stride && h.dir === i);
      s.monsters = [];
      s.shots = [];
      monster(s, { x: h.x + dx * 48, y: h.y + dy * 36 }, 'pot');
      s.shoot = 0;
      s.time += 20;
      fire(s, new Set(['z']));
      assert.equal(s.shots.length, 0);
      held.add('j');
      fire(s, held);
      held.clear();
      assert.equal(s.shots.length, 1);
      const b = s.shots[0];
      assert.equal(h.attack.dir, i);
      const q = heroPose(id, h, s.time + heroMotion[id].release);
      for (let t = 0; t < 16 && b.delay > 0; t++) fly(s, dt);
      assert(Math.abs(h.x + (q.wx * family[id].height) / 100 - b.x) < 0.001);
      assert(Math.abs(h.y + (q.wy * family[id].height) / 100 - (b.y - b.lift)) < 0.001);
      for (let t = 0; t < 24; t++) fly(s, dt);
      assert(s.monsters[0].hp < 64);
      s.time += 1;
      h.isMoving = true;
      h.dir = (i + 4) % 8;
      assert.equal(skill(s), false);
      assert.equal(skill(s), true);
      const cast = heroPose(id, h, s.time + 0.15);
      assert.equal(cast.dir, (i + 4) % 8);
      assert.equal(cast.bodyDir, i);
      assert.equal(heroPose(id, h, s.time + 0.46).bodyDir, h.dir);
    }
  }
});
test('八种僵尸八方向行走、冰冻和停步', (t) => {
  const s = level(0);
  const pt = xy(
    s.g.cells.find((n) => {
      const p = xy(n);
      return (
        dist(p, s.gate) > 90 &&
        Array.from({ length: 8 }, (_, i) =>
          s.g.ok(p.x + 24 * Math.cos((i * turn) / 8), p.y + 18 * Math.sin((i * turn) / 8)),
        ).every(Boolean)
      );
    }),
  );
  const dt = 1 / 60;
  for (const kind in gaitKinds) {
    for (let i = 0; i < 8; i++) {
      s.step = 'boss';
      s.monsters = [];
      s.time = 0;
      monster(s, pt, kind, kind === 'boss');
      const z = s.monsters[0],
        dx = Math.cos((i * turn) / 8),
        dy = Math.sin((i * turn) / 8);
      s.hero.x = z.x + dx * 90;
      s.hero.y = z.y + dy * 68;
      z.refresh = 1;
      z.route = [{ x: z.x + dx * 24, y: z.y + dy * 18 }];
      for (let f = 0; f < 26; f++) march(s, z, dt);
      assert.equal(z.dir, i);
      assert(z.stride > 0 && z.moving);
      const progress = z.stride;
      z.freeze = 1;
      march(s, z, dt);
      assert(!z.moving && z.stride === progress);
      z.freeze = 0;
      s.hero.x = z.x;
      s.hero.y = z.y;
      march(s, z, dt);
      assert(!z.moving && z.stride === progress);
    }
  }
});
test('九关都须近身拆塔、清完首领和守军、限时内过门，不能绕过敌人', (t) => {
  for (let i = 0; i < 9; i++) {
    const s = level(i);
    s.started = true;
    s.step = 'siege';
    s.wave = s.gifts = 2;
    s.monsters = [];
    s.goal = s.fort;
    s.hero = { ...s.hero, ...s.gems[1] };
    s.auto = true;
    if (dist(s.hero, s.fort) > TOWER_RANGE) {
      tick(s, 0.05);
      assert(!s.shots.length);
    }
    s.fort.hp = 0;
    tick(s, 0.01);
    assert.equal(s.step, 'boss');
    assert(s.monsters.length >= 3 && s.monsters[0].boss);
    s.auto = false;
    s.monsters[0].hp = 0;
    tick(s, 0.01);
    assert.equal(s.step, 'boss');
    s.monsters.forEach((z) => (z.hp = 0));
    tick(s, 0.01);
    assert.equal(s.step, 'exit');
    assert.equal(s.i, i);
    s.time = 179.99;
    const late = tick(s, 0.1);
    assert(late.lost && late.i === i);
    const q = level(i);
    q.started = true;
    q.step = 'seek';
    q.goal = q.gems[1];
    go(q, q.gate);
    for (let n = 0; n < 1200; n++) assert.equal(tick(q, 1 / 60).i, i);
    assert(dist(q.hero, q.gate) > 10);
  }
});
test('四个角色站桩都会输，移动作战能连续通过九关，过门坐标不变、增益清空', (t) => {
  let seed = 20261217;
  t.mock.method(Math, 'random', () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (const id in family) {
    const dt = 1 / 60;
    const idle = level(0, null, id);
    idle.started = true;
    idle.auto = true;
    for (let j = 0; j < 10802 && !idle.lost; j++) tick(idle, dt);

    assert(idle.lost && idle.time < 120);

    let s = level(0, null, id);
    s.auto = true;
    s.started = true;
    let prev = '',
      stages = [];
    while (!s.lost && !s.won) {
      const key = s.i + s.step + s.wave;
      if (key !== prev) {
        prev = key;
        stages.push(key);
        // 每次切换阶段都从存档恢复，之后仍须靠真实移动、普攻和技能打过去。
        const restored = decode(encode(s));
        assert(restored, id + ' ' + key + ' packs ' + s.packs + ' time ' + s.time);
        assert.equal(restored.time, s.time);
        assert.equal(restored.readyAt, s.readyAt);
        assert.equal(restored.gifts, s.wave);
        s = restored;
        if (s.step !== 'boss') go(s, s.goal);
      }
      if (s.step === 'siege' && dist(s.hero, s.fort) < 40) s.path = [];
      if (s.step === 'boss' && dist(s.hero, aim(s)) > 95 && !s.path.length) go(s, aim(s));
      if (inDanger(s) && !s.path.length) dodge(s);
      if (s.step === 'boss' || (s.monsters.length >= 4 && s.endAt - s.time > 8)) skill(s);
      const prevState = s;
      s = tick(s, dt);
      if (s !== prevState) {
        assert(
          dist(s.hero, prevState.hero) < 0.01 &&
            prevState.step === 'exit' &&
            s.id === id &&
            s.gifts === 0 &&
            s.time === 0,
        );
        assert(prevState.time < 180 && prevState.time > 100);
      }
    }

    assert(s.won, id + ' ' + s.i + ' ' + s.lost);
    assert.deepEqual(
      stages,
      journey.flatMap((_, i) =>
        [...(i ? ['seek0'] : []), 'defend0', 'seek1', 'defend1', 'siege2', 'boss2', 'exit2'].map(
          (k) => i + k,
        ),
      ),
    );
  }
});
test('守晶时读档保留瞄准目标、飞行轨迹、命中记录和妹妹的月光去重', () => {
  const s = level(0, null, 'little');
  s.started = true;
  const z = s.monsters[0];
  s.monsters = [z];
  z.x = s.hero.x + 40;
  z.y = s.hero.y;
  z.hp = z.max = 200;
  fire(s, new Set(['j']));
  const pending = decode(encode(s));
  assert.equal(pending.shots[0].target, pending.monsters[0]);
  assert(pending.shots[0].delay > 0);
  for (let i = 0; i < 6; i++) fly(s, 1 / 60);
  assert(s.shots.length);
  s.shots[0].seen.add(z);
  skill(s);
  skill(s);
  const next = s.readyAt;
  tick(s, 0.01);
  const restored = decode(encode(s));
  assert.equal(restored.shots[0].target, restored.monsters[0]);
  assert(restored.shots[0].seen.has(restored.monsters[0]));
  assert.equal(restored.zones[0].times, 2);
  assert.equal(restored.monsters[0].hp, 160);
  tick(restored, 0.01);
  assert.equal(restored.monsters[0].hp, 160);
  assert.equal(restored.readyAt, next);
  skill(restored);
  assert.equal(restored.readyAt, next);
  assert.equal(restored.zones.length, 1);
});
test('独立存档，损坏的数据不能用来跳关', (t) => {
  const values = new Map([['garden-zombie-town-v1', '旧存档']]);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  const s = level(0);
  assert(saveCampaign(s));
  assert(values.has(campaignKey));
  assert.equal(values.get('garden-zombie-town-v1'), '旧存档');
  assert.equal(readCampaign().goal.x, s.goal.x);
  for (const patch of [
    { step: 'exit' },
    { i: 9 },
    { wave: 2 },
    { time: NaN },
    { hero: null },
    { monsters: [{}] },
    { id: 'unknown' },
  ]) {
    assert.equal(decode(JSON.stringify({ ...JSON.parse(encode(s)), ...patch })), null);
  }
});

test('四人大招持续到最后一秒，范围外不受伤，三月齐落每轮只伤一次，冷却时间不变', () => {
  for (const [id, power] of Object.entries({ dad: 84, mom: 130, sister: 108, little: 76 })) {
    const s = level(0, null, id);
    s.monsters = [];
    for (const dx of [-16, 0, 16, 250]) monster(s, { x: s.hero.x + dx, y: s.hero.y }, 'pot');
    for (const z of s.monsters) {
      z.hp = 1000;
      z.freeze = 10;
    }
    assert.equal(skill(s), false);
    assert.equal(skill(s), true);
    const count = s.zones.length;
    skill(s);
    assert.equal(s.zones.length, count);
    const seconds = family[id].area.duration;
    assert(seconds >= 5);
    s.due = 20;
    for (let t = 0; t < (seconds - 1) * 60; t++) tick(s, 1 / 60);
    assert.equal(s.zones.length, 1);
    assert(1000 - s.monsters[0].hp < power);
    for (let t = 0; t < 61; t++) tick(s, 1 / 60);
    assert.equal(s.zones.length, 0);
    assert.deepEqual(
      s.monsters.map((z) => 1000 - z.hp),
      [power, power, power, 0],
    );
    s.time = family[id].cd - 0.01;
    skill(s);
    assert.equal(s.zones.length, 0);
    assert(!s.isAiming);
    s.time = family[id].cd;
    assert.equal(skill(s), false);
    assert.equal(skill(s), true);
    assert.equal(s.zones.length, count);
  }
});

test('击败八只僵尸不会升级，只有清完最后一批且水晶仍亮着才领一次本领', () => {
  const s = level(0);
  s.started = true;
  while (s.monsters.length < 8) monster(s, s.hero, 'walker');
  for (const z of s.monsters) z.hp = 0;
  tick(s, 1 / 60);
  assert.equal(s.kills, 8);
  assert.equal(s.gifts, 0);
  assert.equal(s.step, 'defend');
  s.spawn = s.packs;
  const broken = decode(encode(s));
  broken.life = 0;
  tick(broken, 1 / 60);
  assert(broken.lost);
  assert.equal(broken.gifts, 0);
  tick(s, 1 / 60);
  tick(s, 1 / 60);
  assert.equal(s.gifts, 1);
  assert.equal(s.step, 'seek');
  assert.equal(s.goal, s.gems[1]);
  assert.equal(new Set(journey.flatMap((a) => a.gifts)).size, 18);
});

test('首次按 K 只显示范围，移动后再确认才命中，暂停存档不会保留未确认的瞄准', () => {
  for (const id in family) {
    const s = level(0, null, id);
    const { radius } = family[id].area;
    const before = { ...s.hero };
    const hp = s.monsters.map(z => z.hp);
    assert.equal(skill(s), false);
    assert(s.isAiming);
    assert.equal(s.readyAt, 0);
    assert.equal(s.zones.length, 0);
    assert.equal(s.hero.attack, undefined);
    assert.deepEqual(s.monsters.map(z => z.hp), hp);
    assert.equal(decode(encode(s)).isAiming, false);
    s.started = true;
    tick(s, 0.05, new Set(['a']));
    const preview = skillRange(s);
    assert.notEqual(preview.x, before.x);
    assert.equal(preview.x, s.hero.x);
    assert.equal(preview.y, s.hero.y);
    assert.equal(preview.r, radius);
    s.monsters = [];
    for (const d of [radius, radius + 0.1]) {
      monster(s, { x: preview.x, y: preview.y + d * 0.75 }, 'pot');
    }
    assert.deepEqual(s.monsters.map(z => inSkillRange(preview,z)), [true,false]);
    assert.equal(skill(s), true);
    assert(!s.isAiming);
    assert.equal(s.readyAt, s.time + family[id].cd);
    const zone = s.zones[0];
    assert.deepEqual({ x: zone.x, y: zone.y, r: zone.r }, preview);
    tick(s, 1/60);
    assert(s.monsters[0].hp < 64);
    assert.equal(s.monsters[1].hp, 64);
    tick(s, 0.05, new Set(['a']));
    assert.notEqual(s.hero.x, preview.x);
    assert.equal(zone.x, s.hero.x);
    assert.equal(zone.y, s.hero.y);
  }
});

test('四人大招释放后随人斜走，后续伤害只打新范围里的怪，读档立即对齐脚下', () => {
  for (const [id, { area }] of Object.entries(family)) {
    const s = level(0, null, id);
    const { x, y } = s.hero;
    s.monsters = [];
    s.due = 20;
    monster(s, { x: x + area.radius - 2, y }, 'pot');
    monster(s, { x: x - area.radius - 2, y }, 'pot');
    skill(s);
    skill(s);
    tick(s, 1 / 60);
    const firstHp = 64 - area.power - area.bonus;
    assert.deepEqual(s.monsters.map(z => z.hp), [firstHp, 64], id);
    for (const z of s.monsters) z.freeze = 10;
    const held = new Set(['a', 'w']);
    for (let i = 0; i < 10; i++) {
      tick(s, 1 / 60, held);
      assert.equal(s.zones[0].x, s.hero.x, id);
      assert.equal(s.zones[0].y, s.hero.y, id);
    }
    assert(s.hero.x < x && s.hero.y < y, id);
    const saved = JSON.parse(encode(s));
    Object.assign(saved.zones[0], { x, y });
    const restored = decode(JSON.stringify(saved));
    assert.equal(restored.zones[0].x, s.hero.x, id);
    assert.equal(restored.zones[0].y, s.hero.y, id);
    for (let i = 0; i < Math.ceil(s.zones[0].interval * 60); i++) tick(restored, 1 / 60);
    assert.deepEqual(restored.monsters.map(z => z.hp), [firstHp, 64 - area.power], id);
  }
});

test('更新前已落下的三处月光读档后仍共享命中记录，不会在重叠处重复扣血', () => {
  const s = level(0, null, 'little');
  const z = s.monsters[0];
  s.monsters = [z];
  Object.assign(z, { x: s.hero.x, y: s.hero.y, hp: 200 });
  s.started = true;
  s.readyAt = 9;
  const group = new Set([z]);
  s.zones = [0, 1, 2].map((i) => ({
    x: z.x, y: z.y, r: 55, power: 76, times: i ? 1 : 0, interval: 0, duration: 0.8,
    age: -i * 0.1, next: 0, group,
  }));
  const restored = decode(encode(s));
  assert.equal(restored.zones[0].group, restored.zones[1].group);
  assert(restored.zones[2].group.has(restored.monsters[0]));
  for (let t = 0; t < 18; t++) tick(restored, 1 / 60);
  assert.equal(restored.monsters[0].hp, 200);
  assert.equal(restored.readyAt, 9);
});
