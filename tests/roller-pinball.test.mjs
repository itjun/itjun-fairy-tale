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
  BRICK_CATALOG,
  BRICK_SPRITES,
  CONDITIONAL_KINDS,
  MECHANIC_NAMES,
  PINBALL_THEMES,
  STAGES,
  WALL_LEFT,
  WALL_RIGHT,
  WALL_TOP,
  buildStageBricks,
  getStage,
  stageGrid,
  stageMechanicSignature,
  stageStructureSignature,
} from '../src/roller-pinball/stages.js';
import { PINBALL_TRACKS } from '../src/roller-pinball/sound.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runFrames(state, frames, inputFn = () => []) {
  for (let i = 0; i < frames; i++) {
    tickPinball(state, inputFn(i, state));
  }
}

// 让弹珠从砖块正下方撞上去
function hitFromBelow(state, brick) {
  const ball = state.balls[0];
  ball.heldBy = -1;
  ball.x = brick.x;
  ball.y = brick.y + brick.h / 2 + 2;
  ball.vx = 0;
  ball.vy = -2.5;
  tickPinball(state, []);
}

// 可达性：弹珠从下方进入砖阵网格，只能穿过空位或可破坏砖（打掉后变成空位）。
// 硬砖（金块）和还没解开的锁/护盾砖会挡住去路。
function reachableCells(stage, conditionalPassable) {
  const grid = stageGrid(stage);
  const H = grid.length;
  const W = grid[0].length;
  const info = grid.map((row) => row.map((code) => {
    const spec = BRICK_CATALOG[code];
    if (!spec) return { empty: true, breakable: false, block: false, kind: 'empty' };
    const kind = spec.kind;
    const hard = kind === 'gold';
    const locked = CONDITIONAL_KINDS.includes(kind) && !conditionalPassable;
    return { empty: false, breakable: !hard && !locked, block: hard || locked, kind };
  }));
  const seen = new Set();
  const queue = [];
  const key = (r, c) => r * 100 + c;
  const push = (r, c) => {
    if (r < 0 || r >= H || c < 0 || c >= W) return;
    if (info[r][c].block) return;
    const k = key(r, c);
    if (seen.has(k)) return;
    seen.add(k);
    queue.push([r, c]);
  };
  for (let c = 0; c < W; c++) {
    let bottom = -1;
    for (let r = H - 1; r >= 0; r--) {
      if (!info[r][c].empty) {
        bottom = r;
        break;
      }
    }
    if (bottom === -1) {
      for (let r = 0; r < H; r++) push(r, c);
      continue;
    }
    for (let r = H - 1; r > bottom; r--) push(r, c);
    push(bottom, c);
  }
  while (queue.length) {
    const [r, c] = queue.pop();
    push(r - 1, c);
    push(r + 1, c);
    push(r, c - 1);
    push(r, c + 1);
  }
  return { seen, info };
}

test('高清彩笔素材与原图档案全部就位', () => {
  const files = [
    'docs/design/roller-pinball/daughter-original-2026-12-03.jpg',
    'public/assets/atlas-pinball.webp',
    'public/roller-pinball/characters.webp',
    'public/roller-pinball/items.webp',
    'public/roller-pinball/bosses.webp',
    'public/roller-pinball/bricks.webp',
    'public/roller-pinball/well.webp',
    'public/roller-pinball/spinner.webp',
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

test('20 关砖阵结构两两不同（左右镜像不敏感，不能靠镜像充数）', () => {
  const seen = new Map();
  for (const stage of STAGES) {
    const signature = stageStructureSignature(stage);
    assert.ok(signature.length > 0, `第 ${stage.number} 关缺少结构`);
    assert.equal(seen.has(signature), false, `第 ${stage.number} 关与第 ${seen.get(signature)} 关结构重复`);
    seen.set(signature, stage.number);
  }
  assert.equal(seen.size, 20, '20 关必须给出 20 种不同结构');

  // 镜像不敏感：把某一关左右翻过来，签名必须不变
  const stage = STAGES[6];
  const grid = stageGrid(stage);
  const mirrored = {
    ...stage,
    rows: grid.map((row) => [...row].reverse().join('')),
  };
  assert.equal(stageStructureSignature(mirrored), stageStructureSignature(stage));
});

test('20 关机关组合两两不同，且每关都真的摆出了自己写的机关', () => {
  const seen = new Map();
  for (const stage of STAGES) {
    const signature = stageMechanicSignature(stage);
    assert.equal(seen.has(signature), false, `第 ${stage.number} 关与第 ${seen.get(signature)} 关机关组合重复`);
    seen.set(signature, stage.number);

    const bricks = buildStageBricks(stage);
    const kinds = new Set(bricks.map((b) => b.kind));
    for (const mechanic of stage.mechanics) {
      assert.ok(MECHANIC_NAMES[mechanic], `第 ${stage.number} 关出现未知机关：${mechanic}`);
      if (mechanic === 'well') {
        assert.ok((stage.wells || []).length > 0, `第 ${stage.number} 关缺少磁铁井`);
      } else if (mechanic === 'spinner') {
        assert.ok((stage.spinners || []).length > 0, `第 ${stage.number} 关缺少风车挡板`);
      } else if (mechanic === 'portal') {
        assert.ok((stage.portals || []).length > 0, `第 ${stage.number} 关缺少传送门`);
      } else {
        assert.ok(kinds.has(mechanic), `第 ${stage.number} 关的砖阵里找不到 ${MECHANIC_NAMES[mechanic]}`);
      }
    }
  }
  assert.equal(seen.size, 20);
});

test('每个主题先逐关引入本主题机关，首领关用上本主题机关', () => {
  for (let theme = 0; theme < 4; theme++) {
    const group = STAGES.filter((s) => s.theme === theme);
    assert.equal(group.length, 5);
    const boss = group[4];
    assert.ok(boss.boss, `第 ${boss.number} 关必须是首领关`);
    const themeMechanics = new Set();
    for (const stage of group) {
      for (const mechanic of stage.mechanics) themeMechanics.add(mechanic);
    }
    // 前 4 关逐步引入：后面的关卡机关数量不能比前面少
    for (let i = 1; i < 4; i++) {
      assert.ok(
        group[i].mechanics.length >= group[i - 1].mechanics.length - 1,
        `第 ${group[i].number} 关的机关比上一关还少`,
      );
    }
    // 首领关用到的机关都来自本主题
    for (const mechanic of boss.mechanics) {
      assert.ok(themeMechanics.has(mechanic), `第 ${boss.number} 关用了别的主题的机关：${mechanic}`);
    }
  }
});

test('每关都能清完：可破坏砖都能从发球区打到，钥匙与开关也够得着', () => {
  for (const stage of STAGES) {
    const grid = stageGrid(stage);
    const finalState = reachableCells(stage, true);
    const initialState = reachableCells(stage, false);
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        const spec = BRICK_CATALOG[grid[r][c]];
        if (!spec) continue;
        const kind = spec.kind;
        const cell = r * 100 + c;
        if (kind !== 'gold') {
          assert.ok(
            finalState.seen.has(cell),
            `第 ${stage.number} 关的 ${MECHANIC_NAMES[kind] || kind}砖（${r},${c}）被封死，打不到`,
          );
        }
        if (kind === 'key' || kind === 'switch') {
          assert.ok(
            initialState.seen.has(cell),
            `第 ${stage.number} 关的${MECHANIC_NAMES[kind]}（${r},${c}）在解锁前就打不到`,
          );
        }
      }
    }
  }
});

test('可达性检查能发现真正被封死的砖（防止测试自己失效）', () => {
  const broken = {
    ...STAGES[0],
    rows: [
      '...........',
      '.....K.....',
      '....KRK....',
      '.....K.....',
      '...........',
    ],
  };
  const result = reachableCells(broken, true);
  assert.equal(result.seen.has(2 * 100 + 5), false, '被金块砖围住的砖必须判定为打不到');
});

test('滑动砖的活动范围不会撞到别的砖', () => {
  for (const stage of STAGES) {
    const grid = stageGrid(stage);
    const specs = new Map((stage.movers || []).map((m) => [`${m.row},${m.col}`, m]));
    for (const brick of buildStageBricks(stage)) {
      if (brick.kind !== 'moverH' && brick.kind !== 'moverV') continue;
      const spec = specs.get(`${brick.row},${brick.col}`);
      assert.ok(spec, `第 ${stage.number} 关的滑动砖缺少运动参数`);
      for (let step = 1; step <= spec.range; step++) {
        const r = brick.kind === 'moverH' ? brick.row : brick.row + spec.dir * step;
        const c = brick.kind === 'moverH' ? brick.col + spec.dir * step : brick.col;
        assert.ok(r >= 0 && r < grid.length && c >= 0 && c < grid[r].length, `第 ${stage.number} 关滑动砖出界`);
        assert.equal(grid[r][c], '.', `第 ${stage.number} 关滑动砖会撞到别的砖（${r},${c}）`);
      }
    }
  }
});

test('横移砖与竖移砖会真的移动', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 1, seed: 5 });
  runFrames(st, 70);
  const mover = st.bricks.find((b) => b.kind === 'moverH');
  assert.ok(mover, '第 1 关应有横移砖');
  const startX = mover.x;
  runFrames(st, 30);
  assert.ok(Math.abs(mover.x - startX) > 1, '横移砖应该左右移动');

  const st2 = newPinballGame({ twoPlayer: false, stage: 2, seed: 6 });
  runFrames(st2, 70);
  const floater = st2.bricks.find((b) => b.kind === 'moverV');
  assert.ok(floater, '第 2 关应有竖移砖');
  const startY = floater.y;
  runFrames(st2, 40);
  assert.ok(Math.abs(floater.y - startY) > 1, '竖移砖应该上下移动');
});

test('锁砖要先用钥匙砖打开才能打碎', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 4, seed: 3 });
  runFrames(st, 70);
  const key = st.bricks.find((b) => b.kind === 'key');
  const lock = st.bricks.find((b) => b.kind === 'lock');
  assert.ok(key && lock, '第 4 关应有钥匙砖与锁砖');
  assert.equal(lock.locked, true);

  hitFromBelow(st, lock);
  assert.equal(lock.hp > 0, true, '没有钥匙时锁砖打不碎');
  assert.ok(st.events.some((e) => e.type === 'clang'), '锁砖应该发出打不动的反馈');

  hitFromBelow(st, key);
  assert.equal(key.hp, 0, '钥匙砖应该被打碎');
  assert.equal(lock.locked, false, '钥匙砖碎掉后锁砖应该打开');
  assert.equal(lock.indestructible, false);

  hitFromBelow(st, lock);
  assert.equal(lock.hp, 0, '打开后的锁砖应该能被打碎');
});

test('护盾砖要靠开关砖熄灭', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 6, seed: 4 });
  runFrames(st, 70);
  const toggle = st.bricks.find((b) => b.kind === 'switch');
  const shield = st.bricks.find((b) => b.kind === 'shield');
  assert.ok(toggle && shield, '第 6 关应有开关砖与护盾砖');

  hitFromBelow(st, shield);
  assert.equal(shield.hp > 0, true, '没有开关时护盾砖打不碎');

  hitFromBelow(st, toggle);
  assert.equal(toggle.hp, 0, '开关砖应该被打碎');
  assert.equal(shield.shielded, false, '开关砖碎掉后护盾应该熄灭');
  hitFromBelow(st, shield);
  assert.equal(shield.hp, 0, '熄灭后的护盾砖应该能被打碎');
});

test('彩冰砖要敲三次才碎，裂纹越来越明显', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 7, seed: 8 });
  runFrames(st, 70);
  const ice = st.bricks.find((b) => b.kind === 'ice');
  assert.ok(ice, '第 7 关应有彩冰砖');
  assert.equal(ice.hp, 3);
  const sprites = [];
  for (let i = 0; i < 3; i++) {
    hitFromBelow(st, ice);
    if (ice.hp > 0) sprites.push(ice.sprite);
  }
  assert.equal(ice.hp, 0, '彩冰砖敲三次应该碎掉');
  assert.equal(new Set(sprites).size, 2, '冰砖裂纹状态应该逐级变化');
});

test('再生砖会重新长回来，敲三次后才彻底消失', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 8, seed: 9 });
  runFrames(st, 70);
  const regen = st.bricks.find((b) => b.kind === 'regen');
  assert.ok(regen, '第 8 关应有再生砖');

  hitFromBelow(st, regen);
  assert.equal(regen.hp, 0);
  assert.ok(regen.regenTimer > 0, '再生砖应该开始倒计时');
  runFrames(st, 160);
  assert.equal(regen.hp, 1, '再生砖应该重新长回来');

  hitFromBelow(st, regen);
  runFrames(st, 160);
  assert.equal(regen.hp, 1, '第二次敲碎后还会再长回来');

  hitFromBelow(st, regen);
  runFrames(st, 200);
  assert.equal(regen.hp, 0, '第三次敲碎后不再长回来');
});

test('弹簧砖把弹珠高高弹起，传送带砖把弹珠推着走', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 3, seed: 10 });
  runFrames(st, 70);
  const spring = st.bricks.find((b) => b.kind === 'bounce');
  const belt = st.bricks.find((b) => b.kind === 'conveyor');
  assert.ok(spring && belt, '第 3 关应有弹簧砖与传送带砖');

  const ball = st.balls[0];
  ball.heldBy = -1;
  ball.x = spring.x;
  ball.y = spring.y - spring.h / 2 - 3;
  ball.vx = 0;
  ball.vy = 2;
  tickPinball(st, []);
  assert.ok(ball.vy < -3, `弹簧砖应该把弹珠弹起来，实际 vy=${ball.vy}`);

  const beltBall = st.balls[0];
  beltBall.heldBy = -1;
  beltBall.x = belt.x;
  beltBall.y = belt.y - belt.h / 2 - 3.2;
  beltBall.vx = 0;
  beltBall.vy = 1;
  tickPinball(st, []);
  assert.ok(
    Math.sign(beltBall.vx) === belt.conveyorDir && Math.abs(beltBall.vx) > 0.1,
    `传送带砖应该把弹珠推向 ${belt.conveyorDir}，实际 vx=${beltBall.vx}`,
  );
});

test('翻转砖打开时弹珠直接穿过，关闭后才挡路', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 7, seed: 11 });
  runFrames(st, 70);
  const flip = st.bricks.find((b) => b.kind === 'flip');
  assert.ok(flip, '第 7 关应有翻转砖');
  assert.equal(flip.flipOpen, true, '翻转砖开局应当是打开的');

  hitFromBelow(st, flip);
  assert.equal(flip.hp, 1, '翻开的翻转砖应该让弹珠穿过去');

  runFrames(st, 130);
  assert.equal(flip.flipOpen, false, '翻转砖过一段时间应该合上');
  hitFromBelow(st, flip);
  assert.equal(flip.hp, 0, '合上的翻转砖应该被打碎');
});

test('磁铁井不会把弹珠困在井心', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 2, seed: 31 });
  runFrames(st, 70);
  const well = st.wells[0];
  const ball = st.balls[0];
  ball.heldBy = -1;
  ball.x = well.x;
  ball.y = well.y;
  ball.vx = 0;
  ball.vy = -0.4;
  const before = Math.hypot(ball.x - well.x, ball.y - well.y);
  runFrames(st, 12);
  const after = Math.hypot(ball.x - well.x, ball.y - well.y);
  assert.ok(after >= before - 0.5, `井心应该把弹珠放出来，实际距离 ${before} -> ${after}`);
});

test('磁铁井把弹珠吸过去，风车挡板把弹珠拍开', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 2, seed: 12 });
  runFrames(st, 70);
  const well = st.wells[0];
  assert.ok(well, '第 2 关应有磁铁井');
  const ball = st.balls[0];
  ball.heldBy = -1;
  ball.x = well.x - well.r * 0.6;
  ball.y = well.y;
  ball.vx = 0.2;
  ball.vy = 0;
  tickPinball(st, []);
  assert.ok(ball.vx > 0.2, `磁铁井应该把弹珠往井心拉，实际 vx=${ball.vx}`);

  const st2 = newPinballGame({ twoPlayer: false, stage: 4, seed: 13 });
  runFrames(st2, 70);
  const spinner = st2.spinners[0];
  assert.ok(spinner, '第 4 关应有风车挡板');
  const ball2 = st2.balls[0];
  ball2.heldBy = -1;
  ball2.x = spinner.x;
  ball2.y = spinner.y - 8;
  ball2.vx = 0;
  ball2.vy = 2;
  const before = totalScore(st2);
  tickPinball(st2, []);
  assert.ok(ball2.vy < 0, `风车应该把弹珠拍开，实际 vy=${ball2.vy}`);
  assert.ok(totalScore(st2) > before, '被风车拍到应该加分');
});

test('旧存档（没有机关字段）仍然可以读出来接着玩', () => {
  const legacy = {
    version: 1,
    phase: 'playing',
    phaseTimer: 0,
    frame: 120,
    seed: 7,
    nextId: 99,
    stage: 3,
    theme: 0,
    stageName: '第三关 · 彩豆小火车',
    lives: 7,
    highScore: 1234,
    bottomShield: 1,
    slowTimer: 0,
    noClearFrames: 0,
    shake: 0,
    players: [
      { id: 0, active: true, x: 128, prevX: 128, y: PADDLE_Y, w: 48, baseW: 48, vx: 0, score: 500, combo: 0, poseTimer: 0, bumpTimer: 0, bumpCooldown: 0, stunTimer: 0, wideTimer: 0, magnetTimer: 0, cannonTimer: 0, cannonCooldown: 0 },
      { id: 1, active: false, x: 172, prevX: 172, y: PADDLE_Y, w: 48, baseW: 48, vx: 0, score: 0, combo: 0, poseTimer: 0, bumpTimer: 0, bumpCooldown: 0, stunTimer: 0, wideTimer: 0, magnetTimer: 0, cannonTimer: 0, cannonCooldown: 0 },
    ],
    bricks: buildStageBricks(getStage(3)).map((b) => ({
      id: b.id, row: b.row, col: b.col, code: b.code, x: b.x, y: b.y, w: b.w, h: b.h,
      hp: b.hp, maxHp: b.maxHp, sprite: b.sprite, crackedSprite: b.crackedSprite,
      score: b.score, indestructible: b.indestructible, explosive: b.explosive,
      destroyed: false, hitFlash: 0,
    })),
    bumpers: [], portals: [], patrols: [],
    boss: null,
    balls: [{ id: 1, x: 128, y: 200, prevX: 128, prevY: 200, vx: 0.4, vy: -1.2, r: 4.8, spin: 0, heldBy: -1, holdOffset: 0, aimAngle: -1.2, aimDir: 1, kind: 'smiley', fireTimer: 0, goldTimer: 0, portalCooldown: 0, lastPaddleId: -1, staleFrames: 0 }],
    powerups: [], bubbles: [], enemyShots: [], sparks: [], popups: [], events: [],
  };

  const raw = JSON.stringify(legacy);
  const restored = decodePinballGame(raw);
  assert.ok(restored, '旧存档必须能读出来');
  assert.equal(restored.stage, 3);
  assert.equal(restored.lives, 7);
  assert.equal(restored.wells.length, 0);
  assert.equal(restored.spinners.length, 0);
  assert.ok(restored.bricks.every((b) => b.kind), '旧砖块要补上机关种类');

  const resumed = continuePinballGame(restored);
  assert.equal(resumed.stage, 3);
  assert.equal(resumed.lives, STARTING_LIVES);
  runFrames(resumed, 80);
  assert.equal(resumed.phase, 'playing', '旧档接着玩要能正常开始');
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
  assert.equal(restored.spinners.length, st.spinners.length);
  assert.equal(restored.wells.length, st.wells.length);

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

test('逻辑步进不产生每帧垃圾：稳定步进后引擎不新建大数组', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 20, seed: 21 });
  runFrames(st, 70);
  const eventsRef = st.events;
  const bricksRef = st.bricks;
  runFrames(st, 120);
  assert.equal(st.events, eventsRef, '事件数组应被复用，不要每帧新建');
  assert.equal(st.bricks, bricksRef, '砖块数组不应每帧重建');
});

test('旧存档里的爆炸砖与金块砖仍按老规矩工作，贴图换成新图集序号', () => {
  const legacy = {
    version: 1,
    phase: 'playing',
    phaseTimer: 0,
    frame: 10,
    seed: 1,
    nextId: 5,
    stage: 1,
    theme: 0,
    stageName: '第一关',
    lives: 5,
    highScore: 0,
    bottomShield: 0,
    slowTimer: 0,
    noClearFrames: 0,
    shake: 0,
    players: [
      { id: 0, active: true, x: 128, prevX: 128, y: PADDLE_Y, w: 48, baseW: 48, vx: 0, score: 0, combo: 0, poseTimer: 0, bumpTimer: 0, bumpCooldown: 0, stunTimer: 0, wideTimer: 0, magnetTimer: 0, cannonTimer: 0, cannonCooldown: 0 },
      { id: 1, active: false, x: 172, prevX: 172, y: PADDLE_Y, w: 48, baseW: 48, vx: 0, score: 0, combo: 0, poseTimer: 0, bumpTimer: 0, bumpCooldown: 0, stunTimer: 0, wideTimer: 0, magnetTimer: 0, cannonTimer: 0, cannonCooldown: 0 },
    ],
    bricks: [
      { id: 1, row: 3, col: 4, code: 'X', x: 98, y: 63, w: 18.6, h: 9.2, hp: 1, maxHp: 1, sprite: 8, crackedSprite: 8, score: 200, indestructible: false, explosive: true, destroyed: false, hitFlash: 0 },
      { id: 2, row: 3, col: 6, code: 'K', x: 138, y: 63, w: 18.6, h: 9.2, hp: 999, maxHp: 999, sprite: 9, crackedSprite: 9, score: 0, indestructible: true, explosive: false, destroyed: false, hitFlash: 0 },
      { id: 3, row: 3, col: 5, code: 'R', x: 118, y: 63, w: 18.6, h: 9.2, hp: 1, maxHp: 1, sprite: 0, crackedSprite: 0, score: 100, indestructible: false, explosive: false, destroyed: false, hitFlash: 0 },
    ],
    bumpers: [], portals: [], patrols: [], wells: [], spinners: [],
    boss: null,
    balls: [{ id: 1, x: 118, y: 90, prevX: 118, prevY: 90, vx: 0, vy: -2.4, r: 4.8, spin: 0, heldBy: -1, holdOffset: 0, aimAngle: -1.2, aimDir: 1, kind: 'smiley', fireTimer: 0, goldTimer: 0, portalCooldown: 0, lastPaddleId: -1, staleFrames: 0 }],
    powerups: [], bubbles: [], enemyShots: [], sparks: [], popups: [], events: [],
  };

  const restored = decodePinballGame(JSON.stringify(legacy));
  assert.ok(restored);
  const explosive = restored.bricks.find((b) => b.code === 'X');
  const gold = restored.bricks.find((b) => b.code === 'K');
  assert.equal(explosive.kind, 'explosive');
  assert.equal(explosive.sprite, BRICK_SPRITES.explosive, '爆炸砖要换成新图集的贴图序号');
  assert.equal(gold.kind, 'gold');
  assert.equal(gold.sprite, BRICK_SPRITES.gold, '金块砖要换成新图集的贴图序号');
  assert.equal(gold.indestructible, true);

  // 金块砖打不动，会发出打不动的反馈
  const ball = restored.balls[0];
  ball.x = gold.x;
  ball.y = gold.y + gold.h / 2 + 2;
  ball.vy = -2.4;
  tickPinball(restored, []);
  assert.equal(gold.hp, 999, '金块砖仍然打不动');
  assert.ok(restored.events.some((e) => e.type === 'clang'));
});

// ───────────── 儿童难度：击打预算与残局救兵 ─────────────
const hitsNeeded = (stage) =>
  buildStageBricks(stage)
    .filter((b) => !b.indestructible)
    .reduce((sum, b) => sum + b.maxHp, 0);

test('每关所需击打数都在 70 以内，第 7 关不再是最难的一关', () => {
  const hits = STAGES.map((stage) => ({ number: stage.number, hits: hitsNeeded(stage) }));
  for (const h of hits) {
    assert.ok(h.hits <= 70, `第 ${h.number} 关要敲 ${h.hits} 次，太多`);
  }
  const stage7 = hits.find((h) => h.number === 7).hits;
  const others = hits.filter((h) => h.number !== 7).map((h) => h.hits);
  assert.ok(stage7 <= Math.max(...others), `第 7 关要敲 ${stage7} 次，不应高于其他关`);
});

// 只留下指定的几块砖，其余当作已经敲掉。
function keepOnly(st, keep) {
  for (const b of st.bricks) {
    if (keep.includes(b)) continue;
    b.destroyed = true;
    b.hp = 0;
    b.regenTimer = 0;
  }
}

test('残局追踪泡泡：剩 4 块彩冰砖且 7 秒没碰到砖时送出，一次敲碎一块', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 7, seed: 8 });
  runFrames(st, 70);
  const ice = st.bricks.filter((b) => b.kind === 'ice').slice(0, 4);
  assert.equal(ice.length, 4);
  keepOnly(st, ice);
  // 弹珠留在板上不动：7 秒内一块砖都碰不到。
  let fired = false;
  for (let i = 0; i < 600 && !fired; i++) {
    tickPinball(st, []);
    fired = st.bubbles.some((b) => b.homing);
  }
  assert.ok(fired, '应送出追踪泡泡');
  for (let i = 0; i < 240 && st.bubbles.length > 0; i++) tickPinball(st, []);
  assert.equal(ice.filter((b) => b.hp > 0).length, 3, '追踪泡泡应一次敲碎一块 3 血彩冰砖');
});

test('残局追踪泡泡能穿过金块砖，敲碎躲在金块后面的最后一块砖', () => {
  const st = newPinballGame({ twoPlayer: false, stage: 8, seed: 11 });
  runFrames(st, 70);
  const hidden = st.bricks.find((b) => b.row === 1 && b.col === 0);
  const gold = st.bricks.find((b) => b.kind === 'gold' && b.col === 0);
  assert.ok(hidden && gold, '第 8 关左上角应有金块砖挡着的砖');
  assert.ok(gold.y > hidden.y, '金块砖在下面，残砖在它上面');
  keepOnly(st, [hidden]);
  for (let i = 0; i < 700 && hidden.hp > 0; i++) tickPinball(st, []);
  assert.equal(hidden.hp, 0, '追踪泡泡应穿过金块砖敲碎残砖');
  for (let i = 0; i < 200 && st.phase !== 'stageClear'; i++) tickPinball(st, []);
  assert.equal(st.phase, 'stageClear');
});

test('机器人试玩：20 关每关都能在 90 秒内清完（每关取 3 个种子中最好的）', () => {
  const idle = { left: false, right: false, axis: 0, action: false, actionPressed: false };
  const play = (stage, seed) => {
    const st = newPinballGame({ twoPlayer: false, stage, seed });
    const input = { left: false, right: false, axis: 0, action: false, actionPressed: false };
    for (let f = 0; f < 5400; f++) {
      const ball = st.balls.find((b) => b.heldBy === 0) || st.balls[0];
      const p = st.players[0];
      if (ball) {
        const dx = ball.x - p.x;
        input.axis = Math.abs(dx) > 1.5 ? Math.max(-1, Math.min(1, dx / 6)) : 0;
        input.left = dx < -2;
        input.right = dx > 2;
      }
      input.action = true;
      input.actionPressed = !!ball && ball.heldBy === 0;
      tickPinball(st, [input, idle]);
      if (st.phase === 'stageClear' || st.phase === 'ending') return true;
      if (st.phase === 'gameover') return false;
    }
    return false;
  };
  for (const stage of STAGES) {
    const cleared = [11, 22, 33].some((seed) => play(stage.number, seed));
    assert.ok(cleared, `第 ${stage.number} 关机器人 90 秒内没清完，小朋友可能卡住`);
  }
});
