import { newAdventure } from './adventure.js';
import { WEAPONS, UPGRADES } from '../../shared/adventure-catalog.js';
import { BURST_SKILLS, activeSkill } from '../../shared/combat-catalog.js';
import { grantActiveSkill } from './magic.js';

// 基础武器三选一；主动技能可选一件；被动最多两件。
const RECOMMENDED = {
  dad: { weapons:['lightblade'], skills:['blade'], upgrades:['armor','safeLanding'] },
  mom: { weapons:['moonblade'], skills:['bubble'], upgrades:['frost','petal'] },
  sister: { weapons:['boomerang'], skills:['stars'], upgrades:['rapid','magnet'] },
  little: { weapons:['moonblade'], skills:['flame'], upgrades:['feather','safeLanding'] },
};
export const EXPLORATION_UPGRADES = new Set(['double','split','fan','seek','returnSplit','bloom','companion','linger']);
export function recommendedStarter(character) { return structuredClone(RECOMMENDED[character] || RECOMMENDED.sister); }
export function isValidStarter(build) {
  const isList=(items,catalog,min,max)=>Array.isArray(items)&&items.length>=min&&items.length<=max&&new Set(items).size===items.length&&items.every(id=>Object.hasOwn(catalog,id));
  if (!build || !isList(build.weapons, WEAPONS, 1, 1)) return false;
  if (!isList(build.upgrades, UPGRADES, 0, 2)) return false;
  if (build.upgrades.some(id => EXPLORATION_UPGRADES.has(id))) return false;
  if (build.upgrades.some(id => UPGRADES[id].weapon && !build.weapons.includes(UPGRADES[id].weapon))) return false;
  if (build.upgrades.some(id => UPGRADES[id].skill && !(build.skills || []).includes(UPGRADES[id].skill))) return false;
  const skills = build.skills || [];
  if (!Array.isArray(skills) || skills.length > 1 || new Set(skills).size !== skills.length) return false;
  if (skills.some(id => !activeSkill(id))) return false;
  return true;
}
export function starterAdventure(seed,build) {
  if(!isValidStarter(build))return null;
  const adventure=newAdventure(seed);
  adventure.weapons=[...build.weapons];
  adventure.attackBindings=[build.weapons[0],null,null];
  adventure.upgrades=Object.fromEntries(build.upgrades.map(id=>[id,1]));
  adventure.loadouts=[{weapon:build.weapons[0],weapons:[...build.weapons],upgrades:[...build.upgrades]}];
  for (const id of build.skills || []) grantActiveSkill(adventure, id, { rank: 1 });
  adventure.starter = structuredClone({ weapons: build.weapons, skills: [...(build.skills || [])], upgrades: build.upgrades });
  return adventure;
}

export const STARTER_ACTIVE_SKILLS = Object.freeze({ ...BURST_SKILLS });
