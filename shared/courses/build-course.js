import { ADVENTURE_GENERATION_VERSION } from '../adventure-catalog.js';
import { courseWorld } from './catalog.js';
import { placeEnemy } from '../room-terrain.js';
import { randomGenerator } from '../random.js';
import { applyElite } from '../monster-roles.js';
import { buildArena } from './arenas.js';
import { ROUTES } from './routes.js';

// 血条空了从最近一面不在终点上的小红旗满血继续。旗必须是固定平台。
export function courseContinuePoint(world, checkpointId) {
  const flagged = world.platforms[checkpointId];
  const platform = flagged && flagged.isCheckpoint && !flagged.isMoving && !flagged.isFinish ? flagged : world.start;
  return { platformId: platform.id, offsetX: 0 };
}

export function buildCourseWorld(seed, stage) {
  const worldTheme = courseWorld(stage.courseWorld);
  const random = randomGenerator(Math.imul(stage.index + 1, 0x6d2b79f5) >>> 0);
  const world = {
    version: ADVENTURE_GENERATION_VERSION,
    seed,
    levelId: stage.id,
    stageId: stage.id,
    themeId: worldTheme.themeId,
    route: 'course',
    continuous: true,
    course: {
      revision: 2, id: worldTheme.id, name: worldTheme.name, index: stage.index, blurb: worldTheme.blurb,
      hint: `${worldTheme.name}。${worldTheme.blurb}。小红旗会记住你。`,
      lights: [], ropes: [], winds: [], walls: [],
    },
    platforms: [],
    treasures: [],
    enemies: [],
    springs: [],
    lifts: [],
    switches: [],
    zones: [],
    decorations: [],
    mainPath: [],
    hazards: [],
    supplies: [],
    bossArenas: [],
    rooms: [],
    doors: [],
    regions: [],
    requiredFlowers: 0,
  };
  const room = {
    id: 0, depth: 0, regionId: 0, kind: 'mechanism', name: worldTheme.name,
    reward: null, puzzle: null, waves: 0, hasChallenge: false, enemyIds: [], childIds: [],
    platformIds: [], path: [],
  };
  const { id } = worldTheme;
  const route = ROUTES[id];
  const { lights, ropes, winds, walls } = world.course;
  const mainCoins = [], hiddenCoins = [];
  function platform(x, y, width, surface, props = {}) {
    const p = { id: world.platforms.length, x, y, width, surface, skin: worldTheme.skin,
      isOneWay: true, zone: 0, progress: 0, roomId: 0, ...props };
    world.platforms.push(p);
    room.platformIds.push(p.id);
    return p;
  }
  let edge = 2, height = 0, lastFlag = -Infinity;
  function step(width, gap = 0, rise = 0, surface = 'land', props = {}) {
    const tilt = (props.slope || 0) * width / 2;
    const p = platform(edge + gap + width / 2, height + rise + tilt, width, surface, props);
    edge += gap + width;
    height = p.y + tilt;
    world.mainPath.push(p.id);
    room.path.push(p.id);
    if ((surface === 'rest' && p.x - lastFlag >= 74) || p.isFinish) {
      p.isCheckpoint = true;
      lastFlag = p.x;
    }
    return p;
  }
  function supply(kind, p, offset = 0) {
    const index = world.supplies.filter(s => s.kind === kind).length;
    world.supplies.push({ kind, id: [kind, id, index].join(':'), platformId: p.id, x: p.x + offset, y: p.y + 1 });
  }
  function guard(p, kind) {
    const enemy = placeEnemy(world, stage, p, kind, random);
    Object.assign(enemy, { roomId: 0, wave: 0, isDormant: false });
    room.enemyIds.push(enemy.id);
    return enemy;
  }
  function hazard(kind, p, props = {}) {
    world.hazards.push({ id: world.hazards.length, kind, platformId: p.id, x: p.x, y: p.y,
      phase: stage.index * .37, period: 2.6, warning: .9, active: .8, ...props });
  }

  // 山谷里的绳子跨度最大，每段下方留两块可单跳的雪道。风柱可以从云台重进。
  function fork(token) {
    const type = token[0], secret = token.endsWith('*');
    const levels = token.slice(1).replace('*', '').split(',').map(Number);
    const span = { 树: 7.6, 光: 7, 菇: 7.4, 绳: 15, 风: 10, 琴: 6.4 }[type];
    const start = edge;
    for (const [i, level] of levels.entries()) {
      const last = i === levels.length - 1;
      const x = start + (i + .5) * span, y = height + level;
      const low = { 树: 'stump', 光: 'rock', 菇: 'cap', 绳: 'snow', 风: 'cloud', 琴: 'keyboard' }[type];
      if (type === '绳') {
        step(6, 1.5, 0, low);
        step(6, 1.5, 0, low);
      } else if (type === '琴') step(span, 0, 0, low);
      else step(span - 1.6, 1.6, 0, low);
      if (type === '光' && !last) {
        lights.push({ x, y, nextX: x + span, nextY: height + levels[i + 1] });
        continue;
      }
      if (type === '绳' && !last) {
        ropes.push({ x: x - 7, end: x + 6, y, sag: 1.75, leadsToRoof: i === levels.length - 2 });
        continue;
      }
      if (type === '风' && (!i || level > levels[i - 1])) winds.push({ x: x - 5, y: height - 1, top: y + 2.3, width: 6 });
      const upper = { 树: i && !last ? 'bridge' : last ? 'house' : 'branch', 光: 'crystal',
        菇: last ? 'land' : 'cap', 绳: 'roof', 风: 'island', 琴: last ? 'drum' : 'key' }[type];
      const width = { 树: 6.3, 光: 6, 菇: 5.6, 绳: 10, 风: 7, 琴: 5.1 }[type];
      const p = platform(x, y, width, upper, { isSecret: last && secret, beat: i % 4 });
      if (p.isSecret) hiddenCoins.push(p);
      if (type === '光' || type === '绳') {
        // 侧面的矮台让没赶上最后一次借力的孩子也能爬到顶。
        for (let h = level - 3; h >= 2.25; h -= 3) platform(x + width / 2 - 1, height + h, 3.2, low);
      }
    }
    step(8, 1.6, 0, 'rest');
  }

  step(12, 0, 0, 'rest', { isOneWay: false });
  mainCoins.push(step(5));
  for (const section of route.sections) {
    for (const token of section.split(' ')) {
      switch (token) {
        case '桩': step(3.6, 1.7, 0, 'stump'); break;
        case '溪': step(6.5, 3, 0, 'rest'); break;
        case '云': step(6, 3.2, 0, 'cloud'); break;
        case '石': step(7.5, 2.3, 0, 'rest'); break;
        case '上': step(5, 1.7, 1.6); step(6, 1.8, 1.2); break;
        case '下': step(8, 2.6, -2.8, 'rest'); break;
        case '冰': step(10, 0, 0, 'snow', { isIce: true }); break;
        case '坡': step(14, 0, 0, 'snow', { slope: -.2, isIce: true }); break;
        case '岩': {
          const base = step(9, 1.5);
          walls.push({ x: base.x + 2, y: base.y, top: base.y + 7.5 });
          platform(base.x - 1.8, base.y + 3.3, 4, 'rock');
          platform(base.x + .5, base.y + 6.6, 5, 'crystal');
          step(6, 1.8, 2.2, 'rest');
          break;
        }
        case '心': supply('medkit', step(7, 1.5)); break;
        case '荆': hazard('thorns', step(9)); break;
        case '落': {
          const p = step(9);
          hazard('icicle', p, { y: p.y + 4.2, period: 3.1, warning: 1.15, active: .7 });
          break;
        }
        case '摆': {
          const p = step(10);
          hazard('pendulum', p, { y: p.y + 3.4, length: 2.1, period: 2.5, active: 1.05 });
          break;
        }
        case '怪': {
          const kind = route.enemies[world.enemies.length % route.enemies.length];
          guard(step(10, 1.4), kind);
          break;
        }
        default: fork(token);
      }
    }
    supply('piece', step(7, 1.6));
    step(8, 0, 0, 'rest');
  }
  const gate = step(10, 2, 0, 'rest', { isBossCheckpoint: true, isOneWay: false });
  gate.isCheckpoint = true;

  hiddenCoins.forEach((p, i) => {
    supply('piece', p, -1.5);
    if (i === 1) supply('life', p, 1.5);
  });
  // 延续旧的收藏物编号和种类，换地图时不改已经写进成绩本的分数。
  const candidates = world.platforms.slice(2, -1).filter(p =>
    !p.isSecret && !['stump','cloud','keyboard','snow','rock'].includes(p.surface) &&
    !p.isCheckpoint && !p.slope && !world.supplies.some(s => s.platformId === p.id)
    && !world.hazards.some(h => h.platformId === p.id) && !world.enemies.some(e => e.platformId === p.id));
  for (let i = 1; i < route.coins; i++) mainCoins.push(candidates[Math.floor((i - .5) * candidates.length / (route.coins - 1))]);
  for (let n = 1; n <= route.coins + 3; n++) {
    const rainbow = route.rainbows.includes(n);
    const p = (rainbow ? hiddenCoins : mainCoins).shift();
    world.treasures.push({ id: n, roomId: 0, kind: rainbow ? 'rainbow' : worldTheme.coin, platformId: p.id, x: p.x, y: p.y + 1.15 });
  }

  // 在宝物定位后追加，旧局的宝物和小怪编号不变。短台两端留出起跳和落脚的位置。
  function patrol(platformId, kind) {
    const p = world.platforms[platformId];
    const enemy = guard(p, kind);
    const reach = Math.min(1.6, p.width / 2 - 1.8);
    Object.assign(enemy, { isReinforcement: true, minX: p.x - reach, maxX: p.x + reach });
    return enemy;
  }
  for (const [kind, ids] of Object.entries(route.patrols)) {
    for (const platformId of ids) patrol(platformId, kind);
  }
  world.course.previousEnemyCount = world.enemies.length;
  route.guards.forEach((platformId, i) => {
    const enemy = patrol(platformId, route.enemies[i % route.enemies.length]);
    const trait = route.elites[platformId];
    if (trait) applyElite(enemy, stage, trait);
  });

  buildArena(world, stage, room, gate, step, platform);

  const platforms = room.platformIds.map(id => world.platforms[id]);
  room.startId = room.path[0];
  room.exitId = world.platforms.find(platform => platform.isFinish).id;
  room.exitPlatformIds = [room.exitId];
  room.left = Math.min(...platforms.map(platform => (platform.baseX ?? platform.x) - platform.width / 2));
  room.right = Math.max(...platforms.map(platform => (platform.baseX ?? platform.x) + platform.width / 2 + (platform.axis === 'x' ? platform.travel : 0)));
  room.bottom = Math.min(...platforms.map(platform => platform.baseY ?? platform.y));
  room.top = Math.max(...platforms.map(platform => (platform.baseY ?? platform.y) + (platform.axis === 'y' ? platform.travel : 0)));
  room.fallY = room.bottom - 6;
  world.rooms.push(room);
  world.zones.push({
    id: 0, kind: 'mechanism', name: room.name, isBoss: false,
    roomIds: [0], startId: room.startId, exitId: room.exitId, platformIds: room.platformIds,
    minX: room.left, maxX: room.right, baseY: 0,
  });
  world.start = world.platforms[room.startId];
  world.finish = world.platforms[room.exitId];
  world.minX = room.left - 2;
  world.maxX = room.right + 4;
  world.minY = room.fallY;
  world.maxY = room.top + 8;
  return world;
}
