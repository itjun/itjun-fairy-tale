import { WEAPONS } from '../../shared/adventure-catalog.js';
import { SPELLS } from '../../shared/combat-catalog.js';

// 2026-12-11 起只留一个武器键：J 攻击当前武器，K 放蓄满的大招，L 互动，Q 换到下一把武器。
// 武器不再绑到不同键位上，按 Q 在本局武器库里循环。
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
  return Object.hasOwn(SPELLS, id) ? SPELLS[id] : undefined;
}

export function ownedAttacks(adventure) {
  return [...(adventure?.weapons || []), ...(adventure?.magic?.equipped || [])];
}

// 本局能切换的武器，按获得的先后顺序排好。
export function ownedWeapons(adventure) {
  const owned = adventure?.weapons || [];
  return [...new Set(owned.filter(id => WEAPONS[id]))];
}

// 当前手上的武器：第一格记的就是它；记丢了就用库里第一把。
export function currentWeapon(adventure) {
  const list = ownedWeapons(adventure);
  const bound = adventure?.attackBindings?.[0];
  return list.includes(bound) ? bound : (list[0] || 'moonblade');
}

export function attackBindings(adventure) {
  if (adventure.attackBindings) return adventure.attackBindings;
  const loadout = adventure.loadouts[0];
  const legacy = [loadout.weapon, ...(loadout.weapons || []), ...(adventure.magic?.equipped || [])];
  const ordered = [...new Set(legacy)];
  return ATTACK_KEYS.map((_, index) => ordered[index] ?? null);
}

export function isValidAttackBindings(bindings, adventure) {
  if (bindings === undefined) return true;
  if (!Array.isArray(bindings) || bindings.length !== ATTACK_KEYS.length) return false;
  const [weapon, second, third] = bindings;
  if (!weapon || !WEAPONS[weapon] || !(adventure.weapons || []).includes(weapon)) return false;
  // 旧档第二、三格可能还放着别的武器或大招，迁移时收进武器库，这里先放行。
  const owned = ownedAttacks(adventure);
  if (second !== null && !owned.includes(second)) return false;
  if (third !== null && !owned.includes(third)) return false;
  return true;
}

// 按一下换到下一把（循环）。只有一把武器时不动。
export function switchWeapon(adventure, direction = 1) {
  const list = ownedWeapons(adventure);
  if (list.length < 2) return null;
  const index = list.indexOf(currentWeapon(adventure));
  const next = list[(index + direction + list.length) % list.length];
  adventure.attackBindings = [next, null, null];
  adventure.revision++;
  return next;
}
