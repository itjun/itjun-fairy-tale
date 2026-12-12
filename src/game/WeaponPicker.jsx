import { useEffect, useRef } from 'react';
import { WEAPONS } from '../../shared/adventure-catalog.js';
import { trapFocus } from './AdventurePanels.jsx';

// 暂停页换武器：三把基础武器都能点，等同游玩中按 Q 切到那把。
export function WeaponPicker({ weapons = [], current, onSelect, onClose }) {
  const root = useRef(null), isConfirmed = useRef(false);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  function choose(id) {
    if (isConfirmed.current) return;
    isConfirmed.current = true;
    if (!onSelect(id)) isConfirmed.current = false;
  }
  return <section ref={root} tabIndex={-1} className="reward-panel skill-picker weapon-picker" role="dialog" aria-modal="true" aria-labelledby="weapon-picker-title"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!event.repeat) onClose(); return; }
      if (event.repeat && [' ', 'Enter'].includes(event.key)) event.preventDefault();
      trapFocus(event);
    }}>
    <div className="reward-heading">
      <h2 id="weapon-picker-title">换一把武器</h2>
      <p>三把都能换，点一下就换上；游玩中按 Q 也能循环切换。</p>
    </div>
    <div className="reward-choices">
      {weapons.map(id => {
        const item = WEAPONS[id];
        if (!item) return null;
        return <button key={id} className="reward-choice" data-category="attack"
          aria-pressed={id === current} onClick={() => choose(id)}>
          <span className="reward-category">武器</span>
          <strong className="reward-name">{item.name}</strong>
          <img src={`./assets/${item.image}.webp`} alt="" />
          <span className="reward-copy"><span>{item.hint}</span></span>
          <span className="reward-pick">{id === current ? '正在用' : '换上它'}</span>
        </button>;
      })}
      {!weapons.length && <p className="option-note">还没有武器。</p>}
    </div>
    <footer><button data-gamepad-back onClick={onClose}>回到暂停</button></footer>
  </section>;
}
