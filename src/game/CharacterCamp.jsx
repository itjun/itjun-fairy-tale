import { useGamepad } from '../input/GamepadSupport.jsx';
import { PracticeView } from './practice-view.js';
import { CombatAudio } from './combat-audio.js';
import { useEffect, useRef, useState } from 'react';
import { Check, GearSix } from '@phosphor-icons/react';
import { CHARACTERS, INITIAL_LIVES, INITIAL_HP, newSurvival, takeDamage, applyWeaponTalent, bloomAtHit } from './characters.js';
import { createPlayer, stepPlayer } from './physics.js';
import { createFrameClock } from '../frame-clock.js';
import { fireLoadout, stepAdventureWave, attackSource } from './adventure-combat.js';
import { WEAPONS, UPGRADES } from './adventure.js';
import { activeSkill } from '../../shared/combat-catalog.js';
import { starterAdventure, recommendedStarter } from './starter-build.js';
import { StarterPicker } from './StarterPicker.jsx';
import { DIFFICULTIES, DIFFICULTY_NOTE } from './difficulty.js';
import { ConfirmAction, DeparturePage } from './DeparturePage.jsx';
import './characters.css';

function CharacterPractice({ character, build, isTrying, onError, mixer }) {
  const canvas = useRef(null);
  useEffect(() => {
    const pad = { actions: new Set(), direction: 0 };
    const node = canvas.current, keys = new Set();
    const person = CHARACTERS[character], survival = newSurvival(character), adventure=starterAdventure(0,build);
    const floor = { id:0, x:14, y:0, width:28 }, player = createPlayer(floor), enemy = { id:1, combatVersion:2, x:14, y:0, width:1.5, height:2.5, hp:999, isDefeated:false };
    player.x = build.weapons.includes('lightblade') ? 11.5 : 8.5;
    let isDisposed = false, frame, elapsed = 0, waves = [], jump = false, effect, nextDemoJump = 0, nextContact = 2;
    const clock = createFrameClock({ maxCatchUpMs: 35 });
    let view;
    try { view=new PracticeView(node,person); }
    catch { onError('试用场景暂时打不开，可以返回选角。'); return; }
    onError('');
    function keydown(event) {
      if (document.activeElement !== node || !['ArrowLeft','ArrowRight','KeyA','KeyD','KeyJ','Space','ArrowUp','KeyW'].includes(event.code) || event.code === 'Space' && event.target.closest('button')) return;
      event.preventDefault(); if (['Space','ArrowUp','KeyW'].includes(event.code) && !keys.has(event.code)) jump = true; keys.add(event.code);
    }
    const keyup = event => keys.delete(event.code), clear = () => { keys.clear(); pad.actions = new Set(); pad.direction = 0; jump = false; };
    const gamepadInput = event => {
      const actions = event.detail?.actions || new Set();
      if (actions.has('confirm') && !pad.actions.has('confirm')) jump = true;
      pad.actions = actions; pad.direction = event.detail?.direction || 0;
      if (actions.size) mixer.unlock();
    };
    node.addEventListener('garden:practice-input', gamepadInput); node.addEventListener('blur', clear);
    window.addEventListener('keydown',keydown); window.addEventListener('keyup',keyup); window.addEventListener('blur',clear);
    view.load().then(() => { if (!isDisposed) frame=requestAnimationFrame(draw); })
      .catch(() => { if (!isDisposed) onError('素材还没准备好，请返回后重试。'); });
    function draw(time) {
      if (isDisposed) return;
      const dt = Math.min(clock.delta(time) / 1000, 0.035); elapsed += dt;
      survival.shieldRemaining = Math.max(0,survival.shieldRemaining-dt);
      if (isTrying && character === 'little' && elapsed >= nextDemoJump) { jump = true; nextDemoJump = player.isGrounded ? elapsed+0.48 : elapsed+2; }
      stepPlayer(player,{ direction:pad.direction || Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')), jump },[floor],dt,{minX:3,maxX:22,minY:-10}); jump=false;
      if (keys.has('KeyJ') || pad.actions.has('attack') || isTrying) {
        const shots = fireLoadout(player,elapsed,{left:0,right:28},adventure,0,waves);
        if (shots.length) {
          applyWeaponTalent(survival, shots);
          for(const kind of new Set(shots.map(attackSource)))mixer.play(`${kind}:fire`);
          waves.push(...shots);
        }
      }
      if (character === 'dad' && isTrying && elapsed >= nextContact && survival.shieldRemaining === 0) {
        takeDamage(survival); effect={x:player.x,y:player.y+1,at:elapsed,isShield:true}; nextContact=elapsed+20;
      }
      const spawned=[];
      for (const wave of waves) {
        const result=stepAdventureWave(wave,[enemy],[floor],dt,elapsed,player); spawned.push(...result.spawned);
        for(const hit of result.hits){mixer.play(`${attackSource(wave)}:hit`);if(hit.blocked)mixer.play('block');}
        const bloom=bloomAtHit(wave,result.hits,[enemy],elapsed); if(bloom) effect=bloom;
        if (wave.bonusEffect && result.hits.some(hit => hit.damage)) {
          effect = { x: enemy.x, y: enemy.y + 1, at: elapsed, spark: 'collectible-star' };
          delete wave.bonusEffect;
        }
      }
      waves=[...waves.filter(w=>w.isActive),...spawned].slice(-80); enemy.hp=999;enemy.isDefeated=false;
      view.draw(player,enemy,waves,elapsed,effect,build.weapons[0],build.weapons.includes('lightblade'));
      frame=requestAnimationFrame(draw);
    }
    return () => { node.removeEventListener('garden:practice-input', gamepadInput); node.removeEventListener('blur', clear); isDisposed=true; cancelAnimationFrame(frame); view.dispose(); window.removeEventListener('keydown',keydown); window.removeEventListener('keyup',keyup); window.removeEventListener('blur',clear); };
  },[character,build,isTrying,onError,mixer]);
  return <canvas ref={canvas} data-gamepad-canvas data-gamepad-practice tabIndex={0} onPointerDown={event => event.currentTarget.focus()} width="1060" height="530" aria-label={`${CHARACTERS[character].name}技能试用场景`}/>;
}
function DepartureSettings({ character, build, locked, isSound, onBuild, onBack }) {
  const buildButton = useRef(null);
  const [isTrying, setTrying] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const mixer = useRef(null);
  mixer.current ||= new CombatAudio();
  const { mode } = useGamepad();
  const person = CHARACTERS[character];
  useEffect(() => { mixer.current.setMuted(!isSound); }, [isSound]);
  useEffect(() => () => mixer.current.close(), []);
  useEffect(() => { if (!picking) buildButton.current?.focus({ preventScroll: true }); }, [picking]);

  if (picking) return <StarterPicker build={build} locked={locked} onClose={() => setPicking(false)}
    onConfirm={next => { onBuild(next); setPicking(false); }} />;

  return <DeparturePage title="出发设置" backLabel="回选角" onBack={onBack} className="loadout-page">
    <div className="loadout-content">
      <section className="practice-column">
        <div className="character-practice"><img className="character-camp-background" alt="" src="./assets/character-camp.webp" />
          <CharacterPractice character={character} build={build} isTrying={isTrying} onError={setError} mixer={mixer.current} />
        </div>
        <div className="character-try-row">
          <button className="departure-secondary" onClick={() => { mixer.current.unlock(); setTrying(!isTrying); }}>{isTrying ? '停一下' : '试一试'}</button>
          <span>{mode === 'gamepad' ? '选中场景，A 跳跃，X 攻击' : '点场景，空格跳跃，J 攻击'}</span>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
      <section className="loadout-options">
        <h3>{person.name} · {person.talent}</h3><p>{person.hint}</p>
        <h3>初始搭配</h3>
        <div className="loadout-items">
          {[
            ...build.weapons.map(id => ({ ...WEAPONS[id], label: '武器' })),
            ...(build.skills || []).map(id => ({ ...activeSkill(id), label: '主动' })),
            ...build.upgrades.map(id => ({ ...UPGRADES[id], label: '被动' })),
          ].map(item =>
            <span key={`${item.label}:${item.name}`}><img src={`./assets/${item.image}.webp`} alt="" />{item.name}<small>{item.label}</small></span>)}
        </div>
        <div className="starter-actions">
          <button className="departure-secondary" onClick={() => onBuild(recommendedStarter(character))}>自动搭配</button>
          <button ref={buildButton} className="departure-secondary" onClick={() => { setTrying(false); setPicking(true); }}>自己选择</button>
        </div>
        <h3>这次出发带什么</h3>
        <ul className="departure-preview" aria-label="出发预览">
          <li><strong>血瓶</strong> {INITIAL_LIVES} 条，血量 {INITIAL_HP} / {INITIAL_HP}</li>
          <li><strong>难度</strong> {DIFFICULTIES.normal.name}（固定，{DIFFICULTY_NOTE}）</li>
          <li><strong>武器</strong> {build.weapons.map(id => WEAPONS[id].name).join('、')}，游玩中按 Q 随时换</li>
          <li><strong>主动技能</strong> {(build.skills || []).length ? (build.skills || []).map(id => activeSkill(id).name).join('、') + '，按 K 放' : '出发后可在奖励里领，按 K 放'}</li>
          <li><strong>被动本领</strong> {build.upgrades.length ? build.upgrades.map(id => UPGRADES[id].name).join('、') : '这次不带'}，一直生效</li>
          <li><strong>天赋</strong> {person.talent}：{person.hint}</li>
        </ul>
      </section>
    </div>
  </DeparturePage>;
}

export function CharacterCamp({ character, build, locked = [], isSound, onBuild, onSelect, onBack, onStart }) {
  const page = useRef(null);
  const [settings, setSettings] = useState(false);
  const { mode } = useGamepad();
  useEffect(() => {
    if (settings) return;
    page.current?.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }, [settings]);

  if (settings) return <DepartureSettings character={character} build={build} locked={locked} isSound={isSound}
    onBuild={onBuild} onBack={() => setSettings(false)} />;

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
            {selected && <small><Check weight="bold" />{id === 'little' ? '跳得更高' : person.talent}</small>}
          </span>
        </button>;
      })}
    </div>
    <footer className="departure-footer">
      <button data-gamepad-settings className="departure-secondary" onClick={() => setSettings(true)}>
        {mode === 'gamepad' ? <kbd aria-hidden="true">Y</kbd> : <GearSix />}出发设置
      </button>
      <ConfirmAction className="character-depart-action" onClick={onStart}>出发</ConfirmAction>
    </footer>
  </DeparturePage>;
}
