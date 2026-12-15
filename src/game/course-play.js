import { newAdventure } from './adventure.js';
import { COURSE_ATTACKS, INITIAL_HP, migrateSurvival } from './characters.js';
import { fireWave } from './combat.js';

export const THROW_RELEASE = .15;

// 镜头会跟着姐姐跑，出手后仍按眼前的屏幕边缘决定折返点。
export function aimSisterThrow(wave, { left, right, top, bottom }) {
  wave.viewTop = top;
  wave.viewBottom = bottom;
  wave.turnX = wave.direction > 0 ? right : left;
  wave.remaining = Math.max(0, (wave.turnX - wave.x) * wave.direction);
}

// 只调整去程的高度，横向一直向前。保留原来的 slope 区分彩虹三发和姐姐手中的那一把。
export function trackSisterTarget(wave, enemies, dt) {
  let target, nearest = Infinity;
  for (const enemy of enemies) {
    if (enemy.isDefeated || enemy.isHidden || enemy.isDormant || wave.hitIds.has(enemy.id)) continue;
    const dx = (enemy.x - wave.x) * wave.direction;
    const y = enemy.y + enemy.height / 2;
    if (dx <= 0 || dx > wave.remaining || y < wave.viewBottom || y > wave.viewTop) continue;
    if (enemy.id === wave.targetId) {
      target = enemy;
      break;
    }
    // 彩虹三发优先找各自飞行方向上的小怪。
    const dy = y - wave.y - dx * wave.slope;
    const distance = dx * dx + dy * dy;
    if (distance < nearest) {
      nearest = distance;
      target = enemy;
    }
  }
  wave.targetId = target?.id ?? null;
  let slope = wave.slope;
  if (target) {
    const dx = Math.max(.5, Math.abs(target.x - wave.x));
    slope = Math.max(-1.5, Math.min(1.5, (target.y + target.height / 2 - wave.y) / dx));
  }
  const previous = wave.trackingSlope ?? wave.slope;
  wave.trackingSlope = slope + (previous - slope) * Math.exp(-32 * dt);
}

// 沿用旧存档的外层格式，六张跳台图只继承彩虹的有效游玩时间。
export function courseAdventure(seed, saved) {
  const adventure = newAdventure(seed);
  adventure.rainbowRemaining = Number.isFinite(saved?.rainbowRemaining)
    ? Math.max(0, Math.min(15, saved.rainbowRemaining)) : 0;
  return adventure;
}

export function courseSurvival(saved) {
  const state = migrateSurvival(saved);
  if (state.phase === 'alive') state.hp = Math.max(1, Math.round(INITIAL_HP * state.hp / state.maxHp));
  return { ...state, maxHp: INITIAL_HP, attacks: 0, shieldRemaining: 0 };
}

export function fireCourseAttack(player, elapsed, bounds, character, rainbow) {
  const shot = fireWave(player, elapsed, bounds);
  if (!shot) return [];
  const { kind } = COURSE_ATTACKS[character];
  const base = { ...shot, kind, firingWeapon: kind, isCourseShot: true, damage: 24 };
  if (kind === 'blade') return [{ ...base, isPiercing: true, radius: rainbow ? 1.55 : .65 }];
  return (rainbow ? [-.25, 0, .25] : [0]).map(angle => {
    const wave = { ...base, slope: Math.sin(angle), hitIds: new Set() };
    if (kind === 'bubble') return { ...wave, speed: 15, burstRadius: 3.8, isFloral: true };
    if (kind === 'boomerang') {
      aimSisterThrow(wave, bounds);
      return { ...wave, speed: Math.max(40, wave.speed), radius: .8, isPiercing: true, isWindingUp: true };
    }
    return { ...wave, speed: 20, radius: .7, remaining: 40, flightBounds: { ...bounds },
      headingX: wave.direction * Math.cos(angle), headingY: Math.sin(angle), targetId: null };
  });
}
