import { journey, start, dist, clamp } from './town.js';
import { family } from './family.js';
import { heroMotion, mixHero, drawFamily } from './hero.js';
import { turn, drawMonster } from './gait.js';
import { aim, TOWER_RANGE } from './battle.js';
import { skillArt } from './effects.js';

export function renderer(view, img) {
  const c = view.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const world = { x: 0, y: 0, w: 400, h: 230, scale: 1 };
  const stamp = (key, x, y, h, dir = 1, angle = 0) => {
    const image = typeof key === 'string' ? img[key] : key,
      w = (h * image.width) / image.height;
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    c.rotate(angle);
    c.drawImage(image, -w / 2, -h, w, h);
    c.restore();
  };
  function oval(x, y, rx, ry, color, edge, width = 0.65) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    if (edge) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke();
    }
  }
  function rectangle(x, y, w, h, fill, edge, r = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (edge) {
      c.lineWidth = 0.55;
      c.strokeStyle = edge;
      c.stroke();
    }
  }
  function label(x, y, text, bg = '#fff9e9', fg = '#173753', size = 5.2) {
    c.save();
    c.font = 'bold ' + size + 'px wen, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + 5;
    rectangle(x - w / 2, y - size * 0.84, w, size * 1.68, bg, '#563620', 2);
    c.fillStyle = fg;
    c.fillText(text, x, y + 0.18);
    c.restore();
  }
  function stroke(points, col, width, dash = []) {
    c.save();
    c.lineWidth = width;
    c.strokeStyle = col;
    c.setLineDash(dash);
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
    c.restore();
  }
  function contour(p) {
    c.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
    c.closePath();
  }
  // 角落里的接路始终画在世界上，过关只换守卫状态。
  function walkway(road) {
    c.save();
    c.lineCap = 'butt';
    stroke(road, '#613e31', 30);
    stroke(road, '#b9824b', 28.7);
    stroke(road, '#ffcf87', 26.8);
    stroke(road, '#ab6a39', 26.8, [0.65, 4.8]);
    stroke(road, '#ffe8ad', 26.8, [0.38, 5.07]);
    let len = 0;
    for (let i = 1; i < road.length; i++) {
      const [x, y] = road[i - 1],
        [dx, dy] = [road[i][0] - x, road[i][1] - y],
        d = Math.hypot(dx, dy);
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(dy, dx));
      for (let t = 2; t < d; t += 5.45) {
        const u = 2 + Math.sin(t * 4 + len) * 5;
        stroke(
          [
            [t, u - 6],
            [t + 0.15, u + 6],
          ],
          '#c9975a',
          0.24,
        );
        for (const m of [-1, 1]) oval(t, m * 11, 0.38, 0.38, '#7e553b');
      }
      for (const m of [-1, 1]) {
        stroke(
          [
            [0, m * 13.4],
            [d, m * 13.4],
          ],
          '#76492e',
          1.45,
        );
        stroke(
          [
            [0, m * 13],
            [d, m * 13],
          ],
          '#ffc369',
          0.48,
        );
        for (let t = 0; t <= d; t += d / 2) {
          oval(t, 13.6 * m, 2, 2, '#894623', '#542c15', 0.35);
          oval(t, 13.6 * m - 1, 1.55, 1.55, '#ffd390', '#8c572e', 0.25);
        }
      }
      c.restore();
      len += d;
    }
    c.restore();
  }
  function terrainArt() {
    c.drawImage(img.map, 0, 0, 1536, 1024);
    walkway([
      [424, 487],
      [410, 453],
      [391, 419],
      [364, 397],
    ]);
    walkway([
      [1400, 536],
      [1416, 565],
      [1421, 600],
    ]);
    c.save();
    c.translate(1185, 99);
    c.rotate(-0.17);
    c.drawImage(img.bridge, -52, -32, 104, 59);
    c.restore();
    for (const [x, y] of [
      [392, 456],
      [406, 421],
      [430, 453],
      [1394, 570],
      [1437, 589],
    ])
      stamp('flowers', x, y, 13);
  }
  const landscape = document.createElement('canvas');
  function town(s) {
    c.drawImage(landscape, 0, 0, 1536, 1024);
    c.beginPath();
    c.rect(0, 0, 1536, 1024);
    contour(s.a.land);
    for (const p of s.a.holes || []) contour(p);
    c.fillStyle = '#15234039';
    c.fill('evenodd');
    c.beginPath();
    contour(s.a.land);
    c.strokeStyle = '#fff7bfbd';
    c.lineWidth = 0.96;
    c.setLineDash([2, 3]);
    c.stroke();
    c.setLineDash([]);
  }
  function drawGate(s) {
    const { x, y } = s.gate,
      [, , dx, dy] = s.a.out,
      open = s.step === 'exit';
    const line = (a, b) => [x + (dy || 0.36) * a, y + dx * a - b];
    if (!open) {
      for (const h of [4, 10]) {
        stroke([line(-21, h), line(21, h)], '#4d261b', 2);
        stroke([line(-21, h), line(21, h)], '#e76136', 1, [2, 2]);
      }
    } else {
      oval(x, y, 13, 8, '#ffe05f75', '#fff9cb', 1);
      for (let i = -1; i < 2; i++) {
        c.save();
        c.translate(x + i * 6 * dx, y + i * 6 * dy);
        c.rotate(Math.atan2(dy, dx));
        stroke(
          [
            [-2, -3],
            [1, 0],
            [-2, 3],
          ],
          '#39743b',
          1.7,
        );
        c.restore();
      }
    }
    for (const j of [-1, 1]) {
      const [a, b] = line(20 * j, 0);
      stamp('lamp', a, b, 26);
    }
    label(
      x,
      y - (dx ? 48 : 36),
      open ? (s.i === 8 ? '终点旗' : '去' + journey[s.i + 1].name) : '关口未开',
      open ? '#ffdf64' : '#ffeae1',
    );
    if (open) {
      stroke(
        [
          [x + 7, y],
          [x + 7, y - 29],
        ],
        '#613b25',
        1.2,
      );
      c.fillStyle = '#e44929';
      c.beginPath();
      c.moveTo(x + 7, y - 28);
      c.lineTo(x + 22, y - 24);
      c.lineTo(x + 7, y - 19);
      c.fill();
    }
  }
  function meter(x, y, w, percent, fill) {
    rectangle(x - w / 2, y, w, 3, '#3b2932', '#fff0d1');
    if (percent > 0) rectangle(x - w / 2 + 0.46, y + 0.43, (w - 0.92) * percent, 2.1, fill, null, 0.65);
  }
  function diamond(s, k) {
    const { x, y } = s.gems[k],
      on = s.gifts === k,
      done = s.gifts > k;
    c.save();
    if (!on) c.globalAlpha = done ? 0.66 : 0.42;
    if (dist(s.hero, s.gems[k]) < 16) c.globalAlpha = 0.48;
    oval(x, y, 13, 6, '#0cd9d655', on ? 'white' : '#91d8f4');
    stamp('c' + s.a.id, x, y - 1, on ? 22 : 16);
    if (on) {
      rectangle(x - 10, y - 28, 20, 4, '#113653', '#fffbe3');
      for (let j = 0; j < 5; j++)
        oval(x - 7.6 + j * 3.8, y - 26, 1.39, 1.39, j >= s.life ? '#506371' : '#77fffd');
      if (dist(s.hero, s.gems[k]) > 29) label(x, y - 34, s.step === 'seek' ? '靠近守晶' : '守住这里');
    } else if (done) label(x, y - 21, '已守住', '#d3f5da');
    c.restore();
  }
  function tower(s) {
    const { x, y } = s.fort,
      dim = s.gifts < 2,
      key = (s.i === 2 || s.i === 8 ? 't' : 'o') + s.a.id;
    if (!s.fort.hp) {
      oval(x, y, 14, 6, '#5d3e284b');
      return;
    }
    c.save();
    if (Math.abs(x - s.hero.x) < 20 && s.hero.y < y && s.hero.y > y - 55) c.globalAlpha = 0.47;
    oval(x + 3, y, 21, 6, '#4e36295c');
    stamp(key, x, y + 1, 43);
    if (dim) {
      oval(x, y - 3, 22, 9, '#5639ab48', '#f1cbff', 1);
      label(x, y - 48, '守晶后可拆', '#f5e3ff');
    } else {
      meter(x, y - 47, 29, s.fort.hp / s.fort.max, '#ff5944');
      label(x, y - 54, s.a.tower);
    }
    c.restore();
  }
  function enemy(s, z) {
    const { x, y } = z,
      h = z.boss ? 41 : z.kind === 'runner' ? 16 : 19.5;
    c.save();
    if (dist(z, s.hero) < 13) c.globalAlpha = 0.64;
    oval(x, y, h * 0.34, h * 0.1, '#4e323957');
    if (z.flash > 0) c.globalAlpha = 0.53;
    if (z.freeze > 0.35) oval(x, y - h / 2, h * 0.68, h * 0.7, '#57dfff88', '#d7ffff', 1.5);
    const action = z.boss && z.clock - s.time < 0.55 ? 'lift' : z.arming > 1 ? 'bite' : '';
    drawMonster(c, z, h, action, reduced);
    if (z.arming > 0) meter(x, y - h - 4, 14, z.arming / 1.65, '#fa4d2c');
    else if (z.hp < z.max && !z.boss) meter(x, y - h - 4, 12, z.hp / z.max, '#ff7055');
    if (z.boss) {
      stamp('c' + s.a.id, x - 7 * Math.cos((z.dir * turn) / 8), y - h + 8, 9);
      label(x, y - h - 6, s.a.boss, '#792834', '#fff8d1');
    }
    c.restore();
  }
  const effects = skillArt(c, { stamp, oval, stroke, reduced });
  function player(s) {
    const p = s.hero,
      h = family[s.id].height;
    oval(p.x, p.y, 8, 3.8, p.immune ? '#fa4444a8' : '#eab6478c', '#fffde8', 1);
    c.save();
    if (p.immune > 0.65) c.globalAlpha = 0.65;
    drawFamily(c, s.id, p, s.time, h, img, reduced);
    c.restore();
    c.beginPath();
    c.moveTo(p.x - 3.6, p.y - h - 8);
    c.lineTo(p.x + 3.6, p.y - h - 8);
    c.lineTo(p.x, p.y - h - 3);
    c.closePath();
    c.fillStyle = '#ffe367';
    c.fill();
    c.lineWidth = 0.85;
    c.strokeStyle = '#512d20';
    c.stroke();
  }
  function follow(s) {
    const ratio = view.width / view.height;
    world.w = clamp(224 * ratio, 228, 486);
    world.h = Math.min(435, world.w / ratio);
    world.w = world.h * ratio;
    world.x = clamp(s.hero.x - world.w / 2, 0, 1536 - world.w);
    world.y = clamp(s.hero.y - 10 - world.h / 2, 0, 1024 - world.h);
    world.scale = view.width / world.w;
  }
  function draw(s) {
    follow(s);
    const { x, y, w, h, scale } = world;
    c.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    town(s);
    if (s.path.length) {
      const path = [s.hero, ...s.path].map((p) => [p.x, p.y]);
      stroke(path, '#165464bd', 1.7, [0.5, 3]);
      stroke(path, '#fffeaa', 0.8, [0.5, 3]);
      const end = s.path.at(-1);
      oval(end.x, end.y, 4, 2.7, '#ffec80a0', '#1b565a');
    }
    if (s.step === 'siege') {
      oval(s.fort.x, s.fort.y, TOWER_RANGE, TOWER_RANGE * 0.75, '#ffda4214', '#fff396', 1.1);
    } else if (s.step === 'boss' && !s.isAiming && !s.zones.length) {
      oval(s.hero.x, s.hero.y, family[s.id].range, family[s.id].range * 0.75, '#74e9ff07', '#ffffe38c', 0.6);
    }
    if (s.isAiming) effects.preview(s);
    for (const a of s.zones) effects.zone(s, a);
    for (const q of s.warnings) {
      oval(q.x, q.y, q.r, q.r * 0.75, q.burst ? '#ffde8ec7' : '#ef3c3559', '#bb2b1f', 0.92);
      if (!q.burst)
        oval(
          q.x,
          q.y,
          q.r * (1 - q.life / q.delay),
          q.r * 0.75 * (1 - q.life / q.delay),
          '#ff50375e',
          '#fffee0',
        );
    }
    const layers = [
      [s.gate.y, () => drawGate(s)],
      [s.fort.y, () => tower(s)],
    ];
    s.gems.forEach((p, k) => layers.push([p.y, () => diamond(s, k)]));
    for (const z of s.monsters) layers.push([z.y, () => enemy(s, z)]);
    layers.sort((a, b) => a[0] - b[0]);
    for (const [, fn] of layers) fn();
    player(s);
    for (const b of s.shots) {
      if (b.delay > 0) continue;
      const arm = img['arms' + s.id],
        progress = clamp(b.t / 0.085, 0, 1);
      const handSize = (((heroMotion[s.id].size * family[s.id].height) / 100) * arm.height) / arm.width;
      const size = mixHero(handSize, s.id === 'sister' ? 9.2 : 12, progress);
      stamp('arms' + s.id, b.x, b.y - b.lift + size / 2, size, 1, s.id === 'mom' ? 0 : b.t * 22);
    }
    for (const f of s.fx) {
      c.save();
      c.globalAlpha = Math.min(1, f.ttl * 4);
      c.fillStyle = f.color;
      c.strokeStyle = '#522e21';
      c.lineWidth = 1.3;
      c.font = 'bold 6px wen, sans-serif';
      c.textAlign = 'center';
      const top = f.y - (0.64 - f.ttl) * 20;
      c.strokeText(f.text, f.x, top);
      c.fillText(f.text, f.x, top);
      c.restore();
    }
    const target = aim(s),
      dx = target.x - s.hero.x,
      dy = target.y - s.hero.y;
    if (target.x < x + 20 || target.x > x + w - 20 || target.y < y + 42 || target.y > y + h - 23) {
      const k = Math.min((w * 0.42) / Math.max(1, Math.abs(dx)), (h * 0.31) / Math.max(1, Math.abs(dy)));
      const ax = clamp(s.hero.x + dx * k, x + 14, x + w - 14),
        ay = clamp(s.hero.y + dy * k, y + 20, y + h - 29);
      c.save();
      c.translate(ax, ay);
      c.rotate(Math.atan2(dy, dx));
      oval(0, 0, 7, 7, '#fff5cf', '#673d23');
      stroke(
        [
          [-2, -3.4],
          [2, 0],
          [-2, 3.4],
        ],
        '#ac3f17',
        1.8,
      );
      c.restore();
    }
  }
  function map(canvas, s, full) {
    const m = canvas.getContext('2d'),
      k = canvas.width / 1536;
    m.setTransform(k, 0, 0, k, 0, 0);
    m.drawImage(full ? landscape : img.map, 0, 0, 1536, 1024);
    m.fillStyle = '#0b203644';
    m.fillRect(0, 0, 1536, 1024);
    const spots = [
      [760, 428],
      [216, 338],
      [306, 170],
      [793, 132],
      [1305, 169],
      [1251, 418],
      [1282, 625],
      [735, 739],
      [280, 703],
    ];
    const dot = (x, y, r, fill) => {
      m.beginPath();
      m.arc(x, y, r, 0, 2 * Math.PI);
      m.fillStyle = fill;
      m.fill();
      m.lineWidth = full ? 4 : 10;
      m.strokeStyle = '#fff7de';
      m.stroke();
    };
    if (full) {
      m.strokeStyle = '#fff1a6';
      m.setLineDash([14, 9]);
      m.lineWidth = 7;
      m.beginPath();
      m.moveTo(...start);
      for (const [x, y] of [
        [677, 536],
        [564, 460],
        [489, 489],
        [420, 478],
        [391, 419],
        [303, 427],
        [185, 447],
        [236, 398],
        [354, 363],
        [365, 305],
        [223, 273],
        [167, 213],
        [185, 145],
        [331, 97],
        [447, 122],
        [490, 217],
        [553, 223],
        [702, 215],
        [847, 208],
        [1016, 220],
        [1073, 149],
        [1183, 108],
        [1280, 77],
        [1418, 111],
        [1457, 226],
        [1330, 296],
        [1348, 365],
        [1238, 353],
        [1091, 399],
        [1090, 484],
        [1239, 473],
        [1403, 498],
        [1418, 579],
        [1380, 645],
        [1241, 683],
        [1119, 752],
        [1035, 807],
        [889, 826],
        [647, 847],
        [494, 780],
        [377, 749],
        [268, 841],
        [134, 826],
      ])
        m.lineTo(x, y);
      m.stroke();
      m.setLineDash([]);
      spots.forEach(([x, y], i) => {
        m.fillStyle = i === s.i ? '#ffdf7b' : i < s.i ? '#d2f3dd' : '#fff9e9';
        m.strokeStyle = '#60381d';
        m.lineWidth = 4;
        m.beginPath();
        m.roundRect(x - 115, y - 32, 230, 64, 14);
        m.fill();
        m.stroke();
        m.textAlign = 'center';
        m.textBaseline = 'middle';
        m.font = 'bold 36px wen,sans-serif';
        m.fillStyle = '#15354c';
        m.fillText(i + 1 + ' ' + journey[i].name, x, y);
      });
    } else {
      m.strokeStyle = '#fff';
      m.lineWidth = 11;
      m.strokeRect(world.x, world.y, world.w, world.h);
    }
    const p = aim(s);
    dot(p.x, p.y, full ? 14 : 28, '#0698cd');
    dot(s.hero.x, s.hero.y, full ? 12 : 23, '#dc2838');
  }
  // 预绘共同底图，切关时镜头、道路和桥面不重建。
  landscape.width = 3072;
  landscape.height = 2048;
  view.width = 3072;
  view.height = 2048;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.lineJoin = 'round';
  terrainArt();
  landscape.getContext('2d').drawImage(view, 0, 0);

  return { world, draw, map };
}
