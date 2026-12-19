// 原画接缝和连路。只负责画：边缘蒙版、用各世界选定的一块原画铺空白、每条连路单独一张透明贴图。
import { BOARD_H, BOARD_W } from '../../shared/courses/painted-ground.js';

export const CHUNK = 220;
export const BLEED = 6;

const MASK_SCALE = 1;
const FADE_NEAR = 32;
const FADE_FAR = 55;
const PATH_FADE = 10;
const TILE = 1.35;
const SEAM = 0.22;

// 空白处只用这一处人工选定的纹理，坐标相对 400×225 原画：[场景 1..12, u, v, 宽, 高]
const FIELD = {
  forest: [1, 124, 48, 124, 88],
  cave: [5, 125, 22, 104, 110],
  snow: [6, 178, 24, 111, 176],
  sky: [2, 7, 12, 148, 170],
  mushroom: [2, 118, 3, 150, 86],
  castle: [3, 144, 1, 102, 74],
};

const BRIDGE = {
  forest: {
    deck: ['#e2a25a', '#c9843c', '#f0b56a'], gap: '#4e3018', under: '#7a4e28',
    rope: '#f6e6b8', ink: '#2a180c', post: '#6b4424', hi: '#ffe7c2',
  },
  cave: {
    deck: ['#b18452', '#8d6840', '#c49864'], gap: '#241c14', under: '#5a4030',
    rope: '#ead8b8', ink: '#140e0a', post: '#6a5040', hi: '#f0d8b8',
  },
  mushroom: {
    deck: ['#f0b06a', '#e09058', '#ffc888'], gap: '#6a3038', under: '#b06848',
    rope: '#ffe6b4', ink: '#5a2840', post: '#c07850', hi: '#fff0d0',
  },
  snow: {
    deck: ['#f7fbff', '#dcefff', '#ffffff'], gap: '#6eadd4', under: '#4e86b8',
    rope: '#ffffff', ink: '#245880', post: '#d4ecfa', hi: '#ffffff',
  },
  sky: {
    deck: ['#fffdf8', '#ffe6b0', '#e7f6ff'], gap: '#e8c078', under: '#d8a858',
    rope: '#fffef8', ink: '#c08028', post: '#f0d090', hi: '#ffffff',
  },
  castle: {
    deck: ['#ffd0ea', '#e4c0ff', '#ffe7a4'], gap: '#b85090', under: '#e0b040',
    rope: '#fff6c4', ink: '#803060', post: '#ffe08a', hi: '#fff8e8',
  },
};

function bridgeOf(theme) {
  return BRIDGE[theme] || BRIDGE.forest;
}

export function hash2(x, y) {
  let n = Math.imul((Math.floor(x) * 374761393) ^ (Math.floor(y) * 668265263), 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return n / 4294967296;
}

function fadeNoise(u, v) {
  const x = u * 0.041;
  const y = v * 0.041;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = hash2(x0, y0);
  const n10 = hash2(x0 + 1, y0);
  const n01 = hash2(x0, y0 + 1);
  const n11 = hash2(x0 + 1, y0 + 1);
  const a = n00 * (1 - sx) + n10 * sx;
  const b = n01 * (1 - sx) + n11 * sx;
  return a * (1 - sy) + b * sy;
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function coverColor(image, sx, sy, sw, sh) {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, sx, sy, Math.max(1, sw), Math.max(1, sh), 0, 0, 1, 1);
  const p = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${p[0]}, ${p[1]}, ${p[2]})`;
}

function makeCrop(image, u, v, bw, bh) {
  const ix = image.width / BOARD_W;
  const iy = image.height / BOARD_H;
  const sx = u * ix;
  const sy = v * iy;
  const sw = bw * ix;
  const sh = bh * iy;
  return {
    image, sx, sy, sw, sh, boardW: bw, boardH: bh,
    cover: coverColor(image, sx, sy, sw, sh),
  };
}

export function sampleWorld(images, id) {
  const pick = FIELD[id];
  if (!pick) return null;
  const [scene, u, v, bw, bh] = pick;
  const image = images[scene - 1];
  if (!image?.width) return null;
  return { base: makeCrop(image, u, v, bw, bh) };
}

function seamGradient(ctx, horizontal, span) {
  const g = horizontal
    ? ctx.createLinearGradient(0, 0, span, 0)
    : ctx.createLinearGradient(0, 0, 0, span);
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    g.addColorStop(SEAM * u, `rgba(0,0,0,${smooth(u)})`);
  }
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    g.addColorStop(1 - SEAM + SEAM * u, `rgba(0,0,0,${smooth(1 - u)})`);
  }
  return g;
}

function featherStamp(crop, scale) {
  const tw = crop.boardW * TILE;
  const th = crop.boardH * TILE;
  const w = Math.max(2, Math.ceil(tw * scale));
  const h = Math.max(2, Math.ceil(th * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(crop.image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = seamGradient(ctx, true, w);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = seamGradient(ctx, false, h);
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

function paintField(ctx, crop, u0, v0, span) {
  const tw = crop.boardW * TILE;
  const th = crop.boardH * TILE;
  if (!(tw > 8) || !(th > 8)) return;
  ctx.fillStyle = crop.cover;
  ctx.fillRect(u0, v0, span, span);
  const scale = typeof ctx.getTransform === 'function' ? (ctx.getTransform().a || 3) : 3;
  if (!crop.stamp || crop.stampScale !== scale) {
    crop.stamp = featherStamp(crop, scale);
    crop.stampScale = scale;
  }
  const stepX = tw * (1 - SEAM);
  const stepY = th * (1 - SEAM);
  const k0 = Math.floor((u0 - tw) / stepX) - 2;
  const k1 = Math.floor((u0 + span + tw) / stepX) + 2;
  const j0 = Math.floor((v0 - th) / stepY) - 2;
  const j1 = Math.floor((v0 + span + th) / stepY) + 2;
  for (let j = j0; j <= j1; j++) {
    const brick = (((j % 2) + 2) % 2) * stepX * 0.5;
    for (let k = k0; k <= k1; k++) {
      const jx = (hash2(k, j) - 0.5) * stepX * 0.16;
      const jy = (hash2(j, k) - 0.5) * stepY * 0.12;
      ctx.drawImage(crop.stamp, k * stepX + brick + jx, j * stepY + jy, tw, th);
    }
  }
}

function darkenField(ctx, u0, v0, span) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgb(198, 194, 186)';
  ctx.fillRect(u0, v0, span, span);
  ctx.restore();
}

export function drawChunk(u0, v0, scenery) {
  const span = CHUNK + BLEED;
  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(span * scale);
  canvas.height = Math.ceil(span * scale);
  const ctx = canvas.getContext('2d');
  if (!scenery?.base) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(scale, 0, 0, scale, -u0 * scale, -v0 * scale);
  ctx.beginPath();
  ctx.rect(u0, v0, span, span);
  ctx.clip();
  paintField(ctx, scenery.base, u0, v0, span);
  darkenField(ctx, u0, v0, span);
  return canvas;
}

function stampProtect(grid, w, h, scale, u, v, radius) {
  const rad = radius;
  const x0 = Math.max(0, Math.floor((u - rad) * scale));
  const x1 = Math.min(w - 1, Math.ceil((u + rad) * scale));
  const y0 = Math.max(0, Math.floor((v - rad) * scale));
  const y1 = Math.min(h - 1, Math.ceil((v + rad) * scale));
  const r2 = rad * rad;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const du = (x + 0.5) / scale - u;
      const dv = (y + 0.5) / scale - v;
      const d2 = du * du + dv * dv;
      if (d2 >= r2) continue;
      const p = 1 - Math.sqrt(d2) / rad;
      const i = y * w + x;
      if (p > grid[i]) grid[i] = p;
    }
  }
}

function protectGrid(lines, ports, w, h, scale) {
  const grid = new Float32Array(w * h);
  const stamps = [];
  for (const line of lines || []) {
    if (!line?.length) continue;
    const pts = line.length === 1 ? [line[0], line[0]] : line;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        stamps.push({
          u: a[0] + (b[0] - a[0]) * t,
          v: a[1] + (b[1] - a[1]) * t,
          r: (a[2] || 12) + ((b[2] || 12) - (a[2] || 12)) * t + 30,
        });
      }
    }
  }
  for (const port of ports || []) stamps.push({ u: port.u, v: port.v, r: (port.r || 12) + 30 });
  for (const stamp of stamps) stampProtect(grid, w, h, scale, stamp.u, stamp.v, stamp.r);
  return grid;
}

export function paintMask(lines, ports, isStart = false) {
  const scale = MASK_SCALE;
  const w = BOARD_W * scale;
  const h = BOARD_H * scale;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.createImageData(w, h);
  const data = image.data;
  const protect = protectGrid(lines, ports, w, h, scale);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / scale;
      const v = (y + 0.5) / scale;
      const edge = Math.min(u, BOARD_W - u, v, BOARD_H - v);
      const n = fadeNoise(u, v) * 0.72 + fadeNoise(u * 2.05 + 19, v * 2.05 - 7) * 0.28;
      const fadeW = FADE_NEAR + n * (FADE_FAR - FADE_NEAR);
      let t = smooth(edge / fadeW);
      const grain = fadeNoise(u * 0.17 + 3, v * 0.17) - 0.5;
      t = Math.max(0, Math.min(1, t + grain * 0.06));
      // 起点左边没有接路，保留完整原画。右边仍与下一段自然衔接。
      const guard = Math.max(protect[y * w + x], isStart ? 1 - smooth((u - 165) / 135) : 0);
      t += (1 - t) * guard;
      const g = Math.round(Math.max(0, Math.min(1, t)) * 255);
      const i = (y * w + x) * 4;
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  const r0 = p1[2] ?? 12;
  const r1 = p2[2] ?? 12;
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), r0 + (r1 - r0) * t];
}

function smoothPath(points) {
  if (!points || points.length < 2) return [];
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 4));
    for (let s = 0; s < steps; s++) out.push(catmull(p0, p1, p2, p3, s / steps));
  }
  out.push(points[points.length - 1].slice());
  out[0] = points[0].slice();
  out[out.length - 1] = points[points.length - 1].slice();
  return out;
}

function endFade(distance, total) {
  const edge = Math.min(distance, total - distance);
  return smooth(edge / PATH_FADE);
}

function buildSpine(points) {
  const raw = smoothPath(points);
  if (raw.length < 2) return null;
  let travelled = 0;
  const spine = raw.map((p, i) => {
    if (i > 0) travelled += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]);
    return { x: p[0], y: p[1], r: Math.max(7, p[2] || 12), d: travelled };
  });
  const total = spine[spine.length - 1].d;
  if (total < 4) return null;
  for (let i = 0; i < spine.length; i++) {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(spine.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    spine[i].dx = dx;
    spine[i].dy = dy;
    spine[i].nx = -dy;
    spine[i].ny = dx;
  }
  return { spine, total };
}

function sidePoint(p, sign, extra = 0) {
  const w = p.r + extra;
  return [p.x + p.nx * w * sign, p.y + p.ny * w * sign];
}

function quad(ctx, a, b, c, d) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.closePath();
  ctx.fill();
}

function drawBridge(ctx, spine, total, look) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < spine.length - 1; i++) {
    const p = spine[i];
    const q = spine[i + 1];
    const fade = endFade((p.d + q.d) * 0.5, total);
    if (fade <= 0.01) continue;
    ctx.globalAlpha = fade * 0.38;
    ctx.fillStyle = 'rgba(20, 16, 12, 0.9)';
    const shift = (pt, sign) => {
      const s = sidePoint(pt, sign, 3.2);
      return [s[0] + 2.4, s[1] + 5.6];
    };
    quad(ctx, shift(p, -1), shift(q, -1), shift(q, 1), shift(p, 1));
  }
  for (let i = 0; i < spine.length - 1; i++) {
    const p = spine[i];
    const q = spine[i + 1];
    const fade = endFade((p.d + q.d) * 0.5, total);
    if (fade <= 0.01) continue;
    ctx.globalAlpha = fade * 0.95;
    ctx.fillStyle = look.under;
    const shift = (pt, sign) => {
      const s = sidePoint(pt, sign, 2.1);
      return [s[0] + 1.1, s[1] + 3.4];
    };
    quad(ctx, shift(p, -1), shift(q, -1), shift(q, 1), shift(p, 1));
  }
  for (let i = 0; i < spine.length - 1; i++) {
    const p = spine[i];
    const q = spine[i + 1];
    const fade = endFade((p.d + q.d) * 0.5, total);
    if (fade <= 0.01) continue;
    const mid = (p.d + q.d) * 0.5;
    const phase = mid % 8.6;
    const gap = phase > 7.15;
    ctx.globalAlpha = fade;
    ctx.fillStyle = gap ? look.gap : look.deck[Math.floor(mid / 8.6) % look.deck.length];
    quad(ctx, sidePoint(p, -1), sidePoint(q, -1), sidePoint(q, 1), sidePoint(p, 1));
    if (!gap) {
      ctx.globalAlpha = fade * 0.22;
      ctx.strokeStyle = look.ink;
      ctx.lineWidth = 0.7;
      const dirx = q.x - p.x;
      const diry = q.y - p.y;
      const len = Math.hypot(dirx, diry) || 1;
      const tx = dirx / len;
      const ty = diry / len;
      const gx = (p.x + q.x) / 2;
      const gy = (p.y + q.y) / 2;
      for (let k = -1; k <= 1; k++) {
        const ox = p.nx * k * p.r * 0.32;
        const oy = p.ny * k * p.r * 0.32;
        ctx.beginPath();
        ctx.moveTo(gx + ox - tx * 1.5, gy + oy - ty * 1.5);
        ctx.lineTo(gx + ox + tx * 1.5, gy + oy + ty * 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = fade * 0.5;
      ctx.strokeStyle = look.hi;
      ctx.lineWidth = 1.2;
      const up = p.ny > 0 ? -1 : 1;
      const ha = sidePoint(p, up, -p.r * 0.5);
      const hb = sidePoint(q, up, -q.r * 0.5);
      ctx.beginPath();
      ctx.moveTo(ha[0], ha[1]);
      ctx.lineTo(hb[0], hb[1]);
      ctx.stroke();
    }
  }
  for (let i = 0; i < spine.length - 1; i++) {
    const p = spine[i];
    const q = spine[i + 1];
    const fade = endFade((p.d + q.d) * 0.5, total);
    if (fade <= 0.02) continue;
    for (const sign of [-1, 1]) {
      const waveP = Math.sin(p.d * 0.62) * 0.7;
      const waveQ = Math.sin(q.d * 0.62) * 0.7;
      const a = sidePoint(p, sign, 1.3 + waveP);
      const b = sidePoint(q, sign, 1.3 + waveQ);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = look.ink;
      ctx.lineWidth = 3.3;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.strokeStyle = look.rope;
      ctx.lineWidth = 1.55;
      ctx.stroke();
    }
  }
  for (let i = 1; i < spine.length - 1; i++) {
    const p = spine[i];
    if (p.d < PATH_FADE + 4 || total - p.d < PATH_FADE + 4) continue;
    if (Math.floor(p.d / 24) === Math.floor(spine[i - 1].d / 24)) continue;
    const fade = endFade(p.d, total);
    for (const sign of [-1, 1]) {
      const a = sidePoint(p, sign, 0.4);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = look.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[0] + 1.1, a[1] + 7.2);
      ctx.stroke();
      ctx.strokeStyle = look.post;
      ctx.lineWidth = 2.15;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function paintRoute(path, theme) {
  const built = buildSpine(path?.points);
  if (!built) return null;
  const { spine, total } = built;
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;
  for (const p of spine) {
    const reach = p.r + 8;
    minU = Math.min(minU, p.x - reach);
    maxU = Math.max(maxU, p.x + reach + 4);
    minV = Math.min(minV, p.y - reach);
    maxV = Math.max(maxV, p.y + reach + 14);
  }
  const boardW = Math.max(4, maxU - minU);
  const boardH = Math.max(4, maxV - minV);
  let scale = 4;
  if (boardW * scale > 2048) scale = Math.max(2, 2048 / boardW);
  if (boardH * scale > 2048) scale = Math.min(scale, Math.max(2, 2048 / boardH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.ceil(boardW * scale));
  canvas.height = Math.max(2, Math.ceil(boardH * scale));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, -minU * scale, -minV * scale);
  drawBridge(ctx, spine, total, bridgeOf(theme));
  return {
    canvas,
    u: (minU + maxU) / 2,
    v: (minV + maxV) / 2,
    boardW,
    boardH,
  };
}
