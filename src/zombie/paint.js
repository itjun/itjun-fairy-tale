import { scenery, width, height, isWindy, isFlowing, streamY, shore, bridges, bell, spring } from './town.js';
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

// 静态彩笔底稿只画一次。叠色的边缘用短笔触打散，路口保持连续。
function landscape(paving) {
  return paper(width * 0.75, height * 0.75, c => {
    c.scale(0.75, 0.75);
    c.fillStyle = c.createPattern(paving, 'repeat');
    c.fillRect(0, 0, width, height);
    c.lineCap = 'round';
    let seed = 278;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const colors = [
      '#ffda63',
      '#c9b3f5',
      '#88d6d2',
      '#ade598',
      '#ffd599',
      '#ffb6ab',
      '#eda6d3',
      '#ffb476',
      '#ffdf91',
    ];
    for (let i = 0; i < 9; i++) {
      const x = (i % 3) * 1600,
        y = Math.floor(i / 3) * 1080;
      c.fillStyle = colors[i] + '73';
      c.fillRect(x, y, 1600, 1080);
      for (let j = 0; j < 6500; j++) {
        const a = x + random() * 1600 - 70,
          b = y + random() * 1080 + 25;
        line(c, a, b, a + random() * 96, b - random() * 56, colors[i] + '47', random() * 10 + 2);
      }
    }
    for (const x of [1600, 3200])
      for (let y = 0; y < height; y += 3) {
        const a = x + Math.cos(y / 100) * 49;
        line(c, a - random() * 152, y + 33, a + random() * 152, y - 25, '#fff0c23e', 14);
      }
    for (const y of [1080, 2160])
      for (let x = 0; x < width; x += 4) {
        const a = y + Math.sin(x / 117) * 35;
        line(c, x - 21, a + random() * 106, x + 44, a - random() * 106, '#fff1c842', 14);
      }
    // 河面、浅水槽和两座桥共用通行坐标。
    function water(x, y, w, h) {
      c.fillStyle = '#359ed3';
      c.fillRect(x, y, w, h);
      for (let i = 0; i < (w * h) / 410; i++) {
        const a = x + random() * w,
          b = y + random() * h;
        line(c, a, b, a + random() * 21, b - random() * 28, random() > 0.5 ? '#a5fffc99' : '#226bb79c', 6);
      }
    }
    water(3870, 440, 290, 1820);
    for (let x = 3240; x < 3870; x += 5) {
      c.fillStyle = '#a1806550';
      c.fillRect(x, streamY(x) - 54, 5, 108);
    }
    for (let y = 470; y < 2220; y += 21)
      for (const x of [3870, 4160]) {
        if (bridges.some(b => Math.abs(y - b) < 103)) continue;
        oval(c, x + random() * 15 - 7, y, 17, 13, random() > 0.5 ? '#836496' : '#ac93ab');
        oval(c, x, y - 5, 13, 6, '#eee0d0');
      }
    for (let x = 1620; x < 3100; x += 40) line(c, x, 2545, x, 2650, '#ba7e4d', 15);
    for (const y of [2560, 2630]) line(c, 1610, y, 3100, y, '#583f46', 9);
    for (const o of scenery) {
      for (let i = 0; i < 90; i++) {
        const x = o.x + (random() - 0.5) * o.size * 1.23,
          y = o.y + (random() - 0.5) * o.ry * 2;
        line(c, x, y, x + 18, y - 15, random() > 0.5 ? '#91ac516e' : '#d0cc4566', 6);
      }
    }
  });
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
  images.ground = landscape(images.paving);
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
  images.stream = paper(630, 210, c => {
    for (let x = 0; x < 630; x++) {
      const y = streamY(x + 3240) - 470;
      c.fillStyle = '#56c1d7';
      c.fillRect(x, y - 54, 1, 108);
      c.fillStyle = '#e3ffff';
      c.fillRect(x, y - 54, 1, 3);
      c.fillRect(x, y + 51, 1, 3);
    }
  });
  images.wave = paper(120, 35, c => {
    c.strokeStyle = '#f8ffff';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(3, 21);
    c.bezierCurveTo(42, -15, 55, 51, 117, 10);
    c.stroke();
  });
  images.sea = paper(600, 1080, c => {
    for (let y = 0; y < 1080; y++) {
      const x = (shore(2220 + y, 0) - 3760) * 0.45;
      c.fillStyle = '#47bfdf';
      c.fillRect(x, y, 600, 1);
      c.fillStyle = '#fffbd6';
      c.fillRect(x, y, 6, 1);
    }
    for (let i = 0; i < 1200; i++) {
      const y = (i * 67) % 1080,
        x = (shore(2220 + y, 0) - 3760) * 0.45 + 10 + ((i * 79) % 310);
      line(c, x, y, x + 27, y - 12, i % 2 ? '#298dda80' : '#b6ffff8c', 5);
    }
  });
  for (const color of ['#f05a5a', '#ffd133', '#149fd1', '#bd5de3']) {
    images[color] = paper(14, 28, c => {
      c.fillStyle = color;
      c.fillRect(0, 0, 14, 28);
    });
  }
}

export function terrain(draw, s, time) {
  draw('ground', width / 2, height / 2, width, height);
  draw('sea', 3760 + 600 / 0.9 + shore(2400, s.elapsed) - shore(2400, 0), 2760, 600 / 0.45, 1080);
  for (let i = 0; i < 24; i++)
    draw('wave', 3980 + 70 * Math.sin(i * 2), 500 + ((i * 73 + time * 92) % 1700), 83, 16, 0, 0.62);
  if (isFlowing(s.elapsed)) draw('stream', 3555, 575, 630, 210);
  if (isFlowing(s.elapsed))
    for (let i = 0; i < 10; i++) {
      const x = 3240 + ((i * 73 + 640 - ((time * 115) % 640)) % 640);
      draw('wave', x, streamY(x) + 21 * Math.sin(i), 63, 14);
    }
  for (const y of bridges) draw('bridge', 4015, y - 10, 378, 226);
  if (isWindy(s.elapsed))
    for (let i = 0; i < 11; i++) {
      const x = 420 + ((time * 235 + i * 97) % 1020);
      draw('wave', x, 600 + 85 * Math.sin(i * 7), 119, 25, 0, 0.88);
    }
  for (let i = 0; i < 6; i++) draw('glint', 2420, 2440 + i * 62, 29, 29);
  const p = s.player;
  if (Math.hypot(p.x - spring.x, p.y - spring.y) < 430 || p.leap) {
    const path = p.leap ? p : spring;
    for (let i = 1; i <= 9; i++) {
      const d = (i * 650 * (p.leap || 0.55)) / 9;
      draw('glint', path.x + p.dx * d, path.y + p.dy * d, i === 9 ? 41 : 16, i === 9 ? 41 : 16);
    }
  }
  draw('bell', bell.x, bell.y - 8, 135, 115, 0, s.bellTime ? 0.44 : 1);
  draw('bounce', spring.x, spring.y, 202, 135 - (s.springTime > 0.9 ? 30 : 0));
  if (!s.bellTime) draw('glint', bell.x + 49, bell.y - 37, 33, 33, time);
  for (const w of s.warnings) {
    const r = 58 + 10 * Math.sin(time * 13);
    draw('pulse', w.x, w.y, r, r * 0.64);
    draw('lamp', w.x, w.y - 43, 38, 82, 0, 0.75);
  }
  for (const z of s.enemies) {
    if (!z.warningUntil) continue;
    if (z.kind === 'boss') draw('danger', z.x, z.y, 2 * stompRadius, 2 * stompRadius);
    else for (let k = 1; k <= 7; k++) draw('danger', z.x + k * z.dx * 42, z.y + k * z.dy * 42, 24, 24);
  }
}

export function particles(draw, s) {
  for (const e of s.effects) {
    const t = (s.elapsed - e.start) / e.duration;
    if (e.kind === 'confetti') {
      const colors = ['#f05a5a', '#ffd133', '#149fd1', '#bd5de3'];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        draw(
          colors[i % 4],
          e.x + Math.cos(a) * t * 130,
          e.y - 64 + Math.sin(a) * t * 125 - 240 * t + 310 * t * t,
          8,
          19,
          a + t * 9,
          1 - t * t,
        );
      }
    } else if (e.kind === 'bell' || e.kind === 'ring' || e.kind === 'stomp') {
      const size = t * (e.kind === 'bell' ? 1240 : 465);
      draw(e.kind === 'stomp' ? 'danger' : 'pulse', e.x, e.y, size, size, 0, 1 - t);
    } else if (e.kind === 'heart' || e.kind === 'pot') {
      draw(e.kind === 'heart' ? 'heart' : 'glint', e.x, e.y - 145 - 105 * t, 74, 74, t, 1 - t);
    }
  }
}
