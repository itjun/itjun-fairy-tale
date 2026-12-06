import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FLOORS, WORLD_THEMES, floorSignature, floorSimilarity, getFloor } from '../src/snow-sisters/floors.js';
import { CHAIN_SCORES, SUSHI_SCORES, addScore, awardLetter, collectItem, dropItemForKill } from '../src/snow-sisters/items.js';
import { TIME_CODE, matchTimeCode, startSlotBonus } from '../src/snow-sisters/bonus.js';
import {
  BOSS_FLOORS,
  ENDLESS_LOOP_LENGTH,
  GAME_MODES,
  INITIAL_LIVES,
  SAVE_KEY,
  SAVE_KEYS,
  continueSnowGame,
  decodeSnowGame,
  encodeSnowGame,
  loadFloor,
  newSnowGame,
  stageFloor,
  stageLabel,
  tickSnow,
} from '../src/snow-sisters/engine.js';
import { freezeNeedOf, getPumpkinWarning, makeEnemy, pumpkinAppearLimit } from '../src/snow-sisters/enemies.js';
import { BOUNCE_POWER, BOUNCE_SQUASH, CONVEYOR_SPEED, CRUMBLE_DELAY, CRUMBLE_RESPAWN, JET_WARN, buildLiveFloor } from '../src/snow-sisters/gimmicks.js';
import {
  INK_WIDTH,
  PLATFORM_BELOW,
  PLATFORM_HEIGHT,
  PLATFORM_SNOW_ABOVE,
  SNOW_ABOVE,
  SNOW_PEAK_ROW,
  TEXTURE_LAST_ROW,
  TEXTURE_ROWS,
  TILE_WIDTH,
  platformAtSlopeEnd,
  slopeClips,
  slopeInk,
  slopeStrip,
} from '../src/snow-sisters/slopes.js';
import { bounceSnowballUp, clashShotAgainstHazards, createSnowballFromEnemy, fireSnowShot, kickSnowball } from '../src/snow-sisters/snowball.js';
import { BOSS_REWARDS, hitBossWithShot, isBossDefeated } from '../src/snow-sisters/bosses.js';
import { SNOW_EFFECT_IDS, SNOW_PREVIEW_EFFECTS, SNOW_TRACKS } from '../src/snow-sisters/sound.js';
import { analyzeFloor } from '../scripts/check-snow-floors.mjs';

// ───────────── 测试小工具 ─────────────
const idle = {};
const step = (s, n = 1, inp = idle) => {
  for (let i = 0; i < n; i++) tickSnow(s, inp);
};
// 这一层不会因为清场而自动过关：测试只观察眼前这一件事。
const hold = (s) => {
  s.clearDelay = 1e9;
  return s;
};
const put = (p, x, y) => {
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
  p.groundIdx = null;
  p.invuln = 0;
  p.state = 'alive';
};
const drop = (ent, x, y) => {
  ent.x = x;
  ent.y = y;
  ent.vx = 0;
  ent.vy = 0;
  ent.onGround = false;
  ent.groundIdx = null;
};
const landOn = (s, ent, x, y) => {
  drop(ent, x, y);
  for (let i = 0; i < 40 && !ent.onGround; i++) tickSnow(s, {});
  return ent.onGround;
};
const shotAt = (s, enemy, owner = 1, dir = 1) => ({
  id: ++s.serial,
  owner,
  x: enemy.x - dir * 3,
  y: enemy.y - 9,
  vx: dir * 3,
  vy: 0,
  life: 12,
  wasRiding: true,
  power: 1,
  r: 4.5,
});
const describeNode = (n) => n.kind + '[' + Math.round(n.x1) + '..' + Math.round(n.x2) + ' @' + Math.round(n.y) + ']';
const gimmickPlatform = (s, kind, n = 0) => s.live.platforms.filter((pl) => pl.gimmick === kind)[n];

// ───────────── 关卡：不重复、可达、斜坡落到平台 ─────────────
test('50 层塔楼、五大主题、Boss、循环坑与隐藏彩蛋齐全', () => {
  assert.equal(FLOORS.length, 50);
  assert.equal(WORLD_THEMES.length, 5);
  for (const f of FLOORS) {
    assert.ok(f.platforms.length >= 2, '第 ' + f.floor + ' 层应有地面与平台');
    const heights = new Set(buildLiveFloor(f).platforms.map((p) => p.y)); // 机关平台也算一层高度
    assert.ok(heights.size >= 3, '第 ' + f.floor + ' 层至少要有三层高度');
    assert.equal(f.isBoss, f.floor % 10 === 0, '第 ' + f.floor + ' 层 Boss 标记不对');
    assert.equal(f.pit, f.floor >= 41 && f.floor <= 49, '第 ' + f.floor + ' 层循环坑标记不对');
    assert.ok(f.name, '第 ' + f.floor + ' 层应有名字');
  }
  for (const warpFloor of [12, 23, 33, 42]) {
    assert.equal(getFloor(warpFloor).hidden?.kind, 'warp', '第 ' + warpFloor + ' 层应有跳关红包隐藏点');
  }
  for (const sumoFloor of [24, 26, 28]) {
    assert.ok(getFloor(sumoFloor).spawns.some((sp) => sp.kind === 'sumo'), '第 ' + sumoFloor + ' 层应有相扑手');
  }
});

test('关卡体检：每层平台、小怪、隐藏宝物都够得到，没有出不来的坑，斜坡都落到平台上，也没有卡住人的窄缝', () => {
  for (const f of FLOORS) {
    const r = analyzeFloor(f);
    assert.deepEqual(r.unreachable.map(describeNode), [], '第 ' + f.floor + ' 层有够不到的平台');
    assert.deepEqual(r.traps.map(describeNode), [], '第 ' + f.floor + ' 层有出不来的坑');
    assert.deepEqual(
      r.badSpawns.map((sp) => sp.kind + '@' + sp.x + ',' + sp.y),
      [],
      '第 ' + f.floor + ' 层有小怪悬空',
    );
    assert.deepEqual(
      r.badClouds.map((sp) => sp.kind + '@' + sp.x + ',' + sp.y),
      [],
      '第 ' + f.floor + ' 层云朵怪够不到',
    );
    assert.equal(r.badHidden, null, '第 ' + f.floor + ' 层隐藏宝物够不到');
    assert.deepEqual(r.floatingSlopes, [], '第 ' + f.floor + ' 层有悬空斜坡');
    assert.deepEqual(
      r.tightPockets.map((p) => p.x1 + '..' + p.x2),
      [],
      '第 ' + f.floor + ' 层有地面窄格子',
    );
    assert.deepEqual(
      r.tightGaps.map((g) => 'y' + g.y + ':' + g.gap),
      [],
      '第 ' + f.floor + ' 层有同高窄缝',
    );
  }
});

test('50 层两两不同：结构签名互不相同（镜像不敏感），平台布局相似度不超过 0.7', () => {
  const seen = new Map();
  for (const f of FLOORS) {
    const sig = floorSignature(f);
    assert.ok(!seen.has(sig), '第 ' + f.floor + ' 层与第 ' + seen.get(sig) + ' 层结构相同');
    seen.set(sig, f.floor);
  }
  let max = 0;
  let pair = '';
  for (let i = 0; i < FLOORS.length; i++) {
    for (let j = i + 1; j < FLOORS.length; j++) {
      const sim = floorSimilarity(FLOORS[i], FLOORS[j]);
      if (sim > max) {
        max = sim;
        pair = i + 1 + '↔' + (j + 1);
      }
    }
  }
  assert.ok(max <= 0.7, '最像的一对是 ' + pair + '，相似度 ' + max.toFixed(2));
});

test('斜坡：两端都接在平台上，从坡底能一路走上坡顶', () => {
  const slopeFloors = FLOORS.filter((f) => f.slopes.length > 0).map((f) => f.floor);
  assert.deepEqual(slopeFloors, [3, 21, 25, 29, 44]);
  for (const floor of slopeFloors) {
    const f = getFloor(floor);
    const s = hold(newSnowGame({ players: 1, startFloor: floor, skipIntro: true }));
    s.enemies = [];
    const p = s.players[0];
    for (const sl of f.slopes) {
      const top = sl.y1 <= sl.y2 ? { x: sl.x1, y: sl.y1 } : { x: sl.x2, y: sl.y2 };
      const down = sl.y1 <= sl.y2 ? { x: sl.x2, y: sl.y2 } : { x: sl.x1, y: sl.y1 };
      const has = (pt) => f.platforms.some((pl) => Math.abs(pl.y - pt.y) <= 1 && pt.x >= pl.x1 - 2 && pt.x <= pl.x2 + 2);
      assert.ok(has(down), '第 ' + floor + ' 层斜坡底端 (' + down.x + ',' + down.y + ') 没有落脚台');
      assert.ok(has(top), '第 ' + floor + ' 层斜坡顶端 (' + top.x + ',' + top.y + ') 没有接上的平台');

      const dir = Math.sign(down.x - top.x);
      put(p, down.x + dir * 8, down.y);
      let reached = false;
      for (let i = 0; i < 90 && !reached; i++) {
        tickSnow(s, dir > 0 ? { left: true } : { right: true });
        reached = p.onGround && p.y === top.y;
      }
      assert.ok(reached, '第 ' + floor + ' 层：从坡底 (' + down.x + ',' + down.y + ') 往上走停在 (' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')，应到 ' + top.y);
    }
  }
});

test('七种机关按主题分配，四种新小怪都有出场', () => {
  const typesOf = (f) => new Set(f.gimmicks.map((g) => g.type));
  const allowed = { 1: ['crumble'], 2: ['move', 'conveyor'], 3: ['bounce', 'wind'], 4: ['lava', 'jet', 'move'] };
  for (const f of FLOORS) {
    const allow = allowed[f.theme];
    if (!allow || f.isBoss) continue;
    for (const t of typesOf(f)) assert.ok(allow.includes(t), '第 ' + f.floor + ' 层不应出现 ' + t);
  }
  const late = new Set(FLOORS.filter((f) => f.floor >= 41 && f.floor <= 49).flatMap((f) => [...typesOf(f)]));
  assert.ok(late.size >= 5, '41～49 层应混合前四套机关，实际只有 ' + [...late].join(','));
  const count = {};
  for (const f of FLOORS) for (const t of typesOf(f)) count[t] = (count[t] || 0) + 1;
  for (const t of ['crumble', 'move', 'conveyor', 'bounce', 'wind', 'lava', 'jet']) {
    assert.ok(count[t] >= 3, t + ' 至少应出现在 3 层，实际 ' + (count[t] || 0));
  }
  const kinds = new Set(FLOORS.flatMap((f) => f.spawns.map((sp) => sp.kind)));
  for (const k of ['shield', 'springer', 'cloud', 'slime']) assert.ok(kinds.has(k), '新小怪 ' + k + ' 没有出场');
});

// ───────────── 机关 ─────────────
test('碎冰：踩上去会抖、不到一秒塌掉，三秒半后长回来', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 5, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  const ice = gimmickPlatform(s, 'crumble');
  assert.equal(ice.state, 'solid');
  assert.equal(landOn(s, p, 60, 150), true);
  assert.equal(p.y, 154);
  assert.equal(ice.state, 'shaking');
  step(s, CRUMBLE_DELAY);
  assert.equal(ice.state, 'gone');
  assert.equal(ice.off, true);
  assert.ok(p.y > 154, '碎冰塌了以后人应掉下去');
  step(s, CRUMBLE_RESPAWN + 2);
  assert.equal(ice.state, 'solid');
  assert.equal(ice.off, false);
});

test('升降台：站着不动也会被带着走', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 11, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  const lift = gimmickPlatform(s, 'move');
  const startY = lift.y;
  assert.equal(landOn(s, p, 128, 190), true);
  // 下落的那几帧里台子已经在动：落地时人和台子必须同高。
  assert.equal(p.y, lift.y);
  assert.equal(s.live.platforms[p.groundIdx], lift, '应站在升降台上');
  step(s, 60);
  assert.ok(lift.y < startY - 10, '升降台应上升，实际 y=' + lift.y);
  assert.ok(Math.abs(p.y - lift.y) < 0.01, '人应跟着台子走');
  assert.equal(p.x, 128);
});

test('传送带：站着不动会被往箭头方向推', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 12, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  const belt = gimmickPlatform(s, 'conveyor');
  assert.equal(belt.conveyor, 1);
  assert.equal(landOn(s, p, 40, 186), true);
  assert.equal(p.y, 190);
  step(s, 20);
  assert.ok(Math.abs(p.x - (40 + 20 * CONVEYOR_SPEED)) < 0.01, '应被推进 ' + 20 * CONVEYOR_SPEED + 'px，实际 x=' + p.x);
});

test('弹簧云：把人弹到两倍多高，滚动的雪球也会被弹飞', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 21, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  assert.equal(gimmickPlatform(s, 'bounce').y, 224);
  let minY = 224;
  let sprang = false;
  drop(p, 128, 214);
  for (let i = 0; i < 80; i++) {
    tickSnow(s, {});
    minY = Math.min(minY, p.y);
    if (s.sounds.includes('spring')) sprang = true;
  }
  assert.ok(sprang, '应发出弹簧音效');
  const normal = (4.75 * 4.75) / (2 * 0.23);
  const spring = (BOUNCE_POWER * BOUNCE_POWER) / (2 * 0.23);
  assert.ok(224 - minY > spring * 0.9, '应弹到约 ' + Math.round(spring) + 'px 高（普通跳跃 ' + Math.round(normal) + '），实际 ' + (224 - minY).toFixed(1));

  const ball = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 100, 224, 1), 1);
  ball.state = 'rolling';
  ball.vx = 4.2;
  ball.sweepGroup = ++s.sweepSerial;
  let ballMin = 224;
  for (let i = 0; i < 14; i++) {
    tickSnow(s, {});
    if (s.snowballs.includes(ball)) ballMin = Math.min(ballMin, ball.y);
  }
  assert.ok(224 - ballMin > 20, '滚动的雪球经过弹簧云应被弹起');
});

test('弹簧云：踩下去那一帧压到底，随后逐帧弹回，直到恢复原样', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 21, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  const cloud = gimmickPlatform(s, 'bounce');
  assert.equal(cloud.squash, 0);
  drop(p, 128, 214);
  let landed = false;
  for (let i = 0; i < 40 && !landed; i++) {
    tickSnow(s, idle);
    landed = cloud.squash > 0;
  }
  assert.ok(landed, '落到弹簧云上应开始压扁');
  assert.equal(cloud.squash, BOUNCE_SQUASH);
  assert.ok(p.vy < 0 && !p.onGround, '应同时被弹起');
  for (let left = BOUNCE_SQUASH - 1; left >= 1; left--) {
    step(s, 1);
    assert.equal(cloud.squash, left, '压扁应逐帧回弹，剩 ' + left + ' 帧');
  }
  step(s, 1);
  assert.equal(cloud.squash, 0);
  step(s, 30);
  assert.equal(cloud.squash, 0, '弹回后不再抖动');
});

test('斜坡：贴图条始终从左往右画，雪沿在可踩的一侧，看得见的雪顶和平台一样高', () => {
  let count = 0;
  for (const def of FLOORS) {
    for (const sl of def.slopes) {
      count++;
      const st = slopeStrip(sl);
      assert.ok(st.ax <= st.bx && Math.abs(st.angle) < Math.PI / 2, `第 ${def.floor} 层坡道应从左往右画，雪沿才朝上`);
      const topAt = (x) => st.cy + (x - st.cx) * Math.tan(st.angle) - st.thickness / 2 / Math.cos(st.angle);
      // 贴图顶部有一截透明：雪顶扇贝最高的那一行才是看得见的雪顶。
      const snowAt = (x) => topAt(x) + (st.below * SNOW_PEAK_ROW) / TEXTURE_ROWS;
      assert.ok(Math.abs(snowAt(st.ax) - (st.ay - PLATFORM_SNOW_ABOVE)) < 1e-6, '上端雪顶应和平台雪顶一样高');
      assert.ok(Math.abs(snowAt(st.bx) - (st.by - PLATFORM_SNOW_ABOVE)) < 1e-6, '下端雪顶应和平台雪顶一样高');
    }
  }
  assert.ok(count > 0, '应有坡道');
});

test('斜坡：两端按所接的平台裁齐，落脚线一格不裁', () => {
  for (const def of FLOORS) {
    for (const sl of def.slopes) {
      const label = `第 ${def.floor} 层坡道`;
      const clips = slopeClips(def, sl);
      for (let i = 0; i <= 20; i++) {
        const x = sl.x1 + ((sl.x2 - sl.x1) * i) / 20;
        const y = sl.y1 + ((sl.y2 - sl.y1) * i) / 20;
        for (const c of clips) assert.ok(c.nx * x + c.ny * y + c.c >= -1e-6, `${label}落脚线不应被裁掉`);
      }
      const [tx, ty, bx, by] = sl.y1 < sl.y2 ? [sl.x1, sl.y1, sl.x2, sl.y2] : [sl.x2, sl.y2, sl.x1, sl.y1];
      const topHit = platformAtSlopeEnd(def, tx, ty);
      assert.ok(topHit && topHit.atEnd, `${label}上端应顶在平台的一端`);
      assert.ok(
        clips.some((c) => c.ny === 0 && Math.abs(c.c + c.nx * tx) < 1e-6),
        `${label}上端应有贴齐平台端面的竖直裁剪面`,
      );
      const bottomHit = platformAtSlopeEnd(def, bx, by);
      assert.ok(bottomHit, `${label}下端应落在平台上`);
      const cutY = bottomHit.atEnd ? bottomHit.pl.y + PLATFORM_BELOW : bottomHit.pl.y;
      assert.ok(
        clips.some((c) => c.nx === 0 && c.ny === -1 && Math.abs(c.c - cutY) < 1e-6),
        `${label}下端应裁到${bottomHit.atEnd ? '平台底边' : '落脚面'}`,
      );
      const st = slopeStrip(sl);
      const sin = Math.abs(st.by - st.ay) / st.len;
      // 端面是竖直切的，贴图条的端头是斜的：贴图条要一直盖到平台底边，雪顶要够到落脚面。
      assert.ok(st.extend / sin >= PLATFORM_BELOW, `${label}端面应被贴图条盖满`);
      assert.ok(st.extend / sin >= SNOW_ABOVE + st.lift, `${label}下端雪顶应够到落脚面`);
    }
  }
});

test('斜坡：裁剪边上的墨线都落在裁剪面上、贴着坡道', () => {
  for (const def of FLOORS) {
    for (const sl of def.slopes) {
      const clips = slopeClips(def, sl);
      const lines = slopeInk(def, sl);
      const [tx, ty, bx, by] = sl.y1 < sl.y2 ? [sl.x1, sl.y1, sl.x2, sl.y2] : [sl.x2, sl.y2, sl.x1, sl.y1];
      const bottomHit = platformAtSlopeEnd(def, bx, by);
      assert.equal(
        lines.length,
        bottomHit.atEnd ? 3 : 1,
        bottomHit.atEnd ? '下端顶在平台一端：补竖直和水平两条墨线' : '下端落在平台顶面中间：裁剪边贴着平台的雪，不补墨线',
      );
      for (const ln of lines) {
        const onPlane = (x, y) => clips.some((c) => Math.abs(c.nx * x + c.ny * y + c.c) < 1e-6);
        assert.ok(onPlane(ln.x1, ln.y1) && onPlane(ln.x2, ln.y2), '墨线应落在裁剪面上');
        const mx = (ln.x1 + ln.x2) / 2;
        const my = (ln.y1 + ln.y2) / 2;
        for (const c of clips) assert.ok(c.nx * mx + c.ny * my + c.c >= -1e-6, '墨线应在保留的一侧');
        assert.ok(Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1) > 0.5, '墨线不应太短');
      }
      assert.ok(
        lines.some((ln) => ln.x1 === tx && Math.abs(ln.y1 - (ty - PLATFORM_SNOW_ABOVE + INK_WIDTH / 2)) < 1e-6),
        '上端墨线应从雪顶开始（线头收回半个线宽，画出来才正好贴着雪面）',
      );
    }
  }
});

test('斜坡：墨线顶端贴着端面那一列的雪顶，不戳出雪面', () => {
  for (const def of FLOORS) {
    for (const sl of def.slopes) {
      const st = slopeStrip(sl);
      const dirX = (st.bx - st.ax) / st.len;
      const dirY = (st.by - st.ay) / st.len;
      const [tx, ty] = sl.y1 < sl.y2 ? [sl.x1, sl.y1] : [sl.x2, sl.y2];
      // 端面所在的那一列：几何上就是贴图条左端中心到端面落脚点的沿坡距离。
      const leftX = st.cx - (st.length / 2) * dirX;
      const leftY = st.cy - (st.length / 2) * dirY;
      const along = (tx - leftX) * dirX + (ty - leftY) * dirY;
      assert.ok(
        Math.abs(along - ((tx === st.ax ? st.extend : st.extend + st.len) - st.offset * dirY)) < 1e-9,
        `第 ${def.floor} 层端面所在列应等于贴图条左端到端面落脚点的沿坡距离`,
      );
      for (const row of [SNOW_PEAK_ROW, 240, 300]) {
        const seen = [];
        const lines = slopeInk(def, sl, (u) => {
          seen.push(u);
          return row;
        });
        const up = lines.find((ln) => ln.x1 === tx && ln.x2 === tx);
        assert.ok(up, `第 ${def.floor} 层上端应有竖直墨线`);
        const k = (row * st.below) / TEXTURE_ROWS - SNOW_ABOVE - st.lift; // 坡道雪顶相对落脚线
        const platformTop = ty - SNOW_ABOVE + (row * PLATFORM_HEIGHT) / TEXTURE_ROWS; // 平台这一端的雪顶
        assert.ok(
          Math.abs(up.y1 - (Math.min(ty + k, platformTop) + INK_WIDTH / 2)) < 1e-6,
          '墨线顶端应是两者里较高的雪顶（线头收回半个线宽）',
        );
        assert.ok(up.y1 - INK_WIDTH / 2 >= ty - PLATFORM_SNOW_ABOVE - 1e-6, '墨线不应高出雪顶');
        // 端面竖直切：雪顶那一列比端面所在的列沿坡向挪了 k × 坡向分量。
        assert.ok(Math.abs(seen[1] - (along + k * dirY) / TILE_WIDTH) < 1e-9, '应取雪顶所在的那一列');
      }
    }
  }
});

test('斜坡：墨线底端贴着端面那一列的冰块底边，不画进空白里', () => {
  for (const def of FLOORS) {
    for (const sl of def.slopes) {
      const st = slopeStrip(sl);
      const dirY = (st.by - st.ay) / st.len;
      const [tx, ty] = sl.y1 < sl.y2 ? [sl.x1, sl.y1] : [sl.x2, sl.y2];
      const faceTop = -SNOW_ABOVE - st.lift; // 贴图条顶边相对落脚线
      const along = (tx === st.ax ? st.extend : st.extend + st.len) - st.offset * dirY;
      const findUp = (lines) => lines.find((ln) => ln.x1 === tx && ln.x2 === tx);
      // 冰块底边在贴图最下面一行：墨线画到那里为止，再收回半个线宽。
      const full = findUp(slopeInk(def, sl));
      assert.ok(full, `第 ${def.floor} 层上端应有竖直墨线`);
      const fullY = ty + faceTop + (st.below * TEXTURE_LAST_ROW) / TEXTURE_ROWS - INK_WIDTH / 2;
      assert.ok(Math.abs(full.y2 - fullY) < 0.06, '冰块底边在贴图最下面一行时，墨线应画到那里');
      assert.ok(full.y2 > full.y1 + 0.5, '墨线不应太短');
      // 冰块底角是圆的：端面那一列的底边更高，墨线要跟着收上去，不能戳进空白里。
      const asked = [];
      const corner = findUp(
        slopeInk(def, sl, undefined, (u) => {
          asked.push(u);
          return 502;
        }),
      );
      const cornerY = ty + faceTop + (st.below * 502) / TEXTURE_ROWS - INK_WIDTH / 2;
      assert.ok(Math.abs(corner.y2 - cornerY) < 0.06, '端面那一列的底边更高时，墨线应只画到那里');
      assert.ok(corner.y2 < full.y2 - 3, '墨线应明显比画到底边的短');
      // 端面竖直切：往下走贴图的列会沿坡向挪，底端要沿着端面一列一列往下找。
      assert.ok(Math.abs(asked[0] - (along + faceTop * dirY) / TILE_WIDTH) < 1e-9, '应从端面顶部所在的那一列开始');
      assert.ok(asked[asked.length - 1] !== asked[0], '应沿着端面往下换列');
    }
  }
});

test('风口：把人托到高过普通跳跃，被托到顶以后会落下来，不会悬停', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 22, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  put(p, 40, 224);
  tickSnow(s, { jump: true });
  let minY = 224;
  let fell = false;
  for (let i = 0; i < 240; i++) {
    tickSnow(s, {});
    minY = Math.min(minY, p.y);
    if (p.vy > 1) fell = true;
  }
  assert.ok(224 - minY > 80, '风口应把人托到远高于普通跳跃（49px），实际 ' + (224 - minY).toFixed(1));
  assert.ok(minY > 40, '不应被吹出屏幕顶端');
  assert.ok(fell, '被托到顶以后应正常落下');
  // 不会悬停：最后一定站在风口里的某块平台上（这一列最高的是 118 号平台）。
  assert.equal(p.onGround, true, '最后应站在平台上，实际 y=' + p.y);
  assert.equal(p.vy, 0);
  assert.ok(
    s.live.platforms.some((pl) => pl.y === p.y && p.x >= pl.x1 && p.x <= pl.x2),
    '应站在风口里的平台上，实际 y=' + p.y,
  );
});

test('岩浆：无敌时被烫得弹起，没有保护时融化一条命；雪球掉进去融化', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 31, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  drop(p, 128, 214);
  p.invuln = 60;
  // 落到岩浆面要十几帧：一直跑到被烫得弹起来为止。
  // 弹起发生在岩浆面上，下一帧才离开：等到人真的离开岩浆面再检查。
  for (let i = 0; i < 30 && !(p.vy < 0 && p.y < 224); i++) tickSnow(s, {});
  assert.ok(p.vy < 0 && p.y < 224, '无敌时应被烫得弹起来');
  assert.equal(p.lives, INITIAL_LIVES);
  assert.equal(p.state, 'alive');

  // 岩浆正上方有一块 200 号平台：要从平台下面落到岩浆面（drop 也会清掉无敌）。
  drop(p, 128, 214);
  p.invuln = 0;
  // 音效队列每帧开头清空：跑到融化的那一帧再检查。
  for (let i = 0; i < 30 && p.state !== 'dying'; i++) tickSnow(s, {});
  assert.equal(p.lives, INITIAL_LIVES - 1);
  assert.equal(p.state, 'dying');
  assert.ok(s.sounds.includes('melt'));

  const ball = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 128, 208), 1);
  for (let i = 0; i < 30 && s.snowballs.length > 0; i++) tickSnow(s, {});
  assert.equal(s.snowballs.length, 0, '雪球掉进岩浆应融化');
  assert.ok(s.sounds.includes('sizzle'));
});

test('喷火口：先预警再喷火；雪片能浇灭整根火柱；站在上面会被烫', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 32, skipIntro: true }));
  s.enemies = [];
  const jet = s.live.jets.find((j) => j.x === 128);
  step(s, 1);
  assert.equal(jet.state, 'warn');
  assert.equal(s.hazards.filter((h) => h.kind === 'jet').length, 0);
  step(s, JET_WARN);
  assert.equal(jet.state, 'on');
  // 同一帧别的喷火口也可能喷火：只数这一根火柱。
  assert.equal(s.hazards.filter((h) => h.kind === 'jet' && h.jetId === jet.id).length, Math.round(jet.height / 11));
  assert.ok(s.sounds.includes('jet'));

  s.shots = [{ id: ++s.serial, owner: 1, x: jet.x - 4, y: 210, vx: 3, vy: 0, life: 12, wasRiding: true, power: 1, r: 4.5 }];
  step(s, 2);
  assert.equal(s.hazards.filter((h) => h.kind === 'jet' && h.jetId === jet.id).length, 0, '雪片应浇灭整根火柱');
  assert.ok(s.popups.some((pp) => pp.text === '浇灭!'));

  const s2 = hold(newSnowGame({ players: 1, startFloor: 32, skipIntro: true }));
  s2.enemies = [];
  put(s2.players[0], 128, 224);
  step(s2, JET_WARN + 2);
  assert.equal(s2.players[0].lives, INITIAL_LIVES - 1, '站在喷火口上应被烫');
});

// ───────────── 新小怪 ─────────────
test('冰盾兵：正面挡雪片，绕到背后才能冻住，滚动的雪球能撞飞', () => {
  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  const p = s.players[0];
  put(p, 100, 224);
  p.dir = 1;
  const e = makeEnemy(s, 'shield', 140, 224, -1);
  s.enemies = [e];
  tickSnow(s, { p1: { shoot: true } });
  let blocked = false;
  for (let i = 0; i < 30 && !blocked; i++) {
    tickSnow(s, {});
    blocked = s.sounds.includes('block');
  }
  assert.ok(blocked, '正面雪片应被冰盾挡掉');
  assert.equal(e.snow, 0);

  for (let i = 0; i < 220 && s.snowballs.length === 0; i++) {
    e.x = 150;
    e.dir = 1;
    tickSnow(s, { p1: { shoot: i % 9 === 0 } });
  }
  assert.equal(s.snowballs.length, 1, '从背后喷雪应能冻住冰盾兵');

  const s2 = hold(newSnowGame({ players: 1, skipIntro: true }));
  s2.enemies = [makeEnemy(s2, 'shield', 150, 224, -1)];
  const ball = createSnowballFromEnemy(s2, makeEnemy(s2, 'goblin', 110, 224, 1), 1);
  put(s2.players[0], 98, 224);
  s2.players[0].dir = 1;
  kickSnowball(s2, ball, s2.players[0]);
  step(s2, 20);
  assert.equal(s2.enemies.length, 0, '滚动的雪球应撞飞冰盾兵');
});

test('弹簧怪：落地就再弹；姐妹在高处时跳得更高', () => {
  const run = (playerY) => {
    const s = hold(newSnowGame({ players: 1, skipIntro: true }));
    s.enemies = [makeEnemy(s, 'springer', 128, 224, 1)];
    put(s.players[0], 40, playerY);
    s.players[0].invuln = 9999;
    let air = 0;
    let minY = 224;
    for (let i = 0; i < 120; i++) {
      tickSnow(s, {});
      if (!s.enemies[0].onGround) air++;
      minY = Math.min(minY, s.enemies[0].y);
    }
    return { air, rise: 224 - minY };
  };
  const low = run(224);
  assert.ok(low.air > 80, '弹簧怪应几乎一直在空中，实际落地 ' + (120 - low.air) + ' 帧');
  assert.ok(low.rise > 15 && low.rise < 30, '平地小跳约 20px，实际 ' + low.rise.toFixed(1));
  const high = run(188);
  assert.ok(high.rise > low.rise + 8, '姐妹在高处时应跳得更高，实际 ' + high.rise.toFixed(1));
});

test('云朵怪：飘到姐妹头顶往下吐雨滴，雨滴落到台面就消失，雪片能挡掉', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 22, skipIntro: true }));
  s.enemies = [makeEnemy(s, 'cloud', 128, 56, 1)];
  put(s.players[0], 60, 224);
  s.players[0].invuln = 9999;
  let rained = false;
  let minY = 999;
  let maxY = 0;
  for (let i = 0; i < 130; i++) {
    tickSnow(s, {});
    const c = s.enemies[0];
    minY = Math.min(minY, c.y);
    maxY = Math.max(maxY, c.y);
    if (s.hazards.some((h) => h.kind === 'rain')) rained = true;
  }
  assert.ok(rained, '云朵怪应往下吐雨滴');
  assert.ok(minY >= 41 && maxY <= 73, '云朵怪应悬停在 44～70 之间，实际 ' + minY.toFixed(1) + '～' + maxY.toFixed(1));
  assert.ok(s.enemies[0].x < 128, '云朵怪应飘向姐妹');

  s.hazards = [{ id: ++s.serial, kind: 'rain', x: 128, y: 70, vx: 0, vy: 1.7, life: 150, r: 5 }];
  step(s, 20);
  assert.equal(s.hazards.length, 0, '雨滴落到台面应溅掉');

  s.hazards = [{ id: ++s.serial, kind: 'rain', x: 128, y: 150, vx: 0, vy: 1.7, life: 150, r: 5 }];
  const shot = { id: ++s.serial, owner: 1, x: 126, y: 146, vx: 3, vy: 0, life: 12, wasRiding: true, power: 1, r: 4.5 };
  assert.equal(clashShotAgainstHazards(s, shot), true, '雪片应能挡掉雨滴');
});

test('云朵怪：地面发射的雪花会拐上去打中飞着的云', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 22, skipIntro: true }));
  const c = makeEnemy(s, 'cloud', 128, 56, 1);
  s.enemies = [c];
  const p = s.players[0];
  put(p, 100, 224);
  p.dir = 1;
  tickSnow(s, { p1: { shoot: true } });
  for (let i = 0; i < 90 && c.snow === 0; i++) tickSnow(s, {});
  assert.ok(c.snow > 0, '雪花应自动追到飞着的云朵怪');
});

test('分身史莱姆：被雪球撞到分裂成两只小的，小史莱姆 5 发雪片就冻住', () => {
  assert.equal(freezeNeedOf('slime'), 9);
  assert.equal(freezeNeedOf('slimeSmall'), 5);
  assert.equal(freezeNeedOf('shield'), 9);

  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  s.enemies = [makeEnemy(s, 'slime', 150, 224, -1)];
  const ball = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 110, 224, 1), 1);
  put(s.players[0], 98, 224);
  s.players[0].dir = 1;
  kickSnowball(s, ball, s.players[0]);
  for (let i = 0; i < 30 && s.enemies.some((e) => e.kind === 'slime'); i++) tickSnow(s, {});
  assert.deepEqual(s.enemies.map((e) => e.kind).sort(), ['slimeSmall', 'slimeSmall']);
  assert.ok(s.enemies.every((e) => e.freezeNeed === 5));
  assert.ok(s.popups.some((pp) => pp.text === '分裂!'));

  const s2 = hold(newSnowGame({ players: 1, skipIntro: true }));
  const small = makeEnemy(s2, 'slimeSmall', 150, 224, -1);
  s2.enemies = [small];
  put(s2.players[0], 100, 224);
  s2.players[0].dir = 1;
  let hits = 0;
  for (let i = 0; i < 220 && s2.snowballs.length === 0; i++) {
    small.x = 150;
    tickSnow(s2, { p1: { shoot: i % 9 === 0 } });
    if (s2.sounds.includes('freeze')) hits++;
  }
  assert.equal(s2.snowballs.length, 1);
  assert.equal(hits, 5, '小史莱姆应 5 发冻住');
});

test('小怪与机关互动：升降台带着走、传送带推着走、踩塌碎冰、被弹簧云弹起、岩浆当平地', () => {
  const liftGame = hold(newSnowGame({ players: 1, startFloor: 11, skipIntro: true }));
  liftGame.players[0].invuln = 9999;
  const lifter = makeEnemy(liftGame, 'shield', 128, 190, 1);
  liftGame.enemies = [lifter];
  assert.equal(landOn(liftGame, lifter, 128, 190), true);
  step(liftGame, 60);
  assert.ok(lifter.y < 186 && Math.abs(lifter.y - gimmickPlatform(liftGame, 'move').y) < 0.01, '小怪应被升降台带着走');

  const beltGame = hold(newSnowGame({ players: 1, startFloor: 12, skipIntro: true }));
  beltGame.players[0].invuln = 9999;
  const walker = makeEnemy(beltGame, 'shield', 60, 186, 1);
  beltGame.enemies = [walker];
  assert.equal(landOn(beltGame, walker, 60, 186), true);
  step(beltGame, 20);
  assert.ok(walker.x - 60 > 20 * 0.34 + 20 * CONVEYOR_SPEED - 0.5, '小怪应被传送带推着走，实际 +' + (walker.x - 60).toFixed(1));

  const iceGame = hold(newSnowGame({ players: 1, startFloor: 5, skipIntro: true }));
  iceGame.players[0].invuln = 9999;
  const ice = gimmickPlatform(iceGame, 'crumble');
  const stomper = makeEnemy(iceGame, 'shield', 60, 150, 1);
  iceGame.enemies = [stomper];
  landOn(iceGame, stomper, 60, 150);
  assert.equal(ice.state, 'shaking', '小怪踩上碎冰也应开始倒计时');
  step(iceGame, CRUMBLE_DELAY + 20);
  assert.equal(ice.state, 'gone');
  assert.ok(stomper.y > 154, '碎冰塌了小怪应掉下去');

  const padGame = hold(newSnowGame({ players: 1, startFloor: 21, skipIntro: true }));
  padGame.players[0].invuln = 9999;
  const hopper = makeEnemy(padGame, 'goblin', 128, 216, 1);
  padGame.enemies = [hopper];
  let minY = 224;
  for (let i = 0; i < 60; i++) {
    tickSnow(padGame, {});
    minY = Math.min(minY, hopper.y);
  }
  assert.ok(224 - minY > 60, '小怪踩到弹簧云应被弹起来');

  const lavaGame = hold(newSnowGame({ players: 1, startFloor: 31, skipIntro: true }));
  lavaGame.players[0].invuln = 9999;
  const wader = makeEnemy(lavaGame, 'shield', 128, 214, 1);
  lavaGame.enemies = [wader];
  step(lavaGame, 10);
  assert.equal(wader.y, 224);
  assert.equal(wader.onLava, true);
  assert.ok(lavaGame.enemies.includes(wader), '小怪不应在岩浆里消失');
});

// ───────────── 双人配合 ─────────────
test('彩虹雪球：踢飞姐妹冻住的雪球会变成彩虹雪球，撞墙 10 次才碎', () => {
  const s = hold(newSnowGame({ players: 2, skipIntro: true }));
  s.enemies = [];
  const a = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 110, 224, 1), 1);
  const b = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 140, 224, 1), 2);
  put(s.players[0], 98, 224);
  s.players[0].dir = 1;
  put(s.players[1], 200, 224);
  kickSnowball(s, a, s.players[0]);
  for (let i = 0; i < 30 && b.state === 'still'; i++) tickSnow(s, {});
  assert.equal(b.state, 'rolling');
  assert.equal(b.color, 'rainbow');
  assert.equal(b.rainbow, true);

  const bouncesBeforeBreak = (game, ball) => {
    let last = 0;
    for (let i = 0; i < 3000; i++) {
      tickSnow(game, {});
      if (!game.snowballs.includes(ball)) return last;
      last = ball.bounces;
    }
    return -1;
  };
  const rolling = (rainbow) => {
    const g = hold(newSnowGame({ players: 2, skipIntro: true }));
    g.enemies = [];
    g.players.forEach((p) => {
      p.invuln = 9999;
    });
    const ball = createSnowballFromEnemy(g, makeEnemy(g, 'goblin', 200, 224, 1), 1);
    ball.state = 'rolling';
    ball.vx = 4.3;
    ball.sweepGroup = ++g.sweepSerial;
    ball.rainbow = rainbow;
    ball.color = rainbow ? 'rainbow' : 'white';
    return bouncesBeforeBreak(g, ball);
  };
  assert.equal(rolling(true), 9, '彩虹雪球第 10 次撞墙才碎');
  assert.equal(rolling(false), 5, '普通雪球第 6 次撞墙就碎');
});

test('合击冰冻：另一位姐妹一秒内补刀多冻三成，超时就没有', () => {
  const s = hold(newSnowGame({ players: 2, skipIntro: true }));
  s.players.forEach((p) => {
    p.invuln = 9999;
  });
  const e = makeEnemy(s, 'goblin', 140, 224, -1);
  s.enemies = [e];
  s.shots = [shotAt(s, e, 1)];
  tickSnow(s, {});
  assert.equal(e.snow, 1);
  s.shots = [shotAt(s, e, 2, -1)];
  tickSnow(s, {});
  assert.equal(e.snow, 5, '第二发应多冻 3');
  assert.ok(s.popups.some((pp) => pp.text === '合击!'));

  const late = makeEnemy(s, 'goblin', 180, 224, -1);
  s.enemies = [late];
  s.shots = [shotAt(s, late, 1)];
  tickSnow(s, {});
  s.shots = [];
  step(s, 45);
  s.shots = [shotAt(s, late, 2, -1)];
  tickSnow(s, {});
  assert.equal(late.snow, 2, '超过 40 帧再补刀不算合击');
});

test('救起倒地的姐妹：碰一下给 3 条命；两位都倒下才出局', () => {
  const s = hold(newSnowGame({ players: 2, skipIntro: true }));
  s.enemies = [];
  const [p1, p2] = s.players;
  put(p1, 60, 224);
  put(p2, 140, 224);
  p2.lives = 1;
  s.enemies = [makeEnemy(s, 'goblin', p2.x, p2.y, 1)];
  step(s, 2);
  assert.equal(p2.lives, 0);
  assert.equal(p2.state, 'dying');
  s.enemies = [];
  step(s, 60);
  assert.equal(p2.state, 'downed', '命用完但姐妹还在时应倒地等待救援');
  put(p1, p2.x + 6, p2.y);
  tickSnow(s, {});
  assert.equal(p2.state, 'alive');
  assert.equal(p2.lives, 3);
  assert.ok(s.sounds.includes('revive'));

  put(p2, 140, 224);
  p1.lives = 1;
  p2.lives = 1;
  s.enemies = [makeEnemy(s, 'goblin', p1.x, p1.y, 1), makeEnemy(s, 'goblin', p2.x, p2.y, -1)];
  step(s, 70);
  assert.equal(s.phase, 'over');
  assert.equal(continueSnowGame(s), true);
  assert.equal(s.phase, 'play');
  assert.equal(p1.lives, INITIAL_LIVES);
  assert.equal(p2.lives, INITIAL_LIVES);
});

// ───────────── 三种模式与存档 ─────────────
test('三种模式：故事 / 无尽塔 / 首领连战，各用独立存档键，旧存档照常可读', () => {
  assert.deepEqual(GAME_MODES, ['story', 'endless', 'bossRush']);
  assert.equal(SAVE_KEYS.story, SAVE_KEY);
  assert.equal(SAVE_KEY, 'garden-snow-sisters-v1');
  assert.equal(new Set(Object.values(SAVE_KEYS)).size, 3);

  const story = newSnowGame({ players: 1, skipIntro: true });
  assert.equal(story.gameMode, 'story');
  assert.equal(story.floor, 1);
  assert.equal(stageLabel(story), '第 1 层');

  // 无尽塔：每轮 54 层 = 45 个普通层 + 9 场首领，普通层不重复
  const endless = newSnowGame({ players: 1, gameMode: 'endless', skipIntro: true, seed: 0x5eed });
  assert.equal(endless.floor % 10 !== 0, true);
  assert.equal(stageLabel(endless), '无尽塔 第 1 层');
  const order = endless.stageOrder.slice();
  assert.equal(order.length, ENDLESS_LOOP_LENGTH);
  const normals = order.filter((n) => n % 10 !== 0);
  assert.equal(normals.length, 45);
  assert.deepEqual(
    [...new Set(normals)].sort((a, b) => a - b),
    Array.from({ length: 45 }, (_, i) => Math.floor(i / 9) * 10 + (i % 9) + 1), // 1-9、11-19…41-49
  );
  assert.equal(order.filter((n) => n % 10 === 0).length, 9);
  order.forEach((n, i) => {
    if (i % 6 === 5) assert.equal(n % 10, 0, '每 5 个普通层后是一场首领');
  });
  // 第二轮重新洗牌并加怪
  endless.stageIndex = ENDLESS_LOOP_LENGTH + 1;
  const second = stageFloor(endless);
  assert.equal(endless.loop, 2);
  assert.notDeepEqual(endless.stageOrder, order, '第二轮应重新洗牌');
  loadFloor(endless, second);
  const base = getFloor(second).spawns.length;
  if (getFloor(second).platforms.some((pl) => pl.oneWay && pl.y <= 188)) {
    assert.equal(endless.enemies.length, base + 2, '第二轮起每层多两只小怪');
  }

  // 首领连战：五场首领依次开打
  const rush = newSnowGame({ players: 1, gameMode: 'bossRush', skipIntro: true });
  assert.equal(rush.floor, 10);
  assert.ok(rush.boss);
  assert.equal(stageLabel(rush), '首领连战 第 1 战');
  for (let i = 0; i < BOSS_FLOORS.length; i++) {
    assert.equal(rush.floor, BOSS_FLOORS[i]);
    if (i > 0) assert.ok(Object.values(rush.players[0].potions).some(Boolean), '每场开打前送一瓶药水');
    rush.enemies = [];
    rush.snowballs = [];
    rush.hazards = [];
    rush.boss.units.forEach((u) => {
      u.hp = 0;
    });
    // 打到下一场载入为止，全程无敌：被击中会清掉药水，不能让战斗里的受伤干扰这项检查。
    for (let k = 0; k < 600 && rush.phase === 'play' && rush.floor === BOSS_FLOORS[i]; k++) {
      rush.players[0].invuln = 9999;
      tickSnow(rush, {});
    }
  }
  assert.equal(rush.phase, 'ending');

  // 存档：活地图不写进存档，读档后按层重建
  const raw = encodeSnowGame(endless);
  assert.equal(raw.includes('"live":'), false, '活地图不应写进存档');
  const back = decodeSnowGame(raw);
  assert.equal(back.gameMode, 'endless');
  assert.equal(back.loop, 2);
  assert.equal(back.live, undefined);
  step(back, 1);
  assert.ok(back.live && back.live.platforms.length > 0);

  // 旧存档没有模式字段：按故事模式读取
  const legacy = JSON.parse(JSON.stringify(story));
  delete legacy.gameMode;
  delete legacy.stageIndex;
  delete legacy.loop;
  delete legacy.stageOrder;
  delete legacy.live;
  const old = decodeSnowGame(JSON.stringify(legacy));
  assert.equal(old.gameMode, 'story');
  assert.equal(old.stageIndex, old.floor);
  assert.equal(stageLabel(old), '第 1 层');
});

// 自动清场推进，用来验证三种模式都能一路打下去。
function autoPlay(s, stopAt) {
  let guard = 0;
  let press = false;
  const floors = new Set();
  const slots = [];
  while (s.phase !== 'ending' && guard++ < 80000) {
    if (s.phase === 'play') {
      floors.add(s.floor);
      if (stopAt && stopAt(s)) return { stopped: true, floors, slots };
      s.players.forEach((p) => {
        p.invuln = 9999;
      });
      s.enemies = [];
      s.snowballs = [];
      s.hazards = [];
      s.snowHeadTimer = 0;
      if (s.boss) {
        s.boss.units.forEach((u) => {
          u.hp = 0;
        });
      }
      tickSnow(s, {});
    } else if (s.phase === 'slot' || s.phase === 'warpSlot') {
      if (!slots.includes(s.floor)) slots.push(s.floor);
      press = !press;
      tickSnow(s, { p1: { shoot: press }, p2: { shoot: press } });
    } else {
      assert.fail('不应进入 ' + s.phase);
    }
    if (guard % 97 === 0) {
      s.sounds = [];
      const copy = decodeSnowGame(JSON.stringify(s));
      assert.ok(copy, '中途存档应可读取');
      assert.equal(copy.floor, s.floor);
      assert.equal(copy.phase, s.phase);
    }
  }
  return { stopped: false, floors, slots };
}

test('完整流程：1P 与 2P 从第 1 层贯通五大 Boss、过关老虎机直到结局', () => {
  for (const players of [1, 2]) {
    const s = newSnowGame({ players, skipIntro: true, seed: 0x2468ace });
    const r = autoPlay(s);
    assert.equal(s.phase, 'ending', players + 'P 应通关进入结局');
    assert.equal(r.floors.size, 50, players + 'P 应经过全部 50 层');
    assert.deepEqual(r.slots, [10, 20, 30, 40], '前四个 Boss 后应各有一次过关老虎机');
    assert.ok(s.players[0].lives >= INITIAL_LIVES);
  }
});

test('完整流程：无尽塔能打进第二轮并重新洗牌，首领连战五场打完进入结局', () => {
  const endless = newSnowGame({ players: 1, gameMode: 'endless', skipIntro: true, seed: 0x5eed });
  const r = autoPlay(endless, (g) => g.stageIndex >= ENDLESS_LOOP_LENGTH + 6);
  assert.equal(r.stopped, true);
  assert.equal(endless.loop, 2);
  assert.equal(endless.stageIndex, ENDLESS_LOOP_LENGTH + 6);
  assert.ok(endless.stageOrder.length === ENDLESS_LOOP_LENGTH);

  const rush = newSnowGame({ players: 2, gameMode: 'bossRush', skipIntro: true, seed: 0xb055 });
  const b = autoPlay(rush);
  assert.equal(rush.phase, 'ending');
  assert.deepEqual([...b.floors].sort((x, y) => x - y), BOSS_FLOORS);
  assert.deepEqual(b.slots, [], '首领连战不打老虎机');
});

test('游戏里用到的每个音效 id 都有对应音色', () => {
  const dir = fileURLToPath(new URL('../src/snow-sisters/', import.meta.url));
  const used = new Set();
  for (const name of ['engine.js', 'enemies.js', 'snowball.js', 'gimmicks.js', 'items.js', 'bosses.js', 'bonus.js']) {
    const text = readFileSync(dir + name, 'utf8');
    for (const m of text.matchAll(/sounds[.]push[(]'([A-Za-z]+)'[)]/g)) used.add(m[1]);
  }
  const soundSrc = readFileSync(dir + 'sound.js', 'utf8');
  assert.ok(used.size >= 25, '应扫到全部音效，实际 ' + used.size);
  for (const id of used) {
    assert.ok(SNOW_EFFECT_IDS.includes(id), 'sound.js 的清单缺少音效 ' + id);
    assert.ok(soundSrc.includes("case '" + id + "':"), 'sound.js 没有 ' + id + ' 的音色');
  }
  for (const id of SNOW_PREVIEW_EFFECTS) assert.ok(SNOW_EFFECT_IDS.includes(id), '设置页试听列表里的 ' + id + ' 不在清单里');
  for (const id of ['crumble', 'jet', 'spring', 'sizzle', 'revive', 'block']) assert.ok(used.has(id), '新音效 ' + id + ' 没有被用到');
});

// ───────────── 原有玩法（雪片、雪球、药水、首领、南瓜头、存档）─────────────
test('高台发射的雪花会拐下去打中地面上的怪物', () => {
  const s = hold(newSnowGame({ players: 1, startFloor: 2, skipIntro: true }));
  const upper = getFloor(2).platforms.find((pl) => pl.y === 196 && pl.x2 < 120);
  assert.ok(upper, '第 2 层应有左侧塔台');
  const enemy = makeEnemy(s, 'goblin', 130, 224, -1);
  enemy.vx = 0;
  s.enemies = [enemy];
  const p1 = s.players[0];
  put(p1, upper.x2 - 18, upper.y);
  p1.dir = 1;
  p1.cooldown = 0;
  tickSnow(s, { p1: { shoot: true } });
  let sawDown = false;
  for (let i = 0; i < 80 && enemy.snow === 0; i++) {
    const sh = s.shots[0];
    if (sh && sh.vy > 0.15) sawDown = true;
    tickSnow(s, {});
  }
  assert.ok(sawDown, '追地面怪时应往下拐');
  assert.ok(enemy.snow > 0, '高台上的雪花应追到地面小怪');
});

test('雪花就近追击：离玩家最近的威胁先打，可贴脸幽灵，可追高台', () => {
  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  s.enemies = [];
  s.boss = null;
  const p1 = s.players[0];
  put(p1, 80, 224);
  p1.dir = 1;

  const near = makeEnemy(s, 'goblin', 120, 224, -1);
  const far = makeEnemy(s, 'goblin', 220, 100, -1);
  const pump = makeEnemy(s, 'pumpkin', 100, 188, 1);
  near.vx = 0;
  far.vx = 0;
  s.enemies = [far, pump, near];
  for (let n = 0; n < 3; n++) {
    p1.cooldown = 0;
    fireSnowShot(s, p1);
  }
  assert.equal(s.shots.length, 3);
  assert.ok(s.shots.every((sh) => sh.kind === 'flake'));
  assert.ok(s.shots.every((sh) => sh.lockId === near.id), '所有雪花应先锁离玩家最近的威胁');
  assert.ok(s.shots.every((sh) => sh.lockId !== pump.id), '有更近小怪时不应优先锁南瓜头');

  // 贴脸幽灵必须先打：不能放着身边幽灵去追高台小怪往上飞。
  s.shots = [];
  const ghost = makeEnemy(s, 'ghost', 95, 220, 1);
  const highFar = makeEnemy(s, 'goblin', 200, 80, -1);
  highFar.vx = 0;
  s.enemies = [highFar, ghost];
  put(p1, 80, 224);
  p1.cooldown = 0;
  fireSnowShot(s, p1);
  assert.equal(s.shots[0].lockId, ghost.id, '贴脸幽灵应优先于远处高台怪');
  for (let i = 0; i < 50 && s.enemies.some((e) => e.id === ghost.id); i++) {
    tickSnow(s, {});
  }
  assert.ok(!s.enemies.some((e) => e.id === ghost.id), '雪花碰到幽灵应打散');
  assert.ok(s.enemies.some((e) => e.id === highFar.id), '打散幽灵后远处小怪仍在');

  s.shots = [];
  s.snowballs = [];
  const high = makeEnemy(s, 'goblin', 150, 116, -1);
  high.vx = 0;
  s.enemies = [high];
  put(p1, 90, 224);
  p1.cooldown = 0;
  tickSnow(s, { p1: { shoot: true } });
  let sawUp = false;
  for (let i = 0; i < 90 && high.snow === 0; i++) {
    const sh = s.shots[0];
    if (sh && sh.vy < -0.15) sawUp = true;
    tickSnow(s, {});
  }
  assert.ok(sawUp, '追高台怪时应往上拐');
  assert.ok(high.snow > 0, '高台怪应被雪花追到');
});

test('贴身推动静止雪球会顺着方向滚起来', () => {
  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  s.enemies = [];
  const p = s.players[0];
  put(p, 100, 224);
  p.dir = 1;
  s.snowballs = [
    {
      id: 1,
      x: 114,
      y: 224,
      vx: 0,
      vy: 0,
      state: 'still',
      color: 'white',
      owner: 1,
      chain: 0,
      bounces: 0,
      thaw: 420,
      riders: [],
      sweepGroup: 0,
    },
  ];
  tickSnow(s, { right: true });
  const ball = s.snowballs[0];
  assert.equal(ball.state, 'rolling', '推到雪球上应开始滚动');
  assert.ok(ball.vx > 2, '雪球应向右滚，实际 vx=' + ball.vx);
  assert.ok(ball.x > 114, '雪球应离开原来的位置');
});

test('状态序列化与中断后逐帧确定性回放一致', () => {
  const s = newSnowGame({ players: 2, seed: 0x12345678, skipIntro: true });
  for (let i = 0; i < 180; i++) {
    tickSnow(s, {
      p1: { right: i % 40 < 20, left: i % 40 >= 20, jump: i % 30 === 3, shoot: i % 9 === 0 },
      p2: { left: i % 50 < 25, right: i % 50 >= 25, jump: i % 40 === 5, shoot: i % 12 === 0 },
    });
  }
  const restored = decodeSnowGame(JSON.stringify(s));
  assert.ok(restored);

  for (let i = 0; i < 180; i++) {
    const inp = {
      p1: { right: i % 30 < 15, jump: i % 25 === 2, shoot: i % 11 === 0 },
      p2: { left: i % 25 < 12, jump: i % 35 === 4, shoot: i % 14 === 0 },
    };
    tickSnow(s, inp);
    tickSnow(restored, inp);
  }
  assert.deepEqual(restored, s);
  assert.equal(decodeSnowGame('{}'), null);
  assert.equal(decodeSnowGame('bad json'), null);
});

test('雪片结球、推动、底顶、垫高、踢飞、双色连锁与一球全灭红包雨', () => {
  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  const p1 = s.players[0];

  // 基础 9 击成球
  s.enemies = [makeEnemy(s, 'goblin', 140, 224, -1)];
  s.stageEnemyTotal = 1;
  put(p1, 100, 224);
  p1.dir = 1;
  for (let i = 0; i < 140 && s.snowballs.length === 0; i++) {
    tickSnow(s, { p1: { shoot: i % 9 === 0 } });
  }
  assert.equal(s.snowballs.length, 1, '9 发雪片应将紫魔怪裹成雪球');
  assert.equal(s.enemies.length, 0);

  // 底顶雪球弹跳与站立踩雪球
  const ball = s.snowballs[0];
  const prevBallY = ball.y;
  bounceSnowballUp(s, ball);
  assert.ok(ball.vy < 0);
  tickSnow(s, {});
  assert.ok(ball.y < prevBallY);

  // 等雪球落稳后测试双色连锁 + 一球全灭红包雨
  for (let i = 0; i < 60; i++) tickSnow(s, {});
  s.enemies = [
    makeEnemy(s, 'goblin', 180, 224, -1),
    makeEnemy(s, 'fireSpitter', 208, 224, -1),
  ];
  s.stageEnemyTotal = 3;
  const ball2 = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 145, 224, 1), 1);
  ball.x = 110;
  ball.y = 224;
  put(p1, 98, 224);
  p1.dir = 1;
  kickSnowball(s, ball, p1);
  // 用第1颗踢出的雪球撞击第2颗静止雪球，触发蓝球连锁并清屏
  for (let i = 0; i < 30; i++) {
    tickSnow(s, {});
  }
  assert.ok(s.snowballs.length <= 2);
  assert.equal(s.enemies.length, 0, '双色连锁应碾碎沿途所有怪物');
  assert.ok(p1.score >= 16000, '蓝色连锁雪球击杀应奖 8,000 分');
  assert.equal(s.sweepTriggered, true, '一球全灭应触发 10,000 分祝字红包雨');
  assert.ok(s.items.filter((it) => it.kind === 'money10k').length >= 1);
  assert.ok(s.items.some((it) => it.kind === 'sushi' && it.tier === 9), '连锁球击破必掉最高档海胆寿司');
});

test('红蓝黄绿四种药水、第24层黄药水限制、S-N-O-W奖命与10万/60万奖命', () => {
  const s = newSnowGame({ players: 1, skipIntro: true });
  const p1 = s.players[0];

  // 蓝药水加速 3 发成球，黄药水增加射程，红药水提升速度
  collectItem(s, p1, { kind: 'red', x: p1.x, y: p1.y });
  collectItem(s, p1, { kind: 'blue', x: p1.x, y: p1.y });
  collectItem(s, p1, { kind: 'yellow', x: p1.x, y: p1.y });
  assert.equal(p1.potions.speed, true);
  assert.equal(p1.potions.power, true);
  assert.equal(p1.potions.range, true);

  // 重复拿红药水加 1000 分
  const before = p1.score;
  collectItem(s, p1, { kind: 'red', x: p1.x, y: p1.y });
  assert.equal(p1.score, before + 1000);

  // 绿药水巨大化无敌
  collectItem(s, p1, { kind: 'green', x: p1.x, y: p1.y });
  assert.ok(p1.giantTimer > 500);

  // 第 24 层以后不再掉落黄药水
  loadFloor(s, 24);
  for (let k = 0; k < 200; k++) {
    dropItemForKill(s, 120, 180, { chainCount: 3, allowPotion: true });
  }
  assert.equal(s.items.some((it) => it.kind === 'yellow'), false, '第24层及以后不可掉落黄药水');

  // S-N-O-W 集齐奖 1UP
  const livesBefore = p1.lives;
  for (const ch of ['S', 'N', 'O', 'W']) awardLetter(s, p1, ch);
  assert.equal(p1.lives, livesBefore + 1);
  assert.equal(p1.letters.length, 0);

  // 100,000 和 600,000 分奖 1UP
  addScore(s, p1, 100000);
  assert.equal(p1.lives, livesBefore + 2);
  addScore(s, p1, 500000);
  assert.equal(p1.lives, livesBefore + 3);
  assert.equal(SUSHI_SCORES.length, 10);
  assert.equal(CHAIN_SCORES.length, 6);
});

test('第12层隐藏跳关红包与Boss战后老虎机3轮依次拍停', () => {
  const s = newSnowGame({ players: 1, startFloor: 12, skipIntro: true });
  const f12 = getFloor(12);
  const p1 = s.players[0];
  // 先清掉小怪，避免雪花拐去追怪、打不中隐藏点。
  s.enemies = [];
  put(p1, f12.hidden.x + 22, f12.hidden.y);
  p1.dir = -1;

  // 连射打出隐藏跳关红包
  for (let i = 0; i < 80 && !s.hiddenRevealed; i++) {
    tickSnow(s, { p1: { shoot: i % 9 === 0 } });
  }
  assert.equal(s.hiddenRevealed, true);
  assert.ok(s.items.some((it) => it.kind === 'warp'));

  // 拾取跳关红包进入 warpSlot
  put(p1, f12.hidden.x, f12.hidden.y);
  for (let i = 0; i < 15 && s.phase === 'play'; i++) tickSnow(s, {});
  assert.equal(s.phase, 'warpSlot');

  // 长按一次只会停 1 轮（防连发误触），3 次独立按键才停满 3 轮并跳层
  tickSnow(s, { p1: { jump: true } });
  tickSnow(s, { p1: { jump: true } });
  assert.equal(s.bonus.activeReel, 1, '长按不可连续停掉多轮');
  tickSnow(s, { p1: { jump: false } });
  tickSnow(s, { p1: { jump: true } });
  tickSnow(s, { p1: { jump: false } });
  tickSnow(s, { p1: { jump: true } });
  assert.equal(s.bonus.activeReel, 3);
  for (let i = 0; i < 90; i++) tickSnow(s, {});
  assert.equal(s.phase, 'play');
  assert.ok(s.floor >= 13 && s.floor <= 19, '跳关后应在 13～19 层之间，实际第 ' + s.floor + ' 层');

  // Boss 老虎机验证
  loadFloor(s, 10);
  startSlotBonus(s, 'boss');
  assert.equal(s.phase, 'slot');
  for (let r = 0; r < 3; r++) {
    tickSnow(s, { p1: { shoot: true } });
    tickSnow(s, { p1: { shoot: false } });
  }
  for (let i = 0; i < 90; i++) tickSnow(s, {});
  assert.equal(s.phase, 'play');
  assert.equal(s.floor, 11);
});

test('五大Boss配置、2P血量平衡、50层尖刺与Time模式倒计时', () => {
  for (const bossFloor of [10, 20, 30, 40, 50]) {
    const s1 = newSnowGame({ players: 1, startFloor: bossFloor, skipIntro: true });
    const s2 = newSnowGame({ players: 2, startFloor: bossFloor, skipIntro: true });
    assert.ok(s1.boss && s2.boss);
    const hp1 = s1.boss.units.reduce((a, u) => a + u.maxHp, 0);
    const hp2 = s2.boss.units.reduce((a, u) => a + u.maxHp, 0);
    assert.ok(hp2 > hp1, '第 ' + bossFloor + ' 层 Boss 在 2P 模式下应提高血量保持合作乐趣');
  }

  // 40F Time 模式大鼻绿魔墨镜彩蛋
  const tm = newSnowGame({ players: 1, startFloor: 40, timeMode: true, skipIntro: true });
  assert.equal(tm.boss.name, '墨镜大鼻魔');
  assert.equal(matchTimeCode(TIME_CODE.slice(0, -1), TIME_CODE.at(-1)).matched, true);
  assert.equal(matchTimeCode(['up'], 'down').matched, false);

  // 50F Boss 尖刺随时间下降并在通关后进入 ending
  const f50 = newSnowGame({ players: 1, startFloor: 50, skipIntro: true });
  const startSpike = f50.boss.spikeY;
  for (let i = 0; i < 200; i++) tickSnow(f50, {});
  assert.ok(f50.boss.spikeY > startSpike);
  f50.boss.units.forEach((u) => {
    u.hp = 0;
  });
  f50.enemies = [];
  f50.snowballs = [];
  assert.equal(isBossDefeated(f50.boss), true);
  for (let i = 0; i < 120; i++) tickSnow(f50, {});
  assert.equal(f50.phase, 'ending');

  // Time 模式时间耗尽触发 Game Over
  tm.timeLeft = 2;
  tickSnow(tm, {});
  tickSnow(tm, {});
  assert.equal(tm.phase, 'over');
});

test('南瓜倒计时：普通 150 秒、限时 75 秒，Boss 层不提示，出现后标记 arrived', () => {
  const normal = newSnowGame({ players: 1, skipIntro: true });
  assert.equal(pumpkinAppearLimit(normal), 9000);
  let warn = getPumpkinWarning(normal);
  assert.equal(warn.arrived, false);
  assert.equal(warn.framesLeft, 9000);
  normal.stageTimer = 9000 - 90;
  warn = getPumpkinWarning(normal);
  assert.equal(warn.framesLeft, 90);

  const timed = newSnowGame({ players: 1, timeMode: true, skipIntro: true });
  assert.equal(pumpkinAppearLimit(timed), 4500);
  assert.equal(getPumpkinWarning(timed).framesLeft, 4500);

  const boss = newSnowGame({ players: 1, startFloor: 10, skipIntro: true });
  assert.equal(getPumpkinWarning(boss), null);

  normal.stageTimer = 8999;
  tickSnow(normal, {});
  warn = getPumpkinWarning(normal);
  assert.equal(warn.arrived, true);
  assert.ok(normal.enemies.some((e) => e.kind === 'pumpkin'));
});

test('雪片可与怪物火焰、手里剑、火柱、雨滴等弹丸互相抵消', () => {
  const s = hold(newSnowGame({ players: 1, skipIntro: true }));
  s.enemies = [];
  s.boss = null;
  for (const kind of ['flame', 'shuriken', 'jet', 'rain']) {
    s.hazards = [{ id: ++s.serial, kind, x: 120, y: 210, vx: -1.5, vy: 0, life: 40, r: 7 }];
    s.shots = [
      {
        id: ++s.serial,
        owner: 1,
        x: 118,
        y: 208,
        vx: 3,
        vy: 0,
        life: 12,
        wasRiding: true,
        power: 1,
        r: 4.5,
      },
    ];
    assert.equal(clashShotAgainstHazards(s, s.shots[0]), true, '雪片应能挡掉 ' + kind);
    assert.equal(s.hazards.length, 0);
    assert.ok(s.sounds.includes('freeze'));
  }

  s.hazards = [{ id: ++s.serial, kind: 'shuriken', x: 140, y: 200, vx: -2, vy: 0, life: 40 }];
  s.shots = [
    {
      id: ++s.serial,
      owner: 1,
      x: 138,
      y: 198,
      vx: 3,
      vy: 0,
      life: 12,
      wasRiding: true,
      power: 1,
      r: 4.5,
    },
  ];
  tickSnow(s, {});
  assert.equal(s.hazards.some((h) => h.kind === 'shuriken'), false, '飞过来的手里剑应被雪片挡掉');
});

test('超时刷出南瓜头与幽灵、2P中途加入以及命用完后继续', () => {
  const s = newSnowGame({ players: 1, skipIntro: true });
  assert.equal(INITIAL_LIVES, 30);
  assert.equal(s.players[0].lives, 30);
  assert.equal(s.players[1].active, false);
  // 按住加入键不重复触发；松开再按才加入
  tickSnow(s, { p2: { join: true } });
  assert.equal(s.players[1].active, true);
  assert.equal(s.players[1].lives, 30);
  assert.equal(s.mode, 2);
  s.players[1].active = false;
  s.mode = 1;
  tickSnow(s, { p2: { join: true } });
  assert.equal(s.players[1].active, false, '按住加入键不应再次把妹妹拉进来');
  tickSnow(s, { p2: { join: false } });
  tickSnow(s, { p2: { join: true } });
  assert.equal(s.players[1].active, true);

  // 推进超时刷出南瓜头
  s.stageTimer = 8999;
  tickSnow(s, {});
  assert.ok(s.enemies.some((e) => e.kind === 'pumpkin'), '超时后应出现南瓜头');
  const pump = s.enemies.find((e) => e.kind === 'pumpkin');
  // 吐幽灵要稀一点：约 20 秒一只；aiTimer 帧初会 +1，所以 1198→1199 还不吐，1199→1200 才吐。
  pump.aiTimer = 1198;
  tickSnow(s, {});
  assert.equal(s.enemies.filter((e) => e.kind === 'ghost').length, 0, '未满 20 秒不应吐幽灵');
  pump.aiTimer = 1199;
  tickSnow(s, {});
  assert.equal(s.enemies.filter((e) => e.kind === 'ghost').length, 1, '约 20 秒吐第一只幽灵');
  s.enemies.push(makeEnemy(s, 'ghost', 40, 100, 1));
  pump.aiTimer = 2399;
  tickSnow(s, {});
  assert.ok(s.enemies.filter((e) => e.kind === 'ghost').length <= 2, '场上幽灵最多 2 只');

  // 全灭后从本层继续，再给 30 条命，分数和字母留着，可以一直继续
  s.phase = 'over';
  s.players[0].score = 17900;
  s.players[0].letters = ['S', 'N'];
  s.players[1].score = 800;
  assert.equal(continueSnowGame(s), true);
  assert.equal(s.phase, 'play');
  assert.equal(s.players[0].lives, 30);
  assert.equal(s.players[1].lives, 30);
  assert.equal(s.players[0].score, 17900);
  assert.deepEqual(s.players[0].letters, ['S', 'N']);
  assert.equal(s.players[1].score, 800);
  s.phase = 'over';
  assert.equal(continueSnowGame(s), true);
  assert.equal(s.players[0].lives, 30);
  assert.equal(s.players[0].score, 17900);

  // 12 首原声曲目检查
  assert.equal(SNOW_TRACKS.length, 12);
  for (const track of SNOW_TRACKS) {
    assert.equal(track.melody.length, 64, track.id + ' 主旋律应为 64 步');
    assert.equal(track.bass.length, 64, track.id + ' 低音线应为 64 步');
  }
});

test('五大 Boss 击破分数、绿药水撞怪掉高档寿司、双怪鸟俯冲', () => {
  assert.deepEqual(BOSS_REWARDS, { lizard: 50000, frog: 80000, birds: 50000, bigNose: 100000, bubbleStatues: 100000 });
  for (const bossFloor of [10, 20, 30, 40, 50]) {
    const s = newSnowGame({ players: 1, startFloor: bossFloor, skipIntro: true });
    const unit = s.boss.units[0];
    unit.hp = 1;
    const before = s.players[0].score;
    assert.equal(hitBossWithShot(s, { owner: 1, x: unit.x, y: unit.y - 10, power: 1 }), true);
    assert.equal(unit.hp, 0);
    assert.equal(s.players[0].score - before, 20 + BOSS_REWARDS[s.boss.kind], '第 ' + bossFloor + ' 层击破分数不对');
  }

  // 绿药水巨大化撞怪：8,000 分并掉海胆寿司
  const g = hold(newSnowGame({ players: 1, skipIntro: true }));
  const gp = g.players[0];
  gp.giantTimer = 300;
  gp.invuln = 0;
  g.enemies = [makeEnemy(g, 'goblin', gp.x, gp.y, 1)];
  const gBefore = gp.score;
  tickSnow(g, {});
  // 8,000 分撞怪奖励 + 同位置掉落并立刻拾取的海胆寿司 2,000 分。
  assert.equal(gp.score - gBefore, 8000 + SUSHI_SCORES[9], '绿药水撞怪应掉高档寿司');

  // 30 层双怪鸟：计时到点后瞄准玩家斜线俯冲，之后回到高空
  const b = newSnowGame({ players: 1, startFloor: 30, skipIntro: true });
  const bird = b.boss.units[0];
  const startY = bird.y;
  b.players[0].invuln = 9999;
  bird.timer = 259;
  tickSnow(b, {});
  assert.ok(bird.diveTimer > 0, '计时到点后应开始俯冲');
  let maxY = bird.y;
  for (let i = 0; i < 70; i++) {
    tickSnow(b, {});
    maxY = Math.max(maxY, bird.y);
  }
  assert.ok(maxY > startY + 60, '俯冲应明显下压，实际最低 ' + maxY);
  assert.equal(bird.diveTimer, 0);
  assert.ok(bird.vy < 0, '俯冲结束后应转向高空');
});

test('蓝蝙蝠第 44 层起出场，连锁雪球跟随 1P 红／2P 紫并兼容旧存档', () => {
  for (const f of FLOORS) {
    const hasBat = f.spawns.some((sp) => sp.kind === 'blueBat');
    if (f.floor < 44) assert.equal(hasBat, false, '第 ' + f.floor + ' 层不应出现蓝蝙蝠');
  }
  assert.ok(FLOORS.slice(43, 49).some((f) => f.spawns.some((sp) => sp.kind === 'blueBat')));

  for (const owner of [1, 2]) {
    const s = hold(newSnowGame({ players: 2, skipIntro: true }));
    s.enemies = [];
    s.players.forEach((p) => {
      p.invuln = 9999;
    });
    const player = s.players[owner - 1];
    put(player, 90, 224);
    player.dir = 1;
    const a = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 110, 224, 1), owner);
    const other = createSnowballFromEnemy(s, makeEnemy(s, 'goblin', 140, 224, 1), owner);
    kickSnowball(s, a, player);
    for (let i = 0; i < 30 && other.state === 'still'; i++) tickSnow(s, {});
    assert.equal(other.state, 'rolling');
    assert.equal(other.color, owner === 1 ? 'p1' : 'p2');
  }

  const legacy = newSnowGame({ players: 1, skipIntro: true });
  legacy.snowballs.push({ id: 900, x: 100, y: 224, vx: 0, vy: 0, state: 'still', color: 'blue', owner: 1, chain: 0, bounces: 0, thaw: 300, enemyKind: 'goblin', letter: null, isBossMinion: false, riders: [], sweepGroup: 0 });
  legacy.snowballs.push({ ...legacy.snowballs[0], id: 901, color: 'red' });
  const restored = decodeSnowGame(JSON.stringify(legacy));
  assert.deepEqual(restored.snowballs.map((ball) => ball.color), ['p1', 'p2']);
});

test('每一种可雪封的小怪都能被雪片裹成雪球（新小怪按各自发数）', () => {
  for (const kind of ['goblin', 'yellowMonkey', 'fireSpitter', 'fireYeti', 'ogre', 'blueBat', 'tornado']) {
    const s = hold(newSnowGame({ players: 1, skipIntro: true }));
    const p = s.players[0];
    put(p, 80, 224);
    p.dir = 1;
    p.invuln = 9999;
    s.enemies = [makeEnemy(s, kind, 140, 224, -1, { aiTimer: 1 })];
    for (let i = 0; i < 160 && s.snowballs.length === 0; i++) tickSnow(s, { p1: { shoot: i % 9 === 0 } });
    assert.equal(s.snowballs.length, 1, kind + ' 应能被裹成雪球');
    assert.equal(s.snowballs[0].enemyKind, kind);
  }

  // 新小怪：冰盾兵要从背后打；弹簧怪、史莱姆会动，原地数发数
  for (const kind of ['shield', 'springer', 'slime', 'slimeSmall']) {
    const s = hold(newSnowGame({ players: 1, skipIntro: true }));
    const p = s.players[0];
    put(p, 80, 224);
    p.dir = 1;
    p.invuln = 9999;
    const e = makeEnemy(s, kind, 140, 224, 1);
    s.enemies = [e];
    let hits = 0;
    for (let i = 0; i < 400 && s.snowballs.length === 0; i++) {
      e.x = 140;
      if (kind === 'shield') e.dir = 1;
      tickSnow(s, { p1: { shoot: i % 9 === 0 } });
      if (s.sounds.includes('freeze')) hits++;
    }
    assert.equal(s.snowballs.length, 1, kind + ' 应能被裹成雪球');
    assert.equal(hits, freezeNeedOf(kind), kind + ' 的发数不对');
  }
});

test('高清图集：每格 1024 像素，背景 2560×1920，墙体与平台同步放大', async () => {
  const { default: sharp } = await import('sharp');
  const expected = {
    'characters.webp': [5120, 4096],
    'enemies.webp': [5120, 4096],
    'items.webp': [5120, 4096],
    'bosses.webp': [4096, 4096],
    'platform-bank.webp': [4608, 1152],
    'enemies-extra.webp': [3072, 4096],
    'gimmick-sprites.webp': [3072, 2048],
    'gimmick-tiles.webp': [2048, 2560],
    'field-1.webp': [2560, 1920],
    'field-5.webp': [2560, 1920],
    'title.webp': [2560, 1920],
    'ending.webp': [2560, 1920],
    'wall-1.webp': [512, 512],
    'wall-5.webp': [512, 512],
  };
  for (const [file, [width, height]] of Object.entries(expected)) {
    const meta = await sharp(fileURLToPath(new URL('../public/snow-sisters/' + file, import.meta.url))).metadata();
    assert.equal(meta.width, width, file + ' 宽度');
    assert.equal(meta.height, height, file + ' 高度');
  }
});

test('1P、2P 雪球是金黄加星星与薰衣草紫加爱心，和红裙、紫裙拉开', async () => {
  const { default: sharp } = await import('sharp');
  const path = fileURLToPath(new URL('../public/snow-sisters/items.webp', import.meta.url));
  const cell = async (index) => {
    const { data } = await sharp(path)
      .extract({ left: (index % 5) * 1024 + 512 - 180, top: Math.floor(index / 5) * 1024 + 512 + 20, width: 60, height: 60 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const n = data.length / 4;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    return [r / n, g / n, b / n];
  };
  const [r1, g1, b1] = await cell(12);
  const [r2, g2, b2] = await cell(13);
  assert.ok(r1 > 190 && g1 > 140 && b1 < 130 && r1 - b1 > 100, '1P 雪球应偏金黄：' + [r1, g1, b1]);
  assert.ok(b2 > r2 && b2 > g2 && b2 > 190, '2P 雪球应偏薰衣草紫：' + [r2, g2, b2]);
});
