import { ADVENTURE_GENERATION_VERSION } from '../adventure-catalog.js';
import { courseWorld } from './catalog.js';
import { placeEnemy } from '../room-terrain.js';
import { randomGenerator } from '../random.js';
import { applyElite } from '../monster-roles.js';
import { buildArena } from './arenas.js';
import { applyDepthLayout } from './depth-layout.js';

// 只登记生成器指定的落脚点和物件。路线、分支、机关与存档点由各世界自己编排。
export function createCourse(seed, stage) {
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
      revision: 5, id: worldTheme.id, name: worldTheme.name, index: stage.index, blurb: worldTheme.blurb,
      hint: `${worldTheme.name}。${worldTheme.blurb}。小红旗会记住你。`,
      lights: [], ropes: [], winds: [], walls: [], landmarks: [], basins: [],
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
  function platform(x, y, width, surface, props = {}) {
    const p = { id: world.platforms.length, x, y, width, surface, skin: worldTheme.skin,
      isOneWay: true, zone: 0, progress: 0, roomId: 0, ...props };
    world.platforms.push(p);
    room.platformIds.push(p.id);
    return p;
  }
  let edge = 2, height = 0;
  function step(width, gap = 0, rise = 0, surface = 'land', props = {}) {
    const tilt = (props.slope || 0) * width / 2;
    const p = platform(edge + gap + width / 2, height + rise + tilt, width, surface, props);
    edge += gap + width;
    height = p.y + tilt;
    world.mainPath.push(p.id);
    room.path.push(p.id);
    if (p.isFinish) p.isCheckpoint = true;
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

  // 主路线按绝对高度落笔，斜坡的高度指左端。旁路使用 platform 单独定位。
  function ledge(y, width, gap, surface, props) {
    return step(width, gap, y - height, surface, props);
  }
  function mark(name, p) {
    world.course.landmarks.push({ name, platformId: p.id });
    supply('piece', p);
  }
  // 低处只接住失足者，回到这次起跳的台面。两岸和回程范围由各图单独指定。
  function basin(left, right, bottom, retry, fallback) {
    world.course.basins.push({ left, right, bottom, retry, fallback });
  }
  function flag(p) { p.isCheckpoint = true; }
  function gem(id, p) {
    const kind = p.isSecret ? 'rainbow' : worldTheme.coin;
    world.treasures[id - 1] = { id, roomId: 0, kind, platformId: p.id, x: p.x, y: p.y + 1.15 };
  }
  const posts = [];
  function watch(id, p) { posts[id - 1] = p; }
  function start() {
    step(12, 0, 0, 'rest', { isOneWay: false, isCheckpoint: true });
    step(5);
  }

  // 岗位和宝物编号对应旧存档，地形改动后仍保留原来的怪物种类、血量和收集记录。
  function finish({ bossArena, enemies, elites, originalCount, patrolCount }) {
    const gate = step(10, 2, 0, 'rest', { isBossCheckpoint: true, isOneWay: false, isCheckpoint: true });
    world.platforms.filter(p => p.isSecret).forEach((p, i) => {
      supply('piece', p, -1.5);
      if (i === 1) supply('life', p, 1.5);
    });
    world.course.previousEnemyCount = originalCount + patrolCount * enemies.length;
    posts.forEach((p, i) => {
      const kind = i >= originalCount && i < world.course.previousEnemyCount
        ? enemies[Math.floor((i - originalCount) / patrolCount)] : enemies[i % enemies.length];
      const enemy = guard(p, kind);
      const reach = Math.min(1.6, p.width / 2 - 1.8);
      Object.assign(enemy, { isReinforcement: i >= originalCount, minX: p.x - reach, maxX: p.x + reach });
      if (elites[enemy.id]) applyElite(enemy, stage, elites[enemy.id]);
    });

    buildArena(world, stage, room, gate, step, platform, bossArena);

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
    return applyDepthLayout(world);
  }

  return {
    course: world.course, basin, start, ledge, platform, watch, supply, hazard, finish, mark, flag, gem,
    get edge() { return edge; },
    get height() { return height; },
  };
}
