import { initialState, defenseRoutes, LIMIT } from './battle.js';
import { family } from './family.js';
import { gaitKinds } from './gait.js';
import { journey } from './town.js';

export const campaignKey = 'garden-zombie-campaign-v1';
const point = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const list = (a, max, test) => Array.isArray(a) && a.length <= max && a.every(test);
const direction = (n) => Number.isInteger(n) && n >= 0 && n < 8;
const actor = (p) => point(p) && direction(p.dir) && Number.isFinite(p.stride) && Number.isFinite(p.hp);
const numeric = (o, keys) => keys.every((k) => Number.isFinite(o[k]));
const timers = [
  'time',
  'readyAt',
  'shoot',
  'bombAt',
  'heal',
  'shield',
  'push',
  'ability',
  'cool',
  'counts',
  'kills',
  'inv',
  'spawn',
  'tip',
  'life',
];

// 地形和寻路表在读档时重建。只保存战斗中的数据，用序号重连武器和目标。
export function encode(s) {
  const { a, g, links, pool, goal, gate, gems, fort, shots, zones, isAiming, ...run } = s;
  // 未确认的瞄准不写入存档，续玩时需要重新选择。
  const ref = (z) => (z === fort ? 'tower' : s.monsters.indexOf(z));
  const hits = (set) => Array.from(set, ref).filter((i) => i !== -1);
  return JSON.stringify({
    ...run,
    version: 1,
    fortHp: fort.hp,
    shots: shots.map(({ target, seen, ...b }) => ({
      ...b,
      target: ref(target) === -1 ? { x: target.x, y: target.y } : ref(target),
      seen: hits(seen),
    })),
    zones: zones.map(({ group, ...z }) => z),
    // 改版前存下的三处月光仍要共用命中记录。
    moonHits: zones[0]?.group ? hits(zones[0].group) : null,
  });
}

function valid(s) {
  if (s.version !== 1 || !Number.isInteger(s.i) || !journey[s.i] || !Object.hasOwn(family, s.id))
    return false;
  if (!numeric(s, timers) || s.time < 0 || s.time > LIMIT + 0.1 || s.life < 0 || s.life > 5) return false;
  if (!actor(s.hero) || s.hero.hp < 0 || s.hero.hp > family[s.id].hp || !Number.isFinite(s.hero.immune))
    return false;
  const attack = s.hero.attack;
  if (attack && (!direction(attack.dir) || !numeric(attack, ['start', 'span']) || attack.span <= 0))
    return false;
  if (!['seek', 'defend', 'siege', 'boss', 'exit'].includes(s.step) || s.wave !== s.gifts) return false;
  if (!(['seek', 'defend'].includes(s.step) ? [0, 1].includes(s.wave) : s.wave === 2)) return false;
  // 第一波最后一批从第 65 秒开始，提前守完时第二波可能有 15 批。
  if (
    s.step === 'defend' &&
    (!numeric(s, ['due', 'endAt', 'packs', 'interval']) ||
      s.spawn < 1 ||
      s.spawn > s.packs ||
      s.packs > 14 + s.wave)
  )
    return false;
  if (
    !Number.isFinite(s.fortHp) ||
    s.fortHp < 0 ||
    s.fortHp > 138 + 12 * s.i ||
    ['boss', 'exit'].includes(s.step) !== (s.fortHp === 0)
  )
    return false;
  if (
    !list(
      s.monsters,
      160,
      (z) =>
        actor(z) &&
        Object.hasOwn(gaitKinds, z.kind) &&
        z.boss === (z.kind === 'boss') &&
        numeric(z, ['max', 'arming', 'refresh', 'clock', 'freeze', 'flash']) &&
        list(z.route, 1024, point),
    )
  )
    return false;
  if (s.step !== 'boss' && s.monsters.some((z) => z.boss)) return false;
  if (
    (s.step === 'boss' && !s.monsters.length) ||
    (!['boss', 'defend'].includes(s.step) && s.monsters.length)
  )
    return false;
  if (s.won && (s.step !== 'exit' || s.i !== 8 || s.lost)) return false;
  const ref = (k) => k === 'tower' || (Number.isInteger(k) && k >= 0 && k < s.monsters.length);
  return (
    list(s.path, 1024, point) &&
    list(s.fx, 512, (f) => point(f) && Number.isFinite(f.ttl)) &&
    list(s.warnings, 32, (w) => point(w) && numeric(w, ['delay', 'damage', 'life', 'r'])) &&
    list(
      s.shots,
      24,
      (b) =>
        numeric(b, ['t', 'delay', 'extra']) &&
        direction(b.dir) &&
        (b.delay > 0 || (point(b) && Number.isFinite(b.lift))) &&
        (ref(b.target) || point(b.target)) &&
        list(b.seen, 161, ref),
    ) &&
    list(
      s.zones,
      3,
      (z) => point(z) && numeric(z, ['r', 'power', 'times', 'interval', 'duration', 'age', 'next']) &&
        z.r > 0 && z.duration > 0 && (z.bonus === undefined || Number.isFinite(z.bonus)),
    ) &&
    (s.moonHits === null || (s.id === 'little' && list(s.moonHits, 160, ref)))
  );
}

export function decode(text) {
  try {
    const data = JSON.parse(text);
    if (!data || !valid(data)) return null;
    const { version, fortHp, moonHits, shots, zones, ...run } = data;
    const s = initialState(run.i, null, run.id);
    if (!s.g.ok(run.hero.x, run.hero.y)) return null;
    for (const key of Object.keys(run)) {
      if (['a', 'g', 'goal', 'gate', 'gems', 'fort', 'pool', 'links', '__proto__'].includes(key)) return null;
    }
    Object.assign(s, run);
    s.isAiming = false;
    s.fort.hp = fortHp;
    s.goal = s.step === 'exit' ? s.gate : (s.gems[s.wave] ?? s.fort);
    if (s.step === 'defend') defenseRoutes(s);
    const resolve = (k) => (k === 'tower' ? s.fort : typeof k === 'number' ? s.monsters[k] : k);
    s.shots = shots.map((b) => ({ ...b, target: resolve(b.target), seen: new Set(b.seen.map(resolve)) }));
    const group = moonHits ? new Set(moonHits.map(resolve)) : null;
    s.zones = zones.map((z) => ({ ...z, x: s.hero.x, y: s.hero.y, group }));
    return s;
  } catch {
    return null;
  }
}
export function readCampaign() {
  try {
    return decode(localStorage.getItem(campaignKey));
  } catch {
    return null;
  }
}
export function saveCampaign(s) {
  try {
    localStorage.setItem(campaignKey, encode(s));
    return true;
  } catch {
    return false;
  }
}
