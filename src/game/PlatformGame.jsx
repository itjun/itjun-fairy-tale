import { registerGamepadPlayer, vibrateGamepad } from '../input/gamepad.js';
import { useGamepad } from '../input/GamepadSupport.jsx';
import { CombatAudio } from './combat-audio.js';
import { CHARACTERS } from './characters.js';
import { WorldPicker } from './WorldPicker.jsx';
import { CharacterCamp } from './CharacterCamp.jsx';
import { PauseBook } from './PauseBook.jsx';
import { DeathPanel } from './DeathPanel.jsx';
import { recommendedStarter, isValidStarter } from './starter-build.js';
import { LifeLootPanel } from './LifeLootPanel.jsx';
import { SkillPicker } from './SkillPicker.jsx';
import { WeaponPicker } from './WeaponPicker.jsx';
import { skillOptions } from './skill-selection.js';
import { switchableWeapons, currentWeapon } from './attack-bindings.js';
import { WEAPONS } from '../../shared/adventure-catalog.js';
import { padPlayIntent } from './pad-shortcuts.js';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, House, Trophy, Check } from '@phosphor-icons/react';
import { RoomHud, RunOverview } from './RoomHud.jsx';
import { OptionsPage } from '../OptionsPage.jsx';
import { DEFAULT_DIFFICULTY } from './difficulty.js';
import { readAlbum, writeAlbum, recordAlbum, lockedItems } from '../album/album.js';
import { GardenEngine } from './engine.js';
import { parkActiveAdventure, readAdventure, writeAdventure } from './save.js';
import { COLLECTIBLES } from './collectibles.js';
import { RewardPanel } from './AdventurePanels.jsx';
import { PaintingPanel } from './PaintingPanel.jsx';
import './adventure.css';
import './painting.css';
import { PLAYABLE_WORLDS as WORLD_ACTS, findStage } from '../../shared/levels.js';
import { ADVENTURE_WORLDS, isLastAdventureWorld, nextAdventureWorld } from '../../shared/world-atlas.js';
import { carryToNextWorld } from '../../shared/adventure-cycle.js';
import { queueRun, flushScores, saveOnLeave } from '../scores/client.js';
import './game.css';
import './boss.css';
const initialStats = { flowers: 0, distance: 0, gardens: 0, score: 0, platform: 0, seconds: 0, message: '', positions: [], platforms: 0 };
function makeSeed(previous) { const value=crypto.getRandomValues(new Uint32Array(1))[0]; return value===previous ? (value+1)>>>0 : value; }
function restStatus(game) {
  if (game.survival.phase === 'over') return 'ended';
  if (game.survival.phase === 'fallen') return 'fallen';
  if (game.journey.pending) return 'reward';
  if (game.combatLoot.pendingId !== null) return 'life-loot';
  return game.isCompleted ? 'completed' : 'paused';
}
export function PlatformGame({ onExit, onBackToWorlds, onLaunchGame, initialSound = true, entry = 'continue' }) {
  const gamepadState = useGamepad();
  const host = useRef(null), engine = useRef(null), menu = useRef(null), audio = useRef(null);
  const picked = typeof entry === 'object' && entry?.kind === 'pick' ? entry : null;
  const [initialSaved] = useState(readAdventure);
  const saved = useRef(picked ? (picked.saved || null) : entry === 'continue' ? initialSaved : null);
  const carriedAdventure = useRef(null), carriedSurvival = useRef(null);
  const [character, setCharacter] = useState(() => saved.current?.state.survival?.character || 'sister');
  const [starterBuilds,setStarterBuilds]=useState(()=>{
    let stored; try { stored=JSON.parse(localStorage.getItem('garden-starter-builds-v2')); } catch {}
    return Object.fromEntries(Object.keys(CHARACTERS).map(id=>[id,isValidStarter(stored?.[id])?stored[id]:recommendedStarter(id)]));
  });
  const restartBuild = useRef(null), restartDifficulty = useRef(null), overviewFrom = useRef('paused');
  const pickerOrigin = useRef(null);
  const skillsFrom = useRef('playing');
  const pauseFocus = useRef(null);
  const [pauseSaveError, setPauseSaveError] = useState('');
  const [optionsCategory, setOptionsCategory] = useState('game');
  const [albumNotice, setAlbumNotice] = useState(null);
  useEffect(()=>{try { localStorage.setItem('garden-starter-builds-v2',JSON.stringify(starterBuilds)); } catch {}},[starterBuilds]);
  const isAutoStart = useRef(!!picked?.saved), isResumeSaved = useRef(true);
  const sound = useRef(initialSound), run = useRef(null), statusRef = useRef('loading'), isMounted = useRef(true), enterCamp = useRef(!!picked && !picked.saved);
  const [isSound, setIsSound] = useState(initialSound);
  const [map, setMap] = useState(() => ({
    seed: saved.current?.run.seed ?? makeSeed(),
    levelId: picked?.level?.id || initialSaved?.run.levelId || ADVENTURE_WORLDS[0].id,
  }));
  const { seed, levelId } = map;
  const count = 1;
  const level = findStage(levelId);
  const levelIndex = level.worldIndex;
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [sync, setSync] = useState({ isSaved: true, message: '出发后自动记录积分' });
  const [stats, setStats] = useState(initialStats);
  function changeStatus(value) { statusRef.current = value; setStatus(value); }
  function snapshotRun(snapshot, state) {
    if (!run.current) return null;
    if (run.current.status === 'completed') state = 'completed';
    if (engine.current.survival.phase === 'over') state = 'ended';
    run.current = { ...run.current, flowers: snapshot.flowers, collectedIds: snapshot.collectedIds || [], defeatedIds: snapshot.defeatedIds || [], platform: snapshot.platform, seconds: snapshot.seconds, status: state, revision: run.current.revision + 1 };
    { try { writeAdventure(run.current,engine.current.exportState()); isResumeSaved.current=true; } catch { isResumeSaved.current=false; setSync({isSaved:false,message:'本机空间不足，暂时不能保存续关'}); } }
    return run.current;
  }
  async function persist(snapshot, state) {
    const record = snapshotRun(snapshot, state);
    if (record) queueRun(record);
    setSync({ isSaved: false, message: '正在保存积分…' });
    const result = await flushScores();
    if (isMounted.current) setSync(isResumeSaved.current ? result : {isSaved:false,message:'积分已记录，但续关暂未保存，请腾出本机空间后重试'});
  }
  // 引擎报来的画册事件：记进本机画册，点亮了新的一块就在画面上说一声。
  function noteAlbum(event) {
    const result = recordAlbum(readAlbum(), event);
    if (!writeAlbum(result.album) || !result.gained) return;
    setAlbumNotice({ id: crypto.randomUUID(), text: result.completed.length ? `集满《${result.completed[0].name}》，画册里解锁了新东西！` : `画册点亮了 ${result.gained} 块！` });
  }
  useEffect(() => {
    if (!albumNotice) return;
    const timer = setTimeout(() => setAlbumNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [albumNotice]);
  function toggleSound() {
    sound.current = !isSound; setIsSound(!isSound);
    audio.current ||= new CombatAudio(); audio.current.setMuted(!sound.current); if (sound.current) audio.current.unlock();
  }
  function playSound(type) {
    if (['player-hurt', 'life-lost'].includes(type)) vibrateGamepad('hurt');
    else if (type.endsWith(':hit') || type.endsWith(':defeat')) vibrateGamepad('hit');
    audio.current ||= new CombatAudio(); audio.current.setMuted(!sound.current); audio.current.play(type);
  }
  useEffect(() => {
    isMounted.current = true;
    function leave() {
      const record = snapshotRun(engine.current?.snapshot() || initialStats, 'paused');
      if (record) { if(window.gardenDesktop) queueRun(record); else saveOnLeave(record); }
    }
    window.addEventListener('pagehide', leave);
    function prepareClose(event) {
      engine.current?.pause(true);
      const record = snapshotRun(engine.current?.snapshot() || initialStats, 'paused');
      if (record) queueRun(record);
      if (!isResumeSaved.current) event.preventDefault();
      if (run.current) { setStats(engine.current?.snapshot() || initialStats); changeStatus(restStatus(engine.current)); }
    }
    window.addEventListener('garden:prepare-close', prepareClose);
    const timer = setInterval(() => {
      if (run.current && statusRef.current !== 'worlds' && !['completed', 'ended'].includes(run.current.status)) persist(engine.current?.snapshot() || initialStats, statusRef.current === 'playing' ? 'playing' : 'paused');
    }, 3000);
    return () => { isMounted.current = false; clearInterval(timer); window.removeEventListener('pagehide', leave); window.removeEventListener('garden:prepare-close', prepareClose); audio.current?.close(); };
  }, []);
  useEffect(() => {
    document.body.classList.add('is-platform-game');
    changeStatus('loading'); setError(''); setPauseSaveError(''); setStats(initialStats); run.current = null;
    setSync({ isSaved: true, message: '出发后自动记录积分' });
    let game;
    try {
      game = new GardenEngine(host.current, { seed, count, level, onUpdate: setStats, adventure: saved.current?.state.adventure || carriedAdventure.current, character, survival: saved.current?.state.survival || carriedSurvival.current,
        difficulty: DEFAULT_DIFFICULTY, locked: lockedItems(readAlbum()), onAlbum: noteAlbum,
        onLifeChange: snapshot => {
          setStats(snapshot);
          if (snapshot.survival.phase !== 'alive') changeStatus(snapshot.survival.phase === 'over' ? 'ended' : 'fallen');
          const record = snapshotRun(snapshot, snapshot.survival.phase === 'over' ? 'ended' : snapshot.survival.phase === 'fallen' ? 'paused' : statusRef.current === 'playing' ? 'playing' : 'paused');
          if (record && snapshot.survival.phase !== 'alive') { queueRun(record); flushScores().then(result => { if (isMounted.current) setSync(result); }); }
        },
        onReward: () => { changeStatus('reward'); persist(game.snapshot(), 'paused'); },
        onPainting: () => { changeStatus('painting'); persist(game.snapshot(), 'paused'); },
        onLifeLoot: () => { changeStatus('life-loot'); persist(game.snapshot(), 'paused'); },
        onSkillPicker: () => { skillsFrom.current = 'playing'; setStats(game.snapshot()); changeStatus('skills'); persist(game.snapshot(), 'paused'); },
        onPause: () => { setStats(game.snapshot()); changeStatus('paused'); persist(game.snapshot(), 'paused'); },
        onComplete: snapshot => { setStats(snapshot); changeStatus(snapshot.pendingReward ? 'reward' : 'completed'); persist(snapshot, 'completed'); },
        onReady: () => {
          if (saved.current) {
            const previous = saved.current;
            game.restoreState(previous.state);
            run.current = previous.run;
            saved.current = null;
            setCharacter(game.survival.character);
            const nextStatus = restStatus(game);
            const resume = isAutoStart.current && nextStatus === 'paused';
            isAutoStart.current = false;
            if (resume) start();
            else { changeStatus(nextStatus); persist(game.snapshot(), previous.run.status); }
          }
          else if (isAutoStart.current) { isAutoStart.current = false; if(restartBuild.current){game.configureStarter(restartBuild.current,restartDifficulty.current||DEFAULT_DIFFICULTY,lockedItems(readAlbum()));restartBuild.current=null;} start(); }
          else if (enterCamp.current) changeStatus('camp');
          else changeStatus('ready');
        }, onError: message => { setError(message); changeStatus('error'); }, onSound: playSound });
      engine.current = game;
      if (import.meta.env.DEV) window.__gardenEngine = game;
    } catch (failure) {
      console.error('3D 游戏启动失败', failure);
      setError('这台电脑暂时无法打开 3D 画面。请使用 Edge 或 Chrome，并开启图形加速。'); changeStatus('error');
    }
    return () => { game?.dispose(); engine.current = null; if (import.meta.env.DEV) delete window.__gardenEngine; document.body.classList.remove('is-platform-game'); };
  }, [map]);
  useEffect(() => {
    if (!['playing','fallen','ended','reward','life-loot'].includes(status)) {
      // 保存提示里的重试按钮会消失，初始光标只落在稳定的菜单动作上。
      const target = menu.current?.querySelector('.adventure-menu-actions button:not(:disabled)');
      target?.focus({ preventScroll: true });
    }
  }, [status]);
  useEffect(() => {
    window.gardenDesktop?.updateSafe(['ready', 'worlds', 'camp', 'paused', 'fallen', 'completed', 'ended'].includes(status));
    return () => window.gardenDesktop?.updateSafe(false);
  }, [status]);
  useEffect(() => {
    if (run.current && statusRef.current === 'playing') persist(engine.current.snapshot(), 'playing');
  }, [stats.flowers, stats.platform, stats.combatScore, stats.skillRevision]);
  function trapMenuFocus(event) {
    if (event.key !== 'Tab') return;
    const buttons = [...menu.current.querySelectorAll('button:not(:disabled)')];
    const first = buttons[0], last = buttons.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  function start() {
    pickerOrigin.current = null;
    pauseFocus.current = null;
    setPauseSaveError('');
    enterCamp.current = false;
    if (statusRef.current === 'playing') return;
    if (engine.current?.survival.phase !== 'alive' || engine.current.isCompleted) return;
    if (!run.current || ['completed', 'ended'].includes(run.current.status)) {
      run.current = { id: crypto.randomUUID(), levelId: level.id, startedAt: new Date().toISOString(), players: count, seed, scoringVersion: 3, generationVersion: engine.current.world.version, revision: 0, status: 'playing' };
    }
    audio.current ||= new CombatAudio();audio.current.setMuted(!sound.current);audio.current.unlock();
    if (engine.current?.journey.pending) { changeStatus('reward'); persist(engine.current.snapshot(), 'paused'); return; }
    if (engine.current?.combatLoot.pendingId!==null) { changeStatus('life-loot'); persist(engine.current.snapshot(), 'paused'); return; }
    engine.current?.pause(false); changeStatus('playing'); persist(engine.current.snapshot(), 'playing');
  }
  function pause() { engine.current?.pause(true); changeStatus('paused'); persist(engine.current.snapshot(), 'paused'); }
  function exit() { if (run.current) { engine.current?.pause(true); persist(engine.current.snapshot(), 'paused'); } onExit(); }
  function savePausedAdventure() {
    if (statusRef.current !== 'paused' || !run.current) return null;
    persist(engine.current.snapshot(), 'paused');
    const current = isResumeSaved.current && readAdventure();
    if (current?.run?.id !== run.current.id) {
      setPauseSaveError('进度还没存好。请腾出本机空间，再试一次。');
      return null;
    }
    setPauseSaveError('');
    return current;
  }
  function openWorldPicker() {
    const current = savePausedAdventure();
    if (!current) return;
    pickerOrigin.current = current;
    changeStatus('worlds');
  }
  function returnToPause(focus) {
    pauseFocus.current = focus;
    changeStatus('paused');
  }
  // 技能选择面板：游玩中打开时暂停，选完即回游戏；从暂停页进来则回到暂停页。
  function openSkills() {
    if (!engine.current) return;
    skillsFrom.current = statusRef.current === 'paused' ? 'paused' : 'playing';
    if (statusRef.current === 'paused') { changeStatus('skills'); return; }
    engine.current.openSkillPicker();
  }
  function closeSkills() {
    if (skillsFrom.current === 'paused') returnToPause('skills');
    else start();
  }
  function chooseSkill(id) {
    if (!engine.current?.selectSkill(id)) return false;
    persist(engine.current.snapshot(), 'paused');
    start(); // 选完即回游戏
    return true;
  }
  // 本领一览里点主动技：只换当前技能，留在这一页，方便再挑。
  function chooseSkillInOverview(id) {
    if (!engine.current?.selectSkill(id)) return false;
    setStats(engine.current.snapshot());
    persist(engine.current.snapshot(), 'paused');
    return true;
  }
  function openPauseTool(tool) {
    if (tool === 'overview') openOverview('paused');
    else {
      if (tool === 'options') setOptionsCategory('game');
      if (tool === 'weapons') { changeStatus('weapons'); return; }
      if (tool === 'skills') { skillsFrom.current = 'paused'; changeStatus('skills'); return; }
      changeStatus(tool);
    }
  }
  function chooseWeapon(id) {
    const adventure = engine.current?.adventure;
    if (!adventure || !WEAPONS[id]) return false;
    adventure.attackBindings = [id, null, null];
    adventure.revision = (adventure.revision || 0) + 1;
    engine.current.publish?.(`换上了${WEAPONS[id].name}！`);
    setStats(engine.current.snapshot());
    persist(engine.current.snapshot(), 'paused');
    returnToPause('weapons');
    return true;
  }
  // 暂停和死亡共用：从第一个世界重来，角色与出发搭配留下。
  function restartAdventure() {
    const game = engine.current;
    if (!game) return false;
    restartBuild.current = structuredClone(game.adventure?.starter || recommendedStarter(game.survival.character));
    restartDifficulty.current = game.adventure?.difficulty || null;
    setCharacter(game.survival.character);
    if (run.current) {
      const record = snapshotRun(game.snapshot(), 'paused');
      if (record) queueRun({ ...record, status: 'ended', revision: record.revision + 1 });
    }
    restart(ADVENTURE_WORLDS[0]);
    return true;
  }
  function returnToAtlas() {
    if (!savePausedAdventure() || !onBackToWorlds) return;
    onBackToWorlds(level.themeId);
  }
  function chooseWorld({ level: target, saved: next }, resume = true) {
    if (!['worlds', 'ready'].includes(statusRef.current)) return true;
    if (next && run.current?.id === next.run.id) { start(); return true; }
    try { parkActiveAdventure(next?.run.id); } catch { return false; }
    run.current = null;
    carriedAdventure.current = null;
    carriedSurvival.current = null;
    saved.current = next || null;
    isAutoStart.current = !!next && resume;
    enterCamp.current = !next;
    if (!next && target.id === levelId && statusRef.current === 'ready') changeStatus('camp');
    else {
      changeStatus('loading');
      setMap({ levelId: target.id, seed: next?.run.seed ?? makeSeed(seed) });
    }
    return true;
  }
  function backFromWorldPicker() {
    const origin = pickerOrigin.current;
    if (!origin) { exit(); return; }
    if (run.current?.id === origin.run.id) returnToPause('worlds');
    else chooseWorld({ level: findStage(origin.run.levelId), saved: origin }, false);
  }
  function retryLoad() {
    if (statusRef.current !== 'error') return;
    if (run.current) saved.current = { run: run.current, state: engine.current.exportState() };
    changeStatus('loading');
    setMap({ ...map });
  }
  function restart(target) {
    enterCamp.current = false;
    if (statusRef.current === 'loading') return;
    const nextLevel = typeof target === 'number' ? WORLD_ACTS[target] : target;
    const isContinuing = statusRef.current === 'completed';
    carriedAdventure.current = isContinuing
      ? carryToNextWorld(engine.current.exportAdventure(), isLastAdventureWorld(level) ? ADVENTURE_WORLDS.length - 1 : 0, ADVENTURE_WORLDS.length)
      : null;
    carriedSurvival.current = isContinuing ? structuredClone(engine.current.survival) : null;
    saved.current = null;
    isAutoStart.current = true;
    changeStatus('loading');
    setMap({ levelId: nextLevel.id, seed: makeSeed(seed) });
  }
  // 手柄在游玩中按键：按 pad-shortcuts 的表接线，View 键打开选技能面板。
  function playPadIntent(action) {
    if (statusRef.current !== 'playing') return;
    const intent = padPlayIntent(action);
    if (intent === 'skills') openSkills();
    else if (intent === 'overview') openOverview('playing');
  }
  useEffect(() => registerGamepadPlayer({
    isActive: () => statusRef.current === 'playing' && !engine.current?.isPaused,
    input: input => engine.current?.setGamepadInput(input),
    release: () => engine.current?.releaseGamepad(),
    pause: () => engine.current?.requestPause(),
    interact: () => playPadIntent('interact'),
  }), []);
  function touchProps(action) {
    return {
      onPointerDown: event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); engine.current?.setTouch(action, true); },
      onPointerUp: () => engine.current?.setTouch(action, false), onPointerCancel: () => engine.current?.setTouch(action, false),
      onLostPointerCapture: () => engine.current?.setTouch(action, false), onContextMenu: event => event.preventDefault(),
    };
  }
  const isResult = status === 'completed';
  const isCycleComplete = isResult && isLastAdventureWorld(level);
  const isPickingWorld = status === 'ready' || status === 'worlds';
  const isPauseBook = status === 'paused';
  const isAdventureDialog = isPickingWorld || isPauseBook || ['reward','camp','life-loot','painting','fallen','ended','overview','options','skills','weapons'].includes(status);
  const isGamepad = gamepadState.mode === 'gamepad';
  const locked = lockedItems(readAlbum());
  const starterBuild = [
    ...starterBuilds[character].weapons.map(id => `weapon:${id}`),
    ...(starterBuilds[character].skills || []).map(id => `spell:${id}`),
    ...starterBuilds[character].upgrades.map(id => `upgrade:${id}`),
  ].some(id => locked.includes(id)) ? recommendedStarter(character) : starterBuilds[character];
  const person = CHARACTERS[stats.survival?.character || character];
  function selectReward(index, id, player) {
    if (!engine.current.selectReward(index, id, player)) return;
    persist(engine.current.snapshot(), 'paused');
    if (!engine.current.journey.pending) { if(engine.current.isCompleted) changeStatus('completed'); else start(); }
  }
  function rerollPending(id) {
    if (!engine.current.rerollPending(id)) return false;
    persist(engine.current.snapshot(), 'paused'); return true;
  }
  function openOverview(from) {
    if (!engine.current) return;
    overviewFrom.current = from;
    engine.current.pause(true); changeStatus('overview');
    if (from === 'playing') persist(engine.current.snapshot(), 'paused');
  }
  function closeOverview() { if (overviewFrom.current === 'playing') start(); else if (overviewFrom.current === 'skills') changeStatus('skills'); else returnToPause('overview'); }
  function recyclePending(id, player) {
    if (!engine.current.recyclePending(id, player)) return;
    persist(engine.current.snapshot(), 'paused');
    if (!engine.current.journey.pending) { if(engine.current.isCompleted) changeStatus('completed'); else start(); }
  }
  function chooseLifeLoot(id,choice) {
    if(!engine.current.chooseLifeLoot(id,choice))return false;
    persist(engine.current.snapshot(),'paused');start();return true;
  }
  function leaveLifeLoot(id) {
    if(!engine.current.leaveLifeLoot(id))return;
    persist(engine.current.snapshot(),'paused');start();
  }
  // 画板：贴画片、换碎片、关上面板。
  function placePaintingPiece(holeId, selected) {
    const result = engine.current?.placePaintingPiece(holeId, selected);
    if (result?.ok) persist(engine.current.snapshot(), 'paused');
    return result;
  }
  function convertPaintingSpare() {
    const spare = engine.current?.convertPaintingSpare();
    if (spare) persist(engine.current.snapshot(), 'paused');
    return spare;
  }
  function closePainting() {
    engine.current?.closePainting();
    changeStatus('playing');
    persist(engine.current.snapshot(), 'playing');
  }
  return <div className="platform-game" data-game-status={status} data-adventure={!!stats.adventure} data-rooms data-level={level.id} data-player-positions={JSON.stringify(stats.positions)} data-platform-count={stats.platforms} data-route={level.id} data-enemy-count={stats.enemies} data-boss-active={!!stats.boss}>
    <div className="game-canvas" ref={host} />
    {stats.rooms && stats.survival && !isPauseBook && !['loading','ready','worlds','camp','error','overview','options'].includes(status) && <RoomHud stats={stats} person={person} isGamepad={isGamepad} isPlaying={status === 'playing'} warning={!sync.isSaved && !sync.message.startsWith('正在') ? sync.message : ''} onPause={pause} onOpenSkills={() => engine.current?.openSkillPicker()} touchProps={touchProps} />}
    {!isPauseBook && albumNotice && <div key={albumNotice.id} className="album-toast" role="status"><img src="./assets/flower.webp" alt="" />{albumNotice.text}</div>}
    <div className="score-popups" aria-hidden="true">{stats.pickups?.map(pickup=><span key={pickup.id} className="score-popup" style={{left:`${Math.max(12,Math.min(88,pickup.x))}%`,top:`${Math.max(30,Math.min(75,pickup.y))}%`,animationPlayState:status==='playing'?'running':'paused'}}><img src={`./assets/${pickup.kind ? COLLECTIBLES[pickup.kind].image : "enemy-burst"}.webp`} alt=""/>+{pickup.points} 分</span>)}</div>
    {!isPauseBook && stats.boss && <aside className="boss-health" aria-label="BOSS 生命"><div><strong>{stats.boss.name}</strong><span>{stats.boss.hp} / {stats.boss.maxHp}</span><small className={stats.boss.isWeak ? 'is-weak' : ''}>{stats.boss.isWeak ? '露出破绽了，快打！伤害翻倍' : stats.boss.isEnraged ? '首领着急了，多了一招' : '这一章的首领'}</small></div><progress aria-label={`${stats.boss.name}生命`} value={stats.boss.hp} max={stats.boss.maxHp}/></aside>}
    {status==='playing'&&(stats.boss?.warning||stats.boss?.casting)&&<div className="boss-warning" role="status">{stats.boss.warning||stats.boss.casting}</div>}
    {status==='playing'&&stats.bossTarget&&<div className="boss-target" aria-hidden="true" style={{left:`${stats.bossTarget.x}%`,top:`${stats.bossTarget.y}%`}}><img src="./assets/enemy-burst.webp" alt=""/><span>躲开这里</span></div>}
    <div className="damage-popups" aria-hidden="true">{stats.damageNumbers?.map(hit=><span key={hit.id} className={hit.isPlayer?'damage-number player-damage':'damage-number'} style={{left:`${Math.max(3,Math.min(95,hit.x))}%`,top:`max(var(--damage-min-top,22%),${Math.min(85,hit.y)}%)`}}>{hit.damage?`−${hit.damage}`:'格挡'}{hit.count>1&&<small>×{hit.count}</small>}{hit.damage>0&&hit.blocked>0&&<small>减伤 {hit.blocked}</small>}</span>)}</div>
    {status === 'playing' && stats.guide && <div className="treasure-guide"><img src="./assets/collectible-star.webp" alt=""/>{stats.guide.direction}</div>}
    {status === 'playing' && stats.paintingGuide && stats.painting && <div className="treasure-guide painting-guide"><img src={stats.painting.source} alt=""/>{stats.paintingGuide.direction}</div>}
    {!isPauseBook && stats.message && stats.message !== stats.rooms?.forest?.hint && !stats.boss?.warning && !stats.boss?.casting && <div className="adventure-message" role="status">{stats.message}</div>}
    {status === 'reward' && stats.pendingReward && <RewardPanel key={`${stats.pendingReward.id}:${stats.pendingReward.player}:${stats.pendingReward.rerolls || 0}`} reward={stats.pendingReward} adventure={stats.adventure} onChoose={selectReward} onRecycle={recyclePending} onReroll={rerollPending} onExit={exit}/>}
    {status === 'painting' && stats.painting && <PaintingPanel painting={stats.painting} onPlace={placePaintingPiece} onConvert={convertPaintingSpare} onClose={closePainting}/>}
    {isPickingWorld && <WorldPicker levelIndex={levelIndex} isSwitching={status === 'worlds'} freshOnly={entry === 'new' && status === 'ready'} onChoose={chooseWorld} onLaunchGame={landmark => onLaunchGame ? onLaunchGame(landmark) : false} onBack={backFromWorldPicker} />}
    {status === 'camp' && <CharacterCamp character={character} build={starterBuild} locked={locked} isSound={isSound} onBuild={build=>setStarterBuilds(previous=>({...previous,[character]:build}))} onSelect={id => { setCharacter(id); engine.current.selectCharacter(id); }} onBack={() => { enterCamp.current = false; if (!pickerOrigin.current && picked && onBackToWorlds) onBackToWorlds(level.themeId); else changeStatus(pickerOrigin.current ? 'worlds' : 'ready'); }} onStart={()=>{if(engine.current.configureStarter(starterBuild,DEFAULT_DIFFICULTY,locked))start();}}/>}
    {status === 'skills' && <SkillPicker options={skillOptions(stats.adventure)} selected={stats.selectedSkill} onSelect={chooseSkill} onClose={closeSkills} onOverview={() => openOverview('skills')} onExit={exit} />}
    {status === 'weapons' && <WeaponPicker weapons={switchableWeapons()} current={stats.currentWeapon || currentWeapon(stats.adventure)} onSelect={chooseWeapon} onClose={() => returnToPause('weapons')} />}
    {status==='life-loot'&&stats.pendingLifeLoot!==null&&<LifeLootPanel key={stats.pendingLifeLoot} enemyId={stats.pendingLifeLoot} skill={stats.pendingLifeSkill} adventure={stats.adventure} survival={stats.survival} onChoose={chooseLifeLoot} onLeave={leaveLifeLoot} onExit={exit}/>}
    {['fallen','ended'].includes(status) && stats.survival && <DeathPanel survival={stats.survival} heldKeys={engine.current?.heldKeys || []} onContinue={()=>{if(!engine.current.revive())return false;start();return true;}} onRestart={restartAdventure}/>}
    {isPauseBook && <PauseBook game={engine.current} stats={stats} focusOnOpen={pauseFocus}
      hasAdventure={!!stats.adventure} error={pauseSaveError} onResume={start} onWorlds={openWorldPicker}
      onAtlas={onBackToWorlds ? returnToAtlas : undefined}
      onGarden={() => { if (savePausedAdventure()) onExit(); }} onRestart={restartAdventure} onTool={openPauseTool} />}
    {status === 'overview' && stats.adventure && <RunOverview stats={stats} onBack={closeOverview} backLabel={overviewFrom.current === 'playing' ? '继续玩' : overviewFrom.current === 'skills' ? '回到选技能' : '返回暂停'} onSelectSkill={chooseSkillInOverview} />}
    {status === 'options' && <OptionsPage category={optionsCategory} onCategory={setOptionsCategory} onBack={() => returnToPause('options')} backLabel="返回暂停" isSound={isSound} onSound={toggleSound} runDifficulty={stats.adventure?.difficulty || 'normal'} />}
    {status !== 'playing' && !isAdventureDialog && <div className="adventure-overlay"><section ref={menu} onKeyDown={trapMenuFocus} className="adventure-menu" role="dialog" aria-modal="true" aria-labelledby="adventure-heading">
      <span className="adventure-kicker">带着画里的自己，去看更大的世界</span>
      <h2 id="adventure-heading">{status === 'loading' ? '彩笔世界准备中…' : status === 'error' ? '画面需要一点帮助' : status === 'completed' ? `${level.chapterName || level.name}，挑战成功！` : status === 'ended' ? '生命用完了，这次冒险结束' : status === 'fallen' ? `扣掉一条命，还剩 ${stats.survival?.lives} 条` : '选一个小世界，出发吧'}</h2>
      {status === 'error' ? <p>{error}</p> : status === 'loading' ? <p>把新的风景和小伙伴放进画里。</p> : status === 'fallen' ? <p>在附近安全的位置接着走。武器、本领和宝物都会保留。</p> : isResult ? <><div className="result-score"><Trophy size={38} weight="duotone" /><strong>{stats.score}</strong><span>分</span></div><p>宝物积分 {stats.treasureScore || 0} 分 ＋ 打怪 {stats.combatScore || 0} 分{status==='completed'?` ＋ 通关奖励 ${level.bonus} 分`:''}</p>{stats.rooms && <p>这一章拿到 {stats.rooms.stars} 颗星，最多 {stats.rooms.layers.length * 3} 颗。</p>}<div className="collectible-preview" aria-label="本次收集">{Object.entries(stats.collection || {}).map(([id,total])=><span key={id}><img src={`./assets/${COLLECTIBLES[id].image}.webp`} alt={COLLECTIBLES[id].name}/>{COLLECTIBLES[id].name} {total} × {COLLECTIBLES[id].points} = {total * COLLECTIBLES[id].points} 分</span>)}</div><p className={sync.isSaved?'result-saved':'save-pending'} role="status">{sync.isSaved&&<Check size={18}/>} {sync.message}</p>{!sync.isSaved&&<button className="quiet-button" onClick={()=>persist(stats,status)}>重试保存</button>}</> : null}
      {isCycleComplete && <p>已获得的 {stats.adventure.weapons.length} 种武器和攻击键位都会带到下一轮。</p>}
      <div className="adventure-menu-actions">
        {status === 'fallen' && <button className="primary-button" onClick={() => { if (engine.current.revive()) start(); }}>从这里继续</button>}
        {isResult && <button className="primary-button" onClick={() => restart(nextAdventureWorld(level))}>{isCycleComplete ? `进入第 ${stats.adventure.cycle + 1} 轮` : '去下一关'}<ArrowRight size={20}/></button>}
        {status === 'error' && <button className="primary-button" onClick={retryLoad}>重新打开</button>}
        <button className="text-button" data-gamepad-back onClick={exit}><House size={18}/>回到我的花园</button>
      </div>
    </section></div>}
  </div>;
}
