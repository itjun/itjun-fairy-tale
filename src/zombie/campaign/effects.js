import { inSkillRange, skillRange } from './battle.js';
import { turn } from './gait.js';

// 地面用和 dist 相同的 3/4 透视，冰柱、飞行武器和星光保持正立。
const floor = (r, a) => [r * Math.cos(a), r * Math.sin(a) * 0.75];
const palettes = {
  dad: ['#135aaf', '#36cfff', '#dbffff'],
  mom: ['#b1381b', '#ff9416', '#fff6a1'],
  sister: ['#ac216e', '#ff63ab', '#fff4ae'],
  little: ['#4c2897', '#a488ff', '#fff3ab'],
};

export function skillArt(c, { stamp, oval, stroke, reduced }) {
  function polygon(points, fill, edge, width = 0.55) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = width;
      c.stroke();
    }
  }

  function glint(x, y, size, light) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    polygon(
      [
        [0, -1.4],
        [0.26, -0.24],
        [1, 0],
        [0.26, 0.24],
        [0, 1.4],
        [-0.26, 0.24],
        [-1, 0],
        [-0.26, -0.24],
      ],
      '#fffefa',
      light,
      0.16,
    );
    c.restore();
  }

  function arc(r, start, length, ink, width) {
    c.beginPath();
    c.ellipse(0, 0, r, r * 0.75, 0, start, start + length);
    c.lineWidth = width;
    c.strokeStyle = ink;
    c.stroke();
  }

  function preview(s) {
    const area = skillRange(s);
    const { x, y, r } = area;
    c.save();
    c.translate(x, y);
    oval(0, 0, r, r * 0.75, '#23e6e736', '#113952', 2.1);
    arc(r, 0, turn, '#85fffb', 1.1);
    c.setLineDash([3, 2]);
    c.lineDashOffset = reduced ? 0 : -s.time * 8;
    arc(r - 3.2, 0, turn, '#fffde0', 0.85);
    c.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      const angle = (i * turn) / 8;
      polygon(
        [floor(r + 2, angle - 0.043), floor(r - 5, angle), floor(r + 2, angle + 0.043)],
        '#ffe67b',
        '#153d58',
        0.78,
      );
    }
    for (const z of s.monsters) {
      if (!inSkillRange(area, z)) continue;
      const size = z.boss ? 15 : 8;
      oval(z.x - x, z.y - y, size, size * 0.53, '#fff05a88', '#144156', 1.9);
      oval(z.x - x, z.y - y, size, size * 0.53, 'transparent', '#fff37a', 1);
    }
    c.restore();
  }

  function ice(r, t, beat) {
    const rise = Math.min(1, t * 3);
    for (let j = 0; j < 6; j++) {
      const a = (j * turn) / 6 + Math.PI / 6;
      const tip = floor(r * 0.79, a);
      stroke([[0, 0], tip], '#3c95db9c', 4.4);
      stroke([[0, 0], tip], '#eaffff', 1.6);
      for (const sign of [-1, 1]) {
        for (const k of [0.31, 0.53]) {
          const twig = [floor(r * k, a), floor(r * (k + 0.21), a + sign * 0.29)];
          stroke(twig, '#38aff5', 2.9);
          stroke(twig, '#f3ffff', 1.25);
        }
      }
      stamp('armsdad', tip[0], tip[1] + 7, 15 + beat * 3, 1, t * 0.9);
      const [x, y] = floor(r * 0.89, a + turn / 12);
      for (const side of [-1, 1, 0]) {
        const h = (side ? 10 : 21) * rise + 5 * beat;
        const base = x + side * 5;
        const point = [base + side * 4, y - h];
        polygon([[base - 3, y - 2], point, [base + 3, y - 3], [base, y + 1]], '#79eaff', '#2779b4', 0.7);
        polygon([[base - 2.6, y - 2], point, [base, y - 5]], '#faffff');
      }
    }
  }

  function fire(r, t, beat) {
    // 花瓣从内圈卷向外圈，外沿的火苗跟着下一次灼烧长高。
    for (let layer = 0; layer < 2; layer++) {
      for (let j = 0; j < 9; j++) {
        const a = ((j + layer * 0.5) * turn) / 9 + 0.13 * Math.sin(t * 1.6 + layer);
        const size = r * (layer ? 0.55 : 0.86) * (0.94 + 0.06 * Math.sin(j * 2 + t * 4));
        c.beginPath();
        c.moveTo(...floor(size * 0.23, a));
        c.bezierCurveTo(
          ...floor(size * 0.64, a - 0.58),
          ...floor(size * 0.78, a - 0.1),
          ...floor(size, a + 0.16),
        );
        c.bezierCurveTo(
          ...floor(size * 0.82, a + 0.27),
          ...floor(size * 0.52, a + 0.49),
          ...floor(size * 0.23, a),
        );
        c.fillStyle = layer ? '#ffac2b66' : '#ff5a1a52';
        c.fill();
        c.strokeStyle = '#ff7b18';
        c.lineWidth = 2;
        c.stroke();
        c.strokeStyle = '#fff6a9';
        c.lineWidth = 0.8;
        c.stroke();
        if (!layer) {
          const [x, y] = floor(size, a + 0.15);
          stamp('armsmom', x, y + 4, 16 + 4 * Math.sin(t * 7 + j) + beat * 7, 1, 0.19 * Math.sin(j + t * 5));
        }
      }
    }
  }

  function wind(r, t, beat) {
    // 两层反向的刀光，尾端渐细。飞来骨始终贴着弧线前端。
    for (let layer = 0; layer < 2; layer++) {
      const sign = layer ? -1 : 1;
      for (let j = 0; j < (layer ? 3 : 5); j++) {
        const a = (j * turn) / (layer ? 3 : 5) + t * sign * (layer ? 3.9 : 3.1);
        const path = [];
        for (let k = 0; k <= 20; k++) {
          const u = k / 20;
          const b = a - (1 - u) * sign * 1.22;
          const d = r * (layer ? 0.54 : 0.86) * (0.63 + 0.37 * u);
          path.push(floor(d, b));
        }
        stroke(path, layer ? '#ff9d60a8' : '#fe5fa9a8', 4.5 + beat);
        stroke(path.slice(5), '#fff6b9', 2.2);
        stroke(path.slice(11), '#ffffff', 1);
        const [x, y] = path.at(-1);
        if (layer) glint(x, y, 3 + beat, '#ff78ac');
        else stamp('armssister', x, y + 5, 13, 1, a * 2);
      }
    }
  }

  function moon(r, t, beat) {
    for (let j = 0; j < 3; j++) {
      const a = t * 0.82 + (j * turn) / 3 - Math.PI / 2;
      const d = r * (0.64 - 0.15 * beat);
      const [x, y] = floor(d, a);
      arc(d, a - 1.8, 1.8, '#8555ed88', 5);
      arc(d, a - 1.55, 1.55, '#fff3a3', 1.2);
      for (let k = 1; k <= 4; k++) glint(...floor(d, a - k * 0.36), 3 - k * 0.4, '#b398ff');
      const h = 38 + 12 * Math.cos(a);
      polygon(
        [
          [x - 13, y - h],
          [x + 13, y - h],
          [x + 5, y],
          [x - 5, y],
        ],
        '#fff6cd47',
      );
      stroke(
        [
          [x + 3, y - h],
          [x, y],
        ],
        '#fff4bcba',
        1.25,
      );
      oval(x, y, 10, 4.8, '#fff8c993', '#fff7ac', 0.85);
      stamp('armslittle', x, y + 4, 21 + beat * 7, 1, a * 0.4);
      glint(x - 6, y - h, 2.8, '#8d63ef');
    }
  }

  const paint = { dad: ice, mom: fire, sister: wind, little: moon };
  function zone(s, a) {
    if (a.age < 0) return;
    const { r } = a;
    const [dark, color, light] = palettes[s.id];
    const t = reduced ? 0.6 : a.age;
    const wave = reduced ? 1 : Math.min(1, (t % (a.interval || a.duration)) / 0.67);
    const beat = 1 - wave;
    c.save();
    c.translate(a.x, a.y);
    c.globalAlpha = Math.min(1, (a.duration - a.age) / 0.4);
    oval(0, 0, r, r * 0.75, dark + '40', dark, 2.3);
    arc(r, 0, turn, color, 1.25);
    arc(r - 4, -Math.PI / 2, turn * (1 - a.age / a.duration), light, 1.7);
    if (beat > 0) {
      arc(r * wave, 0, turn, color + '88', 6 * beat);
      arc(r * wave, 0, turn, '#fffdfa', 1.8 * beat);
    }
    paint[s.id](r, t, beat);
    for (let j = 0; j < 32; j++) {
      const u = (t * 0.72 + j * 0.137) % 1;
      const angle = j * 2.4 + (s.id === 'sister' ? t * 1.9 : 0);
      const [x, y] = floor(r * (0.32 + 0.62 * ((j * 0.618) % 1)), angle);
      const dy = s.id === 'dad' ? u - 1 : -u;
      glint(x + 2 * Math.sin(angle + t * 2), y + dy * 19, 0.4 + Math.sin(u * Math.PI) * 2.4, color);
    }
    c.restore();
  }
  return { preview, zone };
}
