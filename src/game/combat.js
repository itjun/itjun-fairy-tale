import { COURSE_ATTACKS } from './characters.js';
import { openingLimit } from './course-bosses.js';
import { findProjectileClash } from './projectile-clash.js';
import { breakIcicle } from './hazards.js';

export function damageEnemy(enemy, elapsed = enemy.elapsed, source) {
  enemy.lastDamage = 0; enemy.lastBlocked = 0;
  if (enemy.isDefeated || enemy.isHidden || enemy.isDormant) return false;
  if(enemy.hasShell){enemy.hasShell=false;enemy.hitUntil=elapsed+.2;enemy.lastBlocked=Math.round(source?.damage || 12);return false;}
  // 首领放完招露出破绽时，打中伤害翻倍。
  const damage = enemy.combatVersion === 2 ? Math.max(1, Math.round((source?.damage || 12) * (enemy.attackStage === 'weak' ? 2 : 1))) : 1;
  if (enemy.isGuarding && source && Math.sign(source.x-enemy.x) === enemy.direction) { enemy.guardHits = (enemy.guardHits || 0) + 1; if (enemy.guardHits % 2) { enemy.hitUntil = elapsed + 0.16; enemy.lastBlocked = damage; return false; } }
  const reduced = enemy.isShielded ? Math.max(1, Math.round(damage * 0.7)) : damage;
  let actual = reduced;
  // 每 1.5 秒最多掉一成二的血，叠满武器也能看见几轮招式。基础血量不额外加厚。
  if (enemy.arenaKind) {
    // 先完成场地动作，再反击。一轮最多打掉四分之一，跨过半血前必定换招。
    const limit = openingLimit(enemy);
    actual = enemy.attackStage==='weak' ? Math.min(actual,Math.max(0,enemy.hp-limit)) : 0;
    if (!actual) { enemy.lastBlocked = damage; return false; }
  } else if (enemy.isBoss && enemy.maxHp) {
    const cap = Math.max(1, Math.round(enemy.maxHp * 0.12));
    if (!(elapsed < enemy.hurtUntil)) { enemy.hurtUntil = elapsed + 1.5; enemy.hurtTaken = 0; }
    actual = Math.min(actual, Math.max(0, cap - enemy.hurtTaken));
    enemy.hurtTaken += actual;
  }
  enemy.lastBlocked = damage - reduced; enemy.lastDamage = Math.min(enemy.hp ?? 1, actual);
  enemy.hp = Math.max(0, (enemy.hp ?? 1) - actual);
  enemy.hitUntil = elapsed + 0.16;
  if (enemy.hp) return false;
  enemy.isDefeated = true; enemy.defeatedAt = elapsed;
  return true;
}
export function fireWave(player, elapsed, bounds = { left: -18, right: 18 }, interval = .4) {
  if (elapsed + 1e-9 < (player.nextShot || 0)) return null;
  player.nextShot = elapsed + interval; player.attackUntil = elapsed + 0.22;
  const x = player.x + player.facing * 0.6;
  const endX = player.facing > 0 ? bounds.right + 2 : bounds.left - 2;
  const remaining = Math.max(2, (endX - x) * player.facing);
  return { kind: 'blade', x, y: player.y + 1.05, direction: player.facing, remaining,
    speed: Math.max(36, remaining / 0.75), slope: 0, age: 0, hitIds: new Set(), isActive: true };
}

export function fireSkill(player, elapsed, bounds, kind = 'blade') {
  const wave = fireWave(player, elapsed, bounds);
  if (!wave) return [];
  if (kind === 'blade') return [wave];
  player.nextShot = elapsed + (kind === 'bubble' ? 0.65 : 0.55);
  if (kind === 'bubble') return [{ ...wave, kind, speed: 22, slope: 0.04 }];
  return [-0.32, -0.16, 0, 0.16, 0.32].map(slope => ({ ...wave, kind: 'stars', slope, hitIds: new Set() }));
}

// 固定步长内用线段扫过目标，避免高速弹道穿过小怪或冰锥。
function contactTime(x, y, dx, dy, centerX, bottom, width, height, radius) {
  let entry = 0, exit = 1;
  for (const [start, delta, min, max] of [
    [x, dx, centerX - width / 2 - radius, centerX + width / 2 + radius],
    [y, dy, bottom - radius, bottom + height + radius],
  ]) {
    if (Math.abs(delta) < 1e-9) { if (start < min || start > max) return null; }
    else {
      const a = (min - start) / delta, b = (max - start) / delta;
      entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
      if (entry > exit) return null;
    }
  }
  return entry;
}

// 限制每一步的转角，沿最短的弧线转向目标。
export function turnTowards(wave, dx, dy, maxTurn) {
  wave.headingX ??= wave.direction;
  wave.headingY ??= wave.slope;
  if (!dx && !dy) return;
  const heading = Math.atan2(wave.headingY, wave.headingX);
  const difference = Math.atan2(dy, dx) - heading;
  const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
  const next = heading + Math.max(-maxTurn, Math.min(maxTurn, turn));
  wave.headingX = Math.cos(next);
  wave.headingY = Math.sin(next);
}

const contactScratch = [];
export function stepWave(wave, enemies, _platforms, dt, elapsed, icicles = [], hostileShots = []) {
  if (!wave.isActive) return [];
  const source = { x: wave.x, damage: wave.damage };
  let distance = Math.min(wave.remaining, wave.speed * dt);
  let isLeavingScreen = false;
  const isGuided = wave.isReturning || wave.kind === 'moonblade' || wave.kind === 'flame' || (wave.isCourseShot && wave.headingX != null);
  const headingX = isGuided ? wave.headingX : wave.direction;
  const headingY = isGuided ? wave.headingY : wave.slope;
  if (wave.flightBounds) {
    const b = wave.flightBounds;
    for (const [position, heading, low, high] of [[wave.x, headingX, b.left - 2, b.right + 2], [wave.y, headingY, (b.bottom ?? -Infinity) - 2, (b.top ?? Infinity) + 2]]) {
      if (!heading) continue;
      const toEdge = Math.max(0, ((heading > 0 ? high : low) - position) / heading);
      if (toEdge <= distance) { distance = toEdge; isLeavingScreen = true; }
    }
  }
  const dx = headingX * distance, dy = headingY * distance;
  const radius = wave.kind === 'bubble' ? 0.65 : (wave.radius ?? 0.25);
  const minX = Math.min(wave.x, wave.x + dx) - radius, maxX = Math.max(wave.x, wave.x + dx) + radius;
  const minY = Math.min(wave.y, wave.y + dy) - radius, maxY = Math.max(wave.y, wave.y + dy) + radius;
  contactScratch.length = 0;
  const roundHits = wave.volley?.[wave.isReturning ? 'back' : 'out'];
  for (const enemy of enemies) {
    if (roundHits?.includes(enemy.id)) continue;
    if (wave.isCourseShot && enemy.arenaKind && enemy.attackStage !== 'weak') continue;
    if (wave.kind === 'snowflake' && wave.targetId !== enemy.id) continue;
    if (enemy.isDefeated || enemy.isHidden || enemy.isDormant || wave.hitIds.has(enemy.id)) continue;
    if (wave.isCourseShot && Math.abs((wave.z || 0) - (enemy.z || 0)) > (wave.depth || 0.9) / 2 + (enemy.depth || 0.72) / 2) continue;
    if (enemy.x + enemy.width / 2 < minX || enemy.x - enemy.width / 2 > maxX || enemy.y + enemy.height < minY || enemy.y > maxY) continue;
    const time = contactTime(wave.x, wave.y, dx, dy, enemy.x, enemy.y, enemy.width, enemy.height, radius);
    if (time !== null) contactScratch.push({ enemy, time });
  }
  if (contactScratch.length > 1) contactScratch.sort((a, b) => a.time - b.time);
  const contacts = contactScratch;
  let iceHit, fraction = wave.isPiercing ? Infinity : contacts[0]?.time ?? Infinity;
  for (const target of icicles) {
    if (!target.isActive) continue;
    const time = contactTime(wave.x, wave.y, dx, dy, target.x, target.y - target.height / 2, target.width, target.height, radius);
    if (time !== null && time < fraction) {
      iceHit = target;
      fraction = time;
    }
  }
  const clash = wave.isCourseShot && findProjectileClash(wave, hostileShots, radius, dx, dy, radius);
  if (clash && clash.time <= fraction) {
    fraction = clash.time;
    iceHit = null;
    clash.shot.isActive = wave.isActive = false;
    wave.clash = { x: clash.x, y: clash.y };
  }
  fraction = Math.min(fraction, 1);
  wave.x += dx * fraction; wave.y += dy * fraction; wave.remaining -= distance; wave.age += dt;
  if (iceHit) breakIcicle(wave, iceHit);
  if (iceHit || wave.clash) {
    while (contacts.length && contacts.at(-1).time >= fraction) contacts.pop();
  }
  if (wave.remaining <= 0 || isLeavingScreen) wave.isActive = false;
  let targets = (wave.isPiercing ? contacts : contacts.slice(0, 1)).map(hit => hit.enemy);
  if (targets.length && !wave.isPiercing) wave.isActive = false;
  if (wave.kind === 'bubble' && !wave.clash && (contacts.length || !wave.isActive)) {
    wave.isActive = false;
    wave.burst = { x: wave.x, y: wave.y, radius: wave.burstRadius ?? 3.8 };
    // 大型首领边缘已被直接击中，即使中心在爆圈之外也保留这次命中。
    const directIds = new Set(targets.map(e=>e.id));
    targets = enemies.filter(e => !e.isDefeated && !e.isHidden && !e.isDormant && (!wave.isCourseShot || Math.abs((wave.z || 0) - (e.z || 0)) <= (wave.depth || 0.9) / 2 + (e.depth || 0.72) / 2) && (directIds.has(e.id) || Math.hypot(e.x - wave.x, e.y + e.height / 2 - wave.y) <= (wave.burstRadius ?? 3.8)));
  }
  return targets.filter(enemy => !wave.hitIds.has(enemy.id)).map(enemy => {
    wave.hitIds.add(enemy.id);
    roundHits?.push(enemy.id);
    source.damage = wave.isReturning && wave.volley?.out.includes(enemy.id)
      ? COURSE_ATTACKS.sister.returnDamage : wave.damage;
    const isDefeated = damageEnemy(enemy, elapsed, source);
    return { enemy, isDefeated, damage:enemy.lastDamage, blocked:enemy.lastBlocked };
  });
}
export function moveCampaignPlatforms(lifts, elapsed) {
  for (const p of lifts) {
    const x=p.x,y=p.y, offset=(1-Math.cos(elapsed/p.period*Math.PI*2))*p.travel/2;
    p.x=p.baseX+(p.axis==='x'?offset:0); p.y=p.baseY+(p.axis==='y'?offset:0);
    p.deltaX=p.x-x; p.deltaY=p.y-y;
  }
}
