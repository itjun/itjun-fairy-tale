import { FamilyPortrait } from './FamilyPortrait.jsx';
import { useLayoutEffect, useRef } from 'react';
import { ArrowCounterClockwise, GearSix, House, MapTrifold, Play } from '@phosphor-icons/react';
import { navigate } from '../input/gamepad.js';
import { trapFocus } from './AdventurePanels.jsx';
import { formatPlaytime } from '../playtime.js';
import { CHARACTERS, COURSE_ATTACKS } from './characters.js';
import './pause-book.css';

function PauseStatus({ stats }) {
  if (!stats?.survival || !stats.adventure) return null;
  const survival = stats.survival;
  const person = CHARACTERS[survival.character] || CHARACTERS.sister;
  return <div className="pause-status" aria-label="角色状态">
    <div className="pause-status-hero">
      <FamilyPortrait id={survival.character} />
      <div>
        <strong>{person.name}</strong>
        <small>{COURSE_ATTACKS[survival.character].name}</small>
        <span>命 {survival.lives}　血 {survival.hp} / {survival.maxHp}</span>
      </div>
    </div>
  </div>;
}

export function PauseBook({ game, stats, focusOnOpen, hasAdventure, error, onResume, onWorlds, onGarden, onRestart, onTool }) {
  const book = useRef(null);
  const photo = useRef(null);

  useLayoutEffect(() => {
    // 等存档恢复后的角色和机关绘制完毕，再从同一台相机取景。
    const frame = requestAnimationFrame(() => game.copyPauseFrame(photo.current));
    return () => cancelAnimationFrame(frame);
  }, [game]);

  useLayoutEffect(() => {
    const action = focusOnOpen.current || 'resume';
    const entry = book.current.querySelector(`[data-pause-action="${action}"]`);
    (entry || book.current.querySelector('button')).focus({ preventScroll: true });
  }, [focusOnOpen]);

  function keyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onResume();
    } else if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      navigate(book.current, event.key.slice(5).toLowerCase());
    } else if (event.repeat && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
    } else {
      trapFocus(event);
    }
  }

  return <section className="pause-book" ref={book} role="dialog" aria-modal="true"
    aria-labelledby="pause-title" data-gamepad-page="pause" onKeyDown={keyDown}>
    <div className="pause-photo-page">
      <div className="pause-print">
        <canvas ref={photo} role="img" aria-label="暂停时角色所在的关卡画面" />
        <button className="pause-resume" data-pause-action="resume" data-gamepad-resume
          data-gamepad-back="继续玩" onClick={onResume}>
          <Play weight="fill" />继续玩
        </button>
      </div>
      {hasAdventure && <PauseStatus stats={stats} />}
    </div>
    <div className="pause-menu-page">
      <h1 id="pause-title">暂停</h1>
      <div className="pause-actions">
        <button data-pause-action="worlds" data-switch-world onClick={onWorlds}><MapTrifold />换世界</button>
        <button data-pause-action="restart" onClick={onRestart}><ArrowCounterClockwise />重新开始</button>
        <button data-pause-action="garden" onClick={onGarden}><House />回首页</button>
        <button data-pause-action="options" onClick={() => onTool('options')}><GearSix />选项</button>
      </div>
      <p className="pause-playtime">这一关已玩 {formatPlaytime(game.elapsed)}</p>
      {error && <p className="pause-error" role="alert">{error}</p>}
    </div>
  </section>;
}
