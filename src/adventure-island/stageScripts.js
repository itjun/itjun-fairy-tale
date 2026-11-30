// 32 段地貌脚本：每 4 段依次相接成一座岛的整条大关（8 座岛）。每段按顺序拼接段落；
// 不够目标长度时，buildStage 用本段地貌段落与通用歇脚段交替补足，保证逐段加长。
// 含 bonus 的地貌段藏着通往云端奖励关的隐藏蛋。

export const STAGE_SCRIPTS = [
  // ---- 1 区 · 椰风海滩
  ['warmup', 'rocks', 'coconut', 'bridge', 'dunes', 'spring', 'raft', 'gauntlet', 'bonus', 'fishTrench', 'coconut', 'steps', 'raft', 'dunes'],
  ['warmup', 'fallRocks', 'steps', 'batCave', 'drips', 'twoLevelCave', 'rocks', 'crumbleCave', 'gauntlet', 'fallRocks', 'bridge', 'drips'],
  ['warmup', 'cliffSteps', 'cloudStairs', 'rocks', 'doubleRoute', 'spring', 'liftClouds', 'bonus', 'gauntlet', 'cloudStairs', 'cliffSteps', 'bridge', 'liftClouds'],
  ['warmup', 'campfires', 'totemPillars', 'rocks', 'boulderSlope', 'steps', 'crumbleTotem', 'gauntlet', 'campfires', 'totemPillars', 'boulderSlope'],
  // ---- 2 区 · 珊瑚栈桥
  ['warmup', 'mistSteps', 'waterfallStones', 'rocks', 'lilyPond', 'spring', 'riverRaft', 'bonus', 'gauntlet', 'waterfallStones', 'lilyPond', 'steps', 'mistSteps'],
  ['warmup', 'spiderGrove', 'hollowSteps', 'canopy', 'rocks', 'logLifts', 'gauntlet', 'spiderGrove', 'bridge', 'canopy', 'logLifts', 'hollowSteps'],
  ['warmup', 'doubleRoute', 'liftClouds', 'cliffSteps', 'rocks', 'cloudStairs', 'bonus', 'spring', 'gauntlet', 'doubleRoute', 'cloudStairs', 'bridge', 'cliffSteps'],
  ['warmup', 'boulderSlope', 'crumbleTotem', 'campfires', 'steps', 'totemPillars', 'gauntlet', 'boulderSlope', 'rocks', 'crumbleTotem', 'campfires', 'totemPillars'],
  // ---- 3 区 · 水晶洞窟（2 钟乳洞窟 → 1 椰林丛林 → 7 极光冰原 → 8 火山要塞）
  ['warmup', 'twoLevelCave', 'drips', 'crumbleCave', 'batCave', 'bonus', 'fallRocks', 'gauntlet', 'twoLevelCave', 'steps', 'crumbleCave', 'drips', 'fallRocks'],
  ['warmup', 'dunes', 'raft', 'coconut', 'fishTrench', 'bonus', 'gauntlet', 'spring', 'raft', 'rocks', 'coconut', 'fishTrench', 'dunes', 'bridge'],
  ['warmup', 'icicles', 'iceSlide', 'snowHill', 'rocks', 'crackedIce', 'gauntlet', 'steps', 'icicles', 'crackedIce', 'bridge', 'iceSlide', 'snowHill'],
  ['warmup', 'flameJets', 'skullHall', 'lavaLifts', 'rocks', 'collapseBridge', 'gauntlet', 'flameJets', 'steps', 'lavaLifts', 'skullHall', 'collapseBridge'],
  // ---- 4 区 · 极光冰崖（7 极光冰原 → 5 翡翠飞瀑 → 6 星夜密林 → 4 夕阳图腾）
  ['warmup', 'snowHill', 'crackedIce', 'icicles', 'iceSlide', 'gauntlet', 'steps', 'crackedIce', 'bonus', 'snowHill', 'rocks', 'icicles', 'iceSlide', 'crackedIce'],
  ['warmup', 'lilyPond', 'riverRaft', 'mistSteps', 'waterfallStones', 'bonus', 'gauntlet', 'spring', 'lilyPond', 'rocks', 'riverRaft', 'waterfallStones', 'bridge', 'mistSteps'],
  ['warmup', 'canopy', 'logLifts', 'spiderGrove', 'hollowSteps', 'gauntlet', 'bonus', 'bridge', 'logLifts', 'canopy', 'rocks', 'spiderGrove', 'hollowSteps', 'logLifts'],
  ['warmup', 'totemPillars', 'campfires', 'boulderSlope', 'crumbleTotem', 'gauntlet', 'steps', 'totemPillars', 'rocks', 'boulderSlope', 'campfires', 'crumbleTotem', 'bridge'],
  // ---- 5 区 · 火山峡谷（8 火山要塞 → 3 碧海云崖 → 2 钟乳洞窟 → 6 星夜密林）
  ['warmup', 'skullHall', 'lavaLifts', 'flameJets', 'collapseBridge', 'gauntlet', 'steps', 'skullHall', 'rocks', 'flameJets', 'lavaLifts', 'collapseBridge', 'bridge', 'flameJets'],
  ['warmup', 'cloudStairs', 'doubleRoute', 'liftClouds', 'cliffSteps', 'bonus', 'gauntlet', 'cloudStairs', 'spring', 'liftClouds', 'rocks', 'doubleRoute', 'bridge', 'cliffSteps', 'cloudStairs'],
  ['warmup', 'batCave', 'fallRocks', 'twoLevelCave', 'drips', 'gauntlet', 'crumbleCave', 'steps', 'bonus', 'batCave', 'fallRocks', 'rocks', 'twoLevelCave', 'drips', 'crumbleCave'],
  ['warmup', 'hollowSteps', 'spiderGrove', 'logLifts', 'canopy', 'gauntlet', 'bridge', 'spiderGrove', 'bonus', 'logLifts', 'rocks', 'canopy', 'hollowSteps', 'spiderGrove', 'logLifts'],
  // ---- 6 区 · 彩虹云海（3 碧海云崖 → 1 椰林丛林 → 5 翡翠飞瀑 → 4 夕阳图腾）
  ['warmup', 'cloudStairs', 'liftClouds', 'doubleRoute', 'cliffSteps', 'bonus', 'gauntlet', 'spring', 'cloudStairs', 'rocks', 'liftClouds', 'bridge', 'doubleRoute', 'cliffSteps', 'cloudStairs'],
  ['warmup', 'coconut', 'fishTrench', 'raft', 'dunes', 'bonus', 'gauntlet', 'bridge', 'coconut', 'raft', 'spring', 'fishTrench', 'rocks', 'dunes', 'raft', 'coconut'],
  ['warmup', 'waterfallStones', 'lilyPond', 'mistSteps', 'riverRaft', 'gauntlet', 'spring', 'waterfallStones', 'bonus', 'lilyPond', 'rocks', 'riverRaft', 'bridge', 'mistSteps', 'waterfallStones', 'lilyPond'],
  ['warmup', 'crumbleTotem', 'boulderSlope', 'totemPillars', 'campfires', 'gauntlet', 'steps', 'boulderSlope', 'rocks', 'totemPillars', 'crumbleTotem', 'campfires', 'bridge', 'boulderSlope', 'totemPillars'],
  // ---- 7 区 · 暗夜遗迹（6 星夜密林 → 2 钟乳洞窟 → 3 碧海云崖 → 8 火山要塞）
  ['warmup', 'logLifts', 'canopy', 'spiderGrove', 'hollowSteps', 'gauntlet', 'bonus', 'logLifts', 'bridge', 'canopy', 'rocks', 'spiderGrove', 'steps', 'logLifts', 'hollowSteps', 'canopy'],
  ['warmup', 'drips', 'crumbleCave', 'fallRocks', 'batCave', 'twoLevelCave', 'gauntlet', 'bonus', 'drips', 'steps', 'fallRocks', 'crumbleCave', 'rocks', 'batCave', 'twoLevelCave', 'fallRocks', 'drips'],
  ['warmup', 'liftClouds', 'cliffSteps', 'cloudStairs', 'doubleRoute', 'gauntlet', 'bonus', 'spring', 'liftClouds', 'bridge', 'cloudStairs', 'rocks', 'cliffSteps', 'doubleRoute', 'liftClouds', 'cloudStairs'],
  ['warmup', 'lavaLifts', 'collapseBridge', 'flameJets', 'skullHall', 'gauntlet', 'steps', 'lavaLifts', 'rocks', 'collapseBridge', 'flameJets', 'bridge', 'skullHall', 'lavaLifts', 'flameJets', 'collapseBridge'],
  // ---- 8 区 · 魔王赤岛（4 夕阳图腾 → 7 极光冰原 → 5 翡翠飞瀑 → 8 火山要塞）
  ['warmup', 'totemPillars', 'campfires', 'boulderSlope', 'crumbleTotem', 'gauntlet', 'bonus', 'totemPillars', 'steps', 'boulderSlope', 'rocks', 'campfires', 'bridge', 'crumbleTotem', 'totemPillars', 'boulderSlope', 'campfires'],
  ['warmup', 'crackedIce', 'snowHill', 'iceSlide', 'icicles', 'gauntlet', 'bonus', 'crackedIce', 'steps', 'snowHill', 'rocks', 'icicles', 'bridge', 'iceSlide', 'crackedIce', 'snowHill', 'icicles'],
  ['warmup', 'riverRaft', 'mistSteps', 'lilyPond', 'waterfallStones', 'gauntlet', 'bonus', 'spring', 'riverRaft', 'lilyPond', 'rocks', 'waterfallStones', 'bridge', 'mistSteps', 'riverRaft', 'lilyPond', 'waterfallStones'],
  ['warmup', 'flameJets', 'lavaLifts', 'skullHall', 'collapseBridge', 'gauntlet', 'steps', 'flameJets', 'rocks', 'lavaLifts', 'skullHall', 'bridge', 'collapseBridge', 'flameJets', 'lavaLifts', 'skullHall', 'collapseBridge'],
];

// 第 1 关约 6400 逻辑像素（约 1.5 分钟），之后每关加长 210 像素，8-4 约 12900 像素（约 3 分钟）
export function targetLength(stageIndex) {
  return 6400 + stageIndex * 210;
}
