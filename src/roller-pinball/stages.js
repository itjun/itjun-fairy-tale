// 《滚滚弹珠城》4 大主题 20 关手工编排表（含 4 场关底 BOSS 战与弹珠台机关）

export const WORLD_W = 256;
export const WORLD_H = 240;
export const WALL_LEFT = 8;
export const WALL_RIGHT = 248;
export const WALL_TOP = 16;

export const BRICK_COLS = 11;
export const BRICK_STEP_X = 20;
export const BRICK_STEP_Y = 11;
export const BRICK_W = 18.6;
export const BRICK_H = 9.2;
export const BRICK_ORIGIN_X = 18;
export const BRICK_ORIGIN_Y = 30;

export const PINBALL_THEMES = Object.freeze([
  Object.freeze({ id: 0, name: '磁力画板乐园', field: 1, wallColor: '#4e78b8', accent: '#6fd4ff' }),
  Object.freeze({ id: 1, name: '积木弹跳谷', field: 2, wallColor: '#c97b42', accent: '#ffd257' }),
  Object.freeze({ id: 2, name: '星光传送站', field: 3, wallColor: '#7a5cc7', accent: '#ff85c0' }),
  Object.freeze({ id: 3, name: '彩虹弹珠塔', field: 4, wallColor: '#d45a84', accent: '#7be39c' }),
]);

export const BRICK_CATALOG = Object.freeze({
  R: Object.freeze({ sprite: 0, hp: 1, score: 100, indestructible: false, explosive: false }),
  B: Object.freeze({ sprite: 1, hp: 1, score: 100, indestructible: false, explosive: false }),
  Y: Object.freeze({ sprite: 2, hp: 1, score: 120, indestructible: false, explosive: false }),
  G: Object.freeze({ sprite: 3, hp: 1, score: 100, indestructible: false, explosive: false }),
  P: Object.freeze({ sprite: 4, hp: 1, score: 140, indestructible: false, explosive: false }),
  O: Object.freeze({ sprite: 5, hp: 1, score: 120, indestructible: false, explosive: false }),
  S: Object.freeze({ sprite: 6, crackedSprite: 7, hp: 2, score: 240, indestructible: false, explosive: false }),
  X: Object.freeze({ sprite: 8, hp: 1, score: 200, indestructible: false, explosive: true }),
  K: Object.freeze({ sprite: 9, hp: 999, score: 0, indestructible: true, explosive: false }),
});

// 20 关手工设计：每一关都确保所有可破坏砖块都有入口、不会把球封死在无解区域。
export const STAGES = Object.freeze([
  // ===== 主题 1：磁力画板乐园 (1~5) =====
  {
    number: 1,
    theme: 0,
    name: '第一关 · 微笑画板',
    rows: [
      '..BBBBBBB..',
      '.BYYYYYYYB.',
      '.BYRYYRYBB.',
      '.BYYYYYYYB.',
      '..B.RRR.B..',
      '...GGGGG...',
    ],
    bumpers: [{ x: 128, y: 124, r: 10.5 }],
    portals: [],
    patrols: [],
    boss: null,
  },
  {
    number: 2,
    theme: 0,
    name: '第二关 · 双星弹珠铃',
    rows: [
      'RR.OOOOO.RR',
      'RR.YYYYY.RR',
      '..GGGGGGG..',
      '.BB..X..BB.',
      '.PP.BBB.PP.',
      '....RRR....',
    ],
    bumpers: [
      { x: 64, y: 120, r: 10 },
      { x: 192, y: 120, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 112, vx: 0.55, minX: 88, maxX: 168 }],
    boss: null,
  },
  {
    number: 3,
    theme: 0,
    name: '第三关 · 彩豆小火车',
    rows: [
      '.PPP...PPP.',
      'PYYYP.PYYYP',
      'P.X.P.P.X.P',
      'BBBBBBBBBBB',
      '.S.GGGGG.S.',
      '..O..Y..O..',
    ],
    bumpers: [
      { x: 128, y: 116, r: 11 },
    ],
    portals: [],
    patrols: [{ x: 96, y: 130, vx: 0.65, minX: 34, maxX: 222 }],
    boss: null,
  },
  {
    number: 4,
    theme: 0,
    name: '第四关 · 泡泡花园拱门',
    rows: [
      '...SSSSS...',
      '..SRRRRRS..',
      '.SO..X..OS.',
      '.SY.GGG.YS.',
      '.SB.BBB.BS.',
      '..P.....P..',
    ],
    bumpers: [
      { x: 84, y: 126, r: 10 },
      { x: 172, y: 126, r: 10 },
    ],
    portals: [],
    patrols: [
      { x: 128, y: 108, vx: 0.6, minX: 60, maxX: 196 },
    ],
    boss: null,
  },
  {
    number: 5,
    theme: 0,
    name: '第五关 · 大磁铁章鱼',
    rows: [
      '...........',
      '...........',
      '...........',
      '...........',
      '.BB..X..BB.',
      '.SS.YYY.SS.',
    ],
    bumpers: [
      { x: 56, y: 126, r: 10 },
      { x: 200, y: 126, r: 10 },
    ],
    portals: [],
    patrols: [],
    boss: {
      id: 0,
      name: '大磁铁章鱼',
      hp: 16,
      x: 128,
      y: 52,
      w: 46,
      h: 34,
      speed: 0.72,
      fireRate: 138,
      shotStyle: 'magnet',
    },
  },

  // ===== 主题 2：积木弹跳谷 (6~10) =====
  {
    number: 6,
    theme: 1,
    name: '第六关 · 彩木城堡',
    rows: [
      'O.O.OOO.O.O',
      'OOOOOOOOOOO',
      '.SS.XXX.SS.',
      '.YY.GGG.YY.',
      '..B.BBB.B..',
      '...PPPPP...',
    ],
    bumpers: [{ x: 128, y: 124, r: 11 }],
    portals: [],
    patrols: [{ x: 76, y: 114, vx: 0.65, minX: 30, maxX: 226 }],
    boss: null,
  },
  {
    number: 7,
    theme: 1,
    name: '第七关 · 连锁炸弹阵',
    rows: [
      '..RRRRRRR..',
      '.RX.YYY.XR.',
      '.R.S.X.S.R.',
      '.GG.BBB.GG.',
      '..X.OOO.X..',
      '...SSSSS...',
    ],
    bumpers: [
      { x: 60, y: 124, r: 10 },
      { x: 196, y: 124, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 148, y: 126, vx: -0.7, minX: 78, maxX: 178 }],
    boss: null,
  },
  {
    number: 8,
    theme: 1,
    name: '第八关 · 金块小桥',
    rows: [
      'PPPPPPPPPPP',
      '.YY.X.X.YY.',
      '.GG.BBB.GG.',
      '.KK..S..KK.',
      '..OOOOOOO..',
      '...RR.RR...',
    ],
    bumpers: [{ x: 128, y: 126, r: 11 }],
    portals: [],
    patrols: [
      { x: 70, y: 110, vx: 0.7, minX: 28, maxX: 228 },
    ],
    boss: null,
  },
  {
    number: 9,
    theme: 1,
    name: '第九关 · 积木大峡谷',
    rows: [
      'SSS.....SSS',
      'SRRS.X.SRRS',
      'SOOS.Y.SOOS',
      '.BB..G..BB.',
      '..PP.X.PP..',
      '...SSSSS...',
    ],
    bumpers: [
      { x: 92, y: 122, r: 10 },
      { x: 164, y: 122, r: 10 },
    ],
    portals: [],
    patrols: [
      { x: 64, y: 136, vx: 0.72, minX: 28, maxX: 228 },
      { x: 190, y: 108, vx: -0.62, minX: 52, maxX: 204 },
    ],
    boss: null,
  },
  {
    number: 10,
    theme: 1,
    name: '第十关 · 方块叠叠怪',
    rows: [
      '...........',
      '...........',
      '...........',
      '...........',
      'SS..X.X..SS',
      '.O.YYYYY.O.',
    ],
    bumpers: [
      { x: 76, y: 128, r: 10 },
      { x: 180, y: 128, r: 10 },
    ],
    portals: [],
    patrols: [],
    boss: {
      id: 1,
      name: '方块叠叠怪',
      hp: 22,
      x: 128,
      y: 52,
      w: 48,
      h: 36,
      speed: 0.86,
      fireRate: 122,
      shotStyle: 'spread',
    },
  },

  // ===== 主题 3：星光传送站 (11~15) =====
  {
    number: 11,
    theme: 2,
    name: '第十一关 · 双子传送门',
    rows: [
      '.BBBBBBBBB.',
      '.P..XXX..P.',
      '.P.YYYYY.P.',
      '..SS...SS..',
      '...GGGGG...',
      '....RRR....',
    ],
    bumpers: [{ x: 128, y: 124, r: 10.5 }],
    portals: [
      { a: { x: 40, y: 118 }, b: { x: 216, y: 42 }, r: 11 },
    ],
    patrols: [{ x: 128, y: 108, vx: 0.68, minX: 64, maxX: 192 }],
    boss: null,
  },
  {
    number: 12,
    theme: 2,
    name: '第十二关 · 银河魔方',
    rows: [
      '..SSSSSSS..',
      '.SP.X.X.PS.',
      '.S.BBBBB.S.',
      '.K.OOOOO.K.',
      '..GG.Y.GG..',
      '...PPPPP...',
    ],
    bumpers: [
      { x: 72, y: 124, r: 10 },
      { x: 184, y: 124, r: 10 },
    ],
    portals: [
      { a: { x: 36, y: 132 }, b: { x: 220, y: 66 }, r: 11 },
    ],
    patrols: [{ x: 128, y: 122, vx: -0.75, minX: 88, maxX: 168 }],
    boss: null,
  },
  {
    number: 13,
    theme: 2,
    name: '第十三关 · 星环回旋',
    rows: [
      '...PPPPP...',
      '.PP.YYY.PP.',
      'P..SX.XS..P',
      'P.BB.G.BB.P',
      '.OO..R..OO.',
      '..SS...SS..',
    ],
    bumpers: [
      { x: 128, y: 118, r: 11 },
      { x: 62, y: 134, r: 9.5 },
      { x: 194, y: 134, r: 9.5 },
    ],
    portals: [
      { a: { x: 36, y: 84 }, b: { x: 220, y: 84 }, r: 10.5 },
    ],
    patrols: [{ x: 128, y: 138, vx: 0.78, minX: 78, maxX: 178 }],
    boss: null,
  },
  {
    number: 14,
    theme: 2,
    name: '第十四关 · 陨石金壁',
    rows: [
      'RRRR.X.RRRR',
      'SYYYS.SYYYS',
      '.KK.BBB.KK.',
      '..G.X.X.G..',
      '.PPP.O.PPP.',
      '..SS.S.SS..',
    ],
    bumpers: [
      { x: 88, y: 128, r: 10 },
      { x: 168, y: 128, r: 10 },
    ],
    portals: [
      { a: { x: 36, y: 128 }, b: { x: 128, y: 38 }, r: 10.5 },
    ],
    patrols: [
      { x: 70, y: 112, vx: 0.75, minX: 28, maxX: 228 },
    ],
    boss: null,
  },
  {
    number: 15,
    theme: 2,
    name: '第十五关 · 旋转风车王',
    rows: [
      '...........',
      '...........',
      '...........',
      '...........',
      '.S.P.X.P.S.',
      '..BB...BB..',
    ],
    bumpers: [
      { x: 54, y: 120, r: 10 },
      { x: 202, y: 120, r: 10 },
    ],
    portals: [
      { a: { x: 36, y: 142 }, b: { x: 220, y: 76 }, r: 10 },
    ],
    patrols: [],
    boss: {
      id: 2,
      name: '旋转风车王',
      hp: 26,
      x: 128,
      y: 54,
      w: 48,
      h: 38,
      speed: 1.0,
      fireRate: 110,
      shotStyle: 'spiral',
    },
  },

  // ===== 主题 4：彩虹弹珠塔 (16~20) =====
  {
    number: 16,
    theme: 3,
    name: '第十六关 · 七彩阶梯',
    rows: [
      'RRRRRRRRRRR',
      '.OOOOOOOOO.',
      '..YYYYYYY..',
      '.S.GGXGG.S.',
      '..BBBBBBB..',
      '.PP..S..PP.',
    ],
    bumpers: [
      { x: 64, y: 126, r: 10.5 },
      { x: 192, y: 126, r: 10.5 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 118, vx: 0.82, minX: 78, maxX: 178 }],
    boss: null,
  },
  {
    number: 17,
    theme: 3,
    name: '第十七关 · 彩虹双环',
    rows: [
      '.SSS.X.SSS.',
      'S.RR.Y.RR.S',
      'S.OO.G.OO.S',
      '.K.BBBBB.K.',
      '..PP.X.PP..',
      '...SSSSS...',
    ],
    bumpers: [
      { x: 128, y: 126, r: 11 },
    ],
    portals: [
      { a: { x: 36, y: 126 }, b: { x: 220, y: 44 }, r: 10.5 },
    ],
    patrols: [
      { x: 74, y: 112, vx: 0.8, minX: 28, maxX: 228 },
    ],
    boss: null,
  },
  {
    number: 18,
    theme: 3,
    name: '第十八关 · 弹珠狂欢节',
    rows: [
      'X.SS.X.SS.X',
      '.RRRRRRRRR.',
      '.Y.O.Y.O.Y.',
      '.G.B.P.B.G.',
      '..S..X..S..',
      '.KK..Y..KK.',
    ],
    bumpers: [
      { x: 66, y: 124, r: 10 },
      { x: 128, y: 132, r: 10.5 },
      { x: 190, y: 124, r: 10 },
    ],
    portals: [
      { a: { x: 36, y: 92 }, b: { x: 220, y: 92 }, r: 10 },
    ],
    patrols: [
      { x: 96, y: 112, vx: 0.84, minX: 44, maxX: 212 },
    ],
    boss: null,
  },
  {
    number: 19,
    theme: 3,
    name: '第十九关 · 塔顶王冠',
    rows: [
      'S.S.SSS.S.S',
      'SYYYXSXYYS.',
      '.RR.OOO.RR.',
      '.GG.BBB.GG.',
      '.K.PPXPP.K.',
      '..SS...SS..',
    ],
    bumpers: [
      { x: 84, y: 128, r: 10.5 },
      { x: 172, y: 128, r: 10.5 },
    ],
    portals: [
      { a: { x: 36, y: 132 }, b: { x: 220, y: 54 }, r: 10.5 },
    ],
    patrols: [
      { x: 60, y: 114, vx: 0.85, minX: 28, maxX: 228 },
      { x: 196, y: 138, vx: -0.85, minX: 28, maxX: 228 },
    ],
    boss: null,
  },
  {
    number: 20,
    theme: 3,
    name: '第二十关 · 巨型涂鸦陀螺',
    rows: [
      '...........',
      '...........',
      '...........',
      '...........',
      'S.R.X.X.R.S',
      '.SS.YYY.SS.',
    ],
    bumpers: [
      { x: 56, y: 122, r: 10 },
      { x: 128, y: 136, r: 9.5 },
      { x: 200, y: 122, r: 10 },
    ],
    portals: [
      { a: { x: 36, y: 140 }, b: { x: 220, y: 74 }, r: 10 },
    ],
    patrols: [],
    boss: {
      id: 3,
      name: '巨型涂鸦陀螺',
      hp: 32,
      x: 128,
      y: 54,
      w: 52,
      h: 40,
      speed: 1.15,
      fireRate: 96,
      shotStyle: 'barrage',
    },
  },
]);

export function getStage(stageNumber) {
  const idx = Math.max(0, Math.min(STAGES.length - 1, Math.floor(stageNumber) - 1));
  return STAGES[idx];
}

export function getThemeForStage(stageNumber) {
  const stage = getStage(stageNumber);
  return PINBALL_THEMES[stage.theme] || PINBALL_THEMES[0];
}

export function buildStageBricks(stage) {
  const bricks = [];
  let nextId = 1;
  for (let row = 0; row < stage.rows.length; row++) {
    const line = stage.rows[row];
    for (let col = 0; col < Math.min(BRICK_COLS, line.length); col++) {
      const code = line[col];
      const spec = BRICK_CATALOG[code];
      if (!spec) continue;
      bricks.push({
        id: nextId++,
        row,
        col,
        code,
        x: BRICK_ORIGIN_X + col * BRICK_STEP_X,
        y: BRICK_ORIGIN_Y + row * BRICK_STEP_Y,
        w: BRICK_W,
        h: BRICK_H,
        hp: spec.hp,
        maxHp: spec.hp,
        sprite: spec.sprite,
        crackedSprite: spec.crackedSprite ?? spec.sprite,
        score: spec.score,
        indestructible: spec.indestructible,
        explosive: spec.explosive,
        destroyed: false,
        hitFlash: 0,
      });
    }
  }
  return bricks;
}
