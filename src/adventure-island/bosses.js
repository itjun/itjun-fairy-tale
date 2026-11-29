// FC 初代《冒险岛》8 大区域「换头大魔王」配置与战斗行为逻辑。
// 每大关第 4 小关终点触发魔王战，Area 1～8 依次更换彩笔面具头与弹道节奏。

import { GROUND_Y, VIEW_W } from './stages.js';

export const BOSS_PROFILES = Object.freeze([
  { area: 1, name: '丛林酋长魔王', headIndex: 0, maxHp: 8, fireInterval: 82, doubleShot: false, moveSpeed: 0.45, score: 5000 },
  { area: 2, name: '珊瑚海螺魔王', headIndex: 1, maxHp: 10, fireInterval: 74, doubleShot: false, moveSpeed: 0.52, score: 10000 },
  { area: 3, name: '晶石洞窟魔王', headIndex: 2, maxHp: 12, fireInterval: 68, doubleShot: false, moveSpeed: 0.58, score: 15000 },
  { area: 4, name: '极地冰冠魔王', headIndex: 3, maxHp: 14, fireInterval: 64, doubleShot: true, moveSpeed: 0.62, score: 20000 },
  { area: 5, name: '火山焰面魔王', headIndex: 4, maxHp: 16, fireInterval: 60, doubleShot: true, moveSpeed: 0.68, score: 25000 },
  { area: 6, name: '雷云羽冠魔王', headIndex: 5, maxHp: 18, fireInterval: 56, doubleShot: true, moveSpeed: 0.72, score: 30000 },
  { area: 7, name: '暗影骨面魔王', headIndex: 6, maxHp: 20, fireInterval: 52, doubleShot: true, moveSpeed: 0.76, score: 35000 },
  { area: 8, name: '终极炎龙大魔王', headIndex: 7, maxHp: 24, fireInterval: 48, doubleShot: true, moveSpeed: 0.82, score: 50000 },
]);

export function createBoss(area, arenaX) {
  const profile = BOSS_PROFILES[Math.max(0, Math.min(7, area - 1))];
  return {
    ...profile,
    hp: profile.maxHp,
    x: arenaX + VIEW_W - 56,
    y: GROUND_Y - 26,
    minX: arenaX + VIEW_W - 104,
    maxX: arenaX + VIEW_W - 36,
    dir: -1,
    fireTimer: 54,
    telegraph: 0,
    hurtTimer: 0,
    defeated: false,
    headFly: null,
  };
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

  // 左右踱步
  boss.x += boss.dir * boss.moveSpeed;
  if (boss.x <= boss.minX) {
    boss.x = boss.minX;
    boss.dir = 1;
  } else if (boss.x >= boss.maxX) {
    boss.x = boss.maxX;
    boss.dir = -1;
  }

  // 出招预告与投掷火球
  if (boss.telegraph > 0) {
    boss.telegraph--;
    if (boss.telegraph === 0) {
      const speed = 2.0 + boss.area * 0.12;
      state.bossShots.push({
        id: `bf-${state.frame}-${state.bossShots.length}`,
        x: boss.x - 16,
        y: boss.y - 6,
        vx: -speed,
        vy: 0,
        alive: true,
      });
      if (boss.doubleShot) {
        state.bossShots.push({
          id: `bf-${state.frame}-${state.bossShots.length}-hi`,
          x: boss.x - 16,
          y: boss.y - 24,
          vx: -speed * 0.92,
          vy: 0.18,
          alive: true,
        });
      }
      emit('bossShoot', { x: boss.x - 16, y: boss.y - 8 });
      boss.fireTimer = boss.fireInterval;
    }
  } else {
    boss.fireTimer--;
    if (boss.fireTimer <= 0) {
      boss.telegraph = 22; // 约 0.37 秒清晰举手蓄力预告
    }
  }

  // 更新魔王火球
  for (const shot of state.bossShots) {
    if (!shot.alive) continue;
    shot.x += shot.vx;
    shot.y += shot.vy;
    if (shot.x < state.cameraX - 24 || shot.y > GROUND_Y + 24) {
      shot.alive = false;
    }
  }
  state.bossShots = state.bossShots.filter((s) => s.alive);
}

export function damageBoss(state, dmg, emit) {
  const boss = state.boss;
  if (!boss || boss.defeated) return false;
  boss.hp = Math.max(0, boss.hp - dmg);
  boss.hurtTimer = 14;
  emit('bossHit', { x: boss.x, y: boss.y - 16, dmg });
  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.headFly = { x: boss.x, y: boss.y - 20, vx: 1.4, vy: -3.8, rot: 0 };
    state.bossShots = [];
    state.score += boss.score;
    emit('bossDefeat', { x: boss.x, y: boss.y - 14, score: boss.score });
    return true;
  }
  return false;
}
