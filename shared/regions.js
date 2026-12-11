import { LAYER, MIN_GAP, layerHeight } from './room-terrain.js';

// 箱庭区域与层（地图第 15 版的地基）。
// 区域 = 若干连续房间组成的一整个箱庭单元；层 = 区域内的一个高度层。
// 方案丙：区域之间单向推进，区域内层与层之间可以回环。
// 世界按区域一层层叠上去：每两间房算一个区域，一个区域比上一个区域高一层楼，
// 整张图于是从"一条平走廊"变成"一层层叠起来的箱庭"。

export const REGION_RULES = Object.freeze({ min: 4, max: 6, maxLayers: 4 });
// 每个区域几间房。两间房一个区域，区域边界好数，生成的时候就知道该抬多高。
export const REGION_ROOMS = 3;
// 区域之间的高差。比一次二段跳（两跳加起来约 6.9）还高一点，回不到上一层。
export const REGION_STEP = 7.5;

const round2 = value => Math.round(value * 100) / 100;

// 一个世界分成几个区域。
export function regionCountFor(roomCount) {
  if (roomCount <= 0) return 0;
  return Math.max(1, Math.min(REGION_RULES.max, Math.ceil(roomCount / REGION_ROOMS)));
}

// 第几间房属于第几个区域。生成房间时按这个数决定抬多高。
export function regionIndexOfRoom(roomIndex) {
  return Math.min(Math.floor(roomIndex / REGION_ROOMS), REGION_RULES.max - 1);
}

// 连续分组：每 REGION_ROOMS 间房一个区域，房间多了就把多出来的并进最后一个区域。
function splitRooms(roomIds) {
  const groups = [];
  for (let index = 0; index < roomIds.length; index += REGION_ROOMS) groups.push(roomIds.slice(index, index + REGION_ROOMS));
  while (groups.length > REGION_RULES.max) {
    const tail = groups.pop();
    groups[groups.length - 1] = groups[groups.length - 1].concat(tail);
  }
  return groups;
}

// 区域内的高度带：高度差不到一层的算同一带。
function heightBands(platforms, height) {
  const levels = [...new Set(platforms.map(platform => round2(platform.baseY ?? platform.y)))].sort((a, b) => a - b);
  const bands = [];
  for (const level of levels) {
    const last = bands.at(-1);
    // 按带底算：一层楼高之内的高度算同一层，链式往上吞会把整段地形并成一层。
    if (last && level - last.bottom <= height * 0.75) { last.top = Math.max(last.top, level); last.levels.push(level); }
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
  const groups = splitRooms(rooms.map(room => room.id));
  groups.forEach((roomIds, index) => {
    const regionRooms = roomIds.map(id => world.rooms[id]);
    const platforms = regionRooms.flatMap(room => (room.platformIds || []).map(id => world.platforms[id])).filter(Boolean);
    const bands = heightBands(platforms, height);
    const layers = mergeBands(bands, REGION_RULES.maxLayers);
    const layerOfBand = new Map();
    layers.forEach((layer, layerId) => layer.members.forEach(member => layerOfBand.set(member, layerId)));
    const region = {
      id: index, axis: '+x', floor: regionRooms[0]?.yOffset ?? 0, roomIds: [...roomIds],
      platformIds: platforms.map(platform => platform.id),
      left: platforms.length ? Math.min(...platforms.map(platform => platform.x - platform.width / 2)) : 0,
      right: platforms.length ? Math.max(...platforms.map(platform => platform.x + platform.width / 2)) : 0,
      bottom: platforms.length ? Math.min(...platforms.map(platform => platform.baseY ?? platform.y)) : 0,
      top: platforms.length ? Math.max(...platforms.map(platform => platform.y)) : 0,
      bandCount: bands.length,
      layers: layers.map((layer, layerId) => ({ id: layerId, y: layer.bottom, top: layer.top, platformIds: [] })),
      entry: null, exit: null, seam: null,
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
    // 区域之间的单向界面：上一层区域的出口，和这一层区域的入口。
    const previous = regions[index - 1];
    if (previous) region.seam = { fromRegionId: previous.id, fromRoomId: previous.exit?.platformId ?? null, toRoomId: first.id, step: REGION_STEP };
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

// 上层回廊的一块台：房间里的落脚面，不进主路。
function appendGallery(world, room, x, y, width, skin) {
  const depth = room.depth ?? room.id;
  const platform = { id: world.platforms.length, x, y, width, isOneWay: true, zone: depth, progress: depth, skin: skin || 'bank', roomId: room.id, isGallery: true };
  world.platforms.push(platform);
  room.platformIds.push(platform.id);
  const zone = world.zones?.[depth];
  // 有些世界把房间的数组直接交给区域索引，同一个数组不能推两遍。
  if (zone && zone.platformIds !== room.platformIds) zone.platformIds.push(platform.id);
  room.top = Math.max(room.top ?? y, y);
  return platform;
}

// 每个房间加一层上层回廊：低层是主路，高层是回廊，层与层之间可以来回走（方案丙）。
// 只在四周空着的落脚面上加，不挡原来的台阶，也不压在别的台上面。
export function addUpperGalleries(world, options = {}) {
  const lift = options.lift ?? LAYER;
  const spacing = options.spacing ?? 12;
  const maxLedges = options.maxLedges ?? 6;
  for (const room of world.rooms || []) {
    if (room.kind === 'boss') continue;
    const platforms = (room.platformIds || []).map(id => world.platforms[id]).filter(Boolean);
    let lastX = -Infinity, added = 0;
    for (const platform of platforms) {
      if (added >= maxLedges) break;
      if (platform.isMoving || platform.isCrumbling || platform.slope || platform.isSeesaw) continue;
      if (platform.width < 6) continue;
      if (platform.id === room.startId || platform.id === room.exitId) continue;
      if (platform.x - lastX < spacing) continue;
      const width = Math.min(5, platform.width - 1);
      const targetY = platform.y + lift;
      // 头顶要留出两层的空间：上面有台阶、有岔路就不加，免得把原来的跳法堵住。
      const clash = platforms.some(other => other !== platform
        && Math.abs(other.x - platform.x) < (other.width + width) / 2 + MIN_GAP
        && other.y > platform.y + 0.6 && other.y <= platform.y + LAYER * 1.9);
      if (clash) continue;
      appendGallery(world, room, platform.x, targetY, width, platform.skin);
      lastX = platform.x;
      added++;
    }
  }
  const top = Math.max(...(world.rooms || []).map(room => room.top ?? -Infinity));
  if (Number.isFinite(top)) world.maxY = Math.max(world.maxY ?? -Infinity, top + 7);
  return world;
}



// 层间连通与捷径：靠几何关系算出来，不改地形。
// 层间连通 = 不同层的两块台横向够近、竖直差在一两层之内，跳得过去。
// 捷径 = 一条支线的两头都落在主路上，中间那一大段可以跳过——这就是箱庭里的"回头捷径"。
export function computeRegionLinks(world, options = {}) {
  const reach = options.reach ?? 3.4;
  const rise = options.rise ?? LAYER * 1.7;
  for (const region of world.regions || []) {
    const platforms = region.platformIds.map(id => world.platforms[id]).filter(Boolean);
    const links = [];
    for (const from of platforms) {
      for (const to of platforms) {
        if (from === to || from.layerId === to.layerId) continue;
        if (from.isMoving || to.isMoving) continue;
        const gap = Math.abs(from.x - to.x) - (from.width + to.width) / 2;
        const up = to.y - from.y;
        if (gap > reach || up <= 0.3 || up > rise) continue;
        links.push({ from: from.id, to: to.id, fromLayer: from.layerId, toLayer: to.layerId, gap: Math.round(gap * 100) / 100 });
      }
    }
    links.sort((a, b) => a.gap - b.gap);
    region.layerLinks = links;
    region.shortcuts = findShortcuts(world, region, options);
  }
  return world;
}

// 捷径 = 从主路出发、只走支路、绕回另一处主路，而且两头隔得够远：走它能省下一大段。
function findShortcuts(world, region, options = {}) {
  const minGap = options.minGap ?? 12;
  const shortcuts = [];
  for (const roomId of region.roomIds) {
    const room = world.rooms[roomId];
    const platforms = (room.platformIds || []).map(id => world.platforms[id]).filter(Boolean)
      .filter(platform => !platform.isMoving && !platform.isCrumbling && !platform.slope);
    const trail = platforms.filter(platform => platform.isTrail);
    if (trail.length < 2) continue;
    const trailIds = new Set(trail.map(platform => platform.id));
    const branches = platforms.filter(platform => !trailIds.has(platform.id));
    const canJump = (a, b) => Math.abs(a.x - b.x) - (a.width + b.width) / 2 <= 3.4 && Math.abs(a.y - b.y) <= LAYER * 1.8;
    for (const start of trail) {
      const seen = new Set([start.id]);
      const queue = branches.filter(branch => canJump(start, branch)).map(branch => [branch, start]);
      while (queue.length) {
        const [platform, origin] = queue.shift();
        if (seen.has(platform.id)) continue;
        seen.add(platform.id);
        if (trailIds.has(platform.id)) {
          const gap = Math.abs(platform.x - origin.x);
          if (gap >= minGap) shortcuts.push({ roomId, from: origin.id, to: platform.id, fromLayer: origin.layerId, toLayer: platform.layerId, skipped: Math.round(gap) });
          continue;
        }
        for (const next of branches) if (!seen.has(next.id) && canJump(platform, next)) queue.push([next, origin]);
      }
    }
    // 两块主路台横向隔得远却跳得到：这就是省下一大段的近路。
    for (const link of region.layerLinks) {
      const from = world.platforms[link.from], to = world.platforms[link.to];
      if (!from || !to || !from.isTrail || !to.isTrail) continue;
      const gap = Math.abs(from.x - to.x);
      if (gap < minGap) continue;
      shortcuts.push({ roomId, from: from.id, to: to.id, fromLayer: from.layerId, toLayer: to.layerId, skipped: Math.round(gap) });
    }
  }
  return shortcuts;
}

// 房间里的机关数据（风、载具、攀爬墙、洞窟）用的是绝对高度，房间抬高时这些数据要跟着抬。
export function shiftRoomData(world) {
  for (const room of world.rooms || []) {
    const offset = room.yOffset ?? 0;
    if (!offset) continue;
    for (const jet of room.wind || []) if (typeof jet.y === 'number') jet.y += offset;
    for (const item of room.moving || []) {
      if (typeof item.y === 'number') item.y += offset;
      if (typeof item.toY === 'number') item.toY += offset;
      // 轨道与小径也是绝对高度。
      for (const points of [item.rail, item.alt]) for (const point of points || []) {
        if (Array.isArray(point) && typeof point[1] === 'number') point[1] += offset;
      }
    }
    for (const hand of room.hands || []) if (typeof hand.y === 'number') hand.y += offset;
    // 攀爬墙、洞窟与画面装饰的高度都是从台面算出来的，已经跟着房间抬高过，这里不能再抬。
  }
  return world;
}

