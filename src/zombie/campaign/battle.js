import { terrain, journey, styles, xy, dist, cell } from './town.js';
import { family } from './family.js';
import { compass, stepMonster } from './gait.js';
import { heroMotion, faceShot, advanceHero, mixHero, releasePoint } from './hero.js';
// 关卡只按事件推进。走到后方或倒计时结束都不能代替清场。
const LIMIT = 3 * 60,
  TOWER_RANGE = 53;
const terrains = [];
const ground = (i) => (terrains[i] ??= terrain(i));
const guards = [
  ['pot', 'runner'],
  ['door', 'drummer'],
  ['runner', 'pot'],
  ['drummer', 'door'],
  ['frog', 'pot'],
  ['frog', 'door'],
  ['frog', 'drummer'],
  ['pot', 'door'],
  ['runner', 'drummer'],
];
const idle = new Set();
const round = (n) => Math.round(n);
function initialState(i, arrival, id) {
  const f = family[id];
  const g = ground(i),
    a = journey[i];
  const hero = {
    ...(arrival || g.entry),
    hp: f.hp,
    dir: i === 0 ? 3 : 2,
    stride: 0,
    isMoving: false,
    immune: 0,
  };
  const [gem1, gem2, fort, gate] = g.targets;
  const max = 138 + 12 * i;
  const s = {
    i,
    a,
    g,
    hero,
    id,
    readyAt: 0,
    isAiming: false,
    zones: [],
    bombAt: 6,
    gate,
    fort: { ...fort, hp: max, max },
    gems: [gem1, gem2],
    time: 0,
    step: 'seek',
    wave: 0,
    gifts: 0,
    life: 5,
    monsters: [],
    shots: [],
    warnings: [],
    fx: [],
    path: [],
    goal: gem1,
    shield: 0,
    heal: 0,
    push: 0,
    shoot: 0,
    auto: false,
    started: !!arrival,
    toast: '',
    tip: 0,
    counts: 0,
    inv: 0,
    kills: 0,
    spawn: 0,
    ability: 0,
    cool: 0,
  };
  return s;
}
function level(i, arrival, id = 'sister') {
  const s = initialState(i, arrival, id);
  if (!i) beginWave(s);
  return s;
}
function msg(s, t, duration = 2) {
  s.toast = t;
  s.tip = duration;
}
function spark(s, p, text, color = '#fff3a7') {
  s.fx.push({ x: p.x, y: p.y - 23, text, color, ttl: 0.64 });
}
function fail(s, why) {
  s.isAiming = false;
  s.lost = why;
  s.auto = false;
  s.path = [];
}
function hurt(s, num) {
  const h = s.hero;
  if (h.immune > 0 || s.lost) return;
  h.immune = 0.95;
  if (s.gifts === 2) {
    const cd = [9, 0, 0, 7, 0, 0, 6, 0, 5][s.i];
    if (cd && s.shield <= s.time) {
      s.shield = s.time + cd;
      spark(s, h, '挡住了', '#99faff');
      return;
    }
    if (s.i === 2 || s.i === 5) num = round(num * (s.i === 2 ? 0.75 : 0.65));
  }
  h.hp = Math.max(0, h.hp - num);
  spark(s, h, '−' + num, '#ffb2a8');
  if (h.hp === 0) fail(s, family[s.id].name + '受伤了');
}
function beginWave(s) {
  const target = s.gems[s.wave];
  s.step = 'defend';
  s.goal = target;
  s.life = 5;
  s.inv = 0;
  defenseRoutes(s);
  // 前 140 秒分守两颗水晶，留出约 40 秒推塔、打首领和冲过关口。
  s.spawn = 0;
  s.due = s.time;
  s.bombAt = s.time + 6;
  s.endAt = (s.wave + 1) * 70;
  s.packs = Math.max(2, Math.ceil((s.endAt - s.time) / 5));
  s.interval = Math.max(3.4, (s.endAt - s.time) / s.packs);
  spawnPack(s);
}
function defenseRoutes(s) {
  s.links = s.g.flood(s.g.nearest(s.goal));
  const options = [];
  // 以步行路程挑出入口，避免把隔着河的近点当成近路。
  for (const k of s.g.cells)
    if (s.links[k]) {
      let n = k,
        len = 0;
      while (len < 47 && n !== s.links[n]) {
        len++;
        n = s.links[n];
      }
      if (len >= 21 && len < 47 && dist(xy(k), s.fort) > 18) options.push(k);
    }
  s.pool = options;
}
function monster(s, pos, kind, boss = false) {
  const hp = boss ? 378 + s.i * 36 : kind === 'pot' || kind === 'door' ? 64 : kind === 'runner' ? 30 : 42;
  s.monsters.push({
    ...pos,
    kind,
    hp,
    max: hp,
    boss,
    clock: boss ? 1.6 : 0,
    freeze: 0,
    arming: 0,
    flash: 0,
    dir: compass(s.goal.x - pos.x, s.goal.y - pos.y),
    stride: 0,
    moving: false,
    route: [],
    refresh: 0,
  });
}
function spawnPack(s) {
  const num = 4 + s.wave + Number((s.spawn + 1) % 4 === 0) + Number(s.i >= 4 && s.spawn % 2 === 0);
  for (let j = 0; j < num; j++) {
    let best = null,
      score = -1;
    for (let count = 0; count < 32; count++) {
      const pt = xy(s.pool[Math.floor(Math.random() * s.pool.length)]);
      let space = Math.min(dist(pt, s.hero), dist(pt, s.goal), 48);
      for (const z of s.monsters) space = Math.min(space, dist(pt, z));
      if (space > score) {
        best = pt;
        score = space;
      }
    }
    const kinds = ['walker', guards[s.i][0], 'orange', guards[s.i][1], 'runner'];
    monster(s, best, kinds[(j + s.spawn) % kinds.length]);
  }
  s.spawn++;
  s.due += s.interval;
}
function award(s) {
  s.isAiming = false;
  s.gifts++;
  s.wave++;
  s.path = [];
  s.warnings = [];
  s.step = s.wave === 1 ? 'seek' : 'siege';
  s.goal = s.wave === 1 ? s.gems[1] : s.fort;
  msg(s, '守住了！' + s.a.gifts[s.gifts - 1] + '　' + styles[s.i][s.gifts - 1], 3);
  s.ability = s.time + 2.1;
  s.heal = s.time + 5;
}
function finalWave(s) {
  s.step = 'boss';
  s.wave = 2;
  s.path = [];
  s.shots = [];
  s.warnings = [];
  s.goal = s.fort;
  monster(s, s.fort, 'boss', true);
  const options = s.g.cells.filter(
    (k) => s.g.home[k] && dist(xy(k), s.fort) > 34 && dist(xy(k), s.fort) < 85,
  );
  for (let j = 0; j < 2 + Math.floor(s.i / 3); j++)
    monster(s, xy(options[Math.floor(((j + 0.5) * options.length) / 4)]), guards[s.i][j % 2]);
  msg(s, s.a.boss + '来了！跑出红圈', 2);
}
function walk(s, o, vx, vy) {
  const ok = s.g.ok;
  const fits = (x, y) => ok(x, y) && !(s.step !== 'exit' && dist({ x, y }, s.gate) < 11 && o === s.hero);
  if (fits(o.x + vx, o.y + vy)) {
    o.x += vx;
    o.y += vy;
  } else if (vx && fits(o.x + vx, o.y)) o.x += vx;
  else if (vy && fits(o.x, o.y + vy)) o.y += vy;
}
function toward(s, z, p, amount) {
  const k = Math.min(1, amount / (dist(z, p) || 1));
  const x = z.x,
    y = z.y;
  walk(s, z, (p.x - x) * k, (p.y - y) * k);
  const travel = dist(z, { x, y });
  return travel;
}
function aim(s) {
  if (s.step === 'boss') return s.monsters.find((z) => z.boss) || s.monsters[0] || s.fort;
  return s.goal;
}
function go(s, p) {
  s.started = true;
  s.path = s.g.path(s.hero, p);
  if (dist(s.path.at(-1) || s.hero, p) > 16) msg(s, '这里过不去，沿亮着的路走', 1.3);
}
function steer(s, dt, held) {
  const h = s.hero,
    x = h.x,
    y = h.y;
  const pressed = (a, b) => Number(held.has(a) || held.has(b));
  const dx = pressed('d', 'arrowright') - pressed('a', 'arrowleft'),
    dy = pressed('s', 'arrowdown') - pressed('w', 'arrowup');
  const v = dt * family[s.id].speed * (s.gifts && s.i === 2 ? 1.2 : 1);
  if (dx || dy) {
    s.path = [];
    const k = v / Math.hypot(dx, dy);
    walk(s, h, dx * k, dy * k * 0.75);
  } else if (s.path.length) {
    const p = s.path[0];
    if (toward(s, h, p, v) < 0.001 || dist(h, p) < 0.08) s.path.shift();
  }
  advanceHero(s, x, y, dt, dx || dy);
  h.immune = Math.max(0, h.immune - dt);
  if (s.gifts === 2 && (s.i === 1 || s.i === 4 || s.i === 7) && s.heal <= s.time) {
    h.hp = Math.min(family[s.id].hp, h.hp + 8);
    s.heal = s.time + [0, 8, 0, 0, 6, 0, 0, 5, 0][s.i];
  }
  if (s.step !== 'exit' && dist(h, s.gate) < 20 && s.tip <= s.time)
    msg(s, '先打倒首领，清完守军才能过关', 1.4);
}
function hit(s, z, n, shot) {
  z.hp = Math.max(0, z.hp - n);
  z.flash = 0.11;
  spark(s, { x: z.x, y: z.y - (z.boss ? 22 : 0) }, String(n));
  if (z !== s.fort && !z.boss) {
    if (!shot.skill && s.gifts && [0, 5].includes(s.i) && s.time >= s.push) {
      s.push = s.time + (s.i === 0 ? 4 : 3);
      const g = dist(z, s.hero) || 1;
      for (let j = 0; j < 12; j++) walk(s, z, (z.x - s.hero.x) / g, (z.y - s.hero.y) / g);
      z.freeze = 0.36;
      z.arming = 0;
    }
    if (shot.stun) {
      z.freeze = 1;
      z.arming = 0;
    }
  }
}
function fire(s, held) {
  const h = s.hero;
  if (s.time < s.shoot || !(s.auto || held.has('j'))) return;
  let best = null,
    min = Infinity;
  for (const z of s.step === 'siege' ? [s.fort] : s.monsters) {
    const d = dist(h, z);
    if (z.hp && d < (z === s.fort ? TOWER_RANGE : family[s.id].range) && d - (z.arming ? 45 : 0) < min) {
      best = z;
      min = d - (z.arming ? 45 : 0);
    }
  }
  if (!best) return;
  const dir = faceShot(s, best, 'shot');
  s.shoot = s.time + family[s.id].gap / (s.gifts && s.i === 6 ? 1.2 : s.gifts && s.i === 8 ? 1.25 : 1);
  s.counts++;
  const extra = !s.gifts
    ? 0
    : s.i === 1 && s.counts % 5 === 0
      ? 24
      : s.i === 7 && s.counts % 3 === 0
        ? 18
        : 0;
  s.shots.push({
    dir,
    delay: heroMotion[s.id].release,
    t: 0,
    target: best,
    out: true,
    seen: new Set(),
    extra,
    stun: s.gifts && s.i === 3 && s.counts % 4 === 0,
  });
}
function fly(s, dt) {
  for (const b of s.shots) {
    if (b.delay > 0) {
      b.delay -= dt;
      if (b.delay > 1e-8) continue;
      // 出手时才从手中发出。保留脚下坐标做碰撞，另记武器离地高度。
      b.delay = 0;
      Object.assign(b, releasePoint(s, b.dir));
      continue;
    }
    b.t += dt;
    b.lift = mixHero(b.lift, b.out ? 8 : family[s.id].height * 0.54, Math.min(1, dt * 16));
    const target = b.out ? b.target : s.hero;
    const k = Math.min(1, (dt * 365) / (dist(b, target) || 1));
    b.x += (target.x - b.x) * k;
    b.y += (target.y - b.y) * k;
    for (const z of s.step === 'siege' ? [s.fort] : s.monsters) {
      if (!z.hp || b.seen.has(z) || dist(b, z) > (z.boss ? 17 : 10)) continue;
      b.seen.add(z);
      hit(s, z, b.out ? family[s.id].power + b.extra : 8, b);
      if (s.id === 'mom') {
        for (const other of s.monsters)
          if (other !== z && other.hp && dist(z, other) < 23) hit(s, other, 9, { skill: true });
        b.done = true;
        break;
      }
      if (s.id === 'dad') {
        if (z !== s.fort && !z.boss) {
          z.freeze = Math.max(z.freeze, 0.27);
          z.arming = 0;
        }
        b.done = true;
        break;
      }
    }
    if (k === 1 || b.t > 1.4) {
      if (b.out && s.id === 'sister') {
        b.out = false;
        b.seen.clear();
      } else b.done = true;
    }
  }
  s.shots = s.shots.filter((b) => !b.done);
  s.monsters = s.monsters.filter((z) => {
    if (z.hp > 0) return true;
    s.kills++;
    spark(s, z, z.boss ? '首领倒下了' : '✦', '#ffdf46');
    return false;
  });
}
function warn(s, p, r, delay, damage) {
  s.warnings.push({ x: p.x, y: p.y, r, delay, life: delay, damage });
}
function cast(s) {
  const p = s.hero,
    i = s.i;
  warn(s, p, 25 + i, 1.2, 18);
  const count = [2, 4, 4, 2, 4, 2, 3, 5, 6][i];
  for (let j = 0; j < count; j++) {
    let angle = (2 * Math.PI * j) / count + s.cool * 0.38;
    let dx = Math.cos(angle) * 39,
      dy = Math.sin(angle) * 32;
    if (i === 3 || i === 5) {
      dx = (j ? 1 : -1) * (i === 3 ? 38 : 25);
      dy = i === 3 ? 0 : 22;
    }
    if (i === 7) {
      dx = (j - 2) * 31;
      dy = 21;
    }
    if (i === 4) {
      dx = (j - 1.5) * 26;
      dy = -27;
    }
    warn(s, { x: p.x + dx, y: p.y + dy }, 16 + i * 0.65, 1.45 + 0.12 * j, 12);
  }
  s.cool++;
}
function march(s, z, dt) {
  z.flash -= dt;
  z.moving = false;
  if (z.freeze > 0) {
    z.freeze -= dt;
    return;
  }
  const defending = s.step === 'defend',
    goal = defending ? s.goal : s.hero;
  const d = dist(z, goal);
  if (defending && d < 15) {
    z.arming += dt;
    if (z.arming > 1.65) {
      if (s.time > s.inv) {
        s.life--;
        s.inv = s.time + 0.95;
        spark(s, goal, '−1', '#ffaf7f');
      }
      z.arming = 0;
    }
  } else {
    z.arming = 0;
    if (d > (z.boss ? 28 : 10)) {
      let p;
      if (defending) {
        const n = cell(z.x, z.y);
        p = xy(s.links[n] || s.g.nearest(z, s.links));
      } else {
        if (z.refresh <= s.time || !z.route.length) {
          z.refresh = s.time + 0.46;
          z.route = s.g.path(z, goal);
        }
        p = z.route[0] || goal;
      }
      const speed =
        (z.boss ? 25 : z.kind === 'runner' ? 29 : 19) * (s.gifts && s.i === 4 && !z.boss ? 0.75 : 1);
      const x = z.x,
        y = z.y;
      const traveled = toward(s, z, p, speed * dt);
      stepMonster(z, x, y, dt);
      if (!defending && (traveled < 0.001 || dist(z, p) < 0.08)) z.route.shift();
    }
  }
  if (!z.moving && d > 1) z.dir = compass(goal.x - z.x, goal.y - z.y);
  if (z.boss && s.time >= z.clock) {
    cast(s);
    z.clock = s.time + Math.max(2.35, 2.95 - 0.08 * s.i);
  }
  if (dist(z, s.hero) < (z.boss ? 20 : 11)) hurt(s, z.boss ? 17 : 7);
}
function tick(s, dt, held = idle) {
  if (!s.started || s.lost || s.won) return s;
  s.time += dt;
  if (s.time >= LIMIT) {
    fail(s, '时间到了');
    return s;
  }
  steer(s, dt, held);
  if (s.step === 'seek' && dist(s.hero, s.goal) < 28) beginWave(s);
  if (s.step === 'defend' && s.spawn < s.packs && s.time >= s.due) spawnPack(s);
  if (s.step === 'defend' && s.time >= s.bombAt) {
    warn(s, s.hero, 26, 1.85, 16);
    s.bombAt = s.time + 6.8 - 0.16 * s.i;
  }
  pulse(s, dt);
  fire(s, held);
  fly(s, dt);
  for (const z of s.monsters) march(s, z, dt);
  if (s.step === 'siege' && s.time >= s.ability && dist(s.hero, s.fort) < 100) {
    warn(s, s.hero, 22, 1.5, 11);
    s.ability = s.time + 3.35;
  }
  for (const w of s.warnings) {
    w.life -= dt;
    if (w.life <= 0 && !w.burst) {
      w.burst = true;
      if (dist(w, s.hero) <= w.r) hurt(s, w.damage);
    }
  }
  s.warnings = s.warnings.filter((w) => w.life > -0.2);
  s.fx = s.fx.filter((f) => (f.ttl -= dt) > 0);
  if (s.life <= 0) fail(s, '水晶熄灭了');
  if (s.lost) return s;
  if (s.step === 'defend' && s.spawn === s.packs && !s.monsters.length) award(s);
  else if (s.step === 'siege' && !s.fort.hp) {
    finalWave(s);
    s.monsters[0].clock = s.time + 1.35;
  } else if (s.step === 'boss' && !s.monsters.length) {
    s.path = [];
    s.step = 'exit';
    s.isAiming = false;
    s.zones = [];
    s.goal = s.gate;
    s.warnings = [];
    s.shots = [];
    msg(s, s.i === 8 ? '跑到终点旗！' : '关口打开了，快跑过去！');
  } else if (s.step === 'exit' && dist(s.hero, s.gate) < 10) {
    if (s.i === 8) {
      s.won = true;
      s.auto = false;
    } else {
      const next = level(s.i + 1, { x: s.hero.x, y: s.hero.y }, s.id);
      next.hero.dir = s.hero.dir;
      next.hero.stride = s.hero.stride;
      next.hero.isMoving = s.hero.isMoving;
      next.auto = s.auto;
      msg(next, '第 ' + (s.i + 2) + ' 关　' + next.a.name + '　靠近水晶', 1.6);
      return next;
    }
  }
  return s;
}

// 预览和施放都以人物脚下为中心，每轮伤害重新判断圈内目标。
export function skillRange(s) {
  return { x: s.hero.x, y: s.hero.y, r: family[s.id].area.radius };
}

export function inSkillRange(area, z) {
  return z.hp > 0 && dist(area, z) <= area.r;
}

// 两次独立按键分别进入瞄准、施放。预览不消耗冷却，也不打断普攻。
function skill(s) {
  if (s.lost || s.won || s.time < s.readyAt || s.step === 'exit') return false;
  if (s.step === 'siege' || s.step === 'seek') {
    msg(s, s.step === 'siege' ? '按 J 拆塔，大招留给首领' : '靠近水晶后再放大招');
    return false;
  }
  if (!s.isAiming) {
    s.isAiming = true;
    return false;
  }
  s.isAiming = false;
  s.started = true;
  const f = family[s.id];
  const { power, hits, bonus, duration } = f.area;
  const area = skillRange(s);
  s.readyAt = s.time + f.cd;
  // 最后一击留半秒收招，延长作用时间但不增加整套伤害。
  s.zones.push({
    ...area, power, bonus, times: hits, interval: (duration - 0.5) / (hits - 1),
    duration, age: 0, next: 0,
  });
  const target = s.monsters
    .filter((z) => inSkillRange(area, z))
    .sort((a, b) => dist(a, area) - dist(b, area))[0];
  faceShot(s, target || s.hero, 'skill');
  // 放大招时，已经离手的普攻继续飞，正在蓄力的那一发等施法后再出手。
  if (s.shots.some((b) => b.delay > 0)) {
    s.shots = s.shots.filter((b) => !b.delay);
    s.counts--;
    s.shoot = s.time;
  }
  s.shoot = Math.max(s.shoot, s.time + 0.38);
  msg(s, f.skill, 1.1);
  return true;
}
function pulse(s, dt) {
  for (const a of s.zones) {
    a.age += dt;
    a.x = s.hero.x;
    a.y = s.hero.y;
    if (!a.times || a.age < a.next) continue;
    const isFirst = a.next === 0;
    const damage = a.power + (isFirst ? a.bonus ?? 0 : 0);
    for (const z of s.monsters) {
      if (!inSkillRange(a, z) || a.group?.has(z)) continue;
      a.group?.add(z);
      if (s.id === 'dad' && isFirst && !z.boss) {
        z.freeze = 2;
        z.arming = 0;
      }
      hit(s, z, damage, { skill: true });
    }
    a.next += a.interval;
    a.times--;
  }
  s.zones = s.zones.filter((a) => a.age < a.duration);
}
// 炮弹只追踪到预警那一刻。沿路选一个能跑出危险区，又不离水晶太远的位置。
function dodge(s) {
  const h = s.hero,
    spots = [];
  for (let j = 0; j < 16; j++) {
    const angle = (Math.PI * j) / 8,
      dx = Math.cos(angle),
      dy = 0.75 * Math.sin(angle);
    for (let r = 4; r <= 48; r += 4) {
      const p = { x: h.x + dx * r, y: h.y + dy * r };
      if (!s.g.ok(p.x, p.y) || dist(p, s.gate) < 13) break;
      if (r >= 32 && s.warnings.every((w) => w.burst || dist(w, p) > w.r + 5)) spots.push(p);
    }
  }
  const score = (p) =>
    dist(p, aim(s)) + s.monsters.reduce((n, z) => n + Math.max(0, (z.boss ? 55 : 20) - dist(z, p)) * 4, 0);
  const p = spots.sort((a, b) => score(a) - score(b))[0];
  if (p) {
    s.started = true;
    s.path = [p];
  }
}
function inDanger(s) {
  return (
    s.warnings.some((w) => !w.burst && dist(w, s.hero) < w.r + 1) ||
    s.monsters.some((z) => z.hp > 0 && z.freeze <= 0 && dist(z, s.hero) < (z.boss ? 25 : 13))
  );
}

export {
  level,
  initialState,
  defenseRoutes,
  tick,
  skill,
  go,
  aim,
  dodge,
  inDanger,
  msg,
  fire,
  LIMIT,
  TOWER_RANGE,
  monster,
  fly,
  steer,
  march,
};
