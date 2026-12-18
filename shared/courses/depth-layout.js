// 六张跳台的前后深度。x 左右，y 高度，z 朝远为正。
// 主路前段靠近起点，中段走进远处，后段转回近处，各有整块离开 z = 0 的台面。
// 站在 z = 0 不能从头走到尾。藏路再往外偏一截，要从主路边上走过去。

export const OBLIQUE = 0.62;
export const SHEAR = 0.4;
export const BODY = 0.36;

const MAIN_DEPTH = 7.2;
const START_DEPTH = 8.6;
const ARENA_DEPTH = 9.2;
const SECRET_DEPTH = 2.4;
const SECRET_PUSH = 4.5;

// 八个地标的车道中心。相邻差不超过半个主路宽，站在上一块中心仍踩得到下一块。
// 前段留在 z=0 附近，中段走进深处，后段转回近处，各有一块完全离开 z=0。
const LANES = {
  forest: [0, 1.7, 3.4, 5.2, 3.3, 1.0, -1.8, -4.4],
  cave: [0, -1.6, -3.2, -5.0, -3.1, -0.7, 1.9, 4.6],
  mushroom: [0.2, 1.9, 3.6, 5.3, 3.2, 0.5, -1.9, -4.3],
  snow: [0, -1.4, -3.0, -4.6, -2.4, 0.2, 2.2, 4.5],
  sky: [0, 1.8, 3.5, 5.1, 2.9, 0.4, -2.0, -4.5],
  castle: [0, -1.7, -3.3, -5.1, -2.8, 0.3, 2.1, 4.4],
};

export function liftY(y, z) {
  return y + (z || 0) * OBLIQUE;
}

// 斜俯视：x 随深度左移，y 随深度抬高。anchorZ 用玩家的 z，人物自己的横坐标不变。
export function projectX(x, z, anchorZ = 0) {
  return (x || 0) - SHEAR * ((z || 0) - (anchorZ || 0));
}

export function placeAt(object, x, y, z, anchorZ = 0, bias = 0) {
  object.position.set(projectX(x, z, anchorZ), liftY(y, z), viewZ(z, bias));
}

export function viewZ(z, bias = 0) {
  return -(z || 0) + bias;
}

export function halfDepth(entity) {
  if (Number.isFinite(entity?.depth)) return entity.depth / 2;
  return BODY;
}

export function overlapsDepth(a, b) {
  return Math.abs((a?.z || 0) - (b?.z || 0)) <= halfDepth(a) + halfDepth(b);
}

// 落脚：x 和 z 都要落在这块台面里。同一 x 的另一排接不住。
export function onSurface(platform, x, z, pad = 0.28) {
  if (!platform || platform.isEnabled === false) return false;
  if (Math.abs(x - platform.x) >= platform.width / 2 + pad) return false;
  if (platform.depth == null) return true;
  return Math.abs((z || 0) - (platform.z || 0)) < platform.depth / 2 + pad;
}

function spineAt(marks, spine, x) {
  if (x <= marks[0]) return spine[0];
  for (let i = 0; i < marks.length - 1; i++) {
    if (x <= marks[i + 1]) {
      const span = marks[i + 1] - marks[i] || 1;
      const t = (x - marks[i]) / span;
      return spine[i] + (spine[i + 1] - spine[i]) * t;
    }
  }
  return spine[spine.length - 1];
}

function mainsOf(world) {
  const ids = world.mainPath || [];
  return ids.map(id => world.platforms[id]).filter(platform => platform && !platform.inArena && !platform.isFinish);
}

function nearestMain(world, x, y) {
  let best, score = Infinity;
  for (const platform of mainsOf(world)) {
    const dx = Math.abs(x - platform.x);
    const dy = y == null ? 0 : Math.abs((y || 0) - platform.y);
    const next = dx + dy * 0.12;
    if (next < score) { score = next; best = platform; }
  }
  return best || world.start || world.platforms[0];
}

function spanOf(world, x0, x1, y) {
  const hosts = mainsOf(world).filter(platform => platform.x + platform.width / 2 >= x0 - 6 && platform.x - platform.width / 2 <= x1 + 6);
  const list = hosts.length ? hosts : [nearestMain(world, x0, y)];
  const z = list.reduce((sum, platform) => sum + (platform.z || 0), 0) / list.length;
  const reach = Math.max(...list.map(platform => Math.abs((platform.z || 0) - z) + (platform.depth || MAIN_DEPTH) / 2));
  return { z, depth: Math.max(MAIN_DEPTH, reach * 2) };
}

function adopt(entity, platform, depth) {
  if (!entity || !platform) return;
  entity.z = platform.z || 0;
  entity.depth = depth ?? platform.depth;
}

export function applyDepthLayout(world) {
  const course = world.course;
  if (!course || world.depthLaid) return world;
  const lane = LANES[course.id] || LANES.forest;
  const marks = course.landmarks.map(mark => world.platforms[mark.platformId].x);
  const main = new Set(world.mainPath);
  let secretIndex = 0;
  for (const platform of world.platforms) {
    if (platform.inArena || platform.isFinish || platform.isBossCheckpoint) {
      platform.z = 0;
      platform.depth = platform.isFinish ? 6.4 : ARENA_DEPTH;
    } else if (main.has(platform.id)) {
      platform.z = spineAt(marks, lane, platform.x);
      platform.depth = platform === world.start ? START_DEPTH : MAIN_DEPTH;
    }
  }
  for (const platform of world.platforms) {
    if (platform.depth != null || platform.inArena || platform.isFinish || platform.isBossCheckpoint) continue;
    if (platform.isSecret) {
      const host = nearestMain(world, platform.x, platform.y);
      const outward = Math.abs(host.z || 0) > 1.4 ? Math.sign(host.z) : (secretIndex % 2 ? 1 : -1);
      platform.z = (host.z || 0) + outward * SECRET_PUSH;
      platform.depth = SECRET_DEPTH;
      secretIndex += 1;
    } else {
      const host = nearestMain(world, platform.x, platform.y);
      platform.z = host?.z || 0;
      platform.depth = host?.depth || MAIN_DEPTH;
    }
  }
  if (world.start) world.start.depth = START_DEPTH;

  const foot = (entity, x, y) => {
    let best, score = Infinity;
    for (const platform of world.platforms) {
      if (Math.abs(x - platform.x) > platform.width / 2 + 0.6) continue;
      const dy = Math.abs((y ?? platform.y) - platform.y);
      if (dy < score) { score = dy; best = platform; }
    }
    return best || nearestMain(world, x, y);
  };
  for (const enemy of world.enemies) {
    if (enemy.isBoss) {
      enemy.z = 0;
      enemy.depth = 2.2;
    } else adopt(enemy, foot(enemy, enemy.x, enemy.y), 1.15);
  }
  for (const treasure of world.treasures) {
    if (treasure) adopt(treasure, world.platforms[treasure.platformId] || foot(treasure, treasure.x, treasure.y), 1.05);
  }
  for (const supply of world.supplies) adopt(supply, world.platforms[supply.platformId], 1.05);
  for (const hazard of world.hazards) adopt(hazard, world.platforms[hazard.platformId], 1.15);

  const along = (entity, x, x1, y) => {
    const span = spanOf(world, x, x1 ?? x, y);
    entity.z = span.z;
    entity.depth = span.depth;
  };
  for (const vine of course.vines ?? []) {
    const shore = vine.shore && !vine.shore.isSecret ? vine.shore : null;
    if (shore) adopt(vine, shore);
    else along(vine, vine.x, vine.x, vine.y);
  }
  for (const light of course.lights ?? []) along(light, light.x, light.nextX ?? light.x, light.y);
  for (const rope of course.ropes ?? []) along(rope, rope.x, rope.end ?? rope.x, rope.y);
  for (const wind of course.winds ?? []) along(wind, wind.x - wind.width / 2, wind.x + wind.width / 2, wind.y);
  for (const wind of course.returns ?? []) along(wind, wind.x, wind.x, wind.y);
  for (const wall of course.walls ?? []) along(wall, wall.x, wall.x, wall.y);
  for (const bell of course.bells ?? []) along(bell, bell.x, bell.x, bell.y);
  for (const river of course.rivers ?? []) {
    const banks = river.sand ?? [];
    if (banks.length) {
      river.z = banks.reduce((sum, bank) => sum + (bank.z || 0), 0) / banks.length;
      river.depth = Math.max(...banks.map(bank => bank.depth || MAIN_DEPTH));
    } else along(river, river.x, river.end, river.y);
  }
  world.depthLaid = true;
  return world;
}
