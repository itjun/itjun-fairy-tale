// 《滚滚弹珠城》高清彩笔美术构建脚本
// 原型来源：docs/design/roller-pinball/daughter-original-2026-12-03.jpg（女儿磁力画板双圆球小怪兽涂鸦）
// 输出：
//   public/roller-pinball/characters.webp (4x2, 4096x2048, 每格 1024)
//   public/roller-pinball/items.webp      (4x3, 4096x3072, 每格 1024)
//   public/roller-pinball/bosses.webp     (4x2, 4096x2048, 每格 1024)
//   public/roller-pinball/bricks.webp     (4x3, 2048x1536, 每格 512)
//   public/roller-pinball/field-1..4.webp (2560x1920)
//   public/assets/atlas-pinball.webp       (512x512 世界地图地标贴图)

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'roller-pinball');
const ASSETS = path.join(ROOT, 'public', 'assets');
const INK = '#2b2038';
const CREAM = '#fff9ee';

const CRAYON_FILTER = `
  <filter id="crayon" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="3" seed="7" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="crayonSoft" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" seed="11" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="12" result="blur"/>
    <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
`;

function svgWrap(w, h, body, extraDefs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>${CRAYON_FILTER}${extraDefs}</defs>
    ${body}
  </svg>`;
}

// 1P 蓝格轮轮（原图左）：蓝+暖米驼双色圆环、上半部斜格纹、波浪腰线、中心小孔、可爱小短腿与右上飘浮气泡
function drawBlueGridBody(cx, cy, r, { pose = 'idle', ballOnly = false } = {}) {
  const holeR = r * 0.31;
  const waveY = cy + r * 0.08;
  const armLift = pose === 'action' ? -r * 0.42 : 0;
  const legSwing = pose === 'action' ? r * 0.12 : 0;
  const clipId = `bgClip_${Math.round(cx)}_${Math.round(cy)}_${ballOnly ? 'b' : 'c'}`;

  const limbs = ballOnly ? '' : `
    <!-- 小短腿与脚丫 -->
    <g stroke="${INK}" stroke-width="${r * 0.085}" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M ${cx - r * 0.36} ${cy + r * 0.88} Q ${cx - r * 0.42 - legSwing} ${cy + r * 1.18} ${cx - r * 0.56 - legSwing} ${cy + r * 1.24}"/>
      <path d="M ${cx + r * 0.36} ${cy + r * 0.88} Q ${cx + r * 0.42 + legSwing} ${cy + r * 1.18} ${cx + r * 0.56 + legSwing} ${cy + r * 1.24}"/>
    </g>
    <ellipse cx="${cx - r * 0.58 - legSwing}" cy="${cy + r * 1.24}" rx="${r * 0.14}" ry="${r * 0.09}" fill="#d6b482" stroke="${INK}" stroke-width="${r * 0.065}"/>
    <ellipse cx="${cx + r * 0.58 + legSwing}" cy="${cy + r * 1.24}" rx="${r * 0.14}" ry="${r * 0.09}" fill="#d6b482" stroke="${INK}" stroke-width="${r * 0.065}"/>
    <!-- 左右小手臂 -->
    <g stroke="${INK}" stroke-width="${r * 0.085}" stroke-linecap="round" fill="none">
      <path d="M ${cx - r * 0.94} ${cy + r * 0.08} Q ${cx - r * 1.18} ${cy + r * 0.02 + armLift} ${cx - r * 1.26} ${cy - r * 0.12 + armLift}"/>
      <path d="M ${cx + r * 0.94} ${cy + r * 0.02} Q ${cx + r * 1.18} ${cy - r * 0.14 + armLift} ${cx + r * 1.26} ${cy - r * 0.24 + armLift}"/>
    </g>
    <circle cx="${cx - r * 1.27}" cy="${cy - r * 0.13 + armLift}" r="${r * 0.1}" fill="#d6b482" stroke="${INK}" stroke-width="${r * 0.06}"/>
    <circle cx="${cx + r * 1.27}" cy="${cy - r * 0.25 + armLift}" r="${r * 0.1}" fill="#5d94d4" stroke="${INK}" stroke-width="${r * 0.06}"/>
    <!-- 右上角原图小气泡/音符 -->
    <g transform="translate(${cx + r * 1.26}, ${cy - r * 0.68 + armLift * 0.4})">
      <circle cx="0" cy="${r * 0.26}" r="${r * 0.13}" fill="#8fd6ff" stroke="${INK}" stroke-width="${r * 0.055}"/>
      <circle cx="-${r * 0.04}" cy="${r * 0.21}" r="${r * 0.04}" fill="${CREAM}"/>
      <path d="M ${-r * 0.06} ${-r * 0.08} Q ${r * 0.06} ${-r * 0.16} ${r * 0.16} ${-r * 0.06}" fill="none" stroke="#4a82c4" stroke-width="${r * 0.06}" stroke-linecap="round"/>
      <circle cx="${r * 0.12}" cy="${-r * 0.28}" r="${r * 0.09}" fill="#bfeaff" stroke="${INK}" stroke-width="${r * 0.048}"/>
    </g>
  `;

  return `
    <defs>
      <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
    </defs>
    <g filter="url(#crayon)">
      ${limbs}
      <!-- 主圆体 -->
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#ebd3a7"/>
      <g clip-path="url(#${clipId})">
        <!-- 上半蓝色区域（带原图波浪下沿） -->
        <path d="M ${cx - r * 1.2} ${cy - r * 1.2} L ${cx + r * 1.2} ${cy - r * 1.2} L ${cx + r * 1.2} ${waveY}
          Q ${cx + r * 0.72} ${waveY + r * 0.24} ${cx + r * 0.42} ${waveY + r * 0.02}
          Q ${cx + r * 0.12} ${waveY + r * 0.22} ${cx - r * 0.18} ${waveY - r * 0.02}
          Q ${cx - r * 0.52} ${waveY + r * 0.22} ${cx - r * 0.84} ${waveY + r * 0.04}
          L ${cx - r * 1.2} ${waveY + r * 0.1} Z"
          fill="#5c93cf" stroke="${INK}" stroke-width="${r * 0.055}"/>
        <!-- 原图标志性蓝格斜网纹 -->
        <g stroke="#2a558c" stroke-width="${r * 0.06}" stroke-linecap="round" opacity="0.92">
          <line x1="${cx - r * 0.9}" y1="${cy - r * 0.45}" x2="${cx + r * 0.05}" y2="${cy - r * 1.05}"/>
          <line x1="${cx - r * 0.75}" y1="${cy + r * 0.05}" x2="${cx + r * 0.65}" y2="${cy - r * 0.95}"/>
          <line x1="${cx - r * 0.15}" y1="${cy + r * 0.12}" x2="${cx + r * 0.95}" y2="${cy - r * 0.62}"/>
          <line x1="${cx + r * 0.35}" y1="${cy + r * 0.12}" x2="${cx + r * 1.0}" y2="${cy - r * 0.22}"/>
          <line x1="${cx - r * 0.85}" y1="${cy - r * 0.6}" x2="${cx + r * 0.15}" y2="${cy + r * 0.14}"/>
          <line x1="${cx - r * 0.45}" y1="${cy - r * 1.0}" x2="${cx + r * 0.72}" y2="${cy + r * 0.08}"/>
          <line x1="${cx + r * 0.08}" y1="${cy - r * 1.02}" x2="${cx + r * 0.98}" y2="${cy - r * 0.26}"/>
        </g>
        <!-- 高光弧 -->
        <path d="M ${cx - r * 0.68} ${cy - r * 0.46} A ${r * 0.82} ${r * 0.82} 0 0 1 ${cx + r * 0.12} ${cy - r * 0.8}"
          fill="none" stroke="${CREAM}" stroke-width="${r * 0.08}" stroke-linecap="round" opacity="0.58"/>
      </g>
      <!-- 外圈粗彩笔描边 -->
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="${r * 0.095}"/>
      <!-- 中心圆孔与表情 -->
      <circle cx="${cx}" cy="${cy - r * 0.02}" r="${holeR}" fill="${ballOnly ? '#dff4ff' : CREAM}" stroke="${INK}" stroke-width="${r * 0.075}"/>
      ${ballOnly ? `
        <path d="M ${cx} ${cy - holeR * 0.65} L ${cx + holeR * 0.2} ${cy - holeR * 0.18} L ${cx + holeR * 0.65} ${cy - holeR * 0.02} L ${cx + holeR * 0.2} ${cy + holeR * 0.14} L ${cx} ${cy + holeR * 0.6} L ${cx - holeR * 0.2} ${cy + holeR * 0.14} L ${cx - holeR * 0.65} ${cy - holeR * 0.02} L ${cx - holeR * 0.2} ${cy - holeR * 0.18} Z"
          fill="#ffd95a" stroke="${INK}" stroke-width="${r * 0.038}"/>
      ` : `
        <circle cx="${cx - holeR * 0.34}" cy="${cy - r * 0.08}" r="${r * 0.055}" fill="${INK}"/>
        <circle cx="${cx + holeR * 0.34}" cy="${cy - r * 0.08}" r="${r * 0.055}" fill="${INK}"/>
        <path d="M ${cx - holeR * 0.32} ${cy + holeR * 0.2} Q ${cx} ${cy + holeR * 0.46} ${cx + holeR * 0.32} ${cy + holeR * 0.2}"
          fill="none" stroke="${INK}" stroke-width="${r * 0.052}" stroke-linecap="round"/>
      `}
    </g>
  `;
}

// 2P 笑脸滚滚（原图右）：上红紫下青绿圆环、波浪花边内环、中心超开心笑脸、平伸双臂、八字小长腿
function drawSmileyRingBody(cx, cy, r, { pose = 'idle', ballOnly = false, variant = 'normal' } = {}) {
  const holeR = r * 0.38;
  const innerR = r * 0.69;
  const gradId = `srGrad_${Math.round(cx)}_${Math.round(cy)}_${variant}_${ballOnly ? 'b' : 'c'}`;
  const armAngle = pose === 'action' ? -r * 0.38 : 0;
  const legHop = pose === 'action' ? -r * 0.08 : 0;

  // 8 瓣波浪花边环路径（还原原图右侧大圆内的锯齿波浪环）
  const scallops = 10;
  const pts = [];
  for (let i = 0; i < scallops * 2; i++) {
    const a = (i / (scallops * 2)) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? innerR + r * 0.1 : innerR - r * 0.08;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  let waveD = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[(i + 1) % pts.length];
    const p2 = pts[(i + 2) % pts.length];
    const mx = (p1[0] + p2[0]) / 2;
    const my = (p1[1] + p2[1]) / 2;
    waveD += ` Q ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  waveD += ' Z';

  const topColor = variant === 'fire' ? '#ff5f45' : variant === 'gold' ? '#ffe066' : '#c96295';
  const botColor = variant === 'fire' ? '#ffb732' : variant === 'gold' ? '#ff9f1c' : '#55b09a';
  const ringFill = variant === 'fire' ? '#fff0b3' : variant === 'gold' ? '#fff7cc' : '#f8e7f1';

  const fireAura = variant === 'fire' ? `
    <g filter="url(#glow)">
      <path d="M ${cx} ${cy - r * 1.38} Q ${cx + r * 0.42} ${cy - r * 1.05} ${cx + r * 0.92} ${cy - r * 0.88}
        Q ${cx + r * 1.35} ${cy - r * 0.25} ${cx + r * 1.18} ${cy + r * 0.55}
        Q ${cx + r * 0.72} ${cy + r * 1.28} ${cx} ${cy + r * 1.26}
        Q ${cx - r * 0.72} ${cy + r * 1.28} ${cx - r * 1.18} ${cy + r * 0.55}
        Q ${cx - r * 1.35} ${cy - r * 0.25} ${cx - r * 0.92} ${cy - r * 0.88}
        Q ${cx - r * 0.42} ${cy - r * 1.05} ${cx} ${cy - r * 1.38} Z"
        fill="#ff7b29" opacity="0.52"/>
    </g>
  ` : variant === 'gold' ? `
    <g filter="url(#glow)">
      <circle cx="${cx}" cy="${cy}" r="${r * 1.22}" fill="#ffe266" opacity="0.48"/>
    </g>
  ` : '';

  const limbs = ballOnly ? '' : `
    <!-- 八字小长腿与圆圆脚丫 -->
    <g stroke="${INK}" stroke-width="${r * 0.088}" stroke-linecap="round" fill="none">
      <line x1="${cx - r * 0.14}" y1="${cy + r * 0.92}" x2="${cx - r * 0.52}" y2="${cy + r * 1.34 + legHop}"/>
      <line x1="${cx + r * 0.14}" y1="${cy + r * 0.92}" x2="${cx + r * 0.52}" y2="${cy + r * 1.34 + legHop}"/>
    </g>
    <circle cx="${cx - r * 0.56}" cy="${cy + r * 1.36 + legHop}" r="${r * 0.11}" fill="#4fa690" stroke="${INK}" stroke-width="${r * 0.06}"/>
    <circle cx="${cx + r * 0.56}" cy="${cy + r * 1.36 + legHop}" r="${r * 0.11}" fill="#4fa690" stroke="${INK}" stroke-width="${r * 0.06}"/>
    <!-- 左右直伸小手臂 -->
    <g stroke="${INK}" stroke-width="${r * 0.088}" stroke-linecap="round" fill="none">
      <line x1="${cx - r * 0.96}" y1="${cy - r * 0.04}" x2="${cx - r * 1.36}" y2="${cy + r * 0.04 + armAngle}"/>
      <line x1="${cx + r * 0.96}" y1="${cy - r * 0.04}" x2="${cx + r * 1.36}" y2="${cy + r * 0.04 + armAngle}"/>
    </g>
    <circle cx="${cx - r * 1.38}" cy="${cy + r * 0.04 + armAngle}" r="${r * 0.09}" fill="#c96295" stroke="${INK}" stroke-width="${r * 0.055}"/>
    <circle cx="${cx + r * 1.38}" cy="${cy + r * 0.04 + armAngle}" r="${r * 0.09}" fill="#c96295" stroke="${INK}" stroke-width="${r * 0.055}"/>
  `;

  return `
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${topColor}"/>
        <stop offset="56%" stop-color="${topColor}"/>
        <stop offset="100%" stop-color="${botColor}"/>
      </linearGradient>
    </defs>
    <g filter="url(#crayon)">
      ${fireAura}
      ${limbs}
      <!-- 外圆身体 -->
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gradId})" stroke="${INK}" stroke-width="${r * 0.095}"/>
      <!-- 波浪花边内环 -->
      <path d="${waveD}" fill="${ringFill}" stroke="${INK}" stroke-width="${r * 0.072}" stroke-linejoin="round"/>
      <!-- 内圆脸盘 -->
      <circle cx="${cx}" cy="${cy}" r="${holeR}" fill="${CREAM}" stroke="${INK}" stroke-width="${r * 0.07}"/>
      <!-- 开心笑脸 -->
      <ellipse cx="${cx - holeR * 0.56}" cy="${cy + holeR * 0.14}" rx="${r * 0.075}" ry="${r * 0.045}" fill="#ff8fb1" opacity="0.72"/>
      <ellipse cx="${cx + holeR * 0.56}" cy="${cy + holeR * 0.14}" rx="${r * 0.075}" ry="${r * 0.045}" fill="#ff8fb1" opacity="0.72"/>
      ${pose === 'action' ? `
        <path d="M ${cx - holeR * 0.48} ${cy - holeR * 0.1} Q ${cx - holeR * 0.3} ${cy - holeR * 0.34} ${cx - holeR * 0.12} ${cy - holeR * 0.1}" fill="none" stroke="${INK}" stroke-width="${r * 0.062}" stroke-linecap="round"/>
        <path d="M ${cx + holeR * 0.12} ${cy - holeR * 0.1} Q ${cx + holeR * 0.3} ${cy - holeR * 0.34} ${cx + holeR * 0.48} ${cy - holeR * 0.1}" fill="none" stroke="${INK}" stroke-width="${r * 0.062}" stroke-linecap="round"/>
      ` : `
        <circle cx="${cx - holeR * 0.32}" cy="${cy - holeR * 0.14}" r="${r * 0.065}" fill="${INK}"/>
        <circle cx="${cx + holeR * 0.32}" cy="${cy - holeR * 0.14}" r="${r * 0.065}" fill="${INK}"/>
        <circle cx="${cx - holeR * 0.36}" cy="${cy - holeR * 0.2}" r="${r * 0.022}" fill="${CREAM}"/>
        <circle cx="${cx + holeR * 0.28}" cy="${cy - holeR * 0.2}" r="${r * 0.022}" fill="${CREAM}"/>
      `}
      <path d="M ${cx - holeR * 0.38} ${cy + holeR * 0.14} Q ${cx} ${cy + holeR * 0.58} ${cx + holeR * 0.38} ${cy + holeR * 0.14}"
        fill="none" stroke="${INK}" stroke-width="${r * 0.068}" stroke-linecap="round"/>
      <!-- 亮白高光点 -->
      <path d="M ${cx - r * 0.65} ${cy - r * 0.5} A ${r * 0.8} ${r * 0.8} 0 0 1 ${cx + r * 0.08} ${cy - r * 0.82}"
        fill="none" stroke="${CREAM}" stroke-width="${r * 0.075}" stroke-linecap="round" opacity="0.55"/>
    </g>
  `;
}

async function buildCharacters() {
  const cell = 1024;
  const W = cell * 4;
  const H = cell * 2;
  const cells = [
    // Row 0: 0=1P待机, 1=1P托板/动作, 2=2P待机, 3=2P欢呼/动作
    drawBlueGridBody(cell * 0.5, cell * 0.47, 295, { pose: 'idle' }),
    drawBlueGridBody(cell * 1.5, cell * 0.47, 295, { pose: 'action' }),
    drawSmileyRingBody(cell * 2.5, cell * 0.46, 290, { pose: 'idle' }),
    drawSmileyRingBody(cell * 3.5, cell * 0.44, 290, { pose: 'action' }),
    // Row 1: 4=蓝格弹珠, 5=笑脸弹珠, 6=火焰弹珠, 7=金色合击弹珠
    drawBlueGridBody(cell * 0.5, cell * 1.5, 360, { ballOnly: true }),
    drawSmileyRingBody(cell * 1.5, cell * 1.5, 360, { ballOnly: true, variant: 'normal' }),
    drawSmileyRingBody(cell * 2.5, cell * 1.5, 330, { ballOnly: true, variant: 'fire' }),
    drawSmileyRingBody(cell * 3.5, cell * 1.5, 345, { ballOnly: true, variant: 'gold' }),
  ];
  const svg = svgWrap(W, H, cells.join('\n'));
  await sharp(Buffer.from(svg), { limitInputPixels: false })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(OUT, 'characters.webp'));
}

// 道具胶囊 + 弹珠机关 + 巡逻小怪（4x3, 每格 1024）
function drawCapsule(cx, cy, bg, border, letter, glyph) {
  return `
    <g filter="url(#crayonSoft)">
      <rect x="${cx - 390}" y="${cy - 220}" width="780" height="440" rx="220" fill="${bg}" stroke="${INK}" stroke-width="34"/>
      <rect x="${cx - 340}" y="${cy - 170}" width="680" height="340" rx="170" fill="none" stroke="${border}" stroke-width="22" opacity="0.8"/>
      <path d="M ${cx - 250} ${cy - 135} L ${cx + 150} ${cy - 135}" stroke="${CREAM}" stroke-width="28" stroke-linecap="round" opacity="0.65"/>
      <g transform="translate(${cx - 175}, ${cy})">${glyph}</g>
      <text x="${cx + 125}" y="${cy + 78}" text-anchor="middle" font-family="Arial Rounded MT Bold, Helvetica, sans-serif" font-weight="900" font-size="220" fill="${CREAM}" stroke="${INK}" stroke-width="20" paint-order="stroke">${letter}</text>
    </g>
  `;
}

async function buildItems() {
  const cell = 1024;
  const W = cell * 4;
  const H = cell * 3;
  const pos = (i) => [((i % 4) + 0.5) * cell, (Math.floor(i / 4) + 0.5) * cell];

  const items = [
    // 0: M 多球
    drawCapsule(...pos(0), '#f6b93b', '#fff1b8', 'M', `
      <circle cx="-55" cy="-42" r="56" fill="#ff7fa8" stroke="${INK}" stroke-width="18"/>
      <circle cx="52" cy="-18" r="56" fill="#6fd4ff" stroke="${INK}" stroke-width="18"/>
      <circle cx="-8" cy="58" r="56" fill="#92e685" stroke="${INK}" stroke-width="18"/>
    `),
    // 1: E 宽弹板
    drawCapsule(...pos(1), '#48b878', '#c8ffd8', 'E', `
      <rect x="-110" y="-34" width="220" height="68" rx="34" fill="#ffe169" stroke="${INK}" stroke-width="18"/>
      <path d="M -140 0 L -88 -42 L -88 42 Z M 140 0 L 88 -42 L 88 42 Z" fill="${CREAM}" stroke="${INK}" stroke-width="14" stroke-linejoin="round"/>
    `),
    // 2: F 火焰穿透
    drawCapsule(...pos(2), '#eb5e43', '#ffd29d', 'F', `
      <path d="M 0 -115 Q 92 -30 72 52 Q 48 110 0 110 Q -62 110 -78 46 Q -94 -26 -24 -76 Q -18 -20 8 -40 Q 22 -74 0 -115 Z"
        fill="#ffe066" stroke="${INK}" stroke-width="18" stroke-linejoin="round"/>
    `),
    // 3: G 磁力粘球
    drawCapsule(...pos(3), '#4b92e5', '#cbe6ff', 'G', `
      <path d="M -68 -80 L -68 18 A 68 68 0 0 0 68 18 L 68 -80" fill="none" stroke="#ff5c72" stroke-width="46" stroke-linecap="round"/>
      <path d="M -68 -80 L -68 18 A 68 68 0 0 0 68 18 L 68 -80" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
      <rect x="-92" y="-102" width="48" height="40" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="12"/>
      <rect x="44" y="-102" width="48" height="40" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="12"/>
    `),
    // 4: L 蓝格泡泡炮
    drawCapsule(...pos(4), '#5e76d6', '#d6e0ff', 'L', `
      <circle cx="-44" cy="-58" r="44" fill="#9ee8ff" stroke="${INK}" stroke-width="16"/>
      <circle cx="48" cy="-16" r="36" fill="#c7f4ff" stroke="${INK}" stroke-width="16"/>
      <rect x="-78" y="34" width="156" height="58" rx="22" fill="#ffe169" stroke="${INK}" stroke-width="16"/>
    `),
    // 5: S 缓速糖浆
    drawCapsule(...pos(5), '#9b72cf', '#ecd8ff', 'S', `
      <circle cx="0" cy="8" r="88" fill="#fff3c4" stroke="${INK}" stroke-width="18"/>
      <path d="M 0 -52 L 0 10 L 44 34" fill="none" stroke="${INK}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
    `),
    // 6: B 底线橡皮筋护盾
    drawCapsule(...pos(6), '#e86f9c', '#ffd6e6', 'B', `
      <path d="M -108 18 Q 0 -76 108 18" fill="none" stroke="#ffe46b" stroke-width="34" stroke-linecap="round"/>
      <path d="M -108 18 Q 0 -76 108 18" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
      <circle cx="-108" cy="18" r="24" fill="${CREAM}" stroke="${INK}" stroke-width="14"/>
      <circle cx="108" cy="18" r="24" fill="${CREAM}" stroke="${INK}" stroke-width="14"/>
    `),
    // 7: 1UP 加命
    drawCapsule(...pos(7), '#f0546b', '#ffe680', '+1', `
      <path d="M 0 88 C -110 18 -118 -72 -44 -88 C -10 -95 0 -56 0 -56 C 0 -56 10 -95 44 -88 C 118 -72 110 18 0 88 Z"
        fill="#ffe066" stroke="${INK}" stroke-width="18" stroke-linejoin="round"/>
    `),
    // 8: 圆形弹珠保险杠（常态）
    (() => {
      const [cx, cy] = pos(8);
      return `<g filter="url(#crayon)">
        <circle cx="${cx}" cy="${cy}" r="390" fill="#5da6e8" stroke="${INK}" stroke-width="38"/>
        <circle cx="${cx}" cy="${cy}" r="290" fill="#fff6d6" stroke="${INK}" stroke-width="28"/>
        <circle cx="${cx}" cy="${cy}" r="185" fill="#ff7aa2" stroke="${INK}" stroke-width="24"/>
        <polygon points="${cx},${cy - 125} ${cx + 36},${cy - 34} ${cx + 132},${cy - 28} ${cx + 56},${cy + 32} ${cx + 80},${cy + 124} ${cx},${cy + 68} ${cx - 80},${cy + 124} ${cx - 56},${cy + 32} ${cx - 132},${cy - 28} ${cx - 36},${cy - 34}"
          fill="#ffe266" stroke="${INK}" stroke-width="18" stroke-linejoin="round"/>
      </g>`;
    })(),
    // 9: 圆形弹珠保险杠（弹跳亮起态）
    (() => {
      const [cx, cy] = pos(9);
      return `<g filter="url(#crayon)">
        <circle cx="${cx}" cy="${cy}" r="430" fill="#ffe266" opacity="0.55" filter="url(#glow)"/>
        <circle cx="${cx}" cy="${cy}" r="390" fill="#ffcf44" stroke="${INK}" stroke-width="38"/>
        <circle cx="${cx}" cy="${cy}" r="290" fill="#ffffff" stroke="${INK}" stroke-width="28"/>
        <circle cx="${cx}" cy="${cy}" r="185" fill="#ff5488" stroke="${INK}" stroke-width="24"/>
        <polygon points="${cx},${cy - 135} ${cx + 40},${cy - 36} ${cx + 142},${cy - 30} ${cx + 60},${cy + 34} ${cx + 86},${cy + 132} ${cx},${cy + 74} ${cx - 86},${cy + 132} ${cx - 60},${cy + 34} ${cx - 142},${cy - 30} ${cx - 40},${cy - 36}"
          fill="#fff6b8" stroke="${INK}" stroke-width="18" stroke-linejoin="round"/>
      </g>`;
    })(),
    // 10: 巡逻涂鸦小怪
    (() => {
      const [cx, cy] = pos(10);
      return `<g filter="url(#crayon)">
        <path d="M ${cx - 260} ${cy + 120} Q ${cx - 330} ${cy - 80} ${cx - 180} ${cy - 230}
          Q ${cx} ${cy - 360} ${cx + 180} ${cy - 230}
          Q ${cx + 330} ${cy - 80} ${cx + 260} ${cy + 120}
          Q ${cx + 180} ${cy + 270} ${cx + 80} ${cy + 210}
          Q ${cx} ${cy + 290} ${cx - 80} ${cy + 210}
          Q ${cx - 180} ${cy + 270} ${cx - 260} ${cy + 120} Z"
          fill="#9d7be6" stroke="${INK}" stroke-width="36" stroke-linejoin="round"/>
        <circle cx="${cx - 100}" cy="${cy - 40}" r="58" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
        <circle cx="${cx + 100}" cy="${cy - 40}" r="58" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
        <circle cx="${cx - 88}" cy="${cy - 36}" r="26" fill="${INK}"/>
        <circle cx="${cx + 112}" cy="${cy - 36}" r="26" fill="${INK}"/>
        <path d="M ${cx - 80} ${cy + 85} Q ${cx} ${cy + 145} ${cx + 80} ${cy + 85}" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round"/>
      </g>`;
    })(),
    // 11: 蓝格泡泡炮弹 / 通用能量球
    (() => {
      const [cx, cy] = pos(11);
      return `<g filter="url(#crayonSoft)">
        <circle cx="${cx}" cy="${cy}" r="300" fill="#70d6ff" opacity="0.38" filter="url(#glow)"/>
        <circle cx="${cx}" cy="${cy}" r="240" fill="#94e4ff" stroke="${INK}" stroke-width="32"/>
        <circle cx="${cx - 65}" cy="${cy - 70}" r="62" fill="${CREAM}" opacity="0.88"/>
        <circle cx="${cx + 55}" cy="${cy + 50}" r="26" fill="${CREAM}" opacity="0.7"/>
      </g>`;
    })(),
  ];

  const svg = svgWrap(W, H, items.join('\n'));
  await sharp(Buffer.from(svg), { limitInputPixels: false })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(OUT, 'items.webp'));
}

// 4 位关底 BOSS（每位常态 + 蓄力态，共 4x2 = 8 格，每格 1024）
function drawBossCell(cx, cy, id, angry) {
  const aura = angry ? `<circle cx="${cx}" cy="${cy}" r="420" fill="#ff7a5c" opacity="0.4" filter="url(#glow)"/>` : '';
  if (id === 0) {
    // 1 号 BOSS：大磁铁章鱼
    return `<g filter="url(#crayon)">${aura}
      <!-- 触手 -->
      <path d="M ${cx - 260} ${cy + 130} Q ${cx - 340} ${cy + 270} ${cx - 220} ${cy + 340}" fill="none" stroke="#ff7396" stroke-width="64" stroke-linecap="round"/>
      <path d="M ${cx - 90} ${cy + 180} Q ${cx - 120} ${cy + 330} ${cx - 20} ${cy + 360}" fill="none" stroke="#ff7396" stroke-width="64" stroke-linecap="round"/>
      <path d="M ${cx + 90} ${cy + 180} Q ${cx + 120} ${cy + 330} ${cx + 20} ${cy + 360}" fill="none" stroke="#ff7396" stroke-width="64" stroke-linecap="round"/>
      <path d="M ${cx + 260} ${cy + 130} Q ${cx + 340} ${cy + 270} ${cx + 220} ${cy + 340}" fill="none" stroke="#ff7396" stroke-width="64" stroke-linecap="round"/>
      <!-- 大磁铁帽子 -->
      <path d="M ${cx - 220} ${cy - 40} L ${cx - 220} ${cy - 210} A 220 200 0 0 1 ${cx + 220} ${cy - 210} L ${cx + 220} ${cy - 40}"
        fill="none" stroke="#e84a5f" stroke-width="96" stroke-linecap="round"/>
      <path d="M ${cx - 220} ${cy - 40} L ${cx - 220} ${cy - 210} A 220 200 0 0 1 ${cx + 220} ${cy - 210} L ${cx + 220} ${cy - 40}"
        fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round"/>
      <!-- 圆圆身体 -->
      <ellipse cx="${cx}" cy="${cy + 30}" rx="285" ry="230" fill="#ff8fb1" stroke="${INK}" stroke-width="34"/>
      <circle cx="${cx - 105}" cy="${cy - 10}" r="58" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
      <circle cx="${cx + 105}" cy="${cy - 10}" r="58" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
      <circle cx="${cx - 95}" cy="${cy - 4}" r="26" fill="${INK}"/>
      <circle cx="${cx + 95}" cy="${cy - 4}" r="26" fill="${INK}"/>
      ${angry
        ? `<circle cx="${cx}" cy="${cy + 110}" r="58" fill="#591c34" stroke="${INK}" stroke-width="22"/>`
        : `<path d="M ${cx - 90} ${cy + 95} Q ${cx} ${cy + 165} ${cx + 90} ${cy + 95}" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round"/>`}
    </g>`;
  }
  if (id === 1) {
    // 2 号 BOSS：方块叠叠怪
    return `<g filter="url(#crayon)">${aura}
      <rect x="${cx - 330}" y="${cy - 60}" width="660" height="310" rx="52" fill="#f7b249" stroke="${INK}" stroke-width="34"/>
      <rect x="${cx - 245}" y="${cy - 280}" width="490" height="250" rx="46" fill="#59b8e6" stroke="${INK}" stroke-width="34"/>
      <rect x="${cx - 120}" y="${cy - 395}" width="240" height="140" rx="34" fill="#92d66c" stroke="${INK}" stroke-width="30"/>
      <circle cx="${cx - 110}" cy="${cy - 155}" r="52" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
      <circle cx="${cx + 110}" cy="${cy - 155}" r="52" fill="${CREAM}" stroke="${INK}" stroke-width="22"/>
      <rect x="${cx - 130}" y="${cy - 175}" width="40" height="40" rx="10" fill="${INK}"/>
      <rect x="${cx + 90}" y="${cy - 175}" width="40" height="40" rx="10" fill="${INK}"/>
      <rect x="${cx - 165}" y="${cy + 45}" width="330" height="105" rx="34" fill="${angry ? '#ff5964' : CREAM}" stroke="${INK}" stroke-width="26"/>
      <line x1="${cx - 60}" y1="${cy + 45}" x2="${cx - 60}" y2="${cy + 150}" stroke="${INK}" stroke-width="20"/>
      <line x1="${cx + 60}" y1="${cy + 45}" x2="${cx + 60}" y2="${cy + 150}" stroke="${INK}" stroke-width="20"/>
    </g>`;
  }
  if (id === 2) {
    // 3 号 BOSS：旋转风车王
    const blades = [
      { a: 0, c: '#ff6b8b' },
      { a: 90, c: '#ffd95a' },
      { a: 180, c: '#65d18c' },
      { a: 270, c: '#69b4ff' },
    ].map(({ a, c }) => `
      <g transform="rotate(${a + (angry ? 22 : 0)} ${cx} ${cy})">
        <path d="M ${cx} ${cy} L ${cx - 80} ${cy - 390} Q ${cx + 120} ${cy - 410} ${cx + 165} ${cy - 210} Z"
          fill="${c}" stroke="${INK}" stroke-width="30" stroke-linejoin="round"/>
      </g>
    `).join('');
    return `<g filter="url(#crayon)">${aura}
      ${blades}
      <circle cx="${cx}" cy="${cy}" r="195" fill="${CREAM}" stroke="${INK}" stroke-width="34"/>
      <circle cx="${cx - 68}" cy="${cy - 24}" r="32" fill="${INK}"/>
      <circle cx="${cx + 68}" cy="${cy - 24}" r="32" fill="${INK}"/>
      ${angry
        ? `<path d="M ${cx - 75} ${cy + 75} L ${cx - 25} ${cy + 40} L ${cx + 25} ${cy + 75} L ${cx + 75} ${cy + 40}" fill="none" stroke="#d93b58" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="M ${cx - 66} ${cy + 44} Q ${cx} ${cy + 106} ${cx + 66} ${cy + 44}" fill="none" stroke="${INK}" stroke-width="24" stroke-linecap="round"/>`}
    </g>`;
  }
  // 4 号 BOSS：巨型涂鸦陀螺
  return `<g filter="url(#crayon)">${aura}
    <polygon points="${cx},${cy + 410} ${cx - 320},${cy + 40} ${cx + 320},${cy + 40}" fill="#8f6ee8" stroke="${INK}" stroke-width="34" stroke-linejoin="round"/>
    <ellipse cx="${cx}" cy="${cy + 30}" rx="375" ry="150" fill="#ff73a2" stroke="${INK}" stroke-width="34"/>
    <ellipse cx="${cx}" cy="${cy - 55}" rx="315" ry="125" fill="#ffd95a" stroke="${INK}" stroke-width="32"/>
    <ellipse cx="${cx}" cy="${cy - 140}" rx="230" ry="105" fill="#6fd4ff" stroke="${INK}" stroke-width="30"/>
    <rect x="${cx - 56}" y="${cy - 360}" width="112" height="170" rx="44" fill="#ff5964" stroke="${INK}" stroke-width="28"/>
    <circle cx="${cx - 95}" cy="${cy - 45}" r="42" fill="${CREAM}" stroke="${INK}" stroke-width="20"/>
    <circle cx="${cx + 95}" cy="${cy - 45}" r="42" fill="${CREAM}" stroke="${INK}" stroke-width="20"/>
    <circle cx="${cx - 88}" cy="${cy - 42}" r="20" fill="${INK}"/>
    <circle cx="${cx + 88}" cy="${cy - 42}" r="20" fill="${INK}"/>
    <path d="M ${cx - 90} ${cy + 55} Q ${cx} ${cy + (angry ? 12 : 112)} ${cx + 90} ${cy + 55}" fill="none" stroke="${INK}" stroke-width="24" stroke-linecap="round"/>
  </g>`;
}

async function buildBosses() {
  const cell = 1024;
  const W = cell * 4;
  const H = cell * 2;
  const parts = [];
  for (let i = 0; i < 4; i++) {
    parts.push(drawBossCell((i + 0.5) * cell, 0.5 * cell, i, false));
    parts.push(drawBossCell((i + 0.5) * cell, 1.5 * cell, i, true));
  }
  const svg = svgWrap(W, H, parts.join('\n'));
  await sharp(Buffer.from(svg), { limitInputPixels: false })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(OUT, 'bosses.webp'));
}

// 砖块与传送门图集（4x3, 每格 512）
function drawBrickCell(x, y, fill, hi, extra = '') {
  const padX = 24;
  const padY = 128;
  const bw = 512 - padX * 2;
  const bh = 512 - padY * 2;
  return `<g filter="url(#crayonSoft)">
    <rect x="${x + padX}" y="${y + padY}" width="${bw}" height="${bh}" rx="42" fill="${fill}" stroke="${INK}" stroke-width="26"/>
    <path d="M ${x + padX + 44} ${y + padY + 46} L ${x + padX + bw - 44} ${y + padY + 46}" stroke="${hi}" stroke-width="28" stroke-linecap="round" opacity="0.72"/>
    <path d="M ${x + padX + 54} ${y + padY + bh - 44} L ${x + padX + bw - 54} ${y + padY + bh - 44}" stroke="${INK}" stroke-width="18" stroke-linecap="round" opacity="0.22"/>
    ${extra}
  </g>`;
}

function drawPortalCell(cx, cy, outer, mid, inner) {
  return `<g filter="url(#crayonSoft)">
    <circle cx="${cx}" cy="${cy}" r="220" fill="${outer}" opacity="0.35" filter="url(#glow)"/>
    <circle cx="${cx}" cy="${cy}" r="185" fill="${outer}" stroke="${INK}" stroke-width="24"/>
    <circle cx="${cx}" cy="${cy}" r="128" fill="${mid}" stroke="${CREAM}" stroke-width="16" stroke-dasharray="48 26"/>
    <circle cx="${cx}" cy="${cy}" r="66" fill="${inner}" stroke="${INK}" stroke-width="14"/>
  </g>`;
}

async function buildBricks() {
  const cell = 512;
  const W = cell * 4;
  const H = cell * 3;
  const xy = (i) => [(i % 4) * cell, Math.floor(i / 4) * cell];
  const palette = [
    ['#f26a7e', '#ffc9d2'], // 0 珊瑚红
    ['#54aee6', '#c9ecff'], // 1 天青蓝
    ['#f5c946', '#fff5ba'], // 2 明鹅黄
    ['#62c47d', '#c9f7d6'], // 3 草木绿
    ['#a67be8', '#e6d6ff'], // 4 薰衣草紫
    ['#f59449', '#ffe0bf'], // 5 蜜桃橙
  ];
  const cells = palette.map(([fill, hi], i) => drawBrickCell(...xy(i), fill, hi));

  // 6 加固银蓝砖（完整）
  const [x6, y6] = xy(6);
  cells.push(drawBrickCell(x6, y6, '#8ea6c7', '#e6f0ff', `
    <circle cx="${x6 + 86}" cy="${y6 + 256}" r="22" fill="#dce9ff" stroke="${INK}" stroke-width="12"/>
    <circle cx="${x6 + 426}" cy="${y6 + 256}" r="22" fill="#dce9ff" stroke="${INK}" stroke-width="12"/>
    <line x1="${x6 + 140}" y1="${y6 + 256}" x2="${x6 + 372}" y2="${y6 + 256}" stroke="#dce9ff" stroke-width="18" stroke-linecap="round"/>
  `));

  // 7 加固砖（裂纹态）
  const [x7, y7] = xy(7);
  cells.push(drawBrickCell(x7, y7, '#758cad', '#c8dcf7', `
    <path d="M ${x7 + 160} ${y7 + 140} L ${x7 + 235} ${y7 + 230} L ${x7 + 205} ${y7 + 275} L ${x7 + 315} ${y7 + 370}" fill="none" stroke="${INK}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M ${x7 + 340} ${y7 + 150} L ${x7 + 275} ${y7 + 245}" fill="none" stroke="${INK}" stroke-width="16" stroke-linecap="round"/>
  `));

  // 8 爆炸彩笔砖
  const [x8, y8] = xy(8);
  cells.push(drawBrickCell(x8, y8, '#ff5e4d', '#ffd685', `
    <polygon points="${x8 + 256},${y8 + 166} ${x8 + 282},${y8 + 226} ${x8 + 346},${y8 + 226} ${x8 + 296},${y8 + 266} ${x8 + 316},${y8 + 328} ${x8 + 256},${y8 + 290} ${x8 + 196},${y8 + 328} ${x8 + 216},${y8 + 266} ${x8 + 166},${y8 + 226} ${x8 + 230},${y8 + 226}"
      fill="#ffe45e" stroke="${INK}" stroke-width="16" stroke-linejoin="round"/>
  `));

  // 9 不可破坏金块砖
  const [x9, y9] = xy(9);
  cells.push(drawBrickCell(x9, y9, '#d6a23e', '#fff0a8', `
    <rect x="${x9 + 82}" y="${y9 + 180}" width="348" height="152" rx="22" fill="none" stroke="#7d5310" stroke-width="16"/>
    <circle cx="${x9 + 114}" cy="${y9 + 212}" r="14" fill="#fff2b0" stroke="${INK}" stroke-width="8"/>
    <circle cx="${x9 + 398}" cy="${y9 + 212}" r="14" fill="#fff2b0" stroke="${INK}" stroke-width="8"/>
    <circle cx="${x9 + 114}" cy="${y9 + 300}" r="14" fill="#fff2b0" stroke="${INK}" stroke-width="8"/>
    <circle cx="${x9 + 398}" cy="${y9 + 300}" r="14" fill="#fff2b0" stroke="${INK}" stroke-width="8"/>
  `));

  // 10 蓝色传送门, 11 粉色传送门
  const [x10, y10] = xy(10);
  const [x11, y11] = xy(11);
  cells.push(drawPortalCell(x10 + 256, y10 + 256, '#3897f0', '#96dcff', '#e8f9ff'));
  cells.push(drawPortalCell(x11 + 256, y11 + 256, '#eb5c9e', '#ffadd2', '#fff0f7'));

  const svg = svgWrap(W, H, cells.join('\n'));
  await sharp(Buffer.from(svg), { limitInputPixels: false })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(OUT, 'bricks.webp'));
}

// 4 张 2560x1920 高清低饱和深色底背景（保证砖块、弹珠、弹板对比度极高）
async function buildBackgrounds() {
  const W = 2560;
  const H = 1920;

  const themes = [
    // field-1: 磁力画板乐园（呼应磁力板六边形蜂窝底纹 + 深靛温柔夜色）
    (() => {
      const hexes = [];
      const stepX = 112;
      const stepY = 96;
      for (let row = 0; row <= Math.ceil(H / stepY) + 1; row++) {
        for (let col = 0; col <= Math.ceil(W / stepX) + 1; col++) {
          const cx = col * stepX + (row % 2) * (stepX / 2);
          const cy = row * stepY;
          const r = 46;
          const pts = Array.from({ length: 6 }, (_, k) => {
            const a = (k * Math.PI) / 3 + Math.PI / 6;
            return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
          }).join(' ');
          hexes.push(`<polygon points="${pts}" fill="none" stroke="#47669c" stroke-width="3" opacity="0.22"/>`);
        }
      }
      return svgWrap(W, H, `
        <rect width="${W}" height="${H}" fill="url(#bg1)"/>
        <g>${hexes.join('')}</g>
        <circle cx="420" cy="360" r="340" fill="#5e96d6" opacity="0.12"/>
        <circle cx="2160" cy="1480" r="420" fill="#d46e9b" opacity="0.11"/>
        <circle cx="1320" cy="960" r="560" fill="#52b29b" opacity="0.08"/>
      `, `<linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#19284a"/><stop offset="100%" stop-color="#111d38"/>
      </linearGradient>`);
    })(),

    // field-2: 积木弹跳谷
    svgWrap(W, H, `
      <rect width="${W}" height="${H}" fill="url(#bg2)"/>
      <g opacity="0.18">
        <rect x="180" y="1280" width="380" height="640" rx="44" fill="#e89a54"/>
        <rect x="640" y="1420" width="420" height="500" rx="44" fill="#68b884"/>
        <rect x="1480" y="1350" width="460" height="570" rx="44" fill="#639fe0"/>
        <rect x="2020" y="1180" width="380" height="740" rx="44" fill="#d9729c"/>
      </g>
      <g fill="#ffe484" opacity="0.32">
        <circle cx="340" cy="310" r="14"/><circle cx="880" cy="220" r="18"/><circle cx="1640" cy="340" r="12"/>
        <circle cx="2220" cy="260" r="16"/><circle cx="1220" cy="480" r="11"/><circle cx="520" cy="680" r="13"/>
      </g>
    `, `<linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#221e42"/><stop offset="100%" stop-color="#141830"/>
    </linearGradient>`),

    // field-3: 星光传送站
    svgWrap(W, H, `
      <rect width="${W}" height="${H}" fill="url(#bg3)"/>
      <g fill="none" stroke="#85a8f0" stroke-width="6" opacity="0.16" stroke-dasharray="28 24">
        <circle cx="1280" cy="960" r="460"/>
        <circle cx="1280" cy="960" r="760"/>
        <circle cx="1280" cy="960" r="1080"/>
      </g>
      <circle cx="620" cy="520" r="240" fill="#52a8ff" opacity="0.1"/>
      <circle cx="1960" cy="1340" r="290" fill="#eb6ba8" opacity="0.1"/>
    `, `<linearGradient id="bg3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#18163b"/><stop offset="50%" stop-color="#211848"/><stop offset="100%" stop-color="#111936"/>
    </linearGradient>`),

    // field-4: 彩虹弹珠塔
    svgWrap(W, H, `
      <rect width="${W}" height="${H}" fill="url(#bg4)"/>
      <g fill="none" stroke-width="70" opacity="0.13" stroke-linecap="round">
        <path d="M 220 1920 A 1060 1060 0 0 1 2340 1920" stroke="#ff6b8b"/>
        <path d="M 320 1920 A 960 960 0 0 1 2240 1920" stroke="#ffd95a"/>
        <path d="M 420 1920 A 860 860 0 0 1 2140 1920" stroke="#62c47d"/>
        <path d="M 520 1920 A 760 760 0 0 1 2040 1920" stroke="#54aee6"/>
        <path d="M 620 1920 A 660 660 0 0 1 1940 1920" stroke="#a67be8"/>
      </g>
    `, `<linearGradient id="bg4" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#221740"/><stop offset="100%" stop-color="#131c3a"/>
    </linearGradient>`),
  ];

  for (let i = 0; i < themes.length; i++) {
    await sharp(Buffer.from(themes[i]), { limitInputPixels: false })
      .webp({ quality: 90 })
      .toFile(path.join(OUT, `field-${i + 1}.webp`));
  }
}

// 世界地图第 11 地标彩笔贴图（512x512 透明底）
async function buildAtlasLandmark() {
  const S = 512;
  const svg = svgWrap(S, S, `
    <g filter="url(#crayonSoft)">
      <!-- 柔和纸白底晕，让地标在地图底图上清晰浮出 -->
      <ellipse cx="256" cy="378" rx="205" ry="72" fill="#fff6df" opacity="0.86" stroke="${INK}" stroke-width="14"/>
      <!-- 彩虹弹珠乐园拱门 -->
      <path d="M 96 360 A 160 175 0 0 1 416 360" fill="none" stroke="#ff7aa2" stroke-width="34" stroke-linecap="round"/>
      <path d="M 122 360 A 134 148 0 0 1 390 360" fill="none" stroke="#ffd95a" stroke-width="26" stroke-linecap="round"/>
      <path d="M 148 360 A 108 120 0 0 1 364 360" fill="none" stroke="#69b4ff" stroke-width="22" stroke-linecap="round"/>
      <path d="M 88 360 A 168 184 0 0 1 424 360" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
      <!-- 拱顶小彩球 -->
      <circle cx="256" cy="144" r="34" fill="#ffe266" stroke="${INK}" stroke-width="11"/>
      <polygon points="256,120 264,137 282,139 268,151 272,169 256,160 240,169 244,151 230,139 248,137" fill="#ff5e7e"/>
      <!-- 拱门前并肩站着的两只圆球小怪兽 -->
      ${drawBlueGridBody(178, 304, 68, { pose: 'idle' })}
      ${drawSmileyRingBody(334, 304, 68, { pose: 'action' })}
    </g>
  `);
  await sharp(Buffer.from(svg))
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(path.join(ASSETS, 'atlas-pinball.webp'));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(ASSETS, { recursive: true });
  await Promise.all([
    buildCharacters(),
    buildItems(),
    buildBosses(),
    buildBricks(),
    buildBackgrounds(),
    buildAtlasLandmark(),
  ]);
  console.log('滚滚弹珠城高清彩笔素材已生成：', OUT, '与', path.join(ASSETS, 'atlas-pinball.webp'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
