import { MONSTERS } from '../../shared/adventure-catalog.js';
import { PAINTINGS, paintingFor } from '../../shared/paintings.js';

// 画作补全：打倒小怪留下一片画片，走到画板前把画片贴回空位，底稿就是女儿的原画。
// 画板每间房门口都有一块，空位坐标用百分比记，画板和贴画面板用的是同一套坐标。

export const BOARD_CANVAS = Object.freeze({ width: 560, height: 360 });
export const BOARD_FRAME = Object.freeze({ x: 40, y: 24, width: 480, height: 270 });
export const BOARD_WORLD = Object.freeze({ width: 7, height: 4.5 });
// 画板摆在房间入口平台右边一点，别挡住路。
export const BOARD_OFFSET_X = 2.6;
export const BOARD_REACH = 1.9;

export function paintingForTheme(themeId) { return paintingFor(themeId); }
export function paintingHoles(themeId) { return paintingFor(themeId)?.holes || []; }
export function newPaintingState(themeId) {
  return paintingFor(themeId) ? { themeId, pieces: [], placed: {} } : null;
}

// 每个世界一幅画，画片和进度按世界分开存，跟着这次冒险走。
export function paintingMap(adventure) { return (adventure.paintings ||= {}); }
export function paintingState(adventure, themeId) { return paintingMap(adventure)[themeId] || null; }
export function ensurePainting(adventure, themeId) {
  const map = paintingMap(adventure);
  if (!map[themeId] && paintingFor(themeId)) map[themeId] = newPaintingState(themeId);
  return map[themeId] || null;
}

// 打倒一只小怪，它就留下一片画片：就是它自己的样子。
export function collectPiece(state, kind) {
  if (!state || !MONSTERS[kind]) return false;
  state.pieces.push(kind);
  return true;
}

export function pieceCounts(state) {
  const counts = {};
  for (const kind of state?.pieces || []) counts[kind] = (counts[kind] || 0) + 1;
  return Object.entries(counts).map(([kind, count]) => ({ kind, count, image: MONSTERS[kind].image, name: MONSTERS[kind].name }));
}

// 把手里对得上的画片贴到空位上。贴错不扣血，画片也不会丢。
export function placePiece(state, holeId) {
  const painting = paintingFor(state?.themeId);
  const hole = painting?.holes.find(item => item.id === holeId);
  if (!hole) return { ok: false, reason: 'unknown' };
  if (state.placed[holeId]) return { ok: false, reason: 'filled' };
  const index = state.pieces.indexOf(hole.kind);
  if (index < 0) return { ok: false, reason: 'missing', kind: hole.kind, name: MONSTERS[hole.kind].name };
  state.pieces.splice(index, 1);
  state.placed[holeId] = hole.kind;
  return { ok: true, kind: hole.kind, name: MONSTERS[hole.kind].name, isComplete: placedCount(state) === painting.holes.length };
}

export function placedCount(state) {
  return Object.keys(state?.placed || {}).length;
}

export function paintingProgress(state) {
  const painting = paintingFor(state?.themeId);
  const total = painting?.holes.length || 0;
  return { title: painting?.title || '', placed: placedCount(state), total, carrying: (state?.pieces || []).length };
}

// 剩下的空位都用不上的画片，可以换成彩笔碎片。
export function sparePieces(state) {
  // 每种还缺的空位留一片就够，多出来的都能换成碎片。
  const keep = {};
  for (const hole of paintingHoles(state?.themeId)) {
    if (state?.placed?.[hole.id]) continue;
    keep[hole.kind] = (keep[hole.kind] || 0) + 1;
  }
  let spare = 0;
  for (const kind of state?.pieces || []) {
    if (keep[kind] > 0) keep[kind]--;
    else spare++;
  }
  return spare;
}

export function convertSparePieces(state) {
  const spare = sparePieces(state);
  if (!spare) return 0;
  // 还差哪几种画片就留哪几种，每种只留够用的那一片，其余换成碎片。
  const keep = {};
  for (const hole of paintingHoles(state.themeId)) {
    if (state.placed[hole.id]) continue;
    keep[hole.kind] = (keep[hole.kind] || 0) + 1;
  }
  const next = [];
  for (const kind of state.pieces) {
    if (keep[kind] > 0) { keep[kind]--; next.push(kind); }
  }
  state.pieces = next;
  return spare;
}

// 空位还差哪几种画片，孩子一眼能看出来。
export function wantedKinds(state) {
  return paintingHoles(state?.themeId).filter(hole => !state?.placed?.[hole.id]).map(hole => hole.kind);
}

export function isValidPaintingState(state, themeId) {
  const painting = paintingFor(themeId);
  if (!painting) return state === undefined || state === null;
  if (!state || state.themeId !== themeId) return false;
  if (!Array.isArray(state.pieces) || state.pieces.length > 400) return false;
  if (!state.pieces.every(kind => Object.hasOwn(MONSTERS, kind))) return false;
  if (!state.placed || typeof state.placed !== 'object' || Array.isArray(state.placed)) return false;
  const holes = painting.holes;
  if (Object.keys(state.placed).length > holes.length) return false;
  if (!Object.entries(state.placed).every(([id, kind]) => {
    const hole = holes.find(item => item.id === id);
    return !!hole && hole.kind === kind;
  })) return false;
  // 同一种画片贴出去的数量不能超过这种画片的空位数量。
  return Object.values(state.placed).every(kind => Object.values(state.placed).filter(other => other === kind).length
    <= holes.filter(hole => hole.kind === kind).length);
}

export function isValidPaintings(map) {
  if (map === undefined) return true;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  return Object.entries(map).every(([themeId, state]) => !!paintingFor(themeId) && isValidPaintingState(state, themeId));
}

// 画板摆在哪间房：房间入口平台右边。房间没有入口平台时退回世界起点。
export function boardSpot(world, roomId = 0) {
  if (!world) return null;
  const room = world.rooms?.[roomId];
  const platform = room ? world.platforms[room.startId] : world.start;
  if (!platform || !Number.isFinite(platform.x) || !Number.isFinite(platform.y)) return null;
  // 窄台子就把画板往里挪，保证孩子站在台子上就能按到。
  const offset = Math.min(BOARD_OFFSET_X, Math.max(1, platform.width / 2 - 0.8));
  return { platformId: platform.id, x: platform.x + offset, y: platform.y, roomId: room ? room.id : 0 };
}

// 站在画板前就能按“上”打开。
export function boardAt(world, player) {
  if (!player?.isGrounded) return null;
  for (const room of world.rooms || []) {
    const spot = boardSpot(world, room.id);
    if (!spot || spot.platformId !== player.ground?.id) continue;
    if (Math.abs(player.x - spot.x) < BOARD_REACH) return spot;
  }
  return null;
}
