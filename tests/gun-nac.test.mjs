import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFlight,
  tick,
  decodeFlight,
  shopBuy,
  depart,
  continueFlight,
  nextSpeed,
  setFlightWidth,
} from '../src/gun-nac/flight.js';
import {
  AREA_NAMES,
  BOSS,
  LAST_AREA,
  ROUTES,
  SEGMENTS,
  SEGMENT_STARTS,
  playBounds,
  segmentAt,
  spawnFoe,
} from '../src/gun-nac/stages.js';
import { bomb, bombGeometry, bombTouches, collect, shoot, supply } from '../src/gun-nac/arsenal.js';
import { lightningBolts } from '../src/gun-nac/lightning.js';
import { enterBoss, bossTargets, hitBoss, updateBoss } from '../src/gun-nac/bosses.js';
import { AREA_THEMES, STAGE_THEMES, BOSS_THEME } from '../src/gun-nac/sound.js';
import { BASE_SHIP_SIZE, WINGED_SHIP_WIDTH, WINGED_SHIP_HEIGHT } from '../src/gun-nac/ship-art.js';
import { crescentDrawSize } from '../src/gun-nac/crescent.js';
import { makePilot } from '../scripts/helpers/gun-nac-pilot.mjs';
import sharp from 'sharp';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUALITY_KEY, readQuality, writeQuality } from '../src/gun-nac/view.js';
import { SHIP_CANVAS_SIZE } from '../src/gun-nac/ship-art.js';
import { WEAPON_SPRITES } from '../src/gun-nac/weapon-atlas.js';
import { applyPose, capturePose } from '../src/gun-nac/pose.js';

test('固定输入与战斗中断保存逐帧一致', () => {
  const s = newFlight({ seed: 6 });
  for (let i = 0; i < 700; i++) tick(s, { fire: true, x: i < 20 ? -1 : 0 });
  const restored = decodeFlight(JSON.stringify(s));
  for (let i = 0; i < 240; i++) {
    const input = { fire: true, x: i % 70 < 33 ? 1 : -1, bomb: i === 5 };
    tick(s, input);
    tick(restored, input);
  }
  assert.deepEqual(restored, s);
  assert.equal(decodeFlight('{}'), null);
  assert.equal(decodeFlight('bad'), null);
});
test('五种武器、机翼与四档机速通过实际拾取与开火生效', () => {
  const s = newFlight();
  for (let g = 1; g <= 5; g++) {
    collect(s, { kind: 'gun' + g });
    s.shots = [];
    shoot(s);
    assert.ok(s.shots.every((b) => b.gun === g));
  }
  // 4 号火龙要明显向前喷出；自动连射时仍保留可用射程
  collect(s, { kind: 'gun4' });
  s.ship.power = 2;
  s.shots = [];
  s.fireRun = 180;
  shoot(s);
  assert.ok(s.shots.length >= 2);
  assert.ok(s.shots.every((b) => b.gun === 4 && b.life >= 52));
  s.shots = [];
  s.cooldown = 0;
  tick(s, { autoFire: false });
  assert.equal(s.shots.length, 0);
  tick(s, {});
  assert.ok(s.shots.some((b) => b.gun === 4));
  const flameY = s.shots.find((b) => b.gun === 4).y;
  for (let i = 0; i < 18; i++) tick(s, { autoFire: false });
  assert.ok(s.shots.some((b) => b.gun === 4 && b.y < flameY - 40));
  // 3 号是小月牙：低伤、打中就没，不穿透也不劈弹。换枪留下等级。
  collect(s, { kind: 'gun3' });
  s.ship.power = 1;
  s.ship.wing = false;
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 1);
  assert.equal(s.shots[0].gun, 3);
  assert.ok(s.shots[0].damage < 2);
  assert.ok(s.shots[0].damage > 1.05);
  const crescentDamage = s.shots[0].damage;
  s.shots = [];
  s.ship.gun = 2;
  shoot(s);
  assert.ok(s.shots[0].damage > crescentDamage * 3);
  s.ship.gun = 3;
  assert.equal(s.shots[0].pierce, undefined);
  assert.equal(s.shots[0].hit, undefined);
  const drawSize = crescentDrawSize(s.shots[0].r);
  assert.ok(drawSize >= 8 && drawSize <= 10);
  s.ship.power = 2;
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 2);
  s.ship.power = 8;
  s.ship.wing = true;
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 8);
  s.ship.gun = 3;
  s.ship.power = 6;
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 6);
  collect(s, { kind: 'gun1' });
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 6);
  s.shots = [];
  shoot(s);
  assert.ok(s.shots.length >= 5);
  assert.ok(s.shots.every((b) => b.gun === 1));
  s.ship.gun = 3;
  s.ship.power = 4;
  collect(s, { kind: 'gun5' });
  assert.equal(s.ship.gun, 5);
  assert.equal(s.ship.power, 4);
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 5);
  s.ship.power = 6;
  collect(s, { kind: 'gun2' });
  assert.equal(s.ship.gun, 2);
  assert.equal(s.ship.power, 6);
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 6);
  assert.ok(s.shots.every((b) => b.gun === 2 && b.damage > 10 && b.blast > 20));
  collect(s, { kind: 'gun4' });
  s.shots = [];
  shoot(s);
  assert.equal(s.ship.power, 6);
  assert.equal(s.shots.length, 6);
  s.ship.gun = 5;
  s.ship.power = 1;
  s.ship.wing = false;
  for (let i = 0; i < 12; i++) collect(s, { kind: 'gun5' });
  assert.equal(s.ship.power, 3);
  collect(s, { kind: 'wing' });
  for (let i = 0; i < 12; i++) collect(s, { kind: 'gun5' });
  assert.equal(s.ship.power, 8);
  const speeds = [];
  for (let i = 0; i < 4; i++) {
    nextSpeed(s);
    speeds.push(s.ship.speed);
  }
  assert.equal(new Set(speeds).size, 4);
  const beforeBack = s.ship.speed;
  nextSpeed(s, -1);
  assert.equal(s.ship.speed, ((beforeBack - 2 + 4) % 4) + 1);
  nextSpeed(s, 1);
  assert.equal(s.ship.speed, beforeBack);
  for (const t of 'FBTW') {
    s.bombs = [];
    s.ship.stock = 10;
    collect(s, { kind: 'bomb' + t });
    bomb(s);
    assert.equal(s.bombs[0].kind, t);
    assert.ok(s.ship.stock < 11);
  }
});
test('2 号霹雳导弹一次打出多枚，并转向侧面的敌机', () => {
  const s = newFlight();
  s.wait = 400;
  s.ship.gun = 2;
  s.ship.power = 1;
  s.shots = [];
  shoot(s);
  assert.equal(s.shots.length, 2);
  assert.ok(s.shots.every((b) => b.damage >= 7 && b.blast >= 24));
  const foe = spawnFoe(s, 'scout', 36, 150);
  for (let i = 0; i < 10; i++) tick(s, { autoFire: false });
  const live = s.shots.filter((b) => b.gun === 2 && !b.dead);
  assert.ok(live.length >= 1);
  assert.ok(live.every((b) => b.lock === 'e' + foe.id && b.vx < -0.2));
});
test('3 号圆月弯刀追最近的敌人，目标没了就改追下一只', () => {
  const s = newFlight({ seed: 2 });
  s.wait = 99999;
  s.ship.gun = 3;
  s.ship.power = 1;
  s.shots = [];
  const side = spawnFoe(s, 'scout', 36, -24);
  side.age = 2;
  shoot(s);
  for (let i = 0; i < 12; i++) tick(s, { autoFire: false });
  const shot = s.shots.find((b) => b.gun === 3 && !b.dead);
  assert.ok(shot);
  assert.equal(shot.lock, 'e' + side.id);
  assert.ok(shot.vx < -0.4, `月牙应向左追，vx=${shot.vx}`);
  const other = spawnFoe(s, 'scout', 210, 80);
  other.age = 8;
  side.dead = true;
  for (let i = 0; i < 16; i++) tick(s, { autoFire: false });
  const still = s.shots.find((b) => b.gun === 3 && !b.dead);
  assert.ok(still);
  assert.equal(still.lock, 'e' + other.id);
  assert.ok(still.vx > 0.3, `目标换到右边后应向右拐，vx=${still.vx}`);
});
test('击落、续关、商店和预送炸弹各结算一次', () => {
  const s = newFlight({ area: 1 });
  assert.equal(s.ship.lives, 15);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 1);
  s.ship.cash = 50;
  s.phase = 'shop';
  assert.equal(shopBuy(s, 'parcel', 3), true);
  assert.equal(s.orders[3], 1);
  assert.equal(shopBuy(s, 'turbo'), true);
  assert.equal(s.ship.cash, 40);
  assert.equal(depart(s), true);
  assert.equal(depart(s), false);
  assert.equal(shopBuy(s, 'wing'), false);
  s.phase = 'shop';
  depart(s);
  assert.equal(s.area, 3);
  assert.equal(s.ship.stock, 5);
  assert.equal(s.orders[3], 0);
  s.ship.inv = 0;
  s.ship.lives = 0;
  s.hostile.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, r: 3, age: 0, life: 10 });
  tick(s);
  assert.equal(s.phase, 'over');
  assert.equal(s.ship.cash, 20);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 1);
  assert.equal(continueFlight(s), true);
  assert.equal(continueFlight(s), false);
  assert.equal(s.ship.lives, 15);
  assert.equal(s.area, 3);
  assert.equal(s.ship.turbo, 1);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 1);
});
test('卸翼把等级收到 3 级，坠机留下这级并减半钱', () => {
  const s = newFlight();
  s.wait = 10000;
  collect(s, { kind: 'gun3' });
  collect(s, { kind: 'wing' });
  for (let i = 0; i < 5; i++) collect(s, { kind: 'gun3' });
  collect(s, { kind: 'chip' });
  collect(s, { kind: 'bombB' });
  collect(s, { kind: 'bombB' });
  collect(s, { kind: 'bombB' });
  assert.equal(s.ship.gun, 3);
  assert.equal(s.ship.power, 6);
  assert.equal(s.ship.bomb, 'B');
  assert.equal(s.ship.bombPower, 3);
  s.ship.cash = 40;
  s.ship.inv = 0;
  s.hostile.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, r: 3, age: 0, life: 10 });
  tick(s);
  assert.equal(s.ship.wing, false);
  assert.equal(s.ship.lives, 15);
  assert.equal(s.ship.gun, 3);
  assert.equal(s.ship.power, 3);
  assert.equal(s.ship.cash, 40);
  s.ship.inv = 0;
  s.items.push({ x: s.ship.x, y: s.ship.y, ox: s.ship.x, age: 0, kind: 'gun1', r: 6 });
  s.hostile.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, r: 3, age: 0, life: 10 });
  tick(s);
  assert.equal(s.ship.lives, 14);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 3);
  assert.equal(s.ship.bombPower, 1);
  assert.equal(s.ship.bomb, 'B');
  assert.equal(s.ship.cash, 20);
  assert.equal(s.ship.chips, 1);
  s.ship.lives = 0;
  s.ship.inv = 0;
  s.ship.gun = 4;
  s.ship.power = 3;
  s.hostile.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, r: 3, age: 0, life: 10 });
  tick(s);
  assert.equal(s.phase, 'over');
  assert.equal(continueFlight(s), true);
  assert.equal(s.ship.lives, 15);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 1);
});
test('没有机翼时读档把超过 3 级的武器收下来，连射也不会糊成一片', () => {
  const s = newFlight({ seed: 3 });
  s.wait = 99999;
  s.ship.wing = false;
  s.ship.power = 8;
  s.ship.gun = 1;
  const loaded = decodeFlight(JSON.stringify(s));
  assert.equal(loaded.ship.power, 3);
  loaded.enemies = [];
  loaded.hostile = [];
  loaded.hazards = [];
  loaded.shots = [];
  loaded.wait = 99999;
  shoot(loaded);
  assert.equal(loaded.shots.length, 5);
  assert.equal(loaded.cooldown, 11);
  loaded.ship.turbo = 5;
  loaded.shots = [];
  shoot(loaded);
  assert.equal(loaded.cooldown, 8);
  loaded.ship.wing = true;
  loaded.ship.power = 8;
  loaded.ship.turbo = 0;
  loaded.cooldown = 0;
  loaded.shots = [];
  let fires = 0;
  for (let i = 0; i < 60; i++) {
    const n = loaded.shots.length;
    tick(loaded, { autoFire: true });
    if (loaded.shots.length > n) fires++;
  }
  assert.equal(fires, 5, `60 步里开火 ${fires} 次`);
});
test('兔眼独立，海底、沙下与陶偶行走期间不受枪击', () => {
  for (const kind of ['rabbit', 'octopus', 'tower', 'clay', 'trench', 'sub', 'rig']) {
    const s = newFlight();
    enterBoss(s, kind);
    for (let i = 0; i < 90; i++) updateBoss(s);
    if (kind === 'rabbit') {
      const z = bossTargets(s.boss);
      assert.equal(z.length, 2);
      hitBoss(s.boss, z[0], 1000);
      assert.equal(bossTargets(s.boss).length, 1);
    } else {
      const open = new Set();
      for (let i = 0; i < 280; i++) {
        updateBoss(s);
        open.add(!!bossTargets(s.boss).length);
      }
      assert.equal(open.size, 2);
    }
  }
});
test('正常输入从 0 号开场区起飞，连续打过十区与结局', () => {
  const s = newFlight({ area: 0, seed: 0x16f00d }),
    pilot = makePilot(),
    seen = new Map(),
    times = [],
    restored = new Set();
  let previous = s.area,
    start = s.frame,
    midSave = false,
    tries = 0;
  while (s.phase !== 'ending' && s.frame < 560000) {
    if (s.phase === 'over') {
      assert.ok(++tries < 6, '飞手多次坠毁 ' + s.area);
      continueFlight(s);
    }
    if (s.phase === 'shop') {
      const copy = decodeFlight(JSON.stringify(s));
      assert.deepEqual(copy, { ...s, sounds: [] });
      if (s.ship.cash >= 6) shopBuy(s, 'turbo');
      depart(s);
    }
    if (previous !== s.area) {
      times.push([previous, Math.round((s.frame - start) / 60)]);
      start = s.frame;
      previous = s.area;
    }
    if (s.boss) {
      const group = seen.get(s.area) || new Set();
      group.add(s.boss.kind);
      seen.set(s.area, group);
      if (s.boss.hp < s.boss.maxHp * 0.62 && !restored.has(s.area)) {
        restored.add(s.area);
        assert.deepEqual(decodeFlight(JSON.stringify(s)).boss, s.boss);
        midSave = true;
      }
    }
    tick(s, pilot(s));
  }
  times.push([s.area, Math.round((s.frame - start) / 60)]);
  assert.equal(
    s.phase,
    'ending',
    JSON.stringify({ area: s.area, frame: s.frame, boss: s.boss, ship: s.ship }),
  );
  assert.ok(midSave);
  for (let i = 0; i <= LAST_AREA; i++)
    assert.deepEqual(
      [...seen.get(i)],
      ROUTES[i].filter((e) => e.boss).map((e) => e.boss),
    );
  assert.equal(s.area, LAST_AREA);
  assert.equal(Object.keys(BOSS).length, 21);
  console.log('全程实飞各区秒数', JSON.stringify(times), '续关', tries);
});

test('十区 21 场首领互不重复，表里正好 21 种', () => {
  const kinds = ROUTES.flatMap((route) => route.filter((e) => e.boss).map((e) => e.boss));
  assert.equal(kinds.length, 21);
  assert.equal(new Set(kinds).size, 21);
  assert.equal(Object.keys(BOSS).length, 21);
  for (const kind of kinds) assert.ok(BOSS[kind], kind);
});

test('新六首领能进场、有开合窗口，8 级弯刀不能两秒清掉', () => {
  for (const kind of ['lighthouse', 'rig', 'coral', 'trench', 'sub', 'arm']) {
    const s = newFlight();
    enterBoss(s, kind);
    assert.equal(s.boss.kind, kind);
    assert.ok(s.boss.maxHp >= 400, kind);
    let sawOpen = false;
    let sawClosed = !s.boss.open;
    for (let i = 0; i < 360; i++) {
      updateBoss(s);
      if (bossTargets(s.boss).length) sawOpen = true;
      else if (s.boss.age > 72) sawClosed = true;
    }
    assert.equal(sawOpen, true, kind + ' 应能受击');
    if (['rig', 'trench', 'sub'].includes(kind)) assert.equal(sawClosed, true, kind + ' 应有躲避窗');
  }
  const s = newFlight();
  s.ship.gun = 3;
  s.ship.power = 8;
  s.ship.wing = true;
  enterBoss(s, 'clay');
  for (let i = 0; i < 72; i++) updateBoss(s);
  const startHp = s.boss.hp;
  for (let i = 0; i < 120; i++) tick(s, { fire: true, autoFire: true });
  const lost = startHp - s.boss.hp;
  assert.ok(lost < startHp * 0.55, `两秒内只应打掉一部分，实际掉了 ${lost}/${startHp}`);
  assert.ok(s.boss.hp > 0, '两秒内不该被 8 级弯刀清空');
});

test('汉化版首段固定输入保留四档位移、子弹与补给时序', () => {
  const speeds = [56, 75, 93, 112];
  for (let i = 0; i < 4; i++) {
    const s = newFlight();
    s.ship.speed = i + 1;
    for (let f = 0; f < 20; f++) tick(s, { x: 1 });
    assert.equal(Math.trunc(s.ship.x - 128), speeds[i]);
  }
  const s = newFlight({ area: 1 });
  let firstEnemy, firstItem, firstKind;
  for (let f = 1; f <= 800; f++) {
    tick(s, { x: f <= 34 ? -1 : 0, fire: true });
    if (f === 8) {
      // 1 级散射仍是每 7 帧一发；弹变多以后间隔才拉长。两发都还在场上，速度是 9。
      assert.equal(s.shots.length, 2);
      assert.ok(s.shots.every((b) => b.vy === -9));
    }
    if (s.enemies.length) firstEnemy ??= f;
    const item = s.items.find((entry) => entry.age >= 0);
    if (item) {
      firstItem ??= f;
      firstKind ??= item.kind;
    }
  }
  assert.equal(firstEnemy, 108);
  // 开局不再白送武器。第一件补给是钱袋，来自中段运输机。
  assert.equal(firstItem, 741);
  assert.equal(firstKind, 'money');
  enterBoss(s, 'rabbit');
  for (let f = 0; f < 72; f++) updateBoss(s);
  let open = 0;
  for (let f = 0; f < 180; f++) {
    updateBoss(s);
    if (bossTargets(s.boss).length) open++;
  }
  assert.equal(open, 68);
});
test('击破场景物件、折向光束和落底泡弹各自触发', () => {
  const s = newFlight({ area: LAST_AREA });
  s.wait = 10000;
  s.ship.inv = 999;
  s.hostile.push({
    x: 100,
    y: 60,
    vx: 0,
    vy: 2,
    side: -1,
    age: 29,
    turnAt: 30,
    r: 2,
    life: 90,
    kind: 'elbow',
  });
  tick(s, { autoFire: false });
  assert.equal(s.hostile[0].vx, -2);
  assert.equal(s.hostile[0].vy, 0);
  s.hostile = [{ x: 128, y: 221, vx: 0, vy: 2, r: 6, life: 120, age: 0, kind: 'bubble', burstY: 222 }];
  tick(s, { autoFire: false });
  assert.equal(s.hostile.length, 9);
  assert.ok(s.hostile.every((b) => b.vy < 0));
  enterBoss(s, 'burrow');
  const tile = s.boss.tiles[0];
  s.ship.x = tile.x;
  s.ship.y = tile.y + 14;
  for (let n = 0; n < 40 && tile.hp > 0; n++) tick(s, { fire: true });
  assert.equal(tile.hp, 0);
});
test('商店可寄下一关，终关换弹和封顶余额可跨保存恢复', () => {
  const s = newFlight({ area: LAST_AREA - 1 });
  s.phase = 'shop';
  s.ship.cash = 53;
  s.ship.stock = 15;
  assert.ok(shopBuy(s, 'parcel', LAST_AREA));
  const restored = decodeFlight(JSON.stringify(s));
  assert.ok(depart(restored));
  assert.equal(restored.area, LAST_AREA);
  assert.equal(restored.ship.stock, 20);
  assert.equal(restored.ship.cash, 9);
  assert.equal(restored.orders[LAST_AREA], 0);
  assert.ok(!depart(restored));
  assert.equal(decodeFlight(JSON.stringify({ ...restored, ship: { ...restored.ship, gun: 7 } })), null);
});
test('战场固定 4∶3，开局不再白送五种武器', () => {
  for (let area = 0; area <= LAST_AREA; area++) {
    assert.notEqual(ROUTES[area][0].wave, 'I', `第 ${area} 区不应再以五武器编队起手`);
    const s = newFlight({ area, width: 426 });
    assert.equal(s.width, 256);
    assert.equal(s.ship.gun, 1);
    assert.equal(s.ship.lives, 15);
  }
  const flight = newFlight({ area: 1, width: 426 });
  flight.wait = 10000;
  const { left, right, width } = playBounds(flight);
  assert.equal(width, 256);
  assert.equal(left, 0);
  assert.equal(right, 256);
  for (let i = 0; i < 120; i++) tick(flight, { x: -1 });
  assert.equal(flight.ship.x, left + 6);
  for (let i = 0; i < 240; i++) tick(flight, { x: 1 });
  assert.equal(flight.ship.x, right - 6);
  flight.ship.x = 400;
  setFlightWidth(flight, 540);
  assert.equal(flight.width, 256);
  assert.equal(flight.ship.x, 250);
});

test('小飞机、小月牙不劈弹，掉落以钱和芯片为主', () => {
  assert.equal(BASE_SHIP_SIZE, 16);
  assert.equal(WINGED_SHIP_WIDTH, 26);
  assert.equal(WINGED_SHIP_HEIGHT, 16);

  const s = newFlight({ area: 1 });
  s.wait = 9999;
  collect(s, { kind: 'gun3' });
  s.ship.power = 1;
  s.ship.x = 128;
  s.ship.y = 180;
  s.hostile.push({ x: 128, y: 155, vx: 0, vy: 0, r: 4, age: 0, life: 99, kind: 'pearl', breakable: 1 });
  const e1 = spawnFoe(s, 'scout', 128, 120, 'ground', 1, 0);
  const e2 = spawnFoe(s, 'scout', 128, 90, 'ground', 1, 0);
  e1.shotAt = e2.shotAt = 9999;
  shoot(s);
  for (let i = 0; i < 40; i++) {
    s.cooldown = 99;
    tick(s, { autoFire: false });
  }
  assert.equal(s.hostile.length, 1, '主炮不再劈掉敌弹');
  assert.ok(s.enemies.some((e) => e.id === e2.id), '打中第一只后月牙就消失，打不到后面那只');

  const lootGame = newFlight({ area: 1, seed: 42 });
  lootGame.wait = 9999;
  for (let i = 0; i < 60; i++) {
    const foe = spawnFoe(lootGame, 'scout', 80, 80, 'ground', 1, 0);
    foe.hp = 1;
    lootGame.shots.push({ x: 80, y: 80, vx: 0, vy: -4, gun: 1, age: 0, r: 2, damage: 5, life: 20 });
    tick(lootGame, { autoFire: false });
    lootGame.shots = [];
  }
  const combatKinds = lootGame.items.map((it) => it.kind);
  const wingCount = combatKinds.filter((k) => k === 'wing').length;
  const moneyCount = combatKinds.filter((k) => k === 'money').length;
  const chipCount = combatKinds.filter((k) => k === 'chip').length;
  assert.ok(moneyCount >= 4, '击落主要掉钱袋');
  assert.ok(chipCount >= 2, '升级芯片比机翼常见');
  assert.ok(wingCount <= 1, '机翼不再高频掉落');

  const supGame = newFlight({ area: 1, seed: 7 });
  for (let i = 0; i < 16; i++) supply(supGame, 128, 60);
  const supKinds = supGame.items.map((it) => it.kind);
  assert.equal(supKinds[0], 'money');
  assert.equal(supKinds.filter((k) => k === 'wing').length, 1);
  assert.ok(supKinds.filter((k) => k === 'money').length > supKinds.filter((k) => k === 'wing').length);
});

test('第 0～9 区与首领战各自拥有独立的背景音乐编曲，八关旋律与配器互不重复', () => {
  assert.equal(STAGE_THEMES.length, 9);
  const ids = new Set();
  const melodies = new Set();
  const basses = new Set();
  assert.equal(AREA_THEMES.length, 10);
  for (let area = 0; area <= 9; area++) {
    const t = AREA_THEMES[area];
    assert.ok(t.id && t.root > 100);
    assert.equal(t.melody.length, 64, `第 ${area} 区拥有完整 64 步主旋律`);
    assert.equal(t.bass.length, 64, `第 ${area} 区拥有完整 64 步低音线`);
    ids.add(t.id);
    melodies.add(JSON.stringify(t.melody));
    basses.add(JSON.stringify(t.bass));
  }
  assert.equal(ids.size, 10);
  assert.equal(melodies.size, 10);
  assert.equal(basses.size, 10);
  assert.equal(BOSS_THEME.melody.length, 64);
  assert.ok(!ids.has(BOSS_THEME.id));
});
test('F 雷达：四道水波纹先后从机身扫出，圈内敌弹被清除，圈外不算', () => {
  const b = { kind: 'F', power: 1, age: 30, x: 100, y: 160 };
  const g = bombGeometry(b, { x: 100, y: 160 });
  assert.equal(g.waves.length, 2, '第 30 步应有两道波');
  assert.ok(g.ring > 120 && g.ring < 140, g.ring);
  assert.equal(bombTouches(b, g, 100, 160 - g.ring * 0.5, 2), true);
  assert.equal(bombTouches(b, g, 100, 160 - g.ring - 20, 2), false);
  assert.equal(bombGeometry({ ...b, age: 1 }, { x: 100, y: 160 }).waves.length, 1);
  assert.equal(bombGeometry({ ...b, age: 50 }, { x: 100, y: 160 }).waves.length, 3);
});
test('T 雷电：整屏无死角，任何位置的敌弹都会被清掉，强度越高折线越多、判定越宽', () => {
  for (let power = 1; power <= 4; power++)
    for (const age of [0, 10, 60, 110, 121]) {
      const b = { kind: 'T', power, age, x: 0, y: 0 };
      const g = bombGeometry(b, { x: 40, y: 200 });
      assert.equal(g.strands.length, 4 + power, `Lv.${power} 折线数`);
      let missed = 0;
      for (let x = 0; x <= 256; x += 4)
        for (let y = -4; y <= 244; y += 4) if (!bombTouches(b, g, x, y, 0)) missed++;
      assert.equal(missed, 0, `Lv.${power} age ${age} 漏掉 ${missed} 个点`);
    }
  assert.ok(bombGeometry({ kind: 'T', power: 4, age: 10 }, { x: 0 }).width > bombGeometry({ kind: 'T', power: 1, age: 10 }, { x: 0 }).width);
});
test('T 雷电形态：折裂主干加分叉，开头自上而下劈落，隔几步换形，同一步形状固定，且都落在判定带内', () => {
  const at = (power, age) => {
    const g = bombGeometry({ kind: 'T', power, age }, { x: 128 });
    return { g, ...lightningBolts(g, age, 122) };
  };
  for (const power of [1, 4]) {
    let branches = 0;
    for (let age = 0; age <= 121; age += 7) {
      const { g, bolts } = at(power, age);
      assert.equal(bolts.length, g.strands.length);
      bolts.forEach(({ main, branches: bs }, i) => {
        const cx = g.strands[i].points[0][0];
        branches += bs.length;
        for (const pts of [main, ...bs.map((b) => b.points)])
          for (const [x] of pts) assert.ok(Math.abs(x - cx) <= g.width + 1e-6, `Lv.${power} age ${age} 越出判定带`);
      });
    }
    assert.ok(branches > 0, `Lv.${power} 应有分叉`);
  }
  // 劈落：第 1 步只到屏幕上部，第 8 步已到屏底。
  const early = at(1, 1).bolts[0].main;
  const late = at(1, 8).bolts[0].main;
  assert.ok(early.at(-1)[1] < 120, '开头只劈到上半屏');
  assert.ok(late.at(-1)[1] >= 247 - 1e-6 && late[0][1] === -12, '之后从屏顶一路到屏底');
  assert.ok(late.length >= 33, '主干足够细碎');
  // 同一步结果固定，换形周期内不变，周期之间会变。
  assert.deepEqual(at(2, 30).bolts, at(2, 30).bolts);
  assert.deepEqual(at(2, 30).bolts, at(2, 31).bolts);
  assert.notDeepEqual(at(2, 30).bolts, at(2, 34).bolts);
  // 亮度：开头与回击时猛亮，结尾渐隐。
  assert.equal(at(1, 2).flash, 1);
  assert.ok(at(1, 121).bright < at(1, 60).bright);
});
test('F 雷达：波前扫过时敌人受重伤，扫不到的远处敌人不受伤，弹幕被清空', () => {
  const s = newFlight({ area: 0, seed: 7 });
  s.phase = 'flight';
  s.enemies = [];
  s.hostile = [];
  s.hazards = [];
  s.ship.stock = 5;
  s.ship.bomb = 'F';
  s.bombs.push({ kind: 'F', power: 1, age: 0, x: s.ship.x, y: s.ship.y, life: 148 });
  const near = spawnFoe(s, 'scout', 128, 100, 'ground', 1, 0);
  near.age = 5;
  near.hp = 999;
  const hp0 = near.hp;
  s.enemies.push(near);
  s.hostile.push({ kind: 'round', x: 128, y: 120, vx: 0, vy: 0, r: 2, life: 999, age: 0 });
  for (let i = 0; i < 60; i++) tick(s, {});
  assert.ok(near.hp < hp0 - 10, `敌人应被波前打中: ${near.hp}`);
  assert.equal(s.hostile.filter((h) => h.kind === 'round' && !h.dead).length, 0, '圈内敌弹应被清除');
  for (let i = 0; i < 100; i++) tick(s, {});
  assert.equal(s.bombs.length, 0, '雷达放完自己消失');
});

const GUN_NAC_ART = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'gun-nac');
test('高清图集：精灵每格 1024，背景 2560×1920，与源图格数一致', async () => {
  const expected = {
    'craft.webp': [5120, 4096],
    'bosses.webp': [4096, 4096],
    'weapons.webp': [2048, 1780],
    'hangar.webp': [2560, 1920],
  };
  for (const list of SEGMENTS) for (const seg of list) expected[`seg-${seg.id}.webp`] = [2560, 1920];
  for (const [file, [width, height]] of Object.entries(expected)) {
    const meta = await sharp(join(GUN_NAC_ART, file)).metadata();
    assert.deepEqual([meta.width, meta.height], [width, height], file);
  }
  assert.equal(SHIP_CANVAS_SIZE, 512);
});

// 图集曾经整行错开一格：画面上的「2」实际是 3 号图标，捡起来就变成圆月弯刀。
const PICKUP_ICONS = [
  ['i1', 391, 324, 16, 16],
  ['i2', 408, 324, 16, 16],
  ['i3', 425, 324, 16, 16],
  ['i4', 442, 324, 16, 16],
  ['i5', 459, 324, 16, 16],
  ['iF', 392, 363, 14, 14],
  ['iB', 409, 363, 14, 14],
  ['iT', 426, 363, 14, 14],
  ['iW', 443, 363, 14, 14],
];
test('拾取图标上的数字和字母与武器号一致', async () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const sheet = await sharp(join(root, 'docs/design/gun-nac-hd/source/original-weapons.png'))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const white = (data, width, height, channels) => {
    const mask = [];
    for (let i = 0; i < width * height; i++) {
      const o = i * channels;
      mask.push(data[o] > 200 && data[o + 1] > 200 && data[o + 2] > 200);
    }
    return mask;
  };
  const sourceMask = ([, x, y, w, h]) => {
    const data = Buffer.alloc(w * h * 3);
    for (let row = 0; row < h; row++) {
      const start = ((y + row) * sheet.info.width + x) * 3;
      sheet.data.copy(data, row * w * 3, start, start + w * 3);
    }
    return white(data, w, h, 3);
  };
  const masks = new Map(PICKUP_ICONS.map((spec) => [spec[0], sourceMask(spec)]));
  for (const spec of PICKUP_ICONS) {
    const [name, , , w, h] = spec;
    const r = WEAPON_SPRITES[name];
    const cell = await sharp(join(GUN_NAC_ART, 'weapons.webp'))
      .extract({ left: r.x, top: r.y, width: r.w, height: r.h })
      .resize(w + 2, h + 2, { kernel: 'nearest' })
      .removeAlpha()
      .raw()
      .toBuffer();
    const inner = Buffer.alloc(w * h * 3);
    const stride = (w + 2) * 3;
    for (let row = 0; row < h; row++) {
      const start = (row + 1) * stride + 3;
      cell.copy(inner, row * w * 3, start, start + w * 3);
    }
    const got = white(inner, w, h, 3);
    const score = (mask) => {
      let hit = 0;
      let total = 0;
      for (let i = 0; i < mask.length; i++)
        if (mask[i]) {
          total++;
          if (got[i]) hit++;
        }
      return total ? hit / total : 0;
    };
    const self = score(masks.get(name));
    assert.ok(self > 0.45, `${name} 应保留原版白字，重合 ${self.toFixed(2)}`);
    const index = PICKUP_ICONS.indexOf(spec);
    // 字母笔画彼此很像，只对 1～5 号圆标做错位检查。
    if (!name.startsWith('i') || name.length !== 2 || name[1] < '1' || name[1] > '5') continue;
    for (const other of [index - 1, index + 1]) {
      if (other < 0 || other >= PICKUP_ICONS.length || PICKUP_ICONS[other][3] !== w) continue;
      const neighbor = score(masks.get(PICKUP_ICONS[other][0]));
      assert.ok(
        self > neighbor + 0.15,
        `${name} 画成了旁边的 ${PICKUP_ICONS[other][0]}（${self.toFixed(2)} / ${neighbor.toFixed(2)}）`,
      );
    }
  }
});

const ALL_SEGMENTS = SEGMENTS.flat();
test('滚动背景上下边缘无缝衔接，不含硬切割接缝', async () => {
  for (const { id } of ALL_SEGMENTS) {
    const file = `seg-${id}.webp`;
    const { data, info } = await sharp(join(GUN_NAC_ART, file))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    let sum = 0;
    for (let x = 0; x < width; x++) {
      const top = x * 3;
      const bot = ((height - 1) * width + x) * 3;
      sum +=
        (Math.abs(data[top] - data[bot]) +
          Math.abs(data[top + 1] - data[bot + 1]) +
          Math.abs(data[top + 2] - data[bot + 2])) /
        3;
    }
    const meanDiff = sum / width;
    assert.ok(meanDiff < 4.5, `${file} 上下边缘平均色差过大: ${meanDiff.toFixed(2)}`);
  }
});

test('十区 37 段背景不与浅蓝白小飞机撞色，且每段都有素材和地名', async () => {
  assert.equal(SEGMENTS.length, AREA_NAMES.length);
  assert.equal(ALL_SEGMENTS.length, 37);
  for (const { id, name, note } of ALL_SEGMENTS) {
    assert.ok(name && note, `${id} 缺地名`);
    const { data } = await sharp(join(GUN_NAC_ART, `seg-${id}.webp`))
      .resize(320, 240)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let near = 0;
    for (let i = 0; i < data.length; i += 3) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 150 && g > 180 && b > 200 && b >= r) near++;
    }
    assert.ok(near / (data.length / 3) < 0.03, `${id} 浅蓝白像素过多，会遮住小飞机`);
  }
});

test('地貌段按路线条目平均切分，新段进入时给出地名提示', () => {
  for (let area = 0; area <= LAST_AREA; area++) {
    const starts = SEGMENT_STARTS[area];
    assert.equal(starts[0], 0);
    assert.ok(starts.every((n, k) => k === 0 || n > starts[k - 1]), `第 ${area} 区段落起点递增`);
    assert.equal(segmentAt(area, 0), 0);
    assert.equal(segmentAt(area, ROUTES[area].length + 1), SEGMENTS[area].length - 1);
  }
  const s = newFlight({ area: 1, seed: 5 });
  let toasts = 0;
  for (let i = 0; i < 60 * 600 && s.phase === 'flight'; i++) {
    if (s.boss) s.boss.hp = 0;
    const before = s.seg;
    tick(s, {});
    s.ship.inv = 999;
    if (s.seg !== before) {
      toasts++;
      assert.equal(s.segBanner, 150);
    }
  }
  assert.equal(toasts, SEGMENTS[1].length - 1, '西域区应依次进入其余三段');
});

test('九区旧存档（版本 1）直接丢弃，不迁移；十区新存档往返无损', () => {
  const old = newFlight({ area: 4, seed: 77 });
  old.version = 1;
  assert.equal(decodeFlight(JSON.stringify(old)), null);
  const fresh = newFlight({ area: 4, seed: 77 });
  const back = decodeFlight(JSON.stringify(fresh));
  assert.equal(back.version, 2);
  assert.equal(back.area, 4);
  assert.equal(decodeFlight(JSON.stringify({ ...fresh, area: 10 })), null);
});
test('画质默认最高，手动切到标准写入本机存储，存储不可用时不报错', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    assert.equal(readQuality(), 'high');
    writeQuality('standard');
    assert.equal(store.get(QUALITY_KEY), 'standard');
    assert.equal(readQuality(), 'standard');
    writeQuality('anything-else');
    assert.equal(readQuality(), 'high');
  } finally {
    delete globalThis.localStorage;
  }
  // 没有存储（例如某些受限环境）时默认最高，且不抛错
  assert.equal(readQuality(), 'high');
  assert.doesNotThrow(() => writeQuality('standard'));
});

test('画面插值：按时间比例取位置，渲染后还原，瞬移与换区不插值', () => {
  const s = newFlight({ seed: 9 });
  s.ship.x = 100;
  s.ship.y = 100;
  s.scroll = 10;
  const enemy = { x: 50, y: 150, age: 1 };
  s.enemies.push(enemy);
  const prev = capturePose(s);
  // 一步逻辑之后：飞机右移 4，敌人下移 10，背景滚动 0.54
  s.ship.x = 104;
  s.enemies[0].y = 140;
  s.scroll = 10.54;
  // 半步时画面应显示中间位置
  const restore = applyPose(s, prev, 0.5);
  assert.equal(s.ship.x, 102);
  assert.equal(s.enemies[0].y, 145);
  assert.ok(Math.abs(s.scroll - 10.27) < 1e-9);
  restore();
  // 还原后逻辑位置不变
  assert.equal(s.ship.x, 104);
  assert.equal(s.enemies[0].y, 140);
  assert.equal(s.scroll, 10.54);
  // alpha 为 1 时不改位置
  const same = applyPose(s, prev, 1);
  assert.equal(s.ship.x, 104);
  same();
  // 瞬移（超过阈值）直接显示当前位置
  s.ship.x = 200;
  const jump = applyPose(s, prev, 0.5);
  assert.equal(s.ship.x, 200);
  jump();
  assert.equal(s.ship.x, 200);
  // 没有上一步记录时什么都不做
  assert.doesNotThrow(() => applyPose(s, null, 0.3)());
});

test('新局默认从 0 号区起飞，不再需要声音测试解锁', () => {
  const s = newFlight();
  assert.equal(s.area, 0);
  assert.equal(AREA_NAMES[0], '北疆长城·林海雪原');
  assert.equal(AREA_NAMES.length, 10);
});

test('原版音效表：每条映射都指向存在的采样，新增击破与首领爆炸事件', async () => {
  const { SFX_MAP, SFX_COUNT } = await import('../src/gun-nac/original-sfx.js');
  const { existsSync } = await import('node:fs');
  for (const [id, spec] of Object.entries(SFX_MAP)) {
    assert.ok(spec.n >= 1 && spec.n <= SFX_COUNT, id);
    assert.ok(existsSync(join(GUN_NAC_ART, 'sfx', `${spec.n}.ogg`)), `${id} → ${spec.n}.ogg`);
  }
  for (const id of ['shot1', 'shot5', 'hit1', 'hit5', 'boom', 'bossboom', 'bombF', 'bombW', 'pulseT', 'endB', 'pickup', 'life', 'warning', 'hurt', 'victory', 'clear', 'over'])
    assert.ok(SFX_MAP[id], id);
});
