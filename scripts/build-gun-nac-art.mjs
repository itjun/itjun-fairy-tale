// 中国战机高清图集：以已确认的彩笔原图为唯一源，生成 1024 格精灵与 2560×1920 背景。
// 源图在 docs/design/gun-nac-hd/source/，输出写入 public/gun-nac/，同名替换，代码路径不变。
//
// 精灵用「标签平滑放大」：每格取一个小调色板（保留原画颜色），每种颜色的遮罩放大后模糊，
// 再逐像素取最强的颜色。边界变成干净的彩笔轮廓，颗粒小斑点被周围颜色吞掉，不会描成碎片。
// 机库背景用 Lanczos 整体放大并轻度锐化；十区 37 个地貌段背景先做无缝接缝，再按平均亮度自动校准。
//
// 用法：node scripts/build-gun-nac-art.mjs
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE = join('docs', 'design', 'gun-nac-hd', 'source');
const OUT = join('public', 'gun-nac');
const CELL = 256; // 源图每格边长
const CELL_HD = 1024; // 输出每格边长（四倍）
const PALETTE = 22; // 每格聚类数（合并前）
const MERGE_DISTANCE = 40; // 颜色距离小于此值的聚类合并
const INK_LUMA = 80; // 亮度低于此值视为描边墨色，合并为一种
const SOFT = 4; // 遮罩模糊半径（1024 像素坐标），越大边界越圆、颗粒越容易被吞掉
const MAJORITY_RADIUS = 1; // 标签众数滤波半径（源格像素），先去掉散点再放大
const BG = { width: 2560, height: 1920 };
const BG_PAD = 32; // 垂直周期延展边距（源图像素），消除放大与锐化在上下边界造成的微弱接缝

const SHEETS = [
  { name: 'craft', cols: 5, rows: 4 },
  { name: 'bosses', cols: 4, rows: 4 },
];
// 十个区共 37 个地貌段，源图见 docs/design/gun-nac-china-map/segments/；cropTop 去掉原图顶部的纯色带。
const SEG_DIR = join('docs', 'design', 'gun-nac-china-map', 'segments');
const SEG_SOURCES = {
  '0a': 'seg-0a-wall-bright',
  '0b': 'seg-0b-grass-wind',
  '0c': 'seg-0c-blacksoil-oil',
  '0d': 'seg-0d-forest',
  '1a': 'seg-1a-hexi',
  '1b': 'new-dunhuang',
  '1c': ['seg-1c-flame-bright', { cropTop: 40 }],
  '1d': 'seg-1d-tarim',
  '2a': 'seg-2a-source',
  '2b': 'seg-2b-hukou-bright',
  '2c': 'seg-2c-plain',
  '2d': 'seg-2d-delta',
  '3a': 'seg-3a-gorges',
  '3b': 'seg-3b-lakes',
  '3c': 'seg-3c-zhangjiajie-bright',
  '3d': 'new-jiangnan2',
  '3e': 'seg-3d-shanghai',
  '4a': 'seg-4a-tibet',
  '4b': 'seg-4b-sichuan',
  '4c': 'new-rainforest',
  '4d': 'seg-4d-guizhou',
  '5a': 'seg-5a-bohai-v2',
  '5b': 'new-eastsea',
  '5c': 'seg-5c-fujian-v2',
  '5d': 'seg-5d-taiwan',
  '6a': 'seg-6a-gba',
  '6b': 'seg-6b-hainan',
  '6c': 'seg-6c-rig',
  '6d': 'seg-6d-nansha-bright',
  '7a': 'seg-7a-ranch',
  '7b': 'seg-7b-jiaolong',
  '7c': 'new-deepsea2',
  '8a': 'seg-8a-szx-airport',
  '8b': 'seg-8b-beidou-v2',
  '8c': ['seg-8c-tiangong-dusk', { cropTop: 40 }],
  '9a': 'seg-9a-guanghan-v3',
  '9b': 'seg-9b-farside-v2',
};
const FIELDS = Object.keys(SEG_SOURCES).map((id) => `seg-${id}`);

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function sampleRgb(src, sw, sh, fx, fy) {
  const x0 = clampNum(Math.floor(fx), 0, sw - 1);
  const y0 = clampNum(Math.floor(fy), 0, sh - 1);
  const x1 = clampNum(x0 + 1, 0, sw - 1);
  const y1 = clampNum(y0 + 1, 0, sh - 1);
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const v00 = src[(y0 * sw + x0) * 3 + c];
    const v10 = src[(y0 * sw + x1) * 3 + c];
    const v01 = src[(y1 * sw + x0) * 3 + c];
    const v11 = src[(y1 * sw + x1) * 3 + c];
    out[c] = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  }
  return out;
}

// 可分离盒式模糊（两遍近似高斯），用于多频段拉普拉斯无缝融合。
function blurFloat(buf, bw, bh, ch, radius) {
  let src = new Float32Array(buf);
  const tmp = new Float32Array(bw * bh * ch);
  const out = new Float32Array(bw * bh * ch);
  const r = Math.max(1, Math.round(radius));
  const win = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < bh; y++) {
      const row = y * bw;
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        for (let dx = -r; dx <= r; dx++) sum += src[(row + clampNum(dx, 0, bw - 1)) * ch + c];
        tmp[row * ch + c] = sum / win;
        for (let x = 1; x < bw; x++) {
          sum +=
            src[(row + clampNum(x + r, 0, bw - 1)) * ch + c] -
            src[(row + clampNum(x - r - 1, 0, bw - 1)) * ch + c];
          tmp[(row + x) * ch + c] = sum / win;
        }
      }
    }
    for (let x = 0; x < bw; x++) {
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        for (let dy = -r; dy <= r; dy++) sum += tmp[(clampNum(dy, 0, bh - 1) * bw + x) * ch + c];
        out[x * ch + c] = sum / win;
        for (let y = 1; y < bh; y++) {
          sum +=
            tmp[(clampNum(y + r, 0, bh - 1) * bw + x) * ch + c] -
            tmp[(clampNum(y - r - 1, 0, bh - 1) * bw + x) * ch + c];
          out[(y * bw + x) * ch + c] = sum / win;
        }
      }
    }
    src = new Float32Array(out);
  }
  return out;
}

function solve3x3(A, B) {
  const m = A.map((r, i) => [...r, B[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    const d = m[i][i];
    for (let j = i; j < 4; j++) m[i][j] /= d;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const f = m[r][i];
      for (let j = i; j < 4; j++) m[r][j] -= f * m[i][j];
    }
  }
  return [m[0][3], m[1][3], m[2][3]];
}

// 最小误差弯曲接缝（动态规划）：在重叠带里找色差最小且平滑的水平路径，避开高反差物体边缘。
function findHorizontalSeam(topBand, botBand, w, O) {
  const margin = Math.max(8, Math.floor(O * 0.14));
  const yMin = margin;
  const yMax = O - 1 - margin;
  const cost = new Float32Array(w * O);
  const dp = new Float32Array(w * O);
  const back = new Int16Array(w * O);
  for (let y = 0; y < O; y++) {
    const cy = (y - O / 2) / (O / 2);
    const edgePen = y < yMin || y > yMax ? 1e9 : cy * cy * 110;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const dr = topBand[i] - botBand[i];
      const dg = topBand[i + 1] - botBand[i + 1];
      const db = topBand[i + 2] - botBand[i + 2];
      cost[y * w + x] = dr * dr + dg * dg + db * db + edgePen;
    }
  }
  for (let y = 0; y < O; y++) dp[y * w] = cost[y * w];
  for (let x = 1; x < w; x++) {
    for (let y = yMin; y <= yMax; y++) {
      let bestV = Infinity;
      let bestP = y;
      for (let dy = -2; dy <= 2; dy++) {
        const py = y + dy;
        if (py < yMin || py > yMax) continue;
        const v = dp[py * w + x - 1] + Math.abs(dy) * 22;
        if (v < bestV) {
          bestV = v;
          bestP = py;
        }
      }
      dp[y * w + x] = cost[y * w + x] + bestV;
      back[y * w + x] = bestP;
    }
  }
  let bestY = O >> 1;
  let bestT = Infinity;
  for (let y = yMin; y <= yMax; y++) {
    if (dp[y * w + w - 1] < bestT) {
      bestT = dp[y * w + w - 1];
      bestY = y;
    }
  }
  const seam = new Int16Array(w);
  seam[w - 1] = bestY;
  for (let x = w - 2; x >= 0; x--) seam[x] = back[seam[x + 1] * w + x + 1];
  return { seam, energy: bestT / w };
}

// 通用垂直无缝合成：对给定 RGB 缓冲取上下重叠带 O，沿最小误差曲线做三频段拉普拉斯融合。
function blendVerticalLoop(src, w, h, O, seam) {
  const tileH = h - O;
  const topBand = new Float32Array(w * O * 3);
  const botBand = new Float32Array(w * O * 3);
  for (let y = 0; y < O; y++) {
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 3;
      const ti = ((tileH + y) * w + x) * 3;
      const bi = (y * w + x) * 3;
      topBand[di] = src[ti];
      topBand[di + 1] = src[ti + 1];
      topBand[di + 2] = src[ti + 2];
      botBand[di] = src[bi];
      botBand[di + 1] = src[bi + 1];
      botBand[di + 2] = src[bi + 2];
    }
  }
  const useSeam = seam || findHorizontalSeam(topBand, botBand, w, O).seam;
  const mask0 = new Float32Array(w * O);
  for (let x = 0; x < w; x++) for (let y = 0; y < O; y++) mask0[y * w + x] = y >= useSeam[x] ? 1 : 0;

  const topLow = blurFloat(topBand, w, O, 3, 14);
  const botLow = blurFloat(botBand, w, O, 3, 14);
  const topMid = blurFloat(topBand, w, O, 3, 4);
  const botMid = blurFloat(botBand, w, O, 3, 4);
  const mLow = blurFloat(mask0, w, O, 1, 16);
  const mMid = blurFloat(mask0, w, O, 1, 5);
  const mHigh = blurFloat(mask0, w, O, 1, 2);

  const blended = new Uint8Array(w * O * 3);
  for (let y = 0; y < O; y++) {
    const eT = clampNum(y / 12, 0, 1);
    const eB = clampNum((O - 1 - y) / 12, 0, 1);
    for (let x = 0; x < w; x++) {
      const mi = y * w + x;
      const ml = 1 - (1 - mLow[mi] * eT) * eB;
      const mm = 1 - (1 - mMid[mi] * eT) * eB;
      const mh = 1 - (1 - mHigh[mi] * eT) * eB;
      for (let c = 0; c < 3; c++) {
        const i = mi * 3 + c;
        const v =
          topLow[i] * (1 - ml) +
          botLow[i] * ml +
          ((topMid[i] - topLow[i]) * (1 - mm) + (botMid[i] - botLow[i]) * mm) +
          ((topBand[i] - topMid[i]) * (1 - mh) + (botBand[i] - botMid[i]) * mh);
        blended[i] = clampNum(Math.round(v), 0, 255);
      }
    }
  }

  const tile = Buffer.alloc(w * tileH * 3);
  tile.set(blended, 0);
  for (let y = O; y < tileH; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      tile[i] = clampNum(Math.round(src[i]), 0, 255);
      tile[i + 1] = clampNum(Math.round(src[i + 1]), 0, 255);
      tile[i + 2] = clampNum(Math.round(src[i + 2]), 0, 255);
    }
  }
  return { data: tile, width: w, height: tileH, channels: 3 };
}

// 中国山川背景：AI 生成的 4∶3 俯视图，没有天然周期。在重叠带里找最小误差接缝融合成上下无缝，
// 再整体压暗一档，保证小飞机、敌机和子弹在上面始终清楚（调色见 FIELD_GRADE）。
const FIELD_CROP = { cropTop: 0, cropBot: 0, minO: 96, maxO: 288 };
// 亮度自动校准：平均亮度压到目标值以下，保证浅蓝白的小飞机始终醒目；本来就暗的段落不提亮。
const FIELD_LUMA_TARGET = 86;
const FIELD_MIN_BRIGHTNESS = 0.62;
function meanLuma(rgb) {
  let sum = 0;
  const step = 3 * 17;
  let n = 0;
  for (let i = 0; i + 2 < rgb.length; i += step) {
    sum += rgb[i] * 0.299 + rgb[i + 1] * 0.587 + rgb[i + 2] * 0.114;
    n++;
  }
  return sum / n;
}

async function seamlessCropSource(srcPath, { cropTop, cropBot, minO, maxO }) {
  const { data, info } = await sharp(srcPath, { limitInputPixels: false })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const ch = h - cropTop - cropBot;
  const cropped = data.subarray(cropTop * w * 3, (h - cropBot) * w * 3);

  let bestO = minO;
  let bestEnergy = Infinity;
  let bestSeam = null;
  for (let O = minO; O <= maxO; O += 4) {
    const tileH = ch - O;
    const topBand = new Float32Array(w * O * 3);
    const botBand = new Float32Array(w * O * 3);
    for (let y = 0; y < O; y++) {
      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 3;
        const ti = ((tileH + y) * w + x) * 3;
        const bi = (y * w + x) * 3;
        topBand[di] = cropped[ti];
        topBand[di + 1] = cropped[ti + 1];
        topBand[di + 2] = cropped[ti + 2];
        botBand[di] = cropped[bi];
        botBand[di + 1] = cropped[bi + 1];
        botBand[di + 2] = cropped[bi + 2];
      }
    }
    const { seam, energy } = findHorizontalSeam(topBand, botBand, w, O);
    if (energy < bestEnergy) {
      bestEnergy = energy;
      bestO = O;
      bestSeam = seam;
    }
  }
  return blendVerticalLoop(cropped, w, ch, bestO, bestSeam);
}

function mask1(buf, size) {
  return sharp(buf, { raw: { width: size, height: size, channels: 1 } });
}
async function softMask(values, sizeIn, sizeOut, blur) {
  return mask1(values, sizeIn)
    .resize(sizeOut, sizeOut, { kernel: 'cubic' })
    .blur(blur)
    .extractChannel(0)
    .raw()
    .toBuffer();
}

// 确定性 k-means：按亮度均匀取初始中心，固定迭代次数，同一张图每次结果一致。
function palette(rgba, opaqueIdx, k) {
  const lum = (i) => rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
  const sorted = [...opaqueIdx].sort((a, b) => lum(a) - lum(b));
  const centers = Array.from({ length: k }, (_, n) => {
    const i = sorted[Math.floor(((n + 0.5) / k) * sorted.length)];
    return [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
  });
  const step = Math.max(1, Math.floor(sorted.length / 6000));
  const sample = sorted.filter((_, j) => j % step === 0);
  const nearest = (i) => {
    let best = 0,
      bestD = Infinity;
    for (let n = 0; n < k; n++) {
      const c = centers[n];
      const d = (rgba[i * 4] - c[0]) ** 2 + (rgba[i * 4 + 1] - c[1]) ** 2 + (rgba[i * 4 + 2] - c[2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };
  for (let it = 0; it < 12; it++) {
    const acc = centers.map(() => [0, 0, 0, 0]);
    for (const i of sample) {
      const n = nearest(i);
      acc[n][0] += rgba[i * 4];
      acc[n][1] += rgba[i * 4 + 1];
      acc[n][2] += rgba[i * 4 + 2];
      acc[n][3]++;
    }
    acc.forEach((a, n) => {
      if (a[3]) centers[n] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
    });
  }
  // 颜色接近的聚类合并成一种墨色，避免黑色描边被切成多块深浅不一的斑点。
  // 深色（描边墨色）全部归为一种；其余按颜色距离合并。
  const lumOf = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const groups = [];
  const toGroup = centers.map((c) => {
    const found = groups.findIndex((g) => {
      if (lumOf(c) < INK_LUMA && lumOf(g) < INK_LUMA) return true;
      const d = (c[0] - g[0]) ** 2 + (c[1] - g[1]) ** 2 + (c[2] - g[2]) ** 2;
      return d < MERGE_DISTANCE * MERGE_DISTANCE;
    });
    if (found >= 0) return found;
    groups.push(c);
    return groups.length - 1;
  });
  return {
    centers: groups,
    nearest: (i) => toGroup[nearest(i)],
  };
}

// 标签众数滤波：把散落的小斑点并入周围颜色，轮廓更顺，不改变大块颜色。
function majority(label, N, r, k) {
  const out = new Int16Array(N * N).fill(-1);
  const counts = new Int32Array(k);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const self = label[y * N + x];
      if (self < 0) continue;
      counts.fill(0);
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= N) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= N) continue;
          const v = label[yy * N + xx];
          if (v >= 0) counts[v]++;
        }
      }
      let best = self;
      for (let n = 0; n < k; n++) if (counts[n] > counts[best]) best = n;
      out[y * N + x] = best;
    }
  }
  return out;
}

// 一格 256 源图 → 一格 1024 RGBA。
async function upscaleCell(rgba) {
  const N = CELL;
  const S = CELL_HD;
  const opaqueIdx = [];
  for (let i = 0; i < N * N; i++) if (rgba[i * 4 + 3] >= 128) opaqueIdx.push(i);
  if (!opaqueIdx.length) return Buffer.alloc(S * S * 4);
  const { centers, nearest } = palette(rgba, opaqueIdx, PALETTE);
  const K = centers.length;
  const raw = new Int16Array(N * N).fill(-1);
  for (const i of opaqueIdx) raw[i] = nearest(i);
  const label = majority(raw, N, MAJORITY_RADIUS, K);

  const scores = [];
  for (let n = 0; n < K; n++) {
    const m = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) m[i] = label[i] === n ? 255 : 0;
    scores.push(await softMask(m, N, S, SOFT));
  }
  const alphaSrc = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) alphaSrc[i] = rgba[i * 4 + 3] >= 128 ? 255 : 0;
  const alpha = await softMask(alphaSrc, N, S, SOFT);

  const out = Buffer.alloc(S * S * 4);
  for (let p = 0; p < S * S; p++) {
    let best = 0,
      bestV = -1;
    for (let n = 0; n < K; n++) {
      const v = scores[n][p];
      if (v > bestV) {
        bestV = v;
        best = n;
      }
    }
    const c = centers[best];
    out[p * 4] = c[0];
    out[p * 4 + 1] = c[1];
    out[p * 4 + 2] = c[2];
    out[p * 4 + 3] = Math.max(0, Math.min(255, (alpha[p] - 100) * 3));
  }
  return out;
}

async function sheet({ name, cols, rows }) {
  const width = cols * CELL_HD;
  const height = rows * CELL_HD;
  const { data, info } = await sharp(join(SOURCE, `${name}.webp`), { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const parts = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell = new Uint8Array(CELL * CELL * 4);
      for (let y = 0; y < CELL; y++) {
        const from = ((row * CELL + y) * info.width + col * CELL) * 4;
        cell.set(data.subarray(from, from + CELL * 4), y * CELL * 4);
      }
      const hd = await upscaleCell(cell);
      parts.push({ input: hd, raw: { width: CELL_HD, height: CELL_HD, channels: 4 }, left: col * CELL_HD, top: row * CELL_HD });
    }
  }
  await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(parts)
    .webp({ quality: 96, alphaQuality: 100, effort: 5 })
    .toFile(join(OUT, `${name}.webp`));
  return `${name}.webp ${width}×${height}（${cols}×${rows} 格，每格 ${CELL_HD}，源格 ${CELL}）`;
}

// 滚动背景在放大与锐化前做垂直周期延展，避免上下边缘卷积振铃造成 1px 水平接缝。
async function background(name) {
  const isField = name.startsWith('seg-');
  const entry = isField ? SEG_SOURCES[name.slice(4)] : null;
  const [segFile, segCrop] = Array.isArray(entry) ? entry : [entry, {}];
  const srcPath = isField ? join(SEG_DIR, `${segFile}.jpg`) : join(SOURCE, `${name}.webp`);
  if (!isField) {
    await sharp(srcPath, { limitInputPixels: false })
      .resize(BG.width, BG.height, { kernel: 'lanczos3', fit: 'fill' })
      .sharpen({ sigma: 0.6, m1: 0.4, m2: 0.2 })
      .webp({ quality: 92, effort: 5 })
      .toFile(join(OUT, `${name}.webp`));
    return `${name}.webp ${BG.width}×${BG.height}`;
  }

  const raw = await seamlessCropSource(srcPath, { ...FIELD_CROP, ...segCrop });

  const { data, width: w, height: h, channels } = raw;
  const pad = Math.min(BG_PAD, Math.floor(h / 4));
  const paddedH = h + pad * 2;
  const rowBytes = w * channels;
  const padded = Buffer.alloc(paddedH * rowBytes);
  // 顶部填原图底边 pad 行，底部填原图顶边 pad 行，构成垂直周期延展。
  data.copy(padded, 0, (h - pad) * rowBytes, h * rowBytes);
  data.copy(padded, pad * rowBytes, 0, h * rowBytes);
  data.copy(padded, (pad + h) * rowBytes, 0, pad * rowBytes);

  const scaleY = BG.height / h;
  const padOut = Math.round(pad * scaleY);
  const fullOutH = BG.height + padOut * 2;

  await sharp(padded, { raw: { width: w, height: paddedH, channels } })
    .resize(BG.width, fullOutH, { kernel: 'lanczos3', fit: 'fill' })
    .modulate({
      brightness: Math.max(FIELD_MIN_BRIGHTNESS, Math.min(1, FIELD_LUMA_TARGET / meanLuma(data))),
      saturation: 0.95,
    })
    .sharpen({ sigma: 0.6, m1: 0.4, m2: 0.2 })
    .extract({ left: 0, top: padOut, width: BG.width, height: BG.height })
    .raw()
    .toBuffer({ resolveWithObject: true })
    .then(({ data: out, info }) => {
      closeVerticalLoop(out, info.width, info.height, info.channels);
      return sharp(out, { raw: { width: info.width, height: info.height, channels: info.channels } })
        .webp({ quality: 92, effort: 5 })
        .toFile(join(OUT, `${name}.webp`));
    });
  return `${name}.webp ${BG.width}×${BG.height}`;
}

// 接缝收尾：把最后 LOOP_BLEND 行与最前 LOOP_BLEND 行向对方渐变，回绕处两行完全相同。
const LOOP_BLEND = 48;
function closeVerticalLoop(buf, width, height, channels) {
  const row = width * channels;
  for (let k = 0; k < LOOP_BLEND; k++) {
    const mix = 0.5 * (1 - k / LOOP_BLEND);
    const a = k * row;
    const b = (height - 1 - k) * row;
    for (let i = 0; i < row; i++) {
      const va = buf[a + i];
      const vb = buf[b + i];
      buf[a + i] = Math.round(va + (vb - va) * mix);
      buf[b + i] = Math.round(vb + (va - vb) * mix);
    }
  }
}

await mkdir(OUT, { recursive: true });
const bgOnly = process.argv.includes('--backgrounds');
const done = [];
if (!bgOnly) for (const s of SHEETS) done.push(await sheet(s));
if (!process.argv.some((a) => a.startsWith('--only='))) done.push(await background('hangar'));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
for (const f of FIELDS) if (!only || only.includes(f.slice(4))) done.push(await background(f));
console.log(done.join('\n'));
