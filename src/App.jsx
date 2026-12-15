import { lazy, Suspense } from 'react';
import { HomePage } from './HomePage.jsx';
import { HomeMenu, artworkNames, turns } from './HomeMenu.jsx';
import { DesktopRestState } from './DesktopActions.jsx';
import { OptionsPage } from './OptionsPage.jsx';
import { AlbumPage } from './album/AlbumPage.jsx';
import { readMiniGames, STAMP_TYPES } from './garden-backup.js';
import { readAdventure, parkActiveAdventure } from './game/save.js';
import { WorldPicker } from './game/WorldPicker.jsx';
import { findStage } from '../shared/levels.js';
import { rememberResume, readHomeResume } from './home-resume.js';
import { flushScores } from './scores/client.js';
const ScoreHistory = lazy(() => import('./scores/ScoreHistory.jsx').then(module => ({ default: module.ScoreHistory })));
const PlatformGame = lazy(() => import('./game/PlatformGame.jsx').then(module => ({ default: module.PlatformGame })));
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft } from '@phosphor-icons/react';

const asset = (path) => window.__GAME_ASSETS__?.[path] || `./${path}`;
// 旧花园数据只用于备份与恢复。
const storageKey = 'little-garden-kingdom-v1';
const emptyProgress = { rainbow: 0, flowers: [0, 0, 0, 0], served: [false, false, false, false], stamps: [] };
function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (!data) return emptyProgress;
    return {
      rainbow: Number.isInteger(data.rainbow) ? Math.max(0, Math.min(6, data.rainbow)) : 0,
      flowers: Array.isArray(data.flowers) && data.flowers.length === 4 ? data.flowers.map(v => [0, 1, 2].includes(v) ? v : 0) : [0, 0, 0, 0],
      served: Array.isArray(data.served) && data.served.length === 4 ? data.served.map(v => v === true) : [false, false, false, false],
      achievements: Object.fromEntries(['rainbow','garden','treat'].map(id => [id, data.achievements?.[id] === true])),
      miniGames: readMiniGames(data.miniGames),
      stamps: Array.isArray(data.stamps) ? data.stamps.filter(v => STAMP_TYPES.includes(v.type) && Number.isFinite(v.x) && Number.isFinite(v.y) && v.x >= 0 && v.x <= 100 && v.y >= 0 && v.y <= 100).slice(-40) : [],
    };
  } catch { return emptyProgress; }
}
function Icon({ as: Component, ...props }) { return <Component weight="duotone" size={26} aria-hidden="true" {...props} />; }
export function App() {
  const [progress, setProgress] = useState(loadProgress);
  const [mode, setMode] = useState(null);
  const [optionsCategory, setOptionsCategory] = useState('game');
  const [adventureEntry, setAdventureEntry] = useState(null);
  const [worldPicker, setWorldPicker] = useState({ landmark: 'forest', freshOnly: false });
  const [isScores, setIsScores] = useState(false);
  useEffect(() => { flushScores(); }, []);
  const [isSound, setIsSound] = useState(true);
  const [galleryIndex, setGalleryIndex] = useState(8);
  function closeModal() { setMode(null); }
  function importProgress(merge) {
    const merged = merge(progress);
    localStorage.setItem(storageKey, JSON.stringify(merged));
    setProgress(merged);
  }
  function openWorlds(options = {}) {
    window.speechSynthesis?.cancel();
    const active = readAdventure();
    const defaultLandmark = active ? findStage(active.run.levelId)?.landmark : 'forest';
    setWorldPicker({ landmark: options.landmark || defaultLandmark || 'forest', freshOnly: !!options.freshOnly });
    setMode('worlds');
  }
  function choosePlatformFromWorlds({ level, saved }) {
    try { parkActiveAdventure(saved?.run.id); } catch { return false; }
    rememberResume('platform');
    setWorldPicker(prev => ({ ...prev, landmark: level.landmark }));
    setMode(null);
    setAdventureEntry({ kind: 'pick', level, saved, freshOnly: worldPicker.freshOnly });
    return true;
  }
  if (isScores) return <Suspense fallback={<div className="loading-adventure">正在翻开成绩本…</div>}><ScoreHistory onClose={() => setIsScores(false)} /></Suspense>;
  if (mode === 'worlds') return <div className="atlas-standalone">
    <DesktopRestState />
    <WorldPicker initialLandmark={worldPicker.landmark} freshOnly={worldPicker.freshOnly}
      onChoose={choosePlatformFromWorlds}
      onBack={() => { setMode(null); }} />
  </div>;
  if (adventureEntry) return <Suspense fallback={<div className="loading-adventure">正在打开彩笔世界…</div>}><PlatformGame entry={adventureEntry} initialSound={isSound}
    onExit={() => { setAdventureEntry(null); }}
    onBackToWorlds={landmark => { setAdventureEntry(null); setWorldPicker(prev => ({ ...prev, landmark })); setMode('worlds'); }}
    /></Suspense>;
  return <div className="app-shell home-shell">
    <DesktopRestState />
    <div hidden={!!mode}>
      <HomeMenu resume={readHomeResume()} isActive={!mode}
        onAdventure={() => setAdventureEntry('continue')}
        onChooseWorld={() => openWorlds()}
        onAlbum={() => setMode('album')}
        onGallery={() => setMode('gallery')}
        onScores={() => setIsScores(true)}
        onOptions={() => setMode('options')} />
    </div>
    {mode === 'options' && <OptionsPage category={optionsCategory} onCategory={setOptionsCategory} onBack={closeModal} isSound={isSound} onSound={() => { setIsSound(!isSound); window.speechSynthesis?.cancel(); }} progress={progress} onImport={importProgress} />}
    {mode === 'album' && <AlbumPage onBack={closeModal} />}
    {mode === 'gallery' && <HomePage title="小小画家的画展" onBack={closeModal} className="home-gallery"><p className="modal-subtitle">每个奇妙的故事，都从一张画开始。</p><div className="artwork-view"><img src={asset(`artworks/${galleryIndex + 1}.jpg`)} className={turns[galleryIndex] ? 'rotated-art' : ''} style={{ transform: `translate(-50%, -50%) rotate(${turns[galleryIndex]}deg)` }} alt={artworkNames[galleryIndex]} /></div><div className="gallery-controls" data-gamepad-tabs="换一幅"><button className="icon-button" aria-label="上一幅画" onClick={() => setGalleryIndex((galleryIndex + 10) % 11)}><Icon as={ArrowLeft} /></button><div><strong>{artworkNames[galleryIndex]}</strong><span>{galleryIndex + 1} / 11</span></div><button className="icon-button" aria-label="下一幅画" onClick={() => setGalleryIndex((galleryIndex + 1) % 11)}><Icon as={ArrowRight} /></button></div></HomePage>}
  </div>;
}
