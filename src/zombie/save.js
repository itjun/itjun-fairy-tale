import { COURSE_ATTACKS, INITIAL_LIVES } from '../game/characters.js';
import { phases, nightSeconds, starGoal } from './simulation.js';
import { solid, stones, triggers, start, distance, width, height, cell } from './town.js';

import { newTerrain } from './mechanisms.js';
export const townKey = 'garden-zombie-town-v1';
const count = n => Number.isSafeInteger(n) && n >= 0;
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const numeric = (object, keys) => keys.every(k => Number.isFinite(object[k]));
const enemyKind = z => ['walker', 'pot', 'runner', 'boss', 'door', 'frog', 'drummer'].includes(z.kind);

function terrainValid(s) {
  const flags = (list, n) =>
    Array.isArray(list) && list.length === n && list.every(v => typeof v === 'boolean');
  if (
    !flags(s.open, 9) ||
    !flags(s.extras, 2) ||
    !Number.isFinite(s.angle) ||
    !Array.isArray(s.traps) ||
    s.traps.length !== 9 ||
    !s.traps.every(
      t =>
        t &&
        ['ready', 'warn', 'active', 'rest'].includes(t.phase) &&
        Number.isFinite(t.timer) &&
        t.timer >= 0 &&
        Array.isArray(t.hits) &&
        t.hits.every(count) &&
        count(t.count),
    )
  )
    return false;
  const p = s.player;
  if (p.leap > 0) {
    const from = p.flight?.from,
      to = p.flight?.to;
    if (p.leap > 0.55 || !point(from) || !point(to) || distance(from, to) > 500 || distance(p, to) > 500)
      return false;
    if (![from, to, p].every(a => a.x > 0 && a.y > 0 && a.x < width && a.y < height)) return false;
    if (to.stone != null) {
      const dest = stones[to.line]?.[to.stone];
      if (!dest || !count(to.line) || !count(to.stone) || distance(dest, to) > 0.01) return false;
    }
    return true;
  }
  if (p.stone) {
    const path = stones[p.stone.line],
      j = p.stone.index;
    return (
      count(p.stone.line) && !!path && count(j) && j > 0 && j < path.length - 1 && distance(path[j], p) < 1
    );
  }
  return !solid(p.x, p.y, 0, s);
}
// 调整街道后，旧存档的落脚点可能正好在新墙内。只为旧版就近找路，不改变关卡进度。
function relocate(p, s) {
  if (!point(p) || p.x < 0 || p.x >= width || p.y < 0 || p.y >= height || !solid(p.x, p.y, 0, s)) return;
  const radius = 720;
  let best,
    limit = radius;
  const x = (Math.floor(p.x / cell) + 0.5) * cell;
  const y = (Math.floor(p.y / cell) + 0.5) * cell;
  for (let a = x - radius; a <= x + radius; a += cell) {
    for (let b = y - radius; b <= y + radius; b += cell) {
      const d = Math.hypot(a - p.x, b - p.y);
      if (d < limit && !solid(a, b, 0, s)) {
        best = { x: a, y: b };
        limit = d;
      }
    }
  }
  if (best) Object.assign(p, best);
}

// 旧地图的绝对位置不再对应路面。保留本局能力、命数、夜晚和待领取掉落，回到原街区的入口。
function migrate(s) {
  if (s?.version === 2 && s.streetRevision == null) {
    if (!point(s.player) || ![s.enemies, s.warnings, s.drops].every(a => Array.isArray(a) && a.length <= 512))
      return null;
    if (s.player.leap > 0) {
      if (!terrainValid(s)) return null;
      const flight = s.player.flight;
      if (!s.player.stone) relocate(flight.from, s);
      if (flight.to.stone == null) relocate(flight.to, s);
      if (distance(flight.from, flight.to) > 500 || distance(s.player, flight.to) > 500) {
        Object.assign(s.player, flight.from, { leap: 0 });
        delete s.player.flight;
      }
    } else if (!s.player.stone) relocate(s.player, s);
    for (const p of [...s.enemies, ...s.warnings, ...s.drops]) relocate(p, s);
    s.streetRevision = 1;
    return s;
  }
  if (s?.version !== 1 || !point(s.player)) return s;
  const { x, y } = s.player;
  if (x < 0 || x >= 4800 || y < 0 || y >= 3240) return null;
  const i = Math.floor(y / 1080) * 3 + Math.floor(x / 1600);
  const spawn = i === 4 ? start : triggers[i];
  if (s.elapsed >= 240 && s.elapsed < 300 && s.enemies.some(z => z.kind === 'boss')) s.isBossSent = false;
  Object.assign(s, newTerrain(), {
    version: 2,
    shots: [],
    effects: [],
    warnings: [],
    enemies: [],
    spawnTime: 1,
  });
  Object.assign(s.player, spawn, { leap: 0, protection: 2.5 });
  s.traps[i].inside = true;
  for (const drop of s.drops) Object.assign(drop, spawn);
  return s;
}

function valid(s) {
  if (!s || s.version !== 2 || !Object.hasOwn(COURSE_ATTACKS, s.character) || !phases.includes(s.phase))
    return false;
  if (
    ![
      s.lives,
      s.hp,
      s.best,
      s.night,
      s.stars,
      s.armor,
      s.serial,
      s.volleys,
      s.skills?.magnet,
      s.skills?.shield,
      s.skills?.power,
    ].every(count)
  )
    return false;
  if (
    !numeric(s, ['elapsed', 'springTime', 'fireTime', 'spawnTime', 'messageTime']) ||
    s.elapsed < 0 ||
    s.elapsed > nightSeconds ||
    s.night < 1 ||
    s.stars >= starGoal ||
    s.lives > INITIAL_LIVES ||
    (s.phase === 'over') !== (s.lives === 0) ||
    (s.phase === 'fallen' || s.phase === 'over') !== (s.hp === 0) ||
    s.hp > COURSE_ATTACKS[s.character].hp ||
    typeof s.message !== 'string'
  )
    return false;
  if (
    !point(s.player) ||
    !terrainValid(s) ||
    !numeric(s.player, ['walk', 'facing', 'leap', 'dx', 'dy', 'protection'])
  )
    return false;
  if (
    ![s.enemies, s.effects, s.drops, s.warnings, s.shots].every(
      a => Array.isArray(a) && a.length <= 512 && a.every(point),
    )
  )
    return false;
  return (
    s.enemies.every(
      z =>
        enemyKind(z) &&
        numeric(z, ['id', 'hp', 'ready', 'stun', 'warningUntil', 'charge', 'flash', 'walk', 'facing']) &&
        (!(z.charge || z.warningUntil) || numeric(z, ['dx', 'dy'])),
    ) &&
    s.warnings.every(w => enemyKind(w) && Number.isFinite(w.at)) &&
    s.drops.every(d => ['star', 'heart'].includes(d.kind)) &&
    s.effects.every(e => numeric(e, ['start', 'duration'])) &&
    s.shots.every(q => Array.isArray(q.hits) && numeric(q, ['age', 'angle']))
  );
}

export function readTown() {
  try {
    const snapshot = migrate(JSON.parse(localStorage.getItem(townKey)));
    return valid(snapshot) ? snapshot : null;
  } catch {
    return null;
  }
}
export function saveTown(state) {
  try {
    if (!valid(state)) return false;
    localStorage.setItem(townKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
