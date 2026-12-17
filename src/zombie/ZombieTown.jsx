import { useLayoutEffect, useEffect, useState, useRef } from 'react';
import { Pause, MoonStars, Sun, CheckCircle } from '@phosphor-icons/react';
import { CharacterCamp } from '../game/CharacterCamp.jsx';
import { CHARACTERS, COURSE_ATTACKS } from '../game/characters.js';
import { weaponSource } from '../game/family-fire.js';
import { trapFocus } from '../game/AdventurePanels.jsx';
import { navigate } from '../input/gamepad.js';
import { useGamepad } from '../input/GamepadSupport.jsx';
import { newGame, command, starGoal } from './simulation.js';
import { readTown, saveTown } from './save.js';
import { controls } from './controls.js';
import { run, hud } from './run.js';
import { events } from './mechanisms.js';
import { chartPaths, chartPins } from './radar.js';
import { width, height, districts } from './town.js';
import './town.css';

function time(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function Panel({ title, children, back }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    box.current.focus({ preventScroll: true });
  }, [title]);
  function key(event) {
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      navigate(box.current, event.key.slice(5).toLowerCase());
    } else if (event.key === 'Escape' && back) {
      event.preventDefault();
      if (!event.repeat) back();
    } else if (event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault();
    else trapFocus(event);
  }
  return (
    <div className="town-shade">
      <section
        className="town-panel"
        ref={box}
        role="dialog"
        aria-label={title}
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={key}
      >
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}

function Upgrade({ state, act }) {
  const [pick, select] = useState(null);
  const attack = COURSE_ATTACKS[state.character];
  const extra = state.character === 'sister' ? '一把' : '一发';
  const choices = [
    [
      'power',
      weaponSource(attack),
      state.skills.power < 3 ? '再飞' + extra : '招式更强',
      state.skills.power < 3 ? '每三次多飞' + extra : '每击多打 3 点',
    ],
    ['shield', './assets/magic-bubble.webp', '泡泡护盾', '挡住一次碰撞'],
    ['magnet', './assets/collectible-star.webp', '星星跟我走', '离得远也能捡到'],
  ];
  return (
    <Panel title="选一个新本领">
      <div className="town-skills">
        {choices.map(([id, img, title, hint]) => (
          <button key={id} aria-pressed={pick === id} onClick={() => select(id)}>
            {pick === id && <CheckCircle weight="fill" />}
            <img src={img} alt="" />
            {title}
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <button className="blue" disabled={!pick} onClick={() => act(pick)}>
        就选这个
      </button>
    </Panel>
  );
}

function Result({ state, act, exit, again }) {
  const isDawn = state.phase === 'dawn';
  return (
    <Panel title={isDawn ? '天亮了，你赢啦！' : '这次到这里啦'} back={exit}>
      {isDawn && <Sun size={58} color="#e98912" weight="duotone" />}
      <p>
        这次撑过 {isDawn ? state.night : state.night - 1} 晚　最好纪录 {state.best} 晚
      </p>
      {isDawn && (
        <p>
          还剩 {state.lives} 条命　血量 {state.hp} / {COURSE_ATTACKS[state.character].hp}
        </p>
      )}
      <footer>
        <button data-gamepad-back onClick={exit}>
          回地图
        </button>
        {isDawn ? (
          <button className="blue" onClick={() => act('next')}>
            接着打第 {state.night + 1} 晚
          </button>
        ) : (
          <button className="blue" onClick={again}>
            再来一局
          </button>
        )}
      </footer>
    </Panel>
  );
}

function Dialog({ state, h, act, exit, again }) {
  switch (h.phase) {
    case 'paused':
      return (
        <Panel title="休息一下">
          <div className="town-chart">
            <img src="./town/valley/map.webp" alt="僵尸小镇全图" />
            <svg viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" aria-hidden="true">
              {chartPaths.map((line, i) => (
                <polyline key={i} points={line} />
              ))}
            </svg>
            {districts.map(([name], i) => (
              <span
                key={name}
                className={h.zone === i ? 'here' : ''}
                style={{ ...chartPins[i], transform: 'translate(-50%,-145%)' }}
              >
                {name}
              </span>
            ))}
            <i
              style={{ left: (state.player.x / width) * 100 + '%', top: (state.player.y / height) * 100 + '%' }}
            />
          </div>
          <p>
            {districts[h.zone][0]} · {districts[h.zone][1]}
          </p>
          <p>
            {events[(h.night - 1) % 7]} · 第 {h.night} 晚　还剩 {time(h.seconds)}　最好纪录 {state.best} 晚
          </p>
          <footer>
            <button onClick={exit}>保存并回地图</button>
            <button className="blue" data-gamepad-back data-gamepad-resume onClick={() => act('resume')}>
              继续
            </button>
          </footer>
        </Panel>
      );
    case 'upgrade':
      return <Upgrade state={state} act={act} />;
    case 'fallen':
      return (
        <Panel title={'还剩 ' + h.lives + ' 条命'}>
          <p>接着跑！身边的僵尸会被推开。</p>
          <footer>
            <button data-gamepad-back onClick={exit}>
              回地图
            </button>
            <button className="blue" onClick={() => act('revive')}>
              继续
            </button>
          </footer>
        </Panel>
      );
    case 'dawn':
    case 'over':
      return <Result {...{ state, act, exit, again }} />;
    default:
      return null;
  }
}

function TouchPad({ touch, unlock }) {
  const direction = e => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { x, y, width } = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - x - width / 2,
      dy = e.clientY - y - width / 2;
    const scale = Math.max(Math.hypot(dx, dy), width * 0.31);
    touch.x = dx / scale;
    touch.y = dy / scale;
    e.currentTarget.firstChild.style.transform = 'translate(' + touch.x * 95 + '%,' + touch.y * 95 + '%)';
  };
  const capture = e => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    unlock();
  };
  return (
    <div className="town-touch">
      <button
        aria-label="移动"
        onPointerDown={e => {
          capture(e);
          direction(e);
        }}
        onPointerMove={direction}
        onLostPointerCapture={e => {
          touch.x = touch.y = 0;
          e.currentTarget.firstChild.style.transform = '';
        }}
      >
        <i />
      </button>
      <button
        onPointerDown={e => {
          capture(e);
          touch.jump = true;
        }}
        onLostPointerCapture={() => {
          touch.jump = false;
        }}
      >
        跳跃
      </button>
      <button
        onPointerDown={e => {
          capture(e);
          touch.attack = true;
        }}
        onLostPointerCapture={() => {
          touch.attack = false;
        }}
      >
        攻击
      </button>
    </div>
  );
}

function Hud({ h, maxHp, act }) {
  const { mode } = useGamepad();
  const [name, hint] = districts[h.zone];
  return (
    <div className="town-hud">
      <div className="town-life">
        <img src="./assets/life-potion.webp" alt="命数" />× {h.lives}
        <div>
          <i style={{ width: (h.hp / maxHp) * 100 + '%' }} />
          <b>
            {h.hp} / {maxHp}
          </b>
        </div>
      </div>
      <div className="town-clock">
        <MoonStars weight="fill" />第 {h.night} 晚　天亮还有 {time(h.seconds)}
      </div>
      <button className="town-pause" aria-label="暂停" onClick={() => act('pause')}>
        <Pause weight="fill" />
      </button>
      <div className="town-stars">
        <img src="./assets/collectible-star.webp" alt="星星" />
        {h.stars} / {starGoal}
        {h.armor > 0 && (
          <>
            <img src="./assets/magic-bubble.webp" alt="护盾" />× {h.armor}
          </>
        )}
      </div>
      <div className="town-place" key={name + h.message}>
        {h.message || name}
        {!h.message && <small>{hint}</small>}
      </div>
      <div className="town-keys">
        {mode === 'gamepad' ? '左摇杆跑　A 跳　RT 追打　右摇杆转向' : 'WASD 跑　空格跳　按住 J 追打　右键转向'}
      </div>
    </div>
  );
}

function Session({ state, exit, again, isSound }) {
  const canvas = useRef(null);
  const controller = useRef(null);
  const [input] = useState(controls);
  const [h, update] = useState(() => hud(state));
  const [error, setError] = useState('loading');
  useEffect(() => {
    const session = run(canvas.current, state, input, isSound, update, setError);
    controller.current = session;
    return () => session.dispose();
  }, [state, input, isSound]);
  function leave() {
    if (controller.current.save()) exit();
  }
  function act(action) {
    controller.current.act(action);
  }
  return (
    <div className={'town-run ' + (h.phase === 'dawn' ? 'town-dawn' : '')}>
      <canvas ref={canvas} tabIndex={-1} aria-label="僵尸小镇，方向键移动，按住 J 追打" />
      <canvas
        width="320"
        height="320"
        aria-label="附近街道，蓝箭头是你，红点是追兵，金星是机关"
        className="town-radar"
        hidden={!!error || h.phase !== 'playing'}
      />
      {error === 'loading' ? (
        <div className="town-loading">正在点亮小镇…</div>
      ) : error ? (
        <Panel title={error === 'save' ? '进度暂时存不下' : '小镇没有打开'}>
          {error === 'save' ? (
            <>
              <p>请腾出空间后再试一次。</p>
              <button onClick={() => controller.current.save()}>重新保存</button>
            </>
          ) : (
            <button onClick={exit}>回地图</button>
          )}
        </Panel>
      ) : h.phase === 'playing' ? (
        <>
          <Hud h={h} maxHp={COURSE_ATTACKS[state.character].hp} act={act} />
          <TouchPad touch={input.touch} unlock={() => controller.current.unlock()} />
        </>
      ) : (
        <Dialog state={state} h={h} act={act} exit={leave} again={again} />
      )}
    </div>
  );
}

export default function ZombieTown({ isSound, onExit }) {
  const [saved] = useState(readTown);
  const [screen, show] = useState(saved ? 'entry' : 'camp');
  const [character, choose] = useState(saved?.character || 'sister');
  const [state, setState] = useState(null);
  const [error, setError] = useState(false);
  function start() {
    const fresh = newGame(character, state?.best ?? saved?.best);
    if (!saveTown(fresh)) {
      setError(true);
      return;
    }
    setState(fresh);
    show('run');
  }
  function resume() {
    const restored = structuredClone(saved);
    command(restored, saved.phase === 'dawn' ? 'next' : 'resume');
    setState(restored);
    show('run');
  }
  if (screen === 'run')
    return <Session state={state} isSound={isSound} exit={onExit} again={() => show('camp')} />;
  if (screen === 'camp')
    return (
      <div className="atlas-standalone">
        <CharacterCamp
          isTown
          character={character}
          isReplacing={!!saved && (state ?? saved).phase !== 'over'}
          onSelect={choose}
          onStart={start}
          onBack={onExit}
        />
        {error && (
          <div className="town-run">
            <Panel title="进度暂时存不下">
              <p>请腾出空间后再出发。</p>
              <button onClick={() => setError(false)}>返回</button>
            </Panel>
          </div>
        )}
      </div>
    );
  return (
    <div className="town-run town-entry-page">
      {saved.phase === 'over' ? (
        <Result state={saved} exit={onExit} again={() => show('camp')} />
      ) : (
        <Panel title="僵尸小镇" back={onExit}>
          <p>
            {CHARACTERS[saved.character].name}　
            {saved.phase === 'dawn'
              ? '已撑过 ' + saved.night + ' 晚'
              : '第 ' + saved.night + ' 晚　还剩 ' + time(hud(saved).seconds)}
          </p>
          <p>
            还剩 {saved.lives} 条命　最好纪录 {saved.best} 晚
          </p>
          <footer>
            <button data-gamepad-back onClick={onExit}>
              回地图
            </button>
            <button onClick={() => show('camp')}>重新选角色</button>
            <button className="blue" onClick={resume}>
              {saved.phase === 'dawn' ? '接着打第 ' + (saved.night + 1) + ' 晚' : '接着玩'}
            </button>
          </footer>
        </Panel>
      )}
    </div>
  );
}
