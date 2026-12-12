import { useEffect, useRef, useState } from 'react';
import { WEAPONS, UPGRADES, CATEGORY_LABELS, upgradeCategory } from '../../shared/adventure-catalog.js';
import { SPELLS, BURST_SKILLS, activeSkill } from '../../shared/combat-catalog.js';
import { isValidStarter, EXPLORATION_UPGRADES } from './starter-build.js';
import { trapFocus } from './AdventurePanels.jsx';

const ACTIVE_POOL = Object.freeze({ ...BURST_SKILLS, ...SPELLS });
const PASSIVE_TABS = Object.keys(CATEGORY_LABELS);

export function StarterPicker({ build, locked = [], onConfirm, onClose }) {
  const [draft, setDraft] = useState(() => {
    const next = structuredClone(build);
    next.skills = Array.isArray(next.skills) ? next.skills : [];
    return next;
  });
  const [tab, setTab] = useState('weapons');
  const root = useRef(null), isConfirmed = useRef(false);
  useEffect(() => { root.current?.focus(); }, []);

  const isWeapons = tab === 'weapons';
  const isActive = tab === 'active';
  const isPassive = PASSIVE_TABS.includes(tab);

  let items = [];
  if (isWeapons) items = Object.entries(WEAPONS);
  else if (isActive) items = Object.entries(ACTIVE_POOL);
  else items = Object.entries(UPGRADES).filter(([id]) => !EXPLORATION_UPGRADES.has(id) && upgradeCategory(id) === tab);

  function toggle(id) {
    setDraft(previous => {
      if (isWeapons) {
        const next = { ...previous, weapons: [id] };
        next.upgrades = next.upgrades.filter(value => !UPGRADES[value].weapon || next.weapons.includes(UPGRADES[value].weapon));
        return next;
      }
      if (isActive) {
        const list = previous.skills || [];
        const skills = list.includes(id) ? [] : [id];
        const next = { ...previous, skills };
        next.upgrades = next.upgrades.filter(value => !UPGRADES[value].skill || skills.includes(UPGRADES[value].skill));
        return next;
      }
      const list = previous.upgrades;
      if (!list.includes(id) && list.length >= 2) return previous;
      return { ...previous, upgrades: list.includes(id) ? list.filter(value => value !== id) : [...list, id] };
    });
  }

  function selectedLabel(id) {
    if (isWeapons) return draft.weapons.includes(id);
    if (isActive) return (draft.skills || []).includes(id);
    return draft.upgrades.includes(id);
  }

  function unavailable(id, item) {
    if (item.weapon && !draft.weapons.includes(item.weapon)) return `需先选${WEAPONS[item.weapon].shortName}`;
    if (item.skill && !(draft.skills || []).includes(item.skill)) return `需先选${activeSkill(item.skill)?.shortName || activeSkill(item.skill)?.name}`;
    return '';
  }

  function lockKey(id) {
    if (isWeapons) return `weapon:${id}`;
    if (isActive) return `spell:${id}`;
    return `upgrade:${id}`;
  }

  function pickText(id, item, isSelected, isLocked, why) {
    if (isLocked) return '集满画册解锁';
    if (isSelected) return '已选';
    if (why) return why;
    if (isPassive && !isSelected && draft.upgrades.length >= 2) return '先取下一项';
    if (isActive && !isSelected && (draft.skills || []).length >= 1) return '先取下再换';
    return '选这个';
  }

  const skillNames = (draft.skills || []).map(id => activeSkill(id)?.shortName || activeSkill(id)?.name).join('、') || '还没选';
  const upgradeNames = draft.upgrades.map(id => UPGRADES[id].name).join('、') || '还没选';

  return <div className="starter-picker-overlay"><section ref={root} tabIndex={-1} className="starter-picker" role="dialog" aria-modal="true" aria-labelledby="starter-title" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); if (!event.repeat) onClose(); return; } if (event.repeat && [' ', 'Enter'].includes(event.key)) event.preventDefault(); trapFocus(event); }}>
    <header><h2 id="starter-title">自己搭配初始本领</h2><p>选 1 把基础武器，最多 1 个主动技能、2 个被动本领。探索里还能继续叠。</p></header>
    <div className="starter-selection" aria-live="polite">
      <span>武器 {draft.weapons.length}/1：{draft.weapons.map(id => WEAPONS[id].shortName).join('、') || '还没选'}</span>
      <span>主动 {(draft.skills || []).length}/1：{skillNames}</span>
      <span>被动 {draft.upgrades.length}/2：{upgradeNames}</span>
    </div>
    <nav aria-label="初始搭配分类">
      <button aria-pressed={tab === 'weapons'} onClick={() => setTab('weapons')}>武器</button>
      <button aria-pressed={tab === 'active'} onClick={() => setTab('active')}>主动技能</button>
      {PASSIVE_TABS.map(id => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>被动·{CATEGORY_LABELS[id]}</button>)}
    </nav>
    <div className="starter-options">{items.map(([id, item]) => {
      const isSelected = selectedLabel(id);
      const why = unavailable(id, item);
      const isLocked = locked.includes(lockKey(id));
      const isFull = isPassive && !isSelected && draft.upgrades.length >= 2;
      return <button key={id} aria-pressed={isSelected} disabled={isLocked || !!why || isFull} onClick={() => toggle(id)}>
        <img src={`./assets/${item.image}.webp`} alt="" />
        <strong>{item.name}</strong>
        <small>{item.hint}</small>
        <em>{pickText(id, item, isSelected, isLocked, why)}</em>
      </button>;
    })}</div>
    <footer>
      <button className="paper-action" data-gamepad-back onClick={onClose}>返回</button>
      <button className="paper-action" disabled={!isValidStarter(draft)} onClick={() => { if (isConfirmed.current || !isValidStarter(draft)) return; isConfirmed.current = true; onConfirm(draft); }}>选好了，去试试</button>
    </footer>
  </section></div>;
}
