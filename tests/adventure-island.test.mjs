import test from 'node:test';
import assert from 'node:assert/strict';
import { TOTAL_STAGES, buildStage } from '../src/adventure-island/stages.js';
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

test('32 关（8 大世界 × 4 小关）地形可达、4 检查点顺序正确、每区第 4 关为魔王关', () => {
  assert.equal(TOTAL_STAGES, 32);
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const stage = buildStage(i);
    assert.equal(stage.code, `${Math.floor(i / 4) + 1}-${(i % 4) + 1}`);
    assert.equal(stage.isBossStage, (i % 4) === 3);
    assert.equal(stage.checkpoints.length, 4, `${stage.code} 应有 4 个检查点`);
    for (let c = 1; c < stage.checkpoints.length; c++) {
      assert.ok(stage.checkpoints[c].x > stage.checkpoints[c - 1].x, `${stage.code} 检查点应递增`);
    }
    // 任意相邻地面缺口必须 <= 48 像素，保证无滑板单人可跳过
    for (let s = 1; s < stage.segments.length; s++) {
      const gap = stage.segments[s].x - (stage.segments[s - 1].x + stage.segments[s - 1].w);
      assert.ok(gap >= 0 && gap <= 48, `${stage.code} 缺口 ${gap} 超出可达上限`);
    }
    // 起点安全区必有一颗给圆月弯刀的白蛋
    assert.ok(stage.eggs.some((e) => e.kind === 'white' && e.reward === 'axe' && !e.hidden), `${stage.code} 开局必有武器白蛋`);
  }
  // 同一大区的 4 小关背景互不重复，且任意相邻两关背景均不同
  for (let area = 0; area < 8; area++) {
    const ids = [0, 1, 2, 3].map((r) => buildStage(area * 4 + r).themeId);
    assert.equal(new Set(ids).size, 4, `Area ${area + 1} 四个小关背景应各不相同: ${ids.join(',')}`);
  }
  for (let i = 1; i < TOTAL_STAGES; i++) {
    assert.notEqual(buildStage(i).themeId, buildStage(i - 1).themeId, `相邻关卡 ${i} 与 ${i + 1} 背景不应重复`);
  }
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

test('8 大区关底换头大魔王都能登场、出招并被击败，8-4 击败后进入结局', () => {
  assert.equal(BOSS_PROFILES.length, 8);
  for (let area = 1; area <= 8; area++) {
    const stageIdx = area * 4 - 1;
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
      assert.equal(state.phase, 'ending', '第 8-4 关打完应进入彩笔大结局');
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
  for (let i = 0; i < 90; i++) tickIsland(state, {});
  assert.equal(state.phase, 'gameOver');

  const resumed = continueIslandGame(state);
  assert.equal(resumed.phase, 'play');
  assert.equal(resumed.lives, INITIAL_LIVES);
  assert.equal(resumed.stageIndex, 5);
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

  // 关卡水果精简，避免满屏堆砌
  assert.ok(state.stage.fruits.length >= 6 && state.stage.fruits.length <= 22, `1-1 水果数 ${state.stage.fruits.length} 应保持疏朗`);

  // 高空偏置乌鸦：圆月弯刀直线扔出后应自动向上转弯跟踪并打爆怪物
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
  assert.equal(curvedUp, true, '圆月弯刀应主动向上转弯自动跟踪高空目标');
  assert.equal(crow.alive, false, '自动跟踪的圆月弯刀应命中并打爆高空乌鸦');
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
