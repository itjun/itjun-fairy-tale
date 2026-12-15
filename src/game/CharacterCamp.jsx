import { useLayoutEffect, useRef } from 'react';
import { Check } from '@phosphor-icons/react';
import { CHARACTERS, COURSE_ATTACKS, INITIAL_LIVES } from './characters.js';
import { ConfirmAction, DeparturePage } from './DeparturePage.jsx';
import './characters.css';

export function CharacterCamp({ character, onSelect, onBack, onStart }) {
  const page = useRef(null);
  useLayoutEffect(() => {
    page.current?.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }, []);

  return <DeparturePage pageRef={page} title="选角色" backLabel="回地图" onBack={onBack} className="family-page">
    <div className="family-grid" aria-label="选择角色">
      {Object.entries(CHARACTERS).map(([id, person]) => {
        const selected = id === character;
        return <button key={id} className="family-portrait" data-character={id} aria-pressed={selected} tabIndex={selected ? 0 : -1}
          onFocus={() => { if (!selected) onSelect(id); }}
          onClick={event => {
            if (!selected) onSelect(id);
            else if (event.detail === 0) onStart();
          }}>
          <span className="portrait-crop"><img src={`./assets/${person.image}.webp`} alt="" /></span>
          <span className="portrait-name"><strong>{person.name}</strong>
            {selected && <small><Check weight="bold" />{COURSE_ATTACKS[id].name}</small>}
          </span>
        </button>;
      })}
    </div>
    <footer className="departure-footer">
      <p className="departure-preview">{COURSE_ATTACKS[character].hint} · {INITIAL_LIVES} 条命</p>
      <ConfirmAction className="character-depart-action" onClick={onStart}>出发</ConfirmAction>
    </footer>
  </DeparturePage>;
}
