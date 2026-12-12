// 服务端和游戏共用怪物奖励定义。地图第 15 版：加入箱庭区域与层的数据（区域之间单向推进，区域内层与层之间可回环）；进行中的第 14 版及更早冒险会被清除，成绩本历史保留。
export const ADVENTURE_GENERATION_VERSION = 15;
export const MONSTERS = Object.freeze({
  plane:{name:'纸飞机怪',points:25,family:'flight',behavior:'swoop',image:'monster-plane'},
  balloon:{name:'气球团',points:25,family:'flight',behavior:'balloon',image:'monster-balloon'},
  octopus:{name:'墨水章鱼',points:30,family:'bubble',behavior:'inklob',image:'monster-octopus'},
  penguin:{name:'冰壳企鹅',points:30,family:'frost',behavior:'iceslide',image:'monster-penguin'},
  twins:{name:'积木双子',points:25,family:'power',behavior:'twins',image:'monster-twins'},
  dandelion:{name:'蒲公英怪',points:25,family:'nature',behavior:'breeze',image:'monster-dandelion'},
  jelly: { name: '果冻怪', points: 10, family: 'power', behavior: 'hop', image: 'enemy-jelly' },
  leaf: { name: '叶子怪', points: 15, family: 'flight', behavior: 'leap', image: 'enemy-leaf' },
  puff: { name: '云朵怪', points: 20, family: 'flight', behavior: 'float', image: 'enemy-puff' },
  mushroom: { name: '弹跳蘑菇', points: 20, family: 'bubble', behavior: 'bounce', image: 'enemy-mushroom' },
  crab: { name: '贝壳蟹', points: 20, family: 'power', behavior: 'scuttle', image: 'enemy-crab' },
  fish: { name: '泡泡鱼', points: 25, family: 'bubble', behavior: 'bubble', image: 'enemy-fish' },
  snowball: { name: '雪球团', points: 20, family: 'frost', behavior: 'roll', image: 'enemy-snowball' },
  snowflower: { name: '喷雪花', points: 25, family: 'frost', behavior: 'fan', image: 'enemy-snowflower' },
  squirrel: { name: '松果松鼠', points: 25, family: 'nature', behavior: 'lob', image: 'enemy-squirrel' },
  firefly: { name: '萤火虫', points: 25, family: 'flight', behavior: 'dart', image: 'enemy-firefly' },
  toy: { name: '发条玩具', points: 25, family: 'power', behavior: 'charge', image: 'enemy-toy' },
  flowerpot: { name: '花盆怪', points: 20, family: 'nature', behavior: 'vine', image: 'monster-flowerpot' },
  umbrella: { name: '小伞怪', points: 20, family: 'flight', behavior: 'glide', image: 'monster-umbrella' },
  bell: { name: '铃铛哨兵', points: 25, family: 'power', behavior: 'alarm', image: 'monster-bell' },
  ink: { name: '墨滴怪', points: 20, family: 'bubble', behavior: 'inkhop', image: 'monster-ink' },
  leafshield: { name: '叶盾怪', points: 25, family: 'nature', behavior: 'guard', image: 'monster-leafshield' },
  wool: { name: '毛线虫', points: 20, family: 'nature', behavior: 'crawl', image: 'monster-wool' },
  moth: { name: '灯笼蛾', points: 25, family: 'flight', behavior: 'orbit', image: 'monster-moth' },
  pillow: { name: '枕头守卫', points: 30, family: 'power', behavior: 'stomp', image: 'monster-pillow' },
  sandcastle: { name: '沙堡怪', points: 25, family: 'power', behavior: 'build', image: 'monster-sandcastle' },
  icicle: { name: '冰锥团', points: 25, family: 'frost', behavior: 'drop', image: 'monster-icicle' },
  burrow: { name: '地洞团', points: 20, family: 'nature', behavior: 'burrow', image: 'monster-burrow' },
  paint: { name: '彩笔桶', points: 30, family: 'bubble', behavior: 'summon', image: 'monster-paint' },
  candy: { name: '糖果团', points: 20, family: 'bubble', behavior: 'split', image: 'enemy-candy' },
  // 女儿新画的几何图形：每只小怪发出的弹丸就是它自己的图形（shot 字段），图形与笑脸来自 scripts/build-shape-enemy-art.mjs。
  round: { name: '圆圆怪', points: 20, family: 'bubble', behavior: 'bounce', image: 'monster-round', shot: 'shot-round' },
  oval: { name: '扁扁怪', points: 20, family: 'flight', behavior: 'roll', image: 'monster-oval', shot: 'shot-oval' },
  box: { name: '方方怪', points: 20, family: 'power', behavior: 'crawl', image: 'monster-box', shot: 'shot-box' },
  tri: { name: '尖尖怪', points: 25, family: 'flight', behavior: 'dart', image: 'monster-tri', shot: 'shot-tri' },
  heart: { name: '爱心怪', points: 20, family: 'nature', behavior: 'leap', image: 'monster-heart', shot: 'shot-heart' },
  cloud: { name: '云团怪', points: 20, family: 'frost', behavior: 'float', image: 'monster-cloud', shot: 'shot-cloud' },
  house: { name: '房子怪', points: 25, family: 'power', behavior: 'hop', image: 'monster-house', shot: 'shot-house' },
});
// 每个世界自己的怪物池。每行最后三种原先只在旧地图里出场，现在并进来，三十七种怪都能遇到（含几何小怪）。
export const EXPANDED_THEME_MONSTERS = Object.freeze({
  rainbow: ['jelly', 'leaf', 'mushroom', 'puff', 'flowerpot', 'umbrella', 'ink', 'wool', 'plane', 'balloon', 'dandelion', 'round', 'heart'],
  family: ['leaf', 'toy', 'puff', 'squirrel', 'bell', 'leafshield', 'pillow', 'paint', 'twins', 'plane', 'balloon', 'house', 'heart', 'box'],
  sweet: ['jelly', 'candy', 'mushroom', 'toy', 'pillow', 'ink', 'paint', 'umbrella', 'balloon', 'twins', 'octopus', 'heart', 'round'],
  beach: ['crab', 'fish', 'puff', 'jelly', 'sandcastle', 'umbrella', 'burrow', 'wool', 'octopus', 'plane', 'balloon', 'round', 'cloud'],
  meadow: ['leaf', 'squirrel', 'firefly', 'mushroom', 'flowerpot', 'leafshield', 'wool', 'burrow', 'dandelion', 'plane', 'twins', 'tri', 'cloud'],
  snow: ['snowball', 'snowflower', 'puff', 'toy', 'icicle', 'pillow', 'umbrella', 'bell', 'penguin', 'balloon', 'plane', 'cloud', 'box'],
  forest: ['mushroom', 'squirrel', 'firefly', 'leaf', 'moth', 'leafshield', 'flowerpot', 'burrow', 'dandelion', 'octopus', 'balloon', 'oval', 'house'],
  cartoon: ['toy', 'candy', 'fish', 'firefly', 'paint', 'bell', 'ink', 'moth', 'twins', 'plane', 'octopus', 'oval', 'tri', 'box'],
  desert: ['sandcastle', 'burrow', 'wool', 'moth', 'crab', 'dandelion', 'leafshield', 'jelly', 'puff', 'balloon', 'bell', 'tri', 'box'],
});
// 2026-12-11：基础武器只留三把（J/Q）；喷火、泡泡等特效打法迁到主动技能（K）。
// 游玩中三把都能随时切换，不必先捡到；捡到同种才叠发射数与伤害。
export const WEAPONS = Object.freeze({
  lightblade: { name:'近战光刀', shortName:'光刀', image:'weapon-lightblade', hint:'伤害 96，挥出大型刀光，每刀可砍碎一发敌方攻击', damage:96, interval:0.4, family:'power', isMelee:true },
  moonblade: { name: '圆月弯刀', shortName: '弯刀', image: 'weapon-moonblade', hint: '伤害 48，月牙自动追敌，命中或出屏后再发', damage:48, interval:0.4, family: 'flight' },
  boomerang: { name: '回旋星镖', shortName: '星镖', image: 'weapon-boomerang', hint: '伤害 34，旋转追敌，命中或出屏后再发', damage:34, interval:0.8, family: 'flight' },
});
export const BASIC_WEAPONS = Object.freeze(Object.keys(WEAPONS));
// 旧档武器 id → 主动技能；迁移时从武器库挪进 magic.equipped。
export const LEGACY_WEAPON_SKILLS = Object.freeze(['flame', 'bubble', 'blade', 'stars', 'seed', 'firefly']);
export const UPGRADES = Object.freeze({
  petal: { name: '花瓣护心', hint: '打败 12 只小怪，回血 10', image: 'upgrade-petal', family: 'nature', category: 'survival' },
  armor: { name: '叶片护甲', hint: '每片区域挡一次伤害，不能挡掉坑', image: 'monster-leafshield', family: 'nature', category: 'survival' },
  cotton: { name: '软软棉衣', hint: '受伤时不容易被撞飞', image: 'monster-wool', family: 'frost', category: 'survival' },
  safeLanding: { name: '安稳落脚', hint: '高处落地伤害减半，落地后短暂受到保护', image: 'lift-leaf', family: 'flight', category: 'survival' },
  courage: { name: '小小勇气', hint: '血量不超过 20% 时挡一次伤害，每小关一次', image: 'collectible-heart', family: 'power', category: 'survival' },
  wreath: { name: '守护花环', hint: '清空一片区域，获得一次护罩', image: 'flower', family: 'nature', category: 'survival' },
  recycle: { name: '彩笔回收', hint: '放弃本次奖励，可换 3 片彩笔碎片', image: 'upgrade-recycle', family: 'nature', category: 'resource' },
  duplicate: { name: '重复变宝', hint: '重复本领可回收为 5 片碎片', image: 'upgrade-recycle', family: 'bubble', category: 'resource' },
  pocket: { name: '补给口袋', hint: '通关时额外得到 2 片碎片', image: 'icecream', family: 'nature', category: 'resource' },
  thrift: { name: '节约巧手', hint: '休息点回血 25，只花 3 片碎片', image: 'upgrade-recycle', family: 'nature', category: 'resource' },
  snack: { name: '备用点心', hint: '满血时存一份点心，非致命受伤后回血 25', image: 'icecream', family: 'bubble', category: 'resource' },
  explorer: { name: '探路奖励', hint: '通关时，每条探索过的分路多得 1 片碎片，最多 3 片', image: 'collectible-star', family: 'flight', category: 'resource' },
  bind: { name: '泡泡束缚', hint: '每隔 5 秒，命中可困住小怪', image: 'magic-bubble', family: 'bubble', category: 'utility' },
  lure: { name: '花香诱饵', hint: '每隔 8 秒，攻击留下引开小怪的花', image: 'flower', family: 'nature', category: 'utility' },
  breeze: { name: '清风推开', hint: '受伤时推开附近小怪', image: 'collectible-rainbow', family: 'flight', category: 'utility' },
  cleanse: { name: '彩虹净化', hint: '每隔 8 秒，清掉身边最多 3 颗弹丸', image: 'collectible-rainbow', family: 'frost', category: 'utility' },
  guide: { name: '宝物指路', hint: '显示附近未找到的宝物方向', image: 'collectible-star', family: 'nature', category: 'utility' },
  feather: { name: '轻羽缓落', hint: '在空中按住跳跃，慢慢落下来', image: 'collectible-balloon', family: 'flight', category: 'utility' },
  double: { name: '双重发射', hint: '本轮多发一组，全部结束后再发', image: 'collectible-star', family: 'power' },
  split: { name: '星光分裂', hint: '命中时再散出小星星', image: 'collectible-star', family: 'bubble' },
  frost: { maxRank: 3, name: '冰霜', hint: '打中后，小怪慢下来', image: 'upgrade-frost', family: 'frost' },
  chain: { maxRank: 3, name: '连锁光点', hint: '光点跳向附近的小怪', image: 'upgrade-chain', family: 'nature' },
  area: { maxRank: 3, name: '范围加宽', hint: '攻击变大，更容易打中', image: 'magic-bubble', family: 'bubble' },
  rapid: { maxRank: 3, name: '轻快连发', hint: '弹道飞得更快，回气更短，本轮结束后再发', image: 'light-wave', family: 'power' },
  wide: { maxRank: 3, name: '宽宽光刃', hint: '光刃主动技更高，打到更多小怪', image: 'light-wave', family: 'power', skill: 'blade' },
  linger: { name: '泡泡滞留', hint: '泡泡主动技爆开后，还会闪两下', image: 'magic-bubble', family: 'bubble', skill: 'bubble' },
  fan: { maxRank: 3, name: '满天星雨', hint: '星雨主动技更多星星向上下散开', image: 'collectible-star', family: 'flight', skill: 'stars' },
  returnSplit: { name: '回程分裂', hint: '命中后，向后散出两颗星', image: 'upgrade-return-split', family: 'flight', weapon: 'boomerang' },
  bloom: { name: '再次开花', hint: '花种主动技命中后，再开一朵花', image: 'flower', family: 'nature', skill: 'seed' },
  seek: { name: '萤火接力', hint: '萤火主动技多一只萤光，一起追小怪', image: 'weapon-firefly', family: 'nature', skill: 'firefly' },
  magnet: { maxRank: 3, name: '宝物磁吸', hint: '附近宝物，自动飞过来', image: 'upgrade-magnet', family: 'nature' },
  shield: { maxRank: 3, name: '轻碰护罩', hint: '碰到小怪后，保护更久', image: 'magic-bubble', family: 'frost' },
  air: { maxRank: 3, name: '轻盈转向', hint: '在空中轻松飞远一点', image: 'collectible-balloon', family: 'flight' },
  landing: { name: '落地光环', hint: '跳下来时，光环打退小怪', image: 'collectible-rainbow', family: 'power' },
  companion: { maxRank: 3, name: '同行萤火', hint: '小萤光强化下一轮武器的首发，等级越高越快准备好', image: 'weapon-firefly', family: 'nature' },
  haste: { maxRank: 3, name: '轻快脚步', hint: '打败小怪后，跑快一小会儿', image: 'collectible-star', family: 'power' },
});
export const FAMILY_LABELS = { power: '光刃强化', bubble: '泡泡强化', flight: '星雨强化', frost: '冰霜强化', nature: '花种强化' };

export const CATEGORY_LABELS = { attack: '攻击', survival: '生存', resource: '资源', utility: '探索' };
export const TIMED_ITEMS = Object.freeze({
  hotAirBalloon: { name: '热气球', hint: '上下左右飞，松开就悬停', image: 'hot-air-balloon', duration: 15, powers: { balloonFlight: 1 }, family: 'flight', category: 'utility' },
  rainbowBoost: { name: '彩虹祝福', hint: '所有武器双重发射，持续 60 秒', image: 'collectible-rainbow', duration: 60, powers: { double: 1 }, family: 'power', category: 'attack' },
  frostTreat: { name: '冰霜点心', hint: '所有武器附带冰霜，持续 90 秒', image: 'upgrade-frost', duration: 90, powers: { frost: 2 }, family: 'frost', category: 'attack' },
  quickTreat: { name: '轻快点心', hint: '所有武器加快发射，持续 90 秒', image: 'icecream', duration: 90, powers: { rapid: 2 }, family: 'flight', category: 'attack' },
});
export function upgradeCategory(id) { return UPGRADES[id]?.category || ({ shield: 'survival', magnet: 'resource', air: 'utility', haste: 'utility' }[id]) || 'attack'; }
