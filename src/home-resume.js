import { readAdventure } from './game/save.js';

export const RESUME_KEY = 'garden-last-resume-v1';

const SAVE_KEYS = {
  'snow-sisters': 'garden-snow-sisters-v1',
  'gun-nac': 'garden-gun-nac-flight-v1',
  'adventure-island': 'garden-adventure-island-v1',
  'roller-pinball': 'garden-roller-pinball-v1',
};

const GAMES = ['platform', 'adventure-island', 'gun-nac', 'snow-sisters', 'roller-pinball'];

const LANDMARK_BY_GAME = {
  'adventure-island': 'beach',
  'gun-nac': 'airbase',
  'snow-sisters': 'snow',
  'roller-pinball': 'pinball',
};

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

export function isStandaloneInProgress(game, storage = localStorage) {
  const key = SAVE_KEYS[game];
  if (!key) return false;
  try {
    const saved = JSON.parse(storage.getItem(key));
    // 中国战机改十区后，版本 1 的旧存档已废弃，不再算作可继续的一局。
    if (game === 'gun-nac' && saved?.version !== 2) return false;
    return !!saved && saved.phase !== 'ending';
  } catch {
    return false;
  }
}

export function listInProgress(storage = localStorage) {
  const games = [];
  const platform = readAdventure(storage);
  if (platform) games.push({ game: 'platform', isOver: platform.state.survival?.phase === 'over' });
  for (const game of ['adventure-island', 'gun-nac', 'snow-sisters', 'roller-pinball']) {
    if (isStandaloneInProgress(game, storage)) games.push({ game, isOver: false });
  }
  return games;
}

// 最近玩过的一局优先。还没记下时，不要因为跳台存档一直在，就把冒险岛或空军基地盖掉。
export function pickResume(active, remembered) {
  if (!active.length) return null;
  const match = active.find(item => item.game === remembered);
  if (match) return match;
  if (active.length === 1) return active[0];
  if (!remembered) {
    const standalone = active.filter(item => item.game !== 'platform');
    if (standalone.length === 1) return standalone[0];
  }
  return { game: 'choose', isOver: false };
}

export function readHomeResume(storage = localStorage) {
  return pickResume(listInProgress(storage), readRememberedResume(storage));
}

export function resumeLabel(resume) {
  if (resume?.game === 'platform' && resume.isOver) return '查看探险结算';
  if (resume?.game === 'adventure-island') return '继续冒险岛';
  if (resume?.game === 'gun-nac') return '继续飞行';
  if (resume?.game === 'snow-sisters') return '继续高塔';
  if (resume?.game === 'roller-pinball') return '继续弹珠城';
  return '继续冒险';
}

// 分不清最近一局时，地图先落在有存档的冒险岛、空军基地、雪山或滚滚弹珠城。
export function resumeLandmark(resume, storage = localStorage) {
  if (LANDMARK_BY_GAME[resume?.game]) return LANDMARK_BY_GAME[resume.game];
  if (isStandaloneInProgress('adventure-island', storage)) return 'beach';
  if (isStandaloneInProgress('gun-nac', storage)) return 'airbase';
  if (isStandaloneInProgress('snow-sisters', storage)) return 'snow';
  if (isStandaloneInProgress('roller-pinball', storage)) return 'pinball';
  return null;
}
