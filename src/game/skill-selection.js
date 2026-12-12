import { SPELLS, BURST_SKILLS, activeSkill, isBurstSkill, isChargeSpell } from '../../shared/combat-catalog.js';
import { burstCooldownRemaining, isBurstReady } from './magic.js';

// 2026-12-11：K 只放主动技能（冷却爆发技 + 充能大招）；被动本领不进选技面板。
export function skillOptions(adventure) {
  const magic = adventure?.magic || {};
  return Object.keys(magic.ranks || {}).filter(id => activeSkill(id)).map(id => {
    const def = activeSkill(id);
    if (isBurstSkill(id)) {
      const cool = burstCooldownRemaining(magic, id);
      return {
        id, kind: 'active', mode: 'cooldown', name: def.name, image: def.image, hint: def.hint,
        rank: magic.ranks[id], charge: 0, chargeMax: 0, cooldown: cool, cooldownMax: def.cooldown,
        isReady: isBurstReady(magic, id), isEquipped: !!magic.equipped?.includes(id),
      };
    }
    return {
      id, kind: 'active', mode: 'charge', name: def.name, image: def.image, hint: def.hint,
      rank: magic.ranks[id], charge: magic.charges?.[id] || 0, chargeMax: SPELLS[id].charge,
      cooldown: 0, cooldownMax: 0,
      isReady: !!magic.ready?.includes(id), isEquipped: !!magic.equipped?.includes(id),
    };
  });
}

// 当前选中的主动技能；没选或已经失效时按第一个学会的算。
export function selectedSkillId(adventure) {
  const id = adventure?.magic?.selected;
  if (id && skillOptions(adventure).some(option => option.id === id)) return id;
  return adventure?.magic?.equipped?.[0] || null;
}

export function selectSkill(adventure, id) {
  if (!adventure) return false;
  const option = skillOptions(adventure).find(item => item.id === id);
  if (!option) return false;
  adventure.magic ||= {};
  adventure.magic.selected = id;
  adventure.revision = (adventure.revision || 0) + 1;
  return true;
}

// 按 K 时为什么放不出来：按现有蓄能与冷却规则说清楚，不静默失败。
export function skillUnavailableMessage(adventure, { isBusy = false, isCasting = false } = {}) {
  const magic = adventure?.magic || {};
  const id = selectedSkillId(adventure);
  if (!id) return '还没有主动技能，先去领一个奖励吧。';
  if (isCasting) return '上一个还在放，等它结束。';
  if (isBusy) return '武器还没飞完，等一下再按。';
  if (magic.gap > 0) return '刚放过，等一下再按。';
  if (isBurstSkill(id)) {
    const left = burstCooldownRemaining(magic, id);
    if (left > 0) return `${BURST_SKILLS[id].name} 还在冷却，大约 ${Math.ceil(left)} 秒。`;
    return `${BURST_SKILLS[id].name} 现在放不了。`;
  }
  if (isChargeSpell(id) && !magic.ready?.includes(id)) return `${SPELLS[id].name} 还没蓄满，先打中怪物。`;
  return `${activeSkill(id).name} 现在放不了。`;
}
