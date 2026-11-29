// FC 初代《冒险岛》道具数值、水果分值、小怪 AI 与投掷物逻辑。

import { GROUND_Y, VIEW_H, VIEW_W, findGroundYAt } from './stages.js';

export const FRUIT_DATA = Object.freeze({
  banana: { name: '香蕉', vitality: 240, score: 50, cell: 0 },
  apple: { name: '苹果', vitality: 280, score: 100, cell: 1 },
  pineapple: { name: '菠萝', vitality: 340, score: 200, cell: 2 },
  watermelon: { name: '西瓜', vitality: 380, score: 300, cell: 3 },
  melon: { name: '草莓', vitality: 320, score: 250, cell: 4 },
  milk: { name: '牛奶', vitality: 1600, score: 500, cell: 5 },
});

export const ENEMY_SCORES = Object.freeze({
  snail: 100,
  snake: 200,
  frog: 200,
  spider: 300,
  crow: 300,
  bat: 300,
  fish: 300,
  octopus: 400,
  fire: 200,
  boulder: 500,
  skull: 500,
});

// 营火和滚石需要火球才能一击击毁（石斧对营火无效，还原初代设定）
export function canWeaponHitEnemy(weaponType, enemyType) {
  if (enemyType === 'fire') return weaponType === 'fireball';
  return true;
}

export function tickPlatforms(stage, frame) {
  for (const pl of stage.platforms) {
    if (!pl.moving) continue;
    const prevX = pl.x;
    const prevY = pl.y;
    const offset = Math.sin(frame * pl.speed + pl.phase) * pl.range;
    if (pl.axis === 'x') pl.x = pl.baseX + offset;
    else pl.y = pl.baseY + offset;
    pl.dx = pl.x - prevX;
    pl.dy = pl.y - prevY;
  }
}

export function tickEnemies(state) {
  const { stage, cameraX } = state;
  const minActive = cameraX - 48;
  const maxActive = cameraX + VIEW_W + 72;

  for (const en of stage.enemies) {
    if (!en.alive) continue;
    if (en.x < minActive || en.x > maxActive) continue;
    en.timer++;

    switch (en.type) {
      case 'snail': {
        en.x += en.vx;
        en.y = findGroundYAt(stage.segments, en.x) - 12;
        if (Math.abs(en.x - en.baseX) > 42) {
          en.vx = -en.vx;
          en.dir = Math.sign(en.vx) || -1;
        }
        break;
      }
      case 'snake': {
        en.x += Math.sin(en.timer * 0.04) * 0.4;
        en.y = findGroundYAt(stage.segments, en.x) - 14;
        en.dir = state.player.x < en.x ? -1 : 1;
        break;
      }
      case 'frog': {
        const gY = findGroundYAt(stage.segments, en.x) - 12;
        if (en.y >= gY && en.vy >= 0) {
          en.y = gY;
          en.vy = 0;
          if (en.timer % 75 === 0) {
            en.vy = -3.4;
            en.vx = state.player.x < en.x ? -0.9 : 0.9;
            en.dir = Math.sign(en.vx);
          } else {
            en.vx = 0;
          }
        } else {
          en.vy += 0.16;
          en.x += en.vx;
          en.y += en.vy;
        }
        break;
      }
      case 'spider': {
        en.y = en.baseY + Math.sin(en.timer * 0.055) * 34;
        break;
      }
      case 'crow': {
        en.x -= 1.05;
        en.y = en.baseY + Math.sin(en.timer * 0.08) * 18;
        en.dir = -1;
        break;
      }
      case 'bat': {
        en.x -= 0.95;
        en.y = en.baseY + Math.cos(en.timer * 0.09) * 22;
        en.dir = -1;
        break;
      }
      case 'fish': {
        en.y += en.vy;
        en.vy += 0.12;
        if (en.y > VIEW_H + 18) {
          en.y = VIEW_H + 18;
          en.vy = en.timer % 96 < 4 ? -4.3 : 0;
        }
        break;
      }
      case 'octopus': {
        en.x += en.vx * 0.7;
        en.y = en.baseY - Math.abs(Math.sin(en.timer * 0.065)) * 28;
        if (Math.abs(en.x - en.baseX) > 48) {
          en.vx = -en.vx;
          en.dir = Math.sign(en.vx) || -1;
        }
        break;
      }
      case 'fire': {
        // 固定营火，跳越或用火球扑灭
        break;
      }
      case 'boulder': {
        en.x += en.vx;
        en.y = findGroundYAt(stage.segments, en.x) - 13;
        en.rot = (en.rot || 0) - 0.15;
        if (en.x < cameraX - 40) en.alive = false;
        break;
      }
      case 'skull': {
        en.x += en.vx;
        en.y = findGroundYAt(stage.segments, en.x) - 14;
        if (Math.abs(en.x - en.baseX) > 64) {
          en.vx = -en.vx;
          en.dir = Math.sign(en.vx) || -1;
        }
        break;
      }
      default:
        break;
    }
  }
}

export function spawnEggPickup(state, egg) {
  const pickup = {
    id: `pk-${egg.id}`,
    kind: egg.reward,
    x: egg.x,
    y: egg.y - 6,
    vy: -1.8,
    collected: false,
    timer: 0,
  };
  state.pickups.push(pickup);
}

export function tickPickups(state) {
  for (const pk of state.pickups) {
    if (pk.collected) continue;
    pk.timer++;
    const groundY = findGroundYAt(state.stage.segments, pk.x) - 12;
    pk.vy = Math.min(3.5, pk.vy + 0.16);
    pk.y += pk.vy;
    if (pk.y >= groundY) {
      pk.y = groundY;
      pk.vy = 0;
    }
  }
}

function findHomingTarget(state, pr) {
  const { stage, cameraX } = state;
  const minX = cameraX - 20;
  const maxX = cameraX + VIEW_W + 36;
  const maxRangeSq = 230 * 230;
  let best = null;
  let bestScore = Infinity;

  // 优先追踪可见范围内、可被当前武器命中的活跃怪物
  for (const en of stage.enemies) {
    if (!en.alive) continue;
    if (!canWeaponHitEnemy(pr.kind, en.type)) continue;
    if (en.x < minX || en.x > maxX || en.y < -16 || en.y > VIEW_H + 18) continue;
    const dx = en.x - pr.x;
    const dy = en.y - pr.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxRangeSq) continue;
    // 轻微优先锁定前进方向上的敌人，但身后靠近的怪也能回旋追击
    const behindPenalty = dx * pr.vx + dy * pr.vy < 0 ? 1.45 : 1;
    const score = distSq * behindPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = { x: en.x, y: en.y };
    }
  }

  // 魔王战中自动锁定大魔王弱点
  if (state.boss && !state.boss.defeated) {
    const bx = state.boss.x;
    const by = state.boss.y - 12;
    const dx = bx - pr.x;
    const dy = by - pr.y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= maxRangeSq && distSq < bestScore) {
      best = { x: bx, y: by };
    }
  }

  return best;
}

export function tickProjectiles(state, emit, onHitBoss) {
  const { stage, cameraX } = state;

  for (const pr of state.projectiles) {
    if (!pr.alive) continue;

    // 弧线自动跟踪锁定目标（无目标时沿当前方向直飞并持续重新寻敌）
    const speed = pr.speed || (pr.kind === 'fireball' ? 4.2 : 3.55);
    const target = findHomingTarget(state, pr);
    if (target) {
      const curAngle = Math.atan2(pr.vy, pr.vx);
      const wantAngle = Math.atan2(target.y - pr.y, target.x - pr.x);
      let diff = wantAngle - curAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = pr.kind === 'fireball' ? 0.17 : 0.21;
      const nextAngle = curAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
      pr.vx = Math.cos(nextAngle) * speed;
      pr.vy = Math.sin(nextAngle) * speed;
      pr.dir = pr.vx >= 0 ? 1 : -1;
    } else {
      // 无目标时保持平滑直飞，轻微归平垂直速度
      pr.vy *= 0.94;
      const len = Math.hypot(pr.vx, pr.vy) || 1;
      pr.vx = (pr.vx / len) * speed;
      pr.vy = (pr.vy / len) * speed;
    }

    pr.x += pr.vx;
    pr.y += pr.vy;
    pr.rot += 0.38 * pr.dir;
    if (typeof pr.life === 'number') {
      pr.life--;
      if (pr.life <= 0) {
        pr.alive = false;
        continue;
      }
    }

    if (pr.x < cameraX - 28 || pr.x > cameraX + VIEW_W + 32 || pr.y < -28 || pr.y > VIEW_H + 28) {
      pr.alive = false;
      continue;
    }

    // 投掷物显形并敲开蛋
    for (const egg of stage.eggs) {
      if (egg.opened) continue;
      if (Math.abs(pr.x - egg.x) < 16 && Math.abs(pr.y - egg.y) < 18) {
        if (egg.hidden) {
          egg.hidden = false;
          emit('eggReveal', { x: egg.x, y: egg.y });
        }
        egg.hits++;
        pr.alive = false;
        if (egg.hits >= 1) {
          egg.opened = true;
          spawnEggPickup(state, egg);
          emit('eggCrack', { x: egg.x, y: egg.y, kind: egg.kind });
        }
        break;
      }
    }
    if (!pr.alive) continue;

    // 击碎石头（火球必碎，圆月弯刀可碎碎石）
    for (const rk of stage.rocks) {
      if (!rk.alive) continue;
      if (Math.abs(pr.x - rk.x) < 14 && Math.abs(pr.y - rk.y) < 14) {
        if (pr.kind === 'fireball' || rk.breakable) {
          rk.alive = false;
          state.score += 100;
          emit('rockBreak', { x: rk.x, y: rk.y });
        } else {
          emit('clink', { x: rk.x, y: rk.y });
        }
        pr.alive = false;
        break;
      }
    }
    if (!pr.alive) continue;

    // 命中并打爆敌怪
    for (const en of stage.enemies) {
      if (!en.alive) continue;
      if (Math.abs(pr.x - en.x) < 18 && Math.abs(pr.y - en.y) < 18) {
        pr.alive = false;
        if (!canWeaponHitEnemy(pr.kind, en.type)) {
          emit('clink', { x: en.x, y: en.y });
          break;
        }
        const dmg = pr.kind === 'fireball' ? 2 : 1;
        en.hp -= dmg;
        if (en.hp <= 0) {
          en.alive = false;
          const pts = ENEMY_SCORES[en.type] || 200;
          state.score += pts;
          state.popups.push({ x: en.x, y: en.y - 12, text: `+${pts}`, timer: 34 });
          emit('enemyKill', { x: en.x, y: en.y, score: pts, enemyType: en.type });
        } else {
          emit('clink', { x: en.x, y: en.y });
        }
        break;
      }
    }
    if (!pr.alive) continue;

    // 命中大魔王
    if (state.boss && !state.boss.defeated) {
      const b = state.boss;
      if (Math.abs(pr.x - b.x) < 22 && Math.abs(pr.y - (b.y - 12)) < 28) {
        pr.alive = false;
        onHitBoss(pr.kind === 'fireball' ? 2 : 1);
      }
    }
  }

  state.projectiles = state.projectiles.filter((p) => p.alive);
}

export function defaultGroundY() {
  return GROUND_Y;
}
