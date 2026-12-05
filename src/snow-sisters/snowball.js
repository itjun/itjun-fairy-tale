// 雪片投射、结冰/融化、雪球推顶踢、双色连锁、卷入同行与一球全灭清屏奖励。

import { WALL_LEFT, WALL_RIGHT, findSupport, resolveWallX, slopeAt, surfacesAt } from './floors.js';
import { CONVEYOR_SPEED, carryByPlatform, lavaAt, touchPlatform, windAt } from './gimmicks.js';
import {
  CHAIN_SCORES,
  addScore,
  awardLetter,
  dropItemForKill,
  spawnItem,
  spawnPopup,
} from './items.js';

export function fireSnowShot(s, p) {
  if (p.cooldown > 0 || p.state !== 'alive') return false;
  const activeCount = s.shots.filter((sh) => sh.owner === p.id).length;
  if (activeCount >= 4) return false;
  const speed = p.potions.range ? 4.0 : 3.1;
  const life = p.potions.range ? 28 : 16;
  const power = p.potions.power ? 3 : 1;
  s.shots.push({
    id: ++s.serial,
    owner: p.id,
    x: p.x + p.dir * 8,
    y: p.y - 9,
    vx: p.dir * speed,
    vy: -0.35,
    life,
    wasRiding: !!p.onGround,
    power,
    r: p.potions.power ? 6 : 4.5,
  });
  p.cooldown = 8;
  p.throwPose = 8;
  s.sounds.push('shot');
  return true;
}

export function createSnowballFromEnemy(s, enemy, owner = 1) {
  const ball = {
    id: ++s.serial,
    x: enemy.x,
    y: enemy.y,
    vx: 0,
    vy: 0,
    state: 'still',
    color: 'white',
    owner,
    chain: 0,
    bounces: 0,
    thaw: 420,
    enemyKind: enemy.kind,
    letter: enemy.letter || null,
    isBossMinion: !!enemy.isBossMinion,
    riders: [],
    sweepGroup: 0,
    groundIdx: null,
    rainbow: false,
    freezeNeed: enemy.freezeNeed || 9,
  };
  s.snowballs.push(ball);
  s.sounds.push('wrap');
  return ball;
}

function beginRoll(s, ball, dir, owner) {
  if (!ball || ball.state !== 'still') return false;
  const d = dir || 1;
  ball.state = 'rolling';
  ball.vx = d * 4.2;
  ball.vy = 0;
  ball.owner = owner || ball.owner || 1;
  ball.color = 'white';
  ball.bounces = 0;
  ball.chain = 0;
  ball.sweepGroup = ++s.sweepSerial;
  s.sweepCounts[ball.sweepGroup] = 0;
  s.sounds.push('kick');
  return true;
}

export function kickSnowball(s, ball, player) {
  const dir = player.dir || (ball.x >= player.x ? 1 : -1);
  return beginRoll(s, ball, dir, player.id);
}

export function bounceSnowballUp(s, ball) {
  if (!ball || ball.state !== 'still') return false;
  ball.vy = -4.4;
  s.sounds.push('jump');
  return true;
}

export function releaseRiders(s, ball, jumpOut = false) {
  for (const pid of ball.riders) {
    const p = s.players.find((item) => item.id === pid);
    if (p && p.ridingBallId === ball.id) {
      p.ridingBallId = null;
      p.invuln = Math.max(p.invuln, 36);
      if (jumpOut) {
        p.vy = -4.2;
        p.onGround = false;
      }
    }
  }
  ball.riders = [];
}

function noteClearingGroup(s, groupId) {
  if (!groupId) return;
  if (s.firstClearingGroup == null) s.firstClearingGroup = groupId;
  else if (s.firstClearingGroup !== groupId) s.sweepDisqualified = true;
}

function checkSweepClear(s) {
  if (s.sweepTriggered || s.sweepDisqualified || s.usedGreenThisFloor || s.floor % 10 === 0) return;
  const remaining = s.enemies.filter(
    (m) => !['sumo', 'pumpkin', 'ghost', 'bonusKun'].includes(m.kind) && !m.isBossMinion,
  ).length;
  const stillBalls = s.snowballs.filter((b) => b.state === 'still' && !b.isBossMinion).length;
  if (remaining === 0 && stillBalls === 0 && s.firstClearingGroup != null) {
    triggerSweepRain(s);
  }
}

function triggerSweepRain(s) {
  if (s.sweepTriggered || s.usedGreenThisFloor || s.floor % 10 === 0) return;
  s.sweepTriggered = true;
  spawnPopup(s, 128, 86, '一球全灭! 祝红包雨!', '#ffdf7b');
  for (let i = 0; i < 5; i++) {
    spawnItem(s, 'money10k', 44 + i * 42, 28 + (i % 2) * 14, { vy: 0.4, life: 420 });
  }
  s.sounds.push('oneUp');
}

const SHOT_FOOT = 9;

function surfaceUnderShot(floorDef, x, footY) {
  let best = null;
  for (const y of surfacesAt(floorDef, x)) {
    if (Math.abs(footY - y) > 8) continue;
    if (best == null || Math.abs(footY - y) < Math.abs(footY - best)) best = y;
  }
  return best;
}

function surfaceCrossed(floorDef, x, prevFoot, nextFoot) {
  if (nextFoot < prevFoot) return null;
  let best = null;
  for (const y of surfacesAt(floorDef, x)) {
    if (prevFoot <= y + 1 && nextFoot >= y - 0.5 && (best == null || y < best)) best = y;
  }
  return best;
}

function shotTargetPoint(s, shot) {
  const dir = Math.sign(shot.vx) || (shot.dir || 1);
  let best = null;
  let bestScore = Infinity;

  const consider = (x, y) => {
    const dx = x - shot.x;
    const dy = y - shot.y;
    // 只追前方附近，且不能往上飘（违反重力）。
    if (dx * dir < -10) return;
    if (dy < -8) return;
    const sameLine = Math.abs(dy) <= 18;
    const below = dy > 2;
    if (!sameLine && !below) return;
    // 同高优先；越近越好。身后、斜上方不算。
    const score = Math.hypot(Math.max(0, dx * dir), Math.max(0, dy)) + (sameLine ? 0 : 12);
    if (score < bestScore) {
      bestScore = score;
      best = { x, y, dx, dy, sameLine, below };
    }
  };

  for (const e of s.enemies) {
    if (e.kind === 'ghost') continue;
    consider(e.x, e.y - 8);
  }
  if (s.boss) {
    for (const u of s.boss.units) {
      if (u.hp <= 0) continue;
      consider(u.x, u.y - 10);
    }
  }
  return best;
}

function clampShotSpeed(shot, dir, minSpeed, maxSpeed) {
  if (shot.vx * dir <= 0) shot.vx = dir * minSpeed;
  const speed = Math.abs(shot.vx);
  if (speed < minSpeed) shot.vx = dir * minSpeed;
  else if (speed > maxSpeed) shot.vx = Math.sign(shot.vx) * maxSpeed;
}

function steerShotTowardTarget(shot, target, { falling = false } = {}) {
  if (!target) return;
  const dir = Math.sign(shot.vx) || 1;

  // 朝目标 X 主动纠偏，远一点也要能拐过去打中。
  const xPull = Math.max(-1.4, Math.min(1.4, target.dx * (falling || target.below ? 0.12 : 0.09)));
  shot.vx += xPull;
  clampShotSpeed(shot, dir, falling || target.below ? 1.8 : 2.4, 4.8);

  if (target.below && falling) {
    // 向下追踪：加快下落，绝不往上。
    shot.vy = Math.max(shot.vy, Math.min(5.8, 1.1 + target.dy * 0.06));
  }
}

function shouldDropForBelowTarget(floorDef, shot, target, supportY, prevFoot) {
  if (!target?.below || supportY == null) return false;
  const dir = Math.sign(shot.vx) || 1;
  // 已经飞到怪头顶附近，或前方一小段没有同高台面，就提前落下追。
  if (Math.abs(target.dx) <= 22) return true;
  const aheadX = shot.x + dir * 10;
  const aheadSupport = surfaceUnderShot(floorDef, aheadX, prevFoot);
  return aheadSupport == null || aheadSupport > supportY + 6;
}

/** 雪片可抵消的怪物弹丸 / 残火（地面残火也能浇灭）。 */
export const CLASHABLE_HAZARDS = new Set(['flame', 'shuriken', 'fireBomb', 'orb', 'trapBubble', 'firePatch', 'blast', 'jet', 'rain']);

export function clashShotAgainstHazards(s, shot) {
  for (let i = s.hazards.length - 1; i >= 0; i--) {
    const h = s.hazards[i];
    if (!CLASHABLE_HAZARDS.has(h.kind)) continue;
    const hr = h.r || (h.kind === 'firePatch' || h.kind === 'blast' ? 12 : 7);
    if (Math.abs(shot.x - h.x) < shot.r + hr && Math.abs(shot.y - (h.y - (h.kind === 'firePatch' ? 0 : 2))) < shot.r + hr + 2) {
      s.hazards.splice(i, 1);
      s.sounds.push('freeze');
      if (h.kind === 'jet') {
        // 雪片浇灭整根火柱：这一轮喷火到此为止。
        s.hazards = s.hazards.filter((other) => other.jetId !== h.jetId);
        spawnPopup(s, h.x, h.y - 12, '浇灭!', '#9ad8ff');
      } else {
        spawnPopup(s, (shot.x + h.x) * 0.5, Math.min(shot.y, h.y) - 10, '❄️挡掉!', '#9ad8ff');
      }
      return true;
    }
  }
  return false;
}

/** 怪物弹丸挪过来后，再和还在飞的雪片对消一次。 */
export function clashRemainingShotsWithHazards(s) {
  if (!s.shots.length || !s.hazards.length) return;
  const keep = [];
  for (const shot of s.shots) {
    if (!clashShotAgainstHazards(s, shot)) keep.push(shot);
  }
  s.shots = keep;
}

export function updateShots(s, floorDef, onHitBoss) {
  const keep = [];
  for (const shot of s.shots) {
    const prevFoot = shot.y + SHOT_FOOT;
    const dir = Math.sign(shot.vx) || 1;
    shot.dir = dir;
    const target = shotTargetPoint(s, shot);
    if (target) steerShotTowardTarget(shot, target, { falling: !shot.wasRiding || shot.vy > 0 });

    shot.x += shot.vx;
    if (shot.x < WALL_LEFT || shot.x > WALL_RIGHT) continue;

    // 站在台上发射：贴着台面飞；前方空了或要追下方的怪时再落下。跳起来发射仍走原来的短弧。
    let spendsLife = true;
    const supportY = surfaceUnderShot(floorDef, shot.x, prevFoot);
    const dropForTarget = shouldDropForBelowTarget(floorDef, shot, target, supportY, prevFoot);
    if (supportY != null && !dropForTarget) {
      shot.y = supportY - SHOT_FOOT;
      shot.vy = 0;
      shot.airTime = 0;
      shot.wasRiding = true;
      if (target?.sameLine) spendsLife = false;
    } else if (shot.wasRiding || dropForTarget) {
      shot.wasRiding = true;
      shot.vy = Math.min(5.8, Math.max(0.35, shot.vy) + 0.85);
      if (target?.below) steerShotTowardTarget(shot, target, { falling: true });
      shot.y += shot.vy;
      const landed = surfaceCrossed(floorDef, shot.x, prevFoot, shot.y + SHOT_FOOT);
      if (landed != null) {
        shot.y = landed - SHOT_FOOT;
        shot.vy = 0;
        shot.airTime = 0;
        if (target?.sameLine || target?.below) spendsLife = false;
      } else {
        shot.airTime = (shot.airTime || 0) + 1;
        spendsLife = false;
      }
    } else {
      // 空中发射：可向下追怪，但不能把轨迹抬高去追头顶的怪。
      if (target?.below) {
        steerShotTowardTarget(shot, target, { falling: true });
      } else if (target?.sameLine && shot.vy < 0) {
        shot.vy = Math.min(shot.vy, -0.05);
      }
      shot.y += shot.vy;
      shot.vy += 0.065;
      if (shot.vy < 0 && target && target.dy < -4) shot.vy = Math.min(0, shot.vy + 0.12);
      if (target) spendsLife = false;
    }
    if (shot.y > 236 || shot.airTime > 70) continue;
    shot.chaseTime = (shot.chaseTime || 0) + 1;
    if (shot.chaseTime > 110) continue;

    // 检查 FC 隐藏连续射击彩蛋点
    if (floorDef.hidden && !s.hiddenRevealed) {
      if (Math.hypot(shot.x - floorDef.hidden.x, shot.y - (floorDef.hidden.y - 8)) < 14) {
        s.hiddenHits++;
        if (s.hiddenHits >= floorDef.hidden.hitsNeeded) {
          s.hiddenRevealed = true;
          spawnItem(s, floorDef.hidden.kind, floorDef.hidden.x, floorDef.hidden.y - 6, { vy: -2.6, life: 540 });
          s.sounds.push('letter');
          spawnPopup(s, floorDef.hidden.x, floorDef.hidden.y - 20, '隐藏宝物!', '#ff9ce6');
        }
      }
    }

    // 雪片先挡掉怪物的火焰、手里剑等弹丸，再去打怪。
    if (clashShotAgainstHazards(s, shot)) continue;

    let consumed = false;
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (e.kind === 'ghost') continue;
      if (Math.abs(shot.x - e.x) < 11 + shot.r && Math.abs(shot.y - (e.y - 8)) < 11 + shot.r) {
        if (e.kind === 'tornado' && e.spinTimer > 0) {
          consumed = true;
          break;
        }
        // 冰盾兵：正面来的雪片被冰盾挡住，要绕到背后，或用滚动的雪球撞。
        if (e.kind === 'shield' && e.snow === 0 && shot.vx * e.dir < 0) {
          s.sounds.push('block');
          spawnPopup(s, e.x + e.dir * 8, e.y - 18, '当!', '#bfe9ff');
          consumed = true;
          break;
        }
        if (e.kind === 'pumpkin') {
          addScore(s, shot.owner, 10);
          e.teleportCooldown = 1;
          e.x = 32 + ((s.frame * 37 + e.id * 53) % 192);
          e.y = [80, 116, 152, 188, 224][e.id % 5];
          consumed = true;
          break;
        }
        if (e.kind === 'sumo') {
          addScore(s, shot.owner, 500);
          spawnItem(s, 'money20k', e.x, e.y);
          s.enemies.splice(i, 1);
          s.sounds.push('squash');
          consumed = true;
          break;
        }
        const need = e.freezeNeed || 9;
        // 合击：另一位姐妹刚打过同一只怪，这一发额外多冻三成。
        let gain = shot.power;
        if (e.lastHitOwner && e.lastHitOwner !== shot.owner && s.frame - e.lastHitFrame <= 40) {
          gain += 3;
          spawnPopup(s, e.x, e.y - 22, '合击!', '#ff9ecb');
          s.sounds.push('chain');
        }
        e.lastHitOwner = shot.owner;
        e.lastHitFrame = s.frame;
        e.snow = Math.min(need, e.snow + gain);
        e.thawTimer = 165;
        addScore(s, shot.owner, 10);
        s.sounds.push('freeze');
        if (e.snow >= need) {
          createSnowballFromEnemy(s, e, shot.owner);
          s.enemies.splice(i, 1);
        }
        consumed = true;
        break;
      }
    }

    if (!consumed && s.boss) {
      consumed = onHitBoss(shot);
    }

    if (spendsLife) shot.life--;
    if (!consumed && shot.life > 0) keep.push(shot);
  }
  s.shots = keep;
}

export function updateSnowballs(s, floorDef, onBallHitBoss) {
  const keepBalls = [];
  for (const ball of s.snowballs) {
    if (ball.state === 'still') {
      ball.thaw--;
      if (ball.thaw <= 0) {
        releaseRiders(s, ball, false);
        s.enemies.push({
          id: ++s.serial,
          kind: ball.enemyKind,
          x: ball.x,
          y: ball.y,
          baseY: ball.y,
          vx: 0.75,
          vy: 0,
          dir: 1,
          snow: 4,
          thawTimer: 90,
          aiTimer: 0,
          spinTimer: 0,
          letter: ball.letter,
          isBossMinion: ball.isBossMinion,
          onGround: false,
          onLava: false,
          groundIdx: null,
          freezeNeed: ball.freezeNeed || (ball.enemyKind === 'slimeSmall' ? 5 : 9),
          hopTimer: 0,
          lastHitOwner: 0,
          lastHitFrame: 0,
        });
        continue;
      }

      if (ball.groundIdx != null) carryByPlatform(ball, floorDef, CONVEYOR_SPEED * 0.8);
      const prevY = ball.y;
      ball.vy = Math.min(4.2, ball.vy + 0.24);
      ball.y += ball.vy;
      let rested = false;
      if (ball.vy >= 0) {
        const hit = findSupport(floorDef, ball.x, prevY, ball.y, true);
        if (hit) {
          ball.y = hit.y;
          ball.vy = 0;
          ball.groundIdx = hit.plat ? floorDef.platforms.indexOf(hit.plat) : null;
          if (hit.plat) touchPlatform(s, hit.plat);
          rested = true;
        }
      }
      if (!rested) ball.groundIdx = null;
      if (lavaAt(floorDef, ball.x, ball.y)) {
        // 雪球掉进岩浆：连同里面的小怪一起融化。
        releaseRiders(s, ball, false);
        spawnPopup(s, ball.x, ball.y - 12, '融化!', '#ff8a4a');
        s.sounds.push('sizzle');
        continue;
      }
      const wallRes = resolveWallX(floorDef, ball.x, ball.y, 8);
      ball.x = wallRes.x;
      // 停在斜坡上的雪球自己往低处滚，不用先踢一脚。
      const sl = slopeAt(floorDef, ball.x, ball.y);
      if (sl && ball.vy === 0) beginRoll(s, ball, sl.downDir, ball.owner);
      keepBalls.push(ball);
      continue;
    }

    // 滚动状态
    const prevY = ball.y;
    ball.x += ball.vx;
    const wallRes = resolveWallX(floorDef, ball.x, ball.y, 8);
    if (wallRes.hit) {
      ball.x = wallRes.x;
      ball.vx = -ball.vx;
      ball.bounces++;
      addScore(s, ball.owner, 10);
      s.sounds.push('bounce');
      if (ball.bounces >= (ball.rainbow ? 10 : 6)) {
        if (!ball.isBossMinion) noteClearingGroup(s, ball.sweepGroup);
        releaseRiders(s, ball, true);
        s.sounds.push('squash');
        continue;
      }
    }

    const sl = slopeAt(floorDef, ball.x, ball.y);
    if (sl) {
      ball.y = sl.y;
      ball.vy = 0;
    } else {
      ball.vy = Math.min(4.6, ball.vy + 0.26);
      // 风口会把滚动中的雪球托起来，飞过缺口。
      const wind = windAt(floorDef, ball.x, ball.y - 8);
      if (wind && ball.vy < 1) {
        ball.vy = Math.max(-2.2, ball.vy + wind.ay);
        ball.x += wind.ax;
      }
      ball.y += ball.vy;
      if (ball.vy >= 0) {
        const hit = findSupport(floorDef, ball.x, prevY, ball.y, true);
        if (hit && hit.y >= prevY - 1) {
          ball.y = hit.y;
          ball.vy = 0;
          if (hit.plat?.gimmick === 'bounce') {
            ball.vy = -hit.plat.power * 0.8;
            ball.y -= 1;
            s.sounds.push('spring');
          } else if (hit.plat) {
            touchPlatform(s, hit.plat);
          }
        }
      }
    }

    if (lavaAt(floorDef, ball.x, ball.y)) {
      releaseRiders(s, ball, true);
      spawnPopup(s, ball.x, ball.y - 12, '融化!', '#ff8a4a');
      s.sounds.push('sizzle');
      continue;
    }

    if (ball.y > 238) {
      if (!ball.isBossMinion) noteClearingGroup(s, ball.sweepGroup);
      releaseRiders(s, ball, true);
      s.sounds.push('squash');
      continue;
    }

    // 撞击怪物
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (e.kind === 'pumpkin' || e.kind === 'ghost') continue;
      if (Math.abs(ball.x - e.x) < 15 && Math.abs(ball.y - e.y) < 16) {
        if (e.kind === 'sumo') {
          spawnItem(s, 'money20k', e.x, e.y);
          s.enemies.splice(i, 1);
          s.sounds.push('squash');
          continue;
        }
        if (e.kind === 'bonusKun') {
          addScore(s, ball.owner, 30000);
          const ownerP = s.players.find((p) => p.id === ball.owner) || s.players[0];
          awardLetter(s, ownerP, e.letter);
          s.enemies.splice(i, 1);
          s.sounds.push('squash');
          continue;
        }

        const ex = e.x;
        const ey = e.y;
        if (e.kind === 'slime') {
          // 分身史莱姆：被雪球撞到不会死，而是分裂成两只小的。
          s.enemies.splice(i, 1);
          for (const dx of [-9, 9]) {
            s.enemies.push({
              id: ++s.serial,
              kind: 'slimeSmall',
              x: ex + dx,
              y: ey,
              vx: 0,
              vy: -2.6,
              dir: dx < 0 ? -1 : 1,
              snow: 0,
              thawTimer: 0,
              aiTimer: 0,
              spinTimer: 0,
              chargeTimer: 0,
              rollTimer: 0,
              fuseTimer: 0,
              onGround: false,
              onLava: false,
              groundIdx: null,
              freezeNeed: 5,
              hopTimer: 0,
              lastHitOwner: 0,
              lastHitFrame: 0,
            });
          }
          spawnPopup(s, ex, ey - 14, '分裂!', '#ffb26b');
          s.sounds.push('squash');
          continue;
        }

        ball.chain++;
        const pts = ball.color !== 'white' ? 8000 : CHAIN_SCORES[Math.min(5, ball.chain - 1)];
        addScore(s, ball.owner, pts);
        spawnPopup(s, e.x, e.y - 12, `+${pts}`, ball.color !== 'white' ? '#78e6ff' : '#ffdf7b');
        s.sounds.push(ball.chain > 1 ? 'chain' : 'squash');

        const isStageMob = !e.isBossMinion;
        s.enemies.splice(i, 1);
        dropItemForKill(s, ex, ey, {
          chainCount: ball.chain,
          wasColoredBall: ball.color !== 'white',
          allowPotion: isStageMob,
        });

        if (isStageMob) {
          s.sweepCounts[ball.sweepGroup] = (s.sweepCounts[ball.sweepGroup] || 0) + 1;
          noteClearingGroup(s, ball.sweepGroup);
          checkSweepClear(s);
        }
      }
    }

    // 撞击另一颗静止雪球 -> 变色连锁滚出！
    for (const other of s.snowballs) {
      if (other === ball || other.state !== 'still') continue;
      if (Math.abs(ball.x - other.x) < 15 && Math.abs(ball.y - other.y) < 15) {
        other.state = 'rolling';
        // 连锁球跟随推球者的衣服颜色：1P 姐姐红、2P 妹妹紫。
        // 双人配合：一位姐妹踢飞另一位姐妹冻住的雪球，变成彩虹雪球（撞墙更久、得分更高）。
        const coop = s.players[1].active && other.owner !== ball.owner;
        other.rainbow = coop;
        other.color = coop ? 'rainbow' : ball.owner === 2 ? 'p2' : 'p1';
        other.owner = ball.owner;
        other.vx = (Math.sign(other.x - ball.x) || Math.sign(ball.vx) || 1) * 4.3;
        other.vy = 0;
        other.bounces = 0;
        other.sweepGroup = ball.sweepGroup;
        if (!ball.isBossMinion) noteClearingGroup(s, ball.sweepGroup);
        s.sounds.push('chain');
        checkSweepClear(s);
      }
    }

    // 撞击 Boss
    if (s.boss && onBallHitBoss(ball)) {
      releaseRiders(s, ball, true);
      continue;
    }

    // 携带卷入其中的玩家同行
    for (const pid of ball.riders) {
      const p = s.players.find((item) => item.id === pid);
      if (p) {
        p.x = ball.x;
        p.y = ball.y - 1;
        p.vx = ball.vx;
        p.vy = 0;
      }
    }

    keepBalls.push(ball);
  }
  s.snowballs = keepBalls;
}
