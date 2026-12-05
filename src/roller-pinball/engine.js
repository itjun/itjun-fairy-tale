// 《滚滚弹珠城》纯逻辑 60Hz 物理与状态机引擎
// 支持 1P 单人 / 2P 双人同屏合作、双人合击、子步进连续防穿墙碰撞、弹珠保险杠、传送门、8 种道具、巡逻小怪、
// 4 大 BOSS 与完整存档；并新增 11 种彩笔机关：横移砖 / 竖移砖 / 锁砖与钥匙砖 / 护盾砖与开关砖 /
// 彩冰砖 / 再生砖 / 弹簧砖 / 传送带砖 / 翻转砖 / 磁铁井 / 风车挡板。

import {
  BRICK_CATALOG,
  BRICK_SPRITES,
  BRICK_STEP_X,
  BRICK_STEP_Y,
  STAGES,
  WALL_LEFT,
  WALL_RIGHT,
  WALL_TOP,
  WORLD_H,
  WORLD_W,
  buildStageBricks,
  getStage,
} from './stages.js';

export const SAVE_KEY = 'garden-roller-pinball-v1';
export const RECORD_KEY = 'garden-roller-pinball-record-v1';
export const FIXED_DT = 1 / 60;
export const STARTING_LIVES = 10;

export const PADDLE_Y = 216;
export const PADDLE_H = 8;
export const PADDLE_W_SOLO = 48;
export const PADDLE_W_COOP = 36;
export const PADDLE_SPEED = 3.35;

export const BALL_R = 4.8;
export const BALL_BASE_SPEED = 2.48;
export const BALL_SLOW_SPEED = 1.78;
export const BALL_MAX_SPEED = 3.55;
export const SHIELD_Y = 232;

export const POWERUP_TYPES = Object.freeze([
  { id: 'M', sprite: 0, name: '多球分身' },
  { id: 'E', sprite: 1, name: '宽弹板' },
  { id: 'F', sprite: 2, name: '火焰穿透' },
  { id: 'G', sprite: 3, name: '磁力粘球' },
  { id: 'L', sprite: 4, name: '泡泡炮' },
  { id: 'S', sprite: 5, name: '缓速糖浆' },
  { id: 'B', sprite: 6, name: '底线护盾' },
  { id: '1UP', sprite: 7, name: '加一条命' },
]);

const POWERUP_WEIGHTS = [
  ['M', 22],
  ['E', 18],
  ['B', 16],
  ['L', 15],
  ['F', 12],
  ['G', 10],
  ['S', 8],
  ['1UP', 5],
];

export const EMPTY_INPUT = Object.freeze({ left: false, right: false, axis: 0, action: false, actionPressed: false });

const MAX_SPARKS = 90;
const MAX_POPUPS = 24;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function nextRand(state) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

function pickPowerupType(state) {
  const total = POWERUP_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let r = nextRand(state) * total;
  for (const [id, w] of POWERUP_WEIGHTS) {
    r -= w;
    if (r <= 0) return id;
  }
  return 'M';
}

function createPlayer(id, active, twoPlayer) {
  const baseW = twoPlayer ? PADDLE_W_COOP : PADDLE_W_SOLO;
  const x = twoPlayer ? (id === 0 ? 84 : 172) : WORLD_W / 2;
  return {
    id,
    active,
    x,
    prevX: x,
    y: PADDLE_Y,
    w: baseW,
    baseW,
    vx: 0,
    score: 0,
    combo: 0,
    poseTimer: 0,
    bumpTimer: 0,
    bumpCooldown: 0,
    stunTimer: 0,
    wideTimer: 0,
    magnetTimer: 0,
    cannonTimer: 0,
    cannonCooldown: 0,
  };
}

function createHeldBall(state, ownerId = 0, offset = 0) {
  const p = state.players[ownerId] || state.players[0];
  return {
    id: state.nextId++,
    x: p.x + offset,
    y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 0.5,
    prevX: p.x + offset,
    prevY: PADDLE_Y - PADDLE_H / 2 - BALL_R - 0.5,
    vx: 0,
    vy: 0,
    r: BALL_R,
    spin: 0,
    heldBy: ownerId,
    holdOffset: offset,
    aimAngle: -Math.PI / 2 + 0.34,
    aimDir: 1,
    kind: ownerId === 0 ? 'smiley' : 'blue',
    fireTimer: 0,
    goldTimer: 0,
    portalCooldown: 0,
    lastPaddleId: -1,
    staleFrames: 0,
  };
}

function buildStageState(state, stageNumber) {
  const spec = getStage(stageNumber);
  state.stage = spec.number;
  state.theme = spec.theme;
  state.stageName = spec.name;
  state.stageShape = spec.shape || '';
  state.stageTip = spec.tip || '';
  state.bricks = buildStageBricks(spec);
  state.bumpers = spec.bumpers.map((b, i) => ({ id: i + 1, x: b.x, y: b.y, r: b.r, flash: 0 }));
  state.portals = spec.portals.map((p, i) => ({
    id: i + 1,
    a: { x: p.a.x, y: p.a.y },
    b: { x: p.b.x, y: p.b.y },
    r: p.r,
    pulse: 0,
  }));
  state.patrols = spec.patrols.map((m, i) => ({
    id: i + 1,
    x: m.x,
    prevX: m.x,
    y: m.y,
    prevY: m.y,
    vx: m.vx,
    minX: m.minX,
    maxX: m.maxX,
    r: 8.5,
    alive: true,
    respawnTimer: 0,
  }));
  state.wells = (spec.wells || []).map((w, i) => ({
    id: i + 1,
    x: w.x,
    y: w.y,
    r: w.r,
    strength: w.strength ?? 0.05,
    pulse: 0,
  }));
  state.spinners = (spec.spinners || []).map((s, i) => ({
    id: i + 1,
    x: s.x,
    y: s.y,
    len: s.len,
    speed: s.speed ?? 0.03,
    push: s.push ?? 1.5,
    angle: 0,
    prevAngle: 0,
    flash: 0,
  }));
  state.boss = spec.boss
    ? {
        ...spec.boss,
        maxHp: spec.boss.hp,
        prevX: spec.boss.x,
        prevY: spec.boss.y,
        vx: spec.boss.speed,
        invuln: 0,
        fireTimer: Math.floor(spec.boss.fireRate * 0.7),
        telegraph: 0,
        phaseAngle: 0,
      }
    : null;
  state.powerups = [];
  state.bubbles = [];
  state.enemyShots = [];
  state.sparks = [];
  state.popups = [];
  state.slowTimer = 0;
  state.noClearFrames = 0;
  state.shake = 0;

  const twoPlayer = state.players[1].active;
  for (const p of state.players) {
    p.baseW = twoPlayer ? PADDLE_W_COOP : PADDLE_W_SOLO;
    p.w = p.baseW;
    p.wideTimer = 0;
    p.magnetTimer = 0;
    p.cannonTimer = 0;
    p.stunTimer = 0;
    p.bumpTimer = 0;
    p.bumpCooldown = 0;
    p.combo = 0;
    p.x = twoPlayer ? (p.id === 0 ? 84 : 172) : WORLD_W / 2;
    p.prevX = p.x;
  }

  state.balls = [createHeldBall(state, 0, 0)];
}

export function newPinballGame({ twoPlayer = false, stage = 1, seed = 20261203, highScore = 0 } = {}) {
  const state = {
    version: 1,
    formatVersion: 2, // 2 = 带机关的新存档；旧存档缺这个字段，读入时按砖块字母补齐
    phase: 'stageIntro',
    phaseTimer: 66,
    frame: 0,
    seed: seed >>> 0,
    nextId: 1,
    stage: 1,
    theme: 0,
    stageName: '',
    stageShape: '',
    stageTip: '',
    lives: STARTING_LIVES,
    highScore: Math.max(0, Number(highScore) || 0),
    bottomShield: 1, // 每局开始贴心赠送 1 层底线橡皮筋护盾，帮助小朋友轻松上手
    slowTimer: 0,
    noClearFrames: 0,
    shake: 0,
    players: [createPlayer(0, true, twoPlayer), createPlayer(1, twoPlayer, twoPlayer)],
    bricks: [],
    bumpers: [],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [],
    boss: null,
    balls: [],
    powerups: [],
    bubbles: [],
    enemyShots: [],
    sparks: [],
    popups: [],
    events: [],
  };
  buildStageState(state, stage);
  return state;
}

export function continuePinballGame(state) {
  const next = decodePinballGame(encodePinballGame(state));
  if (!next) return newPinballGame();
  next.lives = STARTING_LIVES;
  next.bottomShield = Math.max(1, next.bottomShield);
  next.phase = 'stageIntro';
  next.phaseTimer = 54;
  next.enemyShots = [];
  next.balls = [createHeldBall(next, 0, 0)];
  next.events.length = 0;
  next.events.push({ type: 'continue' });
  return next;
}

export function joinSecondPlayer(state) {
  if (!state || state.players[1]?.active) return false;
  state.players[1].active = true;
  for (const p of state.players) {
    p.baseW = PADDLE_W_COOP;
    p.w = p.wideTimer > 0 ? Math.round(PADDLE_W_COOP * 1.32) : PADDLE_W_COOP;
  }
  state.players[0].x = clamp(state.players[0].x, WALL_LEFT + state.players[0].w / 2, WORLD_W * 0.48);
  state.players[1].x = clamp(
    Math.max(WORLD_W * 0.65, state.players[0].x + state.players[0].w + 10),
    WALL_LEFT + state.players[1].w / 2,
    WALL_RIGHT - state.players[1].w / 2,
  );
  state.players[1].prevX = state.players[1].x;
  state.events.push({ type: 'join2p' });
  addPopup(state, state.players[1].x, PADDLE_Y - 18, '2P 加入！', '#ff8fc0');
  return true;
}

export function totalScore(state) {
  return (state.players[0]?.score || 0) + (state.players[1]?.score || 0);
}

function addScore(state, playerIndex, points, x, y, label = null) {
  const p = state.players[playerIndex] || state.players[0];
  p.score += points;
  const total = totalScore(state);
  if (total > state.highScore) state.highScore = total;
  if (x != null && y != null) {
    addPopup(state, x, y, label || `+${points}`, playerIndex === 1 ? '#ff99cc' : '#ffe478');
  }
}

function addPopup(state, x, y, text, color = '#fff5b8') {
  if (state.popups.length > MAX_POPUPS) state.popups.shift();
  state.popups.push({ id: state.nextId++, x, y, text, color, life: 42, maxLife: 42 });
}

function addSparks(state, x, y, color, count = 6) {
  for (let i = 0; i < count; i++) {
    if (state.sparks.length > MAX_SPARKS) state.sparks.shift();
    const a = nextRand(state) * Math.PI * 2;
    const sp = 0.7 + nextRand(state) * 2.1;
    state.sparks.push({
      id: state.nextId++,
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: 1.6 + nextRand(state) * 1.8,
      color,
      life: 16 + Math.floor(nextRand(state) * 14),
      maxLife: 30,
    });
  }
}

function launchBall(state, ball) {
  const speed = state.slowTimer > 0 ? BALL_SLOW_SPEED : BALL_BASE_SPEED;
  const angle = clamp(ball.aimAngle, -Math.PI * 0.82, -Math.PI * 0.18);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.heldBy = -1;
  ball.staleFrames = 0;
  state.events.push({ type: 'launch', x: ball.x, y: ball.y });
}

function normalizeBallSpeed(state, ball, factor = 1) {
  const targetMin = state.slowTimer > 0 ? BALL_SLOW_SPEED : BALL_BASE_SPEED;
  const targetMax = state.slowTimer > 0 ? BALL_BASE_SPEED * 0.92 : BALL_MAX_SPEED;
  let sp = Math.hypot(ball.vx, ball.vy) * factor;
  if (sp < 0.001) {
    ball.vx = 0.6;
    ball.vy = -targetMin;
    return;
  }
  sp = clamp(sp, targetMin, targetMax);
  // 防止纯水平死循环：确保 |vy| 至少占总速度的 24%
  let ux = ball.vx / Math.hypot(ball.vx, ball.vy);
  let uy = ball.vy / Math.hypot(ball.vx, ball.vy);
  if (Math.abs(uy) < 0.24) {
    const signY = uy === 0 ? -1 : Math.sign(uy);
    uy = signY * 0.28;
    ux = Math.sign(ux || 1) * Math.sqrt(1 - uy * uy);
  }
  ball.vx = ux * sp;
  ball.vy = uy * sp;
}

function maybeDropPowerup(state, x, y, chance = 0.24) {
  if (state.powerups.length >= 4) return;
  if (nextRand(state) > chance) return;
  const type = pickPowerupType(state);
  const spec = POWERUP_TYPES.find((item) => item.id === type) || POWERUP_TYPES[0];
  state.powerups.push({
    id: state.nextId++,
    type: spec.id,
    sprite: spec.sprite,
    name: spec.name,
    x: clamp(x, WALL_LEFT + 12, WALL_RIGHT - 12),
    y,
    prevX: clamp(x, WALL_LEFT + 12, WALL_RIGHT - 12),
    prevY: y,
    vy: 0.92,
    w: 16,
    h: 9,
  });
}

// 锁砖与护盾砖：先被钥匙/开关解开，之后才可破坏
function unlockLocks(state, x, y) {
  let opened = 0;
  for (const brick of state.bricks) {
    if (brick.kind === 'lock' && brick.locked) {
      brick.locked = false;
      brick.indestructible = false;
      brick.hp = 1;
      brick.maxHp = 1;
      brick.sprite = BRICK_SPRITES.lockOpen;
      opened++;
    }
  }
  if (opened > 0) {
    addPopup(state, x, y - 10, '锁打开啦！', '#ffe478');
    state.events.push({ type: 'unlock', x, y });
  }
  return opened;
}

function dropShields(state, x, y) {
  let dropped = 0;
  for (const brick of state.bricks) {
    if (brick.kind === 'shield' && brick.shielded) {
      brick.shielded = false;
      brick.indestructible = false;
      brick.hp = 1;
      brick.maxHp = 1;
      brick.sprite = BRICK_SPRITES.shieldOff;
      dropped++;
    }
  }
  if (dropped > 0) {
    addPopup(state, x, y - 10, '护盾熄灭！', '#8fd6ff');
    state.events.push({ type: 'unshield', x, y });
  }
  return dropped;
}

function destroyBrick(state, brick, ownerIndex, fromExplosion = false) {
  if (brick.destroyed || brick.indestructible) return;
  brick.destroyed = true;
  brick.hp = 0;
  state.noClearFrames = 0;
  const p = state.players[ownerIndex] || state.players[0];
  p.combo = Math.min(12, p.combo + 1);
  const mult = 1 + Math.floor((p.combo - 1) / 3) * 0.5;
  const pts = Math.round(brick.score * mult);
  addScore(state, ownerIndex, pts, brick.x, brick.y, mult > 1 ? `+${pts} ×${mult}` : null);
  addSparks(state, brick.x, brick.y, brick.explosive ? '#ff9944' : '#ffe478', brick.explosive ? 14 : 7);
  state.events.push({ type: brick.explosive ? 'explode' : 'brickBreak', combo: p.combo, x: brick.x, y: brick.y });

  maybeDropPowerup(state, brick.x, brick.y, brick.explosive ? 0.48 : 0.21);

  if (brick.kind === 'key') unlockLocks(state, brick.x, brick.y);
  else if (brick.kind === 'switch') dropShields(state, brick.x, brick.y);
  else if (brick.kind === 'regen') {
    brick.regenCount += 1;
    brick.regenTimer = brick.regenCount < 3 ? 150 : 0;
    if (brick.regenTimer > 0) {
      addPopup(state, brick.x, brick.y - 10, '会长回来！', '#a6e8ff');
    }
  }

  if (brick.explosive && !fromExplosion) {
    state.shake = Math.max(state.shake, 7);
    const radiusX = BRICK_STEP_X * 1.45;
    const radiusY = BRICK_STEP_Y * 1.45;
    for (const other of state.bricks) {
      if (!other.destroyed && other.hp > 0 && !other.indestructible && other.id !== brick.id) {
        if (Math.abs(other.x - brick.x) <= radiusX && Math.abs(other.y - brick.y) <= radiusY) {
          destroyBrick(state, other, ownerIndex, true);
        }
      }
    }
  }
}

function damageBrick(state, brick, dmg, ownerIndex) {
  if (brick.destroyed || brick.hp <= 0) return;
  if (brick.indestructible) {
    brick.hitFlash = 8;
    state.events.push({ type: 'clang', x: brick.x, y: brick.y });
    addSparks(state, brick.x, brick.y, '#fff2b0', 4);
    return;
  }
  brick.hp -= dmg;
  brick.hitFlash = 10;
  if (brick.kind === 'ice') {
    // 彩冰砖三段裂纹，越碎越清楚
    brick.sprite = brick.hp >= 3 ? BRICK_SPRITES.ice : brick.hp === 2 ? BRICK_SPRITES.iceCrack1 : BRICK_SPRITES.iceCrack2;
  } else if (brick.hp < brick.maxHp && brick.crackedSprite != null) {
    // 裂纹砖、滑动砖、弹簧砖都有“受伤后”的样子
    brick.sprite = brick.crackedSprite;
  }
  if (brick.hp <= 0) {
    destroyBrick(state, brick, ownerIndex, false);
  } else {
    state.noClearFrames = 0;
    addScore(state, ownerIndex, 50, brick.x, brick.y);
    addSparks(state, brick.x, brick.y, '#cce4ff', 5);
    state.events.push({ type: 'brickHit', x: brick.x, y: brick.y });
  }
}

function applyPowerup(state, p, item) {
  addScore(state, p.id, 150, item.x, item.y - 6, item.name);
  addSparks(state, item.x, item.y, '#fff5a8', 10);
  state.events.push({ type: 'powerup', id: item.type, x: item.x, y: item.y });

  switch (item.type) {
    case 'M': {
      // 多球分身：以当前主球为基准再分出 2 颗（最多同屏 6 颗）
      const source = state.balls.find((b) => b.heldBy < 0) || state.balls[0];
      if (source && source.heldBy >= 0) launchBall(state, source);
      const base = state.balls[0];
      if (base) {
        const sp = Math.hypot(base.vx, base.vy) || BALL_BASE_SPEED;
        const baseA = Math.atan2(base.vy || -1, base.vx || 0.2);
        for (const delta of [-0.36, 0.36]) {
          if (state.balls.length >= 6) break;
          const nb = {
            ...base,
            id: state.nextId++,
            vx: Math.cos(baseA + delta) * sp,
            vy: Math.sin(baseA + delta) * sp,
            heldBy: -1,
            kind: state.balls.length % 2 === 0 ? 'smiley' : 'blue',
            staleFrames: 0,
          };
          normalizeBallSpeed(state, nb, 1);
          state.balls.push(nb);
        }
      }
      break;
    }
    case 'E': {
      p.wideTimer = 780;
      p.w = Math.round(p.baseW * 1.38);
      break;
    }
    case 'F': {
      for (const b of state.balls) b.fireTimer = 540;
      break;
    }
    case 'G': {
      p.magnetTimer = 660;
      break;
    }
    case 'L': {
      p.cannonTimer = 600;
      p.cannonCooldown = 8;
      break;
    }
    case 'S': {
      state.slowTimer = 540;
      for (const b of state.balls) {
        if (b.heldBy < 0) normalizeBallSpeed(state, b, 0.72);
      }
      break;
    }
    case 'B': {
      state.bottomShield = Math.min(2, state.bottomShield + 1);
      break;
    }
    case '1UP': {
      state.lives = Math.min(30, state.lives + 1);
      break;
    }
  }
}

function damageBoss(state, dmg, ownerIndex, hitX, hitY) {
  const boss = state.boss;
  if (!boss || boss.hp <= 0 || boss.invuln > 0) return false;
  boss.hp = Math.max(0, boss.hp - dmg);
  boss.invuln = 10;
  state.noClearFrames = 0;
  state.shake = Math.max(state.shake, 5);
  addScore(state, ownerIndex, dmg * 200, hitX, hitY);
  addSparks(state, hitX, hitY, '#ff94b8', 12);
  state.events.push({ type: 'bossHit', x: hitX, y: hitY });

  if (boss.hp <= 0) {
    state.shake = 12;
    state.enemyShots = [];
    addScore(state, ownerIndex, 2000, boss.x, boss.y, 'BOSS 击破！');
    addSparks(state, boss.x, boss.y, '#ffe45e', 28);
    state.events.push({ type: 'bossDefeat', x: boss.x, y: boss.y });
  }
  return true;
}

function circleRectCollision(cx, cy, r, rx, ry, rw, rh) {
  const halfW = rw / 2;
  const halfH = rh / 2;
  const closestX = clamp(cx, rx - halfW, rx + halfW);
  const closestY = clamp(cy, ry - halfH, ry + halfH);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq > r * r) return null;
  const overlapX = halfW + r - Math.abs(cx - rx);
  const overlapY = halfH + r - Math.abs(cy - ry);
  return { dx, dy, overlapX, overlapY };
}

// 线段（风车挡板）与圆的碰撞，返回法线与重叠量
function segmentCircleCollision(cx, cy, r, ax, ay, bx, by, halfWidth) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = lenSq > 0 ? ((cx - ax) * abx + (cy - ay) * aby) / lenSq : 0;
  t = clamp(t, 0, 1);
  const px = ax + abx * t;
  const py = ay + aby * t;
  const dx = cx - px;
  const dy = cy - py;
  const d = Math.hypot(dx, dy);
  const minD = r + halfWidth;
  if (d > minD || d < 0.0001) return null;
  return { nx: dx / d, ny: dy / d, overlap: minD - d, t };
}

function updatePlayers(state, inputs) {
  for (const p of state.players) {
    if (!p.active) continue;
    p.prevX = p.x;
    const inp = inputs[p.id] || EMPTY_INPUT;

    if (p.poseTimer > 0) p.poseTimer--;
    if (p.bumpTimer > 0) p.bumpTimer--;
    if (p.bumpCooldown > 0) p.bumpCooldown--;
    if (p.stunTimer > 0) p.stunTimer--;
    if (p.wideTimer > 0) {
      p.wideTimer--;
      if (p.wideTimer === 0) p.w = p.baseW;
    }
    if (p.magnetTimer > 0) p.magnetTimer--;
    if (p.cannonTimer > 0) {
      p.cannonTimer--;
      if (p.cannonCooldown > 0) p.cannonCooldown--;
    }

    const moveAxis = Number.isFinite(inp.axis) && Math.abs(inp.axis) > 0.05
      ? clamp(inp.axis, -1, 1)
      : (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

    const speed = p.stunTimer > 0 ? PADDLE_SPEED * 0.45 : PADDLE_SPEED;
    p.vx = moveAxis * speed;
    p.x = clamp(p.x + p.vx, WALL_LEFT + p.w / 2, WALL_RIGHT - p.w / 2);

    // 动作键：发射粘住的球，或弹簧一顶，或发射泡泡炮
    const triggerAction = inp.actionPressed || inp.action;
    if (inp.actionPressed) {
      const held = state.balls.filter((b) => b.heldBy === p.id);
      if (held.length > 0) {
        for (const b of held) launchBall(state, b);
        p.poseTimer = 14;
      } else if (p.bumpCooldown <= 0 && p.stunTimer <= 0) {
        p.bumpTimer = 11;
        p.bumpCooldown = 22;
        p.poseTimer = 14;
        state.events.push({ type: 'bump', x: p.x, y: p.y });
      }
    }

    if (p.cannonTimer > 0 && p.cannonCooldown <= 0 && triggerAction && p.stunTimer <= 0) {
      p.cannonCooldown = 20;
      p.poseTimer = 10;
      for (const side of [-1, 1]) {
        state.bubbles.push({
          id: state.nextId++,
          owner: p.id,
          x: p.x + side * (p.w * 0.36),
          y: PADDLE_Y - PADDLE_H,
          prevX: p.x + side * (p.w * 0.36),
          prevY: PADDLE_Y - PADDLE_H,
          vx: 0,
          vy: -4.2,
          r: 3.4,
          homing: false,
        });
      }
      state.events.push({ type: 'cannon', x: p.x, y: p.y });
    }
  }

  // 2P 柔和防重叠：两块弹簧板紧挨时优雅错开
  if (state.players[0].active && state.players[1].active) {
    const p1 = state.players[0];
    const p2 = state.players[1];
    const minDist = (p1.w + p2.w) / 2 + 1.5;
    const diff = p2.x - p1.x;
    if (Math.abs(diff) < minDist) {
      const dir = diff === 0 ? 1 : Math.sign(diff);
      const mid = (p1.x + p2.x) / 2;
      p1.x = clamp(mid - (dir * minDist) / 2, WALL_LEFT + p1.w / 2, WALL_RIGHT - p1.w / 2);
      p2.x = clamp(mid + (dir * minDist) / 2, WALL_LEFT + p2.w / 2, WALL_RIGHT - p2.w / 2);
    }
  }
}

function steerStaleBall(state, ball) {
  const target = state.boss && state.boss.hp > 0
    ? { x: state.boss.x, y: state.boss.y }
    : state.bricks.find((b) => b.hp > 0 && !b.indestructible);
  if (!target) return;
  const desired = Math.atan2(target.y - ball.y, target.x - ball.x);
  const speed = Math.hypot(ball.vx, ball.vy) || BALL_BASE_SPEED;
  ball.vx = Math.cos(desired) * speed;
  ball.vy = Math.sin(desired) * speed;
  normalizeBallSpeed(state, ball, 1);
  ball.staleFrames = 0;
}

function stepSingleBall(state, ball) {
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  if (ball.fireTimer > 0) ball.fireTimer--;
  if (ball.goldTimer > 0) ball.goldTimer--;
  if (ball.portalCooldown > 0) ball.portalCooldown--;

  if (ball.heldBy >= 0) {
    const owner = state.players[ball.heldBy] || state.players[0];
    ball.x = clamp(owner.x + ball.holdOffset, WALL_LEFT + ball.r, WALL_RIGHT - ball.r);
    ball.y = PADDLE_Y - PADDLE_H / 2 - ball.r - 0.5;
    // 瞄准虚线左右温和摆动
    ball.aimAngle += ball.aimDir * 0.022;
    if (ball.aimAngle > -Math.PI * 0.28) {
      ball.aimAngle = -Math.PI * 0.28;
      ball.aimDir = -1;
    } else if (ball.aimAngle < -Math.PI * 0.72) {
      ball.aimAngle = -Math.PI * 0.72;
      ball.aimDir = 1;
    }
    return true;
  }

  ball.spin += (ball.vx >= 0 ? 1 : -1) * 0.16;
  ball.staleFrames++;
  if (ball.staleFrames > 360) {
    steerStaleBall(state, ball);
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  const substeps = Math.max(2, Math.ceil(speed / 1.75));
  const stepVx = ball.vx / substeps;
  const stepVy = ball.vy / substeps;
  const ownerIndex = ball.lastPaddleId >= 0 ? ball.lastPaddleId : 0;

  for (let s = 0; s < substeps; s++) {
    ball.x += stepVx;
    ball.y += stepVy;

    // 0. 磁铁井：外圈把弹珠往井心轻轻吸，井心再把它放出来，不会把小球困住
    for (const well of state.wells) {
      const dx = well.x - ball.x;
      const dy = well.y - ball.y;
      const d = Math.hypot(dx, dy);
      if (d < well.r && d > 0.001) {
        const core = well.r * 0.45;
        const factor = d < core ? -0.55 : 1 - d / well.r;
        const pull = well.strength * factor;
        ball.vx += (dx / d) * pull;
        ball.vy += (dy / d) * pull;
        normalizeBallSpeed(state, ball, 1);
      }
    }

    // 1. 墙体反弹
    if (ball.x - ball.r < WALL_LEFT) {
      ball.x = WALL_LEFT + ball.r;
      ball.vx = Math.abs(ball.vx);
      normalizeBallSpeed(state, ball, 1);
      state.events.push({ type: 'wall', x: ball.x, y: ball.y });
      break;
    }
    if (ball.x + ball.r > WALL_RIGHT) {
      ball.x = WALL_RIGHT - ball.r;
      ball.vx = -Math.abs(ball.vx);
      normalizeBallSpeed(state, ball, 1);
      state.events.push({ type: 'wall', x: ball.x, y: ball.y });
      break;
    }
    if (ball.y - ball.r < WALL_TOP) {
      ball.y = WALL_TOP + ball.r;
      ball.vy = Math.abs(ball.vy);
      normalizeBallSpeed(state, ball, 1);
      state.events.push({ type: 'wall', x: ball.x, y: ball.y });
      break;
    }

    // 2. 底线橡皮筋护盾
    if (state.bottomShield > 0 && ball.vy > 0 && ball.y + ball.r >= SHIELD_Y) {
      ball.y = SHIELD_Y - ball.r;
      ball.vy = -Math.abs(ball.vy);
      state.bottomShield--;
      normalizeBallSpeed(state, ball, 1.02);
      addSparks(state, ball.x, SHIELD_Y, '#ff8fc0', 10);
      addPopup(state, ball.x, SHIELD_Y - 12, '护盾弹回！', '#ffb8d8');
      state.events.push({ type: 'shieldBounce', x: ball.x, y: SHIELD_Y });
      break;
    }

    // 3. 弹簧板碰撞（支持 1P/2P）
    if (ball.vy > 0) {
      let hitPaddle = null;
      for (const p of state.players) {
        if (!p.active) continue;
        const padY = p.bumpTimer > 0 ? PADDLE_Y - 3 : PADDLE_Y;
        const hit = circleRectCollision(ball.x, ball.y, ball.r, p.x, padY, p.w + 2, PADDLE_H + 2);
        if (hit) {
          hitPaddle = p;
          break;
        }
      }
      if (hitPaddle) {
        hitPaddle.combo = 0;
        hitPaddle.poseTimer = 14;
        const rel = clamp((ball.x - hitPaddle.x) / (hitPaddle.w / 2), -1, 1);
        const outAngle = -Math.PI / 2 + rel * 1.06;

        // 2P 双人交替接球触发金色合击弹珠！
        if (state.players[1].active && ball.lastPaddleId >= 0 && ball.lastPaddleId !== hitPaddle.id) {
          ball.goldTimer = 260;
          addScore(state, hitPaddle.id, 200, ball.x, PADDLE_Y - 16, '双人合击！');
          addSparks(state, ball.x, PADDLE_Y - 6, '#ffe266', 14);
          state.events.push({ type: 'coopCombo', x: ball.x, y: PADDLE_Y });
        }
        ball.lastPaddleId = hitPaddle.id;

        if (hitPaddle.magnetTimer > 0 && hitPaddle.bumpTimer <= 0) {
          ball.heldBy = hitPaddle.id;
          ball.holdOffset = clamp(ball.x - hitPaddle.x, -hitPaddle.w * 0.36, hitPaddle.w * 0.36);
          ball.aimAngle = outAngle;
          ball.vx = 0;
          ball.vy = 0;
          state.events.push({ type: 'catch', x: ball.x, y: PADDLE_Y });
          break;
        }

        const boost = hitPaddle.bumpTimer > 0 ? 1.12 : 1.01;
        const nextSpeed = Math.hypot(ball.vx, ball.vy) * boost;
        ball.x = clamp(ball.x, WALL_LEFT + ball.r, WALL_RIGHT - ball.r);
        ball.y = (hitPaddle.bumpTimer > 0 ? PADDLE_Y - 3 : PADDLE_Y) - PADDLE_H / 2 - ball.r - 0.3;
        ball.vx = Math.cos(outAngle) * nextSpeed;
        ball.vy = Math.sin(outAngle) * nextSpeed;
        normalizeBallSpeed(state, ball, 1);
        if (hitPaddle.bumpTimer > 0) {
          addSparks(state, ball.x, PADDLE_Y - 4, '#70e1ff', 10);
          state.events.push({ type: 'powerBounce', x: ball.x, y: PADDLE_Y });
        } else {
          state.events.push({ type: 'paddle', x: ball.x, y: PADDLE_Y });
        }
        break;
      }
    }

    // 4. 圆形弹珠保险杠
    let hitBumper = false;
    for (const bumper of state.bumpers) {
      const dx = ball.x - bumper.x;
      const dy = ball.y - bumper.y;
      const minD = ball.r + bumper.r;
      const dSq = dx * dx + dy * dy;
      if (dSq <= minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const ny = dy / d;
        ball.x = bumper.x + nx * (minD + 0.5);
        ball.y = bumper.y + ny * (minD + 0.5);
        const sp = Math.hypot(ball.vx, ball.vy) * 1.08;
        ball.vx = nx * sp;
        ball.vy = ny * sp;
        normalizeBallSpeed(state, ball, 1);
        bumper.flash = 16;
        ball.staleFrames = Math.max(0, ball.staleFrames - 40);
        addScore(state, ownerIndex, 150, bumper.x, bumper.y - 10, '叮咚 +150');
        addSparks(state, bumper.x + nx * bumper.r, bumper.y + ny * bumper.r, '#ffe45e', 9);
        state.events.push({ type: 'bumper', x: bumper.x, y: bumper.y });
        hitBumper = true;
        break;
      }
    }
    if (hitBumper) break;

    // 5. 旋转风车挡板：把弹珠拍开
    let hitSpinner = false;
    for (const spinner of state.spinners) {
      const half = spinner.len / 2;
      const cos = Math.cos(spinner.angle);
      const sin = Math.sin(spinner.angle);
      const hit = segmentCircleCollision(
        ball.x, ball.y, ball.r,
        spinner.x - cos * half, spinner.y - sin * half,
        spinner.x + cos * half, spinner.y + sin * half,
        2.6,
      );
      if (!hit) continue;
      ball.x += hit.nx * (hit.overlap + 0.4);
      ball.y += hit.ny * (hit.overlap + 0.4);
      const dot = ball.vx * hit.nx + ball.vy * hit.ny;
      ball.vx -= 2 * dot * hit.nx;
      ball.vy -= 2 * dot * hit.ny;
      ball.vx += -hit.ny * spinner.push;
      ball.vy += hit.nx * spinner.push;
      normalizeBallSpeed(state, ball, 1);
      spinner.flash = 14;
      ball.staleFrames = 0;
      addScore(state, ownerIndex, 120, ball.x, ball.y, '风车 +120');
      addSparks(state, ball.x, ball.y, '#a8f0d0', 8);
      state.events.push({ type: 'spinner', x: ball.x, y: ball.y });
      hitSpinner = true;
      break;
    }
    if (hitSpinner) break;

    // 6. 彩色传送门
    if (ball.portalCooldown <= 0) {
      let teleported = false;
      for (const portal of state.portals) {
        for (let side = 0; side < 2 && !teleported; side++) {
          const entry = side === 0 ? portal.a : portal.b;
          const exit = side === 0 ? portal.b : portal.a;
          const d = Math.hypot(ball.x - entry.x, ball.y - entry.y);
          if (d < portal.r + ball.r * 0.4) {
            const sp = Math.hypot(ball.vx, ball.vy) || BALL_BASE_SPEED;
            const ux = ball.vx / sp;
            const uy = ball.vy / sp;
            ball.x = clamp(exit.x + ux * (portal.r + ball.r + 1.5), WALL_LEFT + ball.r, WALL_RIGHT - ball.r);
            ball.y = clamp(exit.y + uy * (portal.r + ball.r + 1.5), WALL_TOP + ball.r, PADDLE_Y - 24);
            ball.portalCooldown = 26;
            portal.pulse = 18;
            addSparks(state, entry.x, entry.y, '#6fd4ff', 8);
            addSparks(state, exit.x, exit.y, '#ff8fc0', 8);
            state.events.push({ type: 'portal', x: exit.x, y: exit.y });
            teleported = true;
          }
        }
        if (teleported) break;
      }
      if (teleported) break;
    }

    // 7. 砖块碰撞
    let hitBrick = false;
    for (const brick of state.bricks) {
      if (brick.hp <= 0) continue;
      if (brick.kind === 'flip' && brick.flipOpen) continue; // 翻开的砖让弹珠直接穿过去
      const hit = circleRectCollision(ball.x, ball.y, ball.r, brick.x, brick.y, brick.w, brick.h);
      if (!hit) continue;
      const dmg = ball.fireTimer > 0 || ball.goldTimer > 0 ? 2 : 1;
      const pierce = ball.fireTimer > 0 && !brick.indestructible;
      damageBrick(state, brick, dmg, ownerIndex);
      ball.staleFrames = 0;

      // 传送带砖：贴顶滑行，把弹珠推向一边
      if (brick.kind === 'conveyor' && hit.overlapY < hit.overlapX && ball.y < brick.y) {
        ball.y = brick.y - brick.h / 2 - ball.r - 0.2;
        ball.vy = Math.min(ball.vy, 0);
        ball.vx += brick.conveyorDir * 0.24;
        normalizeBallSpeed(state, ball, 1);
        state.events.push({ type: 'conveyor', x: ball.x, y: ball.y });
        hitBrick = true;
        break;
      }

      // 弹簧砖：把弹珠高高弹起
      if (brick.kind === 'bounce' && hit.overlapY < hit.overlapX && ball.y < brick.y) {
        ball.y = brick.y - brick.h / 2 - ball.r - 0.3;
        ball.vy = -4.5;
        ball.vx *= 0.6;
        normalizeBallSpeed(state, ball, 1.05);
        addSparks(state, ball.x, ball.y, '#ffe45e', 10);
        addPopup(state, ball.x, ball.y - 10, '弹得好高！', '#ffe45e');
        state.events.push({ type: 'spring', x: ball.x, y: ball.y });
        hitBrick = true;
        break;
      }

      if (!pierce) {
        if (hit.overlapX < hit.overlapY) {
          ball.x += ball.x < brick.x ? -hit.overlapX : hit.overlapX;
          ball.vx = ball.x < brick.x ? -Math.abs(ball.vx) : Math.abs(ball.vx);
        } else {
          ball.y += ball.y < brick.y ? -hit.overlapY : hit.overlapY;
          ball.vy = ball.y < brick.y ? -Math.abs(ball.vy) : Math.abs(ball.vy);
        }
        normalizeBallSpeed(state, ball, 1.005);
        hitBrick = true;
        break;
      }
    }
    if (hitBrick) break;

    // 8. 巡逻涂鸦小怪
    for (const m of state.patrols) {
      if (!m.alive) continue;
      const d = Math.hypot(ball.x - m.x, ball.y - m.y);
      if (d <= ball.r + m.r) {
        m.alive = false;
        m.respawnTimer = 420;
        ball.staleFrames = 0;
        ball.vy = -ball.vy;
        normalizeBallSpeed(state, ball, 1.03);
        addScore(state, ownerIndex, 300, m.x, m.y, '撞飞 +300');
        addSparks(state, m.x, m.y, '#c89eff', 12);
        maybeDropPowerup(state, m.x, m.y, 0.72);
        state.events.push({ type: 'patrolHit', x: m.x, y: m.y });
        break;
      }
    }

    // 9. BOSS 碰撞
    if (state.boss && state.boss.hp > 0) {
      const boss = state.boss;
      const hit = circleRectCollision(ball.x, ball.y, ball.r, boss.x, boss.y, boss.w, boss.h);
      if (hit) {
        const dmg = ball.fireTimer > 0 || ball.goldTimer > 0 ? 2 : 1;
        damageBoss(state, dmg, ownerIndex, ball.x, ball.y);
        ball.staleFrames = 0;
        if (hit.overlapX < hit.overlapY) {
          ball.x += ball.x < boss.x ? -hit.overlapX : hit.overlapX;
          ball.vx = ball.x < boss.x ? -Math.abs(ball.vx) : Math.abs(ball.vx);
        } else {
          ball.y += ball.y < boss.y ? -hit.overlapY : hit.overlapY;
          ball.vy = ball.y < boss.y ? -Math.abs(ball.vy) : Math.abs(ball.vy);
        }
        normalizeBallSpeed(state, ball, 1.02);
        break;
      }
    }

    // 10. 弹珠抵消 BOSS 涂鸦弹
    for (let i = state.enemyShots.length - 1; i >= 0; i--) {
      const shot = state.enemyShots[i];
      if (!shot.reflected && Math.hypot(ball.x - shot.x, ball.y - shot.y) <= ball.r + shot.r + 1) {
        addSparks(state, shot.x, shot.y, '#94e4ff', 6);
        state.enemyShots.splice(i, 1);
        state.events.push({ type: 'clash', x: shot.x, y: shot.y });
      }
    }
  }

  return ball.y - ball.r <= WORLD_H + 8;
}

function updateBoss(state) {
  const boss = state.boss;
  if (!boss || boss.hp <= 0) return;
  boss.prevX = boss.x;
  boss.prevY = boss.y;
  boss.phaseAngle += 0.04;
  if (boss.invuln > 0) boss.invuln--;

  boss.x += boss.vx;
  const minX = WALL_LEFT + boss.w / 2 + 6;
  const maxX = WALL_RIGHT - boss.w / 2 - 6;
  if (boss.x <= minX) {
    boss.x = minX;
    boss.vx = Math.abs(boss.speed);
  } else if (boss.x >= maxX) {
    boss.x = maxX;
    boss.vx = -Math.abs(boss.speed);
  }

  if (boss.telegraph > 0) {
    boss.telegraph--;
    if (boss.telegraph === 0) {
      // 发射温和可躲、且可被弹簧板反弹的慢速涂鸦弹
      const count = boss.shotStyle === 'spread' || boss.shotStyle === 'barrage' ? 3 : 1;
      const spread = count === 3 ? [-0.32, 0, 0.32] : [0];
      for (const offset of spread) {
        state.enemyShots.push({
          id: state.nextId++,
          x: boss.x + offset * 28,
          y: boss.y + boss.h / 2 + 4,
          prevX: boss.x + offset * 28,
          prevY: boss.y + boss.h / 2 + 4,
          vx: offset * 1.45,
          vy: 1.55 + boss.id * 0.14,
          r: 4.5,
          reflected: false,
          owner: 0,
        });
      }
      state.events.push({ type: 'bossFire', x: boss.x, y: boss.y });
      boss.fireTimer = boss.fireRate;
    }
  } else if (boss.fireTimer > 0) {
    boss.fireTimer--;
    if (boss.fireTimer === 0) {
      boss.telegraph = 40;
      state.events.push({ type: 'bossWarn', x: boss.x, y: boss.y });
    }
  }
}

function updateProjectiles(state) {
  // 蓝格泡泡炮弹
  for (let i = state.bubbles.length - 1; i >= 0; i--) {
    const shot = state.bubbles[i];
    shot.prevX = shot.x;
    shot.prevY = shot.y;
    if (shot.homing) {
      const target = state.bricks.find((b) => b.hp > 0 && !b.indestructible);
      if (target) {
        const a = Math.atan2(target.y - shot.y, target.x - shot.x);
        shot.vx = Math.cos(a) * 3.6;
        shot.vy = Math.sin(a) * 3.6;
      }
    }
    shot.x += shot.vx;
    shot.y += shot.vy;
    if (shot.y < WALL_TOP) {
      state.bubbles.splice(i, 1);
      continue;
    }
    let consumed = false;
    for (const brick of state.bricks) {
      if (brick.hp <= 0) continue;
      if (!circleRectCollision(shot.x, shot.y, shot.r, brick.x, brick.y, brick.w, brick.h)) continue;
      // 追踪泡泡是残局救兵：穿过金块砖和还没解锁的锁/护盾砖，去敲碎它瞄准的那块残砖，一次敲碎。
      if (shot.homing && brick.indestructible) continue;
      damageBrick(state, brick, shot.homing ? brick.hp : 1, shot.owner);
      consumed = true;
      break;
    }
    if (!consumed && state.boss && state.boss.hp > 0) {
      if (circleRectCollision(shot.x, shot.y, shot.r, state.boss.x, state.boss.y, state.boss.w, state.boss.h)) {
        damageBoss(state, 1, shot.owner, shot.x, shot.y);
        consumed = true;
      }
    }
    if (consumed) state.bubbles.splice(i, 1);
  }

  // BOSS 涂鸦弹（弹簧一顶可反弹打回 BOSS！）
  for (let i = state.enemyShots.length - 1; i >= 0; i--) {
    const shot = state.enemyShots[i];
    shot.prevX = shot.x;
    shot.prevY = shot.y;
    shot.x += shot.vx;
    shot.y += shot.vy;

    if (shot.y > WORLD_H + 10 || shot.y < WALL_TOP - 8 || shot.x < WALL_LEFT || shot.x > WALL_RIGHT) {
      state.enemyShots.splice(i, 1);
      continue;
    }

    if (shot.reflected) {
      if (state.boss && state.boss.hp > 0 && circleRectCollision(shot.x, shot.y, shot.r, state.boss.x, state.boss.y, state.boss.w, state.boss.h)) {
        damageBoss(state, 2, shot.owner, shot.x, shot.y);
        addPopup(state, shot.x, shot.y - 10, '反击暴击！', '#70f0ff');
        state.enemyShots.splice(i, 1);
      }
      continue;
    }

    for (const p of state.players) {
      if (!p.active) continue;
      const padY = p.bumpTimer > 0 ? PADDLE_Y - 3 : PADDLE_Y;
      if (circleRectCollision(shot.x, shot.y, shot.r, p.x, padY, p.w, PADDLE_H + 2)) {
        if (p.bumpTimer > 0) {
          shot.reflected = true;
          shot.owner = p.id;
          shot.vy = -3.8;
          shot.vx = state.boss ? clamp((state.boss.x - shot.x) * 0.03, -1.6, 1.6) : 0;
          addSparks(state, shot.x, padY - 6, '#70e1ff', 10);
          state.events.push({ type: 'powerBounce', x: shot.x, y: padY });
        } else {
          p.stunTimer = 34;
          state.shake = Math.max(state.shake, 4);
          addSparks(state, shot.x, padY, '#ff7aa2', 8);
          addPopup(state, p.x, padY - 14, '减速啦！', '#ff9eb8');
          state.events.push({ type: 'stun', x: p.x, y: padY });
          state.enemyShots.splice(i, 1);
        }
        break;
      }
    }
  }
}

// 砖块机关每帧更新：滑动砖、再生砖、翻转砖
function updateBricks(state) {
  for (const brick of state.bricks) {
    if (brick.hitFlash > 0) brick.hitFlash--;

    if (brick.kind === 'moverH' || brick.kind === 'moverV') {
      brick.prevX = brick.x;
      brick.prevY = brick.y;
      brick.moveT += brick.moveSpeed;
      if (brick.moveT >= 1) brick.moveT -= 1;
      const tri = brick.moveT < 0.5 ? brick.moveT * 2 : 2 - brick.moveT * 2;
      const value = brick.moveMin + (brick.moveMax - brick.moveMin) * tri;
      if (brick.kind === 'moverH') brick.x = value;
      else brick.y = value;
      continue;
    }

    if (brick.kind === 'regen' && brick.regenTimer > 0) {
      brick.regenTimer--;
      if (brick.regenTimer === 0 && brick.regenCount < 3) {
        brick.hp = 1;
        brick.maxHp = 1;
        brick.destroyed = false;
        brick.sprite = BRICK_SPRITES.regen;
        state.events.push({ type: 'regrow', x: brick.x, y: brick.y });
      }
      continue;
    }

    if (brick.kind === 'flip') {
      brick.flipTimer++;
      const period = 240;
      const t = brick.flipTimer % period;
      const open = t < 120;
      if (open !== brick.flipOpen) {
        brick.flipOpen = open;
        brick.sprite = open ? BRICK_SPRITES.flipOpen : BRICK_SPRITES.flip;
        state.events.push({ type: 'flip', x: brick.x, y: brick.y, open });
      }
      brick.blink = t > 96 && t < 120;
    }
  }
}

function isStageCleared(state) {
  let hasBreakable = false;
  for (const brick of state.bricks) {
    if (brick.hp > 0 && !brick.indestructible) {
      hasBreakable = true;
      break;
    }
  }
  const bossAlive = state.boss && state.boss.hp > 0;
  return !hasBreakable && !bossAlive;
}

export function tickPinball(state, rawInputs = [EMPTY_INPUT, EMPTY_INPUT]) {
  state.events.length = 0;
  const inputs = rawInputs;

  if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.65);

  // 更新粒子与飘字
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const sp = state.sparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += 0.04;
    sp.life--;
    if (sp.life <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.y -= 0.35;
    pop.life--;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }

  if (state.phase === 'stageIntro') {
    updatePlayers(state, inputs);
    for (const b of state.balls) stepSingleBall(state, b);
    state.phaseTimer--;
    if (state.phaseTimer <= 0) {
      state.phase = 'playing';
      state.events.push({ type: 'stageStart', stage: state.stage });
    }
    return state;
  }

  if (state.phase === 'stageClear') {
    state.phaseTimer--;
    if (state.phaseTimer <= 0) {
      if (state.stage >= STAGES.length) {
        state.phase = 'ending';
        state.events.push({ type: 'ending' });
      } else {
        buildStageState(state, state.stage + 1);
        state.bottomShield = Math.max(state.bottomShield, 1);
        state.phase = 'stageIntro';
        state.phaseTimer = 66;
      }
    }
    return state;
  }

  if (state.phase !== 'playing') return state;

  state.frame++;
  state.noClearFrames++;
  if (state.slowTimer > 0) state.slowTimer--;

  // 衰减砖块/保险杠/传送门闪光
  for (const b of state.bumpers) if (b.flash > 0) b.flash--;
  for (const p of state.portals) if (p.pulse > 0) p.pulse--;
  for (const w of state.wells) if (w.pulse > 0) w.pulse--;

  // 巡逻涂鸦小怪移动
  for (const m of state.patrols) {
    m.prevX = m.x;
    m.prevY = m.y;
    if (!m.alive) {
      if (m.respawnTimer > 0) {
        m.respawnTimer--;
        if (m.respawnTimer === 0) m.alive = true;
      }
      continue;
    }
    m.x += m.vx;
    if (m.x <= m.minX) {
      m.x = m.minX;
      m.vx = Math.abs(m.vx);
    } else if (m.x >= m.maxX) {
      m.x = m.maxX;
      m.vx = -Math.abs(m.vx);
    }
  }

  // 风车挡板旋转
  for (const spinner of state.spinners) {
    spinner.prevAngle = spinner.angle;
    spinner.angle += spinner.speed;
    if (spinner.flash > 0) spinner.flash--;
  }

  updateBricks(state);
  updatePlayers(state, inputs);
  updateBoss(state);

  // 更新全部弹珠
  for (let i = state.balls.length - 1; i >= 0; i--) {
    const alive = stepSingleBall(state, state.balls[i]);
    if (!alive) state.balls.splice(i, 1);
  }

  // 掉落道具更新与拾取
  for (let i = state.powerups.length - 1; i >= 0; i--) {
    const item = state.powerups[i];
    item.prevX = item.x;
    item.prevY = item.y;
    item.y += item.vy;
    if (item.y > WORLD_H + 12) {
      state.powerups.splice(i, 1);
      continue;
    }
    for (const p of state.players) {
      if (!p.active) continue;
      if (Math.abs(item.x - p.x) <= (p.w + item.w) / 2 && Math.abs(item.y - PADDLE_Y) <= (PADDLE_H + item.h) / 2 + 2) {
        applyPowerup(state, p, item);
        state.powerups.splice(i, 1);
        break;
      }
    }
  }

  updateProjectiles(state);

  // 残局辅助防卡关：仅剩 1~6 块普通砖且连续 7 秒没碰到砖，自动送出一颗追踪小泡泡直接敲碎一块
  let remainBreakable = 0;
  for (const b of state.bricks) {
    if (b.hp > 0 && !b.indestructible) remainBreakable++;
  }
  if (remainBreakable > 0 && remainBreakable <= 6 && !state.boss && state.noClearFrames >= 420) {
    state.noClearFrames = 240;
    const helper = state.players[0];
    state.bubbles.push({
      id: state.nextId++,
      owner: 0,
      x: helper.x,
      y: PADDLE_Y - PADDLE_H,
      prevX: helper.x,
      prevY: PADDLE_Y - PADDLE_H,
      vx: 0,
      vy: -3.6,
      r: 4,
      homing: true,
    });
    addPopup(state, helper.x, PADDLE_Y - 18, '追踪泡泡！', '#8fd6ff');
    state.events.push({ type: 'cannon', x: helper.x, y: PADDLE_Y });
  }

  // 检测所有弹珠掉落
  if (state.balls.length === 0) {
    state.lives = Math.max(0, state.lives - 1);
    state.shake = 7;
    state.events.push({ type: 'loseLife', lives: state.lives });
    if (state.lives <= 0) {
      state.phase = 'gameover';
      state.events.push({ type: 'gameover' });
    } else {
      state.balls = [createHeldBall(state, 0, 0)];
      for (const p of state.players) {
        p.combo = 0;
        p.stunTimer = 0;
      }
    }
    return state;
  }

  // 检测通关
  if (isStageCleared(state)) {
    state.phase = 'stageClear';
    state.phaseTimer = 92;
    state.enemyShots = [];
    const bonus = 500 + state.stage * 100;
    addScore(state, 0, bonus, WORLD_W / 2, WORLD_H * 0.45, `过关 +${bonus}`);
    addSparks(state, WORLD_W / 2, WORLD_H * 0.45, '#ffe45e', 24);
    state.events.push({ type: 'stageClear', stage: state.stage });
  }

  return state;
}

export function encodePinballGame(state) {
  if (!state) return '';
  return JSON.stringify({
    ...state,
    sparks: [],
    popups: [],
    events: [],
  });
}

export function decodePinballGame(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.players) || data.players.length < 2) return null;
    if (!Number.isInteger(data.stage) || data.stage < 1 || data.stage > STAGES.length) return null;
    data.sparks = [];
    data.popups = [];
    data.events = [];
    // 旧存档没有机关字段，补齐默认值后旧档依旧可以接着玩
    data.wells = Array.isArray(data.wells) ? data.wells : [];
    data.spinners = Array.isArray(data.spinners) ? data.spinners : [];
    data.stageTip = data.stageTip || '';
    data.stageShape = data.stageShape || '';
    if (Array.isArray(data.bricks)) {
      for (const brick of data.bricks) {
        if (!brick.kind) {
          // 旧存档没有机关字段：按砖块字母补齐种类，并把旧图集序号换成新图集序号
          const spec = BRICK_CATALOG[brick.code];
          brick.kind = spec ? spec.kind : 'plain';
          if (spec) {
            brick.sprite = spec.sprite;
            brick.crackedSprite = spec.crackedSprite ?? spec.sprite;
          }
          brick.indestructible = brick.kind === 'gold' || brick.kind === 'lock' || brick.kind === 'shield';
        }
        if (brick.prevX == null) brick.prevX = brick.x;
        if (brick.prevY == null) brick.prevY = brick.y;
        if (brick.moveT == null) brick.moveT = 0;
        if (brick.regenCount == null) brick.regenCount = 0;
        if (brick.regenTimer == null) brick.regenTimer = 0;
        if (brick.flipOpen == null) brick.flipOpen = false;
        if (brick.locked == null) brick.locked = brick.kind === 'lock';
        if (brick.shielded == null) brick.shielded = brick.kind === 'shield';
        if (brick.conveyorDir == null) brick.conveyorDir = 1;
      }
    }
    return data;
  } catch {
    return null;
  }
}
