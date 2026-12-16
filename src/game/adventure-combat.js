import { fireSkill, stepWave, damageEnemy, turnTowards } from './combat.js';
import { glideCatch, glideRelease, THROW_RELEASE, trackCourseTarget } from './course-play.js';
import { upgradePower, weaponShotCount, skillRank } from './adventure.js';
import { WEAPONS } from '../../shared/adventure-catalog.js';
import { BURST_SKILLS, isBurstSkill } from '../../shared/combat-catalog.js';
import { weaponDamage, attackDamage } from './growth.js';
import { placeLightblade, stepLightblade } from './melee.js';
import { currentWeapon } from './attack-bindings.js';
import { isBurstReady } from './magic.js';

export { projectileKinds as PROJECTILE_KINDS } from './projectile-state.js';

export function attackSource(wave) {
  return WEAPONS[wave.firingWeapon] || isBurstSkill(wave.firingWeapon) ? wave.firingWeapon : wave.source || wave.kind;
}

// 只发射当前手上那把基础武器；换武器由 Q 在游玩中即时切换。
export function fireLoadout(player, elapsed, bounds, adventure, index = 0, activeWaves = player.weaponWaves || [], weapon = currentWeapon(adventure)) {
  if (!WEAPONS[weapon] || weapon !== currentWeapon(adventure)
      || adventure.magic?.active.length || adventure.magic?.gap > 0
      || elapsed < (player.weaponShots?.[weapon] || 0)
      || activeWaves.some(wave => wave.isActive && (wave.ownerIndex ?? 0) === index && attackSource(wave) === weapon)) return [];
  player.weaponShots ||= {}; player.weaponCycles ||= {};
  const emitter = { ...player, nextShot: player.weaponShots[weapon] || 0 };
  const waves = fireAdventureWeapon(emitter, elapsed, bounds, weapon, upgradePower(adventure, index, weapon));
  if (!waves.length) return waves;
  player.weaponShots[weapon] = emitter.nextShot;
  player.attackUntil = Math.max(player.attackUntil || 0, emitter.attackUntil);
  player.weaponCycles[weapon] = ((player.weaponCycles[weapon] || 0) + 1) % 60;
  if (adventure.qualities?.[`weapon:${weapon}`] === 'legendary') {
    const root = waves[0];
    if(weapon==='boomerang'&&player.weaponCycles[weapon]%1===0){/* 星镖传奇在 step 里处理 */}
  }
  waves.forEach(wave => { wave.firingWeapon = weapon; wave.ownerIndex = index; });
  player.weaponWaves = activeWaves.filter(wave => wave.isActive).concat(waves);
  return waves;
}

export function fireAdventureWeapon(player, elapsed, bounds, weapon, powers = {}) {
  if (!WEAPONS[weapon]) return [];
  const base = fireSkill(player, elapsed, bounds, 'blade');
  if (!base.length) return [];
  const root = base[0];
  if (weapon === 'lightblade') {
    const rate = 1 + .18 * (powers.rapid || 0), duration = .18 / rate;
    const count = weaponShotCount(weapon,powers);
    player.nextShot = elapsed + WEAPONS[weapon].interval / rate;
    player.attackUntil = elapsed + duration + (count - 1) * .08 / rate;
    return Array.from({length:count},(_,i) => {
      const wave = {...root,kind:weapon,speed:0,remaining:0,flightBounds:{...bounds},delay:i*.08/rate,duration,
        reach:5.6+(powers.area || 0)*.25+(powers.legendary ? .6 : 0),halfHeight:1.05+(powers.area || 0)*.08,
        damage:weaponDamage(weapon,powers.attackGrowth || 0,powers.weaponRank || 1),powers:{...powers},hitIds:new Set()};
      placeLightblade(wave,player);
      return wave;
    });
  }
  let shots = base;
  if (weapon === 'boomerang') shots = [{ ...root, kind: weapon, speed: 22 }];
  if (weapon === 'moonblade') shots = [{ ...root, kind:weapon, speed:20, remaining:Math.max(40, root.remaining * 2), targetId:null, headingX:root.direction, headingY:0 }];
  const count=weaponShotCount(weapon,powers);
  shots=shots.flatMap(shot=>Array.from({length:count},(_,i)=>({...shot,y:shot.y+i*Math.min(.65,2/Math.max(1,count-1)),slope:shot.slope,hitIds:new Set()})));
  if(weapon==='moonblade')shots.forEach((shot,i)=>{
    const offset=i-(count-1)/2,angle=offset*Math.min(.24,1.2/Math.max(1,count-1));
    shot.y=root.y+offset*Math.min(.4,1.6/Math.max(1,count-1));
    shot.headingX=Math.cos(angle)*root.direction;shot.headingY=Math.sin(angle);shot.targetOffset=i;
  });
  player.nextShot = elapsed + WEAPONS[weapon].interval / (1 + 0.18 * (powers.rapid || 0));
  return shots.map(shot => ({ ...shot, speed:shot.speed * (1 + 0.18 * (powers.rapid || 0)), flightBounds:{...bounds}, damage:weaponDamage(weapon,powers.attackGrowth || 0,powers.weaponRank || 1), powers: { ...powers }, burstRadius: 3.8 + (powers.area || 0) * 0.7, radius: (weapon==='moonblade'?.7:.25) + (powers.area || 0) * 0.12, hitIds: new Set(shot.hitIds) }));
}

// 冷却型主动技：按 K 放一波加强弹道。
export function fireBurstSkill(player, elapsed, bounds, adventure, skillId, index = 0) {
  const skill = BURST_SKILLS[skillId];
  if (!skill || !isBurstReady(adventure.magic, skillId) || adventure.magic?.active.length || adventure.magic?.gap > 0) return [];
  const powers = upgradePower(adventure, index, skillId);
  const rank = skillRank(adventure, skillId);
  const base = fireSkill(player, elapsed, bounds, skillId === 'bubble' ? 'bubble' : 'blade');
  if (!base.length) return [];
  const root = base[0];
  const damage = attackDamage(skillId, powers.attackGrowth || 0, rank);
  let shots = [{ ...root, kind: skill.kind }];
  if (skillId === 'boomerang') shots = [{ ...root, kind: skill.kind, speed: 22 }];
  if (skillId === 'seed') shots = [{ ...root, kind: skill.kind, speed: 13, slope: 0.08 }];
  if (skillId === 'firefly') shots = [{ ...root, kind: skill.kind, speed: 18 }];
  // 喷火：五团火散开飞出，用朝向向量拐弯追怪。
  if (skillId === 'flame') shots = [{ ...root, kind: skill.kind, speed: 20, slope: 0, headingX: root.direction, headingY: 0 }];
  if (skillId === 'stars') shots = [{ ...root, kind: skill.kind }];
  if (skillId === 'blade') shots = [{ ...root, kind: skill.kind }];
  if (skillId === 'bubble') shots = [{ ...root, kind: skill.kind }];
  let count = skill.shots + (skillId === 'stars' ? (powers.fan || 0) * 2 : 0) + (skillId === 'firefly' ? Number(!!powers.seek) : 0);
  if (powers.double) count *= 2;
  shots = shots.flatMap(shot => Array.from({ length: count }, (_, i) => {
    const spread = i - (count - 1) / 2;
    if (skillId === 'flame') {
      const angle = spread * Math.min(.22, 1.1 / Math.max(1, count - 1));
      return {
        ...shot,
        y: root.y + spread * Math.min(.4, 1.6 / Math.max(1, count - 1)),
        headingX: Math.cos(angle) * root.direction,
        headingY: Math.sin(angle),
        direction: root.direction,
        targetOffset: i,
        hitIds: new Set(),
      };
    }
    return {
      ...shot,
      y: shot.y + i * Math.min(.65, 2 / Math.max(1, count - 1)),
      slope: skillId === 'stars' ? spread * Math.min(.16, .9 / Math.max(1, count - 1)) : shot.slope,
      hitIds: new Set(),
    };
  }));
  if (adventure.qualities?.[`spell:${skillId}`] === 'legendary') {
    powers.legendary = 1;
    if (skillId === 'blade') {
      const first = shots[0];
      shots.push({ ...first, direction: -first.direction, remaining: Math.max(2, (first.x - (first.direction > 0 ? bounds.left : bounds.right)) * first.direction), damage: Math.round(damage * .5), powers: {}, hitIds: new Set() });
    }
    if (skillId === 'flame') {
      for (let i = 0; i < 4; i++) shots.push({ ...shots[0], kind: 'pulse', source: 'flame', x: root.x + root.direction * 4, y: root.y + 1.5, delay: .3 * i, age: 0, radius: 4.5, damage: Math.round(damage * 1.5), powers: {}, hitIds: new Set(), isActive: true });
    }
    if (skillId === 'firefly') powers.seek = Math.max(1, powers.seek || 0);
  }
  const magic = adventure.magic;
  magic.cooldowns ||= {};
  magic.cooldowns[skillId] = skill.cooldown;
  magic.gap = 0.35;
  const areaBoost = 1.5;
  return shots.map(shot => ({
    ...shot,
    isActive: true,
    age: shot.age || 0,
    speed: (shot.speed || 28) * (1 + 0.18 * (powers.rapid || 0)),
    flightBounds: { ...bounds },
    damage: shot.damage || damage,
    powers: { ...powers },
    burstRadius: (3.8 + (powers.area || 0) * 0.7) * areaBoost,
    radius: ((skillId === 'moonblade' ? .7 : .25) + (powers.area || 0) * 0.12 + (skillId === 'blade' ? (powers.wide || 0) * 0.25 : 0)) * areaBoost,
    firingWeapon: skillId,
    ownerIndex: index,
    isBurst: true,
    hitIds: new Set(shot.hitIds),
  }));
}

export function areaAttack(x, y, radius, enemies, elapsed, powers = {}) {
  return enemies.filter(e => !e.isDefeated && !e.isDormant && !e.isHidden && Math.hypot(e.x - x, e.y + e.height / 2 - y) < radius).map(enemy => {
    if (powers.frost) enemy.slowUntil = elapsed + 1.5 + powers.frost;
    const isDefeated = damageEnemy(enemy, elapsed, { x, damage:powers.damage || Math.round(12 * (1 + (powers.attackGrowth || 0) * 0.1)) });
    return { enemy, isDefeated, damage:enemy.lastDamage, blocked:enemy.lastBlocked };
  });
}
export function stepAdventureWave(wave, enemies, platforms, dt, elapsed, owner, hostileShots = [], icicles = []) {
  if (!wave.isActive) return { hits: [], spawned: [] };
  const powers = wave.powers || {}, spawned = [];
  const active = enemies;
  const isSisterThrow = wave.isCourseShot && wave.kind === 'boomerang';
  if (wave.isCourseShot && wave.isWindingUp) {
    // 按下时锁定方向。跳跃和跑动仍会带着手里的武器一起走。
    // 引臂期间可能刚好展开或收起滑翔翼，按离手当帧的姿势定位。
    const grip = owner.gliding ? glideRelease[wave.kind] : null;
    wave.x = owner.x + wave.direction * (grip?.x ?? wave.gripX ?? 1.2);
    wave.y = owner.y + (grip?.y ?? wave.gripY ?? 1.05);
    wave.throwY = owner.y;
    wave.throwX = owner.x;
    const windup = Math.min(dt, Math.max(0, THROW_RELEASE - wave.age));
    wave.age += windup;
    if (wave.age < THROW_RELEASE) return { hits: [], spawned };
    wave.isWindingUp = false;
    dt -= windup;
  }
  if (wave.kind === 'pulse') {
    wave.age += dt;
    if (wave.age < wave.delay) return { hits: [], spawned };
    wave.isActive = false;
    wave.burst = { x: wave.x, y: wave.y, radius: wave.radius };
    return { hits: areaAttack(wave.x, wave.y, wave.radius, active, elapsed, {...powers,damage:wave.damage}), spawned };
  }
  if (!wave.isCourseShot && (wave.kind === 'moonblade' || wave.kind === 'flame')) {
    // 追逐太久就沿当前方向出屏，避免绕圈耗尽射程却在屏幕中间凭空补发。
    if (wave.flightBounds && (wave.age >= 2.5 || wave.remaining <= wave.speed * dt) && !wave.isCoasting) {
      wave.isCoasting = true; wave.targetId = null;
      wave.headingX = wave.direction; wave.headingY = 0;
      wave.remaining = Math.max(2, (wave.direction > 0 ? wave.flightBounds.right + 2 - wave.x : wave.x - wave.flightBounds.left + 2));
    }
    const targets=[];
    let target=null;
    const reach = wave.kind === 'flame' ? 576 : 484; // 喷火追得更远一点（约 24）
    for (const enemy of active) {
      if (wave.isCoasting || enemy.isDormant || enemy.isHidden || enemy.isDefeated || wave.hitIds.has(enemy.id) || wave.flightBounds && (enemy.x < wave.flightBounds.left || enemy.x > wave.flightBounds.right)) continue;
      const dx=enemy.x-wave.x,dy=enemy.y+enemy.height/2-wave.y;
      if (dx*dx+dy*dy>reach) continue;
      if (enemy.id===wave.targetId) { target=enemy; break; }
      targets.push(enemy);
    }
    if (targets.length) target ||= targets.sort((a,b)=>Math.hypot(a.x-wave.x,a.y+a.height/2-wave.y)-Math.hypot(b.x-wave.x,b.y+b.height/2-wave.y))[(wave.targetOffset || 0)%targets.length];
    wave.targetId=target?.id ?? null;
    if (target) {
      const rate = wave.kind === 'flame' ? 14 : 12;
      turnTowards(wave, target.x - wave.x, target.y + target.height / 2 - wave.y, rate * dt);
      wave.direction = Math.sign(wave.headingX) || wave.direction;
    }
  }
  if (wave.isReturning) {
    const grip = isSisterThrow && owner.gliding ? glideCatch : null;
    const dx = owner.x + (grip ? owner.facing*grip.x : 0) - wave.x;
    const dy = owner.y + (grip?.y ?? 1.05) - wave.y;
    const distance = Math.hypot(dx, dy);
    wave.headingX = dx / (distance || 1);
    wave.headingY = dy / (distance || 1);
    wave.remaining = distance;
  } else if (wave.isCourseShot && (isSisterThrow || wave.flightBounds)) {
    trackCourseTarget(wave, active, dt);
  } else if (!wave.isCourseShot && ['firefly','stars','seed','boomerang'].includes(wave.kind)) {
    let target, nearest = Infinity;
    for (const enemy of active) {
      if (enemy.isDormant || enemy.isHidden || enemy.isDefeated || (enemy.x - wave.x) * wave.direction <= -0.5 || Math.abs(enemy.x - wave.x) >= 18) continue;
      const distance = Math.hypot(enemy.x - wave.x, enemy.y - wave.y);
      if (distance < nearest) { nearest = distance; target = enemy; }
    }
    if (target) wave.slope = Math.max(wave.kind==='firefly'?-1:-.55, Math.min(wave.kind==='firefly'?1:.55, (target.y + target.height / 2 - wave.y) / Math.max(1, Math.abs(target.x - wave.x))));
  }
  const hits = wave.kind === 'lightblade'
    ? stepLightblade(wave, active, dt, elapsed, owner, hostileShots, icicles)
    : stepWave(wave, active, platforms, dt, elapsed, icicles, hostileShots);
  if (isSisterThrow && !wave.isReturning && wave.remaining <= 0 && !wave.clash) {
    wave.isReturning = true;
    wave.targetId = null;
    wave.isActive = true;
    wave.volley ??= {out:[...wave.hitIds],back:[],targets:[]};
    wave.hitIds.clear();
  } else if (isSisterThrow && wave.isReturning && !wave.isActive && !wave.clash && !wave.slope) {
    owner.caughtAt = elapsed;
    owner.catchDirection = wave.direction;
  }
  if (wave.kind !== 'lightblade' && wave.flightBounds && (wave.x < wave.flightBounds.left - 2 || wave.x > wave.flightBounds.right + 2 || wave.y < (wave.flightBounds.bottom ?? -Infinity) - 2 || wave.y > (wave.flightBounds.top ?? Infinity) + 2)) wave.isActive = false;
  if (wave.volley && (!wave.isActive || wave.isReturning)) wave.volley.targets[wave.lane] = null;
  if (wave.kind === 'seed' && (hits.length || !wave.isActive)) {
    wave.isActive = false;
    const radius = (2.8 + (powers.area || 0) * 0.5) * (wave.isBurst ? 1.5 : 1);
    const ids = new Set(hits.map(h => h.enemy.id));
    hits.push(...areaAttack(wave.x, wave.y, radius, active.filter(e => !ids.has(e.id)), elapsed, {...powers,damage:wave.damage}));
    wave.burst = { x: wave.x, y: wave.y, radius };
    if (powers.bloom || powers.legendary) spawned.push({ kind: 'pulse', x: wave.x + wave.direction * 1.5, y: wave.y, radius, age: 0, delay: 0.6, isActive: true, powers, damage:Math.round(wave.damage * 0.5) });
  }
  if (wave.kind === 'bubble' && wave.burst && (powers.linger || powers.legendary)) {
    for (let i = 1; i <= 2; i++) spawned.push({ kind: 'pulse', x: wave.x, y: wave.y, radius: 3.8 * (wave.isBurst ? 1.5 : 1), age: 0, delay: i * 0.65, isActive: true, powers: powers.legendary?{...powers,frost:Math.max(1,powers.frost || 0)}:powers, damage:Math.round(wave.damage * 0.4) });
  }
  if (wave.kind === 'boomerang' && hits.length && (powers.returnSplit || powers.legendary)) {
    for (const slope of [-0.2, 0.2]) spawned.push({ ...wave, kind: 'stars', direction:-wave.direction, remaining:8, age:0, isActive:true, slope, powers: {}, hitIds: new Set(wave.hitIds) });
  }
  if(powers.legendary && wave.kind==='moonblade' && hits.length && !wave.isLegendChild && !wave.didLegendSplit){
    wave.didLegendSplit=true;
    spawned.push({...wave,damage:Math.round(wave.damage*.45),remaining:18,age:0,isActive:true,isLegendChild:true,targetId:null,powers:{},hitIds:new Set(wave.hitIds)});
  }
  for (const hit of [...hits]) {
    if (wave.bindingCharge && !wave.bindingCharge.isUsed) {
      wave.bindingCharge.isUsed = true;
      hit.enemy.boundUntil = elapsed + (hit.enemy.isBoss ? 0.25 : hit.enemy.isElite ? 0.7 : 1.6);
    }
    if (powers.frost) hit.enemy.slowUntil = elapsed + 1.5 + powers.frost;
    if (powers.chain && !wave.isChained) {
      const targets = active.filter(e => !e.isDormant && !e.isHidden && !e.isDefeated && !wave.hitIds.has(e.id) && Math.hypot(e.x - hit.enemy.x, e.y - hit.enemy.y) < 4 + powers.chain).slice(0, powers.chain);
      for (const enemy of targets) { wave.hitIds.add(enemy.id); const isDefeated=damageEnemy(enemy, elapsed, {x:wave.x,damage:Math.round(wave.damage*0.5)}); hits.push({ enemy, isDefeated, damage:enemy.lastDamage, blocked:enemy.lastBlocked }); }
    }
    if (powers.split && !wave.isSplit) for (const slope of [-0.25, 0.25]) spawned.push({ ...wave, kind: 'stars', speed:wave.speed || 28*(1+.18*(powers.rapid || 0)), damage:Math.max(1,Math.round(wave.damage*0.4)), x: hit.enemy.x, y: hit.enemy.y + 1, slope, remaining: 8, age: 0, isActive: true, isSplit: true, powers: {}, hitIds: new Set([hit.enemy.id]) });
  }
  for (const child of spawned) { child.firingWeapon = wave.firingWeapon || attackSource(wave); child.ownerIndex = wave.ownerIndex ?? 0; }
  return { hits, spawned };
}
