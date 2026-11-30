// 中国战机武器与技能高清图集：把原版 FC 武器、炸弹、道具图标的精灵「矢量化」放大。
// 源图 docs/design/gun-nac-hd/source/original-weapons.png（563×573 的原版精灵表），
// 输出 public/gun-nac/weapons.webp 和 src/gun-nac/weapon-atlas.js（图集坐标，由本脚本生成）。
//
// 放大方式与 build-gun-nac-art.mjs 的标签平滑相同：每种原版颜色一张遮罩，三次插值放大后模糊，
// 逐像素取最强的颜色，边缘变成干净的圆滑轮廓，调色板仍是原版的 NES 色。
//
// 用法：node scripts/build-gun-nac-weapons-art.mjs
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE = join('docs', 'design', 'gun-nac-hd', 'source', 'original-weapons.png');
const OUT_IMAGE = join('public', 'gun-nac', 'weapons.webp');
const OUT_MANIFEST = join('src', 'gun-nac', 'weapon-atlas.js');
const ATLAS_WIDTH = 2048;
const GAP = 8;
// 精灵表里的底色：绿色背景、紫色贴块底、深蓝帧底，都视为透明。
const KEYS = [
  [0, 128, 0],
  [164, 0, 164],
  [0, 0, 128],
];

// [名称, x, y, 宽, 高, 放大倍数]；倍数 0 表示自动：最长边约 300 图集像素，战场 4K 全屏时一个逻辑像素约 9 屏幕像素，足够清晰。
const SPRITES = [
  // 1 号散射：竖向小箭
  ['g1', 21, 25, 3, 10, 0],
  // 2 号爆破球：橙/蓝小圆球，橙/蓝大圆球，反向小弹
  ['g2s', 57, 38, 16, 16, 0],
  ['g2b', 74, 38, 16, 16, 0],
  ['g2L', 91, 26, 24, 24, 0],
  ['g2LB', 116, 26, 24, 24, 0],
  ['g2r', 58, 25, 7, 7, 0],
  // 3 号追踪月牙：蓝色六帧，橙色六帧（敌方月牙）
  ['g3b0', 143, 21, 15, 16, 0],
  ['g3b1', 160, 21, 16, 16, 0],
  ['g3b2', 177, 21, 16, 15, 0],
  ['g3b3', 194, 21, 16, 15, 0],
  ['g3b4', 211, 21, 16, 16, 0],
  ['g3b5', 229, 21, 15, 16, 0],
  ['g3o0', 245, 21, 15, 16, 0],
  ['g3o1', 262, 21, 16, 16, 0],
  ['g3o2', 279, 21, 16, 15, 0],
  ['g3o3', 296, 21, 16, 15, 0],
  ['g3o4', 313, 21, 16, 16, 0],
  ['g3o5', 331, 21, 15, 16, 0],
  // 4 号火龙：火柱，小、中、大火团
  ['g4c', 349, 21, 17, 16, 0],
  ['g4s', 368, 25, 14, 12, 0],
  ['g4m', 384, 23, 24, 30, 0],
  ['g4l', 410, 23, 30, 30, 0],
  // 5 号宽幅光束：蓝色细光柱和白色细光柱
  ['g5a', 444, 21, 3, 16, 0],
  ['g5b', 464, 21, 4, 16, 0],
  // F 火环的火球、B 冰壁的冰柱纹、T 雷电的两帧电弧、W 水弹的大小水滴
  ['bF', 1, 67, 16, 16, 0],
  ['bB', 30, 316, 8, 256, 6],
  ['bT0', 94, 316, 14, 14, 0],
  ['bT1', 110, 315, 16, 16, 0],
  ['bWl', 130, 453, 16, 29, 0],
  ['bWs', 147, 453, 8, 16, 0],
  // 拾取物与武器栏图标：1～5 号圆标、F B T W 方标、P 芯片
  ['i1', 391, 324, 16, 16, 0],
  ['i2', 408, 324, 16, 16, 0],
  ['i3', 425, 324, 16, 16, 0],
  ['i4', 442, 324, 16, 16, 0],
  ['i5', 459, 324, 16, 16, 0],
  ['iF', 392, 363, 14, 14, 0],
  ['iB', 409, 363, 14, 14, 0],
  ['iT', 426, 363, 14, 14, 0],
  ['iW', 443, 363, 14, 14, 0],
  ['iP', 467, 504, 8, 13, 0],
];

const sheet = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const SW = sheet.info.width;
const isKey = (r, g, b) => KEYS.some(([kr, kg, kb]) => r === kr && g === kg && b === kb);

const SWAP_RB_ICONS = new Set(['i1', 'i2', 'i3', 'i4', 'i5']);

// 一个精灵 → RGBA。外围留 1 个源像素的透明边，边缘才能收成圆滑的轮廓。
async function upscale([name, sx, sy, w, h, scale]) {
  const pw = w + 2,
    ph = h + 2;
  const k = scale || Math.max(2, Math.floor(300 / Math.max(pw, ph)));
  const colors = new Map();
  const idx = new Int16Array(pw * ph).fill(-1);
  const list = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = ((sy + y) * SW + sx + x) * 3;
      const r = sheet.data[o],
        g = sheet.data[o + 1],
        b = sheet.data[o + 2];
      if (isKey(r, g, b)) continue;
      const key = (r << 16) | (g << 8) | b;
      if (!colors.has(key)) {
        colors.set(key, list.length);
        list.push([r, g, b]);
      }
      idx[(y + 1) * pw + x + 1] = colors.get(key);
    }
  const W = pw * k,
    H = ph * k;
  const sigma = Math.max(0.5, k * 0.34);
  const soft = async (mask) =>
    new Uint8Array(
      await sharp(Buffer.from(mask), { raw: { width: pw, height: ph, channels: 1 } })
        .resize(W, H, { kernel: 'cubic' })
        .blur(sigma)
        .extractChannel(0)
        .raw()
        .toBuffer(),
    );
  const alphaMask = new Uint8Array(pw * ph);
  for (let i = 0; i < alphaMask.length; i++) alphaMask[i] = idx[i] >= 0 ? 255 : 0;
  const alpha = await soft(alphaMask);
  const scores = [];
  for (let c = 0; c < list.length; c++) {
    const m = new Uint8Array(pw * ph);
    for (let i = 0; i < m.length; i++) m[i] = idx[i] === c ? 255 : 0;
    scores.push(await soft(m));
  }
  const out = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    let best = 0,
      bestV = -1;
    for (let c = 0; c < list.length; c++) {
      if (scores[c][p] > bestV) {
        bestV = scores[c][p];
        best = c;
      }
    }
    const col = list[best] || [0, 0, 0];
    out[p * 4] = col[0];
    out[p * 4 + 1] = col[1];
    out[p * 4 + 2] = col[2];
    // 以 50% 为边界、约 12% 的过渡带做抗锯齿，边缘是干净的细线而不是发虚的光晕。
    out[p * 4 + 3] = Math.max(0, Math.min(255, Math.round((alpha[p] - 108) * 8)));
  }
  // 武器栏 1～5 号图标换成蓝色系（红↔蓝互换，金边变浅蓝，白字和深色阴影不变），与 F B T W 的红金方标区分开。
  if (SWAP_RB_ICONS.has(name))
    for (let p = 0; p < W * H; p++) {
      const t = out[p * 4];
      out[p * 4] = out[p * 4 + 2];
      out[p * 4 + 2] = t;
    }
  return { name, w: W, h: H, srcW: w, srcH: h, pad: 1, data: out };
}

const cells = [];
for (const spec of SPRITES) cells.push(await upscale(spec));

// 排布：最高的冰柱纹单独占左边一列，其余精灵按高度从大到小逐行放进右边。
const tall = cells.find((c) => c.name === 'bB');
tall.x = GAP;
tall.y = GAP;
const order = cells.filter((c) => c !== tall).sort((a, b) => b.h - a.h);
const left = GAP * 2 + tall.w;
let x = left,
  y = GAP,
  rowH = 0;
for (const c of order) {
  if (x + c.w + GAP > ATLAS_WIDTH) {
    x = left;
    y += rowH + GAP;
    rowH = 0;
  }
  c.x = x;
  c.y = y;
  x += c.w + GAP;
  rowH = Math.max(rowH, c.h);
}
const atlasHeight = Math.max(y + rowH + GAP, tall.h + GAP * 2);

await sharp({ create: { width: ATLAS_WIDTH, height: atlasHeight, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(cells.map((c) => ({ input: c.data, raw: { width: c.w, height: c.h, channels: 4 }, left: c.x, top: c.y })))
  .webp({ quality: 96, alphaQuality: 100, effort: 5 })
  .toFile(OUT_IMAGE);

const table = Object.fromEntries(
  cells.map((c) => [c.name, { x: c.x, y: c.y, w: c.w, h: c.h, srcW: c.srcW, srcH: c.srcH, pad: c.pad }]),
);
await writeFile(
  OUT_MANIFEST,
  `// 由 scripts/build-gun-nac-weapons-art.mjs 生成，不要手改。\n// 坐标单位是图集像素；srcW/srcH 是原版精灵的像素尺寸（战场逻辑像素），pad 是外围留的源像素边。\nexport const WEAPON_ATLAS = { width: ${ATLAS_WIDTH}, height: ${atlasHeight} };\nexport const WEAPON_SPRITES = ${JSON.stringify(table, null, 2)};\n`,
);
console.log(`weapons.webp ${ATLAS_WIDTH}×${atlasHeight}，${cells.length} 个精灵`);
