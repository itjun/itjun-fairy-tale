import { sunAt } from './terrain.js';

// 每个字母是一波完整编队。小首领会停住关卡时钟，打倒后才展开下一段。
// 十个区覆盖海陆空与东南西北中：北疆、西域、黄河、长江、西南、东海、南海、深海、云海天宫、月面。
export const AREA_NAMES = [
  '北疆长城·林海雪原',
  '敦煌沙海·西域',
  '黄河壶口',
  '长江·水乡',
  '雪域·西南',
  '东海海岸',
  '南海碧波',
  '五洋捉鳖·深海',
  '云海·天宫空间站',
  '九天揽月·月面',
];
export const LAST_AREA = AREA_NAMES.length - 1;
export const GUN_NAMES = ['散射', '霹雳导弹', '圆月弯刀', '火龙', '宽幅光束'];
export const BOMB_NAMES = { F: '雷达', B: '冰壁', T: '雷电', W: '水弹' };

// 每区由若干地貌段接续而成：id 对应 public/gun-nac/seg-<id>.webp，name 与 note 用于进入时的地名提示。
// 段落按路线条目平均切分，过渡时背景在一屏高度内渐变。
export const SEGMENTS = [
  [
    { id: '0a', name: '京冀·长城烽火', note: '燕山长城　烽火台' },
    { id: '0b', name: '内蒙古·草原风电', note: '草原牧场　风力发电' },
    { id: '0c', name: '黑龙江·大庆油田', note: '黑土地　油田抽油机' },
    { id: '0d', name: '大兴安岭·林海雪原', note: '兴安落叶松　林海' },
  ],
  [
    { id: '1a', name: '甘肃·河西走廊', note: '嘉峪关　酒泉发射场' },
    { id: '1b', name: '敦煌·月牙泉', note: '鸣沙山　莫高窟' },
    { id: '1c', name: '吐鲁番·火焰山', note: '葡萄架　坎儿井' },
    { id: '1d', name: '新疆·塔里木', note: '万亩棉田　石油钻塔' },
  ],
  [
    { id: '2a', name: '青海·三江源', note: '黄河源头　兰州水车' },
    { id: '2b', name: '山西陕西·壶口煤海', note: '壶口瀑布　窑洞　煤矿' },
    { id: '2c', name: '河南·中原麦田', note: '洛阳牡丹　龙门石窟' },
    { id: '2d', name: '山东·黄河入海', note: '胜利油田　三角洲' },
  ],
  [
    { id: '3a', name: '重庆·三峡大坝', note: '长江三峡　水电站' },
    { id: '3b', name: '两湖·稻田光谷', note: '杂交水稻　武汉光谷' },
    { id: '3c', name: '湖南·张家界', note: '石英砂岩峰林' },
    { id: '3d', name: '江浙·江南水乡', note: '苏杭园林　丝绸' },
    { id: '3e', name: '上海·洋山港', note: '集装箱码头　入海口' },
  ],
  [
    { id: '4a', name: '西藏·雪域高原', note: '珠穆朗玛　布达拉宫' },
    { id: '4b', name: '四川·熊猫水电', note: '大熊猫　都江堰　成飞' },
    { id: '4c', name: '云南·雨林茶山', note: '普洱茶　咖啡　象群' },
    { id: '4d', name: '贵州·天眼茅台', note: '黄果树瀑布　FAST天眼' },
  ],
  [
    { id: '5a', name: '渤海黄海·青岛烟台', note: '港口吊机　海滨城市' },
    { id: '5b', name: '浙江·舟山渔场', note: '杭州湾大桥　海上风电' },
    { id: '5c', name: '福建·宁德武夷', note: '动力电池　武夷茶山' },
    { id: '5d', name: '宝岛台湾', note: '阿里山　日月潭　芯片' },
  ],
  [
    { id: '6a', name: '粤港澳·大湾区', note: '大疆无人机　港珠澳大桥' },
    { id: '6b', name: '海南·三亚文昌', note: '椰林海湾　发射场' },
    { id: '6c', name: '南海·钻井平台', note: '深水油气　海上钻井' },
    { id: '6d', name: '南沙·岛礁灯塔', note: '岛礁　灯塔　守卫' },
  ],
  [
    { id: '7a', name: '海洋牧场·深水网箱', note: '深海养殖　渔业' },
    { id: '7b', name: '蛟龙号·可燃冰', note: '深海探测　海底光缆' },
    { id: '7c', name: '马里亚纳·奋斗者', note: '万米海沟　热液喷口' },
  ],
  [
    { id: '8a', name: '深圳·宝安机场', note: '双跑道　T3航站楼' },
    { id: '8b', name: '北斗·星空', note: '北斗卫星　导航星座' },
    { id: '8c', name: '天宫空间站', note: '天和核心舱　问天　梦天' },
  ],
  [
    { id: '9a', name: '月宫·广寒宫', note: '玉兔　金桂' },
    { id: '9b', name: '月背·嫦娥四号', note: '玉兔二号　嫦娥五号' },
  ],
];

const roads = [
  // 北疆：长城 → 草原风电 → 大庆黑土 → 兴安林海
  [
    'V S P G D W C V S G J W P S D V J G W C S V R P W D G V C J P S W G D V C',
    '!tower',
    'E J W G C J S E P J D E V C J G W P J S E W J G C E P J V D J W',
    '!tree',
  ],
  // 西域：河西走廊 → 敦煌 → 火焰山 → 塔里木
  [
    'V K S C P M T G M K C S M P W T M C V M K D T S P W K T C M V',
    '!burrow',
    'K T M V W C M S G T K P M C W M K T S V T W M G P K M T C D K M W V',
    '!lava',
  ],
  // 黄河：源头 → 壶口黄土 → 中原 → 入海口
  [
    'O Q V C S O Q P G O W Q C O D Q P V O Q W C D O G P Q V O D',
    '!cat',
    'Q D O W P Q C G O D Q S C O G Q O W P D Q G O C W Q P D V O Q G W',
    '!gold',
  ],
  // 长江：三峡 → 两湖 → 张家界 → 江南 → 上海
  [
    'F V L C S F W L P G F C L V F W S L C F V P G L W S F C L W G',
    '!siren',
    'S U A C G W P A U V A S C U A W P V U W A C G U S A P V G A W',
    '!battery',
  ],
  // 西南：西藏 → 四川 → 云南 → 贵州
  [
    'S U A C G W P A U V A S C U A W P V U W A C G U S A P V G A W',
    '!clay',
    'U A W G C A S U P A V G C U A W S A P U G A W C U D A S G P A U W',
    '!acorn',
  ],
  // 东海：渤海黄海 → 杭州湾 → 福建 → 台湾
  [
    'V S C D V P S W C R G V S D C R P H V C S G R C P H V W R D V C',
    '!octopus',
    'G E J P V C J S E W J P C E J G S W J V G E S C J W E J P D',
    '!lighthouse',
  ],
  // 南海：粤港澳 → 海南 → 钻井平台 → 南沙
  [
    'K T M V W C M S G T K P M C W M K T S V T W M G P K M T C D K M W V',
    '!rig',
    'W F L G P F C S L F W F G L C V F W S L W F G L C W S F L P W',
    '!coral',
  ],
  // 深海：海洋牧场 → 蛟龙 → 马里亚纳
  [
    'F V L C S F W L P G F C L V F W S L C F V P G L W S F C L W G',
    '!trench',
    'X G T W P X S T C V T X W C S T X T C P W X T S G X C W T P S X',
    '!sub',
  ],
  // 云海天宫：机场 → 北斗 → 天宫，太阳耀斑只出现在这一区
  [
    'Y V Y S C Y G W Y P S Y W C Y V P Y G Y W G Y V Y C S W Y P G Y W',
    '!orb',
    'Y S G Y W C Y V P Y S Y G W Y P Y C Y V Y W G Y S P Y V Y C Y W',
    '!arm',
  ],
  // 月面：广寒宫 → 月背，终章三首领
  [
    'T X S X C G T P X V T W X G C V T P X W',
    '!rabbit',
    'X G T W P X S T C V T X W C S T',
    '!moon',
    'T X V P G X C W X T W T S X C P',
    '!alien',
  ],
];

// 间隔用逻辑帧，顺序固定；同一波左右镜像及瞄准由可保存的随机序列决定。
export const ROUTES = roads.map((parts, area) => {
  // Travel between encounters is separate from time spent fighting a boss.
  const before = [232, 250, 278, 226, 217, 208, 270, 219, 228, 228][area];
  const after = [232, 207, 291, 259, 197, 250, 190, 219, 228, 228][area];
  let frames = before;
  const route = [];
  for (const part of parts) {
    if (part.startsWith('!')) {
      route.push({ boss: part.slice(1) });
      frames = after;
    } else
      for (const wave of part.split(' '))
        route.push({ wave, wait: frames + (wave === 'L' || wave === 'Y' ? 46 : 0) });
  }
  return route;
});

// 每段开始的路线条目序号：按条目数平均切分。
export const SEGMENT_STARTS = ROUTES.map((route, area) =>
  SEGMENTS[area].map((_, k) => Math.floor((k * route.length) / SEGMENTS[area].length)),
);
// 当前已发出 index 条路线条目时所处的地貌段序号。
export function segmentAt(area, index) {
  const starts = SEGMENT_STARTS[area];
  let seg = 0;
  for (let k = 0; k < starts.length; k++) if (index >= starts[k] + (k ? 1 : 0)) seg = k;
  return seg;
}

export const FOES = {
  scout: [2, 5, 60],
  rabbitDrone: [3, 7, 100],
  courier: [4, 7, 120],
  missile: [1, 4, 70],
  ember: [3, 6, 90],
  fish: [2, 6, 80],
  barge: [9, 12, 300],
  nut: [3, 6, 90],
  stump: [5, 8, 160],
  coin: [2, 6, 100],
  shell: [4, 7, 160],
  arrow: [2, 6, 100],
  turret: [5, 8, 200],
  fighter: [3, 6, 100],
  tentacle: [3, 6, 80],
};
// 血量按 8 级圆月弯刀约 15～30 秒一场定；21 场互不重复。
export const BOSS = {
  orb: ['失控卫星', 320, 15],
  battery: ['重装炮台', 360, 17],
  siren: ['双潮海妖', 380, 16],
  acorn: ['蓝橡果', 350, 14],
  cat: ['招财猫', 430, 18],
  clay: ['山岩守卫', 300, 14],
  rabbit: ['机械玉兔', 500, 27],
  lava: ['火焰山守卫', 560, 21],
  octopus: ['深海章鱼', 490, 19],
  tree: ['伸枝树精', 620, 21],
  gold: ['黄金机械像', 680, 20],
  tower: ['烽火古塔', 480, 18],
  moon: ['弯月', 620, 17],
  burrow: ['地底异兽', 440, 15],
  alien: ['要塞核心', 900, 22],
  lighthouse: ['东海灯塔', 520, 18],
  rig: ['钻井巨臂', 540, 19],
  coral: ['珊瑚王座', 560, 18],
  trench: ['海沟巨口', 600, 20],
  sub: ['幽灵潜艇', 620, 17],
  arm: ['天宫机械臂', 660, 19],
};
export const SHIP_SPEED = [0, 2.8125, 3.75, 4.6875, 5.625];
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function playBounds(s) {
  void s;
  // 飞行战场固定 256×240（4∶3），左右侧栏放 HUD，不再随窗口拓宽。
  return { width: 256, left: 0, right: 256, span: 1 };
}
export function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}

export function spawnFoe(s, kind, x, y, path = 'sine', sign = 1, delay = 0) {
  const [hp, r, score] = FOES[kind];
  const enemy = {
    id: ++s.serial,
    kind,
    x,
    y,
    ox: x,
    oy: y,
    path,
    sign,
    age: -delay,
    hp,
    r,
    score,
    shotAt: 45 + Math.floor(random(s) * 70),
  };
  s.enemies.push(enemy);
  return enemy;
}

// 各区常驻小怪：北疆侦察机、西域火焰、黄河铜钱、长江箭矢、西南果实、东海南海渔船、深海鱼群、云海与月面战机。
const LOCAL_FOES = ['scout', 'ember', 'coin', 'arrow', 'nut', 'fish', 'rabbitDrone', 'fish', 'fighter', 'fighter'];
export function launchWave(s, wave) {
  const { width, left, right } = playBounds(s);
  const sign = random(s) < 0.5 ? -1 : 1;
  const side = sign > 0 ? left + 18 : right - 18;
  const center = left + 40 + random(s) * (width - 80);
  const local = LOCAL_FOES[s.area];
  const line = (kind, path, count, interval, start = center) => {
    for (let i = 0; i < count; i++) spawnFoe(s, kind, start, -8, path, sign, i * interval);
  };
  switch (wave) {
    case 'V':
      for (let i = -2; i <= 2; i++)
        spawnFoe(s, 'scout', center + i * 15, -8 - Math.abs(i) * 11, 'sine', sign);
      break;
    case 'S':
      line(local, 'cross', 6, 16, side);
      break;
    case 'G':
      line(local, 'cross', 4, 22, side);
      for (let i = 0; i < 4; i++) spawnFoe(s, 'fighter', 256 - side, -8, 'cross', -sign, 52 + i * 21);
      break;
    case 'D':
      for (let i = 0; i < 5; i++)
        spawnFoe(s, local, left + 36 + i * ((width - 72) / 4), 250, 'rear', sign, i * 14);
      break;
    case 'W':
      line(local, 'weave', 6, 22);
      break;
    case 'C':
      line('courier', 'sine', 1, 0);
      line(local, 'cross', 3, 19, side);
      break;
    case 'P':
      line('courier', 'weave', 1, 0);
      line('scout', 'sine', 3, 17, 256 - center);
      break;
    case 'R':
      line('rabbitDrone', 'hop', 5, 32);
      break;
    case 'H':
      line('turret', 'ground', 2, 91);
      line('rabbitDrone', 'cross', 3, 22, side);
      break;
    case 'M':
      line('missile', 'dive', 6, 22);
      break;
    case 'K':
      line('ember', 'weave', 5, 29);
      break;
    case 'T':
      line('turret', 'ground', 3, 57);
      break;
    case 'F':
      line('fish', 'surface', 5, 33);
      break;
    case 'L':
      line('barge', 'ground', 1, 0);
      line('fish', 'surface', 4, 23, 256 - center);
      break;
    case 'A':
      line('nut', 'sine', 5, 26);
      break;
    case 'U':
      line('stump', 'ground', 3, 38);
      break;
    case 'O':
      line('coin', 'weave', 6, 18);
      break;
    case 'Q':
      line('shell', 'drift', 4, 40);
      break;
    case 'J':
      line('arrow', 'dive', 5, 21);
      break;
    case 'E':
      line('turret', 'ground', 2, 55);
      line('arrow', 'cross', 3, 18, side);
      break;
    case 'Y': {
      const height = 58 + random(s) * 131;
      const bands = s.index > 30 && s.index % 3 === 0 ? [height, height + 32] : [height];
      for (const y of bands) {
        const dir = sunAt(s.scroll + 35, y);
        s.hazards.push({ kind: 'flare', x: dir === 1 ? left : right, y, sign: dir, age: 0, life: 132 });
      }
      line('fighter', 'cross', 3, 23, side);
      break;
    }
    case 'X':
      line('turret', 'ground', 2, 44);
      line('fighter', 'weave', 4, 20, 256 - center);
      break;
  }
}
