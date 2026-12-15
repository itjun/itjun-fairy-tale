// 地图里记下的是单武器血量：一把基础弯刀打一场首领大约 10 到 14 秒。
import { cycleModifiers } from './adventure-cycle.js';

// 2026-12-11 用户确认：血瓶可以一直叠加，命多了首领也要跟着变厚。
export const BOSS_LIVES_BASE = 5;   // 默认血瓶数，这一档不加厚
export const BOSS_LIVES_STEP = 0.02; // 每多 1 条命加厚 2%
export const BOSS_LIVES_CAP = 0.3;   // 命数带来的加厚最多 30%

export function bossBaseline(stage, cycle = 1) {
  if (stage.structure === 'course') return 336 + stage.index * 24;
  return Math.round((1200 + stage.worldIndex * 68) * cycleModifiers(cycle).health);
}

// 开战时根据绑定招式的最高单武器输出加厚，最多到 1.8 倍；命数另外加厚，最多 30%。
export function bossToughness(pressure, lives = BOSS_LIVES_BASE) {
  const piled = Math.max(1, Number.isFinite(pressure) ? pressure : 1);
  const weapon = Math.min(0.8, (piled - 1) * 0.18);
  const extra = Number.isFinite(lives) ? lives : BOSS_LIVES_BASE;
  const life = Math.min(BOSS_LIVES_CAP, Math.max(0, extra - BOSS_LIVES_BASE) * BOSS_LIVES_STEP);
  return 1 + weapon + life;
}

export function bossTargetHp(stage, pressure, cycle = 1, lives = BOSS_LIVES_BASE) {
  const baseline = bossBaseline(stage, cycle);
  return Math.max(baseline, Math.round(baseline * bossToughness(pressure, lives)));
}

// 存档校验用的上限：武器叠满、命也叠满时的血量。
export function bossMaxHp(stage, cycle = 1) {
  return bossTargetHp(stage, 100, cycle, BOSS_LIVES_BASE + BOSS_LIVES_CAP / BOSS_LIVES_STEP);
}
