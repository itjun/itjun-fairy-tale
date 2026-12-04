// FC 初代《冒险岛 1》核心 60Hz 确定性游戏引擎。
// 零 DOM / WebGL 依赖，支持 8 座海岛各一整条长关、体力水果、滑板、蛋道具、换头大魔王、姐姐/妹妹选角与存档恢复。

import {
  SECTIONS_PER_STAGE,
  TOTAL_STAGES,
  VIEW_H,
  VIEW_W,
  buildStage,
  findGroundYAt,
  getStageMeta,
  sectionAt,
  themeAt,
} from './stages.js';
import {
  FRUIT_DATA,
  ENEMY_SCORES,
  platformSolid,
  spawnEggPickup,
  tickEnemies,
  tickHazards,
  tickPickups,
  tickPlatforms,
  tickProjectiles,
} from './entities.js';
import { createBoss, damageBoss, shotHurts, tickBoss } from './bosses.js';

export const SAVE_KEY = 'garden-adventure-island-v1';
export const RECORD_KEY = 'garden-adventure-island-record-v1';
export const SAVE_VERSION = 3;
export const FIXED_DT = 1 / 60;
export const MAX_VITALITY = 1600; // 16 格体力槽，每 100 为 1 格
export const INITIAL_LIVES = 5;
export const HEROES = Object.freeze({
  sister: { id: 'sister', name: '姐姐', label: '红裙姐姐', accent: '#ff5c7c', art: './assets/sister-player.webp' },
  little: { id: 'little', name: '妹妹', label: '紫裙妹妹', accent: '#a876ff', art: './assets/little-player.webp' },
});

const EXTRA_LIFE_STEPS = [20000, 50000, 100000, 200000];

function createPlayer(cp) {
  return {
    x: cp.x,
    y: cp.y,
    vx: 0,
    vy: 0,
    dir: 1,
    grounded: true,
    coyote: 0,
    jumpBuffer: 0,
    prevJump: false,
    prevAttack: false,
    weapon: 'axe', // 默认随身配备石斧，随时可打怪；可从白蛋升级为 'fireball'
    skateboard: false,
    fairyTimer: 0,
    eggplantTimer: 0,
    tripTimer: 0,
    throwTimer: 0,
    attackCooldown: 0,
    invuln: 90,
    runFrame: 0,
    rideId: null,
  };
}

export function newIslandGame({
  hero = 'sister',
  startStage = 0,
  hiScore = 0,
} = {}) {
  const chosenHero = HEROES[hero] ? hero : 'sister';
  const stageIndex = Math.max(0, Math.min(TOTAL_STAGES - 1, startStage | 0));
  const stage = buildStage(stageIndex);
  const cp = stage.checkpoints[0];
  return {
    version: SAVE_VERSION,
    hero: chosenHero,
    phase: 'play', // play | stageClear | miss | gameOver | ending
    stageIndex,
    checkpointIndex: 0,
    stage,
    player: createPlayer(cp),
    cameraX: 0,
    vitality: MAX_VITALITY,
    lives: INITIAL_LIVES,
    score: 0,
    hiScore: Math.max(0, Number(hiScore) || 0),
    nextExtraLifeIndex: 0,
    hasBee: false,
    fruitCombo: 0,
    fruitComboTimer: 0,
    frame: 0,
    phaseTimer: 0,
    boss: null,
    bossShots: [],
    projectiles: [],
    pickups: [],
    popups: [],
    events: [],
    lowVitalityWarned: false,
    inBonus: null,
    sectionIndex: 0,
    skateBeforeMiss: false,
  };
}

export function continueIslandGame(state) {
  // 儿童友好无限续关：从最后经过的路标继续，补满 5 条命，保留积分、武器与已收集的东西
  const next = { ...state, lives: INITIAL_LIVES, popups: [], events: [] };
  respawnAtCheckpoint(next);
  return next;
}

function loadStageInto(state, nextStageIndex, keepWeapon) {
  const stage = buildStage(nextStageIndex);
  const cp = stage.checkpoints[0];
  const prevWeapon = keepWeapon && state.player.weapon ? state.player.weapon : 'axe';
  const prevSkate = keepWeapon ? state.player.skateboard : false;
  state.stageIndex = nextStageIndex;
  state.checkpointIndex = 0;
  state.stage = stage;
  state.player = createPlayer(cp);
  state.player.weapon = prevWeapon;
  state.player.skateboard = prevSkate;
  state.cameraX = 0;
  state.vitality = MAX_VITALITY;
  state.boss = null;
  state.bossShots = [];
  state.projectiles = [];
  state.pickups = [];
  state.phase = 'play';
  state.phaseTimer = 0;
  state.lowVitalityWarned = false;
  state.inBonus = null;
  state.sectionIndex = 0;
}

function respawnAtCheckpoint(state) {
  const stage = state.stage;
  const cp = stage.checkpoints[state.checkpointIndex] || stage.checkpoints[0];
  const fresh = buildStage(state.stageIndex);
  // 路标前方的小怪复原，身后打倒的保持打倒；机关和平台回到初始状态；已吃的水果和已敲开的蛋保持原样
  const ahead = cp.x - 32;
  stage.enemies = [
    ...stage.enemies.filter((en) => !en.genId && en.baseX < ahead),
    ...fresh.enemies.filter((en) => en.baseX >= ahead),
  ];
  stage.hazards = fresh.hazards;
  stage.platforms = fresh.platforms;
  const pending = new Set(state.pickups.filter((pk) => !pk.collected).map((pk) => pk.id));
  for (const egg of stage.eggs) {
    if (egg.opened && pending.has(`pk-${egg.id}`)) {
      egg.opened = false;
      egg.hits = 0;
    }
  }
  // 复活保留当前武器；滑板只有带着小蜜蜂徽章才能留住
  const weapon = state.player.weapon || 'axe';
  const keepSkate = Boolean(state.hasBee && (state.player.skateboard || state.skateBeforeMiss));
  state.player = createPlayer(cp);
  state.player.weapon = weapon;
  state.player.skateboard = keepSkate;
  state.skateBeforeMiss = false;
  state.cameraX = Math.max(0, Math.min(stage.length - VIEW_W, cp.x - 64));
  state.vitality = MAX_VITALITY;
  state.boss = null;
  state.bossShots = [];
  state.projectiles = [];
  state.pickups = [];
  state.phase = 'play';
  state.phaseTimer = 0;
  state.lowVitalityWarned = false;
  state.inBonus = null;
  state.sectionIndex = sectionAt(stage, cp.x).index;
}

export function currentBonusRoom(state) {
  return state.inBonus ? state.stage.bonusRooms[state.inBonus.room] ?? null : null;
}

function enterBonus(state, emit, roomIndex) {
  const room = state.stage.bonusRooms[roomIndex];
  if (!room || state.inBonus) return;
  const p = state.player;
  state.inBonus = { room: roomIndex, returnX: room.returnX, returnY: room.returnY };
  p.x = room.startX;
  p.y = room.startY;
  p.vx = 0;
  p.vy = 0;
  p.rideId = null;
  p.grounded = true;
  state.cameraX = room.x0;
  state.projectiles = [];
  emit('warp', { x: p.x, y: p.y - 20 });
  state.popups.push({ x: p.x + 40, y: p.y - 40, text: '云端奖励关!', timer: 80 });
}

function exitBonus(state, emit) {
  const p = state.player;
  const back = state.inBonus;
  if (!back) return;
  state.inBonus = null;
  p.x = back.returnX;
  p.y = findGroundYAt(state.stage.segments, back.returnX);
  p.vx = 0;
  p.vy = 0;
  p.rideId = null;
  p.grounded = true;
  p.invuln = Math.max(p.invuln, 60);
  state.cameraX = Math.max(0, Math.min(state.stage.length - VIEW_W, back.returnX - 84));
  state.projectiles = [];
  emit('warp', { x: p.x, y: p.y - 20, back: true });
}

function stumble(state, emit, x, y, cost = 300) {
  const p = state.player;
  if (p.fairyTimer > 0) return false;
  if (p.skateboard) {
    triggerMiss(state, emit, 'hit');
    return false;
  }
  if (p.invuln > 0 || p.tripTimer > 0) return false;
  p.tripTimer = 26;
  p.invuln = 48;
  p.vx = -p.dir * 0.8;
  state.vitality = Math.max(0, state.vitality - cost);
  emit('trip', { x, y });
  state.popups.push({ x: p.x, y: p.y - 24, text: '绊倒啦!', timer: 36 });
  if (state.vitality <= 0) {
    triggerMiss(state, emit, 'vitality');
    return true;
  }
  return false;
}

function syncScoreMilestones(state, emit) {
  if (state.score > state.hiScore) state.hiScore = state.score;
  while (
    state.nextExtraLifeIndex < EXTRA_LIFE_STEPS.length &&
    state.score >= EXTRA_LIFE_STEPS[state.nextExtraLifeIndex]
  ) {
    state.nextExtraLifeIndex++;
    state.lives = Math.min(99, state.lives + 1);
    emit('oneUp', { x: state.player.x, y: state.player.y - 24 });
    state.popups.push({ x: state.player.x, y: state.player.y - 26, text: '1UP!', timer: 54 });
  }
}

function addScore(state, pts, emit, popupPos) {
  if (!pts) return;
  state.score += pts;
  if (popupPos) {
    state.popups.push({ x: popupPos.x, y: popupPos.y, text: `+${pts}`, timer: 42 });
  }
  syncScoreMilestones(state, emit);
}

function triggerMiss(state, emit, reason = 'hit') {
  if (state.phase !== 'play') return;
  const p = state.player;
  // 滑板可抵挡一次非深渊、非体力耗尽伤害
  if (p.skateboard && reason === 'hit') {
    p.skateboard = false;
    p.vy = -3.4;
    p.vx = -0.8;
    p.grounded = false;
    p.invuln = 90;
    emit('skateBreak', { x: p.x, y: p.y - 10 });
    state.popups.push({ x: p.x, y: p.y - 24, text: '滑板挡伤!', timer: 48 });
    return;
  }
  state.lives--;
  state.phase = 'miss';
  state.phaseTimer = 78;
  state.skateBeforeMiss = p.skateboard;
  p.vx = 0;
  p.vy = -3.6;
  p.rideId = null;
  p.skateboard = false;
  p.fairyTimer = 0;
  p.eggplantTimer = 0;
  emit('miss', { x: p.x, y: p.y, reason });
}

const PLAYER_HALF_W = 6;

function resolveGroundWalls(stage, p, prevX, prevY) {
  // 相邻或前方抬高的实心地面段侧面作为实心墙阻挡，防止玩家走进墙内直接穿模掉坑
  for (const s of stage.segments) {
    if (prevY <= s.y + 4) continue;
    const leftEdge = s.x - PLAYER_HALF_W;
    const rightEdge = s.x + s.w + PLAYER_HALF_W;
    if (p.x > leftEdge && p.x < rightEdge) {
      if (prevX <= leftEdge + 2 && p.vx >= 0) {
        p.x = leftEdge;
        p.vx = 0;
      } else if (prevX >= rightEdge - 2 && p.vx <= 0) {
        p.x = rightEdge;
        p.vx = 0;
      }
    }
  }
}

function findSupportingSurface(stage, x, prevY, nextY) {
  // 地面段
  for (const s of stage.segments) {
    if (x >= s.x - 5 && x <= s.x + s.w + 5) {
      if (prevY <= s.y + 4 && nextY >= s.y) {
        return { y: s.y, dx: 0, platform: null };
      }
    }
  }
  // 单向平台/浮云/木筏/碎石台（正在塌落的不能站）
  for (const pl of stage.platforms) {
    if (!platformSolid(pl)) continue;
    if (x >= pl.x - 5 && x <= pl.x + pl.w + 5) {
      if (prevY <= pl.y + 4 && nextY >= pl.y) {
        return { y: pl.y, platform: pl };
      }
    }
  }
  return null;
}

/**
 * 推进 1 逻辑帧（1/60 秒）。
 * input: { left, right, jump, attack }
 */
export function tickIsland(state, input = {}) {
  state.events = [];
  const emit = (type, payload = {}) => state.events.push({ ...payload, type });

  // 更新飘字
  for (const pop of state.popups) {
    pop.y -= 0.45;
    pop.timer--;
  }
  state.popups = state.popups.filter((p) => p.timer > 0);

  if (state.phase === 'ending' || state.phase === 'gameOver') {
    return state;
  }

  if (state.phase === 'miss') {
    state.phaseTimer--;
    state.player.y += state.player.vy;
    state.player.vy += 0.18;
    if (state.phaseTimer <= 0) {
      if (state.lives <= 0) {
        state.phase = 'gameOver';
        emit('gameOver', {});
      } else {
        respawnAtCheckpoint(state);
      }
    }
    return state;
  }

  if (state.phase === 'stageClear') {
    state.phaseTimer--;
    // 过关期间剩余体力转化为彩笔加分
    if (state.vitality > 0 && state.phaseTimer % 3 === 0) {
      const drain = Math.min(100, state.vitality);
      state.vitality -= drain;
      addScore(state, Math.round(drain), emit);
    }
    if (state.boss) tickBoss(state, emit);
    if (state.phaseTimer <= 0) {
      if (state.stageIndex + 1 >= TOTAL_STAGES) {
        state.phase = 'ending';
        emit('ending', {});
      } else {
        loadStageInto(state, state.stageIndex + 1, true);
      }
    }
    return state;
  }

  // 主游玩状态：累计真实游玩帧数（用于 playtime 统计）
  state.frame++;
  const p = state.player;
  const stage = state.stage;

  // 计时器递减
  if (p.invuln > 0) p.invuln--;
  if (p.tripTimer > 0) p.tripTimer--;
  if (p.throwTimer > 0) p.throwTimer--;
  if (p.attackCooldown > 0) p.attackCooldown--;
  if (p.fairyTimer > 0) p.fairyTimer--;
  if (p.eggplantTimer > 0) p.eggplantTimer--;
  if (state.fruitComboTimer > 0) {
    state.fruitComboTimer--;
    if (state.fruitComboTimer === 0) state.fruitCombo = 0;
  }

  // 体力槽衰减（茄子附身加倍；云端奖励关里不消耗）
  const baseDrain = state.inBonus ? 0 : p.eggplantTimer > 0 ? 1.32 : p.skateboard ? 0.66 : 0.54;
  state.vitality = Math.max(0, state.vitality - baseDrain);
  if (state.vitality <= 300 && !state.lowVitalityWarned) {
    state.lowVitalityWarned = true;
    emit('lowVitality', {});
  } else if (state.vitality > 420) {
    state.lowVitalityWarned = false;
  }
  if (state.vitality <= 0) {
    triggerMiss(state, emit, 'vitality');
    return state;
  }

  // 更新动态平台；站在平台上时跟着它一起移动和升降
  tickPlatforms(stage, state.frame, {
    rideId: p.grounded ? p.rideId : null,
    x: p.x,
    minX: state.boss ? stage.bossArenaX + 12 : state.cameraX + 10,
    skateboard: p.skateboard,
  });
  if (p.rideId) {
    const ride = stage.platforms.find((pl) => pl.id === p.rideId);
    if (ride && p.grounded && platformSolid(ride)) {
      p.x += ride.dx || 0;
      p.y = ride.y;
    } else {
      p.rideId = null;
    }
  }

  // 处理移动输入（经典助跑加速 + 滑板自动前滑 + 冰原低摩擦）
  const left = Boolean(input.left);
  const right = Boolean(input.right);
  const jump = Boolean(input.jump);
  const attack = Boolean(input.attack);
  const jumpPressed = jump && !p.prevJump;
  const attackPressed = attack && !p.prevAttack;
  p.prevJump = jump;
  p.prevAttack = attack;

  if (p.tripTimer > 0) {
    p.vx *= 0.82;
  } else if (p.skateboard) {
    const onRaft = p.grounded && p.rideId && stage.platforms.some((pl) => pl.id === p.rideId && pl.kind === 'raft');
    const targetVx = onRaft ? (left ? -0.6 : right ? 0.9 : 0) : left ? 1.35 : right ? 2.55 : 2.05;
    p.vx += (targetVx - p.vx) * 0.18;
    p.dir = 1;
  } else {
    const runBoost = attack ? 1.32 : 1.0;
    const maxSpeed = 1.65 * runBoost;
    const slippery = !state.inBonus && themeAt(stage, p.x).slippery;
    const accel = slippery ? 0.08 : 0.2;
    const friction = slippery ? 0.94 : 0.8;
    if (right && !left) {
      p.vx = Math.min(maxSpeed, p.vx + accel);
      p.dir = 1;
    } else if (left && !right) {
      p.vx = Math.max(-maxSpeed, p.vx - accel);
      p.dir = -1;
    } else {
      p.vx *= friction;
      if (Math.abs(p.vx) < 0.04) p.vx = 0;
    }
  }

  // 跳跃缓冲 + 土狼时间，保证孩子操作顺畅
  if (jumpPressed) p.jumpBuffer = 8;
  else if (p.jumpBuffer > 0) p.jumpBuffer--;

  if (p.grounded) p.coyote = 6;
  else if (p.coyote > 0) p.coyote--;

  if (p.jumpBuffer > 0 && p.coyote > 0 && p.tripTimer === 0) {
    const speedBonus = Math.min(0.45, Math.abs(p.vx) * 0.16);
    p.vy = -(4.35 + speedBonus);
    p.grounded = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    emit('jump', { x: p.x, y: p.y, skate: p.skateboard });
  }

  // 可变跳高：松开跳跃键时收束上升速度
  if (!jump && p.vy < -1.8) {
    p.vy *= 0.72;
  }

  // 投掷自动跟踪武器（石斧 / 红火球）：同屏只有一把，打中、飞出屏幕或飞到尽头后才能扔下一把
  if (attackPressed && p.weapon && p.attackCooldown === 0 && p.tripTimer === 0 && state.projectiles.length === 0) {
    const isFire = p.weapon === 'fireball';
    const speed = isFire ? 4.2 : 3.55;
    state.projectiles.push({
      id: `pr-${state.frame}-${state.projectiles.length}`,
      kind: p.weapon,
      x: p.x + p.dir * 8,
      y: p.y - 16,
      vx: p.dir * speed,
      vy: -0.35,
      speed,
      dir: p.dir,
      rot: 0,
      life: isFire ? 115 : 105,
      alive: true,
    });
    p.throwTimer = 14;
    p.attackCooldown = isFire ? 12 : 14;
    emit('throw', { x: p.x, y: p.y - 16, kind: p.weapon });
  }

  // 物理积分、实心台阶侧墙阻挡与着陆判定
  const prevX = p.x;
  const prevY = p.y;
  p.vy = Math.min(5.2, p.vy + 0.19);
  p.x += p.vx;
  resolveGroundWalls(stage, p, prevX, prevY);
  p.y += p.vy;

  // 边界约束（不能倒退出镜头左边缘；云端奖励关按奖励关范围）
  const room = currentBonusRoom(state);
  const regionEnd = room ? room.x1 : stage.length;
  const minX = state.boss ? stage.bossArenaX + 12 : state.cameraX + 10;
  const maxX = state.boss ? stage.bossArenaX + VIEW_W - 14 : regionEnd - 12;
  if (p.x < minX) {
    p.x = minX;
    if (p.vx < 0) p.vx = 0;
  }
  if (p.x > maxX) {
    p.x = maxX;
    if (p.vx > 0) p.vx = 0;
  }

  p.grounded = false;
  p.rideId = null;
  if (p.vy >= 0) {
    const surface = findSupportingSurface(stage, p.x, prevY, p.y);
    if (surface) {
      p.y = surface.y;
      p.vy = 0;
      p.grounded = true;
      p.rideId = surface.platform ? surface.platform.id : null;
    }
  }

  if (p.grounded && Math.abs(p.vx) > 0.25) {
    p.runFrame += Math.abs(p.vx) * 0.095;
  } else if (p.grounded) {
    p.runFrame = 0;
  }

  // 跌入深渊（云端奖励关里掉下去直接回到主线，不扣命）
  if (p.y > VIEW_H + 22) {
    if (state.inBonus) {
      exitBonus(state, emit);
      return state;
    }
    triggerMiss(state, emit, 'pit');
    return state;
  }

  // 镜头横向推进（Boss 战期间锁在魔王舞台）
  if (state.boss) {
    const targetCam = Math.max(0, Math.min(stage.length - VIEW_W, stage.bossArenaX));
    state.cameraX += (targetCam - state.cameraX) * 0.18;
  } else {
    const desiredCam = p.x - 84;
    if (desiredCam > state.cameraX) {
      state.cameraX = Math.min(regionEnd - VIEW_W, desiredCam);
    }
  }

  // 云端奖励关：走到彩虹门回到主线；奖励关里不推进路标、不触发终点
  if (state.inBonus) {
    if (p.x >= room.exitX) {
      addScore(state, 2000, emit, { x: p.x, y: p.y - 30 });
      exitBonus(state, emit);
      return state;
    }
  }

  // 检查点推进
  for (let i = state.checkpointIndex + 1; !state.inBonus && i < stage.checkpoints.length; i++) {
    if (p.x >= stage.checkpoints[i].x) {
      state.checkpointIndex = i;
      emit('checkpoint', { index: stage.checkpoints[i].index, x: p.x, y: p.y - 24 });
      state.popups.push({ x: p.x, y: p.y - 28, text: `路标 ${stage.checkpoints[i].index}`, timer: 42 });
    }
  }

  // 走进下一段地貌：飘字报出新地貌名
  if (!state.inBonus) {
    const sec = sectionAt(stage, p.x);
    if (sec.index > state.sectionIndex) {
      state.sectionIndex = sec.index;
      const name = themeAt(stage, p.x).name;
      emit('section', { index: sec.index, themeId: sec.themeId, x: p.x, y: p.y - 40 });
      state.popups.push({ x: p.x + 40, y: p.y - 52, text: `来到${name}!`, timer: 96 });
    }
  }

  // 弹簧垫互动
  for (const sp of stage.springs) {
    if (sp.bounceTimer > 0) sp.bounceTimer--;
    if (p.vy >= 0 && Math.abs(p.x - sp.x) < 15 && Math.abs(p.y - (sp.y + 10)) < 12) {
      p.vy = -5.85;
      p.grounded = false;
      sp.bounceTimer = 18;
      emit('spring', { x: sp.x, y: sp.y });
    }
  }

  // 隐藏花盆彩蛋互动
  for (const pot of stage.pots) {
    if (pot.triggered) continue;
    if (Math.abs(p.x - pot.x) < 16 && Math.abs(p.y - (pot.y + 12)) < 20) {
      pot.triggered = true;
      state.vitality = MAX_VITALITY;
      addScore(state, 1000, emit, { x: pot.x, y: pot.y - 16 });
      emit('powerup', { x: pot.x, y: pot.y, kind: 'pot' });
    }
  }

  // 水果与牛奶收集
  for (const fr of stage.fruits) {
    if (fr.collected) continue;
    if (Math.abs(p.x - fr.x) < 14 && Math.abs(p.y - 12 - fr.y) < 16) {
      fr.collected = true;
      const info = FRUIT_DATA[fr.kind] || FRUIT_DATA.banana;
      state.vitality = Math.min(MAX_VITALITY, state.vitality + info.vitality);
      state.fruitCombo++;
      state.fruitComboTimer = 150;
      const bonus = state.fruitCombo >= 5 ? 50 : 0;
      addScore(state, info.score + bonus, emit, { x: fr.x, y: fr.y - 8 });
      // 吃水果也可缩短茄子附身时间
      if (p.eggplantTimer > 0) p.eggplantTimer = Math.max(0, p.eggplantTimer - 120);
      emit('fruit', { x: fr.x, y: fr.y, kind: fr.kind, combo: state.fruitCombo });
    }
  }

  // 彩蛋触碰/顶破（跳跃靠近隐藏蛋可显形，主角走过或撞击白蛋/紫蛋均可踢破）
  for (const egg of stage.eggs) {
    if (egg.opened) continue;
    const dx = Math.abs(p.x - egg.x);
    const dy = Math.abs(p.y - 12 - egg.y);
    if (egg.hidden && dx < 18 && dy < 24 && p.vy < 0) {
      egg.hidden = false;
      emit('eggReveal', { x: egg.x, y: egg.y });
    } else if (!egg.hidden && dx < 14 && dy < 16) {
      egg.opened = true;
      spawnEggPickup(state, egg);
      emit('eggCrack', { x: egg.x, y: egg.y, kind: egg.kind });
    }
  }

  // 道具拾取
  tickPickups(state);
  for (const pk of state.pickups) {
    if (pk.collected || pk.timer < 8) continue;
    if (Math.abs(p.x - pk.x) < 16 && Math.abs(p.y - 12 - pk.y) < 18) {
      pk.collected = true;
      switch (pk.kind) {
        case 'axe':
          if (p.weapon !== 'fireball') p.weapon = 'axe';
          addScore(state, 500, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'axe' });
          break;
        case 'fireball':
          p.weapon = 'fireball';
          addScore(state, 800, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'fireball' });
          break;
        case 'skateboard':
          p.skateboard = true;
          addScore(state, 500, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'skateboard' });
          break;
        case 'fairy':
          p.fairyTimer = 600; // 10 秒无敌守护
          addScore(state, 1000, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'fairy' });
          break;
        case 'bee':
          state.hasBee = true;
          addScore(state, 2000, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'bee' });
          break;
        case 'milk':
          state.vitality = MAX_VITALITY;
          addScore(state, 500, emit, { x: pk.x, y: pk.y - 12 });
          emit('fruit', { x: pk.x, y: pk.y, kind: 'milk' });
          break;
        case 'pepper':
          addScore(state, 1500, emit, { x: pk.x, y: pk.y - 12 });
          emit('powerup', { x: pk.x, y: pk.y, kind: 'pepper' });
          break;
        case 'one_up':
          state.lives = Math.min(99, state.lives + 1);
          emit('oneUp', { x: pk.x, y: pk.y });
          state.popups.push({ x: pk.x, y: pk.y - 14, text: '1UP!', timer: 50 });
          break;
        case 'warp':
          addScore(state, 500, emit, { x: pk.x, y: pk.y - 12 });
          enterBonus(state, emit, pk.room ?? 0);
          break;
        case 'eggplant':
          if (p.fairyTimer <= 0) {
            p.eggplantTimer = 420;
            emit('eggplant', { x: pk.x, y: pk.y });
            state.popups.push({ x: pk.x, y: pk.y - 14, text: '坏茄子!', timer: 48 });
          }
          break;
        default:
          break;
      }
    }
  }
  state.pickups = state.pickups.filter((pk) => !pk.collected);

  // 绊脚大石头碰撞（绊倒扣 3 格体力，不直接掉命，还原初代招牌机制）
  for (const rk of stage.rocks) {
    if (!rk.alive) continue;
    if (Math.abs(p.x - rk.x) < 12 && Math.abs(p.y - 8 - rk.y) < 12) {
      if (p.fairyTimer > 0) {
        rk.alive = false;
        emit('rockBreak', { x: rk.x, y: rk.y });
      } else if (p.skateboard) {
        rk.alive = false;
        triggerMiss(state, emit, 'hit'); // 滑板挡下并碎裂
      } else if (stumble(state, emit, rk.x, rk.y)) {
        return state;
      }
    }
  }

  // 场景机关：落石、椰子、冰柱、水滴、喷火、瀑布、滚石
  const hazardEffect = tickHazards(state, emit);
  if (state.phase !== 'play') return state;
  if (hazardEffect && p.fairyTimer <= 0) {
    if (hazardEffect === 'miss') {
      if (p.invuln === 0) {
        triggerMiss(state, emit, 'hit');
        return state;
      }
    } else if (stumble(state, emit, p.x, p.y - 12, 220)) {
      return state;
    }
  }

  // 更新武器弹道、敌人与大魔王
  tickProjectiles(state, emit, (dmg) => {
    const defeated = damageBoss(state, dmg, emit);
    if (defeated) {
      if (state.score > state.hiScore) state.hiScore = state.score;
      state.phase = 'stageClear';
      state.phaseTimer = 110;
      emit('stageClear', { stageIndex: state.stageIndex, area: stage.area, boss: true });
    }
  });

  tickEnemies(state);
  for (const en of stage.enemies) {
    if (!en.alive) continue;
    if (Math.abs(p.x - en.x) < 13 && Math.abs(p.y - 12 - en.y) < 15) {
      if (p.fairyTimer > 0) {
        en.alive = false;
        const pts = ENEMY_SCORES[en.type] || 200;
        addScore(state, pts, emit, { x: en.x, y: en.y - 10 });
        emit('enemyKill', { x: en.x, y: en.y, score: pts, enemyType: en.type });
      } else if (p.invuln === 0) {
        triggerMiss(state, emit, 'hit');
        return state;
      }
    }
  }

  // 走到关底触发魔王战
  syncScoreMilestones(state, emit);
  if (state.inBonus) return state;
  if (!state.boss && p.x >= stage.goalX) {
    state.boss = createBoss(stage.area, stage.bossArenaX);
    emit('bossAppear', { area: stage.area, name: state.boss.name });
  }
  if (state.boss) {
    tickBoss(state, emit);
    // 魔王招式伤害判定（预告期只显示落点，不伤人；火柱和落雷生效期间持续判定）
    for (const shot of state.bossShots) {
      if (!shotHurts(shot)) continue;
      const hw = (shot.w ?? 14) / 2 + 5;
      const hh = (shot.h ?? 14) / 2 + 8;
      if (Math.abs(p.x - shot.x) < hw && Math.abs(p.y - 12 - shot.y) < hh) {
        if (shot.kind !== 'pillar' && shot.kind !== 'bolt') shot.alive = false;
        if (p.fairyTimer <= 0 && p.invuln === 0) {
          triggerMiss(state, emit, 'hit');
          return state;
        }
      }
    }
    // 魔王本体碰撞判定
    if (!state.boss.defeated && Math.abs(p.x - state.boss.x) < 18 && Math.abs(p.y - 14 - (state.boss.y - 10)) < 24) {
      if (p.fairyTimer <= 0 && p.invuln === 0) {
        triggerMiss(state, emit, 'hit');
        return state;
      }
    }
  }

  return state;
}

export function encodeIslandGame(state) {
  const snapshot = { ...state, events: [] };
  return JSON.stringify(snapshot);
}

// 第 1、2 版存档按 32 个小关计关：第 N 小关落到第 ⌊N/4⌋ 座岛那一段地貌的开头，
// 保留分数、命数、角色、武器与小蜜蜂，按新的整条长关重开
function migrateSmallStageSave(old) {
  const small = Math.max(0, Math.min(TOTAL_STAGES * SECTIONS_PER_STAGE - 1, old.stageIndex | 0));
  const next = newIslandGame({
    hero: HEROES[old.hero] ? old.hero : 'sister',
    startStage: Math.floor(small / SECTIONS_PER_STAGE),
    hiScore: old.hiScore,
  });
  next.score = Math.max(0, Number(old.score) || 0);
  next.lives = old.lives > 0 ? old.lives : INITIAL_LIVES;
  next.hasBee = Boolean(old.hasBee);
  next.frame = Math.max(0, old.frame | 0);
  next.nextExtraLifeIndex = Math.max(0, old.nextExtraLifeIndex | 0);
  const weapon = old.player?.weapon === 'fireball' ? 'fireball' : 'axe';
  const sectionX = next.stage.sections[small % SECTIONS_PER_STAGE].x0;
  const cps = next.stage.checkpoints;
  let cpIndex = 0;
  for (let i = 0; i < cps.length; i++) {
    if (cps[i].x <= sectionX + 400) cpIndex = i;
  }
  next.checkpointIndex = cpIndex;
  respawnAtCheckpoint(next);
  next.player.weapon = weapon;
  if (old.phase === 'ending') next.phase = 'ending';
  return next;
}

export function decodeIslandGame(raw) {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || !parsed.player || !parsed.stage) return null;
    if (parsed.version === 1 || parsed.version === 2) return migrateSmallStageSave(parsed);
    if (parsed.version !== SAVE_VERSION) return null;
    if (!HEROES[parsed.hero]) parsed.hero = 'sister';
    if (!parsed.player.weapon) parsed.player.weapon = 'axe';
    for (const key of ['segments', 'checkpoints', 'sections']) {
      if (!Array.isArray(parsed.stage[key]) || parsed.stage[key].length === 0) return null;
    }
    for (const key of ['platforms', 'springs', 'fruits', 'eggs', 'rocks', 'enemies', 'pots', 'hazards', 'decorations', 'bonusRooms']) {
      if (!Array.isArray(parsed.stage[key])) parsed.stage[key] = [];
    }
    if (parsed.inBonus && !parsed.stage.bonusRooms[parsed.inBonus.room]) parsed.inBonus = null;
    parsed.sectionIndex = Math.max(0, parsed.sectionIndex | 0);
    const meta = getStageMeta(parsed.stageIndex ?? 0);
    parsed.stage.themeId = meta.themeId;
    parsed.stage.theme = meta.theme;
    parsed.events = [];
    parsed.popups = Array.isArray(parsed.popups) ? parsed.popups : [];
    parsed.bossShots = Array.isArray(parsed.bossShots) ? parsed.bossShots : [];
    parsed.projectiles = Array.isArray(parsed.projectiles) ? parsed.projectiles : [];
    parsed.pickups = Array.isArray(parsed.pickups) ? parsed.pickups : [];
    return parsed;
  } catch {
    return null;
  }
}
