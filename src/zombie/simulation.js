import { COURSE_ATTACKS, INITIAL_LIVES } from '../game/characters.js';
import {
  distance,
  move,
  toward,
  solid,
  start,
  district,
  inWind,
  inWater,
  visible,
  reachable,
  nearRock,
  stones,
  beach,
  deck,
  ford,
} from './town.js';

import {
  newTerrain,
  effect,
  tell,
  damage,
  mechanisms,
  leap,
  airborne,
  stomp,
  impact,
  eventNight,
} from './mechanisms.js';

export const nightSeconds = 300,
  starGoal = 8;
export const phases = ['playing', 'paused', 'upgrade', 'fallen', 'over', 'dawn'];
export function newGame(character = 'sister', best = 0) {
  return {
    version: 2,
    ...newTerrain(),
    character,
    best,
    night: 1,
    elapsed: 0,
    phase: 'playing',
    lives: INITIAL_LIVES,
    hp: COURSE_ATTACKS[character].hp,
    stars: 0,
    skills: { power: 0, shield: 0, magnet: 0 },
    armor: 0,
    serial: 0,
    player: { ...start, facing: 1, walk: 0, dx: 1, dy: 0, leap: 0, protection: 0 },
    enemies: [],
    shots: [],
    drops: [],
    effects: [],
    warnings: [],
    springTime: 0,
    fireTime: 0,
    volleys: 0,
    spawnTime: 0,
    isBossSent: false,
    message: '',
    messageTime: 0,
  };
}

function pushAway(s) {
  for (const z of s.enemies) {
    const d = distance(z, s.player);
    if (d > 235) continue;
    const angle = Math.atan2(z.y - s.player.y, z.x - s.player.x);
    for (let i = d; i < 235; i += 6) move(z, 6 * Math.cos(angle), 6 * Math.sin(angle), s);
    z.stun = 1.25;
    z.charge = 0;
    z.warningUntil = 0;
  }
  effect(s, 'ring', s.player);
  s.player.protection = 2.5;
}
export function command(s, action) {
  if (s.phase === 'playing' && action === 'pause') s.phase = 'paused';
  else if (s.phase === 'paused' && action === 'resume') s.phase = 'playing';
  else if (s.phase === 'fallen' && action === 'revive' && s.lives > 0) {
    s.hp = COURSE_ATTACKS[s.character].hp;
    pushAway(s);
    s.phase = 'playing';
  } else if (s.phase === 'upgrade' && Object.hasOwn(s.skills, action)) {
    s.skills[action]++;
    if (action === 'shield') s.armor++;
    s.player.protection = Math.max(0.8, s.player.protection);
    s.phase = 'playing';
  } else if (s.phase === 'dawn' && action === 'next') {
    const { character, best, night, lives, skills, stars, armor } = s;
    Object.assign(s, newGame(character, best), { night: night + 1, lives, skills, stars, armor });
  }
  return s;
}

function hurt(s, amount) {
  const p = s.player;
  if (
    p.protection > 0 ||
    p.leap > 0 ||
    p.stone ||
    (p.high && s.traps[8].phase === 'active') ||
    s.phase !== 'playing'
  )
    return;
  if (s.armor) {
    s.armor--;
    pushAway(s);
    return;
  }
  if (s.elapsed > 15 && s.elapsed - (s.lastHurt ?? -10) < 4 && s.elapsed - (s.bufferedAt ?? -10) > 7) {
    s.spawnTime = Math.max(s.spawnTime, 4);
    s.bufferedAt = s.elapsed;
  }
  s.lastHurt = s.elapsed;
  p.protection = 1.25;
  s.hp = Math.max(0, s.hp - amount);
  effect(s, 'hurt', p);
  if (s.hp === 0) {
    s.lives--;
    s.phase = s.lives ? 'fallen' : 'over';
  }
}

function walk(s, input, dt) {
  const p = s.player;
  s.angle = input.reset ? 0 : (s.angle + (input.turn || 0) * dt + (input.drag || 0)) % (2 * Math.PI);
  const c = Math.cos(s.angle),
    h = Math.sin(s.angle);
  const x = (input.x || 0) * c - (input.y || 0) * h,
    y = (input.y || 0) * c + (input.x || 0) * h;
  const len = Math.hypot(x, y),
    old = { x: p.x, y: p.y };
  p.protection = Math.max(0, p.protection - dt);
  if (!p.leap && len) {
    p.dx = x / len;
    p.dy = y / len;
    if (input.x) p.facing = Math.sign(input.x);
  }
  if (!input.jump) p.isJumpBlocked = false;
  leap(s, input.jump && !p.heldJump);
  p.heldJump = !!input.jump;
  if (p.leap) airborne(s, dt);
  else if (len && !p.stone && !p.isJumpBlocked) {
    const speed =
      inWater(p) && !s.open[2] ? 155 : inWind(p, s.elapsed, eventNight(s, 3)) && p.dx > 0.25 ? 470 : 290;
    move(p, p.dx * speed * dt, p.dy * speed * dt, s);
    if (!nearRock(p)) p.high = false;
  }
  const travel = distance(p, old);
  p.isMoving = travel > 0.01;
  p.walk += travel;
}
function targetBank(p) {
  if (!p.stone) return p;
  const line = stones[p.stone.line];
  return p.stone.index < line.length / 2 ? line[0] : line.at(-1);
}
function spawnPoint(s, isBoss, angle = Math.random() * Math.PI * 2) {
  const p = s.player;
  const dest = p.flight?.from ?? targetBank(p);
  for (let i = 0; i < 36; i++) {
    const a = angle + i * 2.4;
    const point = { x: p.x + Math.cos(a) * (isBoss ? 415 : 550), y: p.y + Math.sin(a) * (isBoss ? 300 : 355) };
    if (
      !solid(point.x, point.y, 7, s) &&
      !deck(point) &&
      !ford(point) &&
      !beach(point) &&
      reachable(point, dest, s) &&
      !s.enemies.some(z => distance(z, point) < 65) &&
      !s.warnings.some(w => distance(w, point) < 75)
    )
      return point;
  }
}
function arrive(s, kind, point) {
  const hp = { boss: 980, runner: 24, pot: 46, walker: 36, door: 48, frog: 32, drummer: 45 }[kind];
  const growth = Math.min(10, s.night - 1);
  s.enemies.push({
    ...point,
    kind,
    id: ++s.serial,
    hp: hp + growth * (kind === 'boss' ? 210 : 6),
    hasHat: kind === 'pot',
    stun: 0,
    warningUntil: 0,
    charge: 0,
    ready: s.elapsed + 0.6,
    flash: 0,
    walk: 0,
    facing: 1,
  });
}
function spawn(s) {
  // 只回收远在镜头之外的普通追兵，跨区时保留身后的队伍和大僵尸。
  s.enemies = s.enemies.filter(z => z.kind === 'boss' || distance(z, s.player) < 1550);
  if (s.elapsed >= 240 && !s.isBossSent) {
    const point = spawnPoint(s, true);
    if (point) {
      arrive(s, 'boss', point);
      s.isBossSent = true;
      tell(s, '大僵尸来了，快跑出橙色圈！');
    }
  }
  const minute = Math.floor(s.elapsed / 60);
  const extra = Math.min(12, s.night - 1);
  if (s.spawnTime <= 0) {
    // 每组之间留出捡星星的空当。第四分钟起让两侧的路灯同时亮起。
    s.spawnTime = Math.max(2.4, 4.5 - minute * 0.28 - extra * 0.16);
    const isPair = minute >= 3 || (minute >= 1 && Math.random() < 0.4);
    // 开场从同一侧分散靠近，留出另一侧给孩子起跑。沿用原来的同屏上限。
    const isOpening = s.elapsed < 15;
    const openingBonus = isOpening ? (s.serial === 0 ? 2 : 1) : 0;
    const rush = (s.elapsed >= 40 && s.elapsed < 105) || (s.elapsed >= 155 && s.elapsed < 240);
    const group = 1 + openingBonus + Number(isPair) + Math.min(3, extra) + Number(rush);
    if (rush) s.spawnTime *= 0.72;
    const count = Math.min(
      (s.elapsed < 40 ? 6 : s.elapsed < 105 ? 12 : s.elapsed < 155 ? 6 : s.elapsed < 240 ? 16 : 10) +
        extra -
        s.enemies.length -
        s.warnings.length,
      group,
    );
    const angle = isOpening ? (Math.random() - 0.5) * 0.16 : Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const offset = isOpening ? (i - (count - 1) / 2) * 0.46 : i * Math.PI + (i >= 2 ? 0.48 : 0);
      const point =
        s.serial === 0 && isOpening && distance(s.player, start) < 5 && i < 3
          ? { ...start, x: start.x + [489, 533, 480][i], y: start.y + [-170, 0, 158][i] }
          : spawnPoint(s, false, angle + offset);
      if (point) {
        const roll = Math.random();
        let kind = 'walker';
        if (minute >= 1 && roll > 0.72) kind = 'runner';
        if (minute >= 2 && roll < 0.22) kind = 'pot';
        if (minute === 1 && s.elapsed < 66) kind = 'runner';
        if (minute === 2 && s.elapsed < 126) kind = 'pot';
        const zone = district(point);
        if (s.elapsed > 18) {
          if ([2, 5, 8].includes(zone) && roll > 0.75) kind = 'frog';
          else if ((zone === 3 || s.elapsed > 128) && roll > 0.83) kind = 'door';
          if (
            (s.elapsed > 140 || eventNight(s, 5)) &&
            roll < 0.14 &&
            !s.enemies.some(e => e.kind === 'drummer') &&
            !s.warnings.some(w => w.kind === 'drummer')
          )
            kind = 'drummer';
        }
        s.warnings.push({ ...point, kind, at: s.elapsed + 0.85 });
      }
    }
  }
  s.warnings = s.warnings.filter(w => {
    if (w.at > s.elapsed) return true;
    if (distance(s.player, w) > 155) arrive(s, w.kind, w);
    return false;
  });
}
export const stompRadius = 177;
function chase(s, z, dt) {
  z.flash = Math.max(0, z.flash - dt);
  z.slow = Math.max(0, (z.slow || 0) - dt);
  if (z.stun > 0) {
    z.stun = Math.max(0, z.stun - dt);
    return;
  }
  const p = s.player,
    isBoss = z.kind === 'boss';
  const d = distance(z, p);
  if (z.warningUntil) {
    if (s.elapsed < z.warningUntil) return;
    z.warningUntil = 0;
    if (isBoss) {
      effect(s, 'stomp', z);
      stomp(s, z, stompRadius);
      if (d < stompRadius) hurt(s, 30);
      z.ready = s.elapsed + (eventNight(s, 7) ? 1.6 : 2);
      return;
    }
    z.charge = 0.62;
    z.ready = s.elapsed + 4;
  }
  if (
    !p.stone &&
    s.elapsed >= z.ready &&
    !z.charge &&
    ((isBoss && d < 160) || (z.kind === 'runner' && d < 370))
  ) {
    z.warningUntil = s.elapsed + (isBoss ? 1.45 : 0.68);
    z.dx = (p.x - z.x) / (d || 1);
    z.dy = (p.y - z.y) / (d || 1);
    effect(s, isBoss ? 'warning' : 'dash', z, 0.3);
    return;
  }
  const goal = p.flight?.from ?? targetBank(p);
  if (p.stone && distance(z, goal) < 114) return;
  const target = toward(z, goal, s);
  const norm = distance(z, target) || 1;
  const speed =
    (isBoss ? (eventNight(s, 7) ? 280 : 255) : z.kind === 'pot' ? 75 : 96) +
    Math.min(65, (s.night - 1) * 6 + s.elapsed * 0.1);
  const beat = s.enemies.some(
    other => other.kind === 'drummer' && other.hp > 0 && !other.stun && distance(z, other) < 465,
  );
  const stride =
    (inWater(z) && z.kind !== 'frog' && !s.open[2] ? 0.43 : 1) * dt * (z.slow ? 0.6 : beat ? 1.28 : 1);
  const dx = z.charge ? z.dx * 490 : ((target.x - z.x) / norm) * speed;
  const dy = z.charge ? z.dy * 490 : ((target.y - z.y) / norm) * speed;
  z.charge = Math.max(0, z.charge - dt);
  if (Math.abs(dx) > 1) z.facing = Math.sign(dx);
  z.walk += stride * speed;
  const old = { x: z.x, y: z.y };
  move(z, dx * stride, dy * stride, s);
  if (z.charge && distance(old, z) < stride * 460) {
    impact(s, z, -1);
    return;
  }
  for (const other of s.enemies) {
    if (other === z) continue;
    const gap = distance(z, other);
    if (gap < 63 && gap > 0) move(z, ((z.x - other.x) / gap) * dt * 66, ((z.y - other.y) / gap) * dt * 66, s);
  }

  if (!isBoss && distance(z, p) < 62 && visible(z, p, s)) hurt(s, z.kind === 'runner' ? 16 : 12);
}

function seek(s, from) {
  let target,
    score = Infinity;
  for (const z of s.enemies) {
    const d = distance(z, from);
    if (z.hp <= 0 || d > 460 || from.hits?.includes(z.id)) continue;
    const rank =
      d +
      (visible(from, z, s) ? 0 : 600) -
      (z.kind === 'drummer' ? 140 : 0) -
      (s.character === 'dad' ? Math.min(z.hp, 100) * 2 : 0) +
      (s.character === 'mom' ? (z.y - from.y) * 0.6 : 0);
    if (rank < score) {
      target = z;
      score = rank;
    }
  }
  return target;
}
function fire(s) {
  const p = s.player,
    attack = COURSE_ATTACKS[s.character];
  s.fireTime = attack.interval;
  s.volleys++;
  const target = seek(s, p);
  const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : Math.atan2(p.dy, p.dx);
  p.aim = Math.cos(angle - s.angle) < 0 ? -1 : 1;
  p.thrown = s.elapsed;
  const count = 1 + (s.volleys % 3 === 0 ? Math.min(3, s.skills.power) : 0);
  for (let i = 0; i < count; i++) {
    const a = angle + (i - (count - 1) * 0.5) * 0.75;
    s.shots.push({ x: p.x, y: p.y, angle: a, age: 0, hits: [], isReturning: false });
  }
}
function hit(s, z, q) {
  const a = COURSE_ATTACKS[s.character];
  q.hits.push(z.id);
  z.flash = 0.15;
  if (z.hasHat) {
    z.hasHat = false;
    effect(s, 'pot', z);
    return;
  }
  const n = q.isReturning ? a.returnDamage : a.damage + Math.max(0, s.skills.power - 3) * 3;
  if (damage(s, z, n) || z.kind === 'boss' || !s.skills.power) return;
  // 强化后的击退也能把怪送出没有护栏的水岸。
  for (let j = 0; j < 6; j++) {
    const next = { x: z.x + Math.cos(q.angle) * 9, y: z.y + Math.sin(q.angle) * 9 };
    if (solid(next.x, next.y, 0, s)) {
      if (deck(next) || ford(next)) impact(s, z, deck(next) ? 5 : 2);
      else if (beach(z) && next.y > z.y) impact(s, z, 8);
      break;
    }
    Object.assign(z, next);
  }
}
function fly(s, q, dt) {
  const isBoomerang = s.character === 'sister';
  q.age += dt;
  if (isBoomerang && !q.isReturning && (q.age > 0.76 || distance(q, s.player) > 600)) {
    q.isReturning = true;
    q.hits = [];
  }
  const target = q.isReturning ? s.player : seek(s, q);
  if (target) {
    const delta = Math.atan2(target.y - q.y, target.x - q.x) - q.angle;
    const turn = q.isReturning ? Math.PI : dt * (distance(q, target) < 150 ? 24 : 10);
    q.angle += Math.max(-turn, Math.min(turn, Math.atan2(Math.sin(delta), Math.cos(delta))));
  }
  const speed = q.isReturning ? 1140 : 795;
  q.x += Math.cos(q.angle) * speed * dt;
  q.y += Math.sin(q.angle) * speed * dt;
  for (const z of s.enemies) {
    if (z.hp <= 0 || q.hits.includes(z.id) || distance(q, z) > (z.kind === 'boss' ? 114 : 76)) continue;
    hit(s, z, q);
    if (!isBoomerang) return false;
  }
  if (q.isReturning && distance(q, s.player) < 27) return false;
  return q.age < (isBoomerang ? 2.4 : 1.1);
}

function collect(s, dt) {
  for (let i = s.drops.length - 1; i >= 0; i--) {
    const drop = s.drops[i],
      p = s.player,
      d = distance(p, drop);
    if (drop.kind === 'star' && d > 46 && d < 100 + s.skills.magnet * 48 + (s.cat ? 128 : 0)) {
      const k = Math.min(1, (dt * 650) / d);
      drop.x += (p.x - drop.x) * k;
      drop.y += (p.y - drop.y) * k;
    }
    if (d > 48) continue;
    s.drops.splice(i, 1);
    if (drop.kind === 'heart') {
      s.hp = Math.min(COURSE_ATTACKS[s.character].hp, s.hp + 50);
      effect(s, 'heart', p);
    } else if (++s.stars >= starGoal) {
      s.stars -= starGoal;
      s.phase = 'upgrade';
      return;
    }
  }
}

export function step(s, input, dt) {
  if (s.phase !== 'playing') return;
  const minute = Math.floor(s.elapsed / 60);
  s.elapsed += dt;
  if (Math.floor(s.elapsed / 60) !== minute && minute < 3) {
    tell(s, ['小红鞋来了，往旁边闪！', '铁锅能挡一下，再打一次！', '两边亮灯了，找空路跑！'][minute]);
    s.spawnTime = 0;
  }
  if (s.elapsed >= nightSeconds - 1e-8) {
    s.elapsed = nightSeconds;
    s.phase = 'dawn';
    s.best = Math.max(s.best, s.night);
    s.hp = COURSE_ATTACKS[s.character].hp;
    s.enemies = [];
    s.warnings = [];
    s.shots = [];
    s.effects = [];
    return;
  }
  s.effects = s.effects.filter(e => s.elapsed - e.start < e.duration);
  for (const key of ['springTime', 'fireTime', 'spawnTime', 'messageTime']) s[key] = Math.max(0, s[key] - dt);
  walk(s, input, dt);
  mechanisms(s, dt);
  s.enemies = s.enemies.filter(z => z.hp > 0);
  spawn(s);
  if (input.attack && !s.fireTime) fire(s);
  s.shots = s.shots.filter(q => fly(s, q, dt));
  s.enemies = s.enemies.filter(z => z.hp > 0);
  for (const z of s.enemies) {
    if (z.hp > 0) chase(s, z, dt);
    if (s.phase !== 'playing') return;
  }
  s.enemies = s.enemies.filter(z => z.hp > 0);
  collect(s, dt);
}
