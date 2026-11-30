// FC 初代《冒险岛》8 大区域「换头大魔王」配置与战斗行为逻辑。
// 保留换头魔王的身份，每位魔王按主题轮流使出不同的招式，出招前都有举手蓄力和落点预告。

import { GROUND_Y, VIEW_W } from './stages.js';

export const BOSS_PROFILES = Object.freeze([
  { area: 1, name: '丛林酋长魔王', headIndex: 0, maxHp: 16, fireInterval: 92, moveSpeed: 0.45, score: 5000, moves: ['shot', 'lob'] },
  { area: 2, name: '珊瑚海螺魔王', headIndex: 1, maxHp: 20, fireInterval: 84, moveSpeed: 0.52, score: 10000, moves: ['bubble', 'shot', 'bubble'] },
  { area: 3, name: '晶石洞窟魔王', headIndex: 2, maxHp: 24, fireInterval: 80, moveSpeed: 0.58, score: 15000, moves: ['crystal', 'shot'] },
  { area: 4, name: '极地冰冠魔王', headIndex: 3, maxHp: 28, fireInterval: 76, moveSpeed: 0.62, score: 20000, moves: ['slide', 'icicle', 'slide'] },
  { area: 5, name: '火山焰面魔王', headIndex: 4, maxHp: 32, fireInterval: 74, moveSpeed: 0.68, score: 25000, moves: ['pillar', 'lob'] },
  { area: 6, name: '雷云羽冠魔王', headIndex: 5, maxHp: 36, fireInterval: 72, moveSpeed: 0.72, score: 30000, moves: ['bolt', 'hop', 'shotHigh'] },
  { area: 7, name: '暗影骨面魔王', headIndex: 6, maxHp: 40, fireInterval: 70, moveSpeed: 0.76, score: 35000, moves: ['bounce', 'hop', 'crystal'] },
  { area: 8, name: '终极炎龙大魔王', headIndex: 7, maxHp: 48, fireInterval: 66, moveSpeed: 0.82, score: 50000, moves: ['pillar', 'lob', 'bolt', 'slide', 'shotHigh'] },
]);

export const MOVE_NAMES = Object.freeze({
  shot: '炽焰弹',
  shotHigh: '双层炽焰弹',
  lob: '抛物火球',
  bubble: '海螺泡泡',
  crystal: '晶石雨',
  slide: '滑地冰锥',
  icicle: '冰柱落下',
  pillar: '熔岩火柱',
  bolt: '落雷',
  bounce: '弹跳骷髅',
  hop: '跳跃踩踏',
});

const TELEGRAPH = 30;

export function createBoss(area, arenaX) {
  const profile = BOSS_PROFILES[Math.max(0, Math.min(7, area - 1))];
  return {
    ...profile,
    moves: [...profile.moves],
    hp: profile.maxHp,
    x: arenaX + VIEW_W - 56,
    y: GROUND_Y - 26,
    homeY: GROUND_Y - 26,
    vy: 0,
    arenaX,
    minX: arenaX + VIEW_W - 112,
    maxX: arenaX + VIEW_W - 36,
    dir: -1,
    fireTimer: 60,
    telegraph: 0,
    nextMove: profile.moves[0],
    moveIndex: 0,
    hurtTimer: 0,
    hopping: false,
    defeated: false,
    headFly: null,
  };
}

function pushShot(state, shot) {
  state.bossShots.push({
    id: `bs-${state.frame}-${state.bossShots.length}`,
    vx: 0,
    vy: 0,
    w: 14,
    h: 14,
    warn: 0,
    life: 600,
    alive: true,
    ...shot,
  });
}

function performMove(state, boss, emit) {
  const p = state.player;
  const speed = 2.0 + boss.area * 0.1;
  const handX = boss.x - 16;
  const arenaL = boss.arenaX + 14;
  const arenaR = boss.arenaX + VIEW_W - 14;
  const clampX = (x) => Math.max(arenaL, Math.min(arenaR, x));
  switch (boss.nextMove) {
    case 'shot':
    case 'shotHigh':
      pushShot(state, { kind: 'fire', x: handX, y: boss.y - 6, vx: -speed });
      if (boss.nextMove === 'shotHigh') pushShot(state, { kind: 'fire', x: handX, y: boss.y - 30, vx: -speed * 0.92, vy: 0.16 });
      break;
    case 'lob': {
      // 抛物线落到玩家当前位置，地面先出现落点圈
      const t = 64;
      const g = 0.12;
      const tx = clampX(p.x);
      pushShot(state, { kind: 'fire', x: handX, y: boss.y - 20, vx: (tx - handX) / t, vy: (GROUND_Y - 8 - (boss.y - 20)) / t - (g * t) / 2, gravity: g, markX: tx });
      break;
    }
    case 'bubble':
      pushShot(state, { kind: 'bubble', x: handX, y: boss.y - 18, vx: -1.05, baseY: boss.y - 18, wave: 0, w: 16, h: 16 });
      break;
    case 'crystal':
    case 'icicle': {
      const kind = boss.nextMove === 'crystal' ? 'crystal' : 'icicle';
      [-34, 0, 34].forEach((dx, i) => {
        const x = clampX(p.x + dx + (i === 1 ? 0 : boss.area % 2 ? 6 : -6));
        pushShot(state, { kind, x, y: -12, vy: 0, warn: 46 + i * 8, gravity: 0.24, markX: x, w: 12, h: 18 });
      });
      break;
    }
    case 'slide':
      pushShot(state, { kind: 'iceCone', x: handX, y: GROUND_Y - 8, vx: -(speed + 0.3), w: 18, h: 14 });
      break;
    case 'pillar': {
      const xs = boss.area >= 8 ? [clampX(p.x), clampX(p.x + (p.x < boss.arenaX + 128 ? 70 : -70))] : [clampX(p.x)];
      xs.forEach((x) => pushShot(state, { kind: 'pillar', x, y: GROUND_Y - 34, warn: 52, life: 52 + 40, w: 18, h: 68, markX: x }));
      break;
    }
    case 'bolt':
      pushShot(state, { kind: 'bolt', x: clampX(p.x), y: GROUND_Y - 100, warn: 50, life: 50 + 18, w: 16, h: 200, markX: clampX(p.x) });
      break;
    case 'bounce':
      pushShot(state, { kind: 'skull', x: handX, y: boss.y - 10, vx: -1.5, vy: -2.6, gravity: 0.14, bounce: true, w: 16, h: 16 });
      break;
    case 'hop':
      boss.hopping = true;
      boss.vy = -4.4;
      boss.dir = -1;
      break;
    default:
      break;
  }
  emit('bossShoot', { x: handX, y: boss.y - 8, move: boss.nextMove });
}

export function tickBoss(state, emit) {
  const boss = state.boss;
  if (!boss) return;

  if (boss.defeated) {
    if (boss.headFly) {
      boss.headFly.x += boss.headFly.vx;
      boss.headFly.y += boss.headFly.vy;
      boss.headFly.vy += 0.16;
      boss.headFly.rot += 0.22;
    }
    return;
  }

  if (boss.hurtTimer > 0) boss.hurtTimer--;

  if (boss.hopping) {
    // 跳跃踩踏：向玩家方向跃起再跳回，落地有震地预告圈
    boss.x += boss.dir * 1.5;
    boss.y += boss.vy;
    boss.vy += 0.16;
    if (boss.x <= boss.arenaX + 60) boss.dir = 1;
    if (boss.y >= boss.homeY) {
      boss.y = boss.homeY;
      boss.vy = 0;
      boss.hopping = false;
      emit('bossLand', { x: boss.x, y: GROUND_Y });
    }
  } else if (boss.x < boss.minX) {
    boss.x = Math.min(boss.minX, boss.x + 1.2);
    boss.dir = 1;
  } else {
    boss.x += boss.dir * boss.moveSpeed;
    if (boss.x <= boss.minX) {
      boss.x = boss.minX;
      boss.dir = 1;
    } else if (boss.x >= boss.maxX) {
      boss.x = boss.maxX;
      boss.dir = -1;
    }
  }

  if (boss.telegraph > 0) {
    boss.telegraph--;
    if (boss.telegraph === 0) {
      performMove(state, boss, emit);
      boss.moveIndex = (boss.moveIndex + 1) % boss.moves.length;
      boss.nextMove = boss.moves[boss.moveIndex];
      boss.fireTimer = boss.fireInterval;
    }
  } else if (!boss.hopping) {
    boss.fireTimer--;
    if (boss.fireTimer <= 0) {
      boss.telegraph = TELEGRAPH;
      emit('bossWarn', { x: boss.x, y: boss.y - 20, move: boss.nextMove });
    }
  }

  for (const shot of state.bossShots) {
    if (!shot.alive) continue;
    shot.life--;
    if (shot.life <= 0) {
      shot.alive = false;
      continue;
    }
    if (shot.warn > 0) {
      shot.warn--;
      continue;
    }
    if (shot.kind === 'bubble') {
      shot.wave += 0.07;
      shot.x += shot.vx;
      shot.y = shot.baseY + Math.sin(shot.wave) * 20;
    } else if (shot.kind === 'pillar' || shot.kind === 'bolt') {
      // 定点火柱 / 落雷：预告结束后原地生效
    } else {
      shot.x += shot.vx;
      shot.y += shot.vy;
      if (shot.gravity) shot.vy += shot.gravity;
      if (shot.bounce && shot.y >= GROUND_Y - 8) {
        shot.y = GROUND_Y - 8;
        shot.vy = -2.8;
      }
    }
    const landed = !shot.bounce && shot.kind !== 'iceCone' && shot.y > GROUND_Y + 4;
    if (shot.x < state.cameraX - 24 || landed) {
      if (landed && (shot.kind === 'crystal' || shot.kind === 'icicle')) emit('hazardLand', { x: shot.x, y: GROUND_Y - 6, kind: shot.kind });
      shot.alive = false;
    }
  }
  state.bossShots = state.bossShots.filter((s) => s.alive);
}

// 魔王招式是否正在伤人（预告期只显示落点，不伤人）
export function shotHurts(shot) {
  return shot.alive && !(shot.warn > 0);
}

export function damageBoss(state, dmg, emit) {
  const boss = state.boss;
  if (!boss || boss.defeated) return false;
  boss.hp = Math.max(0, boss.hp - dmg);
  boss.hurtTimer = 14;
  emit('bossHit', { x: boss.x, y: boss.y - 16, dmg });
  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.hopping = false;
    boss.y = boss.homeY;
    boss.headFly = { x: boss.x, y: boss.y - 20, vx: 1.4, vy: -3.8, rot: 0 };
    state.bossShots = [];
    state.score += boss.score;
    emit('bossDefeat', { x: boss.x, y: boss.y - 14, score: boss.score });
    return true;
  }
  return false;
}
