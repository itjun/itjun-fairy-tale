// 雷电的自然形态：中点位移生成的折裂主干，加上斜向下探的分叉与小分叉。
// 全部是 (强度, 步数) 的纯函数：暂停、读档与插值都不会改变同一步的样子。
// 伤害判定另用整屏等距的电柱（见 arsenal.js），这里只负责"看起来像真闪电"。

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function hash(n) {
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function rng(seed) {
  let s = seed | 0;
  return () => hash((s = (s + 0x9e3779b9) | 0));
}

/** 每隔几步换一次闪电的形状；闪烁就来自形状的重新抽取。 */
export const LIGHTNING_HOLD = 4;
/** 开头几步闪电自上而下劈落。 */
export const LIGHTNING_GROW = 6;
const TOP = -12;
const BOTTOM = 247;

// 中点位移：每次把线段中点沿垂直方向错开一点，再对两半递归。
function jag(a, b, rough, depth, rand, cx, lim) {
  if (depth === 0) return [a, b];
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy) || 1;
  const off = (rand() - 0.5) * 2 * rough * len;
  const mid = [clamp((a[0] + b[0]) / 2 - (dy / len) * off, cx - lim, cx + lim), (a[1] + b[1]) / 2 + (dx / len) * off];
  const left = jag(a, mid, rough, depth - 1, rand, cx, lim);
  const right = jag(mid, b, rough, depth - 1, rand, cx, lim);
  return left.concat(right.slice(1));
}

// 沿 y 方向只画到 yMax，最后一段按比例截断，像闪电正在往下劈。
function trim(points, yMax) {
  if (points[0][1] > yMax) return null;
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const p = points[i],
      q = points[i - 1];
    if (p[1] <= yMax) out.push(p);
    else {
      const k = (yMax - q[1]) / (p[1] - q[1] || 1);
      out.push([q[0] + (p[0] - q[0]) * k, yMax]);
      break;
    }
  }
  return out.length > 1 ? out : null;
}

function branch(from, side, length, depth, rand, cx, reach) {
  const angle = 0.35 + rand() * 0.7; // 离正下方的夹角
  const to = [
    clamp(from[0] + side * Math.sin(angle) * length, cx - reach, cx + reach),
    Math.min(BOTTOM, from[1] + Math.cos(angle) * length),
  ];
  return jag(from, to, 0.22, depth, rand, cx, reach);
}

/**
 * g 是 bombGeometry 对雷电给出的几何（strands 的中轴 + 判定宽度 width）。
 * 返回每道闪电的主干与分叉折线，以及整体亮度 bright（0～1）、全屏闪光 flash（0～1）。
 */
export function lightningBolts(g, age, life = 122) {
  const shape = Math.floor(age / LIGHTNING_HOLD);
  const yMax = age >= LIGHTNING_GROW ? Infinity : TOP + ((age + 1) / LIGHTNING_GROW) * (BOTTOM - TOP);
  const reach = g.width;
  const bolts = g.strands.map(({ points }, i) => {
    const cx = points[0][0];
    const rand = rng(shape * 7919 + i * 104729 + g.strands.length * 31);
    const top = [cx + (rand() - 0.5) * reach * 0.5, TOP];
    const bottom = [cx + (rand() - 0.5) * reach * 0.5, BOTTOM];
    const main = jag(top, bottom, 0.2, 5, rand, cx, reach * 0.72);
    const branches = [];
    for (let j = 3; j < main.length - 3; j++) {
      if (rand() > 0.11) continue;
      const side = rand() < 0.5 ? -1 : 1;
      const length = (22 + rand() * 40) * (reach / 34 + 0.4);
      const pts = branch(main[j], side, length, 3, rand, cx, reach);
      branches.push({ points: pts, k: 0.6 });
      if (pts.length > 4 && rand() < 0.3) {
        const mid = pts[pts.length >> 1];
        branches.push({ points: branch(mid, -side, length * 0.5, 2, rand, cx, reach), k: 0.38 });
      }
    }
    return {
      main: trim(main, yMax),
      branches: branches.map((b) => ({ ...b, points: trim(b.points, yMax) })).filter((b) => b.points),
    };
  });
  // 每 30 步一次回击：先猛亮一下，再暗下来；最后十几步渐隐。
  const fade = clamp((life - age) / 14, 0, 1);
  const strike = age % 30 < 5 ? 1 : 0.6 + 0.2 * hash(shape * 977 + 3);
  const flash = age < 4 ? 1 : age % 30 < 2 ? 0.5 : 0;
  return { bolts, bright: fade * strike, flash: flash * fade };
}
