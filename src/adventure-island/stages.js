// FC 初代《冒险岛 1》8 座海岛，每岛一整条长长的大关：4 段地貌按 stageScripts 的段落脚本首尾相接，
// 关底是换头大魔王。段落内部的细节由按关卡编号固定的随机数决定，同一关每次进入都是同一张图。

import { GROUND_Y, MAX_GAP, MAX_RISE, TILE_SIZE, VIEW_H, VIEW_W } from './geometry.js';
import { SEGMENTS, createBuilder, runSegment, runStart } from './segments.js';
import { STAGE_SCRIPTS, targetLength } from './stageScripts.js';

export { GROUND_Y, TILE_SIZE, VIEW_H, VIEW_W };

export const THEMES = Object.freeze([
  { id: 1, name: '椰林丛林', music: 'island', slippery: false, accent: '#5ad462' },
  { id: 2, name: '钟乳洞窟', music: 'cave', slippery: false, accent: '#7f84b8' },
  { id: 3, name: '碧海云崖', music: 'island', slippery: false, accent: '#58c474' },
  { id: 4, name: '夕阳图腾', music: 'island', slippery: false, accent: '#e8a846' },
  { id: 5, name: '翡翠飞瀑', music: 'island', slippery: false, accent: '#4eb88a' },
  { id: 6, name: '星夜密林', music: 'cave', slippery: false, accent: '#3c8c84' },
  { id: 7, name: '极光冰原', music: 'ice', slippery: true, accent: '#9cd8ff' },
  { id: 8, name: '火山要塞', music: 'cave', slippery: false, accent: '#ff7a48' },
]);

export const BONUS_THEME_ID = 9;

export const AREA_NAMES = Object.freeze([
  '椰风海滩',
  '珊瑚栈桥',
  '水晶洞窟',
  '极光冰崖',
  '火山峡谷',
  '彩虹云海',
  '暗夜遗迹',
  '魔王赤岛',
]);

// 每座岛 4 段地貌的排布：每座岛首段地貌与关名一致（8 关覆盖 8 种开场），同岛 4 段互不重复，相邻两段（含跨岛）也不重复
const AREA_THEME_MATRIX = [
  [1, 2, 3, 4], // 1 椰风海滩：椰林丛林开场
  [5, 6, 3, 4], // 2 珊瑚栈桥：翡翠飞瀑开场
  [2, 1, 7, 8], // 3 水晶洞窟：钟乳洞窟开场
  [7, 5, 6, 4], // 4 极光冰崖：极光冰原开场
  [8, 3, 2, 6], // 5 火山峡谷：火山要塞开场
  [3, 1, 5, 4], // 6 彩虹云海：碧海云崖开场
  [6, 2, 3, 8], // 7 暗夜遗迹：星夜密林开场
  [4, 7, 5, 8], // 8 魔王赤岛：夕阳图腾赤红开场 → 火山要塞终战
];

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export const TOTAL_STAGES = 8;
export const SECTIONS_PER_STAGE = 4;
export const CHECKPOINT_SPACING = 1300;

export function getStageMeta(stageIndex) {
  const idx = Math.max(0, Math.min(TOTAL_STAGES - 1, stageIndex | 0));
  const area = idx + 1;
  const themeId = AREA_THEME_MATRIX[idx][0];
  return {
    index: idx,
    area,
    code: String(area),
    areaName: AREA_NAMES[idx],
    themeId,
    theme: THEMES[themeId - 1],
  };
}

// 某个横坐标所在的地貌段；奖励关和终点之外按最近一段算
export function sectionAt(stage, x) {
  const list = stage.sections;
  let sec = list[0];
  for (const s of list) {
    if (x >= s.x0) sec = s;
  }
  return sec;
}

export function themeAt(stage, x) {
  return THEMES[sectionAt(stage, x).themeId - 1];
}

function themeSegmentNames(themeId) {
  return Object.entries(SEGMENTS)
    .filter(([, seg]) => seg.theme === themeId)
    .map(([name]) => name);
}

// 云端奖励关：一个个排在主线终点右侧很远处，进出都由引擎瞬移，掉下去直接回主线
function buildBonusRoom(b, fromX, entryX, entryY) {
  const x0 = Math.ceil(fromX / 16) * 16;
  const padY = GROUND_Y - 10;
  const zone = (x, w, y) => {
    b.segments.push({ x, w, y, kind: 'ground', zone: 'bonus' });
  };
  zone(x0, 140, padY);
  b.fruitLine(x0 + 30, x0 + 120, padY - 26, 4);
  let cx = x0 + 170;
  const rise = [16, 32, 48, 64, 48, 32];
  rise.forEach((dy, i) => {
    b.platform({ x: cx, y: padY - dy, w: 44, kind: 'cloud' });
    b.fruitArc(cx - 6, cx + 50, padY - dy - 22, 14, 3);
    if (i === 3) b.fruit(cx + 22, padY - dy - 70, 'milk');
    cx += 64;
  });
  zone(cx, 170, padY);
  b.spring(cx + 50, padY);
  const hy = padY - 92;
  for (let i = 0; i < 3; i++) {
    b.platform({ x: cx + 80 + i * 62, y: hy, w: 46, kind: 'cloud' });
    b.fruitLine(cx + 86 + i * 62, cx + 120 + i * 62, hy - 20, 2);
  }
  b.fruitArc(cx + 20, cx + 150, padY - 30, 30, 6);
  cx += 170 + 40;
  [24, 40, 24, 8].forEach((dy) => {
    b.platform({ x: cx, y: padY - dy, w: 44, kind: 'cloud', moving: true, axis: 'y', range: 6, speed: 0.04, phase: cx * 0.01 });
    b.fruitArc(cx - 4, cx + 48, padY - dy - 22, 12, 3);
    cx += 66;
  });
  zone(cx, 220, padY);
  b.pot(cx + 70, padY);
  b.fruitLine(cx + 30, cx + 150, padY - 26, 4);
  const exitX = cx + 180;
  return {
    x0,
    x1: cx + 220,
    exitX,
    startX: x0 + 30,
    startY: padY,
    returnX: entryX + 36,
    returnY: entryY,
  };
}

function pickCheckpoints(b, limitX) {
  const blockers = [
    ...b.enemies.map((e) => e.baseX),
    ...b.hazards.map((h) => h.x),
    ...b.rocks.map((r) => r.x),
  ];
  // 滚石从发射口往左滚很远，整段坡道都不能放路标
  const chutes = b.hazards.filter((h) => h.type === 'boulderGen').map((h) => [h.x - 300, h.x + 40]);
  // 木筏出发岸边缘留出足够起跑和观望空间，不紧贴水岸放路标
  const raftDocks = b.platforms.filter((pl) => pl.kind === 'raft').map((pl) => pl.startX);
  const clear = (x) =>
    blockers.every((bx) => Math.abs(bx - x) > 72) &&
    chutes.every(([a, z]) => x < a || x > z) &&
    raftDocks.every((rx) => x < rx - 48 || x > rx + 24);
  const spots = [
    ...b.safe,
    ...b.segments.filter((g) => !g.zone).map((g) => ({ x0: g.x, x1: g.x + g.w, y: g.y })),
  ].filter((s) => s.x1 <= limitX);
  const cps = [{ index: 1, x: 32, y: GROUND_Y }];
  for (;;) {
    const last = cps[cps.length - 1];
    const target = last.x + CHECKPOINT_SPACING;
    if (target > limitX - 400) break;
    let best = null;
    for (const maxStep of [1800, 2600, 4000]) {
      let bestD = Infinity;
      for (const s of spots) {
        for (let x = s.x0 + 24; x <= s.x1 - 24; x += 8) {
          if (x - last.x < 700 || x - last.x > maxStep || !clear(x)) continue;
          const d = Math.abs(x - target);
          if (d < bestD) {
            bestD = d;
            best = { x, y: s.y };
          }
        }
      }
      if (best) break;
    }
    if (!best) break;
    cps.push({ index: cps.length + 1, x: best.x, y: best.y });
  }
  return cps;
}

/**
 * 构建第 stageIndex 座岛（0..7）的整条大关：4 段地貌依次相接，每段沿用原小关的段落脚本和长度，
 * 关底是魔王舞台；另有各段隐藏蛋通往的云端奖励关。
 */
export function buildStage(stageIndex) {
  const meta = getStageMeta(stageIndex);
  const { area } = meta;
  const rng = makeRng(19860912 + meta.index * 7919);
  const b = createBuilder({ stageIndex: meta.index, area, rng });
  const endWidth = 290;
  const sections = [];

  AREA_THEME_MATRIX[meta.index].forEach((themeId, s) => {
    const sectionIndex = meta.index * SECTIONS_PER_STAGE + s;
    const x0 = b.x;
    const usedFrom = b.used.length;
    b.setSection(sectionIndex, themeId);
    if (s === 0) runStart(b);
    for (const name of STAGE_SCRIPTS[sectionIndex]) runSegment(b, name);

    // 不够本段目标长度时用本地貌段落和歇脚段交替补足，最后用一段刚好长度的平地收尾
    const last = s === SECTIONS_PER_STAGE - 1;
    const contentTarget = x0 + targetLength(sectionIndex) - (last ? endWidth : 0);
    const fillers = themeSegmentNames(themeId);
    let k = 0;
    while (contentTarget - b.x > 560) {
      runSegment(b, k % 2 === 0 ? 'rest' : fillers[Math.floor(k / 2) % fillers.length]);
      k++;
    }
    if (contentTarget - b.x > 0) {
      const w = Math.max(80, contentTarget - b.x);
      const fx = b.flat(w);
      b.fruitLine(fx + 30, fx + w - 30, b.y - 26, Math.max(1, Math.round(w / 240)));
      b.decorRun(fx, fx + w, b.y);
    }
    sections.push({ index: s, sectionIndex, themeId, x0, x1: b.x, plan: b.used.slice(usedFrom).map((u) => u.name) });
  });

  // 关底：带高低台的魔王舞台
  b.y = GROUND_Y;
  const endStartX = b.x;
  b.ground(endStartX, endWidth, GROUND_Y);
  b.x += endWidth;
  const goalX = endStartX + 40;
  const bossArenaX = endStartX + 16;
  if (area >= 2) {
    b.platform({ x: bossArenaX + 52, y: GROUND_Y - 44, w: 48, kind: 'ledge', arena: true });
    b.platform({ x: bossArenaX + 132, y: GROUND_Y - 44, w: 48, kind: 'ledge', arena: true });
  }
  const length = b.x;
  sections[sections.length - 1].x1 = length;

  const checkpoints = pickCheckpoints(b, endStartX);
  b.themeId = BONUS_THEME_ID;
  const bonusRooms = [];
  let roomX = length + 900;
  for (const entry of b.bonusEntries) {
    const room = buildBonusRoom(b, roomX, entry.x, entry.y);
    bonusRooms.push(room);
    roomX = room.x1 + 900;
  }

  return {
    ...meta,
    sections,
    length,
    goalX,
    bossArenaX,
    segments: b.segments,
    platforms: b.platforms,
    springs: b.springs,
    fruits: b.fruits,
    eggs: b.eggs,
    rocks: b.rocks,
    enemies: b.enemies,
    pots: b.pots,
    hazards: b.hazards,
    decorations: b.decorations,
    route: b.route,
    plan: b.used.map((u) => u.name),
    checkpoints,
    bonusRooms,
  };
}

export function findGroundYAt(segments, x) {
  for (const s of segments) {
    if (x >= s.x && x <= s.x + s.w) return s.y;
  }
  return GROUND_Y;
}

/**
 * 主线可达性：按 x 顺序检查每两个相邻落脚面之间的缺口和抬升高度。
 * 移动平台按最有利的时机计算（玩家可以等它靠近或降下来）。
 */
export function validateStageRoute(stage) {
  const problems = [];
  const route = [...stage.route].sort((a, b) => a.x0 - b.x0);
  let prev = route[0];
  for (let i = 1; i < route.length; i++) {
    const next = route[i];
    const gap = next.x0 - prev.x1;
    const rise = (prev.yTop ?? prev.y) - next.y;
    if (gap > MAX_GAP) problems.push(`${stage.code} x=${Math.round(prev.x1)} 缺口 ${Math.round(gap)}`);
    if (rise > MAX_RISE) problems.push(`${stage.code} x=${Math.round(next.x0)} 抬升 ${Math.round(rise)}`);
    if (next.x1 >= prev.x1) prev = next;
  }
  const last = route.reduce((m, r) => Math.max(m, r.x1), 0);
  if (last < stage.length) problems.push(`${stage.code} 主线未通到终点`);
  return problems;
}
