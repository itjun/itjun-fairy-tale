// FC 初代《冒险岛》道具数值、水果分值、小怪 AI 与投掷物逻辑。

import { GROUND_Y, VIEW_H, VIEW_W, findGroundYAt } from './stages.js';

export const FRUIT_DATA = Object.freeze({
  banana: { name: '香蕉', vitality: 240, score: 50, cell: 0 },
  apple: { name: '苹果', vitality: 280, score: 100, cell: 1 },
  pineapple: { name: '甜瓜', vitality: 340, score: 200, cell: 2 },
  watermelon: { name: '番茄', vitality: 380, score: 300, cell: 3 },
  melon: { name: '胡萝卜', vitality: 320, score: 250, cell: 4 },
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

export function platformSolid(pl) {
  return !(pl.kind === 'crumble' && (pl.crumble === 'fall' || pl.crumble === 'gone'));
}

// 木筏每到一岸停靠这么多帧，再往对岸漂（到对岸多等一会儿，方便稳稳上岸）
const RAFT_DWELL = 66;
const RAFT_ARRIVE_DWELL = 78;
// 踩滑板停不下来：滑板主角进到出发岸前这段距离，木筏掉头赶回岸边等她
const RAFT_SUMMON_RANGE = 420;

// player：玩家上一帧站着的平台 rideId、脚下 x、不能再往左的 minX（镜头不倒退）和是否踩着滑板，
// 用来让站上去的木筏早点出发、载人回漂时不把人带出画面左边、接滑板主角上船，以及让碎石台开裂
export function tickPlatforms(stage, frame, player = null) {
  for (const pl of stage.platforms) {
    const prevX = pl.x;
    const prevY = pl.y;
    const ridden = player?.rideId === pl.id;
    if (pl.kind === 'raft') {
      const summoned =
        !ridden && player?.skateboard && player.x < pl.startX + 4 && player.x > pl.startX - RAFT_SUMMON_RANGE;
      if (pl.mode === 'dock') {
        pl.timer = summoned ? 0 : pl.timer + 1;
        if (pl.timer > (ridden ? 16 : RAFT_DWELL)) {
          pl.mode = 'go';
          pl.timer = 0;
        }
      } else if (pl.mode === 'go') {
        pl.x = Math.min(pl.endX, pl.x + pl.speed);
        if (summoned) {
          pl.mode = 'back';
          pl.timer = 0;
        } else if (pl.x >= pl.endX) {
          pl.mode = 'arrive';
          pl.timer = 0;
        }
      } else if (pl.mode === 'arrive') {
        pl.timer++;
        if (summoned || pl.timer > RAFT_ARRIVE_DWELL) {
          pl.mode = 'back';
          pl.timer = 0;
        }
      } else if (pl.mode === 'back') {
        const held = ridden && player.x - pl.speed < player.minX;
        const pace = ridden ? 1 : summoned ? 2 : 1.5;
        if (!held) pl.x = Math.max(pl.startX, pl.x - pl.speed * pace);
        if (pl.x <= pl.startX) {
          pl.mode = 'dock';
          pl.timer = 0;
        }
      }
      pl.bob = Math.sin(frame * 0.08 + pl.startX) * 1.2;
    } else if (pl.kind === 'crumble') {
      if (pl.crumble === 'solid') {
        if (ridden) {
          pl.crumble = 'shake';
          pl.timer = 28;
        }
      } else if (pl.crumble === 'shake') {
        pl.timer--;
        if (pl.timer <= 0) {
          pl.crumble = 'fall';
          pl.vy = 0;
        }
      } else if (pl.crumble === 'fall') {
        pl.vy = Math.min(4, (pl.vy || 0) + 0.22);
        pl.y += pl.vy;
        if (pl.y > VIEW_H + 30) {
          pl.crumble = 'gone';
          pl.timer = 210;
        }
      } else if (pl.crumble === 'gone') {
        pl.timer--;
        if (pl.timer <= 0) {
          pl.crumble = 'solid';
          pl.y = pl.baseY;
        }
      }
    } else if (pl.moving) {
      const offset = Math.sin(frame * pl.speed + pl.phase) * pl.range;
      if (pl.axis === 'x') pl.x = pl.baseX + offset;
      else pl.y = pl.baseY + offset;
    }
    pl.dx = pl.x - prevX;
    pl.dy = pl.y - prevY;
  }
}

// 地面段与可站平台中，位于 (x, y) 下方最近的落脚面高度
export function surfaceBelow(stage, x, y) {
  let best = null;
  for (const s of stage.segments) {
    if (x >= s.x && x <= s.x + s.w && s.y >= y - 2 && (best === null || s.y < best)) best = s.y;
  }
  for (const pl of stage.platforms) {
    if (!platformSolid(pl)) continue;
    if (x >= pl.x && x <= pl.x + pl.w && pl.y >= y - 2 && (best === null || pl.y < best)) best = pl.y;
  }
  return best;
}

const FALLING_HAZARDS = new Set(['fallRock', 'coconut', 'icicle']);
export const FLAME_HEIGHT = 64;

export function isFallingHazard(hz) {
  return FALLING_HAZARDS.has(hz.type);
}

// 机关时序：喷火、水滴、瀑布按关卡帧数循环，停在暂停时；落石类由玩家靠近触发
export function hazardPhase(hz, frame) {
  const t = (frame + (hz.offset || 0)) % hz.period;
  if (hz.type === 'flame') {
    if (t < 80) return { phase: 'idle', t };
    if (t < 120) return { phase: 'warn', t: t - 80 };
    return { phase: 'active', t: t - 120 };
  }
  if (hz.type === 'gush') {
    if (t < 110) return { phase: 'idle', t };
    if (t < 140) return { phase: 'warn', t: t - 110 };
    return { phase: 'active', t: t - 140 };
  }
  if (hz.type === 'drip') {
    const fallDur = Math.ceil((hz.groundY - hz.topY) / 3.2);
    const fallStart = hz.period - fallDur;
    if (t < fallStart - 30) return { phase: 'idle', t };
    if (t < fallStart) return { phase: 'warn', t: t - (fallStart - 30) };
    return { phase: 'active', t: t - fallStart, y: hz.topY + (t - fallStart) * 3.2 };
  }
  return { phase: 'idle', t };
}

/**
 * 推进所有机关并返回本帧对玩家造成的效果：'miss'（掉一命）、'trip'（绊倒扣体力）或 null。
 */
export function tickHazards(state, emit) {
  const { stage, player: p, cameraX, frame } = state;
  let effect = null;
  const hit = (kind) => {
    if (kind === 'miss' || !effect) effect = kind;
  };
  const bodyTop = p.y - 26;

  for (const hz of stage.hazards) {
    const onScreen = hz.x > cameraX - 60 && hz.x < cameraX + VIEW_W + 80;
    if (isFallingHazard(hz)) {
      if (hz.state === 'idle') {
        if (p.x > hz.x - hz.trigger && p.x < hz.x + 40) {
          hz.state = 'warn';
          hz.timer = hz.type === 'coconut' ? 30 : 36;
          emit('hazardWarn', { x: hz.x, y: hz.topY, kind: hz.type });
        }
      } else if (hz.state === 'warn') {
        hz.timer--;
        if (hz.timer <= 0) {
          hz.state = 'fall';
          hz.vy = 0.5;
        }
      } else if (hz.state === 'fall') {
        hz.vy = Math.min(6, hz.vy + 0.3);
        hz.fy += hz.vy;
        if (Math.abs(p.x - hz.x) < 12 && hz.fy + 8 > bodyTop && hz.fy - 8 < p.y) {
          hz.state = 'done';
          emit('rockBreak', { x: hz.x, y: hz.fy });
          hit(hz.type === 'fallRock' ? 'miss' : 'trip');
        } else if (hz.fy >= hz.groundY - 8) {
          hz.state = 'done';
          hz.fy = hz.groundY - 8;
          emit('hazardLand', { x: hz.x, y: hz.groundY - 6, kind: hz.type });
        }
      }
      continue;
    }

    if (!onScreen) continue;
    if (hz.type === 'drip') {
      const ph = hazardPhase(hz, frame);
      const cycle = Math.floor((frame + hz.offset) / hz.period);
      if (ph.phase === 'active' && hz.hitCycle !== cycle && Math.abs(p.x - hz.x) < 9 && ph.y + 5 > bodyTop && ph.y - 5 < p.y) {
        hz.hitCycle = cycle;
        emit('splash', { x: hz.x, y: ph.y });
        hit('trip');
      }
    } else if (hz.type === 'flame') {
      const ph = hazardPhase(hz, frame);
      if (ph.phase === 'warn' && ph.t === 0) emit('hazardWarn', { x: hz.x, y: hz.groundY, kind: 'flame' });
      if (ph.phase === 'active') {
        if (ph.t === 0) emit('flame', { x: hz.x, y: hz.groundY });
        if (Math.abs(p.x - hz.x) < 10 && p.y > hz.groundY - FLAME_HEIGHT) hit('miss');
      }
    } else if (hz.type === 'gush') {
      const ph = hazardPhase(hz, frame);
      if (ph.phase === 'active' && Math.abs(p.x - hz.x) < 16 && p.y > hz.groundY - 120) {
        p.x -= 0.95;
        if (ph.t % 20 === 0) emit('splash', { x: p.x, y: p.y - 10 });
      }
    } else if (hz.type === 'boulderGen') {
      if (p.x > hz.x - 280 && p.x < hz.x - 8) {
        hz.timer--;
        const alive = stage.enemies.filter((e) => e.alive && e.genId === hz.id).length;
        if (hz.timer <= 0 && alive < 2) {
          hz.timer = hz.period;
          stage.enemies.push({
            id: `${hz.id}-b${hz.spawned++}`,
            type: 'boulder',
            skin: hz.skin,
            x: hz.x,
            y: hz.groundY - 13,
            baseX: hz.x,
            baseY: hz.groundY - 13,
            vx: -1.25,
            vy: 0,
            dir: -1,
            hp: 2,
            alive: true,
            timer: 0,
            genId: hz.id,
          });
          emit('hazardWarn', { x: hz.x, y: hz.groundY - 20, kind: 'boulder' });
        }
      }
    }
  }
  return effect;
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
    ...(egg.room != null ? { room: egg.room } : {}),
  };
  state.pickups.push(pickup);
}

export function tickPickups(state) {
  for (const pk of state.pickups) {
    if (pk.collected) continue;
    pk.timer++;
    const surface = surfaceBelow(state.stage, pk.x, pk.y + 10);
    const groundY = (surface ?? findGroundYAt(state.stage.segments, pk.x)) - 12;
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
  // 搜索半径 300：石斧飞得远一些也能锁到屏幕里的怪（2026-12-01 反馈：原来 230 太窄，常常追不到）
  const maxRangeSq = 300 * 300;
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
      // 石斧转弯更明显（0.3 弧度/帧），让孩子看得出是在追
      const maxTurn = pr.kind === 'fireball' ? 0.17 : 0.3;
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

    // 打碎正在下落的落石、椰子和冰柱
    for (const hz of stage.hazards) {
      if (!isFallingHazard(hz) || (hz.state !== 'fall' && hz.state !== 'warn')) continue;
      const hy = hz.state === 'fall' ? hz.fy : hz.topY;
      if (Math.abs(pr.x - hz.x) < 14 && Math.abs(pr.y - hy) < 14) {
        hz.state = 'done';
        hz.fy = hy;
        state.score += 100;
        emit('rockBreak', { x: hz.x, y: hy });
        pr.alive = false;
        break;
      }
    }
    if (!pr.alive) continue;

    // 击碎石头（火球必碎，石斧可碎碎石）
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
