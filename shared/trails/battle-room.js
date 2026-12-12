// 房间内容补齐用的小工具：奖励门牌轮换、主题机关，以及小店房和宝箱房的搭法。
// 这些房间是分岔路线风格（野外关、故事关），平台是手工摆的，所以机关和选卡
// 要自己挑安全的位置，不能直接套用旧版选门闯房间的生成器。

// 每章的选卡门牌：发射叠加／本领／主动技三种轮着来。
// 「weapon」门不再解锁新武器（三把随时可切），奖励的是同种多一发。
export const BATTLE_REWARDS = Object.freeze(['weapon', 'upgrade', 'spell']);
export function battleReward(index) { return BATTLE_REWARDS[index % BATTLE_REWARDS.length]; }

// 战斗房、精英房、小店房、宝箱房各发什么。战斗房按次序轮换门牌，
// 精英房发主动技，宝箱房在门口留一袋碎片，小店房没有门牌。
export function roomReward(kind, battleIndex) {
  if (kind === 'battle') return battleReward(battleIndex);
  if (kind === 'elite') return 'spell';
  if (kind === 'puzzle') return 'fragments';
  return null;
}

// 小店的四个摊位：回血、随机本领、重抽券、升一档。
export const SHOP_STALLS = Object.freeze(['heal', 'skill', 'reroll', 'tierUp']);

// 房间里放几处机关：每个世界用自己的主题机关，只放在站得住、躲得开的台面上。
export function roomTraps(world, room, builder, count) {
  const held = new Set([room.startId, room.exitId]);
  for (const stop of room.stops || []) held.add(stop.platformId);
  for (const station of room.stations || []) held.add(station.platformId);
  const isBusy = platform => world.springs.some(item => item.platformId === platform.id)
    || world.switches.some(item => item.platformId === platform.id)
    || world.hazards.some(hazard => hazard.platformId === platform.id);
  const candidates = (room.path || []).map(id => world.platforms[id]).filter(platform => platform && !held.has(platform.id)
    && !platform.isMoving && !platform.isCrumbling && platform.isEnabled !== false && !platform.fieldGate && !platform.needsMark
    && !platform.slope && !platform.isSeesaw && !platform.conveyor && platform.width >= 6.5 && !isBusy(platform));
  let placed = 0, wantBlock = builder.random() < .5;
  for (const platform of candidates) {
    if (placed >= count) break;
    if (world.hazards.some(hazard => Math.hypot(hazard.x - platform.x, hazard.y - platform.y) < 9)) continue;
    // 窄台放不下不动的障碍，就换成有节拍的陷阱，跳过去就行。
    const isBlock = wantBlock && platform.width >= 8.5;
    if (isBlock) builder.block(platform); else builder.trap(platform);
    placed++;
    wantBlock = !wantBlock;
  }
  return placed;
}

// 战斗房里的怪：按世界的怪池轮着挑，两波各一只不同的行为。
export function battleKinds(theme, count, random) {
  const pool = [...theme.monsters];
  const kinds = [];
  while (kinds.length < count && pool.length) {
    kinds.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return kinds;
}

// 小店房：进门先上两级台阶，再走到台面前。台面上摆四个摊位，站到摊位前按上就能买。
// add(x, y, width, extra) 是这一间房自己的放台子方式，坐标是房内局部坐标。
export function buildShopRoom(room, add, { x = 10, y = 0, width = 22 } = {}) {
  const step = add(x, y + 2.4, 6);
  const ledge = add(x + 6.5, y + 4.8, 6);
  const floor = add(x + 20, y + 2.4, width);
  const exit = add(x + 37, y, 13);
  room.floorId = floor.id;
  room.stalls = SHOP_STALLS.map((id, index) => ({ id, platformId: floor.id, offsetX: -8 + index * 5.3 }));
  return { step, ledge, floor, exit };
}

// 宝箱房：没有怪，翻牌配对。台面上六张牌，跳起来用头顶牌面，配成三对就开箱。
export function buildChestRoom(room, add, random, { x = 10, y = 0, width = 22 } = {}) {
  const step = add(x, y + 2.4, 6);
  const ledge = add(x + 6.5, y + 4.8, 6);
  const floor = add(x + 20, y + 2.4, width);
  const exit = add(x + 37, y, 13);
  room.floorId = floor.id;
  const faces = [0, 0, 1, 1, 2, 2];
  for (let i = faces.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = faces[i]; faces[i] = faces[j]; faces[j] = swap;
  }
  room.puzzle = { kind: 'cards', cards: faces.map((face, index) => ({ platformId: floor.id, offsetX: -7.5 + index * 3, height: 2.8, face })) };
  return { step, ledge, floor, exit };
}
