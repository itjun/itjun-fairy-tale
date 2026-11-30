#!/usr/bin/env node
/**
 * 生成《小雪人姐妹》彩笔风格透明图集与五大主题背景、标题/结局插画及分镜总览图。
 * 网格对齐：characters(5x4)、enemies(5x4)、items(5x4) 为 5120x4096（单格 1024x1024，设计坐标 256x256 的 4 倍）；
 * bosses(4x4) 为 4096x4096；背景 2560x1920、标题与结局 2560x1920；平台 4608x1152；墙体 512x512。
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { snowballGraphic } from './snow-sisters-art-redraw.mjs';

const OUT = 'public/snow-sisters';
const DOC_OUT = 'docs/design/snow-sisters';
// 冒险游戏里已有的彩笔原画素材：姐姐（红裙）给 1P，妹妹（紫裙）给 2P。
const ADVENTURE_ART = 'public/assets';
mkdirSync(OUT, { recursive: true });
mkdirSync(DOC_OUT, { recursive: true });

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
  <filter id="paper" x="0%" y="0%" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="4" seed="11" result="n"/>
    <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.08 0" in="n" result="grain"/>
    <feComposite in="grain" in2="SourceGraphic" operator="atop"/>
  </filter>
`;

const W = (x = 0, y = 0, body = '') =>
  `<g transform="translate(${x} ${y})" filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;

// 把冒险游戏的原画姐妹处理成图集素材（2026-11-30 确认：程序化加粗墨线 + 拆腿走路）。
// 1. 墨线加粗：每个墨线像素向四周扩一圈，小图在游戏里也能看清线条；只改墨线，不动彩色裙子。
// 2. 拆腿：裙摆以下的墨线分成左右两条腿，各自绕髋部旋转，合成走路的左右两帧。
const SIS_PX = 928;
const SIS_INK_MAX = 96; // 墨线：RGB 最大通道低于此值
const SIS_LINE_RADIUS = 6; // 墨线加粗半径（928 像素坐标）
const SIS_WALK_ANGLE = 0.36; // 约 20°，腿摆动的幅度
let SISTER_DEFS = '';

async function sisterRaster(file) {
  const { data, info } = await sharp(join(ADVENTURE_ART, file))
    .resize(SIS_PX, SIS_PX, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { px: new Uint8ClampedArray(data), w: info.width, h: info.height };
}

const isInk = (px, i) => px[i + 3] >= 128 && Math.max(px[i], px[i + 1], px[i + 2]) < SIS_INK_MAX;
const isColor = (px, i) =>
  px[i + 3] >= 128 && Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) > 60;

// 2P 妹妹须是紫裙（项目约定）。2026-11-29 的原画已改成粉红，这里按原紫色（e486765 版本，约 168,64,220）
// 保留原画明暗重新着色；1P 姐姐的红裙不动。
const SISTER_DRESS = { 2: [168, 64, 220] };
function recolorDress({ px, w, h }, [tr, tg, tb]) {
  const lum = (i) => 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
  let sum = 0;
  let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (!isColor(px, i)) continue;
    sum += lum(i);
    n++;
  }
  const mean = sum / Math.max(1, n);
  for (let i = 0; i < px.length; i += 4) {
    if (!isColor(px, i)) continue;
    const k = lum(i) / mean;
    px[i] = Math.min(255, tr * k);
    px[i + 1] = Math.min(255, tg * k);
    px[i + 2] = Math.min(255, tb * k);
  }
  return { px, w, h };
}

function thickenInk({ px, w, h }, radius) {
  const out = new Uint8ClampedArray(px);
  const offsets = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) offsets.push([dx, dy]);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!isInk(px, i)) continue;
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = (ny * w + nx) * 4;
        if (isInk(px, j)) continue;
        out[j] = px[i];
        out[j + 1] = px[i + 1];
        out[j + 2] = px[i + 2];
        out[j + 3] = 255;
      }
    }
  }
  return { px: out, w, h };
}

// 找出裙摆底边与两条腿。返回腿的归属（1 左腿、2 右腿）和髋部支点。
function splitLegs({ px, w, h }) {
  let redMaxY = 0;
  let dressSum = 0;
  let dressCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!isColor(px, i)) continue;
      redMaxY = Math.max(redMaxY, y);
      dressSum += x;
      dressCount++;
    }
  }
  const dressX = dressSum / dressCount;
  const legTop = redMaxY + Math.round(h * 0.035); // 裙摆底边的墨线之下才算腿
  const owner = new Uint8Array(w * h);
  const hip = { 1: { sum: 0, n: 0 }, 2: { sum: 0, n: 0 } };
  for (let y = legTop; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 128) continue;
      const side = x < dressX ? 1 : 2;
      owner[y * w + x] = side;
      if (y < legTop + h * 0.06) {
        hip[side].sum += x;
        hip[side].n++;
      }
    }
  }
  return {
    owner,
    legTop,
    pivot: {
      1: { x: hip[1].sum / Math.max(1, hip[1].n), y: legTop },
      2: { x: hip[2].sum / Math.max(1, hip[2].n), y: legTop },
    },
  };
}

// 取出某一条腿的像素层（其余位置透明）。
function legLayer({ px, w, h }, owner, side) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    if (owner[p] !== side) continue;
    out.set(px.subarray(p * 4, p * 4 + 4), p * 4);
  }
  return { px: out, w, h };
}

// 绕支点旋转一层像素（逆向映射 + 双线性采样，颜色按透明度加权，边缘不发黑）。
function rotateLayer({ px, w, h }, pivot, angle) {
  const out = new Uint8ClampedArray(w * h * 4);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - pivot.x;
      const dy = y - pivot.y;
      const sx = pivot.x + dx * c + dy * s;
      const sy = pivot.y - dx * s + dy * c;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [xx, yy, wt] of [
        [x0, y0, (1 - fx) * (1 - fy)],
        [x0 + 1, y0, fx * (1 - fy)],
        [x0, y0 + 1, (1 - fx) * fy],
        [x0 + 1, y0 + 1, fx * fy],
      ]) {
        if (wt === 0 || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const i = (yy * w + xx) * 4;
        const aw = (px[i + 3] / 255) * wt;
        r += px[i] * aw;
        g += px[i + 1] * aw;
        b += px[i + 2] * aw;
        a += aw;
      }
      if (a <= 0) continue;
      const o = (y * w + x) * 4;
      out[o] = r / a;
      out[o + 1] = g / a;
      out[o + 2] = b / a;
      out[o + 3] = a * 255;
    }
  }
  return { px: out, w, h };
}

// 普通的 src-over 叠加。
function overInto(dst, src) {
  for (let i = 0; i < dst.px.length; i += 4) {
    const sa = src.px[i + 3] / 255;
    if (sa <= 0) continue;
    const da = dst.px[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    for (let c = 0; c < 3; c++) {
      dst.px[i + c] = (src.px[i + c] * sa + dst.px[i + c] * da * (1 - sa)) / oa;
    }
    dst.px[i + 3] = oa * 255;
  }
}

// 走路帧：左腿绕髋部摆 +angle、右腿摆 -angle（另一帧反过来）；身体本身不动。
function composeWalk(body, legs, angle) {
  const { w, h } = body;
  const base = { px: new Uint8ClampedArray(body.px), w, h };
  for (let p = 0; p < w * h; p++) {
    if (legs.owner[p]) base.px[p * 4 + 3] = 0;
  }
  overInto(base, rotateLayer(legLayer(body, legs.owner, 1), legs.pivot[1], angle));
  overInto(base, rotateLayer(legLayer(body, legs.owner, 2), legs.pivot[2], -angle));
  return base;
}

async function registerSister(side, kind, { px, w, h }) {
  const buf = await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
  const id = `sis-${side}-${kind}`;
  SISTER_DEFS += `<image id="${id}" x="0" y="0" width="232" height="232" href="data:image/png;base64,${buf.toString('base64')}"/>`;
  return id;
}

async function loadSisterArt(side, prefix) {
  const prepare = async (file) => {
    const img = await sisterRaster(file);
    return thickenInk(SISTER_DRESS[side] ? recolorDress(img, SISTER_DRESS[side]) : img, SIS_LINE_RADIUS);
  };
  const idle = await prepare(`${prefix}-player.png`);
  const attack = await prepare(`${prefix}-attack.png`);
  const legs = splitLegs(idle);
  return {
    idle: await registerSister(side, 'idle', idle),
    attack: await registerSister(side, 'attack', attack),
    walkL: await registerSister(side, 'walkL', composeWalk(idle, legs, SIS_WALK_ANGLE)),
    walkR: await registerSister(side, 'walkR', composeWalk(idle, legs, -SIS_WALK_ANGLE)),
  };
}

// 原画姐妹只在 <defs> 里放一份，各格用 <use> 引用，输出时按 4 倍分辨率渲染。
const SISTER_ART = {
  1: await loadSisterArt(1, 'sister'),
  2: await loadSisterArt(2, 'little'),
};

// 以脚底为轴的姐妹姿态（坐标为 256 格内的格子坐标）。
// 站、走、跳、投、大雪球、融化等姿态都用原画素材加形变完成，不再画通用雪人。
function sisterArt(side, pose, { melt = 0 } = {}) {
  const art = SISTER_ART[side];
  const img = (id) => `<use href="#${id}" x="12" y="12"/>`;
  const at = (transform, inner) => `<g transform="${transform}">${inner}</g>`;
  const pivot = (scale, lift = 0) =>
    `translate(128 238) scale(${scale}) translate(-128 -238) translate(0 ${-lift})`;
  if (melt > 0) {
    const sy = melt === 1 ? 0.72 : 0.45;
    return `
      <ellipse cx="128" cy="236" rx="${melt === 1 ? 92 : 80}" ry="20" fill="#dff4ff" stroke="${INK}" stroke-width="8"/>
      ${at(`translate(128 238) scale(1.12 ${sy}) translate(-128 -238)`, img(art.idle))}`;
  }
  const ball = (size) => at(`translate(128 206) scale(${size}) translate(-128 -128)`, snowballGraphic('#eef8ff', '#a8d8f8'));
  switch (pose) {
    case 'walk1':
      return img(art.walkL);
    case 'walk2':
      return img(art.walkR);
    case 'jump':
      return at(pivot('0.97 1.05', 10), img(art.idle));
    case 'throw':
      return img(art.attack);
    case 'giant':
      return at(pivot(1.12), img(art.idle)) + ball(0.6);
    case 'giantJump':
      return at(pivot(1.12, 10), img(art.idle)) + ball(0.6);
    case 'doll':
      return ball(1) + at(pivot(0.5), img(art.idle));
    default:
      return img(art.idle);
  }
}

function buildCharactersCells() {
  // 1P 姐姐 0–9、2P 妹妹 10–17，姿态顺序与引擎的 cell 索引一致。
  const sideCells = (side) => [
    sisterArt(side, 'idle'),
    sisterArt(side, 'walk1'),
    sisterArt(side, 'walk2'),
    sisterArt(side, 'jump'),
    sisterArt(side, 'throw'),
    sisterArt(side, 'giant'),
    sisterArt(side, 'giantJump'),
    sisterArt(side, 'melt', { melt: 1 }),
    sisterArt(side, 'melt', { melt: 2 }),
    sisterArt(side, 'doll'),
  ];
  const cells = [
    ...sideCells(1),
    ...sideCells(2).slice(0, 8),
    // 18: 雪片弹丸
    `<ellipse cx="128" cy="128" rx="54" ry="38" fill="#ffffff" stroke="${INK}" stroke-width="9"/>
     <circle cx="110" cy="118" r="14" fill="#bff0ff"/>
     <circle cx="144" cy="134" r="10" fill="#bff0ff"/>`,
    // 19: 白色雪球
    snowballGraphic('#eef8ff', '#a8d8f8', '#ffffff'),
  ];
  // 原画姐妹已是彩笔图，不再套蜡笔抖动滤镜；雪球和弹丸仍保留手绘抖动。
  return cells.map((body, i) => (i < 18 ? `<g>${body}</g>` : W(0, 0, body)));
}

function monster({ body, horns = '', eyes = 'angry', limbs = 0, extra = '' }) {
  const l = limbs === 1 ? -10 : limbs === 2 ? 10 : 0;
  return `
    ${horns}
    <ellipse cx="${102 + l}" cy="204" rx="18" ry="12" fill="#ffd166" stroke="${INK}" stroke-width="8"/>
    <ellipse cx="${154 - l}" cy="204" rx="18" ry="12" fill="#ffd166" stroke="${INK}" stroke-width="8"/>
    ${body}
    ${
      eyes === 'angry'
        ? `<circle cx="106" cy="116" r="12" fill="#fff"/><circle cx="150" cy="116" r="12" fill="#fff"/>
           <circle cx="108" cy="117" r="6" fill="${INK}"/><circle cx="148" cy="117" r="6" fill="${INK}"/>
           <path d="M90 98 L118 106 M166 98 L138 106" stroke="${INK}" stroke-width="7"/>`
        : `<circle cx="108" cy="116" r="10" fill="#fff"/><circle cx="148" cy="116" r="10" fill="#fff"/>
           <circle cx="108" cy="116" r="5" fill="${INK}"/><circle cx="148" cy="116" r="5" fill="${INK}"/>`
    }
    ${extra}
  `;
}

// 设计稿切格：2026-11-30 确认的 v2 草稿（FC 原版造型，彩笔粗描边，普通状态不戴雪帽）。
// 怪物、BOSS、道具共用同一流程：按格裁切、去掉与边缘相连的白底、只保留最大的一块图形
// （相邻格子的溢出会成为孤立碎片），再等比放进正方形格子，不拉伸。
const ENEMY_MOCK = join(DOC_OUT, 'enemy-mock-v2.jpg');
const ENEMY_MOCK_COLS = 4;
const ENEMY_MOCK_ROWS = 3;
// 怪物草稿格子编号（行优先）：0 紫魔怪、1 黄猴、2 喷火绿怪、3 蓝旋风、4 火焰怪、5 独角怪、
// 6 蓝蝙蝠、7 相扑手、8 蓝笑脸字母怪、9 南瓜头、10 幽灵。
// 每个图集格对应的 view.js enemySpriteIndex：[草稿格, 变形]。
const ENEMY_FRAME_SOURCES = [
  [0, 'base'], [0, 'squash'], [0, 'lean'],
  [1, 'base'], [1, 'squash'],
  [2, 'base'], [2, 'squash'],
  [3, 'base'], [3, 'spin'],
  [4, 'base'], [4, 'squash'],
  [5, 'base'], [5, 'lean'],
  [6, 'base'], [6, 'squash'],
  [7, 'base'],
  [8, 'base'], [8, 'squash'],
  [9, 'base'],
  [10, 'base'],
];
const ENEMY_FRAME_TRANSFORM = {
  base: { scaleX: 1, scaleY: 1, angle: 0 },
  squash: { scaleX: 1.04, scaleY: 0.96, angle: 0 },
  lean: { scaleX: 1, scaleY: 1, angle: 8 },
  spin: { scaleX: 1, scaleY: 1, angle: 12 },
};
// 格内图形 232 单位，外边 12 单位留白；栅格按 4 倍输出。
const RASTER_INNER = 232;
const RASTER_MARGIN = 12;
const WHITE_BG_MIN = 228; // 草稿白底（JPEG 有轻微噪点）的下限。

// 从格子四边出发，把与边缘相连的近白像素设为透明；怪物内部的白色（雪球、白幽灵的眼白）不连到边缘，保留。
function clearEdgeWhite(raw, w, h) {
  const isWhite = (i) => raw[i] >= WHITE_BG_MIN && raw[i + 1] >= WHITE_BG_MIN && raw[i + 2] >= WHITE_BG_MIN;
  const seen = new Uint8Array(w * h);
  const queue = [];
  const push = (x, y) => {
    const p = y * w + x;
    if (seen[p]) return;
    seen[p] = 1;
    if (isWhite(p * 4)) queue.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (queue.length) {
    const p = queue.pop();
    raw[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
}

// 只保留最大的一块不透明图形：草稿里相邻格子的火焰会溢进裁切范围，成为孤立的小碎片，这里一并去掉。
function keepMainShape(raw, w, h) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || raw[start * 4 + 3] === 0) continue;
    const id = sizes.length;
    let size = 0;
    const queue = [start];
    label[start] = id;
    while (queue.length) {
      const p = queue.pop();
      size++;
      const x = p % w;
      const y = (p - x) / w;
      const neighbours = [];
      if (x > 0) neighbours.push(p - 1);
      if (x < w - 1) neighbours.push(p + 1);
      if (y > 0) neighbours.push(p - w);
      if (y < h - 1) neighbours.push(p + w);
      for (const q of neighbours) {
        if (label[q] === -1 && raw[q * 4 + 3] !== 0) {
          label[q] = id;
          queue.push(q);
        }
      }
    }
    sizes.push(size);
  }
  if (!sizes.length) return;
  const largest = Math.max(...sizes);
  for (let p = 0; p < w * h; p++) {
    if (label[p] !== -1 && sizes[label[p]] < largest * 0.15) raw[p * 4 + 3] = 0;
  }
}

// 把设计稿切成 cols × rows 格，返回每格的 RGBA 原始像素（已去白底、保留主体）。
async function loadMockGrid(path, cols, rows) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cellW = Math.floor(info.width / cols);
  const cellH = Math.floor(info.height / rows);
  return Array.from({ length: cols * rows }, (_, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const raw = Buffer.alloc(cellW * cellH * 4);
    for (let y = 0; y < cellH; y++) {
      const start = ((row * cellH + y) * info.width + col * cellW) * 4;
      data.copy(raw, y * cellW * 4, start, start + cellW * 4);
    }
    clearEdgeWhite(raw, cellW, cellH);
    keepMainShape(raw, cellW, cellH);
    return { raw, w: cellW, h: cellH };
  });
}

// 对一格做轻微拉伸与旋转（动画帧用），返回新的 RGBA 原始像素。
async function transformRaster(cell, { scaleX = 1, scaleY = 1, angle = 0 }) {
  let image = sharp(cell.raw, { raw: { width: cell.w, height: cell.h, channels: 4 } });
  if (scaleX !== 1 || scaleY !== 1) image = image.resize(Math.round(cell.w * scaleX), Math.round(cell.h * scaleY));
  if (angle) image = image.rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { raw: data, w: info.width, h: info.height };
}

// 一格草稿等比放进正方形格子（保持比例），嵌进统一的彩笔滤镜格子。
async function rasterCell({ raw, w, h }) {
  const px = RASTER_INNER * 4;
  const png = await sharp(raw, { raw: { width: w, height: h, channels: 4 } })
    .resize(px, px, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .png()
    .toBuffer();
  const href = `data:image/png;base64,${png.toString('base64')}`;
  return W(0, 0, `<image x="${RASTER_MARGIN}" y="${RASTER_MARGIN}" width="${RASTER_INNER}" height="${RASTER_INNER}" href="${href}"/>`);
}

async function buildEnemyCells() {
  const sources = await loadMockGrid(ENEMY_MOCK, ENEMY_MOCK_COLS, ENEMY_MOCK_ROWS);
  return Promise.all(
    ENEMY_FRAME_SOURCES.map(async ([sourceIndex, variant]) =>
      rasterCell(await transformRaster(sources[sourceIndex], ENEMY_FRAME_TRANSFORM[variant])),
    ),
  );
}

// BOSS 草稿 4×4，格子顺序与 view.js 的 bIdx 一一对应：
// 0 鳄鱼落地、1 鳄鱼空中、2 小刺怪、3 大鼻蛙（背炸弹）、4 张口蛙、5 炮弹乔、
// 6～8 三阶段双怪鸟（黄、粉、蓝）、9 斑纹蛋怪、10 绿大鼻怪、11 紫大鼻怪（时间模式）、
// 12 火焰怪、13 右向石柱、14 左向石柱、15 红球国王（开场掠走公主的大魔王）。
const BOSS_MOCK = join(DOC_OUT, 'snow-sisters-bosses-clear-mock-v2.jpg');
async function buildBossCells() {
  const sources = await loadMockGrid(BOSS_MOCK, 4, 4);
  return Promise.all(sources.map(rasterCell));
}

// 道具草稿 5×4，格子顺序与 view.js 的 i 编号一致：
// 0～3 药水 S/P/R/G、4 雪人头、5～7 寿司、8～9 红包（10000／20000）、10 蛋糕、11 冰淇淋、
// 12 金星雪球、13 紫心雪球、14 火焰、15 空泡泡、16 S 泡泡、17 P 泡泡（P 不是 S）、18 冰锥、19 双公主。
const ITEM_MOCK = join(DOC_OUT, 'snow-sisters-items-clear-mock-v2.jpg');
async function buildItemCells() {
  const sources = await loadMockGrid(ITEM_MOCK, 5, 4);
  return Promise.all(sources.map(rasterCell));
}

// 4∶3 的整张设计稿（背景、标题、结局）：Lanczos 放大到 2560×1920，再轻锐化，保持彩笔笔触。
async function renderMockFull(path, outPath) {
  await sharp(path)
    .resize(FIELD_W, FIELD_H, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    .sharpen({ sigma: 1.1, m1: 0.8, m2: 1.6 })
    .webp({ quality: 92, effort: 5 })
    .toFile(outPath);
}

// 墙面草稿 1280×720：五块砖墙等距排成一排，每块取中心 256×256，再放大到 512。
async function renderWallMock(index, outPath) {
  const centerX = Math.round(145 + index * 245.5);
  await sharp(join(DOC_OUT, 'snow-sisters-walls-clear-mock-v2.jpg'))
    .extract({ left: centerX - 128, top: 226, width: 256, height: 256 })
    .resize(512, 512, { kernel: 'lanczos3' })
    .webp({ quality: 92, alphaQuality: 100, effort: 5 })
    .toFile(outPath);
}

// 平台：大块彩笔冰块加雪顶，4∶1 纹理按宽度平铺（每段 36 × 9 世界单位）。
function buildBrickBankSvg() {
  // 冰块本体用中蓝，压在浅色雪地上才能一眼看出哪里能站；白雪顶和深色描边保留。
  const blocks = [
    { x: 6, fill: '#7fc0ee', shade: '#3f7fb8' },
    { x: 292, fill: '#96cdf2', shade: '#3d7fb8' },
    { x: 578, fill: '#5fa6dc', shade: '#2f6fa8' },
    { x: 864, fill: '#8ccbf0', shade: '#3f7fb8' },
  ];
  const ice = blocks
    .map(
      (b) => `<rect x="${b.x}" y="112" width="280" height="158" rx="36" fill="${b.fill}" stroke="${INK}" stroke-width="9"/>
        <path d="M${b.x + 36} 148 H${b.x + 168}" stroke="#ffffff" stroke-width="12" opacity="0.9"/>
        <path d="M${b.x + 44} 214 H${b.x + 230}" stroke="${b.shade}" stroke-width="16" opacity="0.95"/>
        <path d="M${b.x + 28} 248 Q${b.x + 140} 268 ${b.x + 252} 246" stroke="${b.shade}" stroke-width="10" fill="none"/>`,
    )
    .join('');
  let snow = 'M0 124 L0 86';
  for (let x = 0; x < 1152; x += 192) snow += ` Q${x + 46} 6 ${x + 96} 78 Q${x + 146} 16 ${x + 192} 86`;
  snow += ' L1152 124 L0 124 Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="288"><defs>${CRAYON_FILTER}</defs>
    ${W(0, 0, `${ice}<path d="${snow}" fill="#fffef8" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`)}
  </svg>`;
}

// 五个世界的侧墙与隔墙：彩笔砖块，128×128 无缝小块，游戏里按尺寸重复铺开。
const WALL_COLORS = ['#5f8fe0', '#4cc2ae', '#7f8cf0', '#d9654f', '#5760c4'];
// 田野 2～5 仍是冒险原画裁切（雪地第 1 张已改为设计稿），标题与结局改为设计稿。
const FIELD_ART = [
  { file: 'level-sweet.png' },
  { file: 'level-cartoon.png' },
  { file: 'level-rainbow.png' },
  { file: 'level-forest.png' },
];
// 高清输出：把 SVG 的像素尺寸放大 k 倍，坐标系不变，由矢量重新栅格化（不是位图拉伸）。
const upscale = (svg, k) =>
  svg.replace(/<svg ([^>]*?)width="(\d+)" height="(\d+)">/, (_, pre, w, h) => `<svg ${pre}width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}">`);

async function renderWebp(svg, outPath, lossyQuality = 92, k = 4) {
  await sharp(Buffer.from(upscale(svg, k)), { limitInputPixels: false }).webp({ quality: lossyQuality, alphaQuality: 100, effort: 5 }).toFile(outPath);
}

// 图集按格并行渲染（每格 256 → 1024 像素）再拼接，蜡笔滤镜的计算量分摊到多个线程。
const CELL = 256;
const CELL_PX = 1024;
async function renderAtlas(cells, cols, rows, defs, outPath) {
  const tiles = await Promise.all(
    cells.map(async (body) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${CELL}"><defs>${CRAYON_FILTER}${defs}</defs>${body}</svg>`;
      return sharp(Buffer.from(upscale(svg, CELL_PX / CELL)), { limitInputPixels: false }).png().toBuffer();
    }),
  );
  await sharp({ create: { width: cols * CELL_PX, height: rows * CELL_PX, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * CELL_PX, top: Math.floor(i / cols) * CELL_PX })))
    .webp({ quality: 92, alphaQuality: 100, effort: 5 })
    .toFile(outPath);
}

const FIELD_W = 2560;
const FIELD_H = 1920;
async function renderFieldArt({ file, overlay }, outPath) {
  // 原画只有 1536×1024：先用 Lanczos 放大到 4:3 的 2560×1920，再轻锐化，叠加矢量雪地。
  const base = await sharp(join(ADVENTURE_ART, file))
    .resize(FIELD_W, FIELD_H, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    .sharpen({ sigma: 1.1, m1: 0.8, m2: 1.6 })
    .toBuffer();
  const layers = overlay ? [{ input: await sharp(Buffer.from(upscale(overlay, FIELD_W / 768)), { limitInputPixels: false }).png().toBuffer(), top: 0, left: 0 }] : [];
  await sharp(base).composite(layers).webp({ quality: 92, effort: 5 }).toFile(outPath);
}

// 高清渲染很慢（整套约 15 分钟）；调试单张图时可用 SNOW_ART_ONLY=items,bosses 只重画指定的几张。
const ONLY = process.env.SNOW_ART_ONLY ? new Set(process.env.SNOW_ART_ONLY.split(',')) : null;
const want = (name) => !ONLY || ONLY.has(name);
await Promise.all([
  want('characters') && renderAtlas(buildCharactersCells(), 5, 4, SISTER_DEFS, join(OUT, 'characters.webp')),
  want('enemies') && buildEnemyCells().then((cells) => renderAtlas(cells, 5, 4, '', join(OUT, 'enemies.webp'))),
  want('bosses') && buildBossCells().then((cells) => renderAtlas(cells, 4, 4, '', join(OUT, 'bosses.webp'))),
  want('items') && buildItemCells().then((cells) => renderAtlas(cells, 5, 4, '', join(OUT, 'items.webp'))),
  want('title') && renderMockFull(join(DOC_OUT, 'snow-sisters-title-clear-mock-v2.jpg'), join(OUT, 'title.webp')),
  want('ending') && renderMockFull(join(DOC_OUT, 'snow-sisters-ending-clear-mock-v2.jpg'), join(OUT, 'ending.webp')),
  want('fields') && renderMockFull(join(DOC_OUT, 'snow-sisters-field-clear-mock-v2.jpg'), join(OUT, 'field-1.webp')),
  ...FIELD_ART.map((art, i) => want('fields') && renderFieldArt(art, join(OUT, `field-${i + 2}.webp`))),
  // 平台：砖块加雪顶，所有世界共用，按宽度平铺。
  want('platform') && renderWebp(buildBrickBankSvg(), join(OUT, 'platform-bank.webp')),
  ...WALL_COLORS.map((_, i) => want('walls') && renderWallMock(i, join(OUT, `wall-${i + 1}.webp`))),
]);

// 合成设计分镜总览图到 docs/design/snow-sisters/storyboard.webp
const tiles = await Promise.all([
  sharp(join(OUT, 'title.webp')).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
  sharp(join(OUT, 'characters.webp')).flatten({ background: '#111a36' }).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
  sharp(join(OUT, 'enemies.webp')).flatten({ background: '#111a36' }).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
  sharp(join(OUT, 'bosses.webp')).flatten({ background: '#111a36' }).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
  sharp(join(OUT, 'items.webp')).flatten({ background: '#111a36' }).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
  sharp(join(OUT, 'ending.webp')).resize(480, 360, { fit: 'contain', background: '#111a36' }).toBuffer(),
]);

await sharp({
  create: { width: 1480, height: 760, channels: 4, background: '#0b1430' },
})
  .composite(tiles.map((input, i) => ({ input, left: 16 + (i % 3) * 488, top: 16 + Math.floor(i / 3) * 372 })))
  .webp({ quality: 88 })
  .toFile(join(DOC_OUT, 'storyboard.webp'));

console.log('Generated Snow Sisters crayon assets in', OUT, 'and', DOC_OUT);
