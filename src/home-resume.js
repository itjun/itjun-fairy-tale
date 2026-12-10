import { readAdventure } from './game/save.js';

export const RESUME_KEY = 'garden-last-resume-v1';

// 怀旧游戏和滚滚弹珠城都已移到 itjun-famicom 仓库，主仓库只剩跳台冒险。
const GAMES = ['platform'];

export function rememberResume(game, storage = localStorage) {
  if (!GAMES.includes(game)) return;
  try { storage.setItem(RESUME_KEY, JSON.stringify({ game, at: Date.now() })); } catch { /* 记不住时，下次仍按现有存档判断。 */ }
}

export function readRememberedResume(storage = localStorage) {
  try {
    const value = JSON.parse(storage.getItem(RESUME_KEY));
    if (GAMES.includes(value?.game)) return value.game;
  } catch { /* 坏掉的记录当作没记过。 */ }
  return null;
}

export function listInProgress(storage = localStorage) {
  const games = [];
  const platform = readAdventure(storage);
  if (platform) games.push({ game: 'platform', isOver: platform.state.survival?.phase === 'over' });
  return games;
}

// 最近玩过的一局优先；只有一局时直接接着它。
export function pickResume(active, remembered) {
  if (!active.length) return null;
  const match = active.find(item => item.game === remembered);
  if (match) return match;
  if (active.length === 1) return active[0];
  return { game: 'choose', isOver: false };
}

export function readHomeResume(storage = localStorage) {
  return pickResume(listInProgress(storage), readRememberedResume(storage));
}

export function resumeLabel(resume) {
  if (resume?.game === 'platform' && resume.isOver) return '查看探险结算';
  return '继续冒险';
}

// 没有独立玩法后，地图不再需要额外的落点。
export function resumeLandmark() {
  return null;
}
