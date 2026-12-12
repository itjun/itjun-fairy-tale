import { WEAPONS } from '../../shared/adventure-catalog.js';
import { BURST_SKILLS } from '../../shared/combat-catalog.js';

export function newGrowth() { return { collected:0, power:0, hearts:0 }; }
export function isValidGrowth(g) {
  return g === undefined || !!g && Number.isInteger(g.collected) && g.collected >= 0 && g.collected < 4 && ['power','hearts'].every(key => Number.isInteger(g[key]) && g[key] >= 0 && g[key] <= 100);
}
export function grow(adventure, survival, kind, amount = 1) {
  if (!survival || survival.phase !== 'alive') return false;
  const g = adventure.growth ||= newGrowth();
  if (kind === 'heart') {
    const gained = Math.min(amount, 100 - g.hearts, Math.floor((2100-survival.maxHp)/20));
    if (gained <= 0) return false;
    survival.maxHp += gained * 20;
    survival.hp += gained * 20; survival.revision++; g.hearts += gained;
  } else if (kind === 'power') g.power = Math.min(100, g.power + amount);
  else return false;
  adventure.revision++; return true;
}
export function collectGrowth(adventure, survival) {
  const g = adventure.growth ||= newGrowth();
  g.collected++;
  if (g.collected < 4) return false;
  g.collected = 0; grow(adventure,survival,'heart'); grow(adventure,survival,'power'); return true;
}
export function attackDamage(id, power = 0, rank = 1) {
  const base = WEAPONS[id]?.damage ?? BURST_SKILLS[id]?.damage;
  if (!base) return 1;
  return Math.max(1, Math.round(base * (1 + power * 0.1 + (rank - 1) * 0.2)));
}
export function weaponDamage(id, power = 0, rank = 1) { return attackDamage(id, power, rank); }
