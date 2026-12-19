import { COURSE_ATTACKS } from './characters.js';
import { BOARD_UNIT } from '../../shared/courses/painted-ground.js';
import { mapPoint, paintedMap } from '../../shared/courses/painted-map.js';
import {
  bindPaintedWorld, createPaintedBody, flagNear, paintedHint, paintedPercent, placeBody, stayOnStroke, stepBody, toWorld,
} from '../../shared/courses/painted-ground.js';

const ACTIVE_REACH = 40;

export function shiftPainted(id, scene, x, y) {
  const origin = mapPoint(id, scene, 0, 0);
  return { x: x + origin.u / BOARD_UNIT, y: y - origin.v / BOARD_UNIT };
}

export function paintWorld(id, scene, u, v, hop = 0) {
  const global = mapPoint(id, scene, u, v);
  return toWorld(global.u, global.v, hop);
}

function seat(world, player) {
  const body = player.painted;
  placeBody(player, body);
  const moved = shiftPainted(world.course.id, body.scene, player.x, player.y);
  player.x = moved.x;
  player.y = moved.y;
}

function placePainted(id, scene, u, v) {
  const home = toWorld(u, v);
  return shiftPainted(id, scene, home.x, home.y);
}

// 连接路上的落点：from 等于所在幅，to 等于 pathTo，全局像素离中心线不超过该段半宽。
export function isOnPaintedPath(id, scene, pathTo, u, v) {
  if (!Number.isInteger(scene) || !Number.isInteger(pathTo) || !Number.isFinite(u) || !Number.isFinite(v)) return false;
  const map = paintedMap(id);
  const path = map.paths.find(road => road.from === scene && road.to === pathTo);
  const origin = map.origins[scene];
  if (!path || path.points.length < 2 || !origin) return false;
  const gu = origin.u + u;
  const gv = origin.v + v;
  let gap = Infinity;
  for (let index = 1; index < path.points.length; index += 1) {
    const [ax, ay, ar] = path.points[index - 1];
    const [bx, by, br] = path.points[index];
    const abx = bx - ax;
    const aby = by - ay;
    const length = abx * abx + aby * aby;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((gu - ax) * abx + (gv - ay) * aby) / length));
    const dist = Math.hypot(gu - (ax + abx * t), gv - (ay + aby * t));
    gap = Math.min(gap, dist - (ar + (br - ar) * t));
  }
  return gap <= 1;
}

export function preparePaintedWorld(world) {
  if (world.course) bindPaintedWorld(world);
}

export function ensurePaintedPlayer(world, player) {
  player.courseId = world.course.id;
  if (player.painted) return player.painted;
  const anchor = player.safe?.painted || world.start.painted;
  player.painted = createPaintedBody(anchor.scene, anchor.u, anchor.v);
  player.painted.pathTo = anchor.pathTo || 0;
  player.painted.safe = { scene: anchor.scene, u: anchor.u, v: anchor.v, pathTo: player.painted.pathTo };
  seat(world, player);
  return player.painted;
}

export function placePaintedPlayer(player, anchor, platform) {
  const worldId = player.courseId;
  const bells = player.painted?.bells;
  const body = player.painted || createPaintedBody(anchor.scene, anchor.u, anchor.v);
  if (bells) body.bells = bells;
  body.scene = anchor.scene;
  body.u = anchor.u;
  body.v = anchor.v;
  body.pathTo = anchor.pathTo || 0;
  body.hop = 0;
  body.hopV = 0;
  body.vx = 0;
  body.vy = 0;
  body.grounded = true;
  body.vine = null;
  body.rope = null;
  body.sand = false;
  body.flight = null;
  body.gliding = false;
  body.airUsed = false;
  body.momentum = 0;
  if (!anchor.keepRetry) body.retry = null;
  body.safe = { scene: anchor.scene, u: anchor.u, v: anchor.v, pathTo: body.pathTo };
  player.painted = body;
  if (worldId) {
    placeBody(player, body);
    const moved = shiftPainted(worldId, body.scene, player.x, player.y);
    player.x = moved.x;
    player.y = moved.y;
  } else placeBody(player, body);
  if (platform) {
    player.safe = platform;
    player.safeX = platform.x;
    player.ground = platform;
    player.isGrounded = true;
  }
}

export function syncPaintedCourse(world, player) {
  const id = world.course.id;
  const body = ensurePaintedPlayer(world, player);
  player.courseId = id;
  seat(world, player);
  const scene = body.scene;
  for (const arena of world.bossArenas || []) arena.isLocked = scene !== 9;
  for (const enemy of world.enemies) {
    if (enemy.paintedU == null) continue;
    if (enemy.isBoss) {
      const home = toWorld(enemy.paintedU, enemy.paintedV);
      const held = stayOnStroke(id, 9, home.x, home.y);
      const placed = shiftPainted(id, 9, held.x, held.y);
      enemy.x = placed.x;
      enemy.y = placed.y;
      enemy.z = 0;
      enemy.warningX = placed.x;
      enemy.warningY = placed.y;
      enemy.isHidden = false;
      if (!enemy.isDefeated) enemy.isDormant = scene !== 9;
      continue;
    }
    const placed = placePainted(id, enemy.paintedScene, enemy.paintedU, enemy.paintedV);
    enemy.x = placed.x;
    enemy.y = placed.y;
    enemy.z = 0;
    enemy.isHidden = false;
    if (!enemy.isDefeated) enemy.isDormant = Math.hypot(enemy.x - player.x, enemy.y - player.y) > ACTIVE_REACH;
  }
  for (const item of [...(world.treasures || []), ...(world.supplies || [])]) {
    if (!item.painted) continue;
    const placed = placePainted(id, item.painted.scene, item.painted.u, item.painted.v);
    item.x = placed.x;
    item.y = placed.y;
    item.z = 0;
  }
  return body;
}

export function stepPaintedCourse(world, player, input, dt) {
  // 原画地形不经过 stepPlayer，保护和击退仍按同一帧只扣一次。
  player.protection = Math.max(0, player.protection - dt);
  player.knockTime = Math.max(0, player.knockTime - dt);
  const body = ensurePaintedPlayer(world, player);
  player.courseId = world.course.id;
  const attack = COURSE_ATTACKS[player.character] || COURSE_ATTACKS.sister;
  const isRiding = !!(body.vine || body.rope || body.flight);
  const result = stepBody(world.course.id, body, { ...input, jumpMul: attack.jump / 100 }, dt);
  if (isRiding && body.grounded && !result.isRescued) player.protection = Math.max(player.protection, 1);
  if (body.pathTo == null) body.pathTo = 0;
  if (body.grounded && body.safe) body.safe.pathTo = body.pathTo || 0;
  seat(world, player);
  const arena = world.bossArenas?.[0];
  player.bouncedOn = body.bouncedUntil > 0 && arena?.capId ? arena.capId : null;
  const flag = body.grounded ? flagNear(world, body) : null;
  if (body.grounded && flag) {
    player.ground = flag;
    player.safe = flag;
    player.safeX = flag.x;
  } else if (body.grounded && !result.finish) player.ground = { x: player.x, y: player.y };
  else if (!body.grounded) player.ground = null;
  if (result.finish) {
    player.ground = { id: world.finish.id, x: player.x, y: player.y, isFinish: true, isCheckpoint: true };
    player.isGrounded = true;
  }
  syncPaintedCourse(world, player);
  return result;
}

export function coursePaintedPercent(player) {
  return paintedPercent(player.painted);
}

export function coursePaintedHint(world, player) {
  return paintedHint(world.course.id, player.painted);
}
