export const RARITIES = Object.freeze({
  common: {name:'普通',color:'#8e8986',rank:0}, rare: {name:'稀有',color:'#3b87bf',rank:1},
  epic: {name:'史诗',color:'#9363b4',rank:2}, legendary: {name:'传奇',color:'#c47a1c',rank:3},
});
// 第 9 版按门出卡的奖励档位。品质高一档多送几片碎片，传奇另有各自的传奇效果。
export const ROOM_TIERS = Object.freeze(['door-weapon', 'door-upgrade', 'door-spell', 'elite', 'boss']);
// 2026-12-11：奖励与收益取偏高值，碎片整体按原规格翻一倍。
export const RARITY_FRAGMENTS = Object.freeze({ common: 1, rare: 3, epic: 6, legendary: 10 });
// 充能大招：打中怪攒能量，按 K 放持续效果。
export const SPELLS = Object.freeze({
  fire: {name:'暖阳火环',image:'flame-stream',family:'power',mode:'charge',charge:18,duration:4,damage:32,hint:'打中怪攒能量，火环跟随 4 秒，挡一次伤害'},
  snow: {name:'雪花风暴',image:'collectible-snowflake',family:'frost',mode:'charge',charge:22,duration:3,damage:44,hint:'打中怪攒能量，两道雪幕冻结小怪、减缓首领'},
  thunder: {name:'彩虹雷链',image:'upgrade-chain',family:'flight',mode:'charge',charge:20,duration:1.4,damage:52,hint:'打中怪攒能量，雷光在附近敌人间跳跃'},
  rain: {name:'星云甘霖',image:'platform-cloud',family:'nature',mode:'charge',charge:26,duration:4,damage:28,hint:'打中怪攒能量，雨幕清普通敌弹，回血 10'},
});
// 冷却型主动技：从旧武器迁出并加强，按 K 放一波，不占武器栏。
export const BURST_SKILLS = Object.freeze({
  flame: { name:'彩笔喷火', shortName:'喷火', image:'weapon-flame', family:'power', mode:'cooldown', cooldown:6, damage:36, shots:5, hint:'冷却 6 秒，一次喷出 5 团火，自动追着小怪飞', kind:'flame' },
  bubble: { name:'爆炸泡泡', shortName:'泡泡', image:'magic-bubble', family:'bubble', mode:'cooldown', cooldown:7, damage:100, shots:1, hint:'冷却 7 秒，扔出后大范围爆开', kind:'bubble' },
  blade: { name:'贯穿光刃', shortName:'光刃', image:'light-wave', family:'power', mode:'cooldown', cooldown:4.5, damage:54, shots:1, hint:'冷却 4.5 秒，一次宽幅光刃贯穿平台', kind:'blade' },
  stars: { name:'星雨齐放', shortName:'星雨', image:'collectible-star', family:'flight', mode:'cooldown', cooldown:5, damage:52, shots:5, hint:'冷却 5 秒，短时扇形多星齐射', kind:'stars' },
  seed: { name:'花种爆开', shortName:'花种', image:'weapon-seed', family:'nature', mode:'cooldown', cooldown:7, damage:120, shots:1, hint:'冷却 7 秒，花种穿过平台后大开花', kind:'seed' },
  firefly: { name:'萤火群追', shortName:'萤火', image:'weapon-firefly', family:'nature', mode:'cooldown', cooldown:5.5, damage:40, shots:3, hint:'冷却 5.5 秒，多只萤火一起追敌', kind:'firefly' },
});
export function activeSkill(id) { return BURST_SKILLS[id] || SPELLS[id]; }
export function isBurstSkill(id) { return Object.hasOwn(BURST_SKILLS, id); }
export function isChargeSpell(id) { return Object.hasOwn(SPELLS, id); }
export const LEGENDARY_EFFECTS = Object.freeze({
  lightblade:'明亮刀锋：身前挥斩范围延长，仍是近身攻击',
  blade:'前后光刃：追加一把较弱的后向光刃', bubble:'花漾泡泡：爆开后留下减速花田',
  moonblade:'月牙接力：首次命中分出一把小月牙寻找其他敌人', stars:'繁星齐放：每四轮追加一组扇形星弹',
  flame:'小龙同行：喷火时小龙短暂加入攻击', boomerang:'回旋余辉：命中后向后散出两颗星弹',
  seed:'花开两次：命中后再开一朵花', firefly:'萤光接力：额外一只萤火帮忙追敌',
  fire:'花环守护：火环挡伤后散出花瓣反击', snow:'雪落回响：结束时追加冰晶伤害，不再次冻结',
  thunder:'彩虹回声：结束时回击第一个仍存活的目标', rain:'雨后彩虹：雨停后获得一次护罩',
});
