import { useLayoutEffect, useRef } from 'react';
import { ArrowCounterClockwise, ArrowLeft, GearSix, House, ListBullets, MapTrifold, Play, Sparkle, Sword } from '@phosphor-icons/react';
import { navigate } from '../input/gamepad.js';
import { trapFocus } from './AdventurePanels.jsx';
import { formatPlaytime } from '../playtime.js';
import { WEAPONS, UPGRADES } from '../../shared/adventure-catalog.js';
import { activeSkill, BURST_SKILLS, SPELLS } from '../../shared/combat-catalog.js';
import { CHARACTERS } from './characters.js';
import { currentWeapon } from './attack-bindings.js';
import { selectedSkillId } from './skill-selection.js';
import { burstCooldownRemaining } from './magic.js';
import './pause-book.css';

function PauseStatus({ stats }) {
  if (!stats?.survival || !stats.adventure) return null;
  const survival = stats.survival;
  const person = CHARACTERS[survival.character] || CHARACTERS.sister;
  const weaponId = stats.currentWeapon || currentWeapon(stats.adventure);
  const weapon = WEAPONS[weaponId];
  const skillId = stats.selectedSkill || selectedSkillId(stats.adventure);
  const skill = skillId ? activeSkill(skillId) : null;
  const magic = stats.adventure.magic || {};
  const passives = Object.keys(stats.adventure.upgrades || {}).filter(id => UPGRADES[id]).slice(0, 6);
  let skillLine = '还没有主动技能';
  if (skill && BURST_SKILLS[skillId]) {
    const cool = burstCooldownRemaining(magic, skillId);
    skillLine = cool > 0 ? `${skill.name}（冷却 ${Math.ceil(cool)} 秒）` : `${skill.name}（可以放）`;
  } else if (skill && SPELLS[skillId]) {
    const charge = magic.charges?.[skillId] || 0;
    skillLine = magic.ready?.includes(skillId) ? `${skill.name}（蓄满了）` : `${skill.name}（能量 ${Math.round(charge)} / ${SPELLS[skillId].charge}）`;
  }
  return <div className="pause-status" aria-label="角色状态">
    <div className="pause-status-hero">
      <img src={`./assets/${person.image}.webp`} alt="" />
      <div>
        <strong>{person.name}</strong>
        <small>{person.talent}</small>
        <span>命 {survival.lives}　血 {survival.hp} / {survival.maxHp}</span>
        {stats.adventure.growth?.power > 0 && <span>攻击成长 +{stats.adventure.growth.power * 10}%</span>}
      </div>
    </div>
    <ul>
      <li><b>武器</b>{weapon?.name || '无'}</li>
      <li><b>主动</b>{skillLine}</li>
      <li><b>被动</b>{passives.length ? passives.map(id => UPGRADES[id].name).join('、') : '还没有'}{Object.keys(stats.adventure.upgrades || {}).length > 6 ? '…' : ''}</li>
    </ul>
  </div>;
}

export function PauseBook({ game, stats, focusOnOpen, hasAdventure, error, onResume, onWorlds, onAtlas, onGarden, onRestart, onTool }) {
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
        {onAtlas && <button data-pause-action="atlas" onClick={onAtlas}><ArrowLeft />回世界地图</button>}
        <button data-pause-action="garden" onClick={onGarden}><House />回花园</button>
        {hasAdventure && <button data-pause-action="weapons" onClick={() => onTool('weapons')}><Sword />换武器</button>}
        {hasAdventure && <button data-pause-action="skills" onClick={() => onTool('skills')}><Sparkle />选技能</button>}
        {hasAdventure && <button data-pause-action="overview" onClick={() => onTool('overview')}><ListBullets />本领一览</button>}
        <button data-pause-action="options" onClick={() => onTool('options')}><GearSix />选项</button>
      </div>
      <p className="pause-playtime">这一关已玩 {formatPlaytime(game.elapsed)}</p>
      {error && <p className="pause-error" role="alert">{error}</p>}
    </div>
  </section>;
}
