// FC《雪人兄弟》50 层单屏地图数据（256 × 240 逻辑坐标）。
// 2026-12-05：50 层逐层重新设计，每层的层高节奏和平台结构都不同（不靠镜像或换色充数）；机关按主题分配。
// 机关：碎冰 crumble、升降台 move、传送带 conveyor、弹簧云 bounce、风口 wind、岩浆 lava、喷火口 jet。

export const SCREEN_WIDTH = 256;
export const SCREEN_HEIGHT = 240;
export const WALL_LEFT = 8;
export const WALL_RIGHT = 248;
export const GROUND_Y = 224;

export const WORLD_THEMES = [
  { id: 1, name: '城墙冰阶', subtitle: '第 1～10 层', wallColor: '#5c84c8', topColor: '#e8f6ff', bg: 1 },
  { id: 2, name: '机械糖屋', subtitle: '第 11～20 层', wallColor: '#48a89a', topColor: '#fff2cc', bg: 2 },
  { id: 3, name: '云端斜坡', subtitle: '第 21～30 层', wallColor: '#6b7ce0', topColor: '#eef8ff', bg: 3 },
  { id: 4, name: '熔岩地牢', subtitle: '第 31～40 层', wallColor: '#b84c42', topColor: '#ffe0b8', bg: 4 },
  { id: 5, name: '暗夜尖塔', subtitle: '第 41～50 层', wallColor: '#474f9e', topColor: '#d9ecff', bg: 5 },
];

const BOSS_NAMES = {
  10: { kind: 'lizard', name: '巨蜥莫格拉' },
  20: { kind: 'clam', name: '炮弹蛙卡玛吉' },
  30: { kind: 'birds', name: '双怪鸟爸爸妈妈' },
  40: { kind: 'bigNose', name: '大鼻绿魔' },
  50: { kind: 'bubbleStatues', name: '双泡泡石像' },
};

// ── 地形与机关的小记号 ──
const G = (x1 = 8, x2 = 248) => ({ x1, x2, y: 224, oneWay: false }); // 底层地面
const P = (x1, x2, y) => ({ x1, x2, y, oneWay: true }); // 单向平台（可从下方跳穿）
const S = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 }); // 斜坡
const W = (x1, x2, y1, y2) => ({ x1, x2, y1, y2 }); // 阻挡墙
const C = (x1, x2, y) => ({ type: 'crumble', x1, x2, y }); // 碎冰：踩上去会塌，稍后重生
const M = (x1, x2, y, ax, ay, period = 240, phase = 0) => ({ type: 'move', x1, x2, y, ax, ay, period, phase }); // 升降台
const V = (x1, x2, y, dir) => ({ type: 'conveyor', x1, x2, y, dir }); // 传送带
const B = (x1, x2, y) => ({ type: 'bounce', x1, x2, y }); // 弹簧云
const WIND = (x1, y1, x2, y2, ax, ay) => ({ type: 'wind', x1, y1, x2, y2, ax, ay }); // 风口
const LAVA = (x1, x2, y = 224) => ({ type: 'lava', x1, x2, y }); // 岩浆
const JET = (x, y, period = 180, phase = 0, height = 36) => ({ type: 'jet', x, y, period, phase, height }); // 喷火口
const e = (kind, x, y, dir = 1) => ({ kind, x, y, dir });

const HINT = {
  crumble: '碎冰踩上去会塌，等一会儿又会长出来',
  move: '升降台会上下移动，站上去就能到高处',
  conveyor: '传送带会把人、怪物和雪球往前送',
  bounce: '弹簧云会把你弹得很高',
  wind: '风口会把你托起来，飞过去',
  lava: '掉进岩浆会融化一条命，别踩进去',
  jet: '喷火口先发红再喷火，用雪片可以浇灭',
};

const F = (name, platforms, spawns, extra = {}) => ({ name, platforms, spawns, ...extra });
const hidden = (x, y, kind) => ({ x, y, kind, hitsNeeded: 6 });

// 1-50 层逐层设计。敌人种类沿用原版编排，新增的四种小怪（冰盾兵、弹簧怪、云朵怪、分身史莱姆）按主题加入。
const FLOOR_SPECS = {
  // ===== 主题 1：城墙冰阶 —— 基础地形，第 5 层起出现碎冰 =====
  1: F('冰阶金字塔', [G(), P(24, 104, 188), P(152, 232, 188), P(64, 192, 152), P(24, 96, 116), P(160, 232, 116), P(76, 180, 80)],
    [e('goblin', 92, 80), e('goblin', 164, 80), e('goblin', 88, 152), e('goblin', 168, 152)],
    { hidden: hidden(48, 188, 'pie') }),
  2: F('双塔', [G(), P(20, 72, 196), P(20, 72, 160), P(20, 72, 124), P(184, 236, 196), P(184, 236, 160), P(184, 236, 124), P(72, 184, 88)],
    [e('fireSpitter', 96, 88), e('fireSpitter', 160, 88), e('goblin', 46, 124), e('goblin', 210, 124), e('yellowMonkey', 128, 224)]),
  3: F('斜坡滑梯', [G(), P(20, 76, 188), P(180, 236, 188), P(72, 184, 152), P(16, 80, 110), P(176, 240, 110), P(108, 148, 110), P(52, 84, 80), P(172, 204, 80)],
    [e('goblin', 68, 80), e('goblin', 188, 80), e('fireSpitter', 128, 152), e('fireSpitter', 48, 188), e('goblin', 208, 188)],
    { slopes: [S(84, 80, 108, 110), S(172, 80, 148, 110)], hidden: hidden(204, 110, 'pie') }),
  4: F('蜂巢', [G(), P(16, 64, 192), P(96, 160, 192), P(192, 240, 192), P(56, 104, 156), P(152, 200, 156), P(16, 64, 120), P(96, 160, 120), P(192, 240, 120), P(56, 104, 84), P(152, 200, 84)],
    [e('yellowMonkey', 80, 84), e('yellowMonkey', 176, 84), e('fireSpitter', 80, 156), e('fireSpitter', 176, 156), e('yellowMonkey', 40, 192)]),
  5: F('碎冰初体验', [G(), P(40, 216, 190), P(64, 192, 118), P(24, 112, 80), P(144, 232, 80)],
    [e('goblin', 72, 80), e('goblin', 188, 80), e('fireSpitter', 64, 154), e('fireSpitter', 192, 154), e('goblin', 128, 224)],
    { hint: HINT.crumble, gimmicks: [C(24, 96, 154), C(160, 232, 154)] }),
  // 门柱不落到地面：地面要能左右穿过，冻成雪球也不会把人堵死在门洞里。
  6: F('城门', [G(), P(88, 168, 156), P(112, 144, 192), P(16, 72, 192), P(184, 240, 192), P(40, 216, 120), P(24, 96, 84), P(160, 232, 84)],
    [e('fireSpitter', 64, 84), e('fireSpitter', 192, 84), e('fireSpitter', 44, 192), e('fireSpitter', 212, 192), e('goblin', 128, 192), e('shield', 128, 156)],
    { walls: [W(100, 112, 156, 208), W(144, 156, 156, 208)] }),
  7: F('回字环', [G(), P(24, 232, 196), P(24, 84, 160), P(108, 148, 160), P(172, 232, 160), P(24, 232, 124), P(104, 152, 88)],
    [e('goblin', 128, 88), e('goblin', 60, 124), e('goblin', 196, 124), e('goblin', 56, 160), e('goblin', 128, 160), e('goblin', 200, 160)]),
  // 顶层左右留缝：整屏横贯的单向台会把人困在上面（不能下跳穿台）。
  8: F('千层糕', [G(), P(16, 104, 184), P(152, 240, 184), P(16, 240, 146), P(16, 104, 108), P(152, 240, 108), P(36, 220, 70)],
    [e('yellowMonkey', 72, 70), e('yellowMonkey', 184, 70), e('fireSpitter', 100, 146), e('fireSpitter', 156, 146), e('yellowMonkey', 56, 184)]),
  9: F('冰桥', [G(), P(16, 64, 186), P(192, 240, 186), P(16, 64, 150), P(192, 240, 150), P(16, 64, 112), P(192, 240, 112), P(96, 160, 76)],
    [e('yellowMonkey', 128, 76), e('yellowMonkey', 40, 112), e('yellowMonkey', 216, 112), e('fireSpitter', 128, 224), e('shield', 128, 112)],
    { hint: HINT.crumble, gimmicks: [C(64, 192, 150), C(64, 192, 112)] }),
  10: F('巨蜥王座', [G(), P(16, 112, 184), P(16, 96, 146), P(16, 112, 108), P(140, 240, 136)], []),

  // ===== 主题 2：机械糖屋 —— 升降台与传送带 =====
  11: F('升降阶梯', [G(), P(16, 88, 196), P(168, 240, 196), P(56, 200, 126), P(24, 96, 90), P(160, 232, 90)],
    [e('goblin', 64, 90), e('goblin', 192, 90), e('goblin', 128, 126), e('fireSpitter', 48, 196)],
    { hint: HINT.move, gimmicks: [M(104, 152, 196, 0, -36, 240)], hidden: hidden(44, 126, 'milk') }),
  12: F('传送带工厂', [G(), P(56, 200, 154), P(16, 96, 118), P(160, 240, 118), P(72, 184, 82)],
    [e('goblin', 100, 82), e('goblin', 156, 82), e('tornado', 56, 118), e('tornado', 200, 118)],
    { hint: HINT.conveyor, gimmicks: [V(16, 120, 190, 1), V(136, 240, 190, -1)], hidden: hidden(24, 224, 'warp') }),
  13: F('钟摆塔', [G(), P(96, 160, 196), P(96, 160, 160), P(96, 160, 124), P(72, 184, 88)],
    [e('yellowMonkey', 100, 88), e('yellowMonkey', 156, 88), e('tornado', 128, 124), e('tornado', 128, 196), e('springer', 128, 160)],
    { gimmicks: [M(24, 72, 196, 0, -72, 300), M(184, 232, 196, 0, -72, 300, 0.5)] }),
  14: F('摩天轮', [G(), P(104, 152, 188), P(32, 88, 160), P(168, 224, 160), P(48, 96, 124), P(160, 208, 124), P(104, 152, 92), P(104, 152, 142)],
    [e('goblin', 128, 92), e('goblin', 128, 142), e('tornado', 64, 124), e('tornado', 192, 124)]),
  15: F('升降机井', [G(), P(16, 108, 190), P(148, 240, 190), P(36, 112, 152), P(144, 220, 152), P(16, 104, 112), P(152, 240, 112), P(68, 188, 72)],
    [e('yellowMonkey', 96, 72), e('yellowMonkey', 160, 72), e('fireSpitter', 64, 152), e('fireSpitter', 192, 152)],
    { walls: [W(122, 134, 116, 190)], hidden: hidden(204, 112, 'milk') }),
  // 传送带左右错开留缝：本作不能下跳穿台，整屏横贯会把人困在上层。
  16: F('流水线', [G(), P(56, 200, 88)],
    [e('yellowMonkey', 96, 88), e('yellowMonkey', 160, 88), e('fireSpitter', 80, 124), e('fireSpitter', 176, 124)],
    { hint: HINT.conveyor, gimmicks: [V(48, 240, 124, 1), V(16, 208, 160, -1), V(48, 240, 196, 1)] }),
  // 烟囱只做上台盖，中间留宽缝；墙不到地面，人、雪球都能左右穿行。
  17: F('三根烟囱', [G(), P(40, 88, 192), P(112, 152, 192), P(176, 224, 192), P(24, 104, 156), P(152, 232, 156), P(72, 184, 120), P(24, 96, 84), P(160, 232, 84)],
    [e('goblin', 60, 84), e('goblin', 196, 84), e('goblin', 128, 120), e('tornado', 64, 156), e('springer', 192, 156)],
    { walls: [W(56, 68, 192, 208), W(124, 136, 192, 208), W(188, 200, 192, 208)] }),
  18: F('弹珠机', [G(),
    P(20, 44, 200), P(68, 92, 200), P(116, 140, 200), P(164, 188, 200), P(212, 236, 200),
    P(44, 68, 164), P(92, 116, 164), P(140, 164, 164), P(188, 212, 164),
    P(20, 44, 128), P(68, 92, 128), P(116, 140, 128), P(164, 188, 128), P(212, 236, 128)],
    [e('yellowMonkey', 56, 164), e('yellowMonkey', 200, 164), e('tornado', 80, 128), e('tornado', 176, 128)],
    { gimmicks: [M(104, 152, 92, 60, 0, 240)], hidden: hidden(104, 164, 'milk') }),
  19: F('大齿轮', [G(), P(96, 160, 92)],
    [e('goblin', 104, 92), e('goblin', 152, 92), e('fireSpitter', 128, 224), e('fireSpitter', 200, 224), e('springer', 64, 224)],
    { hint: HINT.move, gimmicks: [M(16, 72, 200, 80, 0, 300), M(184, 240, 164, -80, 0, 300, 0.5), M(16, 72, 128, 80, 0, 300, 0.25)] }),
  20: F('炮弹蛙工坊', [G(), P(16, 88, 186), P(168, 240, 186), P(56, 96, 158), P(96, 160, 128), P(184, 240, 128), P(40, 88, 92), P(160, 216, 92)], []),

  // ===== 主题 3：云端斜坡 —— 弹簧云与风口 =====
  21: F('云梯', [G(), P(24, 96, 198), P(160, 232, 198), P(40, 116, 162), P(140, 216, 162), P(24, 96, 126), P(160, 232, 126), P(72, 184, 90)],
    [e('goblin', 96, 90), e('goblin', 160, 90), e('fireSpitter', 80, 162), e('fireSpitter', 176, 162)],
    { hint: HINT.bounce, slopes: [S(24, 198, 48, 224), S(232, 198, 208, 224)], gimmicks: [B(104, 152, 224)] }),
  22: F('风口', [G(), P(88, 168, 190), P(104, 152, 154), P(88, 168, 118), P(104, 152, 82), P(24, 80, 154), P(176, 232, 154), P(24, 96, 118), P(160, 232, 118)],
    [e('goblin', 128, 82), e('goblin', 60, 118), e('goblin', 196, 118), e('fireSpitter', 60, 154), e('fireSpitter', 196, 154), e('cloud', 128, 56)],
    { hint: HINT.wind, gimmicks: [WIND(16, 64, 64, 224, 0, -0.3), WIND(192, 64, 240, 224, 0, -0.3)] }),
  23: F('蹦蹦云', [G(), P(72, 184, 156), P(72, 184, 84)],
    [e('goblin', 100, 84), e('goblin', 156, 84), e('fireSpitter', 128, 156), e('fireSpitter', 120, 224)],
    { hint: HINT.bounce, gimmicks: [B(40, 88, 192), B(168, 216, 192), B(40, 88, 120), B(168, 216, 120)], hidden: hidden(224, 224, 'warp') }),
  24: F('相扑高台', [G(), P(16, 104, 196), P(152, 240, 196), P(56, 200, 160), P(16, 84, 124), P(172, 240, 124), P(84, 172, 90), P(96, 160, 54)],
    [e('yellowMonkey', 100, 90), e('yellowMonkey', 156, 90), e('tornado', 48, 124), e('sumo', 128, 54, -1)]),
  25: F('云海群岛', [G(), P(20, 76, 194), P(180, 236, 194), P(100, 156, 160), P(36, 92, 128), P(164, 220, 128), P(92, 164, 96), P(120, 136, 116)],
    [e('tornado', 96, 96), e('tornado', 160, 96), e('tornado', 128, 160), e('yellowMonkey', 48, 194), e('yellowMonkey', 208, 194)],
    { slopes: [S(92, 96, 120, 116), S(164, 96, 136, 116)], walls: [W(118, 138, 160, 194)], gimmicks: [B(112, 144, 224)] }),
  26: F('弹簧相扑台', [G(), P(16, 104, 192), P(152, 240, 192), P(40, 216, 158), P(16, 84, 124), P(172, 240, 124), P(100, 156, 66)],
    [e('yellowMonkey', 60, 124), e('yellowMonkey', 196, 124), e('tornado', 64, 158), e('sumo', 128, 66, 1)],
    { hint: HINT.bounce, gimmicks: [B(108, 148, 158)] }),
  27: F('天空之城', [G(), P(24, 72, 186), P(184, 232, 186), P(96, 160, 150), P(52, 100, 114), P(156, 204, 114), P(24, 72, 78), P(184, 232, 78), P(104, 152, 74)],
    [e('goblin', 128, 74), e('goblin', 76, 114), e('goblin', 180, 114), e('fireSpitter', 128, 150), e('cloud', 128, 56)],
    { hint: HINT.wind, gimmicks: [WIND(100, 62, 156, 224, 0, -0.3)] }),
  28: F('云顶相扑', [G(), P(24, 232, 196), P(24, 96, 162), P(160, 232, 162), P(96, 160, 128), P(24, 72, 128), P(184, 232, 128), P(96, 160, 94), P(104, 152, 60)],
    [e('tornado', 112, 94), e('tornado', 144, 94), e('yellowMonkey', 60, 162), e('sumo', 128, 60, -1)],
    { gimmicks: [B(108, 148, 196)] }),
  29: F('风暴眼', [G(), P(16, 48, 190), P(208, 240, 190), P(96, 160, 190), P(72, 184, 154), P(96, 160, 118), P(48, 104, 82), P(152, 208, 82)],
    [e('tornado', 76, 82), e('tornado', 128, 118), e('tornado', 180, 82), e('yellowMonkey', 32, 190), e('yellowMonkey', 224, 190), e('cloud', 128, 52)],
    { hint: HINT.wind, slopes: [S(72, 154, 24, 190), S(184, 154, 232, 190)], gimmicks: [WIND(16, 66, 96, 224, 0.07, 0), WIND(160, 66, 240, 224, -0.07, 0)] }),
  30: F('怪鸟巢穴', [G(), P(24, 104, 184), P(152, 232, 184), P(64, 192, 146), P(32, 96, 110), P(160, 224, 110), P(112, 144, 74)], []),

  // ===== 主题 4：熔岩地牢 —— 岩浆与喷火口 =====
  31: F('熔岩河', [G(8, 88), G(168, 248), P(72, 184, 200), P(24, 104, 164), P(152, 232, 164), P(56, 116, 128), P(140, 200, 128), P(88, 168, 92), P(16, 48, 200), P(208, 240, 200)],
    [e('goblin', 96, 92), e('goblin', 160, 92), e('fireYeti', 64, 164), e('fireYeti', 192, 164)],
    { hint: HINT.lava, gimmicks: [LAVA(88, 168)], hidden: hidden(48, 128, 'burger') }),
  32: F('火柱长廊', [G(), P(16, 240, 196), P(40, 216, 158), P(16, 112, 120), P(144, 240, 120), P(64, 192, 84)],
    [e('fireYeti', 92, 84), e('fireYeti', 128, 84), e('fireYeti', 164, 84), e('goblin', 48, 196), e('goblin', 208, 196)],
    { hint: HINT.jet, gimmicks: [JET(128, 224, 180, 0, 44), JET(72, 196, 200, 0, 36), JET(184, 196, 200, 100, 36)] }),
  33: F('熔岩阶梯', [G(8, 56), G(200, 248), P(24, 88, 188), P(72, 120, 164), P(136, 184, 140), P(72, 120, 116), P(136, 184, 92), P(100, 156, 68), P(196, 248, 192), P(168, 232, 160)],
    [e('goblin', 128, 68), e('goblin', 96, 116), e('fireYeti', 96, 164), e('fireYeti', 160, 140)],
    { hint: HINT.lava, gimmicks: [LAVA(56, 200)], hidden: hidden(228, 192, 'warp') }),
  // 柱子不到地面，避免把地面隔成出不来的小格子。
  34: F('火焰回廊', [G(), P(60, 92, 192), P(164, 196, 192), P(40, 216, 158), P(72, 184, 122), P(24, 96, 86), P(160, 232, 86)],
    [e('yellowMonkey', 60, 86), e('yellowMonkey', 196, 86), e('tornado', 128, 122), e('tornado', 64, 158), e('slime', 128, 158)],
    { hint: HINT.jet, walls: [W(72, 80, 192, 208), W(176, 184, 192, 208)], gimmicks: [JET(128, 224, 160, 0, 40), JET(40, 224, 160, 80, 40), JET(216, 224, 160, 120, 40)], hidden: hidden(64, 158, 'burger') }),
  35: F('火山锥', [G(), P(40, 216, 186), P(64, 192, 150), P(88, 168, 114), P(104, 152, 78), P(16, 40, 150), P(216, 240, 150)],
    [e('yellowMonkey', 128, 78), e('yellowMonkey', 128, 114), e('tornado', 128, 150), e('tornado', 128, 186)],
    { hint: HINT.lava, gimmicks: [LAVA(72, 184)] }),
  36: F('熔岩吊桥', [G(8, 72), G(184, 248), P(16, 64, 194), P(192, 240, 194), P(16, 64, 158), P(192, 240, 158), P(72, 184, 122), P(24, 96, 86), P(160, 232, 86)],
    [e('yellowMonkey', 60, 86), e('yellowMonkey', 196, 86), e('tornado', 128, 122), e('tornado', 40, 158)],
    { hint: HINT.move, gimmicks: [LAVA(72, 184), M(72, 112, 204, 72, 0, 260), M(72, 112, 158, 72, 0, 260, 0.5)] }),
  37: F('喷火阶梯', [G(8, 120), G(176, 248), P(16, 76, 192), P(100, 156, 192), P(180, 240, 192), P(56, 136, 156), P(120, 200, 156), P(16, 80, 120), P(176, 240, 120), P(96, 160, 84)],
    [e('goblin', 112, 84), e('goblin', 144, 84), e('goblin', 128, 156), e('fireYeti', 88, 156), e('fireYeti', 168, 156), e('slime', 128, 192)],
    { gimmicks: [LAVA(120, 176), JET(104, 192, 190, 0, 32), JET(152, 192, 190, 95, 32), JET(128, 156, 190, 40, 32), JET(48, 120, 190, 140, 32)] }),
  38: F('熔岩井', [G(8, 72), G(184, 248), P(24, 88, 192), P(168, 232, 192), P(104, 152, 160), P(56, 104, 128), P(152, 200, 128), P(104, 152, 96), P(16, 56, 152), P(200, 240, 152)],
    [e('tornado', 100, 96), e('tornado', 156, 96), e('tornado', 50, 128), e('tornado', 206, 128)],
    { hint: HINT.lava, gimmicks: [LAVA(72, 184)], hidden: hidden(128, 160, 'burger') }),
  39: F('火山口', [G(8, 80), G(176, 248), P(16, 72, 194), P(184, 240, 194), P(96, 160, 194), P(72, 104, 160), P(152, 184, 160), P(104, 152, 124), P(64, 112, 88), P(144, 192, 88)],
    [e('yellowMonkey', 88, 88), e('yellowMonkey', 168, 88), e('tornado', 88, 160), e('tornado', 168, 160), e('slime', 128, 124)],
    { hint: HINT.jet, gimmicks: [LAVA(80, 176), JET(128, 224, 150, 0, 64)] }),
  40: F('大鼻魔大厅', [G(), P(24, 88, 188), P(168, 232, 188), P(104, 152, 150), P(40, 104, 112), P(152, 216, 112), P(96, 160, 76)], []),

  // ===== 主题 5：暗夜尖塔 —— 底部循环坑，前四套机关混合 =====
  41: F('深渊升降台', [G(8, 96), G(160, 248), P(16, 72, 192), P(184, 240, 192), P(40, 120, 156), P(136, 216, 120), P(88, 168, 84)],
    [e('ogre', 100, 84), e('ogre', 156, 84), e('ogre', 80, 156), e('ogre', 176, 120)],
    { hint: HINT.move, gimmicks: [M(96, 160, 224, 0, -68, 240)], hidden: hidden(40, 156, 'sundae') }),
  42: F('碎冰深渊', [G(8, 96), G(160, 248), P(16, 72, 190), P(184, 240, 190), P(96, 160, 118)],
    [e('ogre', 128, 118), e('ogre', 84, 154), e('ogre', 172, 154), e('goblin', 56, 82), e('goblin', 200, 82)],
    { hint: HINT.crumble, gimmicks: [C(72, 184, 190), C(56, 112, 154), C(144, 200, 154), C(32, 80, 82), C(176, 224, 82)], hidden: hidden(216, 190, 'warp') }),
  43: F('传送带深渊', [G(8, 100), G(156, 248), P(48, 208, 192), P(64, 192, 86)],
    [e('ogre', 64, 192), e('ogre', 192, 192), e('yellowMonkey', 64, 156), e('ogre', 200, 120), e('ogre', 128, 86), e('shield', 128, 120)],
    { hint: HINT.conveyor, gimmicks: [V(16, 128, 156, 1), V(128, 240, 120, -1)] }),
  44: F('尖塔斜坡', [G(8, 102), G(154, 248), P(16, 104, 200), P(152, 240, 200), P(64, 192, 164), P(16, 80, 128), P(176, 240, 128), P(72, 184, 92)],
    [e('ogre', 92, 92), e('ogre', 164, 92), e('ogre', 128, 164), e('blueBat', 64, 96), e('blueBat', 192, 96)],
    { slopes: [S(64, 164, 40, 200), S(192, 164, 216, 200)] }),
  45: F('风暴尖塔', [G(8, 102), G(154, 248), P(16, 64, 194), P(192, 240, 194), P(40, 96, 122), P(160, 216, 122), P(96, 160, 86)],
    [e('ogre', 68, 122), e('ogre', 188, 122), e('ogre', 128, 86), e('ogre', 40, 194), e('ogre', 216, 194)],
    { hint: HINT.wind, gimmicks: [WIND(16, 70, 64, 224, 0, -0.3), WIND(192, 70, 240, 224, 0, -0.3), C(72, 184, 158)], hidden: hidden(128, 158, 'sundae') }),
  46: F('蹦床深渊', [G(8, 102), G(154, 248), P(16, 64, 196), P(192, 240, 196), P(40, 216, 160), P(16, 64, 124), P(192, 240, 124), P(88, 168, 88)],
    [e('ogre', 128, 88), e('ogre', 40, 124), e('blueBat', 64, 96), e('blueBat', 192, 96)],
    { hint: HINT.bounce, gimmicks: [B(100, 156, 224)] }),
  47: F('机关回环', [G(8, 100), G(156, 248), P(64, 192, 84)],
    [e('ogre', 100, 84), e('ogre', 156, 84), e('ogre', 84, 154), e('ogre', 172, 154), e('shield', 128, 84)],
    { gimmicks: [M(96, 160, 190, 72, 0, 260), C(56, 112, 154), C(144, 200, 154), V(16, 104, 118, 1), V(152, 240, 118, -1)] }),
  48: F('幽火深渊', [G(8, 102), G(154, 248), P(24, 72, 184), P(96, 160, 184), P(184, 232, 184), P(56, 104, 148), P(152, 200, 148), P(24, 72, 112), P(184, 232, 112), P(96, 160, 80)],
    [e('blueBat', 64, 68), e('blueBat', 128, 108), e('blueBat', 192, 68), e('ogre', 128, 184), e('slime', 76, 148)],
    { hint: HINT.jet, gimmicks: [JET(64, 148, 170, 0, 34), JET(192, 148, 170, 85, 34), JET(128, 236, 150, 40, 70)], hidden: hidden(204, 112, 'sundae') }),
  49: F('尖塔之巅', [G(8, 102), G(154, 248), P(56, 200, 152), P(88, 168, 84)],
    [e('ogre', 100, 84), e('ogre', 156, 84), e('ogre', 60, 120), e('ogre', 196, 120)],
    { gimmicks: [M(24, 72, 192, 0, -36, 200), M(184, 232, 192, 0, -36, 200, 0.5), C(24, 96, 120), C(160, 232, 120), B(108, 148, 156), WIND(100, 60, 156, 224, 0, -0.3)] }),
  50: F('双石像之巅', [G(), P(16, 64, 200), P(192, 240, 200), P(24, 80, 176), P(176, 232, 176), P(84, 172, 140), P(48, 96, 104), P(160, 208, 104)], []),
};

for (let floor = 41; floor <= 49; floor++) FLOOR_SPECS[floor].pit = true;

export const FLOORS = Array.from({ length: 50 }, (_, index) => {
  const floor = index + 1;
  const spec = FLOOR_SPECS[floor];
  const boss = BOSS_NAMES[floor] || null;
  const theme = Math.ceil(floor / 10);
  return {
    floor,
    theme,
    world: WORLD_THEMES[theme - 1],
    name: spec.name,
    hint: spec.hint || '',
    isBoss: !!boss,
    bossKind: boss?.kind || null,
    bossName: boss?.name || null,
    pit: !!spec.pit,
    platforms: spec.platforms.map((p) => ({ ...p })),
    slopes: (spec.slopes || []).map((s) => ({ ...s })),
    walls: (spec.walls || []).map((w) => ({ ...w })),
    gimmicks: (spec.gimmicks || []).map((g) => ({ ...g })),
    spawns: spec.spawns.map((sp) => ({ ...sp })),
    hidden: spec.hidden ? { ...spec.hidden } : null,
    playerSpawns: [
      { x: 36, y: 224 },
      { x: 220, y: 224 },
    ],
  };
});

export function getFloor(floorNumber) {
  return FLOORS[Math.max(0, Math.min(49, (floorNumber | 0) - 1))];
}

/**
 * 查询某位置 (x, prevY -> nextY) 踩到的落脚面，返回 { y, plat }；plat 为 null 表示斜坡。
 * 机关平台（碎冰、升降台、传送带、弹簧云）和普通平台一起参与；已塌掉的碎冰（off）不算。
 * 同高时优先返回机关平台，这样弹簧云不会被同层的普通平台盖住。
 */
export function findSupport(floorDef, x, prevY, nextY, allowOneWay = true) {
  let best = null;
  for (const plat of floorDef.platforms) {
    if (plat.off) continue;
    if (!allowOneWay && plat.oneWay) continue;
    if (x < plat.x1 - 5 || x > plat.x2 + 5) continue;
    if (prevY <= plat.y + 3.5 && nextY >= plat.y - 0.5) {
      if (!best || plat.y < best.y || (plat.y === best.y && plat.gimmick && !best.plat?.gimmick)) {
        best = { y: plat.y, plat };
      }
    }
  }
  for (const sl of floorDef.slopes) {
    const minX = Math.min(sl.x1, sl.x2);
    const maxX = Math.max(sl.x1, sl.x2);
    if (x < minX - 2 || x > maxX + 2) continue;
    const t = Math.max(0, Math.min(1, (x - sl.x1) / (sl.x2 - sl.x1 || 1)));
    const sy = sl.y1 + (sl.y2 - sl.y1) * t;
    if (prevY <= sy + 6 && nextY >= sy - 3 && (!best || sy < best.y)) best = { y: sy, plat: null };
  }
  return best;
}

export function findSupportY(floorDef, x, prevY, nextY, allowOneWay = true) {
  const hit = findSupport(floorDef, x, prevY, nextY, allowOneWay);
  return hit ? hit.y : null;
}

// 如果站在斜坡上，返回当前斜坡及其倾斜方向（向下滑的方向）
export function slopeAt(floorDef, x, y) {
  for (const sl of floorDef.slopes) {
    const minX = Math.min(sl.x1, sl.x2);
    const maxX = Math.max(sl.x1, sl.x2);
    if (x < minX - 2 || x > maxX + 2) continue;
    const t = Math.max(0, Math.min(1, (x - sl.x1) / (sl.x2 - sl.x1 || 1)));
    const sy = sl.y1 + (sl.y2 - sl.y1) * t;
    if (Math.abs(y - sy) <= 5) {
      const downDir = sl.y2 > sl.y1 ? Math.sign(sl.x2 - sl.x1) : Math.sign(sl.x1 - sl.x2);
      return { y: sy, downDir, slope: sl };
    }
  }
  return null;
}

export function resolveWallX(floorDef, x, y, halfW = 6) {
  let out = Math.max(WALL_LEFT + halfW, Math.min(WALL_RIGHT - halfW, x));
  let hit = out !== x;
  for (const wall of floorDef.walls) {
    if (y > wall.y1 + 2 && y - 14 < wall.y2 - 1) {
      if (out + halfW > wall.x1 && out - halfW < wall.x2) {
        const leftDist = Math.abs(out - (wall.x1 - halfW));
        const rightDist = Math.abs(out - (wall.x2 + halfW));
        out = leftDist < rightDist ? wall.x1 - halfW : wall.x2 + halfW;
        hit = true;
      }
    }
  }
  return { x: out, hit };
}

/** 某位置正下方的所有落脚面高度（含机关平台），供雪片贴台面飞行与关卡检查使用。 */
export function surfacesAt(floorDef, x) {
  const found = [];
  for (const plat of floorDef.platforms) {
    if (!plat.off && x >= plat.x1 && x <= plat.x2) found.push(plat.y);
  }
  for (const sl of floorDef.slopes) {
    const minX = Math.min(sl.x1, sl.x2);
    const maxX = Math.max(sl.x1, sl.x2);
    if (x < minX || x > maxX) continue;
    const t = Math.max(0, Math.min(1, (x - sl.x1) / (sl.x2 - sl.x1 || 1)));
    found.push(sl.y1 + (sl.y2 - sl.y1) * t);
  }
  return found;
}

/**
 * 关卡结构签名：平台（含机关平台，按初始位置）、斜坡、墙、机关种类，左右镜像不敏感。
 * 用来证明 50 层两两不同，避免靠镜像或挪几像素充数。
 */
export function floorSignature(floorDef, { withGimmicks = true } = {}) {
  const r = (n) => Math.round(n);
  const mirror = (x) => 256 - x;
  const build = (flip) => {
    const platforms = floorDef.platforms
      .map((p) => (flip ? [r(mirror(p.x2)), r(mirror(p.x1)), r(p.y)] : [r(p.x1), r(p.x2), r(p.y)]))
      .sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
    const slopes = floorDef.slopes
      .map((s) => {
        const x1 = flip ? mirror(s.x2) : s.x1;
        const x2 = flip ? mirror(s.x1) : s.x2;
        const y1 = flip ? s.y2 : s.y1;
        const y2 = flip ? s.y1 : s.y2;
        return x1 <= x2 ? [r(x1), r(y1), r(x2), r(y2)] : [r(x2), r(y2), r(x1), r(y1)];
      })
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const walls = floorDef.walls
      .map((w) => (flip ? [r(mirror(w.x2)), r(mirror(w.x1)), r(w.y1), r(w.y2)] : [r(w.x1), r(w.x2), r(w.y1), r(w.y2)]))
      .sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    const gimmicks = withGimmicks
      ? (floorDef.gimmicks || []).map((g) => g.type).sort()
      : [];
    return JSON.stringify({ platforms, slopes, walls, gimmicks });
  };
  const a = build(false);
  const b = build(true);
  return a < b ? a : b;
}

/** 两层平台集合的相似度（0～1），镜像取较大者；用来找出"看着还是像"的层。 */
export function floorSimilarity(a, b) {
  const cells = (f, flip) => {
    const set = new Set();
    for (const p of f.platforms) {
      const x1 = flip ? 256 - p.x2 : p.x1;
      const x2 = flip ? 256 - p.x1 : p.x2;
      for (let x = Math.ceil(x1 / 8); x * 8 <= x2; x++) set.add(`${Math.round(p.y)}:${x}`);
    }
    return set;
  };
  const jaccard = (s1, s2) => {
    let inter = 0;
    for (const c of s1) if (s2.has(c)) inter++;
    const union = s1.size + s2.size - inter;
    return union ? inter / union : 0;
  };
  const a0 = cells(a, false);
  const b0 = cells(b, false);
  const b1 = cells(b, true);
  return Math.max(jaccard(a0, b0), jaccard(a0, b1));
}
