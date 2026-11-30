import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Pause, Play, SpeakerHigh, SpeakerSlash, Sparkle } from '@phosphor-icons/react';
import { navigate, registerGamepadPlayer, vibrateGamepad } from '../input/gamepad.js';
import { useGamepad } from '../input/GamepadSupport.jsx';
import { PadKey } from '../input/PadKey.jsx';
import { ISLAND_PLAYTIME_KEY, bankSession, formatPlaytime, frameSeconds, recordSession } from '../playtime.js';
import {
  FIXED_DT,
  HEROES,
  MAX_VITALITY,
  RECORD_KEY,
  SAVE_KEY,
  continueIslandGame,
  decodeIslandGame,
  encodeIslandGame,
  newIslandGame,
  tickIsland,
} from './engine.js';
import { TOTAL_STAGES, themeAt } from './stages.js';
import { createIslandView, readQuality } from './view.js';
import { createFrameClock } from '../frame-clock.js';
import { IslandSound } from './sound.js';
import { IslandManual } from './Manual.jsx';
import './adventure-island.css';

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
    return decodeIslandGame(localStorage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

function readRecord() {
  try {
    return Number(localStorage.getItem(RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeRecord(score) {
  try {
    const prev = readRecord();
    if (score > prev) localStorage.setItem(RECORD_KEY, String(score));
  } catch {
    /* 存储不可用时忽略 */
  }
}

function VitalityMeter({ vitality }) {
  const filled = Math.ceil((Math.max(0, vitality) / MAX_VITALITY) * 16);
  const low = filled <= 3;
  return (
    <div className="ai-vitality-block" aria-label={`体力 ${filled} / 16`}>
      <div className="ai-vitality-head">
        <span>体力槽</span>
        <span>{filled} / 16</span>
      </div>
      <div className="ai-vitality-bars">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} className={`ai-vitality-pip ${i < filled ? (low ? 'on low' : 'on') : ''}`} />
        ))}
      </div>
    </div>
  );
}

function BossBar({ boss }) {
  if (!boss || boss.defeated) return null;
  const pct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
  return (
    <div className="ai-boss-bar" role="status" aria-label={`${boss.name} 血量 ${boss.hp} / ${boss.maxHp}`}>
      <div className="ai-boss-head">
        <strong>{boss.name}</strong>
        <span>{boss.hp} / {boss.maxHp}</span>
      </div>
      <div className="ai-boss-track">
        <i className="ai-boss-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function AdventureIsland({ isSound, onSound, onExit, isResuming = false }) {
  const { isPadUi } = useGamepad();
  const [saved, setSaved] = useState(() => readSaved());
  const [heroChoice, setHeroChoice] = useState(() => readSaved()?.hero || 'sister');
  const [page, setPage] = useState('title'); // title | play | pause | manual | gameover | ending
  const [manualBack, setManualBack] = useState('title');
  const [quality, setQuality] = useState(() => readQuality());
  const [hud, setHud] = useState(null);

  const shellRef = useRef(null);
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const soundRef = useRef(null);
  const stateRef = useRef(null);
  const pageRef = useRef(page);
  const keysRef = useRef(new Set());
  const padInputRef = useRef({ left: false, right: false, jump: false, attack: false });
  const touchRef = useRef({ left: false, right: false, jump: false, attack: false });

  pageRef.current = page;

  function persist(state = stateRef.current) {
    if (!state) return true;
    try {
      writeRecord(Math.max(state.score, state.hiScore));
      recordSession(ISLAND_PLAYTIME_KEY, frameSeconds(state.frame));
      localStorage.setItem(SAVE_KEY, encodeIslandGame(state));
      setSaved(state);
      return true;
    } catch {
      return false;
    }
  }

  // 奖励关在主线终点之外，按回去的入口算地貌
  function playerTheme(state) {
    return themeAt(state.stage, state.inBonus ? state.inBonus.returnX : state.player.x);
  }

  function syncHud(state) {
    if (!state) return;
    setHud({
      hero: state.hero,
      score: state.score,
      hiScore: Math.max(state.hiScore, readRecord()),
      lives: state.lives,
      vitality: state.vitality,
      code: state.stage.code,
      areaName: state.stage.areaName,
      themeName: playerTheme(state).name,
      section: state.sectionIndex + 1,
      sectionTotal: state.stage.sections.length,
      checkpoint: state.checkpointIndex + 1,
      checkpointTotal: state.stage.checkpoints.length,
      inBonus: Boolean(state.inBonus),
      weapon: state.player.weapon,
      skateboard: state.player.skateboard,
      fairyTimer: state.player.fairyTimer,
      eggplantTimer: state.player.eggplantTimer,
      hasBee: state.hasBee,
      phase: state.phase,
      boss: state.boss ? { ...state.boss } : null,
      seconds: frameSeconds(state.frame),
    });
  }

  function desiredTrack(state, currentPage) {
    if (currentPage === 'title') return 'title';
    if (currentPage === 'ending' || state?.phase === 'ending') return 'ending';
    if (currentPage === 'gameover' || state?.phase === 'gameOver') return 'gameOver';
    if (currentPage !== 'play' || !state) return null;
    if (state.phase === 'stageClear') return 'clear';
    if (state.phase === 'miss') return 'miss';
    if (state.player.fairyTimer > 0) return 'invincible';
    if (state.boss && !state.boss.defeated) return 'boss';
    return playerTheme(state).music || 'island';
  }

  function startNewRun(chosenHero = heroChoice) {
    if (saved) bankSession(ISLAND_PLAYTIME_KEY, frameSeconds(saved.frame));
    const hi = readRecord();
    const fresh = newIslandGame({ hero: chosenHero, startStage: 0, hiScore: hi });
    stateRef.current = fresh;
    keysRef.current.clear();
    persist(fresh);
    syncHud(fresh);
    soundRef.current?.wake();
    soundRef.current?.setPaused(false);
    setPage('play');
  }

  function resumeSavedRun() {
    const existing = stateRef.current || readSaved();
    if (!existing) {
      startNewRun(heroChoice);
      return;
    }
    const active = existing.phase === 'gameOver' ? continueIslandGame(existing) : existing;
    stateRef.current = active;
    keysRef.current.clear();
    syncHud(active);
    soundRef.current?.wake();
    soundRef.current?.setPaused(false);
    setPage('play');
  }

  function continueFromGameOver() {
    const cur = stateRef.current;
    if (!cur) return startNewRun(heroChoice);
    const next = continueIslandGame(cur);
    stateRef.current = next;
    keysRef.current.clear();
    persist(next);
    syncHud(next);
    soundRef.current?.wake();
    soundRef.current?.setPaused(false);
    setPage('play');
  }

  function pauseGame() {
    if (pageRef.current !== 'play') return;
    keysRef.current.clear();
    touchRef.current = { left: false, right: false, jump: false, attack: false };
    persist();
    soundRef.current?.setPaused(true);
    setPage('pause');
  }

  function resumeFromPause() {
    keysRef.current.clear();
    soundRef.current?.wake();
    soundRef.current?.setPaused(false);
    setPage('play');
  }

  function openManual(from) {
    setManualBack(from);
    setPage('manual');
  }

  function exitToWorld() {
    persist();
    soundRef.current?.close();
    onExit?.();
  }

  // 初始化本地 2A03 音效引擎
  useEffect(() => {
    const audio = new IslandSound(isSound);
    soundRef.current = audio;
    return () => {
      audio.close();
      soundRef.current = null;
    };
  }, []);

  useEffect(() => {
    soundRef.current?.setEnabled(isSound);
  }, [isSound]);

  const didAutoResume = useRef(false);
  useEffect(() => {
    if (!isResuming || didAutoResume.current) return;
    const existing = readSaved();
    if (!existing || existing.phase === 'ending') return;
    didAutoResume.current = true;
    resumeSavedRun();
  }, [isResuming]);

  // 初始化 Three.js 高清舞台
  useEffect(() => {
    let disposed = false;
    const host = hostRef.current;
    if (!host) return undefined;
    createIslandView(host).then((view) => {
      if (disposed) {
        view.dispose();
        return;
      }
      viewRef.current = view;
      if (stateRef.current) view.render(stateRef.current, 1);
    });
    return () => {
      disposed = true;
      viewRef.current?.dispose();
      viewRef.current = null;
    };
  }, []);

  // 主 60Hz 固定步长循环 + 帧间插值渲染
  useEffect(() => {
    let rafId = 0;
    let stopped = false;
    let acc = 0;
    const clock = createFrameClock({ maxCatchUpMs: 100 });
    let hudTick = 0;
    let saveTick = 0;

    const frameLoop = (now) => {
      if (stopped) return;
      rafId = requestAnimationFrame(frameLoop);
      const dt = clock.delta(now) / 1000;

      const curPage = pageRef.current;
      const state = stateRef.current;
      const audio = soundRef.current;

      if (curPage !== 'play' || !state) {
        if (audio) {
          audio.playTrack(desiredTrack(state, curPage));
          if (curPage === 'title' || curPage === 'ending') {
            acc += dt;
            while (acc >= FIXED_DT) {
              acc -= FIXED_DT;
              audio.stepFrame();
            }
          } else acc = 0;
        } else acc = 0;
        return;
      }

      acc += dt;
      while (acc >= FIXED_DT) {
        acc -= FIXED_DT;
        viewRef.current?.capturePose(state);
        const k = keysRef.current;
        const pad = padInputRef.current;
        const touch = touchRef.current;
        const input = {
          left: k.has('ArrowLeft') || k.has('KeyA') || pad.left || touch.left,
          right: k.has('ArrowRight') || k.has('KeyD') || pad.right || touch.right,
          jump: k.has('KeyK') || k.has('Space') || k.has('ArrowUp') || k.has('KeyW') || pad.jump || touch.jump,
          attack: k.has('KeyJ') || k.has('KeyZ') || k.has('KeyX') || pad.attack || touch.attack,
        };
        tickIsland(state, input);

        // 处理音效、粒子与手柄震动
        if (state.events.length) {
          viewRef.current?.ingestEvents(state.events);
          for (const ev of state.events) {
            audio?.effect(ev.type, ev);
            if (ev.type === 'miss' || ev.type === 'trip' || ev.type === 'skateBreak') {
              vibrateGamepad('hurt');
            } else if (ev.type === 'bossDefeat' || ev.type === 'enemyKill' || ev.type === 'bossHit') {
              vibrateGamepad('hit');
            }
          }
        }

        if (audio) {
          audio.playTrack(desiredTrack(state, 'play'));
          audio.stepFrame();
        }

        if (state.phase === 'gameOver') {
          persist(state);
          syncHud(state);
          setPage('gameover');
          break;
        }
        if (state.phase === 'ending') {
          persist(state);
          syncHud(state);
          setPage('ending');
          break;
        }

        hudTick++;
        saveTick++;
      }

      if (hudTick >= 4) {
        hudTick = 0;
        syncHud(state);
      }
      if (saveTick >= 180) {
        saveTick = 0;
        persist(state);
      }
      viewRef.current?.render(state, Math.max(0, Math.min(1, acc / FIXED_DT)));
    };

    rafId = requestAnimationFrame(frameLoop);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  // 注册 Xbox 手柄玩家（游玩中直驱，失焦或断开自动暂停并清空输入）
  useEffect(() => {
    const clearPad = () => {
      padInputRef.current = { left: false, right: false, jump: false, attack: false };
    };
    const unregister = registerGamepadPlayer({
      isActive: () => pageRef.current === 'play',
      pause: pauseGame,
      release: clearPad,
      interact: () => {},
      input(i) {
        const a = i.actions;
        padInputRef.current = {
          left: i.direction < -0.25 || a.has('left'),
          right: i.direction > 0.25 || a.has('right'),
          jump: a.has('confirm') || a.has('up'),
          attack: a.has('attack') || a.has('back'),
        };
      },
    });
    return () => {
      clearPad();
      unregister?.();
    };
  }, []);

  // 键盘导航、游戏按键、窗口失焦与桌面关闭落盘
  useEffect(() => {
    const ctrl = new AbortController();
    const opts = { signal: ctrl.signal };

    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const where = pageRef.current;
      if (where !== 'play') {
        if (e.repeat && ['Enter', 'Space', 'KeyJ'].includes(e.code)) {
          e.preventDefault();
          return;
        }
        if (MENU_MOVES[e.code]) {
          e.preventDefault();
          const dir = MENU_MOVES[e.code];
          navigate(shellRef.current, dir);
          if (where === 'manual' && (dir === 'left' || dir === 'right') && document.activeElement?.getAttribute('role') === 'tab') {
            document.activeElement.click();
          }
          return;
        }
        if (e.code === 'KeyJ') {
          e.preventDefault();
          const active = document.activeElement;
          if (active && shellRef.current?.contains(active) && active.tagName === 'BUTTON' && !active.disabled) {
            active.click();
          }
          return;
        }
        if (e.code === 'Escape' && !e.repeat) {
          e.preventDefault();
          shellRef.current?.querySelector('[data-gamepad-back]')?.click();
        }
        return;
      }

      if ((e.code === 'Escape' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        pauseGame();
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyZ', 'KeyX'].includes(e.code)) {
        e.preventDefault();
        soundRef.current?.wake();
        keysRef.current.add(e.code);
      }
    }

    function onKeyUp(e) {
      keysRef.current.delete(e.code);
    }

    window.addEventListener('keydown', onKeyDown, opts);
    window.addEventListener('keyup', onKeyUp, opts);
    window.addEventListener('blur', pauseGame, opts);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); }, opts);
    window.addEventListener('pagehide', () => persist(), opts);
    window.addEventListener('garden:prepare-close', (e) => { if (!persist()) e.preventDefault(); }, opts);
    return () => ctrl.abort();
  }, []);

  // 切换页面后自动聚焦首选按钮（便于手柄与键盘无缝操作）
  useLayoutEffect(() => {
    if (page === 'play') return;
    shellRef.current?.querySelector('.ai-panel button, .ai-manual button')?.focus({ preventScroll: true });
  }, [page]);

  const activeHero = HEROES[hud?.hero || heroChoice] || HEROES.sister;
  const isPlaying = page === 'play';
  const hasSavedRun = Boolean(saved && saved.phase !== 'ending');

  function toggleQuality() {
    const next = quality === 'high' ? 'standard' : 'high';
    viewRef.current?.setQuality(next);
    setQuality(next);
  }

  return (
    <main
      ref={shellRef}
      className="ai-page home-page"
      data-gamepad-page={`adventure-island-${page}`}
      data-ai-page={page}
    >
      <div className="ai-screen">
        <div className="ai-stage">
          {/* 左侧彩笔信息栏 */}
          <aside className="ai-rail" aria-label="主角状态与体力">
            <div className="ai-rail-card">
              <div className="ai-hero-badge">
                <img src={activeHero.art} alt={activeHero.label} />
                <div>
                  <strong>{activeHero.name}</strong>
                  <small>{activeHero.label}</small>
                </div>
              </div>
              <strong className="ai-rail-score" aria-label="当前分数">
                {String(hud?.score ?? 0).padStart(7, '0')}
              </strong>
              <span>命数 ×{hud?.lives ?? 5}</span>
              <VitalityMeter vitality={hud?.vitality ?? MAX_VITALITY} />
            </div>

            <div className="ai-rail-card">
              <div className="ai-gear-tags" aria-label="装备与状态">
                {(hud?.weapon ?? 'axe') === 'axe' && <span className="ai-gear-pill">石斧</span>}
                {hud?.weapon === 'fireball' && <span className="ai-gear-pill fire">红火球</span>}
                {hud?.skateboard && <span className="ai-gear-pill skate">彩笔滑板</span>}
                {(hud?.fairyTimer ?? 0) > 0 && <span className="ai-gear-pill fairy">妖精无敌</span>}
                {hud?.hasBee && <span className="ai-gear-pill bee">小蜜蜂</span>}
                {(hud?.eggplantTimer ?? 0) > 0 && <span className="ai-gear-pill eggplant">坏茄子</span>}
              </div>
              <small style={{ color: '#cde8ff' }}>
                {hud?.weapon === 'fireball' ? '红火球可扑灭营火！' : '敲白蛋升级红火球或找滑板！'}
              </small>
              <small style={{ color: '#cfe8ff' }}>本局已玩 {formatPlaytime(hud?.seconds ?? 0)}</small>
            </div>
          </aside>

          {/* 中央 4:3 高清彩笔战场 */}
          <div className="ai-arena">
            <div ref={hostRef} className="ai-field" aria-hidden={!isPlaying} />
            {isPlaying && hud?.boss && <BossBar boss={hud.boss} />}
            {isPlaying && hud?.phase === 'stageClear' && (
              <div className="ai-stage-banner" role="status">
                <strong>第 {hud.code} 关过关！</strong>
                <span>剩余体力化作彩笔加分……</span>
              </div>
            )}
            {isPlaying && (
              <div className="ai-touch-controls" aria-label="触屏按键">
                <div className="ai-touch-group">
                  <button
                    type="button"
                    className="ai-touch-btn"
                    onPointerDown={() => { touchRef.current.left = true; }}
                    onPointerUp={() => { touchRef.current.left = false; }}
                    onPointerCancel={() => { touchRef.current.left = false; }}
                  >左</button>
                  <button
                    type="button"
                    className="ai-touch-btn"
                    onPointerDown={() => { touchRef.current.right = true; }}
                    onPointerUp={() => { touchRef.current.right = false; }}
                    onPointerCancel={() => { touchRef.current.right = false; }}
                  >右</button>
                </div>
                <div className="ai-touch-group">
                  <button
                    type="button"
                    className="ai-touch-btn"
                    onPointerDown={() => { touchRef.current.attack = true; }}
                    onPointerUp={() => { touchRef.current.attack = false; }}
                    onPointerCancel={() => { touchRef.current.attack = false; }}
                  >扔</button>
                  <button
                    type="button"
                    className="ai-touch-btn"
                    onPointerDown={() => { touchRef.current.jump = true; }}
                    onPointerUp={() => { touchRef.current.jump = false; }}
                    onPointerCancel={() => { touchRef.current.jump = false; }}
                  >跳</button>
                </div>
              </div>
            )}
          </div>

          {/* 右侧彩笔信息栏 */}
          <aside className="ai-rail" aria-label="关卡与操作提示">
            <div className="ai-rail-card ai-hi-box">
              <span>最高分</span>
              <strong>{String(hud?.hiScore ?? readRecord()).padStart(7, '0')}</strong>
            </div>

            <div className="ai-stage-pill">
              <strong>第 {hud?.code ?? '1'} 关 · {hud?.areaName ?? '椰风海滩'}</strong>
              <small>{hud ? `地貌 ${hud.section}/${hud.sectionTotal} · ${hud.themeName}` : '地貌 1/4 · 椰林丛林'}</small>
              <small>{hud?.inBonus ? '云端奖励关' : `路标 ${hud?.checkpoint ?? 1} / ${hud?.checkpointTotal ?? 1}`}</small>
            </div>

            <div className="ai-rail-card ai-rail-hints">
              {isPadUi ? (
                <>
                  <span><PadKey name="LS" /> 左右跑</span>
                  <span><PadKey name="A" /> 跳跃</span>
                  <span><PadKey name="X" /> 投掷 / 加速</span>
                  <span><PadKey name="Menu" /> 暂停</span>
                </>
              ) : (
                <>
                  <span><kbd className="ai-kbd">A</kbd><kbd className="ai-kbd">D</kbd> 移动</span>
                  <span><kbd className="ai-kbd">K</kbd> 跳跃</span>
                  <span><kbd className="ai-kbd">J</kbd> 投掷 / 加速</span>
                  <span><kbd className="ai-kbd">Esc</kbd> 暂停</span>
                </>
              )}
            </div>

            <div className="ai-rail-actions">
              <button type="button" onClick={pauseGame}>
                <Pause size={18} weight="bold" />暂停
              </button>
              <button type="button" onClick={onSound}>
                {isSound ? <SpeakerHigh size={18} weight="bold" /> : <SpeakerSlash size={18} weight="bold" />}
                {isSound ? '声音开' : '已静音'}
              </button>
            </div>
          </aside>
        </div>

        {/* 标题选角页 */}
        {page === 'title' && (
          <div className="ai-overlay is-title">
            <section className="ai-panel" aria-label="冒险岛标题页">
              <span className="ai-eyebrow">东海海岛 · FC 经典彩笔版</span>
              <h1>冒险岛</h1>
              <p className="ai-subtitle">
                {TOTAL_STAGES} 座海岛，每座都是一整条长长的大关！一路穿过四种地貌，乘木筏、躲落石、踩云梯，找出藏在路上的云端奖励关，扔石斧打败关底的变脸大魔王。
              </p>

              <div className="ai-hero-picker" role="group" aria-label="选择主人公">
                {Object.values(HEROES).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ai-hero-card"
                    data-hero={item.id}
                    aria-pressed={heroChoice === item.id}
                    onClick={() => {
                      setHeroChoice(item.id);
                      soundRef.current?.wake();
                      soundRef.current?.effect('fruit');
                    }}
                  >
                    <img src={item.art} alt={item.label} />
                    <div>
                      <strong>{item.name}</strong>
                      <span>{item.label} · 踏上海岛出发</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="ai-stats-strip">
                <span>最高分：{String(readRecord()).padStart(7, '0')}</span>
                {hasSavedRun && (
                  <span>
                    已保存：第 {saved.stage.code} 关 {saved.stage.areaName} 路标 {saved.checkpointIndex + 1}（{HEROES[saved.hero]?.name || '姐姐'} · {saved.lives} 命）
                  </span>
                )}
              </div>

              <div className="ai-actions">
                {hasSavedRun && (
                  <button type="button" className="ai-btn ai-btn-primary" onClick={resumeSavedRun}>
                    <Play size={20} weight="fill" />继续冒险（第 {saved.stage.code} 关）
                  </button>
                )}
                <button
                  type="button"
                  className={`ai-btn ${hasSavedRun ? '' : 'ai-btn-primary'}`}
                  onClick={() => startNewRun(heroChoice)}
                >
                  <Sparkle size={20} weight="fill" />
                  {hasSavedRun ? `用${HEROES[heroChoice].name}重新开始` : `选${HEROES[heroChoice].name}出发`}
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" onClick={() => openManual('title')}>
                  <BookOpen size={20} weight="bold" />游戏说明书
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" data-gamepad-back onClick={exitToWorld}>
                  返回世界地图
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 暂停页 */}
        {page === 'pause' && (
          <div className="ai-overlay">
            <section className="ai-panel" aria-label="游戏已暂停">
              <span className="ai-eyebrow">休息一下 · 进度已自动保存</span>
              <h2>第 {hud?.code ?? '1'} 关 · {hud?.areaName} · {hud?.themeName}</h2>
              <div className="ai-stats-strip">
                <span>主角：{activeHero.label}</span>
                <span>得分：{hud?.score ?? 0}</span>
                <span>本局已玩：{formatPlaytime(hud?.seconds ?? 0)}</span>
              </div>
              <div className="ai-actions">
                <button type="button" className="ai-btn ai-btn-primary" data-gamepad-back onClick={resumeFromPause}>
                  <Play size={20} weight="fill" />继续游玩
                </button>
                <button type="button" className="ai-btn" onClick={() => openManual('pause')}>
                  <BookOpen size={20} weight="bold" />游戏说明书
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" onClick={toggleQuality}>
                  画质：{quality === 'high' ? '最高' : '标准'}
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" onClick={onSound}>
                  {isSound ? '声音：开' : '声音：关'}
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" onClick={() => startNewRun(heroChoice)}>
                  重新从第 1 关开始
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" onClick={exitToWorld}>
                  回世界地图
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 说明书 */}
        {page === 'manual' && (
          <div className="ai-overlay">
            <IslandManual isPadUi={isPadUi} onClose={() => setPage(manualBack)} />
          </div>
        )}

        {/* Game Over 续关页 */}
        {page === 'gameover' && (
          <div className="ai-overlay">
            <section className="ai-panel" aria-label="命数用完">
              <span className="ai-eyebrow">休息一下再出发</span>
              <h2>这一轮的 5 条命用完啦</h2>
              <p className="ai-subtitle">
                你已经闯到了第 {hud?.code ?? '1'} 关的第 {hud?.checkpoint ?? 1} 个路标，拿到 {hud?.score ?? 0} 分！可以从这个路标继续，再领 5 条命。
              </p>
              <div className="ai-actions">
                <button type="button" className="ai-btn ai-btn-primary" onClick={continueFromGameOver}>
                  从第 {hud?.code ?? '1'} 关路标 {hud?.checkpoint ?? 1} 继续（+5 命）
                </button>
                <button type="button" className="ai-btn" onClick={() => setPage('title')}>
                  回标题换角色
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" data-gamepad-back onClick={exitToWorld}>
                  回世界地图
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 第 8 关通关彩虹海滩大结局 */}
        {page === 'ending' && (
          <div className="ai-overlay is-ending">
            <section className="ai-panel" aria-label="通关庆祝结局">
              <span className="ai-eyebrow">全部 {TOTAL_STAGES} 座海岛大通关！</span>
              <h1>{activeHero.name}救出了海岛小伙伴！</h1>
              <p className="ai-subtitle">
                8 位变脸大魔王都被彩笔石斧和火球打跑啦！海滩上升起大彩虹，大家一起开水果派对吧！
              </p>
              <div className="ai-stats-strip">
                <span>最终得分：{hud?.score ?? 0}</span>
                <span>历史最高：{hud?.hiScore ?? readRecord()}</span>
                <span>冒险时长：{formatPlaytime(hud?.seconds ?? 0)}</span>
              </div>
              <div className="ai-actions">
                <button type="button" className="ai-btn ai-btn-primary" onClick={() => startNewRun(heroChoice)}>
                  再玩一轮
                </button>
                <button type="button" className="ai-btn" onClick={() => setPage('title')}>
                  回标题换角色
                </button>
                <button type="button" className="ai-btn ai-btn-quiet" data-gamepad-back onClick={exitToWorld}>
                  回世界地图
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
