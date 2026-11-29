// FC 初代《冒险岛 1》32 关（8 大世界 × 4 小关）确定性关卡生成器。
// 逻辑视口 256×240，y 轴向下，标准平地顶面 y = 204。

export const VIEW_W = 256;
export const VIEW_H = 240;
export const GROUND_Y = 204;
export const TILE_SIZE = 16;

export const THEMES = Object.freeze([
  { id: 1, name: '椰林丛林', bg: 'bg-1.webp', music: 'island', slippery: false, accent: '#5ad462' },
  { id: 2, name: '钟乳洞窟', bg: 'bg-2.webp', music: 'cave', slippery: false, accent: '#7f84b8' },
  { id: 3, name: '碧海云崖', bg: 'bg-3.webp', music: 'island', slippery: false, accent: '#58c474' },
  { id: 4, name: '夕阳图腾', bg: 'bg-4.webp', music: 'island', slippery: false, accent: '#e8a846' },
  { id: 5, name: '翡翠飞瀑', bg: 'bg-5.webp', music: 'island', slippery: false, accent: '#4eb88a' },
  { id: 6, name: '星夜密林', bg: 'bg-6.webp', music: 'cave', slippery: false, accent: '#3c8c84' },
  { id: 7, name: '极光冰原', bg: 'bg-7.webp', music: 'ice', slippery: true, accent: '#9cd8ff' },
  { id: 8, name: '火山要塞', bg: 'bg-8.webp', music: 'cave', slippery: false, accent: '#ff7a48' },
]);

export const AREA_NAMES = Object.freeze([
  '1区 · 椰风海滩',
  '2区 · 珊瑚栈桥',
  '3区 · 水晶洞窟',
  '4区 · 极光冰崖',
  '5区 · 火山峡谷',
  '6区 · 彩虹云海',
  '7区 · 暗夜遗迹',
  '8区 · 魔王赤岛',
]);

// 8 大区域 × 4 小关的地貌排布：同大区 4 小关背景互不重复，且任意相邻两关都不重复（还原 FC 初代每关换景节奏）
const AREA_THEME_MATRIX = [
  [1, 2, 3, 4], // Area 1: 1-1 椰林丛林 → 1-2 钟乳洞窟 → 1-3 碧海云崖 → 1-4 夕阳图腾
  [5, 6, 3, 4], // Area 2: 翡翠飞瀑 → 星夜密林 → 碧海云崖 → 夕阳图腾
  [1, 7, 2, 8], // Area 3: 椰林丛林 → 极光冰原 → 钟乳洞窟 → 火山要塞
  [5, 6, 7, 4], // Area 4: 翡翠飞瀑 → 星夜密林 → 极光冰原 → 夕阳图腾
  [3, 2, 6, 8], // Area 5: 碧海云崖 → 钟乳洞窟 → 星夜密林 → 火山要塞
  [1, 5, 7, 4], // Area 6: 椰林丛林 → 翡翠飞瀑 → 极光冰原 → 夕阳图腾
  [6, 2, 3, 8], // Area 7: 星夜密林 → 钟乳洞窟 → 碧海云崖 → 火山要塞
  [7, 5, 6, 8], // Area 8: 极光冰原 → 翡翠飞瀑 → 星夜密林 → 火山要塞
];

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export const TOTAL_STAGES = 32;

export function getStageMeta(stageIndex) {
  const idx = Math.max(0, Math.min(TOTAL_STAGES - 1, stageIndex | 0));
  const area = Math.floor(idx / 4) + 1;
  const round = (idx % 4) + 1;
  const themeId = AREA_THEME_MATRIX[area - 1][round - 1];
  const theme = THEMES[themeId - 1];
  return {
    index: idx,
    area,
    round,
    code: `${area}-${round}`,
    areaName: AREA_NAMES[area - 1],
    themeId,
    theme,
    isBossStage: round === 4,
    isSlippery: theme.slippery,
  };
}

const FRUIT_KINDS = ['banana', 'apple', 'pineapple', 'watermelon', 'melon'];

function enemyPoolFor(area, themeId) {
  const base = ['snail', 'snake'];
  if (area >= 1) base.push('crow', 'fire');
  if (area >= 2 || themeId === 3 || themeId === 5) base.push('frog', 'fish', 'octopus');
  if (area >= 3 || themeId === 2 || themeId === 6) base.push('spider', 'bat');
  if (area >= 4 || themeId === 7) base.push('boulder');
  if (area >= 5 || themeId === 8) base.push('skull');
  return base;
}

/**
 * 构建指定关卡（0..31）的完整确定性地形、水果、彩蛋、机关、敌人和检查点。
 * 所有跳跃缺口宽度严格控制在 <= 48 逻辑像素以内，保证无滑板单人也能稳定通过。
 */
export function buildStage(stageIndex) {
  const meta = getStageMeta(stageIndex);
  const { area, round, themeId, isBossStage } = meta;
  const rng = makeRng(19860912 + stageIndex * 7919);

  // 关卡长度随区域温和递进，保持紧凑爽快的 FC 闯关节奏
  const segmentCount = 10 + Math.min(6, Math.floor(area * 0.75) + (round - 1));
  const segments = [];
  const platforms = [];
  const springs = [];
  const fruits = [];
  const eggs = [];
  const rocks = [];
  const enemies = [];
  const pots = [];

  let cursorX = 0;
  let idSeq = 1;
  const nextId = (prefix) => `${prefix}-${stageIndex}-${idSeq++}`;

  // 起点安全平地（保证开局从容起跑，并放置第 1 颗必出彩蛋与少量指引水果）
  const startW = 240;
  segments.push({ x: 0, w: startW, y: GROUND_Y, kind: 'ground' });
  eggs.push({
    id: nextId('egg'),
    x: 138,
    y: GROUND_Y - 16,
    kind: 'white',
    reward: 'axe',
    hidden: false,
    hits: 0,
    opened: false,
  });
  fruits.push(
    { id: nextId('fr'), x: 98, y: GROUND_Y - 22, kind: 'banana', collected: false },
  );
  cursorX = startW;

  const pool = enemyPoolFor(area, themeId);
  let whiteEggCount = 1;
  let placedSkate = false;
  let placedFairy = false;
  let placedBee = false;

  for (let i = 0; i < segmentCount; i++) {
    const progress = (i + 1) / segmentCount;
    // 是否插入深渊缺口（保证缺口 <= 44 像素，平跳或小助跑即可越过）
    const makeGap = i > 0 && rng() < 0.36 + area * 0.03;
    if (makeGap) {
      const gapW = Math.round(28 + rng() * Math.min(16, 8 + area));
      // 缺口上方放 1 颗高点指引水果（大缺口至多 1 颗，保持画面清爽）
      const midX = cursorX + gapW * 0.5;
      if (rng() < 0.72) {
        const fruitKind = FRUIT_KINDS[Math.floor(rng() * FRUIT_KINDS.length)];
        fruits.push(
          { id: nextId('fr'), x: midX, y: GROUND_Y - 48, kind: fruitKind, collected: false },
        );
      }
      // 某些碧海云崖/瀑布/冰原缺口在下方出现跃鱼或上方加移动云
      if ((themeId === 3 || themeId === 5 || themeId === 7) && rng() < 0.5) {
        enemies.push({
          id: nextId('en'),
          type: 'fish',
          x: midX,
          y: VIEW_H + 14,
          baseX: midX,
          baseY: VIEW_H + 14,
          vx: 0,
          vy: -4.2,
          dir: -1,
          hp: 1,
          alive: true,
          timer: Math.floor(rng() * 60),
        });
      }
      if (gapW >= 38 || rng() < 0.35) {
        platforms.push({
          id: nextId('pl'),
          x: midX - 18,
          y: GROUND_Y - 24,
          w: 36,
          moving: rng() < 0.55,
          axis: rng() < 0.5 ? 'x' : 'y',
          range: 18,
          speed: 0.03 + area * 0.002,
          phase: rng() * Math.PI * 2,
          baseX: midX - 18,
          baseY: GROUND_Y - 24,
          kind: 'cloud',
        });
      }
      cursorX += gapW;
    }

    const segW = Math.round(136 + rng() * 96);
    // 地势轻度起伏（176..204），相邻落差不超过 20 像素，轻松可跳上
    const prevY = segments[segments.length - 1].y;
    let segY = GROUND_Y;
    if (i > 0 && i < segmentCount - 1 && rng() < 0.42) {
      const target = rng() < 0.5 ? GROUND_Y - 16 : GROUND_Y - 28;
      segY = Math.max(176, Math.min(GROUND_Y, prevY + Math.max(-16, Math.min(16, target - prevY))));
    }
    segments.push({ x: cursorX, w: segW, y: segY, kind: 'ground' });

    // 高空辅助平台 + 弹簧垫
    if (segW >= 150 && rng() < 0.48) {
      const pw = 56;
      const px = cursorX + Math.round((segW - pw) * 0.5);
      const py = segY - 46;
      platforms.push({
        id: nextId('pl'),
        x: px,
        y: py,
        w: pw,
        moving: false,
        axis: 'x',
        range: 0,
        speed: 0,
        phase: 0,
        baseX: px,
        baseY: py,
        kind: themeId === 3 || themeId === 7 ? 'cloud' : 'ledge',
      });
      // 高台放置 1 颗奖励水果，避免满屏堆砌
      fruits.push(
        { id: nextId('fr'), x: px + Math.round(pw * 0.5), y: py - 18, kind: FRUIT_KINDS[(i + 1) % FRUIT_KINDS.length], collected: false },
      );
      if (rng() < 0.45) {
        springs.push({ id: nextId('sp'), x: Math.max(cursorX + 20, px - 22), y: segY - 14, bounceTimer: 0 });
      }
    } else if (rng() < 0.45) {
      // 平地间隔点缀单颗水果（避开中段彩蛋与靠右怪物位置，保持画面疏密有致）
      fruits.push({
        id: nextId('fr'),
        x: cursorX + 30,
        y: segY - 26,
        kind: FRUIT_KINDS[i % FRUIT_KINDS.length],
        collected: false,
      });
    }

    // 绊脚大石头（FC《冒险岛》标志性障碍）
    if (rng() < 0.45 && segW >= 140) {
      rocks.push({
        id: nextId('rk'),
        x: cursorX + Math.round(segW * 0.34),
        y: segY - 12,
        breakable: rng() < 0.55,
        alive: true,
      });
    }

    // 彩蛋放置（白蛋给石斧/火球/滑板/妖精/牛奶/红辣椒/1UP/蜜蜂；偶有紫蛋藏坏茄子）
    if (i === 2 || i === 5 || i === 8 || (i === 11 && segmentCount > 11)) {
      let reward = 'fireball';
      if (!placedSkate && i >= 2) {
        reward = 'skateboard';
        placedSkate = true;
      } else if (whiteEggCount === 2) {
        reward = 'fireball';
      } else if (!placedFairy && i >= 5 && rng() < 0.65) {
        reward = 'fairy';
        placedFairy = true;
      } else if (rng() < 0.3) {
        reward = 'milk';
      } else if (rng() < 0.25) {
        reward = 'one_up';
      } else {
        reward = 'pepper';
      }
      whiteEggCount++;
      eggs.push({
        id: nextId('egg'),
        x: cursorX + Math.round(segW * 0.52),
        y: segY - 16,
        kind: 'white',
        reward,
        hidden: i === 8 && rng() < 0.5,
        hits: 0,
        opened: false,
      });
    } else if (i === 4 && area >= 2 && rng() < 0.5) {
      // 经典紫色斑点蛋（内含坏茄子，可跳过不敲）
      eggs.push({
        id: nextId('egg'),
        x: cursorX + Math.round(segW * 0.6),
        y: segY - 16,
        kind: 'purple',
        reward: 'eggplant',
        hidden: false,
        hits: 0,
        opened: false,
      });
    }

    // 经典隐藏哈德森蜜蜂徽章（每区域第 1 关后半段可跳顶显形）
    if (!placedBee && round === 1 && i === Math.floor(segmentCount * 0.65)) {
      placedBee = true;
      eggs.push({
        id: nextId('egg'),
        x: cursorX + Math.round(segW * 0.5),
        y: segY - 46,
        kind: 'white',
        reward: 'bee',
        hidden: true,
        hits: 0,
        opened: false,
      });
    }

    // 经典隐藏花盆彩蛋（碰触或踩踏奖励高分与满体力水果雨）
    if (i === Math.floor(segmentCount * 0.72) && round !== 4) {
      pots.push({
        id: nextId('pot'),
        x: cursorX + Math.round(segW * 0.72),
        y: segY - 16,
        triggered: false,
      });
    }

    // 敌人放置（按区域递增，保证留足安全落脚点）
    const maxEnemiesHere = area >= 4 ? 2 : 1;
    const countHere = rng() < 0.8 ? (segW >= 190 ? maxEnemiesHere : 1) : 0;
    for (let e = 0; e < countHere; e++) {
      const type = pool[Math.floor(rng() * pool.length)];
      const ex = cursorX + Math.round(segW * (countHere === 1 ? 0.68 : 0.45 + e * 0.36));
      let ey = segY - 14;
      if (type === 'crow' || type === 'bat') ey = segY - 40 - Math.round(rng() * 18);
      else if (type === 'spider') ey = segY - 52;
      else if (type === 'fish') ey = VIEW_H + 14;
      enemies.push({
        id: nextId('en'),
        type,
        x: ex,
        y: ey,
        baseX: ex,
        baseY: ey,
        vx: type === 'boulder' || type === 'skull' ? -1.35 : type === 'snail' ? -0.32 : -0.65,
        vy: 0,
        dir: -1,
        hp: type === 'boulder' ? 2 : 1,
        alive: true,
        timer: Math.floor(rng() * 90),
      });
    }

    // 每隔约 3 段放一瓶牛奶，确保体力槽友好可续航
    if (progress > 0.45 && progress < 0.6 && i === Math.floor(segmentCount * 0.5)) {
      fruits.push({
        id: nextId('fr'),
        x: cursorX + Math.round(segW * 0.8),
        y: segY - 22,
        kind: 'milk',
        collected: false,
      });
    }

    cursorX += segW;
  }

  // 终点区域：普通关为彩笔终点花牌区，第 4 小关为平坦宽阔的魔王战舞台
  const endStartX = cursorX;
  const endWidth = isBossStage ? 290 : 210;
  segments.push({ x: endStartX, w: endWidth, y: GROUND_Y, kind: 'ground' });

  const goalX = isBossStage ? endStartX + 40 : endStartX + 112;
  const bossArenaX = isBossStage ? endStartX + 16 : null;
  const length = endStartX + endWidth;

  // 4 个标准检查点区间（1/2/3/4 号路标）
  const checkpoints = [
    { index: 1, x: 32, y: GROUND_Y },
    { index: 2, x: Math.round(endStartX * 0.33), y: GROUND_Y },
    { index: 3, x: Math.round(endStartX * 0.66), y: GROUND_Y },
    { index: 4, x: Math.max(120, endStartX - 36), y: GROUND_Y },
  ].map((cp) => ({
    ...cp,
    y: findGroundYAt(segments, cp.x),
    x: snapToGroundX(segments, cp.x),
  }));

  return {
    ...meta,
    length,
    goalX,
    bossArenaX,
    segments,
    platforms,
    springs,
    fruits,
    eggs,
    rocks,
    enemies,
    pots,
    checkpoints,
  };
}

export function findGroundYAt(segments, x) {
  for (const s of segments) {
    if (x >= s.x && x <= s.x + s.w) return s.y;
  }
  return GROUND_Y;
}

function snapToGroundX(segments, targetX) {
  for (const s of segments) {
    if (targetX >= s.x + 12 && targetX <= s.x + s.w - 12) return targetX;
  }
  let best = segments[0];
  let bestDist = Infinity;
  for (const s of segments) {
    const cx = s.x + s.w * 0.5;
    const d = Math.abs(cx - targetX);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return Math.round(best.x + Math.min(32, best.w * 0.5));
}
