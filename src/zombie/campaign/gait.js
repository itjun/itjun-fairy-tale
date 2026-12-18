import { span } from './town.js';
// 八个方向从右开始顺时针排列。地面纵轴在画面上缩短了四分之一。
const gaitKinds = {
  walker: ['小僵尸', 14, '#ae4adb'],
  runner: ['飞毛腿', 16, '#2294ee'],
  orange: ['橙衣怪', 14, '#ff8a13'],
  pot: ['铁锅怪', 13, '#2399ef'],
  frog: ['青蛙怪', 18, '#61c630'],
  door: ['木门怪', 11, '#ba4bdd'],
  drummer: ['鼓手', 13, '#a647ce'],
  boss: ['大脚怪', 26, '#a14ae3'],
};
const turn = Math.PI * 2;
function compass(dx, dy) {
  return (Math.round((Math.atan2(dy / 0.75, dx) * 8) / turn) + 8) % 8;
}
function stepMonster(z, x, y, dt) {
  const dx = z.x - x,
    dy = z.y - y,
    d = span(dx, dy);
  z.moving = d > 0.0001;
  if (!z.moving) return;
  // 跨格时过滤微小转向。被击退和冰冻的位移不计入步幅。
  const amount = z.vx == null ? 1 : 1 - Math.exp(-dt * 18);
  z.vx = (z.vx || 0) * (1 - amount) + (amount * dx) / d;
  z.vy = (z.vy || 0) * (1 - amount) + (amount * dy) / d;
  z.dir = compass(z.vx, z.vy);
  z.stride = (z.stride + d / gaitKinds[z.kind][1]) % 1;
}

// 把头、躯干、四肢和道具分层绘制。仅缓存用过的姿势，左右共用同一组关节。
const monsterFrames = new Map();
let chalkGrain;
function gaitFrame(kind, dir, frame, action) {
  const key = [kind, dir, frame, action].join('/');
  if (monsterFrames.has(key)) return monsterFrames.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const g = canvas.getContext('2d');
  g.setTransform(1.6, 0, 0, 1.6, 112, 201.6);
  const black = '#241827',
    green = '#b7df24',
    white = '#fffdf3',
    gold = '#ffdf28',
    red = '#ed2944';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const ink = (path, fill, weight = 2.7, line = black) => {
    if (fill) {
      g.fillStyle = fill;
      g.fill(path);
    }
    if (weight) {
      g.strokeStyle = line;
      g.lineWidth = weight;
      g.stroke(path);
    }
  };
  function ball(x, y, w, h, color, border = 2.7, edge = black) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, 0, 0, turn);
    ink(p, color, border, edge);
  }
  function shape(d, color, w, edge) {
    ink(new Path2D(d), color, w, edge);
  }
  function line(points, w, color) {
    const p = new Path2D();
    for (const pt of points) p.lineTo(...pt);
    ink(p, null, w, color);
  }
  function limb(points, w, color) {
    line(points, w + 4.1, black);
    line(points, w, color);
  }
  function local(x, y, a, fn) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    fn();
    g.restore();
  }
  const angle = (dir * turn) / 8,
    side = Math.abs(Math.cos(angle)),
    depth = Math.sin(angle);
  const back = depth < -0.2,
    profile = side > 0.95,
    diagonal = side > 0.3 && !profile;
  const boss = kind === 'boss',
    fast = kind === 'runner',
    frog = kind === 'frog',
    door = kind === 'door',
    drum = kind === 'drummer';
  const active = frame >= 0,
    phase = active ? (frame * turn) / 16 : 0;
  const sway = active ? Math.sin(phase) : 0,
    bounce = active ? Math.cos(phase * 2) : 0;
  const reach = action === 'bite' ? 1 : 0,
    stomp = action === 'lift';
  const dress = gaitKinds[kind][2],
    width = boss ? 22 : door ? 14 : 16;
  const y = -42 + (active ? (frog ? 6 : fast ? 3.5 : 1.9) * bounce : 0) - (stomp ? 2 : 0);
  const x = side * (fast ? 8 : 4) + reach * side * 4;
  // 支撑脚向后，腾空脚屈膝向前。迎面和背面要能看见鞋底或鞋跟。
  function leg(k) {
    const swing = k * sway,
      lift = active ? Math.max(0, k * Math.cos(phase)) : 0;
    const step = swing * (fast ? 21 : door ? 10 : 16),
      raised = stomp && k === 1;
    const base = k * (boss ? 13 : 9) * (1 - side * 0.52);
    const foot = base + step * side + (raised ? side * 20 : 0);
    const top = -6 + step * depth * 0.45 - lift * (fast ? 13 : 9) - (raised ? 20 : 0) - (boss ? 3 : 0);
    const knee = (base + foot) * 0.5 + side * (lift * 11 + 3),
      mid = (y + top) * 0.5 + 2 - lift * 3;
    limb(
      [
        [base, y + 8],
        [knee, mid],
        [foot, top - 2],
      ],
      boss ? 8 : 4.5,
      k < 0 ? '#96bb21' : green,
    );
    local(foot, top, raised ? -0.53 : side * (lift * 0.65 - swing * 0.31), () => {
      const shoe = boss || fast,
        shoeW = boss ? 12 : fast ? 9 : 7;
      if (boss) {
        shape('M-9 0 L-9 -14 Q0 -11 9 -14 L9 0 Z', red);
        line(
          [
            [-8, -10],
            [8, -10],
          ],
          2.2,
          gold,
        );
      }
      ball(
        side * shoeW * 0.51,
        0,
        shoeW * (0.78 + side * 0.33),
        boss ? 7 : fast ? 5.8 : 4.1,
        shoe ? red : '#503546',
        2.5,
      );
      if (shoe) {
        line(
          [
            [-shoeW * 0.56, 3],
            [side * 5 + shoeW * 0.63, 3],
          ],
          2.5,
          white,
        );
        for (const i of [-1, 1])
          line(
            [
              [side * 4 + i * 2, -4],
              [side * 6 + i * 2, -1],
            ],
            1.5,
            white,
          );
      }
      if (raised || (depth > 0.4 && swing > 0.48)) ball(1, 2, boss ? 9 : 5, 3.8, '#694231', 1.7);
    });
  }
  function arm(k) {
    const swing = -k * sway;
    const root = x + k * (width - 3) * (1 - side * 0.63),
      sy = y - 15 + k * side * 4;
    let ax = root + side * (30 + 5 * swing + reach * 5) + k * (8 + Math.abs(depth) * 5);
    if (profile) ax = x + 36 + 4 * swing - k * 4 + reach * 5;
    if (diagonal && k < 0) ax = back ? x + 29 + 3 * swing : x - 17 + 3 * swing;
    let ay = sy + depth * (12 + 5 * swing) + k * side * 3 - 3 * swing + reach * depth * 8;
    if (diagonal && k < 0) ay += back ? 0 : 11;
    if (drum) {
      ax = root + side * 18 + k * 8;
      ay = sy + 5 - swing * 7;
    }
    if (door) {
      ax = root + side * 17 + k * 6;
      ay = sy + k * 9 + 3 * swing;
    }
    limb(
      [
        [root, sy],
        [(root + ax) / 2, (sy + ay) / 2 + 3],
        [ax, ay],
      ],
      boss ? 7 : 5,
      k === -1 ? '#9ac624' : green,
    );
    if (drum) {
      const tip = [ax + 6 * side + k * 7, ay - 13 - swing * 6];
      limb([[ax, ay], tip], 2, gold);
      ball(...tip, 4, 4, gold, 1.8);
    }
    if (drum || door) ball(ax, ay, 5, 5, green, 2.2);
    else
      local(ax, ay, Math.atan2(ay - sy, ax - root), () => {
        shape('M-3 -3 Q0 -10 4 -8 Q6 -7 3 -4 Q10 -6 9 -2 L6 0 Q11 3 7 5 L3 3 Q6 10 -1 6 L-4 3', green, 2.3);
      });
  }
  function torso() {
    local(x, y, -0.07 * sway, () => {
      g.scale(width / 16, 1);
      shape(
        'M-10 -23 Q-16 -18 -19 -4 L-14 -3 L-19 15 L-10 12 L-6 18 L0 12 L7 18 L12 12 L19 14 L14 -5 L18 -5 Q12 -24 7 -24 Z',
        dress,
        2.7,
      );
      if (frog) ball(0, -2, 10, 12, back ? '#329943' : gold, 2);
      else
        local((back ? -1 : 1) * (side * 5 - 4), back ? -5 : 0, 0.24, () => {
          shape(
            'M-6 -6 L6 -6 L6 6 L-6 6 Z',
            kind === 'orange' ? '#42e6ed' : kind === 'pot' || fast ? '#ff74b3' : gold,
            1.8,
          );
          for (let i of [-3, 2])
            for (const a of [-6, 6]) {
              line(
                [
                  [i, a - 2],
                  [i, a + 2],
                ],
                1.4,
                black,
              );
              line(
                [
                  [a - 2, i],
                  [a + 2, i],
                ],
                1.4,
                black,
              );
            }
        });
      if (drum)
        limb(
          [
            [-9, -19],
            [11, 5],
          ],
          3,
          '#f8654e',
        );
    });
  }
  function gear() {
    if (door) {
      local(x + side * 23, y - 7, 0.07 + 0.025 * sway, () => {
        g.scale(1 - side * 0.27, 1);
        shape('M-16 -36 L16 -34 L15 37 L-16 39 Z', '#b76238');
        for (let i of [-11, 0, 10]) {
          line(
            [
              [i - 2, -33],
              [i - 3, 35],
            ],
            1.6,
            '#572b24',
          );
          line(
            [
              [i, -31],
              [i + 2, -18],
              [i, -9],
            ],
            1.5,
            '#ecad65',
          );
          line(
            [
              [i + 1, 13],
              [i - 1, 28],
            ],
            1.5,
            '#87412b',
          );
        }
        ball(8, 0, 4.7, 5, gold, 1.8);
        ball(7, -1, 1.6, 1.6, white, 0);
        ball(-15, 2, 5, 6, green, 2);
        ball(2, -34, 5, 4, green, 2);
      });
    }
    if (drum) {
      local(x + side * 17, y + 3, 0.04 * sway, () => {
        shape('M-17 -7 L-16 9 Q0 15 17 9 L17 -7 Z', red);
        line(
          [
            [-15, 7],
            [-10, -3],
            [-5, 7],
            [0, -3],
            [5, 7],
            [10, -3],
            [15, 7],
          ],
          1.8,
          white,
        );
        ball(0, -7, 18, 5, gold, 2.1);
        ball(0, -8, 15, 3, white, 1);
        shape('M-17 8 Q0 14 17 8 L18 11 Q0 18 -18 11 Z', gold, 1.8);
      });
    }
  }
  function eye(ex, ey, r) {
    ball(ex, ey, r, r * 1.04, white, 2.5);
    ball(ex + r * 0.45 * side, ey + r * 0.23 * depth, r * 0.28, r * 0.29, black, 0);
  }
  function head() {
    const shift = (door && !back ? -12 : 0) + x + side * 5;
    local(shift, y - 39 + depth * 2, (-0.125 + 0.055 * sway) * side + 0.035 * sway, () => {
      if (frog) {
        ball(0, -1, 29, 25, '#55cb35');
        for (const k of [-1, 1]) {
          ball(k * 13, -21, 10, 10, '#62ca39');
          if (!back) eye(k * 13, -22, 7.6);
        }
      }
      ball(0, 0, 24, 21, green, 3);
      if (!back) {
        if (profile) eye(12, -2, 9.1);
        else {
          eye(-10 + side * 7, -2, 9.6);
          eye(10 + side * 6, -4, side ? 7.1 : 8.3);
        }
        local(side * 12, 11, -0.12, () => {
          line(
            [
              [-9, 0],
              [8, 0],
            ],
            2.6,
            black,
          );
          shape('M-6 0 L-6 6 L5 6 L5 0 Z', white, 2);
          line(
            [
              [0, 0],
              [0, 4],
            ],
            1.6,
            black,
          );
        });
      } else {
        shape('M-12 -4 Q-7 1 1 0 M-10 -5 L-12 -1 M-6 -3 L-8 2 M-2 -2 L-3 2', null, 1.5, '#576d21');
        if (diagonal) ball(21, 0, 3, 6, white, 2.2);
      }
      if (side > 0.2) ball(side * (back ? -6 : -19), 4, 3.6, 4.3, '#a8c827', 1.8);
      if (kind === 'pot' || boss) {
        const metal = boss ? '#ff9318' : '#aca4c2';
        for (const k of [-1, 1]) ball(k * 25, -15, 7, 4.6, null, 3.8);
        shape('M-23 -11 L-20 -25 Q-17 -33 0 -33 Q16 -33 20 -26 L23 -11 Q0 -19 -23 -11 Z', metal);
        shape('M-24 -11 Q-7 -19 24 -11 L24 -7 Q1 -15 -24 -7 Z', metal, 2.5);
        line(
          [
            [-15, -19],
            [-12, -26],
            [-6, -29],
          ],
          2.6,
          white,
        );
        if (boss) ball(0, -35, 7, 3.7, metal, 2.7);
      } else if (!frog) {
        shape(
          'M-1 -18 Q-4 -36 -15 -30 M-1 -18 Q-12 -30 -22 -22 M-2 -17 Q2 -34 8 -29 M-1 -20 Q8 -27 17 -21',
          null,
          3.9,
        );
      }
    });
  }
  const farLeg = side > 0.2 || sway * depth > 0 ? -1 : 1;
  leg(farLeg);
  leg(-farLeg);
  if (back) gear();
  if (back || profile) arm(-1);
  if (back) arm(1);
  torso();
  if (!back && !profile) arm(-1);
  if (!back) arm(1);
  head();
  if (!back) gear();
  // 给彩笔加少量纸纹，再沿整个人物的外轮廓压一道白边。
  if (!chalkGrain) {
    chalkGrain = document.createElement('canvas');
    chalkGrain.width = chalkGrain.height = 128;
    const t = chalkGrain.getContext('2d');
    let seed = 721;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let j = 0; j < 2600; j++) {
      const a = rand() * 128,
        b = rand() * 128;
      t.strokeStyle = j % 3 ? '#fffffa69' : '#371d3336';
      t.beginPath();
      t.moveTo(a, b);
      t.lineTo(a + rand() * 3, b - 2);
      t.stroke();
    }
  }
  g.resetTransform();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = g.createPattern(chalkGrain, 'repeat');
  g.fillRect(0, 0, 224, 224);
  const rim = document.createElement('canvas');
  rim.width = rim.height = 224;
  const t = rim.getContext('2d');
  for (let i = 0; i < 10; i++)
    t.drawImage(canvas, 5 * Math.cos((i * turn) / 10), 5 * Math.sin((i * turn) / 10));
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = '#fffef7';
  t.fillRect(0, 0, 224, 224);
  t.globalCompositeOperation = 'source-over';
  t.drawImage(canvas, 0, 0);
  if (monsterFrames.size >= 144) monsterFrames.delete(monsterFrames.keys().next().value);
  monsterFrames.set(key, rim);
  return rim;
}
function drawMonster(ctx, z, h, action = '', still = false) {
  const dir = z.dir,
    flip = dir >= 3 && dir <= 5,
    normalized = flip ? (12 - dir) % 8 : dir;
  const frame = z.moving || z.freeze > 0 ? (still ? 2 : Math.floor(z.stride * 16)) : -1;
  const size = (h * 140) / 115;
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.drawImage(gaitFrame(z.kind, normalized, frame, action), -size * 0.5, -size * 0.9, size, size);
  ctx.restore();
}

export { compass, turn, gaitKinds, stepMonster, drawMonster };
