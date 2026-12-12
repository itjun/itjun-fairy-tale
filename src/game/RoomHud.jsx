import { ArrowLeft, ArrowRight, ArrowDown, ArrowUp, Pause, Sparkle, Star } from '@phosphor-icons/react';
import { HomePage } from '../HomePage.jsx';
import { PadKey } from '../input/PadKey.jsx';
import { WEAPONS, UPGRADES } from '../../shared/adventure-catalog.js';
import { SPELLS, BURST_SKILLS, RARITIES, activeSkill } from '../../shared/combat-catalog.js';
import { ROOM_KINDS } from '../../shared/room-world.js';
import { WORLD_ACTS } from '../../shared/levels.js';
import { DIFFICULTIES } from './difficulty.js';
import { SETS, SET_STEPS } from './sets.js';
import { currentWeapon, switchableWeapons } from './attack-bindings.js';
import { WeaponSlot, SkillSlot, SwitchSlot } from './AttackSlots.jsx';
import { skillOptions, selectedSkillId } from './skill-selection.js';
import { formatPlaytime } from '../playtime.js';
import './rooms.css';
import './painting.css';

// 进度条上每间房用一个字，孩子一眼能认出来。
const RESCUE_STATUS = ['待寻找', '找到线索', '桥已通', '听到鸟鸣', '跟随中', '已回巢'];
const KIND_MARKS = { intro: '起', battle: '战', mechanism: '机', puzzle: '宝', shop: '店', elite: '精', boss: '王' };

function roomLine(rooms) {
  if (rooms.isOnLightBridge) return '左右走，按住 ↓ 往下滑';
  if (rooms.fieldHint) return rooms.fieldHint;
  if (rooms.valleyHint && rooms.kind !== 'battle') return rooms.valleyHint;
  if (rooms.forest) return rooms.forest.hint;
  if (rooms.isClimbing || rooms.canDescend || rooms.isDroppingFromGrip || rooms.areaId) return rooms.traversalHint;
  if (rooms.isCleared) return rooms.kind === 'boss' ? '打赢了，往右走到终点' : rooms.kind === 'shop' ? '买完就跳到发光的门上' : '门亮了，跳过去';
  if (['battle', 'elite'].includes(rooms.kind)) return `第 ${rooms.wave} / ${rooms.waves} 波，还剩 ${rooms.left} 只`;
  if (rooms.puzzle) return rooms.puzzle.hint;
  return rooms.traversalHint || ROOM_KINDS[rooms.kind].hint;
}

// 第 9 版游玩中的界面：左上命和血，中间这一章的房间，右上碎片和连击，右下三个键。
export function RoomHud({ stats, person, isGamepad, isPlaying, warning, onPause, onOpenSkills, touchProps }) {
  const rooms = stats.rooms, survival = stats.survival, magic = stats.adventure?.magic;
  const weapon = currentWeapon(stats.adventure);
  const cycle = switchableWeapons();
  const nextWeapon = cycle.length > 1 ? cycle[(cycle.indexOf(weapon) + 1) % cycle.length] : weapon;
  // K 是唯一的技能键：这里显示的就是当前选中的技能。
  const skillOption = skillOptions(stats.adventure).find(option => option.id === stats.selectedSkill) || null;
  const skillReady = !!skillOption && !!skillOption.isReady;
  const firingClass = id => !id ? '' : stats.busyAttacks?.includes(id) ? 'is-busy' : magic?.ready?.includes(id) ? 'is-ready' : '';
  const talent = person.name === '爸爸' ? (survival.shieldRemaining > 0 ? `护盾 ${Math.ceil(survival.shieldRemaining)} 秒后好` : '护盾准备好了') : ['妈妈', '姐姐'].includes(person.name) ? `${person.talent} ${survival.attacks || 0}/4` : '';
  const line = roomLine(rooms);
  const flightSeconds = Math.ceil(stats.timedEffects?.hotAirBalloon || 0);
  return <div className="room-hud" inert={!isPlaying}>
    <div key={rooms.areaId || rooms.roomId} className="room-fade" aria-hidden="true" />
    <aside className="room-hud-life" aria-label="玩家血量与命数">
      <img src={`./assets/${person.image}.webp`} alt={person.name} />
      <div>
        <span className="room-hud-lives" aria-label={`还有 ${survival.lives} 条命`}>{Array.from({ length: Math.min(survival.lives, 6) }, (_, index) => <img key={index} src="./assets/life-potion.webp" alt="" />)}{survival.lives > 6 && <b>×{survival.lives}</b>}</span>
        <progress aria-label="玩家血量" value={survival.hp} max={survival.maxHp} />
        <small>血量 {survival.hp} / {survival.maxHp}{talent && <em>{talent}</em>}</small>
        {flightSeconds > 0 && <span className="balloon-timer" role="timer" data-ending={flightSeconds <= 3}><img src="./assets/hot-air-balloon.webp" alt="" />热气球 <b>{flightSeconds} 秒</b></span>}
      </div>
    </aside>
    <aside className="room-hud-path" aria-label="这一章的房间">
      {rooms.forest ? <ol className="forest-family" aria-label="幼鸟救援进度">
        {['crown', 'roots'].map((side, index) => <li key={side} data-home={rooms.forest[side] === 5}>
          <img src="./assets/forest-owlet.webp" alt=""/><strong>{index ? '树根' : '树冠'}</strong>
          <small>{RESCUE_STATUS[rooms.forest[side]]}</small>
        </li>)}
      </ol> : <ol>{rooms.layers.map((layer, index) => <li key={index} data-kind={layer.kind || 'unknown'} aria-current={index === rooms.depth || undefined}>
        <b>{KIND_MARKS[layer.kind] || '？'}</b>
        <span aria-label={`${layer.stars} 颗星`}>{[0, 1, 2].map(star => <Star key={star} size={13} weight={star < layer.stars ? 'fill' : 'regular'} />)}</span>
      </li>)}</ol>}
      <p><strong>第 {stats.adventure?.cycle || 1} 轮　{rooms.name}</strong>{line && (rooms.forest || line !== stats.message) && <span>{line}</span>}</p>
      {isPlaying && stats.enemyGuide?.isNearBarrier && <small className="room-barrier-hint">打完这片小怪，栅栏就会打开</small>}
    </aside>
    {isPlaying && stats.enemyGuide && <div className="room-enemy-guide" data-enemy-id={stats.enemyGuide.id} data-edge={stats.enemyGuide.isAtEdge} style={{ left: `${stats.enemyGuide.x}%`, top: `${stats.enemyGuide.y}%` }}>
      <span><img src={`./assets/${stats.enemyGuide.image}.webp`} alt={stats.enemyGuide.name} />{stats.enemyGuide.label}</span>
      <ArrowRight size={30} weight="bold" aria-hidden="true" style={{ transform: `rotate(${stats.enemyGuide.angle}deg)` }} />
    </div>}
    <aside className="room-hud-side" aria-label="碎片、积分和选技能">
      <span><img src="./assets/upgrade-recycle.webp" alt="" />碎片 <b>{stats.adventure?.resources?.balance || 0}</b></span>
      <span>积分 <b key={stats.score} className="score-total">{stats.score}</b></span>
      <button className="room-hud-skill-open" title="点一下换 K 放的技能" onClick={onOpenSkills}>{isGamepad && <PadKey name="view" />}<Sparkle weight="fill" />选技能</button>
      <span className="room-hud-playtime">已玩 <b>{formatPlaytime(stats.seconds)}</b></span>
      {rooms.combo >= 2 && <span key={rooms.combo} className="room-hud-combo">连击 {rooms.combo}</span>}
      {warning && <small className="save-pending">{warning}</small>}
      <button aria-label="暂停探险" disabled={!isPlaying} onClick={onPause}>{isGamepad ? <PadKey name="menu" /> : <Pause size={24} weight="fill" />}</button>
    </aside>
    {isPlaying && rooms.prompt && <div className="room-hud-prompt" role="status">{isGamepad ? flightSeconds ? <PadKey name="A" /> : <><PadKey name="stick" />往上推</> : <kbd>{flightSeconds ? '空格' : 'W'}</kbd>}<span>{rooms.prompt}</span></div>}
    <aside className="room-hud-keys" aria-label="按键">
      <span>{isGamepad ? <PadKey name="stick" /> : <kbd>WASD</kbd>}移动</span>
      {flightSeconds ? <span>{isGamepad ? <PadKey name="stick" /> : <kbd>WASD</kbd>}飞行</span> : <span>{isGamepad ? <PadKey name="A" /> : <kbd>空格</kbd>}跳</span>}
      <span className={firingClass(weapon)}><WeaponSlot id={weapon} isGamepad={isGamepad} /></span>
      <span className={skillReady ? 'is-ready' : ''}><SkillSlot option={skillOption} magic={magic} isGamepad={isGamepad} /></span>
      {cycle.length > 1 && <span><SwitchSlot id={nextWeapon} isGamepad={isGamepad} /></span>}
    </aside>
    {isPlaying && <div className="touch-controls room-touch" aria-label="触屏操作">
      <div><button aria-label={flightSeconds ? '向左飞' : '向左走'} {...touchProps('left')}><ArrowLeft size={30} /></button><button aria-label={flightSeconds ? '向右飞' : '向右走'} {...touchProps('right')}><ArrowRight size={30} /></button>{(flightSeconds > 0 || rooms.isClimbing || rooms.isDroppingFromGrip) && <button aria-label={flightSeconds ? '向上飞' : rooms.isClimbing ? '往上爬' : '抓住岩壁'} {...touchProps('up')}><ArrowUp size={27} /></button>}<button aria-label={flightSeconds ? '向下飞' : rooms.isOnLightBridge ? '沿光桥下滑' : rooms.isClimbing || rooms.canDescend ? '往下爬' : '向下跳台'} {...touchProps('drop')}><ArrowDown size={27} /></button></div>
      <div>{rooms.prompt && <button aria-label={rooms.prompt} {...touchProps('enter')}>进</button>}{!flightSeconds && <button className="touch-jump" aria-label="跳跃" {...touchProps('jump')}><ArrowUp size={29} /><span>跳</span></button>}</div>
      <div className="room-touch-attacks" aria-label="武器快捷键">
        <button className={firingClass(weapon)} aria-label={`攻击 ${weapon}`} {...touchProps('attack')}>
          <WeaponSlot id={weapon} isGamepad />
        </button>
        <button className={skillReady ? 'is-ready' : ''} aria-label="放当前技能" {...touchProps('spell')}>
          <SkillSlot option={skillOption} magic={magic} isGamepad />
        </button>
        <button className="room-touch-skill-open" aria-label="选技能" onClick={onOpenSkills}><Sparkle weight="fill" /><span>选技能</span></button>
        <button aria-label="换下一把武器" disabled={cycle.length < 2} {...touchProps('switch')}>
          <SwitchSlot id={nextWeapon} isGamepad />
        </button>
      </div>
    </div>}
  </div>;
}

// 本领一览：被动只看；主动技能点一下就换成按 K 放的那一个。
export function RunOverview({ stats, onBack, backLabel, onSelectSkill }) {
  const adventure = stats.adventure, rooms = stats.rooms, magic = adventure.magic;
  const weapons = stats.activeWeapons?.length ? stats.activeWeapons : adventure.weapons;
  const quality = key => adventure.qualities?.[key] || 'common';
  const actives = (magic?.equipped || []).filter(id => activeSkill(id));
  const current = stats.selectedSkill || selectedSkillId(adventure);
  return <HomePage title="本领一览" onBack={onBack} backLabel={backLabel} className="in-game-page run-overview">
    <section aria-label="武器">
      <h2>武器</h2>
      <ul className="overview-cards">
        {weapons.map(id => WEAPONS[id] && <li key={id} style={{ '--rarity-color': RARITIES[quality(`weapon:${id}`)].color }}><img src={`./assets/${WEAPONS[id].image}.webp`} alt="" /><strong>{WEAPONS[id].name}</strong><small>每枚伤害 {stats.weaponStats?.[id] || WEAPONS[id].damage}，一次 {stats.weaponCounts?.[id] || 1} 枚</small></li>)}
      </ul>
    </section>
    <section aria-label="主动技能">
      <h2>主动技能</h2>
      <p className="option-note">点一下换成按 K 放的技能；游玩中右上角「选技能」也能换。</p>
      <ul className="overview-cards">
        {actives.map(id => {
          const item = activeSkill(id);
          const isCurrent = id === current;
          const line = BURST_SKILLS[id]
            ? `冷却 ${BURST_SKILLS[id].cooldown} 秒，${magic.ranks[id]} 级`
            : `充能大招 ${magic.ranks[id]} 级，打中怪攒能量`;
          return <li key={id}>
            <button type="button" className="overview-skill" data-current={isCurrent || undefined}
              style={{ '--rarity-color': RARITIES[quality(`spell:${id}`)].color }}
              aria-pressed={isCurrent} disabled={!onSelectSkill || isCurrent}
              onClick={() => onSelectSkill?.(id)}>
              <img src={`./assets/${item.image}.webp`} alt="" /><strong>{item.name}</strong>
              <small>{line}</small><em>{isCurrent ? '正在用 · 按 K 放' : '换上它'}</em>
            </button>
          </li>;
        })}
        {!actives.length && <li className="is-empty">还没有主动技能</li>}
      </ul>
    </section>
    <section aria-label="被动本领">
      <h2>被动本领</h2>
      {rooms ? <p className="option-note">同一系凑够 {SET_STEPS[0]} 个有套装效果，{SET_STEPS[1]} 个再加强。被动一直生效。</p> : <p className="option-note">这次冒险用的是老地图，没有套装效果。被动一直生效。</p>}
      <div className="overview-sets">{Object.entries(SETS).map(([family, set]) => {
        const owned = Object.keys(adventure.upgrades).filter(id => UPGRADES[id].family === family), level = rooms ? SET_STEPS.filter(step => owned.length >= step).length : 0;
        return <div key={family} data-level={level}>
          <h3>{set.name} <b>{owned.length}</b>{rooms && <small>{level ? set.steps[level - 1] : `差 ${SET_STEPS[0] - owned.length} 个：${set.steps[0]}`}</small>}</h3>
          <ul>{owned.map(id => <li key={id}><img src={`./assets/${UPGRADES[id].image}.webp`} alt="" />{UPGRADES[id].name}{adventure.upgrades[id] > 1 && ` ${adventure.upgrades[id]} 级`}</li>)}{!owned.length && <li className="is-empty">还没有</li>}</ul>
        </div>;
      })}</div>
    </section>
    {rooms?.forest && <section aria-label="树冠救援">
      <h2>树冠救援</h2><p>树冠幼鸟 · {RESCUE_STATUS[rooms.forest.crown]}　树根幼鸟 · {RESCUE_STATUS[rooms.forest.roots]}</p>
      <p>{rooms.forest.hint}</p>
    </section>}
    {rooms && !rooms.forest && <section aria-label="这一章的门">
      <h2>这一章的门</h2>
      <ol className="overview-path">{rooms.layers.map((layer, index) => <li key={index} aria-current={index === rooms.depth || undefined}><b>{KIND_MARKS[layer.kind] || '？'}</b>{layer.kind ? ROOM_KINDS[layer.kind].name : '还没选'}{layer.stars > 0 && <small>{layer.stars} 颗星</small>}</li>)}</ol>
      {rooms.doors.length > 0 && <p className="option-note">{rooms.isCleared ? '门亮着' : '清完这间房，门才会亮'}。前面有{rooms.doors.length === 2 ? '两扇门，一扇在高处，一扇在低处，跳到哪扇就进哪扇' : '一扇门，跳上去就能进'}。</p>}
      <p className="option-note">第 {adventure.cycle || 1} 轮，难度：{DIFFICULTIES[rooms.difficulty].name}。一共拿到 {rooms.stars} 颗星。重抽券 {rooms.rerolls} 张{rooms.tierUp > 0 && '，下一次奖励高一档'}。</p>
      <p className="option-note">走完 {WORLD_ACTS.length} 个世界进入下一轮，保留本领和生命。每轮首领、护甲、召唤和精英的血量增加 20%，敌人伤害增加 12%。</p>
    </section>}
  </HomePage>;
}
