import { useEffect, useRef } from 'react';
import { trapFocus } from './AdventurePanels.jsx';

// 游玩中的技能选择：K 是唯一的技能键，这里选中的就是接下来按 K 放的。
// 2026-12-11 用户确认：打开时暂停，选完即回游戏；选中的技能一直有效。
const CATEGORY_TEXT = { spell: '大招', upgrade: '本领' };

export function SkillPicker({ options = [], selected, onSelect, onClose, onOverview, onExit }) {
  const root = useRef(null), isConfirmed = useRef(false);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  function choose(id) {
    if (isConfirmed.current) return;
    isConfirmed.current = true;
    if (!onSelect(id)) isConfirmed.current = false;
  }
  return <section ref={root} tabIndex={-1} className="reward-panel skill-picker" role="dialog" aria-modal="true" aria-labelledby="skill-picker-title"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!event.repeat) onClose(); return; }
      if (event.repeat && [' ', 'Enter'].includes(event.key)) event.preventDefault();
      trapFocus(event);
    }}>
    <div className="reward-heading">
      <h2 id="skill-picker-title">选一个技能</h2>
      <p>按 K 放的就是它，选好一直有效。</p>
      <small>大招要打中怪物才蓄满；本领和攻法是一直生效的被动，按 K 不用管。</small>
    </div>
    <div className="reward-choices">
      {options.map(option => <button key={option.id} className="reward-choice" data-category={option.kind === 'spell' ? 'attack' : 'survival'}
        aria-pressed={option.id === selected} onClick={() => choose(option.id)}>
        <span className="reward-category">{CATEGORY_TEXT[option.kind]}</span>
        <strong className="reward-name">{option.name}</strong>
        <img src={`./assets/${option.image}.webp`} alt="" />
        <span className="reward-copy"><span>{option.hint}</span>
          {option.kind === 'spell' && <small>能量 {Math.round(option.charge)} / {option.chargeMax}</small>}</span>
        <span className="reward-pick">{option.id === selected ? '正在用' : option.kind === 'spell' ? (option.isReady ? '蓄满了' : '还没蓄满') : '一直生效'}</span>
      </button>)}
      {!options.length && <p className="option-note">还没有学会技能，先去领奖励吧。</p>}
    </div>
    <footer><button data-gamepad-back onClick={onClose}>回到游戏</button>{onOverview && <button data-picker-overview onClick={onOverview}>看看本领</button>}<button onClick={onExit}>保存回花园</button></footer>
  </section>;
}