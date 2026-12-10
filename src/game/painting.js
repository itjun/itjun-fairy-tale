import { MONSTERS } from '../../shared/adventure-catalog.js';
import { paintingFor } from '../../shared/paintings.js';

// 画片状态：打倒小怪得到画片，走到画板前把画片贴回空位。
export function newPaintingState(themeId) {
  return paintingFor(themeId) ? { themeId, pieces: [], placed: {} } : null;
}

export function paintingHoles(themeId) {
  return paintingFor(themeId)?.holes || [];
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

// 空位要的那一种画片还在手里吗。
export function missingPiece(state, hole) {
  return !(state?.pieces || []).includes(hole.kind);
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
  const needed = paintingHoles(state?.themeId).filter(hole => !state?.placed?.[hole.id]).map(hole => hole.kind);
  return (state?.pieces || []).filter(kind => !needed.includes(kind)).length;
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
