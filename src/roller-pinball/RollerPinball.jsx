import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Pause, SpeakerHigh, SpeakerSlash, UsersThree } from '@phosphor-icons/react';
import { navigate, registerGamepadPlayer, vibrateGamepad } from '../input/gamepad.js';
import { useGamepad } from '../input/GamepadSupport.jsx';
import { PadKey } from '../input/PadKey.jsx';
import { createFrameClock } from '../frame-clock.js';
import {
  PINBALL_PLAYTIME_KEY,
  bankSession,
  formatPlaytime,
  frameSeconds,
  recordSession,
} from '../playtime.js';
import {
  FIXED_DT,
  RECORD_KEY,
  SAVE_KEY,
  continuePinballGame,
  decodePinballGame,
  encodePinballGame,
  joinSecondPlayer,
  newPinballGame,
  tickPinball,
  totalScore,
} from './engine.js';
import { STAGES, WALL_LEFT, WALL_RIGHT, WORLD_W, getThemeForStage } from './stages.js';
import { createPinballView, readQuality } from './view.js';
import { PinballSound } from './sound.js';
import { PinballManual } from './Manual.jsx';
import './roller-pinball.css';

const MENU_MOVES = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

function readSaved() {
  try {
    return decodePinballGame(localStorage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

function readRecord() {
  try {
    return Math.max(0, Number(localStorage.getItem(RECORD_KEY)) || 0);
  } catch {
    return 0;
  }
}

function saveProgress(state) {
  if (!state) return;
  try {
    const score = Math.max(readRecord(), state.highScore || 0, totalScore(state));
    state.highScore = score;
    localStorage.setItem(RECORD_KEY, String(score));
    if (state.phase === 'ending') {
      localStorage.removeItem(SAVE_KEY);
    } else {
      localStorage.setItem(SAVE_KEY, encodePinballGame(state));
    }
    recordSession(PINBALL_PLAYTIME_KEY, frameSeconds(state.frame));
  } catch {
    /* 存储不可用时不影响当前游玩 */
  }
}

function makeHudSnapshot(state) {
  if (!state) return null;
  return {
    phase: state.phase,
    stage: state.stage,
    stageName: state.stageName,
    stageShape: state.stageShape || '',
    stageTip: state.stageTip || '',
    themeName: getThemeForStage(state.stage).name,
    lives: state.lives,
    highScore: Math.max(state.highScore || 0, totalScore(state)),
    bottomShield: state.bottomShield,
    frame: state.frame,
    twoPlayer: Boolean(state.players[1]?.active),
    p1: {
      score: state.players[0]?.score || 0,
      wide: (state.players[0]?.wideTimer || 0) > 0,
      magnet: (state.players[0]?.magnetTimer || 0) > 0,
      cannon: (state.players[0]?.cannonTimer || 0) > 0,
    },
    p2: {
      active: Boolean(state.players[1]?.active),
      score: state.players[1]?.score || 0,
      wide: (state.players[1]?.wideTimer || 0) > 0,
      magnet: (state.players[1]?.magnetTimer || 0) > 0,
      cannon: (state.players[1]?.cannonTimer || 0) > 0,
    },
    slow: (state.slowTimer || 0) > 0,
    fire: state.balls.some((b) => b.fireTimer > 0),
    gold: state.balls.some((b) => b.goldTimer > 0),
    boss: state.boss && state.boss.hp > 0
      ? { name: state.boss.name, hp: state.boss.hp, maxHp: state.boss.maxHp }
      : null,
  };
}

// 左侧彩笔 HUD 侧栏：单独记忆化，界面数字变化不会牵动战场画面
const LeftRail = memo(function LeftRail({ hud, record, onJoin }) {
  return (
    <aside className="rp-rail" aria-label="玩家成绩与生命">
      <div className="rp-rail-card best">
        <span className="rp-rail-label">最高分</span>
        <span className="rp-rail-num">{Math.max(record, hud?.highScore || 0)}</span>
      </div>

      <div className="rp-rail-card p1">
        <span className="rp-rail-tag p1">1P 蓝格轮轮</span>
        <span className="rp-rail-num">{hud?.p1.score ?? 0}</span>
        <div className="rp-status-chips">
          {hud?.p1.wide && <span className="rp-chip">宽板</span>}
          {hud?.p1.magnet && <span className="rp-chip">磁力</span>}
          {hud?.p1.cannon && <span className="rp-chip">泡泡炮</span>}
        </div>
      </div>

      <div className="rp-rail-card p2">
        <span className="rp-rail-tag p2">2P 笑脸滚滚</span>
        {hud?.p2.active ? (
          <>
            <span className="rp-rail-num">{hud.p2.score}</span>
            <div className="rp-status-chips">
              {hud?.p2.wide && <span className="rp-chip">宽板</span>}
              {hud?.p2.magnet && <span className="rp-chip">磁力</span>}
              {hud?.p2.cannon && <span className="rp-chip">泡泡炮</span>}
            </div>
          </>
        ) : (
          <button type="button" className="rp-rail-btn secondary" onClick={onJoin}>
            <UsersThree weight="bold" /> 加入 2P
          </button>
        )}
      </div>

      <div className="rp-rail-card">
        <span className="rp-rail-label">剩余弹珠命数</span>
        <span className="rp-rail-num">× {hud?.lives ?? 0}</span>
        <div className="rp-status-chips">
          {(hud?.bottomShield || 0) > 0 && <span className="rp-chip shield">护盾 ×{hud.bottomShield}</span>}
          {hud?.fire && <span className="rp-chip">火焰穿透</span>}
          {hud?.gold && <span className="rp-chip">金色合击</span>}
          {hud?.slow && <span className="rp-chip">缓速</span>}
        </div>
      </div>
    </aside>
  );
});

// 右侧彩笔 HUD 侧栏
const RightRail = memo(function RightRail({ hud, isPad, isSound, onPause, onSound }) {
  return (
    <aside className="rp-rail" aria-label="关卡信息与操作提示">
      <div className="rp-stage-badge">
        <strong>第 {hud?.stage ?? 1} / {STAGES.length} 关</strong>
        <small>{hud?.themeName}</small>
        <small>{hud?.stageName}</small>
      </div>

      <div className="rp-rail-card">
        <span className="rp-rail-label">本局已玩</span>
        <span className="rp-rail-num">{formatPlaytime(frameSeconds(hud?.frame || 0))}</span>
      </div>

      <div className="rp-controls-note">
        {isPad ? (
          <>
            <div><PadKey button="LS" /> 左右接球</div>
            <div><PadKey button="A" /> 发球 / 弹簧顶球</div>
            <div><PadKey button="MENU" /> 暂停休息</div>
            <div>双柄随时加入 2P</div>
          </>
        ) : (
          <>
            <div>1P：A / D 移动，空格 / J 发球顶球</div>
            <div>2P：← / → 移动，Enter 加入与顶球</div>
            <div>鼠标拖动也可直接接球</div>
          </>
        )}
      </div>

      <div className="rp-rail-actions">
        <button type="button" className="rp-rail-btn" onClick={onPause}>
          <Pause weight="bold" /> 暂停
        </button>
        <button type="button" className="rp-rail-btn secondary" onClick={onSound}>
          {isSound ? <SpeakerHigh weight="bold" /> : <SpeakerSlash weight="bold" />}
          {isSound ? '声音开' : '声音关'}
        </button>
      </div>
    </aside>
  );
});

// 战场上的横幅与 BOSS 血条
const ArenaOverlays = memo(function ArenaOverlays({ hud, page }) {
  if (page !== 'play') return null;
  return (
    <>
      {hud?.boss && (
        <div className="rp-boss-bar" role="status" aria-label={`${hud.boss.name} 血量 ${hud.boss.hp}/${hud.boss.maxHp}`}>
          <div className="rp-boss-bar-head">
            <span>{hud.boss.name}</span>
            <span>{hud.boss.hp} / {hud.boss.maxHp}</span>
          </div>
          <div className="rp-boss-track">
            <div
              className="rp-boss-fill"
              style={{ width: `${Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {hud?.phase === 'stageIntro' && (
        <div className="rp-banner" aria-live="polite">
          <div className="rp-banner-box">
            <h3>第 {hud.stage} 关 / {STAGES.length}</h3>
            <p>{hud.stageName}</p>
            {hud.stageShape && <p className="rp-banner-shape">结构：{hud.stageShape}</p>}
            {hud.stageTip && <p className="rp-banner-tip">{hud.stageTip}</p>}
          </div>
        </div>
      )}

      {hud?.phase === 'stageClear' && (
        <div className="rp-banner" aria-live="polite">
          <div className="rp-banner-box">
            <h3>过关啦！</h3>
            <p>准备前往下一座弹珠机关……</p>
          </div>
        </div>
      )}
    </>
  );
});

export default function RollerPinball({ isResuming = false, isSound = true, onSound, onExit }) {
  const gamepad = useGamepad();
  const isPad = gamepad.mode === 'gamepad';

  const initialSaved = useRef(readSaved());
  const [page, setPage] = useState(() => (isResuming && initialSaved.current ? 'play' : 'title'));
  const [manualReturn, setManualReturn] = useState('title');
  const [quality, setQuality] = useState(() => readQuality());
  const [record, setRecord] = useState(() => readRecord());
  const [hasSaved, setHasSaved] = useState(() => Boolean(initialSaved.current));

  const stateRef = useRef(
    initialSaved.current || newPinballGame({ twoPlayer: false, highScore: readRecord() }),
  );
  const [hud, setHud] = useState(() => makeHudSnapshot(stateRef.current));

  const shellRef = useRef(null);
  const fieldRef = useRef(null);
  const viewRef = useRef(null);
  const soundRef = useRef(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const renderDirtyRef = useRef(true);

  // 输入缓存
  const keysRef = useRef(new Set());
  const p1PressQueueRef = useRef(false);
  const p2PressQueueRef = useRef(false);
  const p2JoinQueueRef = useRef(false);
  const pad1Ref = useRef({ left: false, right: false, axis: 0, action: false, prevAction: false });
  const pad2Ref = useRef({ left: false, right: false, axis: 0, action: false, prevAction: false, prevJoin: false });
  const pointerTargetXRef = useRef(null);

  function clearInputs() {
    keysRef.current.clear();
    p1PressQueueRef.current = false;
    p2PressQueueRef.current = false;
    p2JoinQueueRef.current = false;
    pad1Ref.current = { left: false, right: false, axis: 0, action: false, prevAction: false };
    pad2Ref.current = { left: false, right: false, axis: 0, action: false, prevAction: false, prevJoin: false };
    pointerTargetXRef.current = null;
  }

  function syncMusic(st, currentPage) {
    const audio = soundRef.current;
    if (!audio) return;
    if (!isSound || currentPage !== 'play' || !st || st.phase === 'gameover' || st.phase === 'ending') {
      audio.stopMusic();
      return;
    }
    const track = st.boss && st.boss.hp > 0 ? 4 : (st.theme || 0);
    audio.playMusic(track);
  }

  const pauseGame = useCallback(() => {
    if (pageRef.current !== 'play') return;
    clearInputs();
    saveProgress(stateRef.current);
    setHasSaved(true);
    setRecord(readRecord());
    soundRef.current?.stopMusic();
    setPage('pause');
  }, []);

  const resumeGame = useCallback(() => {
    clearInputs();
    setPage('play');
    syncMusic(stateRef.current, 'play');
  }, [isSound]);

  const startNewGame = useCallback((twoPlayer) => {
    if (stateRef.current?.frame > 0) {
      bankSession(PINBALL_PLAYTIME_KEY, frameSeconds(stateRef.current.frame));
    }
    const next = newPinballGame({
      twoPlayer,
      stage: 1,
      seed: (Date.now() ^ (twoPlayer ? 997 : 131)) >>> 0,
      highScore: readRecord(),
    });
    stateRef.current = next;
    saveProgress(next);
    setHasSaved(true);
    setHud(makeHudSnapshot(next));
    clearInputs();
    setPage('play');
    soundRef.current?.ensure();
    syncMusic(next, 'play');
  }, [isSound]);

  const continueFromSaved = useCallback(() => {
    const saved = readSaved();
    if (!saved) {
      startNewGame(false);
      return;
    }
    stateRef.current = saved;
    setHud(makeHudSnapshot(saved));
    clearInputs();
    setPage('play');
    soundRef.current?.ensure();
    syncMusic(saved, 'play');
  }, [isSound, startNewGame]);

  const continueAfterOver = useCallback(() => {
    const next = continuePinballGame(stateRef.current);
    stateRef.current = next;
    saveProgress(next);
    setHud(makeHudSnapshot(next));
    clearInputs();
    setPage('play');
    syncMusic(next, 'play');
  }, [isSound]);

  const exitToAtlas = useCallback(() => {
    clearInputs();
    soundRef.current?.stopMusic();
    if (stateRef.current && stateRef.current.phase !== 'ending' && (pageRef.current === 'play' || pageRef.current === 'pause')) {
      saveProgress(stateRef.current);
    }
    onExit?.();
  }, [onExit]);

  const joinCoop = useCallback(() => {
    // 加入音效要立刻播：tick 开头会清空事件队列，等到下一步就丢了。
    if (joinSecondPlayer(stateRef.current)) soundRef.current?.playEvent({ type: 'join2p' });
    setHud(makeHudSnapshot(stateRef.current));
  }, []);

  // 初始化音效与 Three.js 渲染器
  useEffect(() => {
    const sound = new PinballSound();
    sound.setEnabled(isSound);
    soundRef.current = sound;

    let cancelled = false;
    let view = null;
    if (fieldRef.current) {
      createPinballView(fieldRef.current).then((instance) => {
        if (cancelled) {
          instance.dispose();
          return;
        }
        view = instance;
        viewRef.current = instance;
        instance.render(stateRef.current, 1);
      });
    }

    return () => {
      cancelled = true;
      sound.dispose();
      soundRef.current = null;
      if (view) view.dispose();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    soundRef.current?.setEnabled(isSound);
    syncMusic(stateRef.current, page);
  }, [isSound, page]);

  // 换页或数据变化后补画一帧，避免暂停时还在空转渲染
  useEffect(() => {
    renderDirtyRef.current = true;
  }, [page, hud]);

  // 页面切换时自动将焦点放到主要按钮，方便 Xbox 手柄/键盘无缝导航
  useEffect(() => {
    if (page === 'play') return;
    const t = window.setTimeout(() => {
      const btn = shellRef.current?.querySelector('.rp-overlay button:not(:disabled)');
      btn?.focus({ preventScroll: true });
    }, 30);
    return () => window.clearTimeout(t);
  }, [page]);

  // 键盘与 Xbox 手柄监听
  useEffect(() => {
    const release = registerGamepadPlayer({
      isActive: () => pageRef.current === 'play',
      pause: pauseGame,
      release: clearInputs,
      interact: () => {},
      input(i, second) {
        const a = i.actions;
        const p1Action = a.has('confirm') || a.has('attack');
        if (p1Action && !pad1Ref.current.prevAction) p1PressQueueRef.current = true;
        pad1Ref.current = {
          left: i.direction < -0.22 || a.has('left'),
          right: i.direction > 0.22 || a.has('right'),
          axis: Math.abs(i.direction) > 0.16 ? i.direction : 0,
          action: p1Action,
          prevAction: p1Action,
        };

        if (second) {
          const b = second.actions;
          const p2Action = b.has('confirm') || b.has('attack');
          const p2Join = p2Action || b.has('pause');
          if (p2Action && !pad2Ref.current.prevAction) p2PressQueueRef.current = true;
          if (p2Join && !pad2Ref.current.prevJoin) p2JoinQueueRef.current = true;
          pad2Ref.current = {
            left: second.direction < -0.22 || b.has('left'),
            right: second.direction > 0.22 || b.has('right'),
            axis: Math.abs(second.direction) > 0.16 ? second.direction : 0,
            action: p2Action,
            prevAction: p2Action,
            prevJoin: p2Join,
          };
        } else {
          pad2Ref.current = { left: false, right: false, axis: 0, action: false, prevAction: false, prevJoin: false };
        }
      },
    });

    const abort = new AbortController();
    const opts = { signal: abort.signal };

    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const where = pageRef.current;

      if (where !== 'play') {
        if (e.code === 'Escape') {
          e.preventDefault();
          if (where === 'pause') resumeGame();
          else if (where === 'manual') setPage(manualReturn);
          else if (where === 'title') exitToAtlas();
          return;
        }
        if (MENU_MOVES[e.code]) {
          e.preventDefault();
          navigate(shellRef.current, MENU_MOVES[e.code]);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        pauseGame();
        return;
      }

      if (!e.repeat) {
        if (['Space', 'KeyJ', 'KeyW'].includes(e.code)) {
          e.preventDefault();
          p1PressQueueRef.current = true;
        }
        if (['Enter', 'ArrowUp', 'KeyL'].includes(e.code)) {
          e.preventDefault();
          if (stateRef.current.players[1].active) {
            p2PressQueueRef.current = true;
          } else {
            p2JoinQueueRef.current = true;
          }
        }
      }

      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
      pointerTargetXRef.current = null;
    }

    function onKeyUp(e) {
      keysRef.current.delete(e.code);
    }

    function onBlur() {
      clearInputs();
      if (pageRef.current === 'play') pauseGame();
    }

    window.addEventListener('keydown', onKeyDown, opts);
    window.addEventListener('keyup', onKeyUp, opts);
    window.addEventListener('blur', onBlur, opts);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && pageRef.current === 'play') pauseGame();
    }, opts);

    return () => {
      release();
      abort.abort();
    };
  }, [manualReturn, pauseGame, resumeGame, exitToAtlas]);

  // 主 60Hz 游戏循环 + 帧间插值渲染
  useEffect(() => {
    const clock = createFrameClock({ maxCatchUpMs: 64 });
    let acc = 0;
    let rafId = 0;
    let hudTick = 0;
    let saveTick = 0;
    // 输入对象复用：每帧不再新建对象
    const inputA = { left: false, right: false, axis: 0, action: false, actionPressed: false };
    const inputB = { left: false, right: false, axis: 0, action: false, actionPressed: false };
    const inputs = [inputA, inputB];

    function loop(now) {
      rafId = window.requestAnimationFrame(loop);
      const dt = clock.delta(now) / 1000;
      const st = stateRef.current;

      if (pageRef.current === 'play' && st) {
        acc = Math.min(acc + dt, FIXED_DT * 4);
        let stepped = false;

        while (acc >= FIXED_DT) {
          acc -= FIXED_DT;
          stepped = true;

          if (p2JoinQueueRef.current) {
            p2JoinQueueRef.current = false;
            // 加入音效要立刻播：tick 开头会清空事件队列，等到下一步就丢了。
            if (joinSecondPlayer(st)) soundRef.current?.playEvent({ type: 'join2p' });
          }

          const keys = keysRef.current;
          const twoP = st.players[1].active;

          // 鼠标/触屏直接引导 1P 弹板位置
          let p1Axis = pad1Ref.current.axis;
          const p1Left = keys.has('KeyA') || (!twoP && keys.has('ArrowLeft')) || pad1Ref.current.left;
          const p1Right = keys.has('KeyD') || (!twoP && keys.has('ArrowRight')) || pad1Ref.current.right;
          if (pointerTargetXRef.current != null) {
            const diff = pointerTargetXRef.current - st.players[0].x;
            if (Math.abs(diff) > 1.2) {
              p1Axis = Math.max(-1, Math.min(1, diff / 8));
            }
          }

          inputA.left = p1Left;
          inputA.right = p1Right;
          inputA.axis = p1Axis;
          inputA.action = keys.has('Space') || keys.has('KeyJ') || pad1Ref.current.action;
          inputA.actionPressed = p1PressQueueRef.current;

          inputB.left = (twoP && keys.has('ArrowLeft')) || pad2Ref.current.left;
          inputB.right = (twoP && keys.has('ArrowRight')) || pad2Ref.current.right;
          inputB.axis = pad2Ref.current.axis;
          inputB.action = (twoP && (keys.has('Enter') || keys.has('KeyL'))) || pad2Ref.current.action;
          inputB.actionPressed = p2PressQueueRef.current;

          p1PressQueueRef.current = false;
          p2PressQueueRef.current = false;

          const prevPhase = st.phase;
          const prevStage = st.stage;
          tickPinball(st, inputs);

          for (const ev of st.events) {
            soundRef.current?.playEvent(ev);
            if (ev.type === 'explode' || ev.type === 'bossDefeat' || ev.type === 'loseLife') {
              vibrateGamepad('hurt', 0);
            } else if (ev.type === 'bumper' || ev.type === 'coopCombo' || ev.type === 'powerBounce') {
              vibrateGamepad('hit', 0);
            }
          }

          if (st.stage !== prevStage || st.phase !== prevPhase) {
            syncMusic(st, pageRef.current);
            saveProgress(st);
            setRecord(readRecord());
            if (st.phase === 'gameover') {
              setHasSaved(true);
              setPage('gameover');
              setHud(makeHudSnapshot(st));
              break;
            }
            if (st.phase === 'ending') {
              setHasSaved(false);
              setPage('ending');
              setHud(makeHudSnapshot(st));
              break;
            }
          }
        }

        if (stepped) {
          hudTick++;
          saveTick++;
          if (hudTick >= 6) {
            hudTick = 0;
            setHud(makeHudSnapshot(st));
          }
          if (saveTick >= 180) {
            saveTick = 0;
            saveProgress(st);
          }
        }

        const alpha = Math.max(0, Math.min(1, acc / FIXED_DT));
        viewRef.current?.render(st, alpha);
        renderDirtyRef.current = false;
      } else if (st && renderDirtyRef.current) {
        // 暂停/标题页只补画一帧，不在后台空转
        viewRef.current?.render(st, 1);
        renderDirtyRef.current = false;
      }
    }

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // 鼠标/触屏操作 1P 弹簧板
  function mapPointerToWorldX(e) {
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    const ratio = (e.clientX - rect.left) / rect.width;
    return Math.max(WALL_LEFT, Math.min(WALL_RIGHT, ratio * WORLD_W));
  }

  function handleFieldPointerDown(e) {
    if (pageRef.current !== 'play') return;
    soundRef.current?.ensure();
    pointerTargetXRef.current = mapPointerToWorldX(e);
    p1PressQueueRef.current = true;
  }

  function handleFieldPointerMove(e) {
    if (pageRef.current !== 'play') return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    pointerTargetXRef.current = mapPointerToWorldX(e);
  }

  const toggleQuality = useCallback(() => {
    const next = quality === 'high' ? 'standard' : 'high';
    setQuality(next);
    viewRef.current?.setQuality(next);
  }, [quality]);

  const activeScore = hud ? hud.p1.score + hud.p2.score : 0;
  const stageCount = STAGES.length;

  return (
    <main className="rp-page" data-rp-page={page} ref={shellRef}>
      <div className="rp-screen">
        <div className="rp-stage">
          <LeftRail hud={hud} record={record} onJoin={joinCoop} />

          <section className="rp-arena">
            <div
              className="rp-field"
              ref={fieldRef}
              onPointerDown={handleFieldPointerDown}
              onPointerMove={handleFieldPointerMove}
            />

            <ArenaOverlays hud={hud} page={page} />

            {/* 标题页 */}
            {page === 'title' && (
              <div className="rp-overlay">
                <div className="rp-title-hero">
                  <img className="rp-title-art" src="./assets/atlas-pinball.webp" alt="蓝格轮轮与笑脸滚滚" />
                  <h1>滚滚弹珠城</h1>
                  <p>和蓝格轮轮、笑脸滚滚一起弹跳闯过 {stageCount} 座彩笔机关关，支持 1P 单人或 2P 双人合作！</p>
                </div>

                <div className="rp-menu-stack">
                  {hasSaved && (
                    <button type="button" className="rp-btn" onClick={continueFromSaved}>
                      {isPad && <PadKey button="A" />} 继续第 {stateRef.current.stage} 关
                    </button>
                  )}
                  <button type="button" className="rp-btn rp-btn-blue" onClick={() => startNewGame(false)}>
                    {isPad && !hasSaved && <PadKey button="A" />} 1P 单人闯关
                  </button>
                  <button type="button" className="rp-btn rp-btn-pink" onClick={() => startNewGame(true)}>
                    <UsersThree weight="bold" /> 2P 双人合作
                  </button>
                  <button
                    type="button"
                    className="rp-btn rp-btn-ghost"
                    onClick={() => {
                      setManualReturn('title');
                      setPage('manual');
                    }}
                  >
                    <BookOpen weight="bold" /> 游戏说明书
                  </button>
                  <button type="button" className="rp-btn rp-btn-ghost" data-gamepad-back="回世界地图" onClick={exitToAtlas}>
                    {isPad && <PadKey button="B" />} 回世界地图
                  </button>
                </div>
              </div>
            )}

            {/* 暂停页 */}
            {page === 'pause' && (
              <div className="rp-overlay">
                <div className="rp-title-hero">
                  <h1>休息一下</h1>
                  <p>{hud?.stageName} · 已玩 {formatPlaytime(frameSeconds(hud?.frame || 0))}</p>
                </div>
                <div className="rp-menu-stack">
                  <button type="button" className="rp-btn" onClick={resumeGame}>
                    {isPad && <PadKey button="A" />} 继续玩
                  </button>
                  <button type="button" className="rp-btn rp-btn-blue" onClick={onSound}>
                    {isSound ? <SpeakerHigh weight="bold" /> : <SpeakerSlash weight="bold" />}
                    声音：{isSound ? '开' : '关'}
                  </button>
                  <button type="button" className="rp-btn rp-btn-ghost" onClick={toggleQuality}>
                    画质：{quality === 'high' ? '最高' : '标准'}
                  </button>
                  <button
                    type="button"
                    className="rp-btn rp-btn-ghost"
                    onClick={() => {
                      setManualReturn('pause');
                      setPage('manual');
                    }}
                  >
                    <BookOpen weight="bold" /> 游戏说明书
                  </button>
                  <button type="button" className="rp-btn rp-btn-pink" onClick={() => startNewGame(Boolean(hud?.twoPlayer))}>
                    重新开始
                  </button>
                  <button type="button" className="rp-btn rp-btn-ghost" data-gamepad-back="回世界地图" onClick={exitToAtlas}>
                    {isPad && <PadKey button="B" />} 回世界地图
                  </button>
                </div>
              </div>
            )}

            {/* 命数用完：无限续关 */}
            {page === 'gameover' && (
              <div className="rp-overlay">
                <div className="rp-title-hero">
                  <h1>弹珠用完啦</h1>
                  <p>分数和当前关卡都已经替你留好，休息一下再出发吧！</p>
                </div>
                <div className="rp-summary-stats">
                  <div className="rp-stat-pill">
                    <small>当前关卡</small>
                    <strong>第 {hud?.stage} 关</strong>
                  </div>
                  <div className="rp-stat-pill">
                    <small>本局得分</small>
                    <strong>{activeScore}</strong>
                  </div>
                  <div className="rp-stat-pill">
                    <small>最高分</small>
                    <strong>{Math.max(record, hud?.highScore || 0)}</strong>
                  </div>
                </div>
                <div className="rp-menu-stack">
                  <button type="button" className="rp-btn" onClick={continueAfterOver}>
                    {isPad && <PadKey button="A" />} 从第 {hud?.stage} 关继续
                  </button>
                  <button type="button" className="rp-btn rp-btn-ghost" data-gamepad-back="回世界地图" onClick={exitToAtlas}>
                    {isPad && <PadKey button="B" />} 回世界地图
                  </button>
                </div>
              </div>
            )}

            {/* 20 关全通结局 */}
            {page === 'ending' && (
              <div className="rp-overlay">
                <div className="rp-title-hero">
                  <img className="rp-title-art" src="./assets/atlas-pinball.webp" alt="通关庆祝" />
                  <h1>弹珠城大胜利！</h1>
                  <p>蓝格轮轮和笑脸滚滚一起通关了全部 {stageCount} 座欢乐机关关！</p>
                </div>
                <div className="rp-summary-stats">
                  <div className="rp-stat-pill">
                    <small>最终得分</small>
                    <strong>{activeScore}</strong>
                  </div>
                  <div className="rp-stat-pill">
                    <small>最高纪录</small>
                    <strong>{Math.max(record, hud?.highScore || 0)}</strong>
                  </div>
                  <div className="rp-stat-pill">
                    <small>本局时长</small>
                    <strong>{formatPlaytime(frameSeconds(hud?.frame || 0))}</strong>
                  </div>
                </div>
                <div className="rp-menu-stack">
                  <button type="button" className="rp-btn" onClick={() => startNewGame(Boolean(hud?.twoPlayer))}>
                    {isPad && <PadKey button="A" />} 再玩一轮
                  </button>
                  <button type="button" className="rp-btn rp-btn-ghost" data-gamepad-back="回世界地图" onClick={exitToAtlas}>
                    {isPad && <PadKey button="B" />} 回世界地图
                  </button>
                </div>
              </div>
            )}

            {/* 游戏说明书 */}
            {page === 'manual' && (
              <PinballManual isPad={isPad} onClose={() => setPage(manualReturn)} />
            )}
          </section>

          <RightRail hud={hud} isPad={isPad} isSound={isSound} onPause={pauseGame} onSound={onSound} />
        </div>
      </div>
    </main>
  );
}
