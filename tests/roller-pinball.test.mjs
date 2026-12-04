import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  BALL_MAX_SPEED,
  PADDLE_Y,
  SHIELD_Y,
  STARTING_LIVES,
  continuePinballGame,
  decodePinballGame,
  encodePinballGame,
  joinSecondPlayer,
  newPinballGame,
  tickPinball,
  totalScore,
} from '../src/roller-pinball/engine.js';
import {
  PINBALL_THEMES,
  STAGES,
  WALL_LEFT,
  WALL_RIGHT,
  WALL_TOP,
  buildStageBricks,
  getStage,
} from '../src/roller-pinball/stages.js';
import { PINBALL_TRACKS } from '../src/roller-pinball/sound.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runFrames(state, frames, inputFn = () => []) {
  for (let i = 0; i < frames; i++) {
    tickPinball(state, inputFn(i, state));
  }
}

test('高清彩笔素材与原图档案全部就位', () => {
  const files = [
    'docs/design/roller-pinball/daughter-original-2026-12-03.jpg',
    'public/assets/atlas-pinball.webp',
    'public/roller-pinball/characters.webp',
    'public/roller-pinball/items.webp',
    'public/roller-pinball/bosses.webp',
    'public/roller-pinball/bricks.webp',
    'public/roller-pinball/field-1.webp',
    'public/roller-pinball/field-2.webp',
    'public/roller-pinball/field-3.webp',
    'public/roller-pinball/field-4.webp',
  ];
  for (const rel of files) {
    assert.ok(existsSync(path.join(ROOT, rel)), `缺少素材文件：${rel}`);
  }
});

test('20 关关卡结构、4 大主题、4 位 BOSS 与 5 首配乐全部合法', () => {
  assert.equal(STAGES.length, 20);
  assert.equal(PINBALL_THEMES.length, 4);
  assert.equal(PINBALL_TRACKS.length, 5);

  const bossStages = [];
  for (let i = 1; i <= 20; i++) {
    const spec = getStage(i);
    assert.equal(spec.number, i);
    const bricks = buildStageBricks(spec);
    const breakable = bricks.filter((b) => !b.indestructible);
    assert.ok(breakable.length > 0 || spec.boss, `第 ${i} 关必须有可破坏目标`);
    if (spec.boss) {
      bossStages.push(i);
      assert.ok(spec.boss.hp >= 16);
    }
  }
  assert.deepEqual(bossStages, [5, 10, 15, 20]);
});

test('1P 发球、子步进防穿墙、防纯水平死循环', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 1, seed: 42 });
  assert.equal(st.phase, 'stageIntro');
  assert.equal(st.lives, STARTING_LIVES);
  runFrames(st, 70);
  assert.equal(st.phase, 'playing');

  // 按动作键发射弹珠
  tickPinball(st, [{ actionPressed: true }]);
  assert.equal(st.balls[0].heldBy, -1);
  assert.ok(st.balls[0].vy < -0.5);

  // 撞碎普通砖块应加分、加连击并触发 brickBreak 事件；撞碎爆炸砖应连锁爆破周围砖块
  const st2 = newPinballGame({ twoPlayer: false, stage: 2, seed: 12 });
  runFrames(st2, 70);
  const explosive = st2.bricks.find((b) => b.explosive);
  assert.ok(explosive, '第 2 关应有爆炸彩笔砖');
  const beforeAlive = st2.bricks.filter((b) => b.hp > 0).length;
  st2.balls[0].heldBy = -1;
  st2.balls[0].x = explosive.x;
  st2.balls[0].y = explosive.y + explosive.h / 2 + 2;
  st2.balls[0].vx = 0;
  st2.balls[0].vy = -2.5;
  tickPinball(st2, []);
  const afterAlive = st2.bricks.filter((b) => b.hp > 0).length;
  assert.ok(beforeAlive - afterAlive >= 2, '爆炸砖应连锁炸毁周边砖块');
  assert.ok(totalScore(st2) >= 200, '摧毁砖块必须实际加分');
  assert.ok(st2.events.some((e) => e.type === 'explode'), '爆炸砖应触发 explode 事件');

  // 强行给极高速水平速度，验证不会穿出左右/顶部边界且会被纠正纵向分量
  const ball = st.balls[0];
  ball.x = WALL_RIGHT - 10;
  ball.y = 140;
  ball.vx = 18;
  ball.vy = 0.01;
  tickPinball(st, []);
  assert.ok(ball.x + ball.r <= WALL_RIGHT + 0.01, '弹珠不可穿透右墙');
  assert.ok(ball.x - ball.r >= WALL_LEFT - 0.01, '弹珠不可穿透左墙');
  assert.ok(ball.y - ball.r >= WALL_TOP - 0.01, '弹珠不可穿透顶墙');
  assert.ok(Math.hypot(ball.vx, ball.vy) <= BALL_MAX_SPEED + 0.05);
  assert.ok(Math.abs(ball.vy) >= 0.4, '应自动纠偏防止纯水平死循环');
});

test('底线橡皮筋护盾能挡住漏球，无护盾漏球扣命并支持无限续关', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 2, seed: 7 });
  runFrames(st, 70);
  st.balls[0].heldBy = -1;
  st.balls[0].x = 128;
  st.balls[0].y = SHIELD_Y - 6;
  st.balls[0].vx = 0.3;
  st.balls[0].vy = 2.6;
  st.bottomShield = 1;

  runFrames(st, 5);
  assert.equal(st.bottomShield, 0, '护盾应被消耗一次');
  assert.equal(st.lives, STARTING_LIVES, '护盾挡住时不应扣命');
  assert.ok(st.balls[0].vy < 0, '弹珠应被弹回上方');

  // 故意让所有命漏完进入 gameover
  st.lives = 1;
  st.players[0].score = 1230;
  st.balls[0].x = 20;
  st.balls[0].y = 248;
  st.balls[0].vy = 3;
  st.players[0].x = 200;
  runFrames(st, 5);
  assert.equal(st.phase, 'gameover');
  assert.equal(st.lives, 0);

  // 无限续关：保留当前关卡与分数，再给 10 条命
  const resumed = continuePinballGame(st);
  assert.equal(resumed.stage, 2);
  assert.equal(resumed.lives, STARTING_LIVES);
  assert.equal(totalScore(resumed), 1230);
  assert.equal(resumed.phase, 'stageIntro');
});

test('弹珠保险杠高弹加分与彩色传送门穿越冷却', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 11, seed: 9 });
  runFrames(st, 70);

  // 测试保险杠
  const bumper = st.bumpers[0];
  const ball = st.balls[0];
  ball.heldBy = -1;
  ball.x = bumper.x;
  ball.y = bumper.y + bumper.r + ball.r + 1;
  ball.vx = 0;
  ball.vy = -2.5;
  const beforeScore = totalScore(st);
  tickPinball(st, []);
  assert.ok(totalScore(st) >= beforeScore + 150, '撞击保险杠应加 150 分');
  assert.ok(bumper.flash > 0, '保险杠应亮起');

  // 测试传送门
  const portal = st.portals[0];
  ball.x = portal.a.x;
  ball.y = portal.a.y;
  ball.vx = 1.5;
  ball.vy = -1.5;
  ball.portalCooldown = 0;
  tickPinball(st, []);
  const distToExit = Math.hypot(ball.x - portal.b.x, ball.y - portal.b.y);
  assert.ok(distToExit < 32, '弹珠应从配对传送门飞出');
  assert.ok(ball.portalCooldown > 0, '传送后应进入短暂冷却避免原地互传');
});

test('2P 随时加入同屏合作、柔和防重叠与双人合击金色弹珠', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 1, seed: 11 });
  runFrames(st, 70);
  assert.equal(st.players[1].active, false);

  const joined = joinSecondPlayer(st);
  assert.equal(joined, true);
  assert.equal(st.players[1].active, true);

  // 两板靠近时柔和错开不重叠
  st.players[0].x = 126;
  st.players[1].x = 130;
  tickPinball(st, [{ right: true }, { left: true }]);
  assert.ok(
    Math.abs(st.players[1].x - st.players[0].x) >= (st.players[0].w + st.players[1].w) / 2,
    '2P 双板不应互相重叠卡死',
  );

  // 1P 接过球后，2P 再接住触发金色双人合击弹珠
  const ball = st.balls[0];
  ball.heldBy = -1;
  ball.lastPaddleId = 0;
  ball.x = st.players[1].x;
  ball.y = PADDLE_Y - 7;
  ball.vx = 0.2;
  ball.vy = 2.6;
  tickPinball(st, [{}, {}]);
  assert.ok(ball.goldTimer > 0, '1P 与 2P 交替接球应激活金色合击弹珠');
  assert.ok(st.events.some((e) => e.type === 'coopCombo'));
});

test('8 种道具生效、BOSS 受损击破及存档无损编解码', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 5, seed: 99 });
  runFrames(st, 70);
  assert.ok(st.boss && st.boss.name === '大磁铁章鱼');

  // 投放并拾取多球分身 M、火焰 F、泡泡炮 L、加命 1UP
  const p = st.players[0];
  for (const type of ['M', 'E', 'F', 'G', 'L', 'S', 'B', '1UP']) {
    st.powerups.push({
      id: st.nextId++,
      type,
      sprite: 0,
      name: type,
      x: p.x,
      y: PADDLE_Y,
      prevX: p.x,
      prevY: PADDLE_Y,
      vy: 0.5,
      w: 16,
      h: 9,
    });
    tickPinball(st, []);
  }
  assert.ok(st.balls.length >= 3, 'M 道具应触发多球分身');
  assert.ok(p.wideTimer > 0, 'E 道具应加宽弹板');
  assert.ok(p.magnetTimer > 0, 'G 道具应开启磁力');
  assert.ok(p.cannonTimer > 0, 'L 道具应开启泡泡炮');
  assert.ok(st.slowTimer > 0, 'S 道具应开启缓速');
  assert.ok(st.lives >= STARTING_LIVES + 1, '1UP 应增加命数');

  // 存档编解码保真
  const raw = encodePinballGame(st);
  const restored = decodePinballGame(raw);
  assert.ok(restored);
  assert.equal(restored.stage, 5);
  assert.equal(restored.boss.hp, st.boss.hp);
  assert.equal(restored.lives, st.lives);

  // 清空剩余砖块并击败 BOSS 触发过关
  for (const b of restored.bricks) if (!b.indestructible) b.hp = 0;
  restored.boss.hp = 1;
  restored.boss.invuln = 0;
  restored.balls[0].heldBy = -1;
  restored.balls[0].x = restored.boss.x;
  restored.balls[0].y = restored.boss.y + restored.boss.h / 2 + 2;
  restored.balls[0].vx = 0;
  restored.balls[0].vy = -2.5;
  tickPinball(restored, []);
  assert.equal(restored.boss.hp, 0);
  assert.equal(restored.phase, 'stageClear');
});
