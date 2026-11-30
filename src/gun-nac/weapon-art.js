// 中国战机武器与技能的画法：用原版 FC 武器精灵的高清重绘图集（public/gun-nac/weapons.webp）。
// 哪一发子弹用哪张精灵、画多大、转不转，只在这里决定；Three.js 战场与说明书演示屏共用，保证两边一致。
import { WEAPON_SPRITES as SPRITES } from './weapon-atlas.js';
import { crescentDrawSize } from './crescent.js';

export { WEAPON_ATLAS, WEAPON_SPRITES } from './weapon-atlas.js';

// 精灵一格含外围留的 1 个源像素边：画出来的方块比内容大 2 个源像素乘以倍数。
function sprite(name, kx, ky = kx) {
  const s = SPRITES[name];
  return { name, w: (s.srcW + 2 * s.pad) * kx, h: (s.srcH + 2 * s.pad) * ky };
}

// 按目标内容宽度画：内容宽 = 原版源像素宽 × 倍数。
const byWidth = (name, width, height = null) => {
  const s = SPRITES[name];
  return sprite(name, width / s.srcW, height == null ? width / s.srcW : height / s.srcH);
};

/** 玩家一发子弹用哪张精灵。turn 为真时随飞行方向转动，否则保持原样（圆球、月牙自己带帧）。 */
export function shotArt(shot, override = {}) {
  const r = override.r ?? shot.r;
  switch (shot.gun) {
    case 1:
      return { ...sprite('g1', 1.3), turn: true };
    case 2: {
      // 原版小圆球 16 像素、大圆球 24 像素；等级越高球越大，过 6 换成大球。
      const name = r >= 6 ? 'g2L' : 'g2s';
      const diameter = override.diameter ?? Math.max(11, r * 3.2);
      return { ...byWidth(name, diameter), turn: false };
    }
    case 3: {
      const frame = Math.floor((shot.age || 0) / 3) % 6;
      return { ...byWidth('g3b' + frame, crescentDrawSize(r) * 1.7), turn: false };
    }
    case 4:
      return { ...byWidth('g4c', 9.5, shot.span || 12), turn: true };
    default:
      return { ...byWidth(Math.round((shot.x || 0) / 3) % 2 ? 'g5b' : 'g5a', 3.2, 11), turn: true };
  }
}

/** 敌方月牙（首领「弯月」）用原版橙色月牙帧。 */
export function enemyCrescentArt(age = 0) {
  return byWidth('g3o' + (Math.floor(age / 3) % 6), 12);
}

/** 拾取物图标：1～5 号圆标、F B T W 方标、P 芯片。没有对应图标时返回 null。 */
export function itemIconArt(kind, size = 14) {
  if (kind.startsWith('gun')) return byWidth('i' + kind.slice(3), size);
  if (kind.startsWith('bomb')) return byWidth('i' + kind.slice(4), size);
  if (kind === 'chip') return byWidth('iP', size * 0.6, size * 0.95);
  return null;
}

/** F 火环：一圈圈旋转的火球，外圈顺转、内圈逆转。 */
export function fireOrbs(x, y, ring, age) {
  const orbs = [];
  const layers = [
    [ring, 1, 9],
    [ring * 0.6, -1, 8],
  ];
  for (const [radius, dir, gap] of layers) {
    if (radius < 6) continue;
    const count = Math.max(6, Math.min(40, Math.round((Math.PI * 2 * radius) / gap)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + age * 0.045 * dir;
      orbs.push({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, ...byWidth('bF', radius === ring ? 15 : 12) });
    }
  }
  return orbs;
}

/** T 雷电：折线上排一串原版小电弧，沿折线方向转，两帧交替闪。 */
export function boltChain(points, width, age) {
  const bolts = [];
  const size = 9 + width * 1.2;
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1],
      [x2, y2] = points[i];
    const dx = x2 - x1,
      dy = y2 - y1,
      len = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.round(len / (size * 0.78)));
    // 原版电弧斜着画（右上方向），转到线段方向。
    const turn = Math.atan2(dy, dx) + Math.PI / 4;
    for (let j = 0; j <= steps; j++, n++) {
      const name = (n + Math.floor(age / 2)) % 2 ? 'bT1' : 'bT0';
      bolts.push({ x: x1 + (dx * j) / steps, y: y1 + (dy * j) / steps, turn, ...byWidth(name, size) });
    }
  }
  return bolts;
}

/** B 冰壁：一整条原版冰晶纹竖柱，宽度跟着等级。 */
export function iceWallArt(width) {
  return { name: 'bB', w: width, h: 240 };
}

/** W 水弹：升空的小水滴与落下的大水滴。 */
export const waterDropArt = () => byWidth('bWl', 11);
export const waterSeedArt = (power) => byWidth('bWs', 5 + power);
