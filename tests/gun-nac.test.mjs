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
import { AREA_NAMES, BOSS, ROUTES, playBounds, spawnFoe } from '../src/gun-nac/stages.js';
import { bomb, bombGeometry, bombTouches, collect, shoot, supply } from '../src/gun-nac/arsenal.js';
import { enterBoss, bossTargets, hitBoss, updateBoss } from '../src/gun-nac/bosses.js';
import { STAGE_THEMES, BOSS_THEME } from '../src/gun-nac/sound.js';
import { BASE_SHIP_SIZE, WINGED_SHIP_WIDTH, WINGED_SHIP_HEIGHT } from '../src/gun-nac/ship-art.js';
import { crescentDrawSize } from '../src/gun-nac/crescent.js';
import { makePilot } from '../scripts/helpers/gun-nac-pilot.mjs';
import sharp from 'sharp';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUALITY_KEY, readQuality, writeQuality } from '../src/gun-nac/view.js';
import { SHIP_CANVAS_SIZE } from '../src/gun-nac/ship-art.js';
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
  assert.equal(s.shots.length, 1);
  assert.ok(s.shots[0].r > 7);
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
test('卸翼和坠机都留下武器等级，钱在坠机时减半', () => {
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
  assert.equal(s.ship.power, 6);
  assert.equal(s.ship.cash, 40);
  s.ship.inv = 0;
  s.items.push({ x: s.ship.x, y: s.ship.y, ox: s.ship.x, age: 0, kind: 'gun1', r: 6 });
  s.hostile.push({ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, r: 3, age: 0, life: 10 });
  tick(s);
  assert.equal(s.ship.lives, 14);
  assert.equal(s.ship.gun, 1);
  assert.equal(s.ship.power, 6);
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
test('兔眼独立，海底、沙下与陶偶行走期间不受枪击', () => {
  for (const kind of ['rabbit', 'octopus', 'tower', 'clay']) {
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
test('正常输入从 0 号开场区起飞，经一区连续打过八区与结局', () => {
  const s = newFlight({ area: 0, seed: 0x16f00d }),
    pilot = makePilot(),
    seen = new Map(),
    times = [],
    restored = new Set();
  let previous = s.area,
    start = s.frame,
    midSave = false,
    tries = 0;
  while (s.phase !== 'ending' && s.frame < 390000) {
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
  for (let i = 0; i < 9; i++)
    assert.deepEqual(
      [...seen.get(i)],
      ROUTES[i].filter((e) => e.boss).map((e) => e.boss),
    );
  assert.equal(seen.get(7).size, 1);
  assert.ok(Object.keys(BOSS).length >= 15);
  console.log('全程实飞各区秒数', JSON.stringify(times), '续关', tries);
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
      // 1 级散射每 7 帧一发，两发都还在场上，速度是 9。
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
  assert.equal(firstItem, 768);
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
  const s = newFlight({ area: 8 });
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
  for (let n = 0; n < 17; n++) tick(s, { fire: true });
  assert.equal(tile.hp, 0);
});
test('商店可寄下一关，终关换弹和封顶余额可跨保存恢复', () => {
  const s = newFlight({ area: 7 });
  s.phase = 'shop';
  s.ship.cash = 53;
  s.ship.stock = 15;
  assert.ok(shopBuy(s, 'parcel', 8));
  const restored = decodeFlight(JSON.stringify(s));
  assert.ok(depart(restored));
  assert.equal(restored.area, 8);
  assert.equal(restored.ship.stock, 20);
  assert.equal(restored.ship.cash, 9);
  assert.equal(restored.orders[8], 0);
  assert.ok(!depart(restored));
  assert.equal(decodeFlight(JSON.stringify({ ...restored, ship: { ...restored.ship, gun: 7 } })), null);
});
test('战场固定 4∶3，开局不再白送五种武器', () => {
  for (let area = 0; area <= 8; area++) {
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

test('第 0～8 区与首领战各自拥有独立的背景音乐编曲，八关旋律与配器互不重复', () => {
  assert.equal(STAGE_THEMES.length, 9);
  const ids = new Set();
  const melodies = new Set();
  const basses = new Set();
  for (let area = 0; area <= 8; area++) {
    const t = STAGE_THEMES[area];
    assert.ok(t.id && t.root > 100);
    assert.equal(t.melody.length, 64, `第 ${area} 区拥有完整 64 步主旋律`);
    assert.equal(t.bass.length, 64, `第 ${area} 区拥有完整 64 步低音线`);
    ids.add(t.id);
    melodies.add(JSON.stringify(t.melody));
    basses.add(JSON.stringify(t.bass));
  }
  assert.equal(ids.size, 9);
  assert.equal(melodies.size, 9);
  assert.equal(basses.size, 9);
  assert.equal(BOSS_THEME.melody.length, 64);
  assert.ok(!ids.has(BOSS_THEME.id));
});
test('F 火环 1 级很快张成大圈，圈内都算受烧，圈外不算', () => {
  const grown = bombGeometry({ kind: 'F', power: 1, age: 40, x: 100, y: 160 }, { x: 100, y: 160 });
  assert.ok(grown.ring >= 70 && grown.ring <= 74, grown.ring);
  assert.equal(grown.x, 100);
  assert.equal(bombTouches({ kind: 'F', power: 1 }, grown, 100, 160 - grown.ring * 0.5, 2), true);
  assert.equal(bombTouches({ kind: 'F', power: 1 }, grown, 100, 160 - grown.ring - 20, 2), false);
});

const GUN_NAC_ART = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'gun-nac');
test('高清图集：精灵每格 1024，背景 2560×1920，与源图格数一致', async () => {
  const expected = {
    'craft.webp': [5120, 4096],
    'bosses.webp': [4096, 4096],
    'weapons.webp': [2048, 1780],
    'hangar.webp': [2560, 1920],
  };
  for (let i = 0; i < 9; i++) expected[`field-${i}.webp`] = [2560, 1920];
  for (const [file, [width, height]] of Object.entries(expected)) {
    const meta = await sharp(join(GUN_NAC_ART, file)).metadata();
    assert.deepEqual([meta.width, meta.height], [width, height], file);
  }
  assert.equal(SHIP_CANVAS_SIZE, 512);
});

test('滚动背景上下边缘无缝衔接，不含硬切割接缝', async () => {
  for (let i = 0; i < 9; i++) {
    const file = `field-${i}.webp`;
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
  assert.equal(AREA_NAMES[0], '昆仑雪山');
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
