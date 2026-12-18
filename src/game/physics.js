import { onSurface } from '../../shared/courses/depth-layout.js';
import { COURSE_ATTACKS } from './characters.js';
import { applyMotion, landMotion, resetMotion } from './course-motion.js';
import { landOnNet, netOffset } from './safety-net.js';
export { randomGenerator } from '../../shared/random.js';
export const RULES = Object.freeze({ speed: 6, gravity: 23, jump: 12.6, radius: 0.28, coyote: 0.14, buffer: 0.16 });
// 给四位角色的平地二段跳留足安全高度。
export function landingDamage(height) { return Math.min(100, Math.ceil(Math.max(0, height - 8.5) * 4)); }
export function platformY(platform, x, previous = false) {
  const offset = Math.max(-platform.width / 2, Math.min(platform.width / 2, x - platform.x));
  if (platform.skin === 'safety-net') {
    const distance = offset / (platform.width / 2);
    return platform.y + platform.width * .12 * distance ** 2 + netOffset(platform, x, previous);
  }
  return platform.y + (platform.slope || 0) * offset;
}
export function createPlayer(platform, offset = 0) {
  const z = platform.z || 0;
  return { x: platform.x + offset, y: platformY(platform,platform.x+offset), z, vz: 0, vx: 0, vy: 0, isGrounded: true, ground: platform, coyote: RULES.coyote, buffer: 0, safe: platform, safeX: platform.x + offset, safeZ: z, facing: 1, recoveries: 0, protection: 0, knockTime: 0, dropTime: 0, springTime: 0 };
}
export function rescue(player, platform = player.safe, x = platform.x, z = platform.z || 0) {
  Object.assign(player, { x, y: platformY(platform,x), z, vz: 0, vx: 0, vy: 0, isGrounded: true, ground: platform, coyote: RULES.coyote, buffer: 0, protection: 2, knockTime: 0, dropTime: 0, springTime: 0, isAirJumpUsed: false, grip: null, launch: null, crawl: null });
  if (!platform.isMoving) { player.safe = platform; player.safeX = x; player.safeZ = z; }
  resetMotion(player);
  player.recoveries += 1;
}
export function revivalPoint(player, platforms, isFall) {
  // 掉坑回到最后站稳的位置；受伤死亡优先原地或脚下的平台，不退回旧旗子。
  let platform = !isFall && player.isGrounded && player.ground?.isEnabled !== false ? player.ground : null;
  if (!platform && !isFall) platform = platforms.filter(p => p.isEnabled !== false && p.y <= player.y + 0.01 && player.y - p.y < 8 && onSurface(p, player.x, player.z, -0.35)).sort((a,b) => b.y-a.y)[0];
  const x = platform ? player.x : player.safeX ?? player.safe.x;
  const stoodHere = platform && player.ground === platform;
  platform ||= player.safe;
  const margin = Math.max(0, platform.width / 2 - 0.35);
  const point = { platformId: platform.id, offsetX: Math.max(-margin, Math.min(margin, x-platform.x)) };
  if (platform.depth != null) {
    const z = stoodHere && !isFall ? (player.z || 0) : (player.safeZ ?? platform.z ?? 0);
    const zMargin = Math.max(0, platform.depth / 2 - 0.35);
    point.offsetZ = Math.max(-zMargin, Math.min(zMargin, z - (platform.z || 0)));
  }
  return point;
}
function stepWalkingVelocity(player, input, dt) {
  if (input.drop && player.isGrounded && player.ground?.isOneWay) {
    player.ignoredPlatform = player.ground.id; player.dropTime = 0.3;
    player.isGrounded = false; player.coyote = 0; player.buffer = 0; player.y -= 0.08;
  }
  if (input.jump) player.buffer = RULES.buffer;
  else player.buffer = Math.max(0, player.buffer - dt);
  player.coyote = player.isGrounded ? RULES.coyote : Math.max(0, player.coyote - dt);
  const ax = input.direction || 0;
  const az = player.isCourse ? (input.depth || 0) : 0;
  const span = Math.hypot(ax, az);
  const unit = span > 1 ? 1 / span : 1;
  const speed = RULES.speed * (input.speedMultiplier ?? 1);
  let targetVx = ax * unit * speed;
  const targetVz = az * unit * speed;
  if (input.vertical < 0 && player.isGrounded && player.ground?.skin === 'sunlight') {
    const downhill = -Math.sign(player.ground.slope);
    const speed = Math.max(0, player.vx * downhill) + 18 * dt;
    targetVx = downhill * Math.min(RULES.speed * 1.8, speed);
  }
  player.vx = player.knockTime > 0 ? player.knockVx : player.isGrounded && player.ground?.isIce ? player.vx + Math.max(-12*dt, Math.min(12*dt,targetVx-player.vx)) : targetVx;
  player.vz = player.knockTime > 0 ? 0 : targetVz;
  if (player.isGrounded && player.ground?.conveyor) player.x += player.ground.conveyor * dt;
  if (targetVx) player.facing = Math.sign(targetVx);
  let isJumped = false;
  if (player.buffer > 0 && player.coyote > 0) {
    const height = player.isCourse ? (COURSE_ATTACKS[player.character]?.jump ?? 100) / 100 : 1;
    player.vy = RULES.jump * Math.sqrt(height); player.buffer = 0; player.coyote = 0; player.isGrounded = false; isJumped = true;
  }
  if (!isJumped && input.jump && !player.isGrounded && !player.isAirJumpUsed && player.dropTime <= 0) {
    player.vy = !player.isCourse && player.character === 'little' ? RULES.jump * 1.16 : RULES.jump;
    player.buffer = 0; player.coyote = 0; player.isAirJumpUsed = true; isJumped = true;
  }
  player.vy -= RULES.gravity * dt;
  return isJumped;
}

// 固定 120 Hz 步长。落地只检查下降穿过台面，孩子可从下方跳上台。
export function stepPlayer(player, input, platforms, dt, bounds = {}) {
  player.protection = Math.max(0, player.protection - dt);
  player.knockTime = Math.max(0, player.knockTime - dt);
  player.dropTime = Math.max(0, player.dropTime - dt);
  player.springTime = Math.max(0, player.springTime - dt);
  if (player.isGrounded && player.ground?.isMoving) { player.y += player.ground.deltaY || 0; player.x += player.ground.deltaX || 0; }
  let isJumped = false;
  if (input.isFlying) {
    const scale = RULES.speed * (input.speedMultiplier ?? 1) / Math.max(1, Math.hypot(input.direction, input.vertical));
    player.vx = player.knockTime > 0 ? player.knockVx : input.direction * scale;
    player.vy = input.vertical * scale;
    if (input.direction) player.facing = Math.sign(input.direction);
  } else {
    const previousVx = player.vx;
    if (player.arc?.isReturn) player.vy -= RULES.gravity * dt;
    else if (!player.vine && !player.sand && !player.stream) isJumped = stepWalkingVelocity(player, input, dt);
    if (input.course) isJumped = applyMotion(player, input, dt, previousVx, RULES.gravity) || isJumped;
  }
  const support = (!input.isFlying || player.vy <= 0) && player.isGrounded && player.ground && (player.ground.slope || player.ground.isSeesaw || player.ground.skin === 'safety-net') && Math.abs(player.y-platformY(player.ground,player.x))<.05 && onSurface(player.ground, player.x, player.z) ? player.ground : null;
  const previousY = player.y, previousX = player.x, previousZ = player.z || 0;
  if (player.isCourse && (player.vine || player.sand || player.stream || player.rope || player.arc)) player.vz = 0;
  player.x += player.vx * dt;
  player.x = Math.max(bounds.minX ?? platforms[0].x - platforms[0].width / 2 + RULES.radius, Math.min(bounds.maxX ?? Infinity, player.x));
  if (player.isCourse) player.z = previousZ + (player.vz || 0) * dt;
  player.y += player.vy * dt;
  if (input.isFlying) player.y = Math.max(bounds.minY + 1, Math.min(bounds.maxY, player.y));
  const previousGround = player.isGrounded ? player.ground : null;
  player.isGrounded = false;
  let landing = support?.isEnabled !== false && support && onSurface(support, player.x, player.z) ? support : null;
  if (player.vy <= 0 && !(player.arc?.isReturn && player.arc.remaining > .04) && !player.vine && !player.sand && !player.stream && !player.rope) {
    for (const platform of platforms) {
      if (platform.isEnabled === false || player.dropTime > 0 && platform.id === player.ignoredPlatform) continue;
      // 升降台这一帧往上走了多少，就把它上一帧的台面往下算多少，不然人会从正在上升的台面穿过去。
      const lifted = Math.max(0, Math.min(0.1, platform.deltaY || 0));
      // 从高台边缘往下走时，脚直接贴上相连的光桥。
      const entersLightBridge = previousGround && platform.lightTopId === previousGround.id;
      if (previousY >= platformY(platform,previousX,true) - lifted - 0.01 && (entersLightBridge || player.y <= platformY(platform,player.x)) && onSurface(platform, player.x, player.z) && (!landing || platformY(platform,player.x) > platformY(landing,player.x))) landing = platform;
    }
  }
  player.ground = landing;
  if (landing) {
    if (landing.skin === 'safety-net' && landing !== previousGround) landOnNet(landing, player.vy);
    player.y = platformY(landing,player.x); player.vy = 0; player.isGrounded = true; player.isAirJumpUsed = false;
    // 记录最近站稳的平台及横向位置，掉坑后不退回平台中央或检查点。
    const zInside = landing.depth == null || Math.abs((player.z || 0) - (landing.z || 0)) < landing.depth / 2 - 0.35;
    if (landing.surface !== 'sand' && !landing.isMoving && !landing.isCrumbling && !landing.isSeesaw && Math.abs(player.x - landing.x) < landing.width / 2 - 0.35 && zInside) { player.safe = landing; player.safeX = player.x; player.safeZ = player.z || 0; }
  }
  if (input.course) {
    isJumped = landMotion(player, input, previousX, previousY, previousGround, dt) || isJumped;
    // 只算自己走过的距离，平台载着走、顶住边界和被击退都不踏步。
    const distance = Math.hypot(player.x - previousX, (player.z || 0) - previousZ);
    player.walkDistance = player.isGrounded && !player.knockTime && distance > 0
      ? (player.walkDistance || 0) + distance : 0;
  }
  const isRescued = player.y < (bounds.minY ?? -7);
  if (isRescued && !bounds.isFiniteLife) rescue(player);
  return { isJumped, isRescued, note: input.course?.id === 'castle' && (player.chimeAt === input.elapsed || landing?.pressedAt === input.elapsed) };
}
