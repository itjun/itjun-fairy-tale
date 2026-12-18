import { overlapsDepth } from '../../shared/courses/depth-layout.js';
import { CHARACTERS } from './characters.js';
import { bodyCenter } from './family-motion.js';
import { COURSE_PLAYER_SCALE } from './course-play.js';

// 站姿中心到头顶上方握点的原画距离，和手臂绘制共用。
export const GRIP_HEIGHT = 365;
export function handHeight(p) {
  return (bodyCenter(p.character) + GRIP_HEIGHT) * CHARACTERS[p.character].height * COURSE_PLAYER_SCALE / 627;
}

// 在固定步长下解抛物线，向反方向移动仍然能提前离开。
export function arcTo(p, x, y, seconds, dt, isReturn = false) {
  p.vx = (x - p.x) / seconds;
  p.vy = (y - p.y) / seconds + 23 * (seconds + dt) / 2;
  p.arc = { vx: p.vx, remaining: seconds, isReturn };
  p.coyote = p.buffer = 0;
  p.isAirJumpUsed = false;
}

// 机关的坐标既供碰撞使用，也供 Three.js 绘制。计时只用本局经过的时间。
export function vineTip(vine, angle = -.82) {
  return { x: vine.x + vine.length * Math.sin(angle), y: vine.y - vine.length * Math.cos(angle) };
}

export function swing(p, input, dt) {
  const vine = p.vine;
  if (!vine) return false;
  const rate = Math.sqrt(23 / vine.length);
  const phase = (input.elapsed - p.grabbedAt) * rate;
  p.angle = -.82 * Math.cos(phase);
  const tip = vineTip(vine, p.angle);
  if (input.jump || input.drop) {
    const speed = .82 * rate * vine.length * Math.sin(phase);
    p.vine = null;
    p.released = vine;
    p.vy = input.drop ? -2 : 10 + 4 * Math.max(0, p.angle);
    p.swingSpeed = input.drop ? 0 : Math.max(-12, Math.min(12, speed * Math.cos(p.angle) + input.direction * 4));
    if (vine.shore && !input.drop && p.angle > .1 && input.direction >= 0) {
      const target = vine.shore;
      p.swingSpeed = 0;
      arcTo(p, target.x, target.y, .96, dt);
    } else p.vx = p.swingSpeed;
    p.buffer = p.coyote = 0;
    p.isAirJumpUsed = false;
  } else {
    p.vx = (tip.x - p.x) / dt;
    p.vy = (tip.y - handHeight(p) - p.y) / dt;
  }
  return input.jump;
}

export function catchVine(p, input) {
  if (p.arc?.isReturn || p.vine || p.knockTime || p.dropTime || input.drop) return;
  for (const vine of input.course.vines) {
    const tip = vineTip(vine);
    const grip = tip.y - handHeight(p);
    if (p.released === vine || !overlapsDepth(p, vine) || Math.abs(p.x - tip.x) > 1.65 || p.y < grip - .85 || p.y > grip + 3.2) continue;
    Object.assign(p, { vine, angle: -.82, grabbedAt: input.elapsed, x: tip.x, y: grip, arc: null,
      vx: 0, vy: 0, buffer: 0, coyote: 0, swingSpeed: 0, isAirJumpUsed: false });
    return;
  }
}

export function sandHeight(bank, x) {
  const u = Math.max(0, Math.min(1, (x - bank.x) / bank.width + .5));
  return bank.y + 1.45 * u ** 3;
}

function dive(p, bank, elapsed) {
  p.sand = bank;
  p.stream = p.flight = null;
  p.sandSpeed = 0;
  p.divedAt = elapsed;
  p.ground = null;
  p.isGrounded = false;
  p.coyote = p.buffer = 0;
  p.isAirJumpUsed = false;
  p.vx = 8;
}

export function enterRiver(p, input, previousY) {
  if (p.sand || p.stream || p.knockTime > 0 || p.vy > 0) return;
  for (const river of input.course.rivers) {
    if (!overlapsDepth(p, river) || p.x < river.x || p.x > river.end) continue;
    const bank = river.sand.find(b => Math.abs(p.x - b.x) <= b.width / 2);
    if (bank && p.y <= sandHeight(bank, p.x) + .1 && previousY >= bank.y - .35) {
      dive(p, bank, input.elapsed);
    } else if (p.y <= river.y) {
      const target = river.sand.findLast(b => b.x - b.width / 2 <= p.x) ?? river.sand[0];
      Object.assign(p, { stream: target, splash: { x: p.x, y: river.y, at: input.elapsed },
        y: river.y, vy: 0, flight: null, isAirJumpUsed: false, buffer: 0, coyote: 0 });
    }
    break;
  }
}

export function swim(p, input, dt) {
  if (p.stream) {
    const target = p.stream;
    if (input.jump) {
      p.retryDirection = null;
      p.stream = null;
      p.vy = 14;
      p.isAirJumpUsed = false;
      return true;
    }
    const dx = target.x - target.width / 2 - .4 - p.x;
    p.vx = Math.sign(dx) * 7;
    p.vy = 0;
    // 回流只到沙口。重新按右才钻沙，正常冲出沙坡仍能连续钻入下一片。
    if (Math.abs(dx) < .12) {
      p.vx = 0;
      if (p.retryDirection != null && p.retryDirection <= 0 && input.direction > 0) {
        p.retryDirection = null;
        p.x = target.x - target.width / 2 + .4;
        dive(p, target, input.elapsed);
      } else p.retryDirection = Math.sign(input.direction);
    }
    return false;
  }
  const bank = p.sand;
  const age = input.elapsed - p.divedAt;
  p.facing = 1;
  p.vx = Math.min(17, 8 + 22 * age);
  const next = p.x + p.vx * dt;
  const surface = sandHeight(bank, next);
  if (input.jump || next >= bank.x + bank.width / 2) {
    p.sand = null;
    p.y = surface;
    p.vy = input.jump ? 14.3 : 12;
    p.burst = { x: p.x, y: surface, at: input.elapsed };
    p.sandSpeed = input.jump ? 7.5 : 10;
    p.vx = p.sandSpeed;
    p.buffer = 0;
    p.isAirJumpUsed = false;
    return true;
  }
  const depth = 1.65 * Math.min(1, age * 5, (bank.x + bank.width / 2 - next) / 2);
  p.vy = (surface - depth - p.y) / dt;
  return false;
}

export function tickBells(bells, elapsed, p) {
  let isRinging = false;
  for (const bell of bells) {
    if (bell.openedAt === null && p?.struckDrum === bell.drum && p.vy > 0 && overlapsDepth(p, bell) && Math.abs(p.x - bell.x) < 4.4 &&
        p.y + 2 >= bell.y && p.y < bell.y) {
      bell.openedAt = elapsed;
      isRinging = true;
    }
    bell.keys.forEach((key, i) => {
      key.revealAt = bell.openedAt === null ? null : bell.openedAt + .16 * (i + 1);
      key.isEnabled = key.revealAt !== null && elapsed >= key.revealAt;
    });
  }
  return isRinging;
}

export function windSpeed(w, time) {
  return w.phase == null ? 7.2 : 7.6 + 1.4 * Math.sin(time * 2 + w.phase);
}
