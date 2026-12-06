// 9 类小怪 + 南瓜头 + 幽灵 + Boss 召唤怪 AI 与敌人弹幕逻辑。
// 2026-12-05：加入四种新小怪（冰盾兵、弹簧怪、云朵怪、分身史莱姆），并让小怪和机关平台互动：
// 升降台会带着它们走、传送带会推着它们走、它们会把碎冰踩塌、踩到弹簧云会被弹起来；岩浆对小怪只是普通地面。

import { WALL_LEFT, WALL_RIGHT, findSupport, findSupportY, resolveWallX, slopeAt } from './floors.js';
import { carryByPlatform, landOnPlatform, lavaAt } from './gimmicks.js';
import { nextRng, spawnPopup } from './items.js';
import { clashRemainingShotsWithHazards } from './snowball.js';

/** 一只小怪要挨多少雪片才会冻成雪球。 */
export function freezeNeedOf(kind) {
  return kind === 'slimeSmall' ? 5 : 9;
}

export function makeEnemy(s, kind, x, y, dir = 1, extra = {}) {
  return {
    id: ++s.serial,
    kind,
    x,
    y,
    baseY: y,
    vx: 0,
    vy: 0,
    dir: dir || 1,
    snow: 0,
    thawTimer: 0,
    aiTimer: Math.floor(nextRng(s) * 40),
    spinTimer: 0,
    chargeTimer: 0,
    rollTimer: 0,
    fuseTimer: kind === 'bombJoe' ? 300 : 0,
    onGround: false,
    onLava: false,
    groundIdx: null,
    freezeNeed: freezeNeedOf(kind),
    hopTimer: 0,
    lastHitOwner: 0,
    lastHitFrame: 0,
    ...extra,
  };
}

export function nearestPlayer(s, x, y) {
  let best = null;
  let dist = Infinity;
  for (const p of s.players) {
    if (!p.active || p.state !== 'alive') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < dist) {
      dist = d;
      best = p;
    }
  }
  return best || s.players[0];
}

function enemyBlocks(s, x, y, selfId) {
  for (const m of s.enemies) {
    if (m.id === selfId || m.snow <= 0 || m.snow >= 9) continue;
    if (Math.abs(m.x - x) < 12 && Math.abs(m.y - y) < 12) return true;
  }
  return false;
}

export function updateEnemies(s, floorDef, onPlayerHit) {
  let speedScale = s.timeMode ? 1.15 : 1 + Math.min(0.32, s.floor * 0.005);
  // 无尽塔每多一轮，小怪整体再快一点（最多四成）。
  if (s.gameMode === 'endless') speedScale += Math.min(0.4, ((s.loop || 1) - 1) * 0.08);

  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i];
    e.aiTimer++;

    // 解冻衰减
    if (e.snow > 0) {
      e.thawTimer--;
      if (e.thawTimer <= 0) {
        e.snow--;
        e.thawTimer = 50;
      }
      // 被部分雪包裹时暂停移动（除非正在滚动）
      if (e.rollTimer <= 0 && e.spinTimer <= 0) continue;
    }

    const target = nearestPlayer(s, e.x, e.y);

    // 蓝蝙蝠、云朵怪、旋风状态、幽灵、南瓜头使用空中移动
    if (e.kind === 'blueBat') {
      e.x += e.dir * 0.5 * speedScale;
      e.y += Math.sin(e.aiTimer * 0.08) * 0.4;
      if (e.x <= WALL_LEFT + 8 || e.x >= WALL_RIGHT - 8) e.dir = -e.dir;
      e.y = Math.max(36, Math.min(212, e.y));
    } else if (e.kind === 'cloud') {
      // 云朵怪：慢慢飘到姐妹的正上方，隔一会儿往正下方吐一滴雨（雪片可以挡掉）。
      const dx = target.x - e.x;
      e.dir = dx >= 0 ? 1 : -1;
      e.x += Math.sign(dx) * Math.min(Math.abs(dx), 0.36 * speedScale);
      e.x = Math.max(WALL_LEFT + 12, Math.min(WALL_RIGHT - 12, e.x));
      const hover = Math.max(44, Math.min(70, e.baseY ?? e.y));
      e.y = hover + Math.sin(e.aiTimer * 0.06) * 3;
      e.onGround = false;
      if (e.aiTimer % 110 === 0 && target.y > e.y + 16) {
        s.hazards.push({ id: ++s.serial, kind: 'rain', x: e.x, y: e.y + 4, vx: 0, vy: 1.7, life: 150, r: 5 });
      }
    } else if (e.kind === 'ghost') {
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * 0.48;
      e.y += (dy / len) * 0.48;
    } else if (e.kind === 'pumpkin') {
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      // 追人再慢一档，别一出现就贴脸；也不要越追越快到失控。
      const spd = Math.min(0.55, 0.32 + s.pumpkinElapsed * 0.00005);
      e.x += (dx / len) * spd;
      e.y += (dy / len) * spd;
      // 大约每 20 秒吐一只，场上最多 2 只，别一直刷幽灵。
      if (e.aiTimer % 1200 === 0 && s.enemies.filter((m) => m.kind === 'ghost').length < 2) {
        s.enemies.push(makeEnemy(s, 'ghost', e.x, e.y, 1));
      }
    } else if (e.kind === 'sumo') {
      // 相扑手坚守顶台，定期向下四向散射能量球
      e.dir = target.x >= e.x ? 1 : -1;
      if (e.aiTimer % 130 === 60) {
        for (const angle of [0.85, 1.35, 1.79, 2.29]) {
          s.hazards.push({
            id: ++s.serial,
            kind: 'orb',
            x: e.x,
            y: e.y - 6,
            vx: Math.cos(angle) * 1.35,
            vy: Math.sin(angle) * 1.35,
            life: 210,
          });
        }
      }
    } else if (e.kind === 'tornado' && e.spinTimer > 0) {
      e.spinTimer--;
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * 0.75;
      e.y += (dy / len) * 0.62;
      e.x = Math.max(WALL_LEFT + 8, Math.min(WALL_RIGHT - 8, e.x));
      e.y = Math.max(36, Math.min(224, e.y));
    } else {
      // 地面平台寻路与动作
      let moveSpd = 0.42 * speedScale;
      if (e.kind === 'ogre') moveSpd = e.chargeTimer > 0 ? 1.1 : 0.55;
      else if (e.kind === 'shield') moveSpd = 0.34 * speedScale;
      else if (e.kind === 'slime') moveSpd = 0.3 * speedScale;
      else if (e.kind === 'slimeSmall') moveSpd = 0.56 * speedScale;
      if (e.kind === 'goblin' && e.rollTimer > 0) {
        e.rollTimer--;
        moveSpd = 1.0;
      }
      if (e.kind === 'bombJoe') {
        e.fuseTimer--;
        if (e.fuseTimer <= 0) {
          s.hazards.push({ id: ++s.serial, kind: 'blast', x: e.x, y: e.y - 8, vx: 0, vy: 0, life: 22, r: 16 });
          s.enemies.splice(i, 1);
          continue;
        }
      }

      // 站在机关平台上：被升降台带着走、被传送带推着走。
      if (e.onGround && e.groundIdx != null) carryByPlatform(e, floorDef);

      const sl = slopeAt(floorDef, e.x, e.y);
      if (e.kind === 'goblin' && sl && e.onGround) {
        e.dir = sl.downDir || e.dir;
        e.rollTimer = 24;
      }

      const nextX = e.x + e.dir * moveSpd;
      const wallRes = resolveWallX(floorDef, nextX, e.y, 7);
      if (wallRes.hit || enemyBlocks(s, wallRes.x, e.y, e.id)) {
        e.dir = -e.dir;
      } else {
        e.x = wallRes.x;
      }

      // 物理重力与落台
      const prevY = e.y;
      e.vy = Math.min(4.0, e.vy + 0.24);
      e.y += e.vy;
      e.onGround = false;
      e.onLava = false;

      if (sl && e.vy >= 0) {
        e.y = sl.y;
        e.vy = 0;
        e.onGround = true;
        e.groundIdx = null;
      } else if (e.vy >= 0) {
        const hit = findSupport(floorDef, e.x, prevY, e.y, true);
        if (hit) {
          e.y = hit.y;
          e.vy = 0;
          e.onGround = true;
          e.groundIdx = hit.plat ? floorDef.platforms.indexOf(hit.plat) : null;
          // 弹簧云把踩上来的小怪也弹起来；碎冰开始倒计时。
          if (hit.plat) landOnPlatform(s, e, hit.plat);
        } else {
          const lava = lavaAt(floorDef, e.x, e.y);
          if (lava) {
            // 小怪不怕岩浆：对它们来说岩浆只是普通地面，会直接走过去。
            e.y = lava.y;
            e.vy = 0;
            e.onGround = true;
            e.onLava = true;
          }
        }
      }
      if (!e.onGround) e.groundIdx = null;

      // 41-49 层底部循环坑：掉入后从顶部落回
      if (floorDef.pit && e.y > 238) {
        e.y = 20;
        e.vy = 0.6;
      } else if (e.y > 224 && !floorDef.pit) {
        e.y = 224;
        e.vy = 0;
        e.onGround = true;
      }

      // 跳跃决策：弹簧怪落地就再弹一次；黄猴积极往上追；冰盾兵只走不跳（方便跳过去绕到背后）
      if (e.onGround && e.kind === 'springer') {
        e.vy = target.y < e.y - 18 ? -4.2 : -3.1;
        e.onGround = false;
        e.groundIdx = null;
        e.dir = target.x >= e.x ? 1 : -1;
        e.hopTimer = (e.hopTimer || 0) + 1;
      } else if (e.onGround && e.kind !== 'bonusKun' && e.kind !== 'bombJoe' && e.kind !== 'shield') {
        const wantUp =
          e.kind === 'yellowMonkey'
            ? s.floor >= 21
              ? e.y > 120 || target.y < e.y - 20
              : target.y < e.y - 24
            : target.y < e.y - 26 && nextRng(s) < 0.03;
        if (wantUp && e.aiTimer % 45 === 0) {
          e.vy = -4.2;
          e.onGround = false;
        }
      }

      // 独角怪水平冲撞、紫魔 21F+ 平地滚动、喷火怪、忍者旋风/手里剑、火焰怪抛弹
      if (e.kind === 'goblin' && s.floor >= 21 && e.onGround && Math.abs(target.y - e.y) < 12 && e.aiTimer % 140 === 0) {
        e.dir = target.x >= e.x ? 1 : -1;
        e.rollTimer = 46;
      }
      if (e.kind === 'ogre' && e.onGround && Math.abs(target.y - e.y) < 14 && e.aiTimer % 95 === 0) {
        e.dir = target.x >= e.x ? 1 : -1;
        e.chargeTimer = 44;
      }
      if (e.chargeTimer > 0) e.chargeTimer--;

      if (e.kind === 'fireSpitter' && e.aiTimer % 115 === 0) {
        if (s.floor >= 21 && target.y > e.y + 24 && Math.abs(target.x - e.x) < 28) {
          s.hazards.push({ id: ++s.serial, kind: 'flame', x: e.x, y: e.y - 4, vx: 0, vy: 1.65, life: 70 });
        } else {
          const d = target.x >= e.x ? 1 : -1;
          e.dir = d;
          s.hazards.push({ id: ++s.serial, kind: 'flame', x: e.x + d * 8, y: e.y - 8, vx: d * 1.75, vy: 0, life: 48 });
        }
      }
      if (e.kind === 'tornado' && e.aiTimer % 140 === 0) {
        if (nextRng(s) < 0.52) {
          e.spinTimer = 85;
        } else {
          const d = target.x >= e.x ? 1 : -1;
          s.hazards.push({ id: ++s.serial, kind: 'shuriken', x: e.x + d * 6, y: e.y - 8, vx: d * 2.2, vy: 0, life: 80 });
        }
      }
      if (e.kind === 'fireYeti' && e.aiTimer % 130 === 0) {
        const d = target.x >= e.x ? 1 : -1;
        e.dir = d;
        s.hazards.push({ id: ++s.serial, kind: 'fireBomb', x: e.x + d * 6, y: e.y - 10, vx: d * 1.45, vy: -2.2, life: 110 });
      }
    }

    // 接触玩家判定（FC 版 Bonus Kun 无碰触致死判定！）
    if (e.kind !== 'bonusKun' && e.snow === 0) {
      for (const p of s.players) {
        if (!p.active || p.state !== 'alive') continue;
        if (Math.abs(p.x - e.x) < 11 && Math.abs(p.y - e.y) < 13) {
          if (p.giantTimer > 0) {
            if (!['pumpkin', 'ghost'].includes(e.kind)) {
              s.enemies.splice(i, 1);
              s.usedGreenThisFloor = true;
              onPlayerHit(p, 'giantKill', e);
              break;
            }
          } else if (p.invuln <= 0 && !p.ridingBallId) {
            onPlayerHit(p, 'hurt');
          }
        }
      }
    }
  }

  // 更新敌人弹幕与残火危险物：先移动，再和雪片对消，最后才判定伤人。
  const movedHaz = [];
  for (const h of s.hazards) {
    h.life--;
    if (h.life <= 0) continue;
    if (h.kind === 'fireBomb') {
      const prevY = h.y;
      h.x += h.vx;
      h.y += h.vy;
      h.vy += 0.14;
      const sy = findSupportY(floorDef, h.x, prevY, h.y, true);
      if (sy != null && h.vy > 0) {
        movedHaz.push({ id: ++s.serial, kind: 'firePatch', x: h.x, y: sy, vx: 0, vy: 0, life: 150 });
        continue;
      }
    } else if (h.kind === 'firePatch') {
      // 地面残火会缓缓融化附近雪球
      for (const b of s.snowballs) {
        if (b.state === 'still' && Math.hypot(b.x - h.x, b.y - h.y) < 16) b.thaw = Math.max(1, b.thaw - 3);
      }
    } else if (h.kind === 'rain') {
      // 云朵怪的雨滴：一直往下掉，落到台面或岩浆就溅掉。
      const prevY = h.y;
      h.y += h.vy;
      const sy = findSupportY(floorDef, h.x, prevY, h.y, true);
      if (sy != null || h.y > 236 || lavaAt(floorDef, h.x, h.y)) continue;
    } else {
      h.x += h.vx;
      h.y += h.vy;
      if (h.x < WALL_LEFT || h.x > WALL_RIGHT || h.y < 12 || h.y > 236) continue;
    }
    movedHaz.push(h);
  }
  s.hazards = movedHaz;
  clashRemainingShotsWithHazards(s);

  const keepHaz = [];
  for (const h of s.hazards) {
    let hitPlayer = false;
    for (const p of s.players) {
      if (!p.active || p.state !== 'alive' || p.invuln > 0 || p.giantTimer > 0 || p.ridingBallId) continue;
      const r = h.r || 7;
      if (Math.abs(p.x - h.x) < r + 4 && Math.abs((p.y - 8) - (h.y - 4)) < r + 5) {
        onPlayerHit(p, 'hurt');
        hitPlayer = true;
        break;
      }
    }
    if (!hitPlayer) keepHaz.push(h);
  }
  s.hazards = keepHaz;
}

/** 普通模式约 150 秒，Time 模式约 75 秒（60 帧/秒）。Boss 层不刷南瓜。 */
export function pumpkinAppearLimit(s) {
  return s?.timeMode ? 4500 : 9000;
}

/** 给页面倒计时用：Boss 层返回 null；已出现则 arrived；否则给出剩余帧数。 */
export function getPumpkinWarning(s) {
  if (!s || s.floor % 10 === 0) return null;
  if (s.enemies.some((e) => e.kind === 'pumpkin')) {
    return { arrived: true, framesLeft: 0, limit: pumpkinAppearLimit(s) };
  }
  const limit = pumpkinAppearLimit(s);
  return {
    arrived: false,
    framesLeft: Math.max(0, limit - (s.stageTimer | 0)),
    limit,
  };
}

export function spawnPumpkinIfTimedOut(s) {
  if (s.floor % 10 === 0 || s.snowHeadTimer > 0) return;
  s.stageTimer++;
  const limit = pumpkinAppearLimit(s);
  if (s.stageTimer === limit && !s.enemies.some((e) => e.kind === 'pumpkin')) {
    s.enemies.push(makeEnemy(s, 'pumpkin', 128, 36, 1));
    s.sounds.push('pumpkin');
    spawnPopup(s, 128, 52, '快清怪！南瓜头来了', '#ff9942');
  }
  if (s.stageTimer > limit) s.pumpkinElapsed++;
}
