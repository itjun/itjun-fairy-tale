import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_STAGES,
  VIEW_H,
  buildStage,
  findGroundYAt,
  sectionAt,
  themeAt,
  validateStageRoute,
} from '../src/adventure-island/stages.js';
import { SEGMENTS } from '../src/adventure-island/segments.js';
import { platformSolid } from '../src/adventure-island/entities.js';
import { BOSS_PROFILES } from '../src/adventure-island/bosses.js';
import { ISLAND_TRACKS } from '../src/adventure-island/sound.js';
import {
  HEROES,
  INITIAL_LIVES,
  MAX_VITALITY,
  continueIslandGame,
  decodeIslandGame,
  encodeIslandGame,
  newIslandGame,
  tickIsland,
} from '../src/adventure-island/engine.js';

test('8 座岛各是一整条长关：4 段地貌依次相接、主线可达、逐关加长、路标约 20 秒一个、终点是魔王', () => {
  assert.equal(TOTAL_STAGES, 8);
  let prevLength = 0;
  let prevPlan = null;
  let bonusTotal = 0;
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const stage = buildStage(i);
    assert.equal(stage.code, String(i + 1));
    assert.ok(stage.areaName);
    assert.deepEqual(validateStageRoute(stage), [], `第 ${stage.code} 关主线应可达`);

    assert.ok(stage.length > prevLength, `第 ${stage.code} 关应比上一关更长`);
    prevLength = stage.length;

    // 每秒约 72 像素：第 1 关约 6 分钟，第 8 关约 11～12 分钟
    const seconds = stage.length / 72;
    assert.ok(seconds >= 340 && seconds <= 760, `第 ${stage.code} 关预计 ${Math.round(seconds)} 秒`);
    assert.ok(stage.bossArenaX > stage.sections[3].x0, '魔王在最后一段地貌之后');
    assert.ok(stage.goalX < stage.length);

    // 4 段地貌首尾相接，同一座岛里不重复
    assert.equal(stage.sections.length, 4);
    assert.equal(stage.sections[0].x0, 0);
    for (let s = 1; s < 4; s++) assert.equal(stage.sections[s].x0, stage.sections[s - 1].x1, '地貌段首尾相接');
    assert.equal(new Set(stage.sections.map((sec) => sec.themeId)).size, 4, `第 ${stage.code} 关四段地貌应各不相同`);
    for (const sec of stage.sections) {
      assert.equal(sectionAt(stage, sec.x0 + 1).index, sec.index);
      assert.equal(themeAt(stage, sec.x0 + 1).id, sec.themeId);
      const themed = sec.plan.filter((name) => SEGMENTS[name]?.theme === sec.themeId);
      assert.ok(new Set(themed).size >= 3, `第 ${stage.code} 关第 ${sec.index + 1} 段至少 3 种本地貌专属段落: ${themed.join(',')}`);
      assert.notEqual(sec.plan.join(','), prevPlan, '相邻地貌段的段落组合不应相同');
      prevPlan = sec.plan.join(',');
      const tiles = stage.segments.filter((g) => g.zone !== 'bonus' && g.x >= sec.x0 && g.x + g.w <= sec.x1);
      assert.ok(tiles.length > 0 && tiles.every((g) => g.theme === sec.themeId), '地面按所在地貌换地砖');
    }

    assert.ok(stage.checkpoints.length >= 18, `第 ${stage.code} 关路标数 ${stage.checkpoints.length}`);
    for (let c = 1; c < stage.checkpoints.length; c++) {
      const step = stage.checkpoints[c].x - stage.checkpoints[c - 1].x;
      assert.ok(step >= 700 && step <= 2200, `第 ${stage.code} 关路标间距 ${step}`);
    }

    // 每个隐藏彩虹蛋各自通往一间主线之外的云端奖励关
    const warps = stage.eggs.filter((e) => e.hidden && e.reward === 'warp');
    assert.equal(warps.length, stage.bonusRooms.length);
    warps.forEach((egg, k) => assert.equal(egg.room, k));
    for (const room of stage.bonusRooms) assert.ok(room.x0 > stage.length, '奖励关应在主线之外');
    bonusTotal += stage.bonusRooms.length;

    // 起点安全区必有一颗给石斧的白蛋
    assert.ok(stage.eggs.some((e) => e.kind === 'white' && e.reward === 'axe' && !e.hidden), `第 ${stage.code} 关开局必有武器白蛋`);
  }
  assert.ok(bonusTotal >= 16, `一共 ${bonusTotal} 间云端奖励关`);
});

test('走进下一段地貌弹出地名、切到该地貌的冰面手感，存档和复活都记得走到哪段', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 2 });
  assert.equal(state.sectionIndex, 0);
  const ice = state.stage.sections.find((sec) => themeAt(state.stage, sec.x0 + 1).slippery);
  assert.ok(ice, '第 3 关路过极光冰原');
  const before = state.stage.sections[ice.index - 1];
  assert.equal(themeAt(state.stage, before.x1 - 1).slippery, false);

  state.stage.enemies = [];
  state.stage.hazards = [];
  state.player.invuln = 999;
  state.player.x = ice.x0 + 2;
  state.player.y = findGroundYAt(state.stage.segments, ice.x0 + 2) ?? state.player.y;
  tickIsland(state, {});
  assert.equal(state.sectionIndex, ice.index);
  assert.ok(state.events.some((e) => e.type === 'section'), '进入新地貌发 section 事件');
  assert.ok(state.popups.some((pp) => pp.text.includes('极光冰原')));

  const restored = decodeIslandGame(encodeIslandGame(state));
  assert.equal(restored.sectionIndex, ice.index);

  const cp = state.stage.checkpoints.findIndex((c) => c.x > state.stage.sections[1].x0);
  state.checkpointIndex = cp;
  state.vitality = 0.5;
  state.player.invuln = 0;
  tickIsland(state, {});
  for (let i = 0; i < 120 && state.phase === 'miss'; i++) tickIsland(state, {});
  assert.equal(state.sectionIndex, sectionAt(state.stage, state.stage.checkpoints[cp].x).index, '复活后按路标所在地貌');
});

test('单人选角支持姐姐（红裙）与妹妹（紫裙），并可正确持久化恢复', () => {
  assert.ok(HEROES.sister && HEROES.little);
  const g1 = newIslandGame({ hero: 'sister' });
  const g2 = newIslandGame({ hero: 'little' });
  assert.equal(g1.hero, 'sister');
  assert.equal(g2.hero, 'little');

  const decoded = decodeIslandGame(encodeIslandGame(g2));
  assert.equal(decoded.hero, 'little');
  assert.equal(decoded.lives, INITIAL_LIVES);
  assert.equal(decoded.vitality, MAX_VITALITY);
});

test('体力随时间衰减，水果与牛奶回复体力，体力归零失去一命', () => {
  const state = newIslandGame({ hero: 'sister' });
  const v0 = state.vitality;
  for (let i = 0; i < 60; i++) tickIsland(state, {});
  assert.ok(state.vitality < v0, '体力应随时间消耗');

  // 吃香蕉回复体力并加分
  state.vitality = 600;
  const banana = state.stage.fruits.find((f) => f.kind === 'banana');
  state.player.x = banana.x;
  state.player.y = banana.y + 12;
  tickIsland(state, {});
  assert.equal(banana.collected, true);
  assert.ok(state.vitality > 600);
  assert.ok(state.score >= 50);

  // 喝牛奶补满 16 格体力
  state.vitality = 200;
  state.stage.fruits.push({ id: 'test-milk', x: state.player.x, y: state.player.y - 10, kind: 'milk', collected: false });
  tickIsland(state, {});
  assert.equal(state.vitality, MAX_VITALITY);

  // 体力耗尽扣一命并进入 miss
  state.vitality = 0.5;
  tickIsland(state, {});
  assert.equal(state.phase, 'miss');
  assert.equal(state.lives, INITIAL_LIVES - 1);
});

test('绊脚大石头绊倒扣 3 格体力不直接掉命；彩笔滑板挡一次伤害后碎裂', () => {
  const state = newIslandGame({ hero: 'little' });
  state.player.invuln = 0;
  state.stage.rocks.push({ id: 'test-rk', x: state.player.x, y: state.player.y - 8, breakable: false, alive: true });
  const beforeV = state.vitality;
  tickIsland(state, {});
  assert.equal(state.phase, 'play', '绊脚石不直接秒杀');
  assert.ok(state.player.tripTimer > 0);
  assert.ok(state.vitality <= beforeV - 299);

  // 踩上滑板撞怪：滑板碎裂挡伤，不掉命
  state.player.tripTimer = 0;
  state.player.invuln = 0;
  state.player.skateboard = true;
  state.stage.enemies.push({
    id: 'test-snail',
    type: 'snail',
    x: state.player.x,
    y: state.player.y - 12,
    baseX: state.player.x,
    baseY: state.player.y - 12,
    vx: 0,
    vy: 0,
    dir: -1,
    hp: 1,
    alive: true,
    timer: 0,
  });
  tickIsland(state, {});
  assert.equal(state.phase, 'play');
  assert.equal(state.player.skateboard, false, '滑板挡伤后碎裂');
  assert.equal(state.lives, INITIAL_LIVES);
  assert.ok(state.events.some((e) => e.type === 'skateBreak'));
});

test('白蛋开石斧/火球/妖精/小蜜蜂/1UP、紫蛋开坏茄子，且仅火球能击灭营火', () => {
  const state = newIslandGame({ hero: 'sister' });
  state.player.invuln = 0;

  // 踢破开局石斧蛋并拾取
  const axeEgg = state.stage.eggs[0];
  state.player.x = axeEgg.x;
  state.player.y = axeEgg.y + 12;
  tickIsland(state, {});
  assert.equal(axeEgg.opened, true);
  for (let i = 0; i < 30; i++) tickIsland(state, {});
  assert.equal(state.player.weapon, 'axe');

  // 石斧打不灭营火
  const fire = {
    id: 'test-fire',
    type: 'fire',
    x: state.player.x + 28,
    y: state.player.y - 14,
    baseX: state.player.x + 28,
    baseY: state.player.y - 14,
    vx: 0,
    vy: 0,
    dir: -1,
    hp: 1,
    alive: true,
    timer: 0,
  };
  state.stage.enemies.push(fire);
  tickIsland(state, { attack: true });
  for (let i = 0; i < 20; i++) tickIsland(state, {});
  assert.equal(fire.alive, true, '石斧不能击灭营火');

  // 换成红火球即可击灭营火
  state.player.weapon = 'fireball';
  state.player.attackCooldown = 0;
  state.player.prevAttack = false;
  tickIsland(state, { attack: true });
  for (let i = 0; i < 18; i++) tickIsland(state, {});
  assert.equal(fire.alive, false, '红火球应能击灭营火');

  // 甜心妖精无敌撞怪得分 + 坏茄子加速扣体力
  state.pickups.push({ id: 'pk-fairy', kind: 'fairy', x: state.player.x, y: state.player.y - 12, vy: 0, collected: false, timer: 10 });
  tickIsland(state, {});
  assert.ok(state.player.fairyTimer > 500);
  state.stage.enemies.push({
    id: 'test-snake',
    type: 'snake',
    x: state.player.x,
    y: state.player.y - 12,
    baseX: state.player.x,
    baseY: state.player.y - 12,
    vx: 0,
    vy: 0,
    dir: -1,
    hp: 1,
    alive: true,
    timer: 0,
  });
  const scoreBefore = state.score;
  tickIsland(state, {});
  assert.ok(state.score > scoreBefore, '妖精无敌撞怪应得分');

  // 无妖精时捡到紫蛋坏茄子加速消耗体力
  state.player.fairyTimer = 0;
  state.pickups.push({ id: 'pk-eggplant', kind: 'eggplant', x: state.player.x, y: state.player.y - 12, vy: 0, collected: false, timer: 10 });
  tickIsland(state, {});
  assert.ok(state.player.eggplantTimer > 300);
});

test('8 座岛关底换头大魔王都能登场、出招并被击败，第 8 关击败后进入结局', () => {
  assert.equal(BOSS_PROFILES.length, 8);
  for (let area = 1; area <= 8; area++) {
    const stageIdx = area - 1;
    const state = newIslandGame({ hero: area % 2 ? 'sister' : 'little', startStage: stageIdx });
    state.player.weapon = 'fireball';
    state.player.invuln = 99999;
    state.player.x = state.stage.goalX + 4;
    tickIsland(state, {});
    assert.ok(state.boss, `Area ${area} 应刷出大魔王`);
    assert.equal(state.boss.headIndex, area - 1);

    // 连续向魔王投掷火球直到击败
    for (let f = 0; f < 1600 && !state.boss.defeated; f++) {
      state.vitality = MAX_VITALITY;
      state.player.x = state.boss.x - 42;
      tickIsland(state, { attack: f % 2 === 0 });
    }
    assert.equal(state.boss.defeated, true, `Area ${area} 魔王应能被火球击败`);
    assert.equal(state.phase, 'stageClear');

    // 走完过关结算
    for (let f = 0; f < 140 && state.phase === 'stageClear'; f++) {
      tickIsland(state, {});
    }
    if (area < 8) {
      assert.equal(state.phase, 'play');
      assert.equal(state.stageIndex, stageIdx + 1);
    } else {
      assert.equal(state.phase, 'ending', '第 8 关打完应进入彩笔大结局');
    }
  }
});

test('5 条命用完进入 Game Over，续关补满 5 条命并保留小蜜蜂与武器', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 5 });
  state.hasBee = true;
  state.player.weapon = 'fireball';
  state.lives = 1;
  state.vitality = 0.5;
  tickIsland(state, {});
  assert.equal(state.phase, 'miss');
  state.checkpointIndex = 3;
  for (let i = 0; i < 90; i++) tickIsland(state, {});
  assert.equal(state.phase, 'gameOver');

  const resumed = continueIslandGame(state);
  assert.equal(resumed.phase, 'play');
  assert.equal(resumed.lives, INITIAL_LIVES);
  assert.equal(resumed.stageIndex, 5);
  assert.equal(resumed.player.x, resumed.stage.checkpoints[3].x, '续关应从最后经过的路标继续');
  assert.equal(resumed.player.weapon, 'fireball', '持有小蜜蜂续关应保留武器');
});

test('存档编码与逐帧确定性回放完全一致，10 首 2A03 芯片 BGM 均为 64 步', () => {
  const a = newIslandGame({ hero: 'little', startStage: 2 });
  const script = Array.from({ length: 120 }, (_, i) => ({
    right: true,
    jump: i % 25 === 4 || i % 25 === 5,
    attack: i % 19 === 0,
  }));
  for (let i = 0; i < 60; i++) tickIsland(a, script[i]);
  const b = decodeIslandGame(encodeIslandGame(a));
  for (let i = 60; i < 120; i++) {
    tickIsland(a, script[i]);
    tickIsland(b, script[i]);
  }
  assert.equal(a.frame, b.frame);
  assert.equal(a.player.x, b.player.x);
  assert.equal(a.player.y, b.player.y);
  assert.equal(a.vitality, b.vitality);
  assert.equal(a.score, b.score);

  assert.equal(ISLAND_TRACKS.length, 10);
  for (const tr of ISLAND_TRACKS) {
    assert.equal(tr.melody.length, 64, `${tr.id} 旋律应为 64 步`);
    assert.equal(tr.bass.length, 64, `${tr.id} 低音应为 64 步`);
  }
});

test('开局与检查点复活自带石斧可随时打下空中怪，水果分布清爽不堆砌，旧无武器存档自动补发石斧', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 0 });
  assert.equal(state.player.weapon, 'axe', '开局应默认持有石斧');

  // 主线水果疏朗不堆砌，也不会长时间没有补给（奖励关的水果雨另算）
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const stage = buildStage(i);
    const xs = stage.fruits.filter((f) => f.x <= stage.length).map((f) => f.x).sort((a, b) => a - b);
    const perThousand = (xs.length / stage.length) * 1000;
    // 2026-12-01 反馈水果太密，密度降到约一半（原来约 12 个/千像素，现约 4～5）
    assert.ok(perThousand >= 2.5 && perThousand <= 8, `${stage.code} 每千像素水果 ${perThousand.toFixed(1)}`);
    for (let k = 1; k < xs.length; k++) {
      assert.ok(xs[k] - xs[k - 1] <= 1000, `${stage.code} x=${xs[k - 1]} 之后 ${xs[k] - xs[k - 1]} 像素没有水果`);
    }
  }

  // 高空偏置乌鸦：石斧直线扔出后应自动向上转弯跟踪并打爆怪物
  const crow = {
    id: 'test-crow',
    type: 'crow',
    x: state.player.x + 86,
    y: state.player.y - 78,
    baseX: state.player.x + 86,
    baseY: state.player.y - 78,
    vx: 0,
    vy: 0,
    dir: -1,
    hp: 1,
    alive: true,
    timer: 0,
  };
  state.stage.enemies.push(crow);
  tickIsland(state, { attack: true });
  let curvedUp = false;
  let exploded = false;
  for (let i = 0; i < 45 && crow.alive; i++) {
    tickIsland(state, {});
    if (state.projectiles.some((pr) => pr.vy < -1.2)) curvedUp = true;
    if (state.events.some((e) => e.type === 'enemyKill')) exploded = true;
  }
  assert.equal(curvedUp, true, '石斧应主动向上转弯自动跟踪高空目标');
  assert.equal(crow.alive, false, '自动跟踪的石斧应命中并打爆高空乌鸦');
  assert.equal(exploded, true, '击破怪物应触发 enemyKill 爆炸事件');

  // 中段检查点掉命复活后仍保留基础石斧，不会手无寸铁
  state.checkpointIndex = 2;
  state.player.invuln = 0;
  state.vitality = 0.5;
  tickIsland(state, {});
  assert.equal(state.phase, 'miss');
  for (let i = 0; i < 90 && state.phase === 'miss'; i++) tickIsland(state, {});
  assert.equal(state.phase, 'play');
  assert.equal(state.player.weapon, 'axe', '检查点复活后应至少持有石斧');

  // 兼容旧版 weapon=null 存档自动补石斧
  const raw = JSON.parse(encodeIslandGame(state));
  raw.player.weapon = null;
  const migrated = decodeIslandGame(JSON.stringify(raw));
  assert.equal(migrated.player.weapon, 'axe');
});

test('武器同屏只有一把：连按也扔不出第二把，打中怪物或飞出屏幕后才能扔下一把', () => {
  for (const weapon of ['axe', 'fireball']) {
    const state = newIslandGame({ hero: 'sister', startStage: 0 });
    state.stage.enemies = [];
    state.stage.eggs = [];
    state.stage.rocks = [];
    state.stage.hazards = [];
    state.player.weapon = weapon;
    let maxOnScreen = 0;
    let throws = 0;
    let firstGoneAt = -1;
    for (let f = 0; f < 240; f++) {
      tickIsland(state, { attack: f % 2 === 0 });
      throws += state.events.filter((e) => e.type === 'throw').length;
      maxOnScreen = Math.max(maxOnScreen, state.projectiles.length);
      if (throws === 1 && firstGoneAt < 0 && state.projectiles.length === 0) firstGoneAt = f;
    }
    assert.equal(maxOnScreen, 1, `${weapon} 同屏最多一把`);
    assert.ok(firstGoneAt > 30, `${weapon} 第一把飞出屏幕前不能扔第二把`);
    assert.ok(throws >= 2, `${weapon} 第一把消失后可以再扔`);

    // 打中怪物后马上可以扔下一把
    state.player.attackCooldown = 0;
    state.projectiles = [];
    state.stage.enemies.push({ id: 'test-snail', type: 'snail', x: state.player.x + 30, y: state.player.y - 12, baseX: state.player.x + 30, baseY: state.player.y - 12, vx: 0, vy: 0, dir: -1, hp: 1, alive: true, timer: 0 });
    state.player.prevAttack = false;
    tickIsland(state, { attack: true });
    for (let f = 0; f < 20 && state.projectiles.length; f++) tickIsland(state, {});
    assert.equal(state.stage.enemies.at(-1).alive, false);
    assert.equal(state.projectiles.length, 0);
    for (let f = 0; f < 16; f++) tickIsland(state, {});
    tickIsland(state, { attack: true });
    assert.equal(state.projectiles.length, 1, '命中后冷却结束即可再扔');
  }
});

test('抬高地面的侧墙应可靠拦住角色不穿模掉坑，起跳即可顺利登上高台', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 0 });
  state.stage.segments = [
    { x: 0, w: 140, y: 204, kind: 'ground' },
    { x: 140, w: 180, y: 188, kind: 'ground' },
  ];
  state.stage.enemies = [];
  state.stage.rocks = [];
  state.stage.eggs = [];
  state.stage.fruits = [];
  state.player.x = 120;
  state.player.y = 204;
  state.player.vx = 0;
  state.player.vy = 0;

  // 一直向右走不跳跃：应被 140 处的台阶侧墙稳稳拦住，绝不掉入深渊
  for (let i = 0; i < 40; i++) {
    tickIsland(state, { right: true });
  }
  assert.equal(state.phase, 'play', '撞到抬高地面侧墙不应掉坑死亡');
  assert.equal(state.player.y, 204, '应稳稳停在低处地面');
  assert.equal(state.player.grounded, true);
  assert.ok(state.player.x <= 134.1, `应被拦在侧墙左侧（当前 x=${state.player.x}）`);

  // 在墙前按跳＋向右：应顺利跃上 y=188 的高台并继续前进
  for (let i = 0; i < 45; i++) {
    tickIsland(state, { right: true, jump: i < 16 });
  }
  assert.equal(state.phase, 'play');
  assert.equal(state.player.y, 188, '起跳后应顺利落上抬高地面');
  assert.ok(state.player.x > 148, `起跳后应越过台阶前进（当前 x=${state.player.x}）`);

  // 反向测试：从右侧低地向左走撞高台右侧壁也应可靠拦住
  state.stage.segments = [
    { x: 0, w: 160, y: 188, kind: 'ground' },
    { x: 160, w: 160, y: 204, kind: 'ground' },
  ];
  state.player.x = 180;
  state.player.y = 204;
  state.player.vx = 0;
  state.player.vy = 0;
  for (let i = 0; i < 40; i++) {
    tickIsland(state, { left: true });
  }
  assert.equal(state.phase, 'play');
  assert.equal(state.player.y, 204);
  assert.ok(state.player.x >= 165.9, `应被拦在右侧壁外（当前 x=${state.player.x}）`);
});

// 规划机器人：只在脚下前方没有落脚面或挡着石头时，模拟若干种“等待＋起跳＋空中推方向”的组合，选前进最远的一种
function hasSupport(stage, x, y) {
  if (stage.segments.some((g) => x >= g.x && x <= g.x + g.w && Math.abs(g.y - y) < 2)) return true;
  return stage.platforms.some((pl) => platformSolid(pl) && x >= pl.x - 3 && x <= pl.x + pl.w + 3 && Math.abs(pl.y - y) < 3);
}

const JUMP_OPTIONS = [];
for (const wait of [0, 20, 45, 80, 130, 220, 320]) {
  for (const hold of [26, 14, 6, 0]) {
    for (const air of [999, 30, 18]) JUMP_OPTIONS.push({ wait, hold, air });
  }
}
for (const wait of [20, 80, 220, 320]) JUMP_OPTIONS.push({ wait, hold: 0, air: 999, brake: 8 });
// 来回漂的木筏可能刚离岸，要等它漂回来
for (let wait = 360; wait <= 720; wait += 30) {
  for (const hold of [14, 0]) JUMP_OPTIONS.push({ wait, hold, air: 999 });
}

function godMode(state) {
  state.vitality = MAX_VITALITY;
  state.player.fairyTimer = 999;
}

function tryJump(state, opt, attackPhase) {
  const s = structuredClone(state);
  const startX = s.player.x;
  for (let t = 0; t < Math.max(360, opt.wait + 240); t++) {
    godMode(s);
    const k = t - opt.wait;
    tickIsland(s, {
      left: Boolean(opt.brake) && t < opt.brake,
      right: k >= 0 && k < opt.air,
      jump: opt.hold > 0 && k >= 0 && k < opt.hold,
      attack: (t + attackPhase) % 24 < 2,
    });
    if (s.phase !== 'play') return s.phase === 'stageClear' ? { s, gain: 1e6, t } : null;
    if (k > 4 && s.player.grounded && s.player.x > startX + 6) return { s, gain: s.player.x - startX, t };
  }
  return null;
}

function botClearsStage(stageIndex) {
  let s = newIslandGame({ hero: 'sister', startStage: stageIndex });
  let frames = 0;
  while (frames < 60 * 1200) {
    if (s.stageIndex !== stageIndex || s.phase === 'ending') return { ok: true };
    if (s.phase !== 'play') {
      tickIsland(s, {});
      frames++;
      continue;
    }
    godMode(s);
    const p = s.player;
    if (s.boss) {
      tickIsland(s, { attack: frames % 24 < 2, right: frames % 120 < 30, left: frames % 120 > 80 && frames % 120 < 100 });
      frames++;
      continue;
    }
    const blocked = s.stage.rocks.some((r) => r.alive && r.x > p.x && r.x - p.x < 22);
    if (!p.grounded || (hasSupport(s.stage, p.x + 10, p.y) && !blocked)) {
      tickIsland(s, { right: true, attack: frames % 24 < 2 });
      frames++;
      continue;
    }
    let best = null;
    for (const opt of JUMP_OPTIONS) {
      const r = tryJump(s, opt, frames);
      if (r && (!best || r.gain > best.gain || (r.gain === best.gain && r.t < best.t))) best = r;
      if (best && best.gain > 40 && opt.wait === 0) break;
    }
    if (!best) return { ok: false, reason: `x=${Math.round(p.x)} y=${Math.round(p.y)} 找不到能前进的跳法` };
    frames += best.t;
    s = best.s;
  }
  return { ok: false, reason: '超过 20 分钟仍未通关' };
}

test('规划机器人在不受怪物伤害的条件下能实际跳完全部 8 条长关（含木筏、塌台、升降台与魔王）', () => {
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const result = botClearsStage(i);
    assert.ok(result.ok, `第 ${buildStage(i).code} 关 ${result.reason ?? ''}`);
  }
});

test('掉命后从最后路标复活：保留已吃水果、已敲开的蛋和当前武器，身后打倒的怪不复活，机关复位', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 1 });
  const cp = state.stage.checkpoints[2];
  state.checkpointIndex = 2;
  state.player.weapon = 'fireball';
  state.player.skateboard = true;
  state.player.invuln = 0;
  const eaten = state.stage.fruits.slice(0, 5);
  for (const f of eaten) f.collected = true;
  const egg = state.stage.eggs[0];
  egg.opened = true;
  const behind = state.stage.enemies.find((en) => en.baseX < cp.x - 32);
  const ahead = state.stage.enemies.find((en) => en.baseX > cp.x + 200);
  behind.alive = false;
  ahead.alive = false;
  const rock = state.stage.hazards.find((hz) => hz.state);
  if (rock) rock.state = 'done';

  state.vitality = 0.5;
  tickIsland(state, {});
  assert.equal(state.phase, 'miss');
  for (let i = 0; i < 120 && state.phase === 'miss'; i++) tickIsland(state, {});
  assert.equal(state.phase, 'play');
  assert.equal(state.player.x, cp.x, '应在最后经过的路标复活');
  assert.ok(eaten.every((f) => f.collected), '已吃的水果不应重新出现');
  assert.equal(egg.opened, true, '已敲开的蛋保持敲开');
  assert.equal(state.player.weapon, 'fireball', '复活保留当前武器');
  assert.equal(state.player.skateboard, false, '没有小蜜蜂时滑板会丢');
  assert.equal(state.stage.enemies.find((en) => en.id === behind.id).alive, false, '路标身后打倒的怪保持打倒');
  assert.equal(state.stage.enemies.find((en) => en.id === ahead.id).alive, true, '路标前方的怪复原');
  if (rock) assert.equal(state.stage.hazards.find((hz) => hz.id === rock.id).state, 'idle', '机关复位');

  // 带着小蜜蜂徽章时连滑板也保住
  state.hasBee = true;
  state.player.skateboard = true;
  state.player.invuln = 0;
  state.vitality = 0.5;
  tickIsland(state, {});
  for (let i = 0; i < 120 && state.phase === 'miss'; i++) tickIsland(state, {});
  assert.equal(state.phase, 'play');
  assert.equal(state.player.skateboard, true, '小蜜蜂徽章保住滑板');
});

test('第 1、2 版按 32 小关计的旧存档迁到第 3 版：落到对应海岛那段地貌开头的路标，保留分数、命数、角色、武器与小蜜蜂', () => {
  const v3 = JSON.parse(encodeIslandGame(newIslandGame({ hero: 'little', startStage: 1 })));
  const oldSave = (version, stageIndex) => ({
    ...v3,
    version,
    stageIndex,
    score: 4321,
    lives: 2,
    hasBee: true,
    checkpointIndex: 3,
    player: { ...v3.player, weapon: 'fireball', x: 2999 },
    stage: { segments: [{ x: 0, w: 4000, y: 204, kind: 'ground' }], checkpoints: [{ index: 1, x: 32, y: 204 }] },
  });
  for (const [version, small, big, section] of [[1, 6, 1, 2], [2, 13, 3, 1], [2, 0, 0, 0], [1, 31, 7, 3]]) {
    const migrated = decodeIslandGame(JSON.stringify(oldSave(version, small)));
    assert.equal(migrated.version, 3);
    assert.equal(migrated.stageIndex, big, `旧第 ${small + 1} 小关应落到第 ${big + 1} 座岛`);
    assert.equal(migrated.hero, 'little');
    assert.equal(migrated.score, 4321);
    assert.equal(migrated.lives, 2);
    assert.equal(migrated.hasBee, true);
    assert.equal(migrated.player.weapon, 'fireball');
    assert.equal(migrated.stage.length, buildStage(big).length, '应换成新地图');
    const cp = migrated.stage.checkpoints[migrated.checkpointIndex];
    const sec = migrated.stage.sections[section];
    assert.equal(migrated.player.x, cp.x);
    assert.ok(cp.x <= sec.x0 + 400, '不跳过那段地貌的开头');
    if (section > 0) assert.ok(cp.x >= sec.x0 - 2200, `路标 x=${cp.x} 应在第 ${section + 1} 段开头附近 x=${sec.x0}`);
    assert.equal(migrated.sectionIndex, sectionAt(migrated.stage, cp.x).index);
  }

  assert.equal(decodeIslandGame(JSON.stringify({ ...v3, version: 99 })), null, '未知版本不读');
  assert.equal(decodeIslandGame(JSON.stringify({ ...v3, stage: { ...v3.stage, checkpoints: [] } })), null, '缺路标的存档不读');
  assert.equal(decodeIslandGame(JSON.stringify({ ...v3, stage: { ...v3.stage, sections: [] } })), null, '缺地貌段的存档不读');
});

test('云端奖励关：拿到彩虹飞上云端，不耗体力；走到彩虹门加分、掉下去不扣命，都回到主线入口旁', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 0 });
  const room = state.stage.bonusRooms[1];
  assert.ok(room, '第 1 关至少藏着两间云端奖励关');
  const enter = () => {
    state.pickups.push({ id: `pk-warp-${state.frame}`, kind: 'warp', room: 1, x: state.player.x, y: state.player.y - 12, vy: 0, collected: false, timer: 10 });
    tickIsland(state, {});
  };
  enter();
  assert.ok(state.inBonus, '应进入奖励关');
  assert.equal(state.player.x, room.startX);
  const v = state.vitality;
  for (let i = 0; i < 120; i++) tickIsland(state, {});
  assert.ok(state.vitality >= v, '奖励关里不消耗体力');

  const scoreBefore = state.score;
  state.player.x = room.exitX - 8;
  for (let i = 0; i < 60 && state.inBonus; i++) tickIsland(state, { right: true });
  assert.equal(state.inBonus, null, '走到彩虹门回主线');
  assert.equal(state.player.x, room.returnX);
  assert.ok(state.score >= scoreBefore + 2000);

  enter();
  assert.ok(state.inBonus);
  state.player.y = VIEW_H + 30;
  state.player.grounded = false;
  tickIsland(state, {});
  assert.equal(state.inBonus, null, '掉下云端回主线');
  assert.equal(state.phase, 'play');
  assert.equal(state.lives, INITIAL_LIVES, '掉下云端不扣命');
  assert.equal(state.player.x, room.returnX);

  const restored = decodeIslandGame(encodeIslandGame({ ...state, inBonus: { room: 1, returnX: room.returnX, returnY: room.returnY } }));
  assert.equal(restored.inBonus?.room, 1, '奖励关里的存档恢复后仍在同一间奖励关');
});

test('踩着滑板也能站稳在木筏上过河，木筏载人出发、到岸停靠', () => {
  const state = newIslandGame({ hero: 'little', startStage: 0 });
  const raft = state.stage.platforms.find((pl) => pl.kind === 'raft');
  assert.ok(raft);
  state.stage.enemies = [];
  state.stage.hazards = [];
  const p = state.player;
  p.invuln = 0;
  p.skateboard = true;
  p.x = raft.x + raft.w / 2;
  p.y = raft.y;
  p.grounded = true;
  p.rideId = raft.id;
  state.cameraX = Math.max(0, raft.x - 84);
  let departed = false;
  for (let i = 0; i < 900 && raft.mode !== 'arrive'; i++) {
    state.vitality = MAX_VITALITY;
    tickIsland(state, {});
    assert.equal(state.phase, 'play', `第 ${i} 帧不应落水`);
    if (raft.mode === 'go') departed = true;
  }
  assert.ok(departed, '木筏载人后应出发');
  assert.equal(raft.mode, 'arrive', '木筏应到达对岸');
  assert.equal(p.rideId, raft.id, '全程站在木筏上');
  assert.ok(p.x >= raft.x - 5 && p.x <= raft.x + raft.w + 5);
});

test('木筏没人站也在两岸之间来回漂；载人回漂到画面左边时停住，不把人带出镜头', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 0 });
  const raft = state.stage.platforms.find((pl) => pl.kind === 'raft');
  state.player.x = raft.startX - 200;
  const trips = [];
  let last = raft.mode;
  for (let i = 0; i < 2400; i++) {
    state.vitality = MAX_VITALITY;
    tickIsland(state, {});
    if (raft.mode !== last) trips.push((last = raft.mode));
  }
  assert.ok(trips.filter((m) => m === 'arrive').length >= 2, `空木筏应多次漂到对岸: ${trips.join(',')}`);
  assert.ok(trips.filter((m) => m === 'dock').length >= 2, '空木筏应多次漂回出发岸');
  assert.ok(raft.x >= raft.startX && raft.x <= raft.endX);

  // 站在对岸停靠的木筏上，镜头已推到人身前，回漂时木筏停住
  const ride = newIslandGame({ hero: 'sister', startStage: 0 });
  const r2 = ride.stage.platforms.find((pl) => pl.kind === 'raft');
  ride.stage.enemies = [];
  ride.stage.hazards = [];
  r2.x = r2.endX;
  r2.mode = 'arrive';
  r2.timer = 0;
  const p = ride.player;
  p.invuln = 999;
  p.x = r2.x + 12;
  p.y = r2.y;
  p.grounded = true;
  p.rideId = r2.id;
  ride.cameraX = p.x - 12;
  for (let i = 0; i < 400; i++) {
    ride.vitality = MAX_VITALITY;
    tickIsland(ride, {});
  }
  assert.equal(ride.phase, 'play', '不应被带出画面掉进水里');
  assert.equal(r2.mode, 'back');
  assert.equal(p.rideId, r2.id, '一直站在木筏上');
  assert.ok(p.x >= ride.cameraX + 10 - 0.01);
  assert.ok(r2.x > r2.startX, '木筏停在半路等人跳下');

  // 踩滑板停不下来：木筏正漂向对岸时滑板主角靠近，木筏掉头回岸接她过河
  const skate = newIslandGame({ hero: 'little', startStage: 0 });
  const r3 = skate.stage.platforms.find((pl) => pl.kind === 'raft');
  skate.stage.enemies = [];
  skate.stage.hazards = [];
  skate.stage.rocks = [];
  r3.mode = 'go';
  r3.x = r3.endX - 10;
  const q = skate.player;
  q.skateboard = true;
  q.invuln = 999;
  q.x = r3.startX - 300;
  q.y = 204;
  q.grounded = true;
  skate.cameraX = q.x - 84;
  let boarded = false;
  for (let i = 0; i < 900 && !(boarded && r3.mode === 'arrive'); i++) {
    skate.vitality = MAX_VITALITY;
    tickIsland(skate, {});
    assert.equal(skate.phase, 'play', `第 ${i} 帧滑板主角不应落水`);
    if (q.rideId === r3.id) boarded = true;
  }
  assert.ok(boarded, '滑板主角应站上赶回来的木筏');
  assert.equal(r3.mode, 'arrive', '载着滑板主角漂到对岸');
});

test('落石先晃动预告再落下，砸中掉命；碎石台踩上去会晃、随后塌落', () => {
  const state = newIslandGame({ hero: 'sister', startStage: 4 });
  const rock = state.stage.hazards.find((hz) => hz.type === 'fallRock');
  state.stage.enemies = [];
  const p = state.player;
  p.invuln = 0;
  p.x = rock.x;
  p.y = rock.groundY;
  p.grounded = true;
  state.cameraX = Math.max(0, rock.x - 84);
  const events = [];
  for (let i = 0; i < 160 && state.phase === 'play'; i++) {
    state.vitality = MAX_VITALITY;
    tickIsland(state, {});
    events.push(...state.events.map((e) => e.type));
  }
  assert.ok(events.indexOf('hazardWarn') >= 0, '落石应有预告');
  assert.equal(state.phase, 'miss', '站着不躲会被落石砸中');
  assert.ok(events.indexOf('hazardWarn') < events.indexOf('miss'));

  const ice = newIslandGame({ hero: 'sister', startStage: 2 });
  const slab = ice.stage.platforms.find((pl) => pl.kind === 'crumble');
  ice.stage.enemies = [];
  ice.stage.hazards = [];
  const q = ice.player;
  q.invuln = 0;
  q.x = slab.x + slab.w / 2;
  q.y = slab.y;
  q.grounded = true;
  q.rideId = slab.id;
  ice.cameraX = Math.max(0, slab.x - 84);
  tickIsland(ice, {});
  assert.equal(slab.crumble, 'shake', '踩上碎石台开始晃');
  for (let i = 0; i < 40; i++) tickIsland(ice, {});
  assert.notEqual(slab.crumble, 'solid', '晃一会儿后塌落');
  assert.equal(platformSolid(slab), false);
});

test('8 关首段地貌与关名一致且各不相同；木筏不插进岸边、跨度紧凑，路标留足岸边缓冲', () => {
  const expectedFirstThemes = [1, 5, 2, 7, 8, 3, 6, 4];
  const seenFirst = new Set();
  let raftCount = 0;

  for (let i = 0; i < TOTAL_STAGES; i++) {
    const stage = buildStage(i);
    const firstTheme = stage.sections[0].themeId;
    assert.equal(firstTheme, expectedFirstThemes[i], `第 ${stage.code} 关「${stage.areaName}」首段地貌应匹配主题`);
    seenFirst.add(firstTheme);

    const mainGrounds = stage.segments.filter((g) => g.zone !== 'bonus');
    for (const pl of stage.platforms) {
      if (pl.kind !== 'raft') continue;
      raftCount++;
      const travelSpan = pl.endX + pl.w - pl.startX;
      assert.ok(travelSpan <= 210, `第 ${stage.code} 关木筏水域跨度应紧凑 (${travelSpan})`);
      for (const seg of mainGrounds) {
        if (seg.y > pl.y + 8) continue;
        assert.ok(
          pl.startX >= seg.x + seg.w || pl.startX + pl.w <= seg.x,
          `第 ${stage.code} 关木筏起点 (${pl.startX}) 不应嵌入岸边 (${seg.x}..${seg.x + seg.w})`,
        );
        assert.ok(
          pl.endX >= seg.x + seg.w || pl.endX + pl.w <= seg.x,
          `第 ${stage.code} 关木筏终点 (${pl.endX}) 不应嵌入对岸 (${seg.x}..${seg.x + seg.w})`,
        );
      }
      for (const cp of stage.checkpoints) {
        if (cp.index === 1) continue;
        assert.ok(
          cp.x < pl.startX - 40 || cp.x > pl.startX + 16,
          `第 ${stage.code} 关路标 ${cp.index} (${cp.x}) 离木筏岸边 (${pl.startX}) 太近`,
        );
      }
    }
  }

  assert.equal(seenFirst.size, 8, '8 座海岛首段地貌应覆盖全部 8 种主题且互不重复');
  assert.ok(raftCount >= 8, `至少应检查到 8 处木筏 (${raftCount})`);
});
