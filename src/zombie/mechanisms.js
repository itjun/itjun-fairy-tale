import {
  at,
  local,
  gates,
  triggers,
  stones,
  distance,
  move,
  solid,
  visible,
  spring,
  beach,
  onDeck,
  onRail,
  deck,
  ford,
  nearRock,
} from './town.js';

export const events = [
  '月亮升起来了',
  '海湾涨潮',
  '风车起风',
  '午夜列车',
  '乐园狂欢',
  '小镇下雨',
  '满月之夜',
];
export const names = [
  '草捆下坡',
  '巨钟横扫',
  '开闸冲水',
  '苹果接力',
  '喷泉撞墙',
  '吊桥落水',
  '木马回旋',
  '列车清道',
  '涨潮卷浪',
];
export const warning = [0.72, 0.8, 0.8, 0.65, 0.6, 1.15, 0.8, 0.68, 1.8];
export const duration = [1.35, 1, 1.35, 1.25, 1.1, 5, 1.8, 1.6, 2.5];
export function newTerrain() {
  return {
    streetRevision: 1,
    angle: 0,
    open: Array(9).fill(false),
    traps: names.map(() => ({ phase: 'ready', timer: 0, hits: [], count: 0, inside: false })),
    cat: false,
    extras: [false, false],
  };
}
export function effect(s, kind, p, duration = 0.45) {
  s.effects.push({ kind, x: p.x, y: p.y, start: s.elapsed, duration });
}
export function tell(s, message) {
  s.message = message;
  s.messageTime = 2;
}
function stun(z, time) {
  z.stun = Math.max(time, z.stun);
  z.warningUntil = z.charge = 0;
}
function bank(i, z) {
  if (i === 2) return at(2, z.kind === 'frog' ? 330 : 166, z.kind === 'frog' ? 165 : 166);
  if (i === 5) return at(5, z.kind === 'frog' ? 117 : 234, 181);
  if (i === 8) return at(8, 189, 209);
  return z;
}
export function damage(s, z, n, i = -1) {
  if (z.hp <= 0) return false;
  z.hp = Math.max(0, z.hp - n);
  z.flash = 0.15;
  if (z.hp > 0) return false;
  effect(s, 'confetti', z, 0.58);
  let p = bank(i, z);
  if (beach(p)) p = bank(8, z);
  if (solid(p.x, p.y, 0, s)) p = triggers[i] ?? s.player;
  const drop = kind => s.drops.push({ x: p.x, y: p.y, kind });
  drop('star');
  if (z.id % 12 === 0 || z.kind === 'boss') drop('heart');
  if (s.drops.length > 220) s.drops.splice(0, s.drops.length - 220);
  if (z.kind === 'drummer') for (const other of s.enemies) if (distance(z, other) < 480) other.slow = 3;
  return true;
}
export function impact(s, z, i) {
  if (z.kind === 'boss') {
    if ([2, 5, 8].includes(i)) Object.assign(z, bank(i, z));
    stun(z, 1.2);
    return damage(s, z, 155, i);
  }
  if (z.kind === 'frog' && [2, 5, 8].includes(i)) {
    Object.assign(z, bank(i, z));
    stun(z, 0.7);
    return false;
  }
  if (i === 3 && z.kind === 'door' && z.facing > 0) {
    effect(s, 'pot', z);
    stun(z, 0.75);
    return false;
  }
  if (i === 9 && z.hasHat) {
    z.hasHat = false;
    effect(s, 'pot', z);
    return false;
  }
  return damage(s, z, z.hp, i);
}
export function stomp(s, boss, radius) {
  for (const z of s.enemies) if (z !== boss && distance(z, boss) < radius) impact(s, z, -1);
  if (distance(gates[4], boss) < radius + 85) {
    s.open[4] = true;
    tell(s, '大脚踩开了去乐园的小路！');
  }
}
// 同一条轨迹驱动模型、预警线和碰撞。时间 u 从 0 到 1。
export function movers(i, u) {
  switch (i) {
    case 0: {
      const k = 0.3 * u + 0.7 * u * u;
      return [at(0, 349 - 198 * k, 118 + 91 * k + 27 * k * k)];
    }
    case 1:
      return [at(1, 355 - 208 * u, 121 + 39 * Math.sin(Math.PI * u) + 18 * u)];
    case 2:
      return [at(2, 213 + 105 * u, 96 + 102 * u)];
    case 3: {
      const v = Math.min(1, u * 1.8);
      if (v < 1) return [at(3, 195 - 68 * v, 123 + 20 * v)];
      const k = (u - 1 / 1.8) * 2.25;
      return [at(3, 127 - 61 * k, 143 + 32 * k), at(3, 127 - 64 * k, 143 + 10 * k)];
    }
    case 4:
      return [at(4, 224 - 76 * u, 127 + 55 * u)];
    case 6:
      return [0, 1, 2].map(k => {
        const a = (u + k / 3) * Math.PI * 2;
        return at(6, 391 + 58 * Math.cos(a), 111 + 46 * Math.sin(a));
      });
    case 7:
      return [at(7, 124 + 548 * u, 213)];
    case 8:
      return [at(8, 252, 272 - Math.min(1, u * 2) * 57)];
    default:
      return [];
  }
}
function spray(s, z, dt) {
  const p = local(4, z);
  if (p.x < 96 || p.x > 233 || p.y < 120 || p.y > 210 || Math.abs(p.x + p.y - 347) > 52) return false;
  const before = { ...z };
  move(z, -dt * 334, dt * 424, s);
  if (distance(before, z) < dt * 480 && p.y >= 158 && p.x <= 205) {
    if (p.x > 105 && p.x < 193) s.open[4] = true;
    return true;
  }
  return false;
}
function sweep(s, i, t, dt) {
  const u = 1 - t.timer / duration[i],
    front = movers(i, u);
  for (const z of s.enemies) {
    if (z.hp <= 0 || t.hits.includes(z.id) || distance(triggers[i], z) > 2000) continue;
    let hit = front.some(a => distance(z, a) < [99, 104, 131, 86, 0, 0, 96, 110, 0][i]);
    if (i === 4) hit = spray(s, z, dt);
    if (i === 5) hit = onDeck(z) || deck(z);
    if (i === 7) hit = onRail(z) && Math.abs(z.x - front[0].x) < 140;
    if (i === 8) hit = beach(z) && z.y >= front[0].y - 36;
    if (!hit) continue;
    t.hits.push(z.id);
    if (i === 6 && z.kind !== 'boss') {
      const { x, y } = local(6, z);
      if (x < 330 && y > 135) {
        Object.assign(z, at(6, 281, 159));
        stun(z, 1);
        effect(s, 'jump', z);
        continue;
      }
      const a = Math.atan2(y - 111, x - 391);
      Object.assign(z, at(6, 391 + 79 * Math.cos(a), 111 + 61 * Math.sin(a)));
    }
    if (impact(s, z, i)) {
      t.count++;
      tell(s, names[i] + '　击败 ' + t.count + ' 只！');
    }
  }
}
function dry(s, i) {
  for (const o of [s.player, ...s.enemies, ...s.drops, ...s.warnings]) {
    if (o === s.player && o.leap) continue;
    if ((i === 2 && ford(o)) || (i === 5 && deck(o))) {
      Object.assign(o, bank(i, o));
    }
  }
}
function warn(s, i, t) {
  t.phase = 'warn';
  t.timer = warning[i];
  t.hits = [];
  t.count = 0;
  // 汽笛只震住已经上轨的追兵。车头实际经过时才结算，若家人迟迟不走，追兵也会醒来。
  if (i === 7) {
    for (const z of s.enemies) {
      if (z.kind !== 'boss' && onRail(z)) stun(z, warning[i] + duration[i] * 0.7);
    }
  }
  if (distance(s.player, triggers[i]) < 1650) {
    tell(s, i === 8 ? '灯塔闪啦，跳上高礁！' : names[i] + '，准备！');
    effect(s, 'bell', triggers[i], 0.7);
  }
}
function update(s, i, t, dt) {
  const p = s.player,
    d = distance(p, triggers[i]),
    inside = d < 69 && !p.leap;
  const entered = inside && !t.inside;
  t.inside = inside;
  t.timer = Math.max(0, t.timer - dt);
  if (t.phase === 'ready') {
    if (i === 8) {
      if (s.elapsed >= 8) warn(s, i, t);
    } else if (entered) warn(s, i, t);
    return;
  }
  if (t.phase === 'warn' && !t.timer) {
    if ((i === 5 && (onDeck(p) || deck(p))) || (i === 7 && onRail(p))) {
      if (s.messageTime < 0.2) tell(s, i === 5 ? '先走到岸上！' : '先离开铁轨！');
      return;
    }
    t.phase = 'active';
    t.timer = duration[i];
    if (i === 1)
      for (const z of s.enemies) if (distance(z, triggers[1]) < 1200 && z.kind !== 'boss') stun(z, 2);
    if (d < 1600) effect(s, 'ring', triggers[i]);
  }
  if (t.phase === 'active') {
    sweep(s, i, t, dt);
    if (i === 5) dry(s, 5);
    if (i === 8 && t.timer < 1.45) {
      for (const drop of s.drops) if (beach(drop)) Object.assign(drop, bank(8, drop));
    }
    if (i === 8 && t.timer < 1.45 && beach(p) && !p.leap) Object.assign(p, at(8, 189, 209));
    if (t.timer > 0) return;
    if (i !== 4 && i !== 5) s.open[i] = true;
    if (i === 3) s.cat = true;
    t.phase = 'rest';
    t.timer = [9, 10, 8, 9, 7, 8, 10, 10, 8][i];
    if (i === 8 && eventNight(s, 2)) t.timer = 5;
    if (i === 2 && eventNight(s, 6)) t.timer = 5;
    if (i === 7 && eventNight(s, 4)) t.timer = 5;
  } else if (t.phase === 'rest' && !t.timer) {
    if (i === 2) {
      dry(s, 2);
      s.open[2] = false;
    }
    if (i === 8) s.open[8] = false;
    t.phase = 'ready';
    if (d < 650 && i !== 8) effect(s, 'ready', triggers[i]);
  }
}
export function eventNight(s, n) {
  return (s.night - 1) % 7 === n - 1 || (s.night > 7 && (s.night + 2) % 7 === n - 1);
}
export const extras = [at(0, 267, 79), at(7, 194, 139)];
export function mechanisms(s, dt) {
  s.traps.forEach((t, i) => update(s, i, t, dt));
  if (!s.open[5] && distance(s.player, at(5, 102, 238)) < 68) {
    s.open[5] = true;
    tell(s, '货车挪开啦，南边通往车站！');
  }
  for (const [i, p] of extras.entries()) {
    if (s.extras[i] || !(i === 0 ? s.shots.some(q => distance(q, p) < 90) : distance(s.player, p) < 86))
      continue;
    s.extras[i] = true;
    effect(s, i === 0 ? 'rock' : 'crate', p, 0.65);
    for (const z of s.enemies) if (distance(z, p) < 225) impact(s, z, i === 0 ? 9 : 10);
  }
}
export function leap(s, pressed) {
  const p = s.player;
  if (!pressed || p.leap) return;
  let target;
  for (const [k, line] of stones.entries()) {
    for (const [j, a] of line.entries()) {
      if (distance(p, a) > (j === 0 || j === line.length - 1 ? 82 : 8)) continue;
      for (const b of [line[j + 1], line[j - 1]]) {
        if (!b || ((b.x - a.x) * p.dx + (b.y - a.y) * p.dy) / distance(a, b) < 0.62) continue;
        target = { ...b, stone: j + (b.x > a.x ? 1 : -1), line: k };
        break;
      }
      if (!target) {
        p.isJumpBlocked = true;
        tell(s, '朝下一块石头跳！');
        return;
      }
      break;
    }
  }
  if (!target && distance(p, spring) < 90) {
    target = at(6, 250, 144);
    s.springTime = 1;
  } else if (!target && !nearRock(p) && distance(p, triggers[8]) < 330) target = triggers[8];
  if (!target) {
    target = { x: p.x, y: p.y };
    for (let i = 0; i < 18; i++) {
      const x = target.x + p.dx * 10,
        y = target.y + p.dy * 10;
      if (solid(x, y, 0, s) || !visible(target, { x, y }, s)) break;
      target = { x, y };
    }
  }
  p.flight = { from: { x: p.x, y: p.y }, to: target };
  p.leap = 0.55;
  effect(s, 'jump', p);
}
export function airborne(s, dt) {
  const p = s.player,
    { from, to } = p.flight;
  p.leap = Math.max(0, p.leap - dt);
  const k = 1 - p.leap / 0.55;
  p.x = from.x + (to.x - from.x) * k;
  p.y = from.y + (to.y - from.y) * k;
  if (p.leap) return;
  p.stone = to.stone > 0 && to.stone < stones[to.line].length - 1 ? { line: to.line, index: to.stone } : null;
  if (!p.stone && solid(p.x, p.y, 0, s)) {
    const bankPoint = bank(deck(p) ? 5 : 2, p);
    Object.assign(p, solid(from.x, from.y, 0, s) ? bankPoint : from);
  }
  p.high = nearRock(p);
  if (distance(p, at(6, 250, 144)) < 30 && distance(from, spring) < 100) s.open[6] = true;
  delete p.flight;
}
