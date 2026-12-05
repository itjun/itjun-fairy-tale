// 《滚滚弹珠城》4 大主题 20 关手工编排表
// 每关都是独立的砖阵结构（拱门 / 双塔 / 小火车 / 圆环 / 章鱼 / 城堡 / 金字塔 / 小桥 / 峡谷 / 叠块 / 双环 / 魔方 / 螺旋 / 陨石 / 风车 / 阶梯 / 同心环 / 星星 / 王冠 / 陀螺），
// 并配一套互不相同的彩笔机关组合；首领关沿用本主题机关。
// 砖块图集索引与 scripts/build-roller-pinball-art.mjs 的 6×5 图集一一对应。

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

// 砖块图集（6 列 × 5 行，每格 512 像素）
export const BRICK_SPRITES = Object.freeze({
  red: 0,
  blue: 1,
  yellow: 2,
  green: 3,
  purple: 4,
  orange: 5,
  steel: 6,
  steelCracked: 7,
  ice: 8,
  iceCrack1: 9,
  iceCrack2: 10,
  explosive: 11,
  gold: 12,
  lock: 13,
  lockOpen: 14,
  key: 15,
  shield: 16,
  shieldOff: 17,
  switch: 18,
  regen: 19,
  regenGhost: 20,
  bounce: 21,
  bounceFlat: 22,
  conveyor: 23,
  flip: 24,
  flipOpen: 25,
  moverH: 26,
  moverV: 27,
  portalA: 28,
  portalB: 29,
});

export const PINBALL_THEMES = Object.freeze([
  Object.freeze({ id: 0, name: '磁力画板乐园', field: 1, wallColor: '#4e78b8', accent: '#6fd4ff' }),
  Object.freeze({ id: 1, name: '积木弹跳谷', field: 2, wallColor: '#c97b42', accent: '#ffd257' }),
  Object.freeze({ id: 2, name: '星光传送站', field: 3, wallColor: '#7a5cc7', accent: '#ff85c0' }),
  Object.freeze({ id: 3, name: '彩虹弹珠塔', field: 4, wallColor: '#d45a84', accent: '#7be39c' }),
]);

// 机关种类：kind 决定砖块行为，mechanics 决定每关的机关组合
export const MECHANIC_NAMES = Object.freeze({
  moverH: '横移砖',
  moverV: '竖移砖',
  lock: '锁砖',
  key: '钥匙砖',
  shield: '护盾砖',
  switch: '开关砖',
  ice: '彩冰砖',
  regen: '再生砖',
  bounce: '弹簧砖',
  conveyor: '传送带砖',
  flip: '翻转砖',
  well: '磁铁井',
  spinner: '风车挡板',
  portal: '成对传送门',
});

export const BRICK_CATALOG = Object.freeze({
  R: Object.freeze({ sprite: BRICK_SPRITES.red, hp: 1, score: 100, kind: 'plain' }),
  B: Object.freeze({ sprite: BRICK_SPRITES.blue, hp: 1, score: 100, kind: 'plain' }),
  Y: Object.freeze({ sprite: BRICK_SPRITES.yellow, hp: 1, score: 120, kind: 'plain' }),
  G: Object.freeze({ sprite: BRICK_SPRITES.green, hp: 1, score: 100, kind: 'plain' }),
  P: Object.freeze({ sprite: BRICK_SPRITES.purple, hp: 1, score: 140, kind: 'plain' }),
  O: Object.freeze({ sprite: BRICK_SPRITES.orange, hp: 1, score: 120, kind: 'plain' }),
  S: Object.freeze({ sprite: BRICK_SPRITES.steel, crackedSprite: BRICK_SPRITES.steelCracked, hp: 2, score: 240, kind: 'crack' }),
  I: Object.freeze({ sprite: BRICK_SPRITES.ice, hp: 3, score: 300, kind: 'ice' }),
  X: Object.freeze({ sprite: BRICK_SPRITES.explosive, hp: 1, score: 200, kind: 'explosive' }),
  K: Object.freeze({ sprite: BRICK_SPRITES.gold, hp: 999, score: 0, kind: 'gold' }),
  L: Object.freeze({ sprite: BRICK_SPRITES.lock, hp: 1, score: 160, kind: 'lock' }),
  Q: Object.freeze({ sprite: BRICK_SPRITES.key, hp: 1, score: 180, kind: 'key' }),
  J: Object.freeze({ sprite: BRICK_SPRITES.shield, hp: 1, score: 160, kind: 'shield' }),
  T: Object.freeze({ sprite: BRICK_SPRITES.switch, hp: 1, score: 180, kind: 'switch' }),
  C: Object.freeze({ sprite: BRICK_SPRITES.regen, hp: 1, score: 200, kind: 'regen' }),
  N: Object.freeze({ sprite: BRICK_SPRITES.bounce, crackedSprite: BRICK_SPRITES.bounceFlat, hp: 2, score: 150, kind: 'bounce' }),
  E: Object.freeze({ sprite: BRICK_SPRITES.conveyor, hp: 1, score: 150, kind: 'conveyor' }),
  F: Object.freeze({ sprite: BRICK_SPRITES.flip, hp: 1, score: 150, kind: 'flip' }),
  H: Object.freeze({ sprite: BRICK_SPRITES.moverH, crackedSprite: BRICK_SPRITES.steelCracked, hp: 2, score: 220, kind: 'moverH' }),
  V: Object.freeze({ sprite: BRICK_SPRITES.moverV, crackedSprite: BRICK_SPRITES.steelCracked, hp: 2, score: 220, kind: 'moverV' }),
});

// 会随机关变化的砖块：锁定/护盾需要先解开才可破坏
export const CONDITIONAL_KINDS = Object.freeze(['lock', 'shield']);

// 20 关手工设计：每关结构与机关组合都不同，且任何可破坏砖都能从发球区打到。
export const STAGES = Object.freeze([
  // ===== 主题 1：磁力画板乐园 (1~5) =====
  {
    number: 1,
    theme: 0,
    name: '第一关 · 彩虹拱门',
    shape: '彩虹拱门',
    tip: '本关新机关：会左右滑动的彩笔砖',
    mechanics: ['moverH'],
    rows: [
      '....RRR....',
      '..PPPPPPP..',
      '.POOYYYYOO.',
      'POOBYGGGGO.',
      '..S.....S..',
      '....H.H....',
    ],
    movers: [
      { row: 5, col: 4, dir: -1, range: 3, speed: 0.022 },
      { row: 5, col: 6, dir: 1, range: 3, speed: 0.022 },
    ],
    bumpers: [{ x: 128, y: 118, r: 10.5 }],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 2,
    theme: 0,
    name: '第二关 · 双星弹珠铃',
    shape: '双塔与菱形',
    tip: '本关新机关：上下浮动的砖，和会吸住弹珠的磁铁井',
    mechanics: ['moverV', 'well'],
    rows: [
      'RR.......RR',
      'RBR.....RBR',
      'RBR..V..RBR',
      'RBR.V.V.RBR',
      '.RBR.V.RBR.',
      '..RBRRBRR..',
      '...XRRRX...',
    ],
    movers: [
      { row: 2, col: 5, dir: -1, range: 2, speed: 0.016 },
      { row: 3, col: 4, dir: -1, range: 2, speed: 0.014 },
      { row: 3, col: 6, dir: -1, range: 2, speed: 0.014 },
      { row: 4, col: 5, dir: -1, range: 1, speed: 0.016 },
    ],
    bumpers: [
      { x: 56, y: 126, r: 10 },
      { x: 200, y: 126, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 152, vx: 0.6, minX: 60, maxX: 196 }],
    wells: [{ x: 128, y: 176, r: 34, strength: 0.035 }],
    spinners: [],
    boss: null,
  },
  {
    number: 3,
    theme: 0,
    name: '第三关 · 彩豆小火车',
    shape: '小火车',
    tip: '本关新机关：弹簧砖会把弹珠高高弹起，传送带砖会推着弹珠走',
    mechanics: ['bounce', 'conveyor'],
    rows: [
      '...RRR.....',
      '..RRRRR....',
      '.RRRRRRRRR.',
      'RRRR.....RR',
      '....N.E.N..',
      '.S.......S.',
    ],
    bumpers: [{ x: 128, y: 116, r: 11 }],
    portals: [],
    patrols: [{ x: 96, y: 140, vx: 0.65, minX: 34, maxX: 222 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 4,
    theme: 0,
    name: '第四关 · 泡泡花园',
    shape: '泡泡圆环',
    tip: '本关新机关：找到钥匙才能打开锁砖，旋转风车会拍飞弹珠',
    mechanics: ['lock', 'key', 'spinner'],
    rows: [
      '..PPPPPPP..',
      '.P.......P.',
      'P..S...S..P',
      'P..Q...L..P',
      'P.........P',
      '.P.......P.',
      '...PPPPP...',
    ],
    bumpers: [
      { x: 44, y: 130, r: 10 },
      { x: 212, y: 130, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [{ x: 128, y: 63, len: 30, speed: 0.026, push: 1.5 }],
    boss: null,
  },
  {
    number: 5,
    theme: 0,
    name: '第五关 · 大磁铁章鱼',
    shape: '大磁铁章鱼',
    tip: '首领机关：滑动砖、浮空砖、磁铁井和旋转风车一起上！',
    mechanics: ['moverH', 'moverV', 'well', 'spinner'],
    originY: 78,
    rows: [
      '....RRRR...',
      '..RRRRRRR..',
      '.R.RRRR.R..',
      'R..R..R..R.',
      '..H..V..H..',
    ],
    movers: [
      { row: 4, col: 2, dir: -1, range: 1, speed: 0.022 },
      { row: 4, col: 8, dir: 1, range: 1, speed: 0.022 },
      { row: 4, col: 5, dir: -1, range: 1, speed: 0.016 },
    ],
    bumpers: [
      { x: 56, y: 140, r: 10 },
      { x: 200, y: 140, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [{ x: 128, y: 168, r: 36, strength: 0.055 }],
    spinners: [{ x: 128, y: 146, len: 32, speed: 0.03, push: 1.6 }],
    boss: {
      id: 0,
      name: '大磁铁章鱼',
      hp: 16,
      x: 128,
      y: 50,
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
    shape: '彩木城堡',
    tip: '本关新机关：打碎开关砖，护盾砖就会熄灭变软',
    mechanics: ['shield', 'switch'],
    rows: [
      'R..R..R..R.',
      'RRRRRRRRRRR',
      'R.RR..RR.RR',
      'R.RR..RR.RR',
      'RRRR..RRRRR',
      'T..JJ....S.',
    ],
    bumpers: [
      { x: 44, y: 122, r: 10 },
      { x: 212, y: 122, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 140, vx: 0.62, minX: 40, maxX: 216 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 7,
    theme: 1,
    name: '第七关 · 连锁炸弹阵',
    shape: '彩冰金字塔',
    tip: '本关新机关：彩冰砖要敲三次才碎，翻转砖会开开关关让弹珠穿过去',
    mechanics: ['ice', 'flip'],
    // 彩冰只做金字塔的芯：整座都用冰要敲 97 次（其他关最多 65 次），小朋友容易卡住。
    rows: [
      '.....X.....',
      '...OOOOO...',
      '..YYYOYYY..',
      '.GGIIIIIGG.',
      'RRFIIIIIFRR',
      '..S.....S..',
    ],
    bumpers: [
      { x: 64, y: 118, r: 10 },
      { x: 192, y: 118, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 8,
    theme: 1,
    name: '第八关 · 金块小桥',
    shape: '金块小桥',
    tip: '本关新机关：再生砖会重新长回来，要连敲三次；传送带砖会推着弹珠走',
    mechanics: ['regen', 'conveyor', 'bounce'],
    rows: [
      'RR.......RR',
      'RR.......RR',
      'KKK..K..KKK',
      'RRR.....RRR',
      '.C..N.N..C.',
      '..E.S.S.E..',
    ],
    bumpers: [{ x: 128, y: 124, r: 10.5 }],
    portals: [],
    patrols: [{ x: 70, y: 144, vx: 0.7, minX: 28, maxX: 228 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 9,
    theme: 1,
    name: '第九关 · 积木大峡谷',
    shape: '积木大峡谷',
    tip: '本关新机关：竖着滑动的砖、彩冰砖和磁铁井',
    mechanics: ['well', 'moverV', 'ice'],
    rows: [
      'RRRR...RRRR',
      'RRR.....RRR',
      'RRI.....IRR',
      'R...V.V...R',
      'RRR.....RRR',
      'RRRR...RRRR',
    ],
    movers: [
      { row: 3, col: 4, dir: -1, range: 2, speed: 0.014 },
      { row: 3, col: 6, dir: 1, range: 2, speed: 0.014 },
    ],
    bumpers: [
      { x: 44, y: 120, r: 10 },
      { x: 212, y: 120, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [{ x: 128, y: 150, r: 38, strength: 0.05 }],
    spinners: [],
    boss: null,
  },
  {
    number: 10,
    theme: 1,
    name: '第十关 · 方块叠叠怪',
    shape: '叠叠方块',
    tip: '首领机关：护盾砖、开关砖、彩冰砖和再生砖',
    mechanics: ['shield', 'switch', 'ice', 'regen'],
    originY: 78,
    rows: [
      'R.........R',
      'RJ.......JR',
      '.RR..T..RR.',
      '..II...II..',
      '...C.C.C...',
      '....S.S....',
    ],
    bumpers: [
      { x: 56, y: 152, r: 10 },
      { x: 200, y: 152, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [{ x: 128, y: 168, len: 30, speed: -0.028, push: 1.5 }],
    boss: {
      id: 1,
      name: '方块叠叠怪',
      hp: 22,
      x: 128,
      y: 50,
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
    name: '第十一关 · 双子星门',
    shape: '双子星环',
    tip: '本关新机关：旋转风车挡板和成对传送门',
    mechanics: ['spinner', 'portal'],
    rows: [
      '.PPP...PPP.',
      'P..P...P..P',
      'P..P...P..P',
      '.P.......P.',
      '...........',
    ],
    bumpers: [
      { x: 64, y: 112, r: 10 },
      { x: 192, y: 112, r: 10 },
    ],
    portals: [
      { a: { x: 38, y: 132 }, b: { x: 218, y: 62 }, r: 11 },
    ],
    patrols: [{ x: 128, y: 140, vx: 0.68, minX: 52, maxX: 204 }],
    wells: [],
    spinners: [{ x: 128, y: 96, len: 34, speed: 0.032, push: 1.6 }],
    boss: null,
  },
  {
    number: 12,
    theme: 2,
    name: '第十二关 · 银河魔方',
    shape: '套框魔方',
    tip: '本关新机关：钥匙打开锁砖，开关熄灭护盾砖',
    mechanics: ['lock', 'key', 'shield', 'switch'],
    rows: [
      'RRRRRRRRRRR',
      'R..Q...T.JR',
      'R.RRRRRRR.R',
      'R.RL...L.R.',
      'R.RRRRRRR.R',
      'RRRRRRRRRRR',
    ],
    bumpers: [
      { x: 44, y: 122, r: 10 },
      { x: 212, y: 122, r: 10 },
    ],
    portals: [],
    patrols: [],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 13,
    theme: 2,
    name: '第十三关 · 星环回旋',
    shape: '星环螺旋',
    tip: '本关新机关：横滑砖、竖滑砖和成对传送门',
    mechanics: ['moverH', 'moverV', 'portal'],
    rows: [
      '...........',
      '.RRRRRRRRR.',
      '.R.......R.',
      '.R.RRRRR.R.',
      '.R.R...R.R.',
      '.R..VH.R.R.',
      '.R.R...R.R.',
      '.R.RRRRR.R.',
      '.R.......R.',
      '.RRRRRRRRR.',
    ],
    movers: [
      { row: 5, col: 4, dir: 1, range: 1, speed: 0.016 },
      { row: 5, col: 5, dir: 1, range: 1, speed: 0.02 },
    ],
    bumpers: [{ x: 128, y: 150, r: 10.5 }],
    portals: [
      { a: { x: 38, y: 146 }, b: { x: 218, y: 40 }, r: 10.5 },
    ],
    patrols: [],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 14,
    theme: 2,
    name: '第十四关 · 陨石金壁',
    shape: '陨石菱形',
    tip: '本关新机关：彩冰砖、弹簧砖和再生砖',
    mechanics: ['ice', 'bounce', 'regen'],
    rows: [
      '.....R.....',
      '...RRRRR...',
      '..RRRRRRR..',
      '.II.RRR.II.',
      'CC..RRR..CC',
      '.II.RRR.II.',
      '..RRRRRRR..',
      '..R.....R..',
      '...N.N.N...',
    ],
    bumpers: [
      { x: 44, y: 136, r: 10 },
      { x: 212, y: 136, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 152, vx: 0.75, minX: 40, maxX: 216 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 15,
    theme: 2,
    name: '第十五关 · 旋转风车王',
    shape: '大风车',
    tip: '首领机关：旋转风车、传送门和横滑砖',
    mechanics: ['spinner', 'portal', 'moverH'],
    originY: 78,
    rows: [
      '....RR.....',
      '....RR.....',
      '....RR.....',
      'RRRRRRRRRRR',
      '....HH.....',
      '....RR.....',
      '....RR.....',
    ],
    movers: [
      { row: 4, col: 4, dir: -1, range: 1, speed: 0.02 },
      { row: 4, col: 5, dir: 1, range: 1, speed: 0.02 },
    ],
    bumpers: [
      { x: 56, y: 160, r: 10 },
      { x: 200, y: 160, r: 10 },
    ],
    portals: [
      { a: { x: 38, y: 150 }, b: { x: 218, y: 96 }, r: 10 },
    ],
    patrols: [],
    wells: [],
    spinners: [{ x: 128, y: 132, len: 40, speed: 0.034, push: 1.7 }],
    boss: {
      id: 2,
      name: '旋转风车王',
      hp: 26,
      x: 128,
      y: 50,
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
    shape: '七彩阶梯',
    tip: '本关新机关：弹簧砖、传送带砖和翻转砖',
    mechanics: ['bounce', 'conveyor', 'flip'],
    rows: [
      'R.........R',
      'RR........R',
      'RRR......RR',
      'RRRRN.ERN..',
      'RRRRR..RRRR',
      'R....F.....',
    ],
    bumpers: [
      { x: 64, y: 118, r: 10.5 },
      { x: 192, y: 118, r: 10.5 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 136, vx: 0.82, minX: 40, maxX: 216 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 17,
    theme: 3,
    name: '第十七关 · 彩虹双环',
    shape: '同心双环',
    tip: '本关新机关：锁砖与钥匙、再生砖和磁铁井',
    mechanics: ['lock', 'key', 'regen', 'well'],
    rows: [
      '..PPPPPPP..',
      '.P.......P.',
      'P..C.PPP.LP',
      'P..Q.P.P..P',
      'P....PPP..P',
      '.P.......P.',
      '..PPPPPP...',
    ],
    bumpers: [{ x: 128, y: 124, r: 11 }],
    portals: [],
    patrols: [],
    wells: [{ x: 128, y: 150, r: 34, strength: 0.05 }],
    spinners: [],
    boss: null,
  },
  {
    number: 18,
    theme: 3,
    name: '第十八关 · 弹珠狂欢节',
    shape: '狂欢节星星',
    tip: '本关新机关：开关砖、护盾砖、风车挡板和横滑砖',
    mechanics: ['shield', 'switch', 'spinner', 'moverH'],
    rows: [
      '.....R.....',
      '....RRR....',
      '...RRRRR...',
      'RRRRRRRRRRR',
      '.JTRRRRRRJ.',
      '..HRRRRRR..',
      '...RRRRR...',
      '....RRR....',
      '.....R.....',
    ],
    movers: [
      { row: 5, col: 2, dir: -1, range: 1, speed: 0.02 },
    ],
    bumpers: [
      { x: 44, y: 134, r: 10 },
      { x: 212, y: 134, r: 10 },
    ],
    portals: [
      { a: { x: 38, y: 128 }, b: { x: 218, y: 128 }, r: 10 },
    ],
    patrols: [],
    wells: [],
    spinners: [{ x: 128, y: 74, len: 36, speed: -0.03, push: 1.6 }],
    boss: null,
  },
  {
    number: 19,
    theme: 3,
    name: '第十九关 · 塔顶王冠',
    shape: '塔顶王冠',
    tip: '本关新机关：彩冰砖、上下浮动的砖和弹簧砖',
    mechanics: ['ice', 'moverV', 'bounce'],
    rows: [
      'N.R.N.R.N.R',
      'R.R.R.R.R.R',
      'RRRRRRRRRRR',
      'RR.......RR',
      'RR.V...V.RR',
      '..IIIIIII..',
      '....RRR....',
    ],
    movers: [
      { row: 4, col: 3, dir: -1, range: 1, speed: 0.016 },
      { row: 4, col: 7, dir: -1, range: 1, speed: 0.016 },
    ],
    bumpers: [
      { x: 56, y: 126, r: 10 },
      { x: 200, y: 126, r: 10 },
    ],
    portals: [],
    patrols: [{ x: 128, y: 148, vx: 0.85, minX: 34, maxX: 222 }],
    wells: [],
    spinners: [],
    boss: null,
  },
  {
    number: 20,
    theme: 3,
    name: '第二十关 · 巨型涂鸦陀螺',
    shape: '涂鸦陀螺',
    tip: '终章机关：滑动砖、浮空砖、磁铁井、风车、冰砖、再生砖和传送门',
    mechanics: ['moverH', 'moverV', 'well', 'spinner', 'ice', 'regen', 'portal'],
    originY: 78,
    rows: [
      '.....R.....',
      '...RRRRR...',
      '.IIRRRRRII.',
      '.RR.....RR.',
      'RR.R.V.V.RR',
      'R..H.H...R.',
      '.CRRRRRRRC.',
    ],
    movers: [
      { row: 4, col: 5, dir: -1, range: 1, speed: 0.018 },
      { row: 4, col: 7, dir: -1, range: 1, speed: 0.018 },
      { row: 5, col: 3, dir: -1, range: 2, speed: 0.022 },
      { row: 5, col: 5, dir: 1, range: 2, speed: 0.022 },
    ],
    bumpers: [
      { x: 44, y: 158, r: 10 },
      { x: 128, y: 170, r: 9.5 },
      { x: 212, y: 158, r: 10 },
    ],
    portals: [
      { a: { x: 38, y: 160 }, b: { x: 218, y: 96 }, r: 10 },
    ],
    patrols: [],
    wells: [{ x: 128, y: 186, r: 36, strength: 0.05 }],
    spinners: [{ x: 128, y: 138, len: 38, speed: 0.034, push: 1.7 }],
    boss: {
      id: 3,
      name: '巨型涂鸦陀螺',
      hp: 32,
      x: 128,
      y: 50,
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

// 关卡结构网格：每行补齐到同样宽度，'.' 表示空位
export function stageGrid(stage) {
  const rows = stage.rows.map((row) => (typeof row === 'string' ? row : row.cells));
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return rows.map((row) => {
    const padded = row.padEnd(width, '.');
    return padded.split('');
  });
}

// 归一化结构签名：左右镜像不敏感，用于断言 20 关结构两两不同
export function stageStructureSignature(stage) {
  const grid = stageGrid(stage);
  const flat = grid.map((row) => row.join('')).join('/');
  const mirrored = grid.map((row) => [...row].reverse().join('')).join('/');
  return flat <= mirrored ? flat : mirrored;
}

// 机关组合签名：用于断言 20 关机关组合两两不同
export function stageMechanicSignature(stage) {
  return [...stage.mechanics].sort().join(',');
}

// 砖块种类表（引擎与测试共用）
export function brickKindOf(code) {
  return BRICK_CATALOG[code]?.kind || 'plain';
}

export function buildStageBricks(stage) {
  const bricks = [];
  let nextId = 1;
  const originY = stage.originY ?? BRICK_ORIGIN_Y;
  const grid = stageGrid(stage);
  const moverSpec = new Map();
  for (const spec of stage.movers || []) {
    moverSpec.set(`${spec.row},${spec.col}`, spec);
  }

  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < Math.min(BRICK_COLS, line.length); col++) {
      const code = line[col];
      const spec = BRICK_CATALOG[code];
      if (!spec) continue;
      const kind = spec.kind;
      const baseX = BRICK_ORIGIN_X + col * BRICK_STEP_X;
      const baseY = originY + row * BRICK_STEP_Y;
      const brick = {
        id: nextId++,
        row,
        col,
        code,
        kind,
        x: baseX,
        y: baseY,
        prevX: baseX,
        prevY: baseY,
        w: BRICK_W,
        h: BRICK_H,
        hp: spec.hp,
        maxHp: spec.hp,
        sprite: spec.sprite,
        crackedSprite: spec.crackedSprite ?? spec.sprite,
        score: spec.score,
        indestructible: kind === 'gold' || kind === 'lock' || kind === 'shield',
        explosive: kind === 'explosive',
        destroyed: false,
        hitFlash: 0,
        // 机关专属状态
        locked: kind === 'lock',
        shielded: kind === 'shield',
        moveT: 0,
        moveSpeed: 0,
        moveMin: baseX,
        moveMax: baseX,
        moveBaseX: baseX,
        moveBaseY: baseY,
        regenCount: 0,
        regenTimer: 0,
        flipTimer: 0,
        flipOpen: false,
        conveyorDir: col < BRICK_COLS / 2 ? 1 : -1,
      };
      const move = moverSpec.get(`${row},${col}`);
      if (move && (kind === 'moverH' || kind === 'moverV')) {
        brick.moveSpeed = move.speed || 0.02;
        brick.moveDir = move.dir || 1;
        brick.moveRange = move.range || 1;
        if (kind === 'moverH') {
          brick.moveMin = baseX;
          brick.moveMax = baseX + brick.moveDir * brick.moveRange * BRICK_STEP_X;
        } else {
          brick.moveMin = baseY;
          brick.moveMax = baseY + brick.moveDir * brick.moveRange * BRICK_STEP_Y;
        }
      }
      bricks.push(brick);
    }
  }
  return bricks;
}
