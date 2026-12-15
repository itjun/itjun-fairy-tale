import { useEffect, useRef, useState } from 'react';
import { ArrowsOutCardinal } from '@phosphor-icons/react';
import { PLAYABLE_WORLDS, findStage } from '../../shared/levels.js';
import { findLandmark } from '../../shared/world-atlas.js';
import { COURSE_WORLDS, courseForLandmark, saveMatchesLandmark } from '../../shared/courses/catalog.js';
import { CHARACTERS } from './characters.js';
import { readWorldAdventures } from './save.js';
import { ConfirmAction, DeparturePage } from './DeparturePage.jsx';

const centers = [[16,65], [50,66], [84,65], [84,22], [50,21], [16,22]];
const markers = COURSE_WORLDS.map((world, i) => ({
  ...findLandmark(world.landmark), name: world.name, x: centers[i][0], y: centers[i][1],
}));

function resumeLabel(saved) {
  if (saved.state.survival.phase === 'over' || (saved.state.isCompleted && !saved.state.journey.pending)) return '查看结算';
  return '接着玩';
}

export function WorldPicker({ levelIndex = 0, initialLandmark, isSwitching, freshOnly, onChoose, onBack }) {
  const [saves] = useState(() => freshOnly ? [] : readWorldAdventures());
  const [marked, setMarked] = useState(() => {
    const candidate = initialLandmark || PLAYABLE_WORLDS[levelIndex]?.themeId;
    return courseForLandmark(candidate)?.landmark || markers[0].id;
  });
  const [listing, setListing] = useState(false);
  const [error, setError] = useState('');
  const page = useRef(null);
  const landmark = findLandmark(marked);
  const course = courseForLandmark(landmark.id);
  const entriesFor = theme => saves.filter(item => saveMatchesLandmark(findStage(item.run.levelId), theme));
  const entries = entriesFor(landmark.id);
  function focusLandmark(id) { setMarked(id); }

  useEffect(() => {
    const selector = listing ? '.world-saves button' : '.atlas-mark[aria-pressed=true]';
    page.current?.querySelector(selector)?.focus({ preventScroll: true });
  }, [listing]);

  function enterPlatform(target, saved) {
    const fresh = courseForLandmark(target.id)?.levels[0] || target.stage;
    if (!onChoose({ level: saved ? findStage(saved.run.levelId) : fresh, saved })) {
      setError('进度暂时存不下，请腾出空间后重试。');
    }
  }
  function choose(target) {
    setError('');
    focusLandmark(target.id);
    const matches = entriesFor(target.id);
    if (matches.length > 1) setListing(true);
    else enterPlatform(target, matches[0] || null);
  }

  const selectedSave = entries.length === 1 ? entries[0] : null;
  const confirmText = selectedSave ? resumeLabel(selectedSave) : entries.length > 1 ? '选进度' : '进这张地图';

  if (listing) return <DeparturePage pageRef={page} className="saves-page" title={course.name}
    backLabel="回地图" onBack={() => { setError(''); setListing(false); }}>
    <div className="world-saves" aria-label="选择要继续的冒险">{entries.map(saved => {
      const savedStage = findStage(saved.run.levelId);
      return <button key={saved.run.id} data-run={saved.run.id} onClick={() => enterPlatform(landmark, saved)}>
        <img src={`./assets/${CHARACTERS[saved.state.survival.character].image}.webp`} alt="" />
        <span><strong>{CHARACTERS[saved.state.survival.character].name}</strong>
          <small>{savedStage.name} · 还有 {saved.state.survival.lives} 条命</small>
          <small>{new Date(saved.run.startedAt).toLocaleString('zh-CN')}</small></span>
        <b>{resumeLabel(saved)}</b>
      </button>;
    })}</div>{error && <p role="alert">{error}</p>}
  </DeparturePage>;

  return <DeparturePage pageRef={page} className="atlas-page" title="选地图" isPadKeyAlwaysVisible
    backLabel={isSwitching ? '回到暂停' : '返回'} onBack={onBack}>
    <div className="atlas-viewport"><div className="atlas-sheet" aria-label="世界地图">
      <img className="atlas-art" src="./assets/course-atlas.webp" alt="从树屋出发，穿过洞穴和蘑菇林，翻过雪山，飞到天空岛和水晶城堡。" />
      {markers.map(item => {
        const selected = marked === item.id;
        return <button key={item.id} className="atlas-mark" data-world={item.id} data-game={item.game}
          style={{ '--x': `${item.x}%`, '--y': `${item.y}%` }}
          aria-label={item.name} aria-pressed={selected}
          onFocus={() => focusLandmark(item.id)}
          onPointerEnter={event => { if (event.pointerType === 'mouse') event.currentTarget.focus({ preventScroll: true }); }}
          onClick={() => choose(item)}>
          <span className="atlas-marker" aria-hidden="true">
            {selected && <ArrowsOutCardinal weight="bold" />}{item.name}
          </span>
        </button>;
      })}
    </div></div>
    <footer className="departure-footer"><div className="atlas-location" aria-live="polite">
      <strong>{course ? course.name : landmark.region}</strong>
      <span>{course ? course.blurb : landmark.description}</span>
    </div>
    <ConfirmAction isPadKeyAlwaysVisible onClick={() => choose(landmark)}>{confirmText}</ConfirmAction></footer>
    {error && <p className="departure-error" role="alert">{error}</p>}
  </DeparturePage>;
}
