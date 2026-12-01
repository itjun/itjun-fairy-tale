// 《冒险岛》段落库：每个段落从 b.x 处、地面高度 b.y 开始摆放地形、机关、怪物、水果和装饰，
// 摆完把 b.x 推到段落末端、b.y 设为末端地面高度。主线落脚面登记到 b.route，供可达性校验。

import { GROUND_Y, VIEW_H } from './geometry.js';

const FRUIT_KINDS = ['banana', 'apple', 'pineapple', 'watermelon', 'melon'];

const THEME_ENEMIES = {
  1: ['snail', 'snake', 'crow', 'octopus'],
  2: ['bat', 'spider', 'snail', 'frog'],
  3: ['crow', 'frog', 'snake', 'snail'],
  4: ['snake', 'frog', 'crow', 'snail'],
  5: ['frog', 'octopus', 'snail', 'snake'],
  6: ['spider', 'bat', 'snake', 'frog'],
  7: ['crow', 'bat', 'snail', 'frog'],
  8: ['skull', 'bat', 'snake', 'crow'],
  9: [],
};

const GROUND_TYPES = new Set(['snail', 'snake', 'frog', 'octopus', 'skull', 'fire', 'boulder']);

export const THEME_DECOR = {
  1: ['palm', 'flowerBush', 'shell', 'palm'],
  2: ['crystal', 'mushroom', 'stalagmite'],
  3: ['flowerBush', 'palm', 'shell'],
  4: ['totem', 'tikiTorch', 'palm'],
  5: ['reeds', 'mossRock', 'flowerBush'],
  6: ['nightTree', 'glowFlower', 'mushroom'],
  7: ['snowPine', 'snowman', 'crystal'],
  8: ['lavaRock', 'skullPost', 'tikiTorch'],
  9: [],
};

const WATER_THEMES = new Set([1, 3, 5]);

// 每关蛋里奖励的轮换顺序（开局固定一颗石斧蛋，之后从这里依次取）
const EGG_SEQUENCE = ['skateboard', 'fireball', 'milk', 'fairy', 'pepper', 'skateboard', 'one_up', 'fireball', 'milk', 'pepper'];

// 一个大关由 4 段地貌接成：themeId、diff 随 setSection 切换，id 在整个大关内唯一
export function createBuilder({ stageIndex, area, rng }) {
  let seq = 1;
  const b = {
    stageIndex,
    themeId: 1,
    area,
    diff: 0,
    x: 0,
    y: GROUND_Y,
    segments: [],
    platforms: [],
    springs: [],
    fruits: [],
    eggs: [],
    rocks: [],
    enemies: [],
    pots: [],
    hazards: [],
    decorations: [],
    route: [],
    safe: [],
    used: [],
    bonusEntries: [],
    eggCursor: 0,
    oneUpPlaced: false,
  };

  // 第 sectionIndex 段（0..31，按原 32 小关的难度顺序）：换地貌，每段各自轮换奖励蛋、各有一颗 1UP
  b.setSection = (sectionIndex, themeId) => {
    b.themeId = themeId;
    b.diff = sectionIndex / 31;
    b.eggCursor = sectionIndex % 4;
    b.oneUpPlaced = false;
  };

  b.id = (prefix) => `${prefix}-${stageIndex}-${seq++}`;
  b.r = () => rng();
  b.ri = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  b.pick = (arr) => arr[Math.floor(rng() * arr.length)];

  b.ground = (x, w, y, opts = {}) => {
    b.segments.push({ x, w, y, kind: 'ground', theme: b.themeId });
    if (opts.route !== false) b.route.push({ x0: x, x1: x + w, y, kind: 'ground' });
    if (w >= 72 && !opts.unsafe) b.safe.push({ x0: x, x1: x + w, y });
  };
  b.flat = (w, opts = {}) => {
    const x0 = b.x;
    b.ground(x0, w, b.y, opts);
    b.x += w;
    return x0;
  };
  b.gap = (w) => {
    b.x += w;
  };

  b.platform = (spec) => {
    const pl = {
      id: b.id('pl'),
      kind: 'ledge',
      moving: false,
      axis: 'x',
      range: 0,
      speed: 0,
      phase: 0,
      theme: b.themeId,
      ...spec,
    };
    pl.baseX = pl.x;
    pl.baseY = pl.y;
    if (pl.kind === 'crumble') {
      pl.crumble = 'solid';
      pl.timer = 0;
    }
    if (pl.kind === 'raft') {
      pl.mode = 'dock';
      pl.timer = 0;
      pl.ridden = false;
    }
    b.platforms.push(pl);
    if (spec.route) {
      const range = pl.moving ? pl.range : 0;
      b.route.push({
        x0: pl.kind === 'raft' ? pl.startX : pl.x - (pl.axis === 'x' ? range : 0),
        x1: pl.kind === 'raft' ? pl.endX + pl.w : pl.x + pl.w + (pl.axis === 'x' ? range : 0),
        y: pl.y + (pl.moving && pl.axis === 'y' ? range : 0),
        yTop: pl.y - (pl.moving && pl.axis === 'y' ? range : 0),
        kind: pl.kind,
      });
    }
    delete pl.route;
    return pl;
  };

  // 随机种类的水果：附近（横向 140、纵向 50 以内）已有保留的水果就省掉，避免扎堆（2026-12-01 反馈：太密）；
  // 指定种类的香蕉、牛奶等照常保留，空档不会超过原来的间距
  b.fruit = (x, y, kind) => {
    if (!kind && b.fruits.some((f) => Math.abs(f.x - x) < 140 && Math.abs(f.y - y) < 50)) return;
    b.fruits.push({
      id: b.id('fr'),
      x: Math.round(x),
      y: Math.round(y),
      kind: kind || FRUIT_KINDS[Math.floor(rng() * FRUIT_KINDS.length)],
      collected: false,
    });
  };
  // 水果线减半（2026-12-01 反馈：原来每 80 像素一个太密）：数量取一半，仍铺满整段
  b.fruitLine = (x0, x1, y, n) => {
    const m = Math.max(1, Math.ceil(n / 2));
    for (let i = 0; i < m; i++) b.fruit(m === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (m - 1), y);
  };
  b.fruitArc = (x0, x1, yBase, h, n) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      b.fruit(x0 + (x1 - x0) * t, yBase - Math.sin(t * Math.PI) * h);
    }
  };

  b.egg = (x, y, reward, opts = {}) => {
    b.eggs.push({
      id: b.id('egg'),
      x: Math.round(x),
      y: Math.round(y),
      kind: reward === 'eggplant' ? 'purple' : 'white',
      reward,
      hidden: Boolean(opts.hidden),
      ...(opts.room != null ? { room: opts.room } : {}),
      hits: 0,
      opened: false,
    });
  };
  b.rewardEgg = (x, y, opts = {}) => {
    let reward = EGG_SEQUENCE[b.eggCursor % EGG_SEQUENCE.length];
    b.eggCursor++;
    if (reward === 'one_up') {
      if (b.oneUpPlaced) reward = 'milk';
      b.oneUpPlaced = true;
    }
    b.egg(x, y, reward, opts);
  };

  b.rock = (x, y, breakable = rng() < 0.55) => {
    b.rocks.push({ id: b.id('rk'), x: Math.round(x), y: y - 12, breakable, alive: true });
  };
  b.spring = (x, groundY) => {
    b.springs.push({ id: b.id('sp'), x: Math.round(x), y: groundY - 14, bounceTimer: 0 });
  };
  b.pot = (x, groundY) => {
    b.pots.push({ id: b.id('pot'), x: Math.round(x), y: groundY - 16, triggered: false });
  };

  b.enemy = (type, x, gy, extra = {}) => {
    let y = gy - 14;
    if (type === 'snail') y = gy - 12;
    else if (type === 'boulder') y = gy - 13;
    else if (type === 'crow' || type === 'bat') y = gy - 40 - Math.round(rng() * 18);
    else if (type === 'spider') y = gy - 52;
    else if (type === 'fish') y = VIEW_H + 14;
    const en = {
      id: b.id('en'),
      type,
      x: Math.round(x),
      y,
      baseX: Math.round(x),
      baseY: y,
      vx: type === 'boulder' || type === 'skull' ? -1.35 : type === 'snail' ? -0.32 : -0.65,
      vy: type === 'fish' ? -4.2 : 0,
      dir: -1,
      hp: type === 'boulder' ? 2 : 1,
      alive: true,
      timer: Math.floor(rng() * 90),
      ...extra,
    };
    b.enemies.push(en);
    return en;
  };
  b.pool = (kind = 'any') => {
    const themeId = b.themeId;
    const base = [...THEME_ENEMIES[themeId]];
    if (area >= 2 && (themeId === 1 || themeId === 3 || themeId === 5)) base.push('frog');
    if (area >= 3 && themeId !== 9) base.push(themeId === 2 || themeId === 6 ? 'bat' : 'crow');
    if (area >= 5 && themeId !== 9) base.push('skull');
    if (kind === 'ground') return base.filter((t) => GROUND_TYPES.has(t));
    if (kind === 'air') return base.filter((t) => !GROUND_TYPES.has(t));
    return base;
  };
  b.foe = (x, gy, kind = 'any') => {
    const list = b.pool(kind);
    if (!list.length) return null;
    return b.enemy(b.pick(list), x, gy);
  };
  // 按难度随关卡逐步增加同一段里的怪物数量
  b.extraFoes = (x0, x1, gy, kind = 'any') => {
    const n = b.diff > 0.66 ? 2 : b.diff > 0.3 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const fx = x0 + (x1 - x0) * ((i + 1) / (n + 1));
      b.foe(fx + b.ri(-10, 10), gy, kind);
    }
  };

  b.hazard = (spec) => {
    const hz = { id: b.id('hz'), ...spec };
    b.hazards.push(hz);
    return hz;
  };

  b.decor = (kind, x, y, opts = {}) => {
    b.decorations.push({ kind, x: Math.round(x), y: Math.round(y), scale: opts.scale ?? 1, flip: Boolean(opts.flip) });
  };
  b.decorRun = (x0, x1, y) => {
    const list = THEME_DECOR[b.themeId];
    if (!list.length || x1 - x0 < 60) return;
    const n = Math.max(1, Math.round((x1 - x0) / 150));
    for (let i = 0; i < n; i++) {
      const dx = x0 + 20 + ((x1 - x0 - 40) * (i + 0.5)) / n + b.ri(-14, 14);
      b.decor(b.pick(list), dx, y, { scale: 0.85 + rng() * 0.35, flip: rng() < 0.5 });
    }
  };

  b.waterFish = (x) => {
    if (WATER_THEMES.has(b.themeId) || b.themeId === 7) b.enemy('fish', x, GROUND_Y);
  };

  return b;
}

// ---------------------------------------------------------------- 通用段落

function start(b) {
  // 开局安全平地：开局白蛋给石斧，一颗指引香蕉
  b.ground(0, 240, GROUND_Y);
  b.egg(138, GROUND_Y - 16, 'axe');
  b.fruit(98, GROUND_Y - 22, 'banana');
  b.decorRun(0, 90, GROUND_Y);
  b.x = 240;
  b.y = GROUND_Y;
}

function warmup(b) {
  const w = 260 + b.ri(0, 40);
  const x0 = b.flat(w);
  b.fruitLine(x0 + 40, x0 + 160, b.y - 26, 3);
  b.foe(x0 + w - 50, b.y, 'ground');
  b.decorRun(x0, x0 + w, b.y);
}

function rocks(b) {
  const w = 320;
  const x0 = b.flat(w);
  [80, 170, 260].forEach((dx, i) => {
    b.rock(x0 + dx, b.y);
    b.fruit(x0 + dx, b.y - 44 - (i % 2) * 8);
  });
  if (b.diff > 0.25) b.foe(x0 + 215, b.y, 'ground');
  b.decorRun(x0, x0 + w, b.y);
}

function spring(b) {
  const w = 320;
  const x0 = b.flat(w);
  b.spring(x0 + 64, b.y);
  const ly = b.y - 80;
  b.platform({ x: x0 + 96, y: ly, w: 112, kind: 'ledge' });
  b.fruitLine(x0 + 110, x0 + 194, ly - 20, 4);
  b.rewardEgg(x0 + 186, ly - 16);
  b.foe(x0 + 170, b.y, 'ground');
  b.fruit(x0 + 270, b.y - 26);
}

function bridge(b) {
  const n = 3 + Math.round(b.diff * 2);
  const baseY = b.y;
  const x0 = b.x;
  for (let i = 0; i < n; i++) {
    b.gap(30 + b.ri(0, 10 + Math.round(b.diff * 4)));
    b.waterFish(b.x - 18);
    b.y = Math.max(GROUND_Y - 40, Math.min(GROUND_Y, baseY + b.ri(-2, 1) * 8));
    const px = b.flat(44 + b.ri(0, 14), { unsafe: true });
    if (i % 2 === 0) b.fruit(px + 22, b.y - 40);
  }
  b.gap(32);
  b.y = baseY;
  b.flat(120);
  b.fruit(b.x - 70, b.y - 26);
  if (b.diff > 0.4) b.foe(b.x - 30, b.y, 'air');
  b.decorRun(b.x - 120, b.x, b.y);
  return x0;
}

function steps(b) {
  const baseY = b.y;
  for (let i = 0; i < 3; i++) {
    b.y -= 18;
    b.flat(64 + b.ri(0, 16), { unsafe: true });
  }
  const tx = b.flat(104);
  b.rewardEgg(tx + 60, b.y - 16);
  b.foe(tx + 88, b.y, 'ground');
  for (let i = 0; i < 2; i++) {
    b.y += 22;
    b.flat(64, { unsafe: true });
    b.fruit(b.x - 32, b.y - 30);
  }
  b.y = Math.min(GROUND_Y, Math.max(b.y, baseY - 8));
  b.flat(96);
}

function gauntlet(b) {
  const w = 380;
  const x0 = b.flat(w);
  const n = 3 + (b.diff > 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    b.foe(x0 + 90 + (i * (w - 130)) / Math.max(1, n - 1), b.y, i % 2 ? 'air' : 'ground');
  }
  b.fruitArc(x0 + 60, x0 + w - 60, b.y - 36, 16, 5);
  b.decorRun(x0, x0 + w, b.y);
}

function bonus(b) {
  // 隐藏云端入口：平地上方藏着一颗会把人送上云端的蛋，旁边有闪光提示
  const w = 240;
  const x0 = b.flat(w);
  b.egg(x0 + 130, b.y - 46, 'warp', { hidden: true, room: b.bonusEntries.length });
  b.decor('sparkle', x0 + 130, b.y - 40, { scale: 0.7 });
  b.fruit(x0 + 60, b.y - 26);
  b.pot(x0 + 200, b.y);
  b.bonusEntries.push({ x: x0 + 130, y: b.y });
  b.decorRun(x0, x0 + 80, b.y);
}

function rest(b) {
  // 填充用的简短歇脚平地
  const w = 200 + b.ri(0, 40);
  const x0 = b.flat(w);
  b.fruitLine(x0 + 50, x0 + w - 50, b.y - 26, 2);
  if (b.r() < 0.6) b.foe(x0 + w - 60, b.y);
  b.decorRun(x0, x0 + w, b.y);
}

// ---------------------------------------------------------------- 1 椰林海滩

function raft(b, opts = {}) {
  b.y = GROUND_Y;
  const dock = b.flat(124);
  b.fruit(dock + 46, b.y - 26);
  const span = (opts.span ?? 138) + Math.round(b.diff * 42);
  const rw = 82;
  const startX = b.x + 2;
  const endX = b.x + span - rw - 2;
  b.platform({ x: startX, y: b.y, w: rw, kind: 'raft', startX, endX, speed: 0.85, route: true });
  b.fruitArc(b.x + 36, b.x + span - 36, b.y - 36, 16, 3);
  if (b.diff > 0.35) b.enemy('fish', b.x + span * 0.65, GROUND_Y, { timer: 42 });
  b.gap(span);
  const far = b.flat(120);
  b.decorRun(far, far + 120, b.y);
}

function coconut(b) {
  const w = 400;
  const x0 = b.flat(w);
  [100, 210, 320].forEach((dx) => {
    b.decor('palm', x0 + dx, b.y, { scale: 1.15 });
    b.hazard({ type: 'coconut', x: x0 + dx - 6, topY: b.y - 92, groundY: b.y, trigger: 70, state: 'idle', timer: 0, fy: b.y - 92, vy: 0 });
  });
  b.fruitLine(x0 + 50, x0 + 370, b.y - 26, 4);
  b.foe(x0 + 260, b.y, 'ground');
  b.extraFoes(x0 + 100, x0 + 380, b.y, 'air');
}

function fishTrench(b) {
  b.y = GROUND_Y;
  b.flat(80);
  for (let i = 0; i < 3; i++) {
    b.gap(38 + b.ri(0, 6));
    b.enemy('fish', b.x - 20, GROUND_Y, { timer: i * 32 });
    const ix = b.flat(56 + b.ri(0, 12), { unsafe: true });
    b.fruit(ix + 28, b.y - 36);
  }
  b.gap(38);
  b.flat(110);
  b.decor('shell', b.x - 60, b.y);
}

function dunes(b) {
  const heights = [0, -12, -24, -12, 0];
  const x0 = b.x;
  heights.forEach((dy, i) => {
    b.y = GROUND_Y + dy;
    const px = b.flat(76 + b.ri(0, 20));
    if (i % 2 === 1) b.foe(px + 40, b.y, 'ground');
    b.fruit(px + 38, b.y - 30);
  });
  b.y = GROUND_Y;
  b.decorRun(x0, b.x, GROUND_Y);
  b.extraFoes(x0, b.x, GROUND_Y, 'air');
}

// ---------------------------------------------------------------- 2 钟乳洞窟

function fallRocks(b) {
  const w = 440;
  const x0 = b.flat(w);
  [110, 230, 350].forEach((dx) => {
    b.hazard({ type: 'fallRock', x: x0 + dx, topY: 10, groundY: b.y, trigger: 84, state: 'idle', timer: 0, fy: 10, vy: 0 });
  });
  b.fruitLine(x0 + 60, x0 + 400, b.y - 26, 5);
  b.foe(x0 + 290, b.y, 'ground');
  b.decorRun(x0, x0 + w, b.y);
}

function drips(b) {
  const w = 380;
  const x0 = b.flat(w);
  [90, 190, 290].forEach((dx, i) => {
    b.hazard({ type: 'drip', x: x0 + dx, topY: 14, groundY: b.y, period: 118, offset: i * 39 });
  });
  b.fruitLine(x0 + 50, x0 + 330, b.y - 26, 4);
  b.foe(x0 + 240, b.y, 'air');
  b.decorRun(x0, x0 + w, b.y);
}

function twoLevel(b, upperKind = 'ledge') {
  // 双层路线：下层地面带两个小坑和小怪，上层石台一路连到尽头，并放着彩蛋与水果
  b.y = GROUND_Y;
  const x0 = b.flat(90);
  b.platform({ x: x0 + 60, y: b.y - 30, w: 44, kind: upperKind });
  const upY = b.y - 58;
  let ux = x0 + 120;
  for (let i = 0; i < 4; i++) {
    b.platform({ x: ux, y: upY, w: 68, kind: upperKind });
    b.fruit(ux + 34, upY - 20);
    ux += 68 + 30;
  }
  b.rewardEgg(ux - 60, upY - 16);
  for (let i = 0; i < 2; i++) {
    const px = b.flat(120, { unsafe: true });
    b.foe(px + 70, b.y, i === 0 ? 'ground' : 'any');
    b.gap(36);
  }
  const tail = b.flat(Math.max(120, ux - b.x + 40));
  b.foe(tail + 50, b.y, 'ground');
  b.decorRun(tail, b.x, b.y);
}

function batCave(b) {
  const w = 400;
  const x0 = b.flat(w);
  for (let i = 0; i < 3; i++) b.enemy('bat', x0 + 130 + i * 90, b.y);
  b.enemy('spider', x0 + 220, b.y);
  b.fruitLine(x0 + 50, x0 + 350, b.y - 26, 4);
  b.decorRun(x0, x0 + w, b.y);
}

function crumbleRun(b, n = 5) {
  b.y = GROUND_Y;
  b.flat(90);
  for (let i = 0; i < n; i++) {
    b.platform({ x: b.x + 4 + i * 40, y: b.y, w: 36, kind: 'crumble', route: true });
    if (i % 2 === 1) b.fruit(b.x + 22 + i * 40, b.y - 34);
  }
  b.gap(n * 40 + 4);
  const far = b.flat(110);
  b.decorRun(far, far + 110, b.y);
}

// ---------------------------------------------------------------- 3 碧海云崖

function cloudStairs(b) {
  b.y = GROUND_Y;
  b.flat(90);
  const pitch = 56 + Math.round(b.diff * 6);
  const x0 = b.x;
  const ys = [-18, -36, -28, -10];
  ys.forEach((dy, i) => {
    const moving = i % 2 === 1;
    b.platform({
      x: x0 + 22 + i * pitch,
      y: GROUND_Y + dy,
      w: 40,
      kind: 'cloud',
      moving,
      axis: 'x',
      range: moving ? 10 : 0,
      speed: 0.028,
      phase: i,
      route: true,
    });
    b.fruit(x0 + 42 + i * pitch, GROUND_Y + dy - 22);
  });
  b.waterFish(x0 + 110);
  b.gap(22 + (ys.length - 1) * pitch + 40 + 34);
  b.y = GROUND_Y;
  const far = b.flat(110);
  b.foe(far + 70, b.y, 'air');
}

function cliffSteps(b) {
  const pattern = [-24, -48, -24, 0];
  const x0 = b.x;
  pattern.forEach((dy, i) => {
    b.y = GROUND_Y + dy;
    const px = b.flat(80 + b.ri(0, 16));
    if (i === 1) b.rewardEgg(px + 50, b.y - 16);
    else b.fruit(px + 40, b.y - 28);
    if (i === 2) b.foe(px + 50, b.y, 'ground');
  });
  b.y = GROUND_Y;
  b.foe(x0 + 160, GROUND_Y - 48, 'air');
  b.decorRun(x0, b.x, GROUND_Y);
}

function liftClouds(b) {
  b.y = GROUND_Y;
  b.flat(90);
  const x0 = b.x;
  for (let i = 0; i < 3; i++) {
    b.platform({
      x: x0 + 26 + i * 76,
      y: GROUND_Y - 26,
      w: 44,
      kind: 'cloud',
      moving: true,
      axis: 'y',
      range: 18,
      speed: 0.032,
      phase: i * 1.6,
      route: true,
    });
    b.fruit(x0 + 48 + i * 76, GROUND_Y - 72);
  }
  b.gap(26 + 3 * 76 + 6);
  b.flat(110);
}

// ---------------------------------------------------------------- 4 夕阳图腾

function totemPillars(b) {
  b.y = GROUND_Y;
  b.flat(80);
  const n = 4 + Math.round(b.diff * 2);
  for (let i = 0; i < n; i++) {
    b.gap(28 + b.ri(0, 10));
    b.y = GROUND_Y - 8 - b.ri(0, 3) * 9;
    const px = b.flat(36 + b.ri(0, 8), { unsafe: true });
    b.decor('totem', px + 20, b.y, { scale: 0.55 });
    if (i % 2 === 0) b.fruit(px + 20, b.y - 34);
  }
  b.gap(30);
  b.y = GROUND_Y;
  b.flat(110);
  b.foe(b.x - 40, b.y, 'air');
}

function boulderSlope(b) {
  const x0 = b.x;
  for (let i = 0; i < 5; i++) {
    b.y = GROUND_Y - i * 12;
    b.flat(64, { unsafe: true });
    if (i % 2 === 0) b.fruit(b.x - 32, b.y - 44);
  }
  const top = b.flat(120);
  b.hazard({ type: 'boulderGen', x: top + 100, groundY: b.y, period: 170 - Math.round(b.diff * 40), timer: 60, spawned: 0 });
  b.rewardEgg(top + 50, b.y - 16);
  b.y = GROUND_Y - 24;
  b.flat(70);
  b.y = GROUND_Y;
  b.flat(100);
  b.decorRun(x0, b.x, GROUND_Y);
}

function campfires(b) {
  const w = 400;
  const x0 = b.flat(w);
  [90, 200, 310].forEach((dx, i) => {
    if (i === 1) b.rock(x0 + dx, b.y);
    else b.enemy('fire', x0 + dx, b.y);
    b.fruit(x0 + dx, b.y - 48);
  });
  b.decor('tikiTorch', x0 + 30, b.y);
  b.decor('tikiTorch', x0 + w - 30, b.y);
  b.extraFoes(x0 + 120, x0 + 360, b.y, 'air');
}

// ---------------------------------------------------------------- 5 翡翠飞瀑

function waterfallStones(b) {
  b.y = GROUND_Y;
  b.flat(80);
  for (let i = 0; i < 4; i++) {
    b.gap(34 + b.ri(0, 6));
    b.waterFish(b.x - 18);
    const px = b.flat(52, { unsafe: true });
    if (i === 1 || i === 3) {
      b.hazard({ type: 'gush', x: px + 26, groundY: b.y, period: 190, offset: i * 60 });
    } else {
      b.fruit(px + 26, b.y - 34);
    }
  }
  b.gap(34);
  b.flat(110);
  b.decor('mossRock', b.x - 50, b.y);
}

function lilyPond(b) {
  b.y = GROUND_Y;
  b.flat(90);
  const x0 = b.x;
  for (let i = 0; i < 4; i++) {
    b.platform({ x: x0 + 30 + i * 68, y: GROUND_Y - 4, w: 38, kind: 'lily', moving: true, axis: 'y', range: 3, speed: 0.06, phase: i, route: true });
    b.fruit(x0 + 49 + i * 68, GROUND_Y - 44);
  }
  b.enemy('fish', x0 + 120, GROUND_Y, { timer: 20 });
  if (b.diff > 0.3) b.enemy('fish', x0 + 240, GROUND_Y, { timer: 70 });
  b.gap(30 + 4 * 68);
  const far = b.flat(110);
  b.enemy('frog', far + 70, b.y);
}

function mistSteps(b) {
  const pattern = [-16, -32, -16, 0, 0];
  const x0 = b.x;
  pattern.forEach((dy, i) => {
    b.y = GROUND_Y + dy;
    const px = b.flat(72 + b.ri(0, 20));
    if (i === 1) b.rewardEgg(px + 40, b.y - 16);
    if (i === 3) b.enemy('frog', px + 40, b.y);
    b.fruit(px + 30, b.y - 28);
  });
  b.decorRun(x0, b.x, GROUND_Y);
  b.extraFoes(x0, b.x, GROUND_Y, 'ground');
}

// ---------------------------------------------------------------- 6 星夜密林

function spiderGrove(b) {
  const w = 420;
  const x0 = b.flat(w);
  [110, 210, 310].forEach((dx, i) => b.enemy('spider', x0 + dx, b.y, { timer: i * 40 }));
  b.foe(x0 + 370, b.y, 'ground');
  b.fruitLine(x0 + 60, x0 + 360, b.y - 26, 4);
  b.decorRun(x0, x0 + w, b.y);
}

function logLifts(b) {
  b.y = GROUND_Y;
  b.flat(90);
  const x0 = b.x;
  for (let i = 0; i < 3; i++) {
    b.platform({
      x: x0 + 24 + i * 78,
      y: GROUND_Y - 30,
      w: 46,
      kind: 'log',
      moving: true,
      axis: 'y',
      range: 22,
      speed: 0.03,
      phase: i * 2.1,
      route: true,
    });
    b.fruit(x0 + 47 + i * 78, GROUND_Y - 80);
  }
  if (b.diff > 0.3) b.enemy('bat', x0 + 150, GROUND_Y);
  b.gap(24 + 3 * 78 + 4);
  b.flat(110);
}

function canopy(b) {
  twoLevel(b, 'branch');
}

// ---------------------------------------------------------------- 7 极光冰原

function iceSlide(b) {
  const x0 = b.x;
  b.y = GROUND_Y - 36;
  b.flat(90);
  for (let i = 0; i < 4; i++) {
    b.y += 8;
    b.flat(68, { unsafe: true });
    b.fruit(b.x - 34, b.y - 26);
  }
  b.y = GROUND_Y;
  const tail = b.flat(140);
  b.rock(tail + 60, b.y);
  b.foe(tail + 110, b.y, 'air');
  b.decorRun(x0, b.x, GROUND_Y);
}

function crackedIce(b) {
  crumbleRun(b, 5 + Math.round(b.diff * 2));
}

function icicles(b) {
  const w = 400;
  const x0 = b.flat(w);
  [100, 200, 300].forEach((dx) => {
    b.hazard({ type: 'icicle', x: x0 + dx, topY: 8, groundY: b.y, trigger: 76, state: 'idle', timer: 0, fy: 8, vy: 0 });
  });
  b.fruitLine(x0 + 50, x0 + 350, b.y - 26, 4);
  b.foe(x0 + 250, b.y, 'ground');
  b.decorRun(x0, x0 + w, b.y);
}

function snowHill(b) {
  const x0 = b.x;
  for (let i = 0; i < 4; i++) {
    b.y = GROUND_Y - i * 12;
    b.flat(64, { unsafe: true });
  }
  const top = b.flat(130);
  b.hazard({ type: 'boulderGen', x: top + 112, groundY: b.y, period: 190 - Math.round(b.diff * 40), timer: 40, spawned: 0, skin: 'snow' });
  b.rewardEgg(top + 56, b.y - 16);
  for (let i = 0; i < 2; i++) {
    b.y += 16;
    b.flat(60, { unsafe: true });
  }
  b.y = GROUND_Y;
  b.flat(100);
  b.decorRun(x0, b.x, GROUND_Y);
}

// ---------------------------------------------------------------- 8 火山要塞

function lavaLifts(b) {
  b.y = GROUND_Y;
  b.flat(90);
  const x0 = b.x;
  for (let i = 0; i < 3; i++) {
    b.platform({
      x: x0 + 26 + i * 76,
      y: GROUND_Y - 28,
      w: 44,
      kind: 'lift',
      moving: true,
      axis: 'y',
      range: 22,
      speed: 0.034,
      phase: i * 1.9,
      route: true,
    });
    b.fruit(x0 + 48 + i * 76, GROUND_Y - 78);
  }
  if (b.diff > 0.4) b.enemy('bat', x0 + 120, GROUND_Y);
  b.gap(26 + 3 * 76 + 4);
  b.flat(110);
}

function flameJets(b) {
  const w = 420;
  const x0 = b.flat(w);
  [100, 210, 320].forEach((dx, i) => {
    b.hazard({ type: 'flame', x: x0 + dx, groundY: b.y, period: 160, offset: i * 50 });
  });
  b.fruitLine(x0 + 50, x0 + 380, b.y - 52, 5);
  b.foe(x0 + 370, b.y, 'ground');
  b.decorRun(x0, x0 + w, b.y);
}

function collapseBridge(b) {
  crumbleRun(b, 6);
  b.enemy('fire', b.x - 40, b.y);
}

function skullHall(b) {
  const w = 420;
  const x0 = b.flat(w);
  b.enemy('skull', x0 + 140, b.y);
  b.enemy('fire', x0 + 230, b.y);
  b.enemy('skull', x0 + 330, b.y);
  b.rock(x0 + 60, b.y, true);
  b.fruitArc(x0 + 80, x0 + 380, b.y - 40, 18, 5);
  b.decorRun(x0, x0 + w, b.y);
}

// ---------------------------------------------------------------- 段落注册表

export const SEGMENTS = {
  // 通用
  warmup: { run: warmup, theme: 0 },
  rocks: { run: rocks, theme: 0 },
  spring: { run: spring, theme: 0 },
  bridge: { run: bridge, theme: 0 },
  steps: { run: steps, theme: 0 },
  gauntlet: { run: gauntlet, theme: 0 },
  bonus: { run: bonus, theme: 0 },
  rest: { run: rest, theme: 0 },
  // 1 椰林海滩
  raft: { run: raft, theme: 1, name: '木筏漂流' },
  coconut: { run: coconut, theme: 1, name: '椰子落下' },
  fishTrench: { run: fishTrench, theme: 1, name: '跃鱼海沟' },
  dunes: { run: dunes, theme: 1, name: '起伏沙丘' },
  // 2 钟乳洞窟
  fallRocks: { run: fallRocks, theme: 2, name: '落石带' },
  drips: { run: drips, theme: 2, name: '滴乳石' },
  twoLevelCave: { run: (b) => twoLevel(b, 'ledge'), theme: 2, name: '双层暗道' },
  batCave: { run: batCave, theme: 2, name: '蝙蝠洞' },
  crumbleCave: { run: (b) => crumbleRun(b, 5), theme: 2, name: '碎石桥' },
  // 3 碧海云崖
  cloudStairs: { run: cloudStairs, theme: 3, name: '移动云阶梯' },
  doubleRoute: { run: (b) => twoLevel(b, 'cloud'), theme: 3, name: '上下双层路' },
  cliffSteps: { run: cliffSteps, theme: 3, name: '高崖台阶' },
  liftClouds: { run: liftClouds, theme: 3, name: '升降浮云' },
  // 4 夕阳图腾
  totemPillars: { run: totemPillars, theme: 4, name: '石柱跳台' },
  boulderSlope: { run: boulderSlope, theme: 4, name: '滚石坡' },
  campfires: { run: campfires, theme: 4, name: '营火阵' },
  crumbleTotem: { run: (b) => crumbleRun(b, 6), theme: 4, name: '塌落石板' },
  // 5 翡翠飞瀑
  waterfallStones: { run: waterfallStones, theme: 5, name: '瀑布跳石' },
  lilyPond: { run: lilyPond, theme: 5, name: '荷叶池' },
  riverRaft: { run: (b) => raft(b, { span: 152 }), theme: 5, name: '河道木筏' },
  mistSteps: { run: mistSteps, theme: 5, name: '雾气台阶' },
  // 6 星夜密林
  canopy: { run: canopy, theme: 6, name: '树冠高路' },
  spiderGrove: { run: spiderGrove, theme: 6, name: '蜘蛛垂落' },
  logLifts: { run: logLifts, theme: 6, name: '树干升降' },
  hollowSteps: { run: (b) => { steps(b); b.enemy('bat', b.x - 60, b.y); }, theme: 6, name: '树洞台阶' },
  // 7 极光冰原
  iceSlide: { run: iceSlide, theme: 7, name: '冰滑坡' },
  crackedIce: { run: crackedIce, theme: 7, name: '碎冰台' },
  icicles: { run: icicles, theme: 7, name: '冰柱' },
  snowHill: { run: snowHill, theme: 7, name: '雪球坡' },
  // 8 火山要塞
  lavaLifts: { run: lavaLifts, theme: 8, name: '熔岩升降台' },
  flameJets: { run: flameJets, theme: 8, name: '喷火柱' },
  collapseBridge: { run: collapseBridge, theme: 8, name: '坍塌桥' },
  skullHall: { run: skullHall, theme: 8, name: '骷髅长廊' },
};

export function runStart(b) {
  start(b);
}

export function runSegment(b, name) {
  const seg = SEGMENTS[name];
  if (!seg) throw new Error(`未知段落 ${name}`);
  const before = b.x;
  seg.run(b);
  b.used.push({ name, x0: before, x1: b.x, theme: seg.theme });
}
