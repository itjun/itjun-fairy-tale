import { PadKey } from '../input/PadKey.jsx';
import { attackItem } from './attack-bindings.js';
import { SPELLS } from '../../shared/combat-catalog.js';

// 单人键位：J 攻击当前武器，K 放蓄满的大招，Q 换到下一把武器。
export function KeyCap({ isGamepad, pad, keyboard }) {
  return isGamepad ? <PadKey name={pad} /> : <kbd>{keyboard}</kbd>;
}

export function WeaponSlot({ id, isGamepad }) {
  const item = attackItem(id);
  return <>
    <KeyCap isGamepad={isGamepad} pad="X" keyboard="J" />
    {item && <img src={`./assets/${item.image}.webp`} alt="" />}
    <span>{item?.shortName || item?.name || '武器'}</span>
  </>;
}

export function SpellSlot({ id, magic, isGamepad }) {
  const item = attackItem(id);
  const charge = item?.charge || 0;
  return <>
    <KeyCap isGamepad={isGamepad} pad="Y" keyboard="K" />
    {item && <img src={`./assets/${item.image}.webp`} alt="" />}
    <span>{item?.shortName || '大招'}
      {charge > 0 && <progress aria-label={`${item.name}能量`} value={magic?.charges?.[id] || 0} max={charge} />}
    </span>
  </>;
}

// K 是唯一的技能键：这里显示当前选中的技能（可能是大招，也可能是被动本领）。
export function SkillSlot({ option, magic, isGamepad }) {
  if (!option) return <><KeyCap isGamepad={isGamepad} pad="Y" keyboard="K" /><span>技能</span></>;
  const charge = SPELLS[option.id]?.charge || 0;
  return <>
    <KeyCap isGamepad={isGamepad} pad="Y" keyboard="K" />
    <img src={`./assets/${option.image}.webp`} alt="" />
    <span>{option.name}
      {charge > 0 && <progress aria-label={`${option.name}能量`} value={magic?.charges?.[option.id] || 0} max={charge} />}
    </span>
  </>;
}

export function SwitchSlot({ id, isGamepad }) {
  const item = attackItem(id);
  return <>
    <KeyCap isGamepad={isGamepad} pad="RB" keyboard="Q" />
    {item && <img src={`./assets/${item.image}.webp`} alt="" />}
    <span>换武器</span>
  </>;
}
