import { SpeakerHigh, SpeakerSlash, Gauge } from '@phosphor-icons/react';
import { HomePage } from './HomePage.jsx';
import { DesktopActions } from './DesktopActions.jsx';
import { DesktopBackups } from './DesktopBackups.jsx';
import { GardenBackup } from './GardenBackup.jsx';
import { GamepadSettings } from './input/GamepadSupport.jsx';
import { DIFFICULTIES } from './game/difficulty.js';

const CATEGORIES = [['game', '游戏'], ['pad', '手柄'], ['window', '窗口'], ['saves', '存档']];

// 选项页在首页和暂停时共用。暂停时只留游戏、手柄、窗口三类，难度只读。
export function OptionsPage({ category, onCategory, onBack, backLabel, isSound, onSound, runDifficulty, progress, onImport }) {
  const isInGame = !!runDifficulty;
  const categories = isInGame ? CATEGORIES.slice(0, 3) : CATEGORIES;
  return <HomePage title="选项" onBack={onBack} backLabel={backLabel} className={`home-options${isInGame ? ' in-game-page' : ''}`}>
    <div className="home-options-layout">
      <nav className="home-options-categories" aria-label="选项分类" data-gamepad-tabs="换分类">
        {categories.map(([id, label]) => <button key={id} aria-pressed={category === id} onClick={() => onCategory(id)}>{label}</button>)}
      </nav>
      {category === 'game' && <section className="home-options-grid" aria-label="游戏">
        <div className="option-row"><Gauge size={28} /><span>难度</span><b>{isInGame ? DIFFICULTIES[runDifficulty].name : DIFFICULTIES.normal.name}</b></div>
        <button className="quiet-button" aria-pressed={isSound} onClick={onSound}>{isSound ? <SpeakerHigh /> : <SpeakerSlash />}声音：{isSound ? '开' : '关'}</button>
      </section>}
      {category === 'pad' && <section className="home-options-grid" aria-label="手柄"><GamepadSettings /></section>}
      {category === 'window' && <section className="home-options-grid" aria-label="窗口">
        {window.gardenDesktop ? <DesktopActions /> : <p className="option-note">网页版没有窗口设置。全屏请用浏览器自己的按钮。</p>}
      </section>}
      {category === 'saves' && <section className="home-options-grid" aria-label="存档">
        {window.gardenDesktop ? <DesktopBackups progress={progress} onImport={onImport} /> : <GardenBackup progress={progress} onImport={onImport} />}
      </section>}
    </div>
  </HomePage>;
}
