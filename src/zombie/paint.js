import {
  at,
  width,
  height,
  roads,
  centers,
  distance,
  triggers,
  gates,
  stones,
  shallows,
  spring,
  passage,
  inWind,
  districts,
  signs,
} from './town.js';
import { duration, warning, movers, extras, eventNight } from './mechanisms.js';
import { buildings, coastline, medallions, separateBuildings } from './scenery.js';
import { stompRadius } from './simulation.js';

function paper(w, h, paint) {
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  paint(sheet.getContext('2d'));
  return sheet;
}
function oval(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
  c.fill();
}
function line(c, x, y, x2, y2, color, size) {
  c.strokeStyle = color;
  c.lineWidth = size;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

function ring(color, fill, dashed = false) {
  return paper(384, 384, c => {
    if (dashed) c.setLineDash([32, 17]);
    oval(c, 192, 192, 184, 184, fill);
    c.lineWidth = 15;
    c.strokeStyle = '#fff6d7';
    c.stroke();
    c.lineWidth = 9;
    c.strokeStyle = color;
    c.stroke();
  });
}
export function paintTextures(images) {
  landscape(images);
  images.shadow = paper(130, 42, c => oval(c, 65, 21, 64, 20, '#45234252'));
  images.danger = ring('#ef501b', '#ff6f3a45', true);
  images.pulse = ring('#ffce3d', '#fff8c11a');
  images.glint = paper(60, 60, c => {
    c.fillStyle = '#fffdd4';
    c.beginPath();
    for (const [x, y] of [
      [30, 0],
      [35, 25],
      [60, 30],
      [35, 35],
      [30, 60],
      [25, 35],
      [0, 30],
      [25, 25],
    ])
      c.lineTo(x, y);
    c.fill();
  });
  for (const color of ['#f05a5a', '#ffd133', '#149fd1', '#bd5de3']) {
    images[color] = paper(14, 28, c => {
      c.fillStyle = color;
      c.fillRect(0, 0, 14, 28);
    });
  }
}

export function particles(sprite, s) {
  for (const e of s.effects) {
    const t = (s.elapsed - e.start) / e.duration;
    if (e.kind === 'confetti') {
      const colors = ['#f05a5a', '#ffd133', '#149fd1', '#bd5de3'];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        sprite(
          colors[i % 4],
          e,
          Math.cos(a) * t * 130,
          -64 + Math.sin(a) * t * 125 - 240 * t + 310 * t * t,
          8,
          19,
          a + t * 9,
          1 - t * t,
        );
      }
    } else if (e.kind === 'bell' || e.kind === 'ring' || e.kind === 'stomp') {
      const size = t * (e.kind === 'bell' ? 1240 : 465);
      sprite(e.kind === 'stomp' ? 'danger' : 'pulse', e, 0, 0, size, size, 0, 1 - t);
    } else if (e.kind === 'heart' || e.kind === 'pot') {
      sprite(e.kind === 'heart' ? 'heart' : 'glint', e, 0, -145 - 105 * t, 74, 74, t, 1 - t);
    }
  }
}

// 只创建四块低分辨率的远景，街区近景独立上传。各段路的宽度与通行带一致。
function landscape(images) {
  // 从原画取花丛和灌木，沿路混铺，连接街区边缘。纹理在四块远景间共用。
  const shrubs = [[4, 410, 86], [3, 121, 68], [6, 78, 163], [4, 73, 74]].map(([area, x, y]) =>
    paper(112, 112, c => {
      const img = images['area' + area];
      const sx = img.width / 500, sy = img.height / 282;
      c.drawImage(img, (x - 14) * sx, (y - 14) * sy, 28 * sx, 28 * sy, 0, 0, 112, 112);
      c.globalCompositeOperation = 'destination-in';
      const edge = c.createRadialGradient(56, 56, 28, 56, 56, 56);
      edge.addColorStop(0, '#fff');
      edge.addColorStop(1, '#fff0');
      c.fillStyle = edge;
      c.fillRect(0, 0, 112, 112);
    }),
  );
  for (let i = 0; i < 4; i++)
    images['land' + i] = paper(width / 8, height / 8, c => {
      c.scale(0.25, 0.25);
      c.translate((-(i % 2) * width) / 2, (-Math.floor(i / 2) * height) / 2);
      c.fillStyle = c.createPattern(images.paving, 'repeat');
      c.fillRect(0, 0, width, height);
      c.fillStyle = '#80aa54da';
      c.fillRect(0, 0, width, height);
      let seed = 780;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < 7600; j++) {
        const x = width * rand(),
          y = height * rand(),
          r = 10 + 75 * rand();
        oval(c, x, y, r, 0.64 * r, j % 2 ? '#ccdf7770' : '#44774150');
      }
      // 远处只铺低矮的花草。路边房屋、果树和灯柱按屏幕竖直方向单独画。
      c.globalAlpha = 0.64;
      for (let j = 0; j < 36000; j++) {
        const x = width * rand(), y = height * rand(), size = 66 + 98 * rand();
        if (x + size < (i % 2) * width / 2 || x > (1 + i % 2) * width / 2) continue;
        if (i < 2 ? y > height / 2 : y + size < height / 2) continue;
        c.drawImage(shrubs[j % shrubs.length], x, y, size, size);
      }
      c.globalAlpha = 1;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      // 沿站台下方、海礁和灯塔外缘把海面接起来，避免海滩外又露出一截草地。
      if (i >= 2) {
        c.save();
        c.beginPath();
        coastline(c);
        c.fillStyle = '#138eaa';
        c.fill();
        c.lineWidth = 50;
        c.strokeStyle = '#f4db9c';
        c.stroke();
        c.clip();
        for (let j = 0; j < 12500; j++) {
          const x = 8000 + (j * 1573) % 11400, y = 9500 + (j * 797) % 3500;
          line(c, x, y, x + 41 + 26 * Math.sin(j), y - 12, j % 3 ? '#0653998c' : '#c8fcffb0', 6);
        }
        c.restore();
      }
      const roadStone = paper(240, 128, brush => {
        brush.fillStyle = '#af7451';
        brush.fillRect(0, 0, 240, 128);
        for (let y = 0; y < 128; y += 16)
          for (let x = y % 32 ? -15 : 0; x < 240; x += 30) {
            brush.fillStyle = ['#f5cf95', '#fee0ab', '#f6d8ae', '#ffda9b'][Math.floor(rand() * 4)];
            brush.beginPath();
            brush.roundRect(x, y, 28.3, 14.4, 4);
            brush.fill();
            line(brush, x + 4, y + 2, x + 24, y + 2, '#fff2cccc', 1.5);
          }
      });
      const paving = c.createPattern(roadStone, 'repeat');
      paving.setTransform(new DOMMatrix().rotate(-22).scale(1.05));
      for (const [border, color] of [
        [63, '#435828'],
        [51, '#99ba3e'],
        [35, '#6a443c'],
        [25, '#e0b18b'],
        [15, '#fff0b2'],
        [5, '#b77154'],
        [0, '#ffdb9a'],
        [-12, paving],
      ]) {
        c.strokeStyle = color;
        for (const { points, r } of roads) {
          c.beginPath();
          c.lineWidth = 2 * r + border;
          for (const p of points) c.lineTo(p.x, p.y);
          c.stroke();
        }
      }
      for (const { points, r } of roads) {
        for (let j = 1; j < points.length; j++) {
          const a = points[j - 1],
            b = points[j],
            n = distance(a, b);
          if (n < 1) continue;
          for (let k = 0; k < n; k += 3) {
            const u = k / n,
              x = a.x + (b.x - a.x) * u,
              y = a.y + (b.y - a.y) * u;
            const dx = (b.x - a.x) / n,
              dy = (b.y - a.y) / n;
            const d = (rand() - 0.5) * r * 1.8;
            oval(
              c,
              x + d * dy,
              y - d * dx,
              rand() * 13 + 3,
              rand() * 7 + 3,
              rand() < 0.5 ? '#bf753525' : '#ffffeb6e',
            );
          }
        }
      }
      // 嵌在路里的八瓣花砖用低对比度，避免与可踩的蓝踏板或可捡的星星混在一起。
      for (const { x, y, r } of medallions) {
        c.save();
        c.translate(x, y);
        c.strokeStyle = '#b8795085';
        c.lineWidth = 5;
        for (const size of [r, r - 9]) {
          oval(c, 0, 0, size, size, '#ecb46c3b');
          c.stroke();
        }
        for (let k = 0; k < 8; k++) {
          c.rotate(Math.PI / 4);
          oval(c, 0, r * 0.45, r * 0.11, r * 0.25, '#bd6c40a8');
        }
        oval(c, 0, 0, r * 0.15, r * 0.15, '#ffefb6');
        c.restore();
      }
    });
  for (let i = 0; i < 10; i++) {
    const img = images['area' + i];
    images['area' + i] = paper(img.width, img.height, c => {
      c.drawImage(img, 0, 0);
      separateBuildings(images, i, c, paper, shrubs);
      if (i === 2) {
        // 与涉水带用同一条折线，浅色水纹标出溪石下方可以走的部分。
        c.save();
        c.scale(img.width / 500, img.height / 282);
        c.lineCap = 'round';
        for (let j = 1; j < shallows.length; j++) {
          const [x, y] = shallows[j - 1], [u, v] = shallows[j];
          line(c, x, y, u, v, '#75e2eea6', 20);
          for (let k = 0; k < 3; k++) {
            const a = x + (u - x) * k / 3, b = y + (v - y) * k / 3 + (k % 2 ? 4 : -4);
            line(c, a - 3, b, a + 3, b - 1, '#effcffdc', 1.5);
          }
        }
        c.restore();
      }
      c.globalCompositeOperation = 'destination-in';
      for (const vertical of [true, false]) {
        const gradient = c.createLinearGradient(0, 0, vertical ? 0 : img.width, vertical ? img.height : 0);
        const edge = vertical ? 0.105 : 0.059;
        for (const [k, value] of [
          [0, 0],
          [edge, 1],
          [1 - edge, 1],
          [1, 0],
        ])
          gradient.addColorStop(k, 'rgba(0,0,0,' + value + ')');
        c.fillStyle = gradient;
        c.fillRect(0, 0, img.width, img.height);
      }
    });
  }
  [...districts, ['海湾礁石']].forEach(([name], i) => {
    images['sign' + i] = paper(324, 125, c => {
      c.lineCap = 'round';
      line(c, 162, 32, 162, 123, '#503533', 25);
      line(c, 162, 33, 162, 122, '#d88535', 14);
      c.beginPath();
      c.roundRect(5, 5, 314, 82, 18);
      c.fillStyle = '#fff1cb';
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = '#5b3927';
      c.stroke();
      c.font = 'bold 47px sans-serif';
      c.fillStyle = '#213f65';
      c.textAlign = 'center';
      c.fillText(name, 133, 62);
    });
  });
  images.fence = paper(340, 100, c => {
    for (const x of [18, 93, 168, 243, 318]) {
      line(c, x, 4, x, 98, '#492b37', 31);
      line(c, x, 7, x, 95, '#c17a3e', 21);
    }
    for (const y of [32, 72]) {
      line(c, 1, y, 339, y, '#572c2d', 26);
      line(c, 2, y, 338, y, '#f8b14f', 17);
      line(c, 2, y - 5, 338, y - 5, '#ffe295', 4);
    }
  });
  images.water = paper(320, 172, c => {
    c.fillStyle = '#147db0';
    c.fillRect(0, 0, 320, 172);
    for (let i = 0; i < 73; i++) {
      const x = (i * 133) % 320,
        y = (i * 71) % 172;
      line(c, x, y, x + 25, y - 4, i % 5 ? '#7aefedbb' : '#efffff', 4);
    }
  });
  images.night = paper(4, 4, c => {
    c.fillStyle = '#141548';
    c.fillRect(0, 0, 4, 4);
  });
  images.marker = ring('#01edfa', '#074f94a8');
  images.ready = ring('#ffd227', '#eee4aa7a');
  images.pad = paper(164, 110, c => {
    for (const [y, r, color] of [
      [60, 81, '#3f2b39'],
      [56, 77, '#b47932'],
      [49, 77, '#ffeb85'],
      [47, 67, '#133967'],
      [42, 62, '#24ade6'],
      [37, 54, '#57ddff'],
    ])
      oval(c, 82, y, r, r * 0.56, color);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.2 * i - 0.5),
        r = i % 2 ? 13 : 29;
      c.lineTo(82 + r * Math.cos(a), 37 + 0.8 * r * Math.sin(a));
    }
    c.fillStyle = '#fff9d6';
    c.fill();
  });
  images.shed = paper(680, 204, c => {
    c.fillStyle = '#553428';
    c.fillRect(0, 78, 662, 124);
    for (let x = 14; x < 652; x += 40) line(c, x, 82, x, 198, '#c07139', 33);
    c.fillStyle = '#36263b';
    c.beginPath();
    c.roundRect(510, 65, 139, 137, [70, 70, 0, 0]);
    c.fill();
    c.strokeStyle = '#fff0b4';
    c.lineWidth = 11;
    c.stroke();
    c.fillStyle = '#5e7095';
    c.fillRect(0, 0, 670, 104);
    for (let x = 14; x < 670; x += 38) line(c, x, 0, x + (x-320)/12, 104, '#aac4e4', 6);
    for (let y = 14; y < 103; y += 28) line(c, 0, y, 670, y, '#394268', 4);
    line(c, 0, 104, 672, 104, '#ffbe55', 10);
    for (let x = 28; x < 450; x += 116) {
      c.fillStyle = '#fddb70';
      c.fillRect(x, 120, 76, 47);
      c.lineWidth = 6;
      c.strokeStyle = '#673a23';
      c.strokeRect(x, 120, 76, 47);
      line(c, x + 38, 120, x + 38, 167, '#673a23', 6);
    }
  });
  images.crack = paper(150, 100, c => {
    for (const [color, w] of [
      ['#fff1c5', 13],
      ['#4c2d34', 6],
    ])
      for (const [x, y, a, b] of [
        [72, 4, 59, 30],
        [59, 30, 86, 45],
        [86, 45, 55, 71],
        [55, 71, 64, 96],
        [86, 45, 115, 32],
        [115, 32, 109, 19],
      ])
        line(c, x, y, a, b, color, w);
  });
  images.sand = paper(150, 72, c => {
    oval(c, 75, 36, 75, 36, '#f6d592');
    c.clip();
    for (let j = 0; j < 110; j++) {
      const x = (j * 67) % 150,
        y = (j * 41) % 72;
      line(c, x, y, x + 4, y - 2, j % 2 ? '#ffeac4' : '#e6b77d', 2);
    }
  });
  images.arrow = paper(80, 50, c => {
    c.lineCap = 'round';
    for (const [w, color] of [
      [19, '#065383'],
      [11, '#fff'],
    ]) {
      line(c, 14, 12, 40, 34, color, w);
      line(c, 40, 34, 66, 12, color, w);
    }
  });
}
export function signposts(sprite, s) {
  for (const a of signs) {
    if (distance(a, s.player) > 1500) continue;
    sprite('sign' + a.zone, a, 0, -45, 266, 102);
    sprite('arrow', a, 95, -59, 55, 35, a.angle - s.angle - Math.PI / 2);
  }
}
export function terrain(draw, upright, s, time, drawVerge) {
  const p = s.player,
    flags = passage(s);
  for (let i = 0; i < 4; i++)
    draw(
      'land' + i,
      width * (0.25 + 0.5 * (i % 2)),
      height * (0.25 + 0.5 * Math.floor(i / 2)),
      width / 2,
      height / 2,
    );
  centers.forEach(({ x, y }, i) => draw('area' + i, x, y, 2000, 1128));
  drawVerge();
  buildings(upright, s);
  draw('night', p.x, p.y, 7200, 7200, 0, 0.22 - 0.14 * Math.max(0, (s.elapsed - 282) / 18));
  if (eventNight(s, 6)) {
    for (let i = 0; i < 110; i++)
      draw(
        'glint',
        p.x + ((i * 181) % 2300) - 1150,
        p.y + ((i * 379 + time * 560) % 1550) - 775,
        4,
        31,
        0.22,
        0.5,
      );
  }
  const sprite = (id, a, w, h = w, angle = 0, alpha = 1) => draw(id, a.x, a.y, w, h, angle, alpha);
  // 此处不依赖视图缩放，石面和岸边每一次起跳都用物理落点。
  for (const line of stones)
    for (const a of line) {
      const r = line.length === 5 ? 66 : 166;

      if (distance(p, a) < 390) sprite('marker', a, r * 0.8, r * 0.51, 0, 0.76);
    }
  gates.forEach((g, i) => {
    if (flags & (1 << (2 + i))) {
      if (i === 4) {
        for (let k = -2; k <= 2; k++) sprite('sand', at(4, 141 + k * 5, 179 - k * 10), 147, 113, 0.42, 0.95);
      } else sprite('sand', g, g.w * 2, g.h * 2.45, 0, 0.86);
      sprite('glint', g, 34, 34, time);
    } else {
      if (i === 4) sprite('crack', g, 138, 109, 0.2);
      else sprite('fence', g, Math.max(g.w, g.h) * 2.12, 75, g.w < g.h ? Math.PI / 2 : 0);
    }
  });
  if (distance(spring, p) < 1700) sprite('bounce', spring, 176, s.springTime > 0.7 ? 61 : 100);
  if (s.traps[5].phase === 'active') {
    sprite('water', at(5, 175, 186), 309, 159);
    for (const dir of [-1, 1]) sprite('prop5', at(5, 175 + dir * 28, 178), -dir * 158, 175);
  }
  if (s.open[2])
    for (let i = 0; i < 8; i++) sprite('sand', at(2, 211 + i * 13, 158 + Math.min(i * 10, 42)), 123, 88, 0.34);
  if (inWind(at(0, 270, 153), s.elapsed, eventNight(s, 3)))
    for (let i = 0; i < 12; i++) {
      const a = (time * 130 + i * 21) % 197;
      sprite('glint', at(0, 160 + a, 211 - a * 0.48 + 6 * Math.cos(i)), 28, 10, -0.46);
    }
  for (const [i, q] of triggers.entries()) {
    if (distance(p, q) > 2250) continue;
    const t = s.traps[i],
      active = t.phase === 'active',
      warn = t.phase === 'warn',
      ready = t.phase === 'ready';
    const u = active ? 1 - t.timer / duration[i] : 0;
    if (i === 8) {
      sprite('prop8', q, 185, 124);
      if (active)
        for (let k = 0; k < 7; k++)
          sprite('prop2', at(i, 139 + k * 40, 274 - Math.min(1, u * 2) * 53), 196, 159);
    } else {
      const id = ['prop0', 'bell', 'wheel', 'prop3', 'pad', 'bridge', 'prop4', 'train'][i];
      sprite(warn ? 'danger' : 'ready', q, 143, 82, 0, ready || warn ? 1 : 0.42);
      upright(
        id,
        q,
        0,
        i === 4 ? -6 : -32,
        i === 4 ? 120 : 93,
        i === 4 ? 75 : 86,
        warn ? 0.14 * Math.sin(time * 19) : 0,
        ready || warn ? 1 : 0.42,
      );
      if (ready) upright('glint', q, 36, -74, 39, 39, time);
    }
    if (warn) {
      const remaining = t.timer / warning[i];
      const lit = (remaining > 0.55 && remaining < 0.95) || (remaining > 0.08 && remaining < 0.45);
      const lamp = i === 8 ? at(8, 275, 71) : q;
      sprite('pulse', lamp, lit ? 249 : 140, lit ? 237 : 110, 0, lit ? 0.95 : 0.4);
      if (lit) sprite('glint', lamp, 100);
      if (i === 5) sprite('danger', at(5, 174, 187), 323, 132);
      else if (i === 8)
        for (let j = 0; j < 15; j++) sprite('pulse', at(8, 138 + 17 * j, 239 + Math.cos(j) * 8), 60, 44);
      else
        for (let k = 0; k <= 16; k++)
          for (const a of movers(i, k / 16)) sprite('pulse', a, i === 7 ? 116 : 78, i === 7 ? 99 : 62);
    }
    if (active || i === 1 || i === 6) {
      const r = [209, 240, 251, 103, 90, 0, 135, 310, 0][i];
      if (i === 4) for (let j = 0; j < 14; j++) sprite('prop2', movers(i, j / 14)[0], 137, 103, -0.75, 0.83);
      else if (i !== 8)
        for (const a of movers(i, active ? u : i === 1 ? 0.5 : 0)) {
          if (i === 1 || i === 6) {
            upright('prop' + i, a, 0, -r * 0.25, r, r, i === 1 && active ? (u - 0.5) * 1.5 : 0, active ? 1 : 0.86);
            continue;
          }
          if (i === 7)
            for (let j = 1; j <= 2; j++) if (a.x - 265 * j > at(7, 132, 213).x) sprite('coach', { x: a.x - 265 * j, y: a.y - 48 }, 257, 149);
          sprite(
            'prop' + i,
            { x: a.x, y: a.y - r * 0.25 },
            r,
            i === 7 ? r * 0.62 : r,
            i === 0 ? -9 * u : 0,
            active ? 1 : 0.86,
          );
        }
    }
  }
  const shedScale = 1 - 0.4 * Math.abs(Math.sin(s.angle));
  upright('shed', at(7, 82, 201), 0, 0, 610 * shedScale, 204 * shedScale);
  if (!s.open[5]) upright('coach', at(5, 104, 250), 0, 0, 164, 94);
  extras.forEach((a, i) => {
    if (!s.extras[i]) sprite(i ? 'hay' : 'prop8', a, 126, 115);
  });
  for (const e of s.effects)
    if (e.kind === 'rock' || e.kind === 'crate') {
      const f = (s.elapsed - e.start) / e.duration;
      sprite(
        e.kind === 'rock' ? 'prop8' : 'hay',
        { x: e.x - 88 * f, y: e.y + 145 * f },
        170,
        143,
        -f * 3,
        1 - f * 0.65,
      );
    }
  if (s.cat) upright('cat', { x: p.x - 81 * p.dx, y: p.y - 74 * p.dy }, 0, -32, 66, 69);
  for (const w of s.warnings) {
    const r = 60 + 10 * Math.sin(time * 13);
    sprite('pulse', w, r, r * 0.64);
    upright('lamp', w, 0, -43, 38, 82, 0, 0.85);
  }
  for (const z of s.enemies) {
    if (!z.warningUntil) continue;
    if (z.kind === 'boss') sprite('danger', z, 2 * stompRadius);
    else for (let k = 1; k <= 7; k++) draw('danger', z.x + k * z.dx * 42, z.y + k * z.dy * 42, 24, 24);
  }
}
