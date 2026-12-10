import { LAYER, layerHeight } from './room-terrain.js';

// 箱庭区域与层（地图第 15 版的地基）。
// 区域 = 若干连续房间组成的一整个箱庭单元；层 = 区域内的一个高度层。
// 方案丙：区域之间单向推进，区域内层与层之间可以回环。
// 这一层只负责"地图怎么分层、怎么查"：区域怎么切、层怎么算、怎么反查。
// 真正的纵向地形（螺旋、竖井、交叉桥）和层间连通点在后面的阶段接上。

export const REGION_RULES = Object.freeze({ min: 4, max: 6, maxLayers: 4 });

const round2 = value => Math.round(value * 100) / 100;

// 一个世界分成几个区域：约每 2~3 间房一个区域，最少 1 个、最多 6 个。
export function regionCountFor(roomCount) {
  if (roomCount <= 0) return 0;
  return Math.max(1, Math.min(REGION_RULES.max, Math.ceil(roomCount / 2.4)));
}

// 连续分组：前面的组先多拿几间房，最后一组收尾。
function splitRooms(roomIds, count) {
  const groups = [];
  const base = Math.floor(roomIds.length / count), extra = roomIds.length % count;
  let index = 0;
  for (let i = 0; i < count; i++) {
    const size = base + (i < extra ? 1 : 0);
    groups.push(roomIds.slice(index, index + size));
    index += size;
  }
  return groups.filter(group => group.length);
}

// 区域内的高度带：高度差不到一层的算同一带。
function heightBands(platforms, height) {
  const levels = [...new Set(platforms.map(platform => round2(platform.baseY ?? platform.y)))].sort((a, b) => a - b);
  const bands = [];
  for (const level of levels) {
    const last = bands.at(-1);
    if (last && level - last.top <= height * 0.75) { last.top = Math.max(last.top, level); last.levels.push(level); }
    else bands.push({ bottom: level, top: level, levels: [level] });
  }
  return bands;
}

// 带太多时把相邻最近的两带并成一层，层数不超过 4 层（方案丙的层数上限）。
function mergeBands(bands, maxLayers) {
  const merged = bands.map((band, index) => ({ ...band, members: [index] }));
  while (merged.length > maxLayers) {
    let at = 1, gap = Infinity;
    for (let i = 1; i < merged.length; i++) {
      const distance = merged[i].bottom - merged[i - 1].top;
      if (distance < gap) { gap = distance; at = i; }
    }
    const lower = merged[at - 1], upper = merged[at];
    lower.top = Math.max(lower.top, upper.top);
    lower.levels.push(...upper.levels);
    lower.members.push(...upper.members);
    merged.splice(at, 1);
  }
  return merged;
}

// 给整个世界切区域、算层，并把区域与层标到每块台和每间房上。
export function assignRegions(world) {
  const rooms = world.rooms || [];
  const regions = [];
  if (!rooms.length) { world.regions = regions; return regions; }
  const height = layerHeight(world);
  const groups = splitRooms(rooms.map(room => room.id), regionCountFor(rooms.length));
  groups.forEach((roomIds, index) => {
    const regionRooms = roomIds.map(id => world.rooms[id]);
    const platforms = regionRooms.flatMap(room => (room.platformIds || []).map(id => world.platforms[id])).filter(Boolean);
    const bands = heightBands(platforms, height);
    const layers = mergeBands(bands, REGION_RULES.maxLayers);
    const layerOfBand = new Map();
    layers.forEach((layer, layerId) => layer.members.forEach(member => layerOfBand.set(member, layerId)));
    const region = {
      id: index, axis: '+x', roomIds: [...roomIds],
      platformIds: platforms.map(platform => platform.id),
      left: platforms.length ? Math.min(...platforms.map(platform => platform.x - platform.width / 2)) : 0,
      right: platforms.length ? Math.max(...platforms.map(platform => platform.x + platform.width / 2)) : 0,
      bottom: platforms.length ? Math.min(...platforms.map(platform => platform.baseY ?? platform.y)) : 0,
      top: platforms.length ? Math.max(...platforms.map(platform => platform.y)) : 0,
      bandCount: bands.length,
      layers: layers.map((layer, layerId) => ({ id: layerId, y: layer.bottom, top: layer.top, platformIds: [] })),
      entry: null, exit: null,
      layerLinks: [], shortcuts: [], crossRegionShortcuts: [],
    };
    for (const platform of platforms) {
      const level = round2(platform.baseY ?? platform.y);
      const band = bands.findIndex(item => level >= item.bottom - 1e-6 && level <= item.top + 1e-6);
      const layerId = band >= 0 ? (layerOfBand.get(band) ?? 0) : 0;
      platform.regionId = region.id;
      platform.layerId = layerId;
      region.layers[layerId]?.platformIds.push(platform.id);
    }
    for (const room of regionRooms) room.regionId = region.id;
    const first = world.rooms[roomIds[0]], last = world.rooms[roomIds.at(-1)];
    const entry = first.startId === undefined ? null : world.platforms[first.startId];
    const exit = last.exitId === undefined ? null : world.platforms[last.exitId];
    region.entry = entry ? { platformId: entry.id, x: entry.x, y: entry.y } : null;
    region.exit = exit ? { platformId: exit.id, x: exit.x, y: exit.y } : null;
    regions.push(region);
  });
  world.regions = regions;
  return regions;
}

// 某间房在哪个区域。
export function regionOfRoom(world, roomId) {
  const room = world.rooms?.[roomId];
  if (!room || room.regionId === undefined) return null;
  return world.regions?.[room.regionId] || null;
}

// 某个横坐标在哪个区域；落在两区之间就取最近的一个。
export function regionAt(world, x) {
  const regions = world.regions || [];
  const hit = regions.find(region => x >= region.left && x <= region.right);
  if (hit) return hit;
  let best = null;
  for (const region of regions) {
    const distance = Math.min(Math.abs(x - region.left), Math.abs(x - region.right));
    if (!best || distance < best.distance) best = { region, distance };
  }
  return best?.region || null;
}

// 某块台在哪一层。
export function layerOf(world, platformId) {
  const platform = world.platforms?.[platformId];
  if (!platform || platform.regionId === undefined) return null;
  return world.regions?.[platform.regionId]?.layers?.[platform.layerId] || null;
}

// 某个区域某一层的所有落脚面。
export function platformsInLayer(world, regionId, layerId) {
  const region = world.regions?.[regionId];
  if (!region) return [];
  const ids = new Set(region.layers?.[layerId]?.platformIds || []);
  return world.platforms.filter(platform => ids.has(platform.id));
}

// 现在走到哪个区域的哪一层。
export function regionProgress(world, state) {
  const room = world.rooms?.[state?.roomId];
  const region = room?.regionId === undefined ? null : world.regions?.[room.regionId] || null;
  const revival = state?.revival?.platformId === undefined ? null : world.platforms[state.revival.platformId];
  return {
    regionId: region?.id ?? 0,
    layerId: revival?.layerId ?? 0,
    roomId: state?.roomId ?? 0,
    axisProgress: region ? (state?.roomId ?? 0) - (region.roomIds[0] ?? 0) : 0,
  };
}

// 结构自检：区域在地图上从左到右排列、互不重叠——单向推进的地理基础。
export function isRegionLayoutForward(world) {
  const regions = world.regions || [];
  for (let i = 1; i < regions.length; i++) {
    if (regions[i].left <= regions[i - 1].left) return false;
    if (regions[i].left < regions[i - 1].right) return false;
  }
  return true;
}
