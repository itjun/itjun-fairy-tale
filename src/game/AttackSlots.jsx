import { PadKey } from '../input/PadKey.jsx';
import { attackItem } from './attack-bindings.js';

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

export function SwitchSlot({ id, isGamepad }) {
  const item = attackItem(id);
  return <>
    <KeyCap isGamepad={isGamepad} pad="RB" keyboard="Q" />
    {item && <img src={`./assets/${item.image}.webp`} alt="" />}
    <span>换武器</span>
  </>;
}
