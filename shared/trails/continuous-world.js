/**
 * 一镜到底野外关：中间主路 + 上方高路 + 下方低路，无门、无小店。
 * 整段跑完接关底首领；途中只放宝物与补给。
 * 跳台以固定为主。第 2 段有一座升降台，第 5 段高路上方有一艘渡船，
 * 站上去会被带走，用来选一条更高或更远的路。台面默认可从下方跳上来。
 */
import { LAYER, placeEnemy } from '../room-terrain.js';
import { LEVEL_COLLECTIBLES } from '../collectibles.js';
import { fieldThemes } from './themes.js';
import { ELITE_TRAITS, applyElite, monsterVitality } from '../monster-roles.js';

const MID = 0;
const HIGH = LAYER * 2.5; // ~6
const LOW = -LAYER * 2.5; // ~-6
const SEGMENTS = 6;
const SEG_W = 72;
const RIDE_SKIN = { beach: 'raft', desert: 'raft', sweet: 'gear', meadow: 'gear', cartoon: 'gear' };

function addTile(world, room, builder, theme, x, y, width, extra = {}) {
  const skin = theme.theme === 'beach' ? 'sand' : undefined;
  const p = builder.add(x, y, width, { roomId: room.id, ...(skin ? { skin } : {}), ...extra });
  room.platformIds.push(p.id);
  room.path.push(p.id);
  return p;
}

function stairs(world, room, builder, theme, fromX, fromY, toX, toY, steps = 3) {
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const u = i / (steps + 1);
    out.push(addTile(world, room, builder, theme, fromX + (toX - fromX) * u, fromY + (toY - fromY) * u, 5.2));
  }
  return out;
}

function finishRoom(world, room, start, exit) {
  const tiles = room.platformIds.map(i => world.platforms[i]).filter(t => !t.isCave);
  Object.assign(room, {
    startId: start.id,
    exitId: exit.id,
    exitPlatformIds: [exit.id],
    left: Math.min(...tiles.map(p => p.x - p.width / 2)),
    right: Math.max(...tiles.map(p => p.x + p.width / 2)),
    bottom: Math.min(...tiles.map(p => p.y)),
    top: Math.max(...tiles.map(p => p.y)) + 3,
  });
  room.fallY = room.bottom - 7;
  exit.milestone = room.id + 1;
  for (const id of room.enemyIds) {
    const guard = world.enemies[id - 1];
    const home = world.platforms[guard.platformId];
    guard.minX = home.x - home.width / 2 + 1;
    guard.maxX = home.x + home.width / 2 - 1;
  }
  if (!room.id) world.start = start;
  world.mainPath.push(...room.path);
  world.zones.push({
    id: room.id, kind: room.kind, name: room.name, isBoss: room.kind === 'boss',
    roomIds: [room.id], startId: start.id, exitId: exit.id,
    platformIds: room.platformIds, minX: room.left, maxX: room.right, baseY: 0,
  });
}

function spawnEnemy(world, stage, room, platform, kind, wave, random) {
  const guard = placeEnemy(world, stage, platform, kind, random);
  Object.assign(guard, { roomId: room.id, wave, isDormant: wave > 0 });
  room.enemyIds.push(guard.id);
  return guard;
}

function prizeOn(world, stage, room, platform, kind) {
  const options = LEVEL_COLLECTIBLES[stage.themeId] || LEVEL_COLLECTIBLES.rainbow;
  world.treasures.push({
    id: world.treasures.length + 1, roomId: room.id, platformId: platform.id,
    kind: options.includes(kind) ? kind : options[0],
    x: platform.x, y: platform.y + 1.3,
  });
}

function addRide(world, room, builder, theme, x, y, width, { axis, travel, period }) {
  const platform = addTile(world, room, builder, theme, x, y, width, {
    isMoving: true,
    isOneWay: true,
    axis,
    baseX: x,
    baseY: y,
    travel,
    period,
    deltaX: 0,
    deltaY: 0,
    skin: RIDE_SKIN[theme.theme] || 'gear',
  });
  world.lifts.push(platform);
  return platform;
}

function addFloatingRides(world, room, builder, theme, stage, base, seg) {
  // 第 2 段：高路中间的空当放一座升降台，升到旁边更高的小岛。
  if (seg === 1) {
    const liftX = base + 27;
    const liftW = 4.2;
    const rise = 5.4;
    addRide(world, room, builder, theme, liftX, HIGH, liftW, { axis: 'y', travel: rise, period: 4.2 });
    const deck = addTile(world, room, builder, theme, liftX + liftW / 2 + 0.15 + 2.6, HIGH + rise, 5.2);
    prizeOn(world, stage, room, deck, 'star');
  }
  // 第 5 段：高路上方一艘渡船，在左右两座小岛之间来回。
  if (seg === 4) {
    const deckY = 9;
    const left = addTile(world, room, builder, theme, base + 18, deckY, 6);
    const right = addTile(world, room, builder, theme, base + 54, deckY, 6);
    const ferryW = 4.6;
    const ferryLeft = left.x + left.width / 2 - 0.03;
    const ferryX = ferryLeft + ferryW / 2;
    const travel = right.x - right.width / 2 + 0.03 - (ferryX + ferryW / 2);
    addRide(world, room, builder, theme, ferryX, deckY, ferryW, { axis: 'x', travel, period: 5.6 });
    prizeOn(world, stage, room, right, 'heart');
  }
}

function supplyOn(world, room, platform, kind, offsetX = 0) {
  world.supplies.push({
    id: `${kind}:${room.id}:${platform.id}`, kind, platformId: platform.id, roomId: room.id,
    x: platform.x + offsetX, y: platform.y + 1.1,
  });
}

export function buildContinuousFieldWorld(world, stage, builder, placeBoss) {
  const theme = fieldThemes.find(t => t.id === (stage.baseId || stage.id));
  world.field = theme.theme;
  world.continuous = true;
  builder.state.zoneId = 0;
  builder.state.yOffset = 0;

  const trail = {
    id: 0, depth: 0, name: theme.title || '冒险长路', kind: 'battle',
    platformIds: [], path: [], enemyIds: [], childIds: [], waves: 2,
    reward: null, stops: [], gates: [], props: [], moving: [], field: theme.theme,
    encounters: [],
  };
  world.rooms.push(trail);

  const start = addTile(world, trail, builder, theme, 8, MID, 14, { isOneWay: false, isCheckpoint: true });
  let cursor = 20;
  const midHomes = [];
  const highHomes = [];
  const lowHomes = [];

  for (let seg = 0; seg < SEGMENTS; seg++) {
    const base = cursor;
    // 主路：几块相连的台
    const m0 = addTile(world, trail, builder, theme, base + 10, MID, 12);
    const m1 = addTile(world, trail, builder, theme, base + 28, MID + (seg % 2 ? 0.8 : -0.6), 11);
    const m2 = addTile(world, trail, builder, theme, base + 46, MID, 12);
    const m3 = addTile(world, trail, builder, theme, base + 62, MID, 10);
    midHomes.push(m0, m1, m2, m3);

    // 高路
    const h0 = addTile(world, trail, builder, theme, base + 18, HIGH, 9);
    const h1 = addTile(world, trail, builder, theme, base + 36, HIGH + 0.5, 9);
    const h2 = addTile(world, trail, builder, theme, base + 54, HIGH, 10);
    highHomes.push(h0, h1, h2);
    stairs(world, trail, builder, theme, m0.x + 2, MID, h0.x - 2, HIGH, 3);
    if (seg % 2 === 0) stairs(world, trail, builder, theme, h2.x + 2, HIGH, m3.x - 1, MID, 3);

    // 低路
    const l0 = addTile(world, trail, builder, theme, base + 22, LOW, 10);
    const l1 = addTile(world, trail, builder, theme, base + 42, LOW - 0.4, 10);
    const l2 = addTile(world, trail, builder, theme, base + 58, LOW, 9);
    lowHomes.push(l0, l1, l2);
    stairs(world, trail, builder, theme, m1.x - 1, m1.y, l0.x + 1, LOW, 3);
    stairs(world, trail, builder, theme, l2.x + 2, LOW, m3.x - 2, MID, 3);
    addFloatingRides(world, trail, builder, theme, stage, base, seg);

    // 宝物：高路星星感更强；低路放补给
    prizeOn(world, stage, trail, h1, (LEVEL_COLLECTIBLES[stage.themeId] || ['star'])[0]);
    if (seg % 2 === 0) supplyOn(world, trail, l1, 'medkit');
    else supplyOn(world, trail, l0, 'life');
    if (seg === 2 || seg === 4) prizeOn(world, stage, trail, m2, (LEVEL_COLLECTIBLES[stage.themeId] || ['heart'])[1] || 'heart');

    // 遭遇点：每两段清一波
    if (seg === 1 || seg === 3 || seg === 5) {
      trail.encounters.push({ endId: m3.id, lastWave: seg === 1 ? 0 : seg === 3 ? 1 : 1 });
    }

    trail.props.push({ icon: theme.landmark, x: m2.x, y: m2.y, width: 7, height: 6 });
    cursor = base + SEG_W;
  }

  const exit = addTile(world, trail, builder, theme, cursor + 8, MID, 14, { isCheckpoint: true });
  // 怪：前半波 0，后半波 1
  const monsters = theme.monsters;
  midHomes.forEach((pad, i) => {
    if (i % 3 !== 0) return;
    const wave = i > midHomes.length / 2 ? 1 : 0;
    spawnEnemy(world, stage, trail, pad, monsters[i % monsters.length], wave, builder.random);
  });
  highHomes.forEach((pad, i) => {
    if (i % 4 !== 1) return;
    spawnEnemy(world, stage, trail, pad, monsters[(i + 1) % monsters.length], i > 3 ? 1 : 0, builder.random);
  });
  // 中段一只精英
  const elitePad = midHomes[Math.floor(midHomes.length * 0.65)];
  const heavy = monsters.find(kind => monsterVitality(kind, stage).showBar) || monsters[0];
  const elite = spawnEnemy(world, stage, trail, elitePad, heavy, 1, builder.random);
  applyElite(elite, stage, Object.keys(ELITE_TRAITS)[Math.floor(builder.random() * 4)]);

  trail.waves = 2;
  finishRoom(world, trail, start, exit);

  // 首领房：紧挨长路，无空隙
  const bossRoom = {
    id: 1, depth: 1, name: theme.arena || '首领台', kind: 'boss',
    platformIds: [], path: [], enemyIds: [], childIds: [], waves: 0,
    reward: null, stops: [], gates: [], props: [], moving: [], field: theme.theme,
  };
  world.rooms.push(bossRoom);
  builder.state.zoneId = 1;
  builder.state.yOffset = 0;
  const bossOrigin = Math.ceil(trail.right) + 2;
  const bossStart = addTile(world, bossRoom, builder, theme, bossOrigin + 6, MID, 14, { isCheckpoint: true });
  const floor = addTile(world, bossRoom, builder, theme, bossOrigin + 28, MID, 34, { isOneWay: false, isBossFloor: true });
  const flag = addTile(world, bossRoom, builder, theme, bossOrigin + 52, HIGH, 14, { isFinish: true });
  for (const [dx, dy] of [[-8, HIGH], [0, HIGH], [10, HIGH * 0.7], [16, LAYER]]) {
    addTile(world, bossRoom, builder, theme, floor.x + dx, MID + dy, 6.5);
  }
  const boss = placeBoss(world, stage, bossRoom, floor);
  world.bossArenas.push({
    id: 0, bossId: boss.id, floorId: floor.id, exitId: flag.id,
    left: floor.x - 16, right: floor.x + 16, y: floor.y, layout: 'platform',
  });
  world.supplies.push({ id: 'medkit:0', kind: 'medkit', platformId: bossStart.id, x: bossStart.x + 1, y: bossStart.y + 1.2 });
  bossRoom.props.push({ icon: theme.landmark, x: floor.x, y: floor.y, width: 11, height: 9 });
  finishRoom(world, bossRoom, bossStart, flag);
  world.finish = flag;

  theme.finishWorld?.(world, builder);

  world.doors = [];
  Object.assign(world, {
    minX: world.rooms[0].left,
    maxX: world.rooms.at(-1).right,
    minY: Math.min(...world.rooms.map(r => r.fallY)) - 3,
    maxY: Math.max(...world.rooms.map(r => r.top)) + 7,
    requiredFlowers: 0,
    signature: `continuous:${theme.id}:${SEGMENTS}:rides`,
  });
}
