import { useLayoutEffect, useRef } from 'react';
import { Check } from '@phosphor-icons/react';
import { CHARACTERS, COURSE_MAX_HP, COURSE_ATTACKS, INITIAL_LIVES } from './characters.js';
import { ConfirmAction, DeparturePage } from './DeparturePage.jsx';
import { FamilyPortrait } from './FamilyPortrait.jsx';
import { weaponSource } from './family-fire.js';
import './characters.css';

export function CharacterCamp({ character, isReplacing, isTown = false, onSelect, onBack, onStart }) {
  const page = useRef(null);
  useLayoutEffect(() => {
    page.current?.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }, []);

  return <DeparturePage pageRef={page} title={isTown ? '僵尸小镇 · 选角色' : '选角色'} backLabel="回地图" onBack={onBack} className={isTown ? 'family-page town-camp' : 'family-page'}>
    <div className="family-grid" role="group" aria-label="选择角色">
      {Object.entries(CHARACTERS).map(([id, person]) => {
        const isSelected = id === character;
        const attack = COURSE_ATTACKS[id];
        return <button key={id} className="family-portrait" data-character={id} aria-pressed={isSelected} tabIndex={isSelected ? 0 : -1}
          onFocus={() => { if (!isSelected) onSelect(id); }}
          onClick={event => {
            if (!isSelected) onSelect(id);
            else if (!isTown && event.detail === 0) onStart();
          }}>
          <strong className="portrait-name">{isSelected && <Check weight="bold" />}{person.name}</strong>
          <FamilyPortrait className="portrait-art" id={id} />
          <span className="portrait-stats">
            <span>血量 {attack.hp}<i><i style={{width: `${attack.hp / COURSE_MAX_HP * 100}%`}} /></i></span>
            {!isTown && <span>跳高 {attack.jump}%<i><i style={{width: `${attack.jump / COURSE_ATTACKS.little.jump * 100}%`}} /></i></span>}
          </span>
          <span className="portrait-weapon">
            <img src={weaponSource(attack)} alt="" />
            <strong>{attack.name}</strong>
            <small>基础伤害 <b>{attack.damage}</b> 点</small>
            <span className="portrait-rate">每 {attack.interval.toFixed(2)} 秒一发</span>
          </span>
        </button>;
      })}
    </div>
    <footer className="departure-footer">
      <p className="departure-preview">
        <span>{isTown ? '按住攻击，' + COURSE_ATTACKS[character].name + '会自动追打僵尸。' : COURSE_ATTACKS[character].hint}</span><span>{INITIAL_LIVES} 条命</span>
        {isReplacing && <span>{isTown ? '出发后，小镇从第一晚重新开始' : '出发后，六张地图都会重新开始'}</span>}
      </p>
      <ConfirmAction className="character-depart-action" onClick={onStart}>出发</ConfirmAction>
    </footer>
  </DeparturePage>;
}
