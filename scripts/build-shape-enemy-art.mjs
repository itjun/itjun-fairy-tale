// 跳台冒险的几何图形小怪：按女儿新画的磁力板草图生成彩笔图形。
// 输出：public/assets/monster-<id>.webp（小怪本体，带笑脸）与 shot-<id>.webp（它发出的同形弹丸）。
// 颜色取自两张照片里的主要笔迹；线条带一点手绘抖动，并用豆点高光模仿磁力板上的彩豆。
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'assets');
const SIZE = 640, CENTER = SIZE / 2, RADIUS = 178;
const INK = '#3a2f3d';
const CREAM = '#fff9ee';

// 每种图形：颜色（照片里的笔迹色加深一点，保证远看清楚）与轮廓函数（归一化到最大半径 1）。
export const SHAPES = Object.freeze({
  round: { name: '圆圆怪', color: '#3f7fa0', outline: t => [Math.cos(t), Math.sin(t)] },
  oval: { name: '扁扁怪', color: '#b8607f', outline: t => [Math.cos(t), 0.66 * Math.sin(t)] },
  box: { name: '方方怪', color: '#cf8c52', outline: t => superellipse(t, 7) },
  tri: { name: '尖尖怪', color: '#4f9c74', outline: t => polygon(t, [[0, -1], [0.92, 0.62], [-0.92, 0.62]]) },
  heart: { name: '爱心怪', color: '#e0587c', outline: t => heart(t) },
  cloud: { name: '云团怪', color: '#6f9fc0', outline: t => rayHit(t, cloudInside) },
  house: { name: '房子怪', color: '#7a6fb0', outline: t => polygon(t, [[-0.62, -0.7], [0.62, -0.7], [1, 0.75], [-1, 0.75]]) },
});

function superellipse(t, n) {
  const c = Math.cos(t), s = Math.sin(t);
  return [Math.sign(c) * Math.abs(c) ** (2 / n), Math.sign(s) * Math.abs(s) ** (2 / n)];
}

// 云朵：三个圆包加一条平底，底边是平的，顶上三个鼓包。
function cloudInside(x, y) {
  const inCircle = (cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  return inCircle(-0.56, 0.06, 0.3) || inCircle(-0.2, -0.16, 0.36) || inCircle(0.2, -0.16, 0.36) || inCircle(0.56, 0.06, 0.3)
    || (Math.abs(x) <= 0.56 && y >= -0.2 && y <= 0.42) || (Math.abs(x) <= 0.86 && y >= 0.06 && y <= 0.42);
}

// 沿射线找到形状边界，适用于只能判断“是否在里面”的形状。
function rayHit(t, inside) {
  const dx = Math.cos(t), dy = Math.sin(t);
  let lo = 0, hi = 1.5;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inside(dx * mid, dy * mid)) lo = mid; else hi = mid;
  }
  return [dx * lo, dy * lo];
}

// 多边形：按周长比例在各条边上取点，后面的平滑曲线会把角磨圆。
function polygon(t, corners) {
  const u = ((t / (Math.PI * 2)) % 1 + 1) % 1 * corners.length;
  const i = Math.floor(u), f = u - i;
  const a = corners[i % corners.length], b = corners[(i + 1) % corners.length];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

function heart(t) {
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x / 16, -(y + 6) / 16];
}

// 取轮廓点，抖动后归一化到 |x|,|y| 最大为 1，使每只小怪占画面相同的份额。
export function outlinePoints(shape, count = 56, seed = 1) {
  const raw = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const [x, y] = shape.outline(t);
    const wobble = 1 + 0.018 * Math.sin(i * 2.3 + seed) + 0.012 * Math.sin(i * 5.1 + seed * 2);
    raw.push([x * wobble, y * wobble]);
  }
  const m = Math.max(...raw.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]));
  return raw.map(([x, y]) => [x / m, y / m]);
}

// Catmull-Rom 闭合曲线转三次贝塞尔，线条在角上自然圆润。
export function closedPath(points) {
  const n = points.length;
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d} Z`;
}

const toCanvas = ([x, y]) => [CENTER + x * RADIUS, CENTER + y * RADIUS];

// 小怪本体：奶油底、彩笔粗线、豆点高光，并带一张笑脸。
export function bodySvg(id, shape) {
  const points = outlinePoints(shape, 56, id.length).map(toCanvas);
  const d = closedPath(points);
  const eyes = [[-0.32, -0.12], [0.32, -0.12]].map(toCanvas);
  const smile = [[-0.3, 0.08], [0, 0.26], [0.3, 0.08]].map(toCanvas);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <path d="${d}" fill="${CREAM}" stroke="${shape.color}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="7" stroke-dasharray="0 34" stroke-linecap="round"/>
  ${eyes.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="19" fill="${INK}"/>`).join('')}
  <path d="M${smile[0][0].toFixed(1)} ${smile[0][1].toFixed(1)} Q${smile[1][0].toFixed(1)} ${(smile[1][1] + 30).toFixed(1)} ${smile[2][0].toFixed(1)} ${smile[2][1].toFixed(1)}" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>
</svg>`;
}

// 弹丸：同样的图形，但是没有脸、缩小一点，用半透明底色让它在画面里看得清楚。
export function shotSvg(shape) {
  const points = outlinePoints(shape, 48, 3).map(([x, y]) => toCanvas([x * 0.78, y * 0.78]));
  const d = closedPath(points);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <path d="${d}" fill="${shape.color}" fill-opacity="0.35" stroke="${shape.color}" stroke-width="30" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="8" stroke-dasharray="0 30" stroke-linecap="round"/>
</svg>`;
}

// 每个图形的两张图都输出：`monster-<id>.webp` 与 `shot-<id>.webp`。
export async function buildShapeEnemyArt(outDir = OUT) {
  mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const [id, shape] of Object.entries(SHAPES)) {
    for (const [prefix, svg] of [['monster', bodySvg(id, shape)], ['shot', shotSvg(shape)]]) {
      const file = path.join(outDir, `${prefix}-${id}.webp`);
      await sharp(Buffer.from(svg)).resize(SIZE, SIZE).webp({ quality: 92, alphaQuality: 100 }).toFile(file);
      written.push(file);
    }
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await buildShapeEnemyArt();
  console.log(`已生成 ${files.length} 张几何小怪图：`);
  for (const file of files) console.log(path.relative(ROOT, file));
}
