import { useEffect, useRef } from 'react';
import { trapFocus } from './AdventurePanels.jsx';

// 游玩中的主动技能选择：K 放的就是这里选中的（冷却爆发技或充能大招）。
const MODE_TEXT = { cooldown: '主动·冷却', charge: '主动·充能' };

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
      <h2 id="skill-picker-title">选一个主动技能</h2>
      <p>按 K 放的就是它，选好一直有效。</p>
      <small>冷却技按一下放一波；充能大招要先打中怪物蓄满。被动本领在「本领一览」里看。</small>
    </div>
    <div className="reward-choices">
      {options.map(option => <button key={option.id} className="reward-choice" data-category="attack"
        aria-pressed={option.id === selected} onClick={() => choose(option.id)}>
        <span className="reward-category">{MODE_TEXT[option.mode] || '主动'}</span>
        <strong className="reward-name">{option.name}</strong>
        <img src={`./assets/${option.image}.webp`} alt="" />
        <span className="reward-copy"><span>{option.hint}</span>
          {option.mode === 'charge' && <small>能量 {Math.round(option.charge)} / {option.chargeMax}</small>}
          {option.mode === 'cooldown' && <small>{option.cooldown > 0 ? `冷却 ${Math.ceil(option.cooldown)} 秒` : `冷却 ${option.cooldownMax} 秒`}</small>}
        </span>
        <span className="reward-pick">{option.id === selected ? '正在用' : option.isReady ? (option.mode === 'charge' ? '蓄满了' : '可以放') : (option.mode === 'charge' ? '还没蓄满' : '冷却中')}</span>
      </button>)}
      {!options.length && <p className="option-note">还没有主动技能，先去领奖励吧。</p>}
    </div>
    <footer><button data-gamepad-back onClick={onClose}>回到游戏</button>{onOverview && <button data-picker-overview onClick={onOverview}>看看本领</button>}<button onClick={onExit}>保存回花园</button></footer>
  </section>;
}
