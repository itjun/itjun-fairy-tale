import { BASIC_WEAPONS, WEAPONS } from '../../shared/adventure-catalog.js';
import { activeSkill } from '../../shared/combat-catalog.js';

// 2026-12-11 起只留一个武器键：J 攻击当前武器，K 放主动技能，L 互动，Q 换到下一把武器。
// 三把基础武器随时可切，不必先捡到；捡到同种才叠发射数与伤害。
export const ATTACK_KEYS = Object.freeze([
  { pad: 'X', keyboard: 'J', code: 'KeyJ', action: 'attack' },
  { pad: 'Y', keyboard: 'K', code: 'KeyK', action: 'spell' },
  { pad: 'B', keyboard: 'L', code: 'KeyL', action: 'use' },
]);
export const SWITCH_KEY = Object.freeze({ pad: 'RB', keyboard: 'Q', code: 'KeyQ', action: 'switch' });

// 键盘上真正会被游戏接住的键只有这一张清单：方向、空格、WASD、J/K/L、Q、Esc/P。
// 清单之外的键一律不响应，也不多加键——孩子记不住多余的键。
export const HANDLED_KEYS = Object.freeze([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
  'KeyA', 'KeyD', 'KeyW', 'KeyS',
  'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'Escape', 'KeyP',
]);

export function attackItem(id) {
  if (Object.hasOwn(WEAPONS, id)) return WEAPONS[id];
  return activeSkill(id);
}

export function ownedAttacks(adventure) {
  return [...(adventure?.weapons || []), ...(adventure?.magic?.equipped || [])];
}

// 本局已捡到的武器（叠层与首领加厚仍按这份清单）。
export function ownedWeapons(adventure) {
  const owned = adventure?.weapons || [];
  return [...new Set(owned.filter(id => WEAPONS[id]))];
}

// 游玩中可切换的武器：三把基础武器固定顺序，开局就能轮换。
export function switchableWeapons() {
  return [...BASIC_WEAPONS];
}

// 当前手上的武器：第一格记的就是它；记丢了就用已捡到的第一把，再不行用弯刀。
export function currentWeapon(adventure) {
  const bound = adventure?.attackBindings?.[0];
  if (WEAPONS[bound]) return bound;
  return ownedWeapons(adventure)[0] || 'moonblade';
}

export function attackBindings(adventure) {
  if (adventure.attackBindings) return adventure.attackBindings;
  const loadout = adventure.loadouts[0];
  // 主动技能不进武器键位；只从武器库还原当前武器。
  const legacy = [loadout.weapon, ...(loadout.weapons || [])].filter(id => WEAPONS[id]);
  const ordered = [...new Set(legacy)];
  return ATTACK_KEYS.map((_, index) => ordered[index] ?? null);
}

export function isValidAttackBindings(bindings, adventure) {
  if (bindings === undefined) return true;
  if (!Array.isArray(bindings) || bindings.length !== ATTACK_KEYS.length) return false;
  const [weapon, second, third] = bindings;
  // 当前武器可以是三把基础武器里任意一把，不必已经进本局武器库。
  if (!weapon || !WEAPONS[weapon]) return false;
  // 旧档第二、三格可能还放着别的武器或大招，迁移时收进武器库，这里先放行。
  const owned = ownedAttacks(adventure);
  if (second !== null && !owned.includes(second)) return false;
  if (third !== null && !owned.includes(third)) return false;
  return true;
}

// 按一下换到下一把基础武器（循环）。三把随时能切。
export function switchWeapon(adventure, direction = 1) {
  const list = switchableWeapons();
  if (list.length < 2) return null;
  const index = list.indexOf(currentWeapon(adventure));
  const from = index < 0 ? 0 : index;
  const next = list[(from + direction + list.length) % list.length];
  adventure.attackBindings = [next, null, null];
  adventure.revision++;
  return next;
}
