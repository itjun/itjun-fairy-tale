import { useEffect, useRef, useState } from 'react';
import { ArrowsOutCardinal } from '@phosphor-icons/react';
import { PLAYABLE_WORLDS, findStage } from '../../shared/levels.js';
import { findLandmark } from '../../shared/world-atlas.js';
import { COURSE_WORLDS, courseForLandmark, saveMatchesLandmark } from '../../shared/courses/catalog.js';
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

export function WorldPicker({ levelIndex = 0, initialLandmark, isSwitching, onChoose, onTown, onBack }) {
  const [saves] = useState(() => isSwitching ? readWorldAdventures() : []);
  const [marked, setMarked] = useState(() => {
    const candidate = initialLandmark || PLAYABLE_WORLDS[levelIndex]?.themeId;
    return courseForLandmark(candidate)?.landmark || markers[0].id;
  });
  const [error, setError] = useState('');
  const page = useRef(null);
  const isTown = marked === 'town';
  const landmark = findLandmark(isTown ? markers[0].id : marked);
  const course = courseForLandmark(landmark.id);
  const saveFor = theme => saves.find(item => saveMatchesLandmark(findStage(item.run.levelId), theme));
  const selectedSave = saveFor(landmark.id);
  const confirmText = selectedSave ? resumeLabel(selectedSave) : isSwitching ? '进这张地图' : '选角色';
  function focusLandmark(id) { setMarked(id); }

  useEffect(() => {
    page.current?.querySelector('.atlas-mark[aria-pressed=true]')?.focus({ preventScroll: true });
  }, []);

  function choose(target) {
    focusLandmark(target.id);
    const saved = saveFor(target.id);
    const level = saved ? findStage(saved.run.levelId) : courseForLandmark(target.id).levels[0];
    if (!onChoose({ level, saved })) setError('进度暂时存不下，请腾出空间后重试。');
  }

  return <DeparturePage pageRef={page} className="atlas-page" title="选地图" isPadKeyAlwaysVisible
    backLabel={isSwitching ? '回到暂停' : '返回'} onBack={onBack}>
    <div className={onTown ? "atlas-viewport with-town" : "atlas-viewport"}><div className="atlas-sheet" aria-label="世界地图">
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
    </div>
    {onTown && <button className="town-entry" aria-label="僵尸小镇" aria-pressed={isTown}
      onFocus={() => focusLandmark('town')}
      onPointerEnter={event => { if (event.pointerType === 'mouse') event.currentTarget.focus({ preventScroll: true }); }}
      onClick={onTown}>
      <img src="./town/entry.webp" alt="" />
      <strong>僵尸小镇</strong><span>守晶推塔　连闯九关</span>
    </button>}
    </div>
    <footer className="departure-footer"><div className="atlas-location" aria-live="polite">
      <strong>{isTown ? '僵尸小镇' : course ? course.name : landmark.region}</strong>
      <span>{isTown ? '每关 3 分钟，守水晶、拆敌塔、打败首领，再跑过关口。' : course ? course.blurb : landmark.description}</span>
    </div>
    <ConfirmAction isPadKeyAlwaysVisible onClick={isTown ? onTown : () => choose(landmark)}>{isTown ? '进小镇' : confirmText}</ConfirmAction></footer>
    {error && <p className="departure-error" role="alert">{error}</p>}
  </DeparturePage>;
}
