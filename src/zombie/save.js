import { COURSE_ATTACKS, INITIAL_LIVES } from '../game/characters.js';
import { phases, nightSeconds, starGoal } from './simulation.js';
import { solid } from './town.js';

export const townKey = 'garden-zombie-town-v1';
const count = n => Number.isSafeInteger(n) && n >= 0;
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const numeric = (object, keys) => keys.every(k => Number.isFinite(object[k]));
const enemyKind = z => ['walker', 'pot', 'runner', 'boss'].includes(z.kind);

function valid(s) {
  if (!s || s.version !== 1 || !Object.hasOwn(COURSE_ATTACKS, s.character) || !phases.includes(s.phase))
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
    !numeric(s, ['elapsed', 'bellTime', 'springTime', 'fireTime', 'spawnTime', 'messageTime']) ||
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
    solid(s.player.x, s.player.y) ||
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
    const snapshot = JSON.parse(localStorage.getItem(townKey));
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
