import { randomGenerator } from '../../shared/random.js';
import { heal, resourcesFor } from './expedition.js';
import { grow } from './growth.js';
import { addLife } from './characters.js';
import { UPGRADES } from '../../shared/adventure-catalog.js';

// 2026-12-11：生存、辅助、加强类道具改成游玩中发放。每五只普通小怪掉一份，一章最多四份。
export const LOOT_EVERY = 5;
export const LOOT_MAX = 4;
export const LIFE_CHOICES = {
  heal: { name: '回血药包', hint: '恢复当前血量 50', image: 'supply-medkit', category: 'survival' },
  heart: { name: '血量长大', hint: '血量上限 +20，同时回血 +20', image: 'collectible-heart', category: 'survival' },
  life: { name: '生命血瓶', hint: '增加 1 条命', image: 'life-potion', category: 'survival' },
  reserve: { name: '备用补给', hint: '存一份，非致命受伤后回血 +50', image: 'icecream', category: 'utility' },
  skill: { name: '彩笔本领', hint: '学会一个生存、辅助或加强的本领', image: 'collectible-star', category: 'utility' },
};

// 可以现学的本领：没满级、不是别的武器专属、画册里也没锁着。
export function skillPool(adventure) {
  return Object.entries(UPGRADES).filter(([id, item]) =>
    (adventure.upgrades?.[id] || 0) < (item.maxRank || 1)
    && (!item.weapon || (adventure.weapons || []).includes(item.weapon))
    && !adventure.locked?.includes(`upgrade:${id}`));
}

export function newCombatLoot() { return { drops: [], misses: 0, pendingId: null }; }

export function rollCombatLoot(loot, world, enemy, player, adventure) {
  // 每五只普通小怪掉一份；首领、分裂出来的和召唤出来的不掉。
  if (enemy.isBoss || enemy.parentId || enemy.isSummoned || loot.drops.length >= LOOT_MAX || loot.drops.some(d => d.enemyId === enemy.id)) return null;
  loot.misses++;
  if (loot.misses < LOOT_EVERY) return null;
  const random = randomGenerator((world.seed ^ Math.imul(enemy.id, 2654435761)) >>> 0);
  const pool = skillPool(adventure || { upgrades: {}, weapons: [] });
  const skill = pool.length ? pool[Math.floor(random() * pool.length)][0] : undefined;
  const platform = world.platforms.filter(p => !p.isMoving && !p.isCrumbling && p.isEnabled !== false && p.y <= enemy.y + 1 && Math.abs(p.x - enemy.x) < p.width / 2 + 4).sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))[0] || player.safe;
  const offsetX = Math.max(-platform.width / 2 + .5, Math.min(platform.width / 2 - .5, enemy.x - platform.x));
  const drop = { enemyId: enemy.id, platformId: platform.id, offsetX, choice: null };
  if (skill) drop.skill = skill;
  loot.drops.push(drop); loot.misses = 0; return drop;
}
export function lootPosition(world, drop) { const p = world.platforms[drop.platformId]; return { x: p.x + drop.offsetX, y: p.y + 1 }; }
export function nearbyLoot(loot, world, player) {
  return loot?.drops.find(drop => { const p = lootPosition(world, drop); return drop.choice === null && !drop.isDeferred && Math.hypot(p.x - player.x, p.y - player.y - 1) < 3; });
}
export function canChooseLife(id, adventure, survival) {
  if (survival.phase !== 'alive') return false;
  if (id === 'heal') return survival.hp < survival.maxHp;
  if (id === 'heart') return survival.maxHp < 2100;
  // 血瓶可以一直叠加，不设上限；999 只是存档格式的上限。
  if (id === 'life') return survival.lives < 999;
  if (id === 'reserve') return !adventure.resources?.reserveHearts;
  return id === 'skill' && skillPool(adventure).length > 0;
}
export function chooseLifeLoot(loot, adventure, survival, enemyId, id) {
  const drop = loot.drops.find(d => d.enemyId === enemyId);
  if (loot.pendingId !== enemyId || !drop || drop.choice !== null || !canChooseLife(id, adventure, survival)) return false;
  if (id === 'heal') heal(survival, 50);
  else if (id === 'heart') grow(adventure, survival, 'heart');
  else if (id === 'life') addLife(survival);
  else if (id === 'reserve') resourcesFor(adventure).reserveHearts = 50;
  else if (id === 'skill') {
    const pool = skillPool(adventure);
    const key = pool.some(([name]) => name === drop.skill) ? drop.skill : pool[0]?.[0];
    if (!key) return false;
    adventure.upgrades[key] = (adventure.upgrades[key] || 0) + 1;
    const loadout = adventure.loadouts?.[0];
    if (loadout && !loadout.upgrades.includes(key)) loadout.upgrades.push(key);
  }
  drop.choice = id; loot.pendingId = null; adventure.revision++; return true;
}
export function isValidCombatLoot(loot, world, defeatedIds) {
  if (loot === undefined) return true;
  if (!loot || !Array.isArray(loot.drops) || loot.drops.length > LOOT_MAX || new Set(loot.drops.map(d => d?.enemyId)).size !== loot.drops.length || !Number.isInteger(loot.misses) || loot.misses < 0 || loot.misses > 18) return false;
  if (!loot.drops.every(d => { const e = world.enemies[d?.enemyId - 1], p = world.platforms[d?.platformId]; return e && !e.isBoss && !e.parentId && defeatedIds.includes(d.enemyId) && p && !p.isMoving && !p.isCrumbling && Number.isFinite(d.offsetX) && Math.abs(d.offsetX) <= p.width / 2 && (d.isDeferred === undefined || typeof d.isDeferred === 'boolean') && (d.skill === undefined || Object.hasOwn(UPGRADES, d.skill)) && (d.choice === null || Object.hasOwn(LIFE_CHOICES, d.choice)); })) return false;
  return loot.pendingId === null || loot.drops.some(d => d.enemyId === loot.pendingId && d.choice === null && !d.isDeferred);
}
