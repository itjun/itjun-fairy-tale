import { ArrowLeft, ArrowRight, ArrowDown, ArrowUp, Pause } from '@phosphor-icons/react';
import { PadKey } from '../input/PadKey.jsx';
import { COURSE_ATTACKS, COURSE_MAX_HP } from './characters.js';
import { formatPlaytime } from '../playtime.js';
import './rooms.css';
import './painting.css';

// 画面顶部只留一条提醒：刚发生的事优先，否则是当前这一句引导。不再铺一排房间节点。
function playNotice(stats) {
  const rooms = stats.rooms;
  if ((stats.route === 'course' && stats.boss) || stats.boss?.warning || stats.boss?.casting) return '';
  if (stats.message && stats.message !== rooms.forest?.hint) return stats.message;
  if (stats.enemyGuide?.isNearBarrier) return '打完这片小怪，栅栏就会打开';
  if (rooms.prompt) return rooms.prompt;
  if (rooms.isOnLightBridge) return '左右走，按住 ↓ 往下滑';
  if (rooms.fieldHint) return rooms.fieldHint;
  if (rooms.valleyHint && rooms.kind !== 'battle') return rooms.valleyHint;
  if (rooms.forest?.hint) return rooms.forest.hint;
  if (rooms.isClimbing || rooms.canDescend || rooms.isDroppingFromGrip) return rooms.traversalHint || '';
  if (rooms.isCleared && rooms.kind === 'boss') return '打赢了，往右走到终点';
  if (rooms.puzzle) return rooms.puzzle.hint;
  if (rooms.courseHint) return rooms.courseHint;
  return '';
}

export function RoomHud({ stats, person, isGamepad, isPlaying, warning, onPause, touchProps }) {
  const rooms = stats.rooms, survival = stats.survival;
  const attack = COURSE_ATTACKS[survival.character];
  const notice = playNotice(stats);
  const course = stats.route === 'course';
  const digSand = course && stats.courseName === '地下洞穴';
  const flightSeconds = Math.ceil(stats.timedEffects?.hotAirBalloon || 0);
  return <div className="room-hud" data-course={course} inert={!isPlaying}>
    <div key={rooms.areaId || rooms.roomId} className="room-fade" aria-hidden="true" />
    <aside className="room-hud-life" aria-label={course ? '玩家血量、命数与地图进度' : '玩家血量与命数'}>
      {course ? <span className="room-hud-lives" aria-label={`还有 ${survival.lives} 条命`}>
        <img src="./assets/life-potion.webp" alt="" /><b>×{survival.lives}</b>
      </span> : <img src={`./assets/${person.image}.webp`} alt={person.name} />}
      <div className="room-hud-health">
        {!course && <span className="room-hud-lives" aria-label={`还有 ${survival.lives} 条命`}>{Array.from({ length: Math.min(survival.lives, 6) }, (_, index) => <img key={index} src="./assets/life-potion.webp" alt="" />)}{survival.lives > 6 && <b>×{survival.lives}</b>}</span>}
        <progress style={course ? {width: `${100 * survival.maxHp / COURSE_MAX_HP}%`} : undefined} aria-label="玩家血量" value={survival.hp} max={survival.maxHp} />
        <small style={course ? {width: `${100 * survival.maxHp / COURSE_MAX_HP}%`} : undefined}>{!course && '血量 '}{survival.hp} / {survival.maxHp}</small>
        {stats.rainbowSeconds > 0 && <span className="balloon-timer" role="timer"><img src="./assets/collectible-rainbow.webp" alt="" />彩虹 <b>{stats.rainbowSeconds} 秒</b></span>}
      </div>
      {course && <div className="course-progress">
        <span>{stats.courseName}</span>
        <progress aria-label={`${stats.courseName}地图进度`} value={stats.coursePercent} max={100} />
        <img src="./assets/checkpoint-flag.webp" alt="" />
        <b>{stats.coursePercent}%</b>
      </div>}
    </aside>
    {notice && <aside className="room-hud-path" aria-label="提醒" role="status">
      <p>
        {notice === rooms.prompt && (isGamepad ? (flightSeconds ? <PadKey name="A" /> : <PadKey name="stick" />) : <kbd>{flightSeconds ? '空格' : 'W'}</kbd>)}
        {notice}
      </p>
    </aside>}
    {isPlaying && stats.enemyGuide && <div className="room-enemy-guide" data-enemy-id={stats.enemyGuide.id} data-edge={stats.enemyGuide.isAtEdge} style={{ left: `${stats.enemyGuide.x}%`, top: `${stats.enemyGuide.y}%` }}>
      <span><img src={`./assets/${stats.enemyGuide.image}.webp`} alt={stats.enemyGuide.name} />{stats.enemyGuide.label}</span>
      <ArrowRight size={30} weight="bold" aria-hidden="true" style={{ transform: `rotate(${stats.enemyGuide.angle}deg)` }} />
    </div>}
    <aside className="room-hud-side" aria-label="画片与积分">
      <span>画片 <b>{stats.pieceCount} / 11</b></span>
      <span>积分 <b key={stats.score} className="score-total">{stats.score}</b></span>
      {!course && <span className="room-hud-playtime">已玩 <b>{formatPlaytime(stats.seconds)}</b></span>}
      {warning && <small className="save-pending">{warning}</small>}
      <button aria-label="暂停探险" disabled={!isPlaying} onClick={onPause}>{isGamepad ? <PadKey name="menu" /> : <Pause size={24} weight="fill" />}</button>
    </aside>
    <aside className="room-hud-keys" aria-label="按键">
      <span>{isGamepad ? <PadKey name="stick" /> : <kbd>WASD</kbd>}移动</span>
      {flightSeconds ? <span>{isGamepad ? <PadKey name="stick" /> : <kbd>WASD</kbd>}飞行</span> : <span>{isGamepad ? <PadKey name="A" /> : <kbd>空格</kbd>}跳</span>}
      <span>{isGamepad ? <PadKey name="X" /> : <kbd>J</kbd>}攻击　{attack.name}</span>
      {digSand && <span>{isGamepad ? <PadKey name="LB" /> : <kbd>L</kbd>}钻沙</span>}
    </aside>
    {isPlaying && <div className="touch-controls room-touch" aria-label="触屏操作">
      <div><button aria-label={flightSeconds ? '向左飞' : '向左走'} {...touchProps('left')}><ArrowLeft size={30} /></button><button aria-label={flightSeconds ? '向右飞' : '向右走'} {...touchProps('right')}><ArrowRight size={30} /></button>{(flightSeconds > 0 || course || rooms.isClimbing || rooms.isDroppingFromGrip) && <button aria-label={flightSeconds ? '向上飞' : course ? '往上走' : rooms.isClimbing ? '往上爬' : '抓住岩壁'} {...touchProps('up')}><ArrowUp size={27} /></button>}<button aria-label={flightSeconds ? '向下飞' : course ? '往下走' : rooms.isOnLightBridge ? '沿光桥下滑' : rooms.isClimbing || rooms.canDescend ? '往下爬' : '向下跳台'} {...touchProps('drop')}><ArrowDown size={27} /></button></div>
      <div>{rooms.prompt && <button aria-label={rooms.prompt} {...touchProps('enter')}>进</button>}{!flightSeconds && <button className="touch-jump" aria-label="跳跃" {...touchProps('jump')}><ArrowUp size={29} /><span>跳</span></button>}</div>
      <div className="room-touch-attacks">
        <button aria-label="攻击" {...touchProps('attack')}>攻击</button>
        {digSand && <button aria-label="钻沙" {...touchProps('use')}>钻沙</button>}
      </div>
    </div>}
  </div>;
}
