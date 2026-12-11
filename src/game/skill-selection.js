import { SPELLS } from '../../shared/combat-catalog.js';
import { UPGRADES } from '../../shared/adventure-catalog.js';

// 2026-12-11 用户确认：K 是唯一的技能键，放「当前选中的技能」。
// 大招能按 K 放；本领与攻法是被动，一直生效，选中它们时按 K 会说明白。
export function skillOptions(adventure) {
  const magic = adventure?.magic || {};
  const spells = Object.keys(magic.ranks || {}).filter(id => SPELLS[id]).map(id => ({
    id, kind: 'spell', name: SPELLS[id].name, image: SPELLS[id].image, hint: SPELLS[id].hint,
    rank: magic.ranks[id], charge: magic.charges?.[id] || 0, chargeMax: SPELLS[id].charge,
    isReady: !!magic.ready?.includes(id), isEquipped: !!magic.equipped?.includes(id),
  }));
  const upgrades = Object.keys(adventure?.upgrades || {}).filter(id => UPGRADES[id]).map(id => ({
    id, kind: 'upgrade', name: UPGRADES[id].name, image: UPGRADES[id].image, hint: UPGRADES[id].hint,
    rank: adventure.upgrades[id], category: UPGRADES[id].category,
    charge: 0, chargeMax: 0, isReady: false,
  }));
  return [...spells, ...upgrades];
}

// 当前选中的技能；没选或已经失效时按第一个学会的大招算。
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
  if (!id) return '还没有技能，先去领一个奖励吧。';
  if (UPGRADES[id]) return UPGRADES[id].name + ' 是被动本领，一直生效，不用按。';
  if (isCasting) return '上一个还在放，等它结束。';
  if (isBusy) return '武器还没飞完，等一下再按。';
  if (magic.gap > 0) return '刚放过，等一下再按。';
  if (!magic.ready?.includes(id)) return SPELLS[id].name + ' 还没蓄满，先打中怪物。';
  return SPELLS[id].name + ' 现在放不了。';
}