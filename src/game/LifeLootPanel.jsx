import { useEffect, useRef } from 'react';
import { LIFE_CHOICES, canChooseLife } from './combat-loot.js';
import { UPGRADES, upgradeCategory } from '../../shared/adventure-catalog.js';
import { trapFocus } from './AdventurePanels.jsx';

// 小怪留下的补给：生存、辅助、加强各一类，点一下就领走。
const CATEGORY_TEXT = { survival: '生存', utility: '辅助', attack: '加强', resource: '资源' };
const UNAVAILABLE = { heal: '生命已满', heart: '已到上限', life: '血瓶已达上限', reserve: '已存一份', skill: '没有可学的本领' };
export function LifeLootPanel({ enemyId, survival, adventure, skill, onChoose, onLeave, onExit }) {
  const root = useRef(null), isConfirmed = useRef(false);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  function claim(id) {
    if (isConfirmed.current || !canChooseLife(id, adventure, survival)) return;
    isConfirmed.current = true;
    if (!onChoose(enemyId, id)) isConfirmed.current = false;
  }
  const learned = skill ? UPGRADES[skill] : null;
  const options = Object.entries(LIFE_CHOICES).map(([id, item]) => {
    if (id !== 'skill' || !learned) return { id, ...item };
    return { id, name: learned.name, hint: learned.hint, image: learned.image, category: upgradeCategory(skill) };
  });
  return <section ref={root} tabIndex={-1} className="reward-panel life-loot-panel" role="dialog" aria-modal="true" aria-labelledby="life-loot-title" onKeyDown={event => { if (event.repeat && [' ', 'Enter'].includes(event.key)) event.preventDefault(); trapFocus(event); }}>
    <div className="reward-heading"><h2 id="life-loot-title">小怪留下了补给，选一份吧</h2><p>血量 {survival.hp} / {survival.maxHp}　血瓶 ×{survival.lives}</p><progress aria-label="选择补给时的玩家血量" value={survival.hp} max={survival.maxHp} /><small>点一下就领走。先放这里，离开后回来还能选。</small></div>
    <div className="reward-choices">{options.map(({ id, name, hint, image, category }) => {
      const isAvailable = canChooseLife(id, adventure, survival);
      return <button className="reward-choice" data-category={category} key={id} disabled={!isAvailable} onClick={() => claim(id)}>
        <span className="reward-category">{CATEGORY_TEXT[category] || '加强'}</span>
        <strong className="reward-name">{name}</strong><img src={`./assets/${image}.webp`} alt="" /><span className="reward-copy"><span>{hint}</span></span><span className="reward-pick">{isAvailable ? '选这个' : UNAVAILABLE[id]}</span>
      </button>;
    })}</div>
    <footer><button data-gamepad-back onClick={() => onLeave(enemyId)}>先放这里</button><button onClick={onExit}>保存回花园</button></footer>
  </section>;
}
