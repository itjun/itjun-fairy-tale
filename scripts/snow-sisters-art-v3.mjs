#!/usr/bin/env node
/**
 * 《小雪人姐妹》第三轮彩笔设计稿（2026-12-05）。
 *
 * 默认模式只生成 docs/design/snow-sisters/ 下的 7 张设计稿（不碰 public/）：
 *   field-2-mock-v3.jpg … field-5-mock-v3.jpg  四个主题背景（4:3，1600×1200）
 *   enemies-extra-mock-v3.jpg                   4 种新小怪（3 列 × 4 行方格）
 *   platforms-mock-v3.jpg                       5 块主题平台砖（1 列 × 5 行长条）
 *   gimmicks-mock-v3.jpg                        机关与新道具（5 条长条 + 6 个方格）
 *
 * 加 --final 才会生成进游戏用的图集到 public/snow-sisters/：
 *   field-2.webp … field-5.webp                2560×1920
 *   enemies-extra.webp                          3 列 × 4 行，每格 1024×1024
 *   platform-1.webp … platform-5.webp           各 4608×1152
 *   gimmick-tiles.webp                          1 列 × 5 行，每格 2048×512
 *   gimmick-sprites.webp                        3 列 × 2 行，每格 1024×1024
 *
 * 加 --only=名字,名字 只生成其中几张，例如 --only=enemies-extra,gimmick-tiles,gimmick-sprites。
 * 不进游戏的图（没选用的背景和主题平台）不要生成，免得覆盖 public/ 里已有的原画背景。
 *
 * 风格常量与工具复制自 scripts/build-snow-sisters-art.mjs（墨线 INK、蜡笔抖动滤镜、
 * W() 包装）与 scripts/snow-sisters-art-redraw.mjs（蜡笔斜排线 + 内缘压暗的 shape 画法）。
 * 所有造型都是脚本画的 SVG，用 sharp 栅格化，不依赖任何外部素材。
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const OUT = 'public/snow-sisters';
const DOC_OUT = 'docs/design/snow-sisters';
const FINAL = process.argv.includes('--final');
mkdirSync(OUT, { recursive: true });
mkdirSync(DOC_OUT, { recursive: true });

// ── 风格常量（复制自 scripts/build-snow-sisters-art.mjs）────────────────────────
const INK = '#152038';

const CRAYON_FILTER = `
  <filter id="crayon" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="3" seed="7" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="wobble"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.85 0.3" numOctaves="2" seed="3" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0.34 0 0 0 0.7  0.34 0 0 0 0.7  0.34 0 0 0 0.7  0 0 0 0 1" result="waxy"/>
    <feBlend in="wobble" in2="waxy" mode="multiply" result="shaded"/>
    <feTurbulence type="fractalNoise" baseFrequency="2.6 1.4" numOctaves="2" seed="19" result="fine"/>
    <feColorMatrix in="fine" type="matrix" values="0.22 0 0 0 0.78  0.22 0 0 0 0.78  0.22 0 0 0 0.78  0 0 0 0 1" result="fineWax"/>
    <feBlend in="shaded" in2="fineWax" mode="multiply" result="shaded2"/>
    <feComposite in="shaded2" in2="wobble" operator="in"/>
  </filter>
  <filter id="crayonStrip" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="3" seed="7" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.7" xChannelSelector="R" yChannelSelector="G" result="wobble"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.85 0.3" numOctaves="2" seed="3" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0.34 0 0 0 0.7  0.34 0 0 0 0.7  0.34 0 0 0 0.7  0 0 0 0 1" result="waxy"/>
    <feBlend in="wobble" in2="waxy" mode="multiply" result="shaded"/>
    <feTurbulence type="fractalNoise" baseFrequency="2.6 1.4" numOctaves="2" seed="19" result="fine"/>
    <feColorMatrix in="fine" type="matrix" values="0.22 0 0 0 0.78  0.22 0 0 0 0.78  0.22 0 0 0 0.78  0 0 0 0 1" result="fineWax"/>
    <feBlend in="shaded" in2="fineWax" mode="multiply" result="shaded2"/>
    <feComposite in="shaded2" in2="wobble" operator="in"/>
  </filter>
  <filter id="paper" x="0%" y="0%" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="4" seed="11" result="n"/>
    <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.08 0" in="n" result="grain"/>
    <feComposite in="grain" in2="SourceGraphic" operator="atop"/>
  </filter>
`;

const W = (x = 0, y = 0, body = '') =>
  `<g transform="translate(${x} ${y})" filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;

// ── 蜡笔斜排线：改用 pattern 平铺，大砖块也能保持同一手绘密度 ──────────────────
// （画法同 scripts/snow-sisters-art-redraw.mjs 的 hatchLayer，只是换成 pattern 便于跨尺寸复用）
const HATCH_DEFS = [
  '<pattern id="hatchA" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="16" stroke="#ffffff" stroke-width="6"/></pattern>',
  '<pattern id="hatchB" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="9" stroke="#ffffff" stroke-width="3.4"/></pattern>',
  '<pattern id="hatchC" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="12" stroke="#2a2038" stroke-width="3"/></pattern>',
  '<pattern id="hatchS" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><line x1="0" y1="0" x2="0" y2="7" stroke="#ffffff" stroke-width="2.6"/></pattern>',
];

let shapeSeq = 0;
/**
 * 画一个蜡笔色块：填色、斜排线、内缘压暗、再描一次粗墨线。
 * 复制自 scripts/snow-sisters-art-redraw.mjs 的 shape()，排线改成 pattern。
 */
function shape(tag, attrs, fill, { sw = 10, hatch = 'url(#hatchA)', hatchOp = 0.26, rim = '#1a1030', rimOp = 0.2, inside = '' } = {}) {
  const id = 'sh' + shapeSeq++;
  const el = '<' + tag + ' ' + attrs;
  return `<clipPath id="${id}">${el}/></clipPath>
    ${el} fill="${fill}"/>
    ${hatch ? `${el} fill="${hatch}" fill-opacity="${hatchOp}"/>` : ''}
    <g clip-path="url(#${id})">
      ${inside}
      ${el} fill="none" stroke="${rim}" stroke-opacity="${rimOp}" stroke-width="${sw * 2.8}"/>
    </g>
    ${el} fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
}

const eye = (cx, cy, r = 13, { px = 0, py = 1 } = {}) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${INK}" stroke-width="${Math.max(5, r * 0.42)}"/>
   <circle cx="${cx + px}" cy="${cy + py}" r="${r * 0.52}" fill="${INK}"/>
   <circle cx="${cx + px - r * 0.2}" cy="${cy + py - r * 0.22}" r="${r * 0.16}" fill="#ffffff"/>`;

// 中文小标题用本机安装的 LXGW WenKai（同 redraw.mjs 的做法）。
const FONT = 'font-family="LXGW WenKai, LXGW WenKai Medium, PingFang SC, sans-serif"';
const label = (x, y, text, size, fill = INK, anchor = 'middle') =>
  `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="700" fill="${fill}" text-anchor="${anchor}">${text}</text>`;

// ── SVG 文档与栅格化工具（复制自 scripts/build-snow-sisters-art.mjs）─────────────
const doc = (w, h, body, extraDefs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round" width="${w}" height="${h}"><defs>${CRAYON_FILTER}${HATCH_DEFS.join('')}${extraDefs}</defs>${body}</svg>`;

// 高清输出：把 SVG 的像素尺寸放大 k 倍，坐标系不变，由矢量重新栅格化（不是位图拉伸）。
const upscale = (svg, k) =>
  svg.replace(/<svg ([^>]*?)width="(\d+)" height="(\d+)">/, (_, pre, w, h) => `<svg ${pre}width="${w * k}" height="${h * k}">`);

async function renderJpg(svg, outPath, k = 1, quality = 92) {
  await sharp(Buffer.from(upscale(svg, k)), { limitInputPixels: false })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality, chromaSubsampling: '4:4:4' })
    .toFile(outPath);
}

async function renderWebp(svg, outPath, k = 1, quality = 92) {
  await sharp(Buffer.from(upscale(svg, k)), { limitInputPixels: false })
    .webp({ quality, alphaQuality: 100, effort: 5 })
    .toFile(outPath);
}

// 图集按格并行渲染（每格 256 → 1024 像素）再拼接，蜡笔滤镜的计算量分摊到多个线程。
const CELL = 256;
const CELL_PX = 1024;
async function renderAtlas(cells, cols, rows, outPath) {
  const tiles = await Promise.all(
    cells.map(async (body) => {
      const svg = doc(CELL, CELL, body);
      return sharp(Buffer.from(upscale(svg, CELL_PX / CELL)), { limitInputPixels: false }).png().toBuffer();
    }),
  );
  await sharp({ create: { width: cols * CELL_PX, height: rows * CELL_PX, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * CELL_PX, top: Math.floor(i / cols) * CELL_PX })))
    .webp({ quality: 92, alphaQuality: 100, effort: 5 })
    .toFile(outPath);
}

// 任意尺寸的格子拼图（机关长条用：1 列 × 5 行，每格 2048×512）。
async function renderGrid(cells, cols, rows, cellW, cellH, k, outPath) {
  const tiles = await Promise.all(
    cells.map(async (body) => {
      const svg = doc(cellW, cellH, body);
      return sharp(Buffer.from(upscale(svg, k)), { limitInputPixels: false }).png().toBuffer();
    }),
  );
  await sharp({ create: { width: cols * cellW * k, height: rows * cellH * k, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * cellW * k, top: Math.floor(i / cols) * cellH * k })))
    .webp({ quality: 92, alphaQuality: 100, effort: 5 })
    .toFile(outPath);
}

// ══════════════════════════ 主题背景（320×240 设计格，4:3）════════════════════════
// 硬要求：背景里不画平台、角色、怪物、文字、UI；下方三分之二是浅色低对比地面；
// 左右两侧会被游戏的塔墙盖住（x<8、x>248，共 256 宽），所以重要景物放中间。
const FIELD_W = 320;
const FIELD_H = 240;
const HORIZON = 80; // 地平线：下方 160/240 正好是三分之二的浅色地面

// 远处的云朵
const puff = (cx, cy, s, fill, stroke, sw = 3) => {
  const bumps = [
    [-3, -21, 13, -27],
    [2, -19, 23, -17],
    [15, -12, 25, 6],
    [21, 1, 17, 21],
    [3, 17, -15, 17],
  ];
  const n = (v) => v.toFixed(1);
  let d = `M ${n(cx - 44 * s)} ${n(cy + 12 * s)}`;
  for (const [qx, qy, ex, ey] of bumps) {
    d += ` q ${n(qx * s)} ${n(qy * s)} ${n(ex * s)} ${n(ey * s)}`;
  }
  return `<path d="${d} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
};

// 远处的齿轮
const cog = (cx, cy, r, fill, dark) => {
  const teeth = 8;
  const pt = (a, rr) => `${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  let d = `M ${pt(0, r * 1.02)}`;
  for (let i = 0; i < teeth; i++) {
    const a1 = ((i + 0.08) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.42) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.58) / teeth) * Math.PI * 2;
    d += ` L ${pt(a1, r * 1.34)} L ${pt(a2, r * 1.34)} L ${pt(a3, r * 0.96)}`;
  }
  return `<path d="${d} Z" fill="${fill}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="${(r * 0.5).toFixed(1)}" fill="${dark}" fill-opacity="0.26"/>
    <circle cx="${cx}" cy="${cy}" r="${(r * 0.22).toFixed(1)}" fill="${dark}" fill-opacity="0.4"/>`;
};

// 棒棒糖树
const lollipop = (x, baseY, h, fill, dark) =>
  `<rect x="${x - 3.5}" y="${baseY - h}" width="7" height="${h}" fill="#b58a63" fill-opacity="0.9"/>
   <circle cx="${x}" cy="${baseY - h - 17}" r="19" fill="${fill}" stroke="${dark}" stroke-width="3"/>
   <path d="M ${x - 15} ${baseY - h - 17} q 7 -11 15 0 q 8 11 15 0" fill="none" stroke="${dark}" stroke-width="3" stroke-opacity="0.8"/>`;

// 糖果屋顶的小屋
const candyHouse = (x, baseY, s, body, roof, dark) =>
  `<rect x="${x - 24 * s}" y="${baseY - 30 * s}" width="${48 * s}" height="${30 * s}" fill="${body}" stroke="${dark}" stroke-width="3"/>
   <path d="M ${x - 30 * s} ${baseY - 30 * s} L ${x} ${baseY - 58 * s} L ${x + 30 * s} ${baseY - 30 * s} Z" fill="${roof}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>
   <path d="M ${x - 12 * s} ${baseY - 44 * s} L ${x} ${baseY - 58 * s} L ${x + 12 * s} ${baseY - 44 * s}" fill="none" stroke="${dark}" stroke-width="2.4" stroke-opacity="0.55"/>
   <rect x="${x - 7 * s}" y="${baseY - 20 * s}" width="${14 * s}" height="${20 * s}" fill="${dark}" fill-opacity="0.55"/>`;

// 远处的山尖
const peak = (cx, baseY, w, h, fill, cap, edge) =>
  `<path d="M ${cx - w / 2} ${baseY} L ${cx} ${baseY - h} L ${cx + w / 2} ${baseY} Z" fill="${fill}" stroke="${edge}" stroke-width="2.6" stroke-linejoin="round"/>
   <path d="M ${cx - w * 0.24} ${baseY - h * 0.62} L ${cx} ${baseY - h} L ${cx + w * 0.24} ${baseY - h * 0.62} q -w * 0.11 h * 0.14 -w * 0.24 h * 0.03 q -w * 0.13 h * 0.11 -w * 0.24 -h * 0.03 Z" fill="${cap}"/>`;

// 漂浮小岛
const island = (cx, cy, s, grass, rock, cloud) => {
  const n = (v) => v.toFixed(1);
  const rockD =
    `M ${n(cx - 30 * s)} ${n(cy)}` +
    ` q ${n(30 * s)} ${n(24 * s)} ${n(60 * s)} 0` +
    ` q ${n(-12 * s)} ${n(12 * s)} ${n(-30 * s)} ${n(12 * s)}` +
    ` q ${n(-18 * s)} 0 ${n(-30 * s)} ${n(-12 * s)} Z`;
  const cloudD =
    `M ${n(cx - 26 * s)} ${n(cy + 9 * s)}` +
    ` q ${n(6 * s)} ${n(-9 * s)} ${n(14 * s)} ${n(-5 * s)}` +
    ` q ${n(8 * s)} ${n(8 * s)} ${n(14 * s)} ${n(-1 * s)}` +
    ` q ${n(7 * s)} ${n(-5 * s)} ${n(12 * s)} ${n(6 * s)}` +
    ` q ${n(-20 * s)} ${n(8 * s)} ${n(-40 * s)} 0 Z`;
  return `<path d="${rockD}" fill="${rock}"/>
   <ellipse cx="${cx}" cy="${cy}" rx="${n(30 * s)}" ry="${n(8 * s)}" fill="${grass}"/>
   <path d="${cloudD}" fill="${cloud}"/>`;
};

// 远处的尖塔
const spire = (x, baseY, w, h, fill, edge, window) =>
  `<path d="M ${x - w / 2} ${baseY} L ${x - w * 0.3} ${baseY - h * 0.52} L ${x} ${baseY - h} L ${x + w * 0.3} ${baseY - h * 0.52} L ${x + w / 2} ${baseY} Z"
        fill="${fill}" stroke="${edge}" stroke-width="2.6" stroke-linejoin="round"/>
   ${window}`;

// 四角星
const star4 = (cx, cy, r, fill) => {
  const p = 'M 0 -1 L 0.3 -0.3 L 1 -0.3 L 0.4 0.12 L 0.62 0.8 L 0 0.42 L -0.62 0.8 L -0.4 0.12 L -1 -0.3 L -0.3 -0.3 Z';
  return `<g transform="translate(${cx} ${cy}) scale(${r})"><path d="${p}" fill="${fill}" stroke-linejoin="round"/></g>`;
};

// 平整的浅色地面：一条起伏的顶边 + 大片低对比色块。
const groundPlate = (fill, edge, top = HORIZON) =>
  `<path d="M 0 ${top} Q 40 ${top - 5} 80 ${top} T 160 ${top} T 240 ${top} T 320 ${top} L 320 ${FIELD_H} L 0 ${FIELD_H} Z" fill="${fill}"/>
   <path d="M 0 ${top} Q 40 ${top - 5} 80 ${top} T 160 ${top} T 240 ${top} T 320 ${top}" fill="none" stroke="${edge}" stroke-width="3"/>`;

const sprinkles = (seed, colors, count) => {
  let out = '';
  let s = seed;
  const rnd = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  for (let i = 0; i < count; i++) {
    const x = 20 + rnd() * 280;
    const y = HORIZON + 16 + rnd() * 130;
    const r = 1.8 + rnd() * 2.4;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${colors[i % colors.length]}" fill-opacity="0.7"/>`;
  }
  return out;
};

// ① 机械糖屋：薄荷青天空与云，远处齿轮、棒棒糖树、糖果屋顶；下方是很浅的奶白糖霜地面。
function field2() {
  return `
    <rect x="0" y="0" width="${FIELD_W}" height="${FIELD_H}" fill="#c9f0e3"/>
    ${W(0, 0, `
      ${puff(56, 26, 1.0, '#fffdf6', '#a9dccd', 3)}
      ${puff(148, 17, 0.78, '#fffdf6', '#a9dccd', 3)}
      ${puff(248, 32, 0.92, '#fffdf6', '#a9dccd', 3)}
    `)}
    ${W(0, 0, `
      ${candyHouse(56, HORIZON + 4, 0.85, '#ffe6c2', '#ff9ec7', '#d4769a')}
      ${cog(126, HORIZON - 14, 16, '#f7a9c6', '#c96e95')}
      ${cog(161, HORIZON - 3, 10.5, '#ffd98a', '#cf9a34')}
      ${lollipop(205, HORIZON + 6, 38, '#ff9ec7', '#c96e95')}
      ${candyHouse(256, HORIZON + 6, 0.72, '#ffe6c2', '#8fd8c4', '#4f9c88')}
    `)}
    ${W(0, 0, `
      ${groundPlate('#fdf7ec', '#d5e9dd')}
      ${sprinkles(20261205, ['#f8d3e4', '#d3ecdd', '#fbeeca', '#cfe6f5'], 26)}
      <path d="M 40 176 q 46 -12 92 4" fill="none" stroke="#f1e9db" stroke-width="4"/>
      <path d="M 196 142 q 50 -10 96 6" fill="none" stroke="#f1e9db" stroke-width="4"/>
      <path d="M 120 214 q 40 -9 80 2" fill="none" stroke="#f1e9db" stroke-width="4"/>
      <circle cx="68" cy="130" r="15" fill="none" stroke="#f3e2ee" stroke-width="5"/>
      <circle cx="252" cy="180" r="19" fill="none" stroke="#e8f3ea" stroke-width="5"/>
      <path d="M 132 158 q 22 -13 44 0 q 22 13 44 0" fill="none" stroke="#f6ead4" stroke-width="6"/>
    `)}
  `;
}

// ② 云端斜坡：淡紫天空，远处漂浮小岛与紫色山尖；下方是很浅的蓝白云海。
function field3() {
  return `
    <rect x="0" y="0" width="${FIELD_W}" height="${FIELD_H}" fill="#e7dcf8"/>
    ${W(0, 0, `
      ${island(56, 34, 0.9, '#8fd9a8', '#a98cdb', '#ffffff')}
      ${island(196, 24, 0.68, '#8fd9a8', '#a98cdb', '#ffffff')}
      ${island(258, 50, 0.52, '#8fd9a8', '#a98cdb', '#ffffff')}
    `)}
    ${W(0, 0, `
      ${peak(70, HORIZON + 8, 108, 58, '#c3a9ea', '#ffffff', '#8f74c4')}
      ${peak(154, HORIZON + 8, 84, 42, '#ac91dd', '#ffffff', '#8f74c4')}
      ${peak(246, HORIZON + 8, 118, 64, '#c3a9ea', '#ffffff', '#8f74c4')}
    `)}
    ${W(0, 0, `
      ${groundPlate('#f4f7ff', '#dcd9f2')}
      ${puff(52, 96, 0.9, '#ffffff', '#dcd9f2', 3)}
      ${puff(250, 104, 1.05, '#ffffff', '#dcd9f2', 3)}
      ${puff(160, 88, 0.7, '#ffffff', '#dcd9f2', 3)}
      <path d="M 16 158 q 46 -12 90 2 q 46 14 94 -6" fill="none" stroke="#e8e5f8" stroke-width="6"/>
      <path d="M 150 206 q 48 -12 92 4" fill="none" stroke="#e8e5f8" stroke-width="6"/>
      <path d="M 52 228 q 40 -10 76 2" fill="none" stroke="#e8e5f8" stroke-width="6"/>
      ${puff(210, 150, 1.15, '#ffffff', '#e2dff6', 3)}
      ${puff(40, 196, 0.85, '#ffffff', '#e2dff6', 3)}
    `)}
  `;
}

// ③ 熔岩地牢：顶部和两侧是深红褐岩壁与远处橙色熔岩光；中间与下方三分之二是浅奶油岩地。
function field4() {
  const rock = '#6d3427';
  const rockDark = '#4d2218';
  return `
    <rect x="0" y="0" width="${FIELD_W}" height="${FIELD_H}" fill="#f7e5d4"/>
    ${W(0, 0, `
      <path d="M 0 26 Q 44 44 92 30 Q 140 46 186 28 Q 232 46 278 30 Q 302 42 320 32 L 320 96 L 0 96 Z" fill="#ff9a45"/>
      <path d="M 0 60 Q 40 72 84 58 Q 130 76 176 58 Q 222 76 266 58 Q 296 72 320 60 L 320 96 L 0 96 Z" fill="#ffb35e" fill-opacity="0.55"/>
      <path d="M 0 58 Q 40 70 84 56 Q 130 74 176 56 Q 222 74 266 56 Q 296 70 320 58 L 320 74 L 0 74 Z" fill="#ffc266" fill-opacity="0.8"/>
    `)}
    ${W(0, 0, `
      <path d="M 0 0 L 320 0 L 320 44 Q 300 62 272 48 Q 244 66 210 46 Q 176 64 140 44 Q 104 64 70 46 Q 36 64 0 48 Z" fill="${rock}" stroke="${rockDark}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 28 10 q 10 16 4 30 q 12 -6 16 -24" fill="none" stroke="#ff8a3c" stroke-width="4" stroke-linecap="round"/>
      <path d="M 214 6 q 12 18 4 32 q 14 -8 18 -26" fill="none" stroke="#ff8a3c" stroke-width="4" stroke-linecap="round"/>
      <path d="M 132 12 q 8 14 2 26" fill="none" stroke="#ff8a3c" stroke-width="3" stroke-linecap="round"/>
      <path d="M 0 0 L 24 0 L 22 46 Q 14 92 20 132 L 0 132 Z" fill="${rock}" stroke="${rockDark}" stroke-width="3"/>
      <path d="M 320 0 L 296 0 L 298 46 Q 306 92 300 132 L 320 132 Z" fill="${rock}" stroke="${rockDark}" stroke-width="3"/>
      <path d="M 10 24 q 8 14 2 26" fill="none" stroke="#ff8a3c" stroke-width="3" stroke-linecap="round"/>
      <path d="M 310 24 q -8 14 -2 26" fill="none" stroke="#ff8a3c" stroke-width="3" stroke-linecap="round"/>
    `)}
    ${W(0, 0, `
      ${groundPlate('#f7e5d4', '#e7cdb6')}
      <path d="M 24 100 Q 90 92 150 100 T 296 100 L 296 112 Q 232 104 160 112 T 24 112 Z" fill="#f1dcc6"/>
      <path d="M 52 160 q 22 -8 44 2 q 20 10 42 -2" fill="none" stroke="#eddac4" stroke-width="3"/>
      <path d="M 200 196 q 26 -8 52 4" fill="none" stroke="#eddac4" stroke-width="3"/>
      <path d="M 120 220 q 24 -6 48 2" fill="none" stroke="#eddac4" stroke-width="3"/>
    `)}
  `;
}

// ④ 暗夜尖塔：上方深靛蓝星空、弯月、远处尖塔剪影；下方三分之二是浅蓝灰雪地。
function field5() {
  const sky = '#1e2a55';
  const tower = '#151d3d';
  let stars = '';
  const pts = [
    [28, 18, 1.6], [52, 42, 1.3], [78, 26, 1.5], [128, 14, 1.4], [150, 44, 1.2], [178, 22, 1.6],
    [214, 38, 1.3], [238, 16, 1.5], [268, 34, 1.4], [292, 14, 1.3], [20, 62, 1.2], [108, 62, 1.3],
    [196, 64, 1.2], [300, 58, 1.4], [140, 28, 1.1], [248, 56, 1.1],
  ];
  for (const [x, y, r] of pts) stars += `<circle cx="${x}" cy="${y}" r="${(r * 0.72).toFixed(2)}" fill="#fdf6d8" fill-opacity="0.92"/>`;
  stars += star4(96, 62, 5, '#ffe9a8') + star4(226, 12, 4.4, '#ffe9a8') + star4(40, 8, 4, '#dfe6ff') +
    star4(168, 40, 3.4, '#dfe6ff') + star4(288, 46, 3.6, '#ffe9a8') + star4(64, 34, 3.2, '#dfe6ff');
  return `
    <rect x="0" y="0" width="${FIELD_W}" height="${FIELD_H}" fill="${sky}"/>
    ${W(0, 0, `${stars}
      <path d="M 92 12 A 22 22 0 1 0 92 56 A 29 29 0 1 1 92 12 Z"
            fill="#ffe9a8" stroke="#e0c274" stroke-width="2.4" stroke-linejoin="round"/>
    `)}
    ${W(0, 0, `
      ${spire(64, HORIZON + 8, 30, 54, tower, '#0f1530', '<circle cx="64" cy="56" r="2" fill="#ffd98a" fill-opacity="0.85"/>')}
      ${spire(122, HORIZON + 8, 24, 38, '#1a2447', '#0f1530', '<circle cx="122" cy="60" r="1.8" fill="#ffd98a" fill-opacity="0.8"/>')}
      ${spire(196, HORIZON + 8, 36, 68, tower, '#0f1530', '<circle cx="196" cy="48" r="2" fill="#ffd98a" fill-opacity="0.85"/><circle cx="196" cy="64" r="1.6" fill="#ffd98a" fill-opacity="0.7"/>')}
      ${spire(258, HORIZON + 8, 26, 44, '#1a2447', '#0f1530', '<circle cx="258" cy="58" r="1.8" fill="#ffd98a" fill-opacity="0.8"/>')}
    `)}
    ${W(0, 0, `
      ${groundPlate('#dde5f2', '#c6d1e4')}
      <path d="M 24 100 Q 92 92 156 100 T 296 100 L 296 110 Q 232 102 160 110 T 24 110 Z" fill="#cfd9ea"/>
      <path d="M 40 156 q 40 -9 80 4" fill="none" stroke="#ccd6e8" stroke-width="4"/>
      <path d="M 190 190 q 44 -9 86 4" fill="none" stroke="#ccd6e8" stroke-width="4"/>
      <path d="M 108 220 q 36 -8 72 3" fill="none" stroke="#ccd6e8" stroke-width="4"/>
    `)}
  `;
}

// ══════════════════════════ 新小怪（256×256 设计格，全部朝右、侧面视角）════════════════════
// 小怪在游戏里只有 18×18 逻辑单位，所以造型只保留：大圆身体 + 眼睛 + 一两个特征。

// ① 冰盾兵：圆滚滚的蓝色小卫兵，双手举一块大浅蓝冰盾挡在身前。
function iceGuard(frame) {
  const p = {
    walkA: { bx: 104, by: 152, shieldTop: 138, legs: 'apart' },
    walkB: { bx: 104, by: 144, shieldTop: 130, legs: 'together' },
    block: { bx: 92, by: 152, shieldTop: 120, legs: 'together' },
  }[frame];
  const bx = p.bx;
  const by = p.by;
  const body = '#5f9fd8';
  const bodyDark = '#3f7cb4';
  const sx = bx + 36;
  const st = p.shieldTop;
  const feet =
    p.legs === 'apart'
      ? `<ellipse cx="${bx - 26}" cy="${by + 54}" rx="23" ry="13" fill="${bodyDark}"/>
         <ellipse cx="${bx + 28}" cy="${by + 56}" rx="25" ry="14" fill="${bodyDark}"/>`
      : `<ellipse cx="${bx - 14}" cy="${by + 54}" rx="23" ry="13" fill="${bodyDark}"/>
         <ellipse cx="${bx + 20}" cy="${by + 56}" rx="25" ry="14" fill="${bodyDark}"/>`;
  return `
    ${feet}
    ${shape('ellipse', `cx="${bx}" cy="${by}" rx="54" ry="52"`, body, {
      sw: 10,
      hatch: 'url(#hatchA)',
      hatchOp: 0.2,
      rim: bodyDark,
      rimOp: 0.3,
      inside: `<path d="M ${bx - 42} ${by + 22} q 32 22 70 0" fill="none" stroke="${bodyDark}" stroke-width="10" stroke-opacity="0.45"/>`,
    })}
    <path d="M ${bx - 50} ${by - 26} Q ${bx - 45} ${by - 70} ${bx} ${by - 71} Q ${bx + 45} ${by - 70} ${bx + 50} ${by - 26} Z"
          fill="${bodyDark}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
    <path d="M ${bx - 7} ${by - 70} L ${bx} ${by - 94} L ${bx + 7} ${by - 70} Z" fill="#ffd23a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
    <ellipse cx="${bx + 40}" cy="${by - 8}" rx="17" ry="14" fill="${body}" stroke="${INK}" stroke-width="8"/>
    <ellipse cx="${bx + 44}" cy="${by + 18}" rx="16" ry="13" fill="${body}" stroke="${INK}" stroke-width="8"/>
    ${eye(bx + 22, by - 20, 13, { px: 4 })}
    <path d="M ${bx + 8} ${by - 40} L ${bx + 34} ${by - 34}" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M ${bx + 30} ${by + 2} q 9 7 17 -1" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M ${sx} ${st} H ${sx + 76} V ${st + 50} Q ${sx + 76} ${st + 80} ${sx + 38} ${st + 98} Q ${sx} ${st + 80} ${sx} ${st + 50} Z"
          fill="#bfe3f7" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M ${sx + 32} ${st + 8} V ${st + 74}" stroke="#8fc9ee" stroke-width="14" stroke-linecap="round" stroke-opacity="0.9"/>
    <circle cx="${sx + 38}" cy="${st + 34}" r="15" fill="#dceffb" stroke="${INK}" stroke-width="7"/>
    <path d="M ${sx - 2} ${st + 7} q 16 -12 34 -1 q 17 11 42 -3" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    ${frame === 'block' ? '<path d="M ' + (sx + 68) + ' ' + (st + 30) + ' l 14 -8 M ' + (sx + 68) + ' ' + (st + 54) + ' l 16 4" stroke="#152038" stroke-width="6" stroke-linecap="round"/>' : ''}
  `;
}

// ② 弹簧怪：坐在螺旋弹簧上的橙色小圆怪。
function springMonster(frame) {
  const p = {
    squash: { cx: 116, cy: 170, rx: 60, ry: 42, top: 198, bottom: 234, turns: 3 },
    stretch: { cx: 116, cy: 104, rx: 44, ry: 56, top: 156, bottom: 234, turns: 5 },
    land: { cx: 116, cy: 178, rx: 66, ry: 36, top: 200, bottom: 234, turns: 2 },
  }[frame];
  const n = p.turns;
  const step = (p.bottom - p.top) / Math.max(1, n - 1);
  let coil = '';
  for (let i = 0; i < n; i++) {
    const y = p.bottom - i * step;
    coil += `M ${p.cx - 40} ${y} Q ${p.cx} ${y - step * 0.85} ${p.cx + 40} ${y} `;
  }
  const puff =
    frame === 'land'
      ? `<ellipse cx="${p.cx - 52}" cy="${p.bottom - 4}" rx="16" ry="9" fill="#e4e9f2" stroke="${INK}" stroke-width="6"/>
         <ellipse cx="${p.cx + 52}" cy="${p.bottom - 4}" rx="16" ry="9" fill="#e4e9f2" stroke="${INK}" stroke-width="6"/>
         <path d="M ${p.cx - 70} ${p.bottom - 22} l -14 -8 M ${p.cx + 70} ${p.bottom - 22} l 14 -8" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`
      : '';
  return `
    ${puff}
    <path d="${coil}" fill="none" stroke="${INK}" stroke-width="16" stroke-linecap="round"/>
    <path d="${coil}" fill="none" stroke="#9aa3b5" stroke-width="9" stroke-linecap="round"/>
    ${shape('ellipse', `cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}"`, '#ff9a3c', {
      sw: 10,
      hatch: 'url(#hatchA)',
      hatchOp: 0.24,
      rim: '#c96a12',
      rimOp: 0.3,
      inside: `<path d="M ${p.cx - 44} ${p.cy + 18} q 30 18 64 -2" fill="none" stroke="#c96a12" stroke-width="9" stroke-opacity="0.45"/>`,
    })}
    ${eye(p.cx + 2, p.cy - 10, 12, { px: 3 })}
    ${eye(p.cx + 30, p.cy - 12, 12, { px: 3 })}
    <path d="M ${p.cx + 10} ${p.cy + 18} q 10 9 20 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
  `;
}

// ③ 云朵怪：灰紫色、皱眉坏笑的云朵。
function cloudMonster(frame) {
  const p = { floatA: { dy: 0, sy: 1 }, floatB: { dy: -10, sy: 0.94 }, spit: { dy: 8, sy: 1 } }[frame];
  const base = 206;
  const cloud =
    'M 46 ' + base +
    ' Q 40 160 80 152 Q 86 114 126 122 Q 154 90 184 118 Q 226 122 216 164 Q 234 ' + base + ' 198 ' + base + ' Z';
  const drops =
    frame === 'spit'
      ? `<ellipse cx="150" cy="192" rx="16" ry="12" fill="#4b3a5c" stroke="${INK}" stroke-width="7"/>
         <path d="M 136 220 q 8 14 16 0 q -8 -6 -16 0 Z" fill="#6ec6f0" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
         <path d="M 166 232 q 9 15 18 0 q -9 -6 -18 0 Z" fill="#6ec6f0" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
         <path d="M 122 240 q 7 12 14 0 q -7 -5 -14 0 Z" fill="#6ec6f0" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`
      : '';
  return `
    <g transform="translate(0 ${base + p.dy}) scale(1 ${p.sy}) translate(0 ${-base})">
      ${shape('path', `d="${cloud}"`, '#b3a7cb', {
        sw: 10,
        hatch: 'url(#hatchA)',
        hatchOp: 0.2,
        rim: '#7d6fa0',
        rimOp: 0.32,
        inside: `<path d="M 62 188 q 40 16 86 -2 q 24 -9 48 4" fill="none" stroke="#7d6fa0" stroke-width="10" stroke-opacity="0.4"/>`,
      })}
      ${eye(122, 150, 15, { px: 3 })}
      ${eye(160, 146, 15, { px: 3 })}
      <path d="M 104 126 L 134 142" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
      <path d="M 176 120 L 148 138" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
      <path d="M 124 182 q 22 16 46 -8" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
      ${drops}
    </g>
  `;
}

// ④ 分身史莱姆：橘红色果冻团子。
function splitSlime(frame) {
  const blob = (cx, cy, rx, ry) => {
    const by = cy + ry;
    return (
      `M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx + rx} ${cy} ` +
      `Q ${cx + rx * 0.86} ${by} ${cx + rx * 0.5} ${by} L ${cx - rx * 0.5} ${by} ` +
      `Q ${cx - rx * 0.86} ${by} ${cx - rx} ${cy} Z`
    );
  };
  const one = (cx, cy, rx, ry) =>
    shape('path', `d="${blob(cx, cy, rx, ry)}"`, '#ff7a4d', {
      sw: 10,
      hatch: 'url(#hatchA)',
      hatchOp: 0.22,
      rim: '#c0431f',
      rimOp: 0.3,
      inside: `<ellipse cx="${cx - rx * 0.28}" cy="${cy - ry * 0.3}" rx="${rx * 0.34}" ry="${ry * 0.26}" fill="#ffb894" fill-opacity="0.85"/>`,
    });
  if (frame === 'bigA') {
    return `
      ${one(104, 166, 60, 52)}
      ${eye(106, 160, 12, { px: 3 })}
      ${eye(138, 158, 12, { px: 3 })}
      <path d="M 112 184 q 12 9 24 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    `;
  }
  if (frame === 'bigB') {
    return `
      ${one(104, 158, 54, 58)}
      <path d="M 154 196 q 10 16 2 26 q -12 4 -14 -10 Z" fill="#ff7a4d" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
      ${eye(104, 152, 12, { px: 3 })}
      ${eye(134, 150, 12, { px: 3 })}
      <path d="M 108 176 q 12 9 24 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    `;
  }
  return `
    ${one(84, 188, 44, 32)}
    ${one(188, 196, 32, 26)}
    <path d="M 138 186 l 12 -8 M 146 202 l 14 2 M 138 216 l 10 8" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    ${eye(88, 182, 10, { px: 2 })}
    ${eye(110, 180, 10, { px: 2 })}
    ${eye(192, 190, 9, { px: 2 })}
    ${eye(208, 188, 9, { px: 2 })}
  `;
}

// 小怪图集：3 列 × 4 行，行序与设计稿一致。
function buildEnemyExtraCells() {
  return [
    iceGuard('walkA'),
    iceGuard('walkB'),
    iceGuard('block'),
    springMonster('squash'),
    springMonster('stretch'),
    springMonster('land'),
    cloudMonster('floatA'),
    cloudMonster('floatB'),
    cloudMonster('spit'),
    splitSlime('bigA'),
    splitSlime('bigB'),
    splitSlime('small'),
  ];
}

// ══════════════════════════ 主题平台砖（256×64 设计格，4:1）════════════════════════
// 画法约定（游戏里会横向重复平铺）：
//   上沿约 20% 是白色雪顶落脚线，下面是主题砖身；粗深色轮廓只画在上下沿，
//   左右两端不画竖线，所以能无缝拼接；砖身用中明度，白雪顶与深色描边一眼能看出哪里能站。
const BRICK_W = 256;
const BRICK_H = 64;
const BRICK_SW = 2.2; // 上下沿的粗墨线，约占砖高 3%，和现有 platform-bank 的比例一致

// 雪顶上沿的扇形波浪（周期 64，4 个一组，可无缝平铺）
const brickScallop = () => {
  let d = 'M 0 10';
  for (let i = 0; i < 16; i++) d += ' a 8 8 0 0 1 16 0';
  return d;
};
// 雪底与砖身的分界线（周期 64）
const brickWave = () => {
  let d = 'M 0 15';
  for (let i = 0; i < 4; i++) d += ` Q ${i * 64 + 16} 19 ${i * 64 + 32} 15 Q ${i * 64 + 48} 19 ${i * 64 + 64} 15`;
  return d;
};

// 一条平台砖：top 是顶带颜色（雪顶/冰脊/金属轨），body 是砖身。
// 长条只有 64 单位高，用专门的 crayonStrip 滤镜，抖动幅度和墨线宽度都按长条比例收窄。
function stripTile({ top, body, extra = '', topPath = brickScallop(), wavePath = brickWave(), topFillTo = 22 }) {
  return `
    <g filter="url(#crayonStrip)">
      <path d="${wavePath} L ${BRICK_W} 62 L 0 62 Z" fill="${body}"/>
      <path d="${wavePath} L ${BRICK_W} 62 L 0 62 Z" fill="url(#hatchS)" fill-opacity="0.22"/>
      ${extra}
      <path d="${topPath} L ${BRICK_W} ${topFillTo} L 0 ${topFillTo} Z" fill="${top}"/>
      <path d="${topPath}" fill="none" stroke="${INK}" stroke-width="${BRICK_SW}"/>
      <path d="${wavePath}" fill="none" stroke="${INK}" stroke-width="${BRICK_SW}"/>
      <path d="M 0 62 H ${BRICK_W}" fill="none" stroke="${INK}" stroke-width="${BRICK_SW}"/>
    </g>
  `;
}

// 砖缝：横竖都不贴边，保证横向平铺时不出竖线。
const courses = (shade) => `
  <path d="M 0 38 H ${BRICK_W}" stroke="${shade}" stroke-width="1.4" fill="none"/>
  <path d="M 40 15 V 38 M 120 15 V 38 M 200 15 V 38" stroke="${shade}" stroke-width="1.4" fill="none"/>
  <path d="M 80 38 V 62 M 164 38 V 62 M 236 38 V 62" stroke="${shade}" stroke-width="1.4" fill="none"/>
`;

// 五块主题砖：蓝灰城堡石砖 / 薄荷绿奶黄糖果砖 / 薰衣草紫云朵砖 / 暖红褐岩石砖 / 靛蓝星点石砖。
function platformBricks() {
  const castle = stripTile({
    top: '#fffdf6',
    body: '#7c92b8',
    extra: courses('#5d7398'),
  });
  const candy = stripTile({
    top: '#fff6e0',
    body: '#a8dfc0',
    extra: `
      <rect x="24" y="13" width="42" height="51" rx="7" fill="#ffe9a8"/>
      <rect x="104" y="13" width="42" height="51" rx="7" fill="#ffe9a8"/>
      <rect x="184" y="13" width="42" height="51" rx="7" fill="#ffe9a8"/>
      <path d="M 0 38 H ${BRICK_W}" stroke="#7fc7a4" stroke-width="1.4" fill="none"/>`,
  });
  const cloud = stripTile({
    top: '#fffdf6',
    body: '#c3aeee',
    extra: `
      <path d="M 6 34 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0 a 14 14 0 0 1 28 0"
            fill="#e6d9fa" stroke="#9d84d4" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M 0 46 H ${BRICK_W}" stroke="#9d84d4" stroke-width="1.4" fill="none"/>`,
  });
  const rock = stripTile({
    top: '#fff6ea',
    body: '#b5714d',
    extra: `
      <path d="M 6 17 L 54 17 L 40 44 L 2 44 Z" fill="#96583a"/>
      <path d="M 70 17 L 128 17 L 142 44 L 84 44 Z" fill="#c98a62"/>
      <path d="M 150 17 L 196 17 L 210 44 L 162 44 Z" fill="#96583a"/>
      <path d="M 0 46 H ${BRICK_W}" stroke="#8a5136" stroke-width="1.4" fill="none"/>
      <path d="M 96 48 L 118 60 M 198 48 L 216 58" stroke="#8a5136" stroke-width="1.3" fill="none"/>`,
  });
  const star = stripTile({
    top: '#fffdf6',
    body: '#3f4d8f',
    extra:
      star4(40, 40, 8, '#ffe9a8') +
      star4(96, 30, 6.5, '#ffe9a8') +
      star4(140, 46, 7, '#ffe9a8') +
      star4(186, 32, 6.5, '#ffe9a8') +
      star4(226, 48, 8, '#ffe9a8') +
      star4(66, 56, 5.5, '#ffe9a8'),
  });
  return [
    { id: 'platform-1', name: '城堡石砖', body: castle },
    { id: 'platform-2', name: '糖果砖', body: candy },
    { id: 'platform-3', name: '云朵砖', body: cloud },
    { id: 'platform-4', name: '岩石砖', body: rock },
    { id: 'platform-5', name: '星点石砖', body: star },
  ];
}

// ══════════════════════════ 机关长条（256×64 设计格，4:1）════════════════════════
// 一排小圆弧拼成的起伏上沿（周期可整除 256，便于横向平铺）。
const bumpyTop = (x0, x1, step, base, apex) => {
  let d = `M ${x0} ${base}`;
  for (let x = x0; x < x1 - 0.5; x += step) {
    d += ` q ${(step / 2).toFixed(1)} ${(2 * apex - base).toFixed(1)} ${step} 0`;
  }
  return d;
};

// 小齿轮（长条里用，线宽按长条比例收窄）
const cogSmall = (cx, cy, r, fill, dark) => {
  const teeth = 8;
  const pt = (a, rr) => `${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  let d = `M ${pt(0, r * 1.04)}`;
  for (let i = 0; i < teeth; i++) {
    const a1 = ((i + 0.16) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.84) / teeth) * Math.PI * 2;
    d += ` L ${pt(a1, r * 1.38)} L ${pt(a2, r * 1.38)} L ${pt(a3, r * 1.04)}`;
  }
  return `<path d="${d} Z" fill="${fill}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="${(r * 0.44).toFixed(1)}" fill="${dark}" fill-opacity="0.35"/>
    <circle cx="${cx}" cy="${cy}" r="${(r * 0.18).toFixed(1)}" fill="${dark}" fill-opacity="0.55"/>`;
};

function gimmickTiles() {
  // ① 有明显裂纹的浅蓝碎冰平台
  const ice = stripTile({
    top: '#eaf7ff',
    body: '#a9d6f2',
    extra: `
      <path d="M 38 18 L 58 30 L 46 42 L 72 58" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 58 30 L 82 25" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M 150 18 L 139 32 L 165 43 L 153 59" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 139 32 L 118 27" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M 214 20 L 201 32 L 221 43" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 22 42 L 34 47 M 96 22 L 106 34" fill="none" stroke="#7fb4d8" stroke-width="2" stroke-linecap="round"/>`,
  });
  // ② 黄铜齿轮加木头、带雪顶的升降台
  const lift = stripTile({
    top: '#fffdf6',
    body: '#c08a4e',
    extra: `
      <path d="M 0 38 H ${BRICK_W}" stroke="#96632f" stroke-width="1.4" fill="none"/>
      <path d="M 26 15 V 62 M 190 15 V 62" stroke="#96632f" stroke-width="1.4" fill="none"/>
      ${cogSmall(128, 40, 15, '#e3b04a', '#9a6d18')}`,
  });
  // ③ 灰色传送带，带白色箭头
  const belt = stripTile({
    top: '#e9ecf2',
    body: '#7d8494',
    extra: `
      <path d="M 0 36 H ${BRICK_W}" stroke="#5d6373" stroke-width="1.4" fill="none"/>
      <path d="M 30 24 L 46 37 L 30 50" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="square" stroke-linejoin="miter"/>
      <path d="M 104 24 L 120 37 L 104 50" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="square" stroke-linejoin="miter"/>
      <path d="M 178 24 L 194 37 L 178 50" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="square" stroke-linejoin="miter"/>`,
  });
  // ④ 软绵绵的白色弹簧云垫（顶上是白云，下面是弹簧）
  // 一整朵云：三段大半圆互相叠压，轮廓连成一体
  const cloudShape = 'M 30 34 a 40 40 0 0 1 64 0 a 40 40 0 0 1 64 0 a 40 40 0 0 1 64 0 L 222 34 Z';
  const coil =
    'M 86 33 Q 107 24 128 33 Q 149 42 170 33 ' +
    'M 94 41 Q 112 33 130 41 Q 148 49 162 43 ' +
    'M 102 49 Q 117 43 132 49';
  const springPad = `
    <g filter="url(#crayonStrip)">
      <path d="${coil}" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="${coil}" fill="none" stroke="#9aa3b5" stroke-width="1.6" stroke-linecap="round"/>
      <path d="${cloudShape}" fill="#f4f9ff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M 0 58 H ${BRICK_W}" fill="none" stroke="${INK}" stroke-width="2.2"/>
    </g>
  `;
  // ⑤ 冒泡的橙红岩浆表面
  const magmaTop = bumpyTop(0, 256, 32, 12, 3);
  const magma = stripTile({
    top: '#ffa23a',
    body: '#c8431f',
    topPath: magmaTop,
    wavePath: 'M 0 22 Q 32 26 64 22 T 128 22 T 192 22 T 256 22',
    topFillTo: 26,
    extra: `
      <path d="M 16 26 q 16 -12 32 0 q 16 12 32 0 q 16 -12 32 0 q 16 12 32 0 q 16 -12 32 0 q 16 12 32 0 q 16 -12 32 0 q 16 12 32 0"
            fill="#ffcf5c" fill-opacity="0.9" stroke="#e0751f" stroke-width="1.4"/>
      <circle cx="58" cy="44" r="5" fill="#ffb347" stroke="#8f2a0e" stroke-width="1.6"/>
      <circle cx="150" cy="48" r="6.5" fill="#ffb347" stroke="#8f2a0e" stroke-width="1.6"/>
      <circle cx="212" cy="40" r="4" fill="#ffb347" stroke="#8f2a0e" stroke-width="1.6"/>
      <path d="M 20 58 H 236" stroke="#8f2a0e" stroke-width="1.6" fill="none"/>`,
  });
  return [
    { id: '碎冰', body: ice },
    { id: '升降台', body: lift },
    { id: '传送带', body: belt },
    { id: '弹簧云', body: springPad },
    { id: '岩浆', body: magma },
  ];
}

// ══════════════════════════ 新道具（256×256 设计格）════════════════════════
const swirlStroke = (d) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="21" stroke-linecap="round"/>
   <path d="${d}" fill="none" stroke="#f6fbff" stroke-width="13" stroke-linecap="round"/>`;

const windVortex = () =>
  `
    <path d="M 54 70 Q 128 28 202 70 C 194 116 166 158 142 190 Q 128 208 114 190 C 90 158 62 116 54 70 Z"
          fill="#f6fbff" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>
    <path d="M 70 76 q 58 -30 116 2 q 32 18 20 44 q -12 24 -36 16 q -18 -8 -12 -24 q 6 -14 22 -8"
          fill="none" stroke="#a9bdd4" stroke-width="7" stroke-linecap="round"/>
    <path d="M 104 116 q 26 -14 50 0 q 16 10 6 22" fill="none" stroke="#a9bdd4" stroke-width="6" stroke-linecap="round"/>`;

const volcano = (erupt) => {
  const cone = `
    <path d="M 40 220 L 106 84 L 150 84 L 216 220 Z" fill="#4b3a44" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>
    <ellipse cx="128" cy="84" rx="22" ry="9" fill="#ff7a2c" stroke="${INK}" stroke-width="8"/>
    <path d="M 112 96 L 104 150 L 118 148 L 110 200" fill="none" stroke="#ff8a3c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 146 98 L 154 146 L 142 144 L 150 190" fill="none" stroke="#ff8a3c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 74 214 L 106 88 M 182 214 L 150 88" stroke="#382a33" stroke-width="5" fill="none"/>`;
  const fire =
    erupt === 'erupt'
      ? `<path d="M 104 92 C 98 60 118 42 128 22 C 140 46 162 58 154 92 C 146 74 110 74 104 92 Z"
              fill="#ff6a2c" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
         <path d="M 118 88 C 116 66 126 54 130 42 C 136 56 142 66 138 88 Z" fill="#ffd23a" stroke="none"/>`
      : '';
  return cone + fire;
};

const crayonFlame = () =>
  `
    <path d="M 62 222 C 56 156 90 124 114 158 C 106 96 138 60 150 34 C 164 76 198 96 196 152 C 218 126 240 152 232 222 Z"
          fill="#ff6a2c" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>
    <path d="M 96 222 C 92 178 116 156 130 122 C 142 160 172 176 168 222 Z" fill="#ffd23a" stroke="#ffe99a" stroke-width="6" stroke-linejoin="round"/>
    <path d="M 76 186 q 4 -18 16 -30" fill="none" stroke="#ffe0a8" stroke-width="7" stroke-linecap="round"/>`;

const rainbowBall = () => {
  const stripes = ['#ff6b6b', '#ff9f43', '#ffd93d', '#6bcb77', '#4d96ff', '#b983ff'];
  const id = 'rb' + shapeSeq++;
  return `
    <clipPath id="${id}"><circle cx="128" cy="128" r="86"/></clipPath>
    <circle cx="128" cy="128" r="86" fill="#fffdf6"/>
    <g clip-path="url(#${id})">
      <g transform="rotate(-28 128 128)">
        ${stripes
          .map((c, i) => `<rect x="${20 + i * 30}" y="20" width="30" height="220" fill="${c}"/>`)
          .join('')}
      </g>
      <ellipse cx="98" cy="86" rx="34" ry="24" fill="#ffffff" fill-opacity="0.4" transform="rotate(-24 98 86)"/>
    </g>
    <circle cx="128" cy="128" r="86" fill="none" stroke="${INK}" stroke-width="11"/>
  `;
};

const rescueSnowman = () =>
  `
    <path d="M 150 214 Q 214 212 216 178 Q 218 146 178 140 Q 136 134 120 160 Q 104 186 150 214 Z"
          fill="#f6fbff" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>
    <circle cx="88" cy="132" r="42" fill="#f6fbff" stroke="${INK}" stroke-width="11"/>
    <path d="M 108 104 q 30 18 22 44 q -8 24 -30 34 q 12 -30 8 -78 Z" fill="#e8503f" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M 118 128 q 22 26 6 56" fill="none" stroke="#e8503f" stroke-width="16" stroke-linecap="round"/>
    <path d="M 118 128 q 22 26 6 56" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.35"/>
    <circle cx="80" cy="120" r="7" fill="${INK}"/>
    <circle cx="102" cy="116" r="7" fill="${INK}"/>
    <path d="M 108 136 L 132 142 L 108 150 Z" fill="#ff8a2a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
    <path d="M 78 156 q 10 8 20 2" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M 176 138 L 176 78" stroke="#7a5a3a" stroke-width="7" stroke-linecap="round"/>
    <path d="M 176 80 L 216 92 L 176 104 Z" fill="#e8503f" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
  `;

function gimmickSprites() {
  return [
    { id: '风口', body: windVortex() },
    { id: '喷火口', body: volcano('idle') },
    { id: '火焰', body: crayonFlame() },
    { id: '彩虹雪球', body: rainbowBall() },
    { id: '救援雪人', body: rescueSnowman() },
    { id: '喷发', body: volcano('erupt') },
  ];
}

// ══════════════════════════ 设计稿拼版 ═════════════════════════
const GUTTER = 172; // 左侧标题栏：容得下最长的小怪名「分身史莱姆」（5 个字 × 30）

function buildEnemiesMock() {
  const cells = buildEnemyExtraCells();
  const names = ['冰盾兵', '弹簧怪', '云朵怪', '分身史莱姆'];
  const w = GUTTER + 3 * CELL;
  const h = 4 * CELL;
  let body = `<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>`;
  for (let i = 0; i <= 3; i++) body += `<path d="M ${GUTTER + i * CELL} 0 V ${h}" stroke="#ececec" stroke-width="1.5" fill="none"/>`;
  for (let j = 0; j <= 4; j++) body += `<path d="M ${GUTTER} ${j * CELL} H ${w}" stroke="#ececec" stroke-width="1.5" fill="none"/>`;
  cells.forEach((c, i) => {
    body += W(GUTTER + (i % 3) * CELL, Math.floor(i / 3) * CELL, c);
  });
  names.forEach((n, r) => {
    body += label(GUTTER / 2, r * CELL + CELL / 2 + 11, n, 30);
  });
  return doc(w, h, body);
}

function buildPlatformsMock() {
  const bricks = platformBricks();
  const w = GUTTER + BRICK_W;
  const h = 5 * BRICK_H;
  let body = `<rect x="0" y="0" width="${w}" height="${h}" fill="#f1efe7"/>`;
  bricks.forEach((b, i) => {
    body += `<g transform="translate(${GUTTER} ${i * BRICK_H})" filter="url(#crayon)">${b.body}</g>`;
    body += label(GUTTER / 2, i * BRICK_H + BRICK_H / 2 + 9, b.name, 26);
  });
  return doc(w, h, body);
}

function buildGimmicksMock() {
  const tiles = gimmickTiles();
  const sprites = gimmickSprites();
  const TILE_SCALE = 3;
  const tileW = BRICK_W * TILE_SCALE; // 768
  const tileH = BRICK_H * TILE_SCALE; // 192
  const labelH = 36;
  const spriteCell = CELL;
  const rowH = spriteCell + labelH;
  const w = GUTTER + tileW;
  const h = 5 * tileH + 2 * rowH;
  let body = `<rect x="0" y="0" width="${w}" height="${h}" fill="#f1efe7"/>`;
  tiles.forEach((t, i) => {
    body += `<g transform="translate(${GUTTER} ${i * tileH}) scale(${TILE_SCALE})" filter="url(#crayon)">${t.body}</g>`;
    body += label(GUTTER / 2, i * tileH + tileH / 2 + 9, t.id, 28);
  });
  const top = 5 * tileH;
  sprites.forEach((s, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = GUTTER + col * spriteCell;
    const y = top + row * rowH;
    body += `<g transform="translate(${x} ${y})" filter="url(#crayon)">${s.body}</g>`;
    body += label(x + spriteCell / 2, y + spriteCell + 26, s.id, 26);
  });
  return doc(w, h, body);
}

function fieldDoc(kind) {
  const body = kind === 2 ? field2() : kind === 3 ? field3() : kind === 4 ? field4() : field5();
  return doc(FIELD_W, FIELD_H, `<g filter="url(#paper)">${body}</g>`);
}

// ══════════════════════════ 输出 ═════════════════════════
const t0 = Date.now();
if (!FINAL) {
  // 默认模式：只出设计稿图，不碰 public/。
  await renderJpg(fieldDoc(2), join(DOC_OUT, 'field-2-mock-v3.jpg'), 5);
  await renderJpg(fieldDoc(3), join(DOC_OUT, 'field-3-mock-v3.jpg'), 5);
  await renderJpg(fieldDoc(4), join(DOC_OUT, 'field-4-mock-v3.jpg'), 5);
  await renderJpg(fieldDoc(5), join(DOC_OUT, 'field-5-mock-v3.jpg'), 5);
  await renderJpg(buildEnemiesMock(), join(DOC_OUT, 'enemies-extra-mock-v3.jpg'), 2.5);
  await renderJpg(buildPlatformsMock(), join(DOC_OUT, 'platforms-mock-v3.jpg'), 6);
  await renderJpg(buildGimmicksMock(), join(DOC_OUT, 'gimmicks-mock-v3.jpg'), 2.5);
  console.log('设计稿已生成到', DOC_OUT, '（未改动 public/）');
} else {
  // --final：生成进游戏用的图集。加 --only=… 只生成指定的几张。
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const want = (name) => !only || only.has(name);
  if (want('fields')) {
    for (let i = 2; i <= 5; i++) {
      await renderWebp(fieldDoc(i), join(OUT, `field-${i}.webp`), 8);
    }
  }
  if (want('enemies-extra')) await renderAtlas(buildEnemyExtraCells(), 3, 4, join(OUT, 'enemies-extra.webp'));
  if (want('platforms')) {
    for (const b of platformBricks()) {
      await renderWebp(doc(BRICK_W, BRICK_H, b.body), join(OUT, `${b.id}.webp`), 18);
    }
  }
  if (want('gimmick-tiles')) await renderGrid(gimmickTiles().map((t) => t.body), 1, 5, BRICK_W, BRICK_H, 8, join(OUT, 'gimmick-tiles.webp'));
  if (want('gimmick-sprites')) await renderAtlas(gimmickSprites().map((s) => s.body), 3, 2, join(OUT, 'gimmick-sprites.webp'));
  console.log('游戏图集已生成到', OUT, only ? `（只生成：${[...only].join('、')}）` : '');
}
console.log('耗时', ((Date.now() - t0) / 1000).toFixed(1), '秒');
