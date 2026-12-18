import { validField, hasMark } from '../../shared/trails/field-progress.js';
import { isValidProjectiles } from './projectile-state.js';
import { isValidSurvival, migrateSurvival } from './characters.js';
import { createRoomWorld } from '../../shared/room-world.js';
import { isValidAdventure, isValidJourney, migrateAdventure, migratePendingReward } from './adventure.js';
import { bossBaseline, bossMaxHp } from '../../shared/boss-health.js';
import { ADVENTURE_GENERATION_VERSION, WEAPONS, LEGACY_WEAPON_SKILLS } from '../../shared/adventure-catalog.js';
import { isValidBossState } from './bosses.js';
import { isValidCombatLoot, newCombatLoot } from './combat-loot.js';
import { findStage } from '../../shared/levels.js';
import { validStoryState } from '../../shared/story-mechanisms.js';
import { WATER_CHANNELS, growthFraction } from '../../shared/flower-valley.js';
import { isValidRoomState } from './rooms.js';
import { saveEnemy } from './enemies.js';
import { balloonCeiling, caveForPlayer } from './traversal.js';
const KEY = ['garden','active','adventure','v1'].join('-');
const PARKED_PREFIX = 'garden-parked-adventure-v1:';
// 以前换规则时留下的旧存档备份，现在跟旧地图一起清掉。
const OLD_BACKUPS = ['single-player', 'life-only', 'boss-growth', 'easier-combat', 'hp-lives'];

// 新冒险每张图只占一个暂存位置，旧档仍按原来的单局编号读取。
function parkedKey(run, state) {
  return PARKED_PREFIX + (state.adventureId ? run.levelId : run.id);
}

export function writeAdventure(run, state, storage = localStorage) {
  storage.setItem(KEY, JSON.stringify({ run, state }));
  storage.removeItem(parkedKey(run, state));
}

export function clearAdventure(storage = localStorage) {
  const saved = readAdventure(storage);
  if (saved) storage.removeItem(parkedKey(saved.run, saved.state));
  storage.removeItem(KEY);
}

// 进入另一局前留一份完整存档。原活动档一直保留到目标关卡首次保存成功。
export function parkActiveAdventure(nextRunId, storage = localStorage) {
  const raw = storage.getItem(KEY);
  if (!raw) return;
  const { run, state } = JSON.parse(raw);
  if (run.id !== nextRunId) storage.setItem(parkedKey(run, state), raw);
}

export function readWorldAdventures(storage = localStorage) {
  const active = readAdventure(storage);
  const saves = active ? [active] : [];
  const isCourse = !!active && findStage(active.run.levelId)?.structure === 'course';
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) {
    if (!key?.startsWith(PARKED_PREFIX)) continue;
    const saved = readSave(key, storage);
    if (!saved || key !== parkedKey(saved.run, saved.state) || saved.run.id === active?.run.id) continue;
    if (findStage(saved.run.levelId)?.structure === 'course') {
      if (!isCourse || saved.state.adventureId !== active.state.adventureId ||
          saved.state.survival.character !== active.state.survival.character ||
          saves.some(item => item.run.levelId === saved.run.levelId)) continue;
    } else if (isCourse) continue;
    saves.push(saved);
  }
  return saves;
}

export function readAdventure(storage = localStorage) {
  try {
    for (const name of OLD_BACKUPS) storage.removeItem(`${KEY}-before-${name}`);
    return readSave(KEY, storage);
  } catch { return null; }
}

// 旧档记的是原台边的位置。只有原本在台面内的落脚点才移到收窄后的边缘。
function fitSavedPosition(platform, x, center, margin) {
  if (!platform?.previousWidth || !Number.isFinite(x)) return x;
  const offset = x - center;
  if (Math.abs(offset) > platform.previousWidth / 2 - margin) return x;
  const limit = Math.max(0, platform.width / 2 - Math.max(.35, margin));
  return Math.abs(offset) > limit ? center + Math.sign(offset) * limit : x;
}

// 第一版连续地图没有 courseRevision，第二、三版分别记为 2、3。旧平台编号和机关坐标已失效，
// 按走过的距离折算到新图的上一面旗，保留同一次冒险的分数、画片和生命。
const originalFinishX = { forest: 528.01, cave: 563.94, mushroom: 812.91, snow: 859.24, sky: 663.62, castle: 597.05 };
const secondFinishX = { forest: 875.7, cave: 915.5, mushroom: 883.2, snow: 1214.7, sky: 919.9, castle: 883.1 };
const thirdFinishX = { forest: 796.8, cave: 833, mushroom: 836.2, snow: 1129, sky: 860.9, castle: 856.6 };
function moveToNewCourse(state, world) {
  const player = state.players[0];
  const oldFinish = state.courseRevision === 3 ? thirdFinishX : state.courseRevision === 2 ? secondFinishX : originalFinishX;
  const distance = state.courseRevision >= 4
    ? ((player.safeX ?? world.start.x) - world.start.x) / (world.finish.x - world.start.x)
    : ((player.safeX ?? 8) - 8) / (oldFinish[world.course.id] - 8);
  const x = world.start.x + distance * (world.finish.x - world.start.x);
  const arena = world.bossArenas[0];
  const oldBoss = state.enemies[arena.bossId - 1];
  const isAtBoss = oldBoss && (!oldBoss.isDormant || oldBoss.isDefeated);
  let flag = world.platforms.findLast(p => p.isCheckpoint && !p.isFinish && p.x <= x) ?? world.start;
  if (isAtBoss) flag = world.platforms[arena.checkpointId];
  if (state.isCompleted || oldBoss?.isDefeated) flag = world.finish;
  // 旧的战斗坐标已经失效，保留首领剩余血量，重新从入口触发。
  if (oldBoss) state.arenaRevision = undefined;
  if (world.course.bells) {
    state.rungBells = world.course.bells.map(b => b.x < flag.x ? Math.max(0, state.elapsed - 1) : null);
  }
  Object.assign(player, { safeId: flag.id, safeX: flag.x });
  state.checkpointId = flag.id;
  if (state.revival) state.revival = { platformId: flag.id, offsetX: 0 };
  state.enemies.forEach((enemy, i) => {
    const spawn = world.enemies[i];
    enemy.x = spawn.x;
    enemy.y = spawn.y;
    if (spawn.isBoss) {
      enemy.warningX = spawn.x;
      enemy.warningY = spawn.y;
    }
  });
  state.mechanisms = [];
  state.brokenIcicles = [];
  state.combatLoot = newCombatLoot();
  state.projectiles = { waves: [], shots: [] };
  state.courseRevision = world.course.revision;
}

// 第一版首领场地占用旗后的四个编号。旗前所有平台、敌人和画片保持原样。
function migrateArena(state, world) {
  const a = world.bossArenas[0];
  const player = state.players[0];
  const saved = state.enemies?.[a.bossId-1];
  if (saved) {
    const fresh = saveEnemy(world.enemies[a.bossId-1]);
    state.enemies[a.bossId-1] = { ...fresh, hp:saved.hp, maxHp:saved.maxHp,
      isDormant:!saved.isDefeated, isDefeated:saved.isDefeated, ...(saved.isDefeated ? { defeatedAt:saved.defeatedAt ?? 0 } : {}) };
    if (!saved.isDormant || player.safeId>a.checkpointId) state.projectiles = { waves:[], shots:[] };
  }
  if (player.safeId>a.checkpointId || state.checkpointId>a.checkpointId) {
    const flag = saved?.isDefeated || state.isCompleted ? world.finish : world.platforms[a.checkpointId];
    Object.assign(player, { safeId:flag.id, safeX:flag.x });
    state.checkpointId = flag.id;
    if (state.revival) state.revival = { platformId:flag.id, offsetX:0 };
  }
  state.arenaRevision = world.course.arenaRevision;
}

function readSave(key, storage) {
  try {
    let saved;
    try { saved = JSON.parse(storage.getItem(key)); } catch { saved = undefined; }
    if (saved === null) return null;
    if (saved?.run?.generationVersion !== ADVENTURE_GENERATION_VERSION || saved.state?.version !== ADVENTURE_GENERATION_VERSION) {
      storage.removeItem(key);
      return null;
    }
    const {run,state}=saved;
    if(run.scoringVersion!==3 || !['playing','paused','completed','ended'].includes(run.status) || run.players!==1 || !Number.isInteger(run.seed) || !Number.isFinite(state.elapsed) || state.elapsed<0 || state.seed!==run.seed || state.levelId!==run.levelId) return null;
    const stage=findStage(run.levelId);
    if (!isValidSurvival(state.survival) || state.isCompleted && state.survival.phase !== 'alive' || run.status === 'ended' && state.survival.phase !== 'over') return null;
    // 迁移会把绑定/主武器收成合法形式；明显坏掉的要先挡掉，不能被迁移“修好”。
    {
      const adventure = state.adventure;
      const loadout = adventure.loadouts?.[0];
      if (loadout?.weapon && !(WEAPONS[loadout.weapon] || LEGACY_WEAPON_SKILLS.includes(loadout.weapon))) return null;
      const bindings = adventure.attackBindings;
      if (bindings !== undefined) {
        if (!Array.isArray(bindings) || bindings.length !== 3) return null;
        const [weapon, second, third] = bindings;
        if (!weapon || !(WEAPONS[weapon] || LEGACY_WEAPON_SKILLS.includes(weapon))) return null;
        const known = id => !id || WEAPONS[id] || LEGACY_WEAPON_SKILLS.includes(id) || !!adventure.magic?.ranks?.[id];
        if (!known(second) || !known(third)) return null;
      }
    }
    // 先把旧特效武器迁成主动技，再做格式校验，否则旧档会被直接丢掉。
    migrateAdventure(state.adventure);
    migratePendingReward(state.adventure, state.journey);
    if (!isValidAdventure(state.adventure, 1) || !isValidJourney(state.journey, 1)) return null;
    const cycle = state.adventure.cycle || 1;
    const world=createRoomWorld(run.seed,stage,cycle);
    if (world.course && !(state.courseRevision >= 5)) moveToNewCourse(state, world);
    if (state.rungBells !== undefined && (!Array.isArray(state.rungBells) ||
        state.rungBells.length !== world.course?.bells?.length ||
        state.rungBells.some(t => t !== null && (!Number.isFinite(t) || t < 0 || t > state.elapsed)))) return null;
    if (world.course && state.courseRevision !== world.course.revision) return null;
    if (world.course && state.arenaRevision===undefined) migrateArena(state,world);
    if (world.course && state.arenaRevision!==world.course.arenaRevision) return null;
    // 第 11 版只在尾部追加守卫；原编号和已清房间保持原样，不重抽本局。
    const originalCount = world.enemies.findIndex(e => e.isReinforcement);
    const savedCount = state.enemies?.length;
    const needsGuards = savedCount === originalCount || (world.course && savedCount === world.course.previousEnemyCount);
    if (needsGuards && Array.isArray(state.enemies) && isValidRoomState(state.rooms, world)) {
      for (const enemy of world.enemies.slice(savedCount)) {
        const isCurrent = enemy.roomId === state.rooms.roomId && !state.rooms.cleared.includes(enemy.roomId);
        state.enemies.push(saveEnemy({ ...enemy, isDormant:!!enemy.isBoss || !isCurrent || enemy.wave !== state.rooms.wave }));
      }
      if (world.field) {
        for (const player of state.players) {
          const p = world.platforms[player.safeId];
          if (p && player.safeX !== undefined) player.safeX = fitSavedPosition(p, player.safeX, p.x, 0);
        }
        if (state.revival) {
          const r = state.revival;
          r.offsetX = fitSavedPosition(world.platforms[r.platformId], r.offsetX, 0, .35);
        }
        for (const drop of state.combatLoot?.drops || []) {
          drop.offsetX = fitSavedPosition(world.platforms[drop.platformId], drop.offsetX, 0, 0);
        }
      }
    }
    if(!Array.isArray(state.players)||state.players.length!==1||state.players.some(p=>!world.platforms[p.safeId]||world.platforms[p.safeId].isMoving))return null;
    if (state.players.some(p => p.safeX !== undefined && (!Number.isFinite(p.safeX) || Math.abs(p.safeX-world.platforms[p.safeId].x) > world.platforms[p.safeId].width/2))) return null;
    if (state.revival !== undefined) {
      const platform = state.revival && world.platforms[state.revival.platformId];
      if (!platform || !Number.isInteger(state.revival.platformId) || !Number.isFinite(state.revival.offsetX) || Math.abs(state.revival.offsetX) > Math.max(0,platform.width/2-0.35) || !['fallen','over'].includes(state.survival.phase)) return null;
    }
    const isIds=(ids,limit,start=1)=>Array.isArray(ids)&&ids.every(id=>Number.isInteger(id)&&id>=start&&id<=limit)&&new Set(ids).size===ids.length;
    if(!isIds(state.collectedIds,world.treasures.length)||!isIds(state.defeatedIds,world.enemies.length)||!isIds(state.visited,world.zones.length)||!isIds(state.switches,world.switches.length-1,0))return null;
    if (state.brokenIcicles !== undefined && (!isIds(state.brokenIcicles, world.hazards.length - 1, 0) || state.brokenIcicles.some(id => world.hazards[id].kind !== 'icicle'))) return null;
    if(!Array.isArray(state.enemies)||state.enemies.length!==world.enemies.length||state.enemies.some((e,i)=>e.id!==i+1||![e.x,e.y,e.hp,e.elapsed,e.direction].every(Number.isFinite)))return null;
    // 首领开战时按当时的武器与命数加厚过，存下来的血量上限只能在单武器血量和最多加厚之间。
    const thickest=bossMaxHp(stage,cycle);
    for(const enemy of state.enemies) {
      if(!world.enemies[enemy.id-1].isBoss)continue;
      enemy.maxHp ??= bossBaseline(stage,cycle);
      if(!Number.isInteger(enemy.maxHp)||enemy.maxHp<bossBaseline(stage,cycle)||enemy.maxHp>thickest||enemy.hp>enemy.maxHp)return null;
    }
    if (state.enemies.some((e,i) => e.hp < 0 || e.hp > (world.enemies[i].isBoss ? e.maxHp : world.enemies[i].hp) || e.elapsed < 0 || ![-1,1].includes(e.direction) || typeof e.isDefeated !== 'boolean' || e.isDefeated !== state.defeatedIds.includes(e.id))) return null;
    const isOptionalNumber = (value, max) => value === undefined || Number.isFinite(value) && value >= 0 && value <= max;
    if (state.enemies.some(e => !isOptionalNumber(e.windUntil,state.elapsed+.6) || !isOptionalNumber(e.boundUntil, state.elapsed+2) || !isOptionalNumber(e.guardHits, 100000) || !isOptionalNumber(e.frozenUntil,state.elapsed+1.1) || !isOptionalNumber(e.freezeImmuneUntil,state.elapsed+4.1) || ['isHidden','isGuarding','isSummoned','isDormant','hasShell'].some(k => e[k] !== undefined && typeof e[k] !== 'boolean'))) return null;
    if (state.players.some(p => !isOptionalNumber(p.protection, 10) || !isOptionalNumber(p.shotRemaining, 2) || !isOptionalNumber(p.inkRemaining, 1))) return null;
    if (state.lure && (![state.lure.x,state.lure.y,state.lure.until].every(Number.isFinite) || state.lure.until > state.elapsed+3)) return null;
    if (state.checkpointId !== undefined && (!world.platforms[state.checkpointId] || world.platforms[state.checkpointId].isMoving)) return null;
    if (!Array.isArray(state.supplies) || new Set(state.supplies).size !== state.supplies.length || state.supplies.some(id => !world.supplies.some(s => s.id === id))) return null;
    if (!Array.isArray(state.mechanisms) || new Set(state.mechanisms.map(p=>p.id)).size !== state.mechanisms.length || state.mechanisms.some(p => !world.platforms[p.id] || p.collapseAt !== undefined && (!world.platforms[p.id].isCrumbling || !Number.isFinite(p.collapseAt) || p.collapseAt < state.elapsed-4 || p.collapseAt > state.elapsed+2.3) || p.slope !== undefined && (!world.platforms[p.id].isSeesaw || !Number.isFinite(p.slope) || Math.abs(p.slope) > .23))) return null;
    for (const { id, net } of state.mechanisms) {
      if (net === undefined) continue;
      if (world.platforms[id].skin !== 'safety-net' || !Number.isFinite(net?.bend) || Math.abs(net.bend) > 3 ||
          !Number.isFinite(net.speed) || Math.abs(net.speed) > 30 || !Number.isFinite(net.focus) || Math.abs(net.focus) > 1) return null;
    }
    // 原画把没在这一幅的怪先放到画面外。首领的 y=-400 过不了场地校验，读档时放回出生点。
    if (world.course) for (const enemy of state.enemies) {
      const spawn = world.enemies[enemy.id - 1];
      if (spawn?.isBoss && enemy.y <= -400) enemy.y = spawn.y;
    }
    if(state.enemies.some((e,i)=>world.enemies[i].isBoss&&!isValidBossState(e,world.enemies[i],state.elapsed,world.course?.id)))return null;
    // 旧图到旗就结束。允许查看当时的结算，不补发首领分。
    const legacyResult = world.course && needsGuards && run.status === 'completed' &&
      (world.platforms[state.players[0].safeId].isBossCheckpoint || state.players[0].safeId === world.finish.id);
    if (state.isCompleted && !legacyResult && world.bossArenas.some(a => !state.defeatedIds.includes(a.bossId))) return null;
    // 房间进度要和地图对得上，人也得站在当前这间房里。
    if (!isValidRoomState(state.rooms, world) || state.players.some(p => world.platforms[p.safeId].roomId !== state.rooms.roomId)) return null;
    for (const player of state.players) {
      const position = player.balloonPosition;
      if (position === undefined) continue;
      const room = world.rooms[state.rooms.roomId], safe = world.platforms[player.safeId];
      const cave = caveForPlayer(room, { safe });
      if (!state.adventure.effects?.hotAirBalloon || state.survival.phase !== 'alive' || player.ride ||
          !Number.isFinite(position?.x) || !Number.isFinite(position.y) ||
          position.x < (cave?.left ?? room.left) || position.x > (cave?.right ?? room.right) ||
          position.y < (cave ? cave.floorY - 4 : room.fallY) || position.y > balloonCeiling(room, { safe })) return null;
    }
    if (world.expedition) {
      if (!validStoryState(world,state.rooms,state.elapsed)) return null;
      const safe = [...state.players.map(p=>p.safeId),state.revival?.platformId].filter(id=>id!=null);
      if (safe.some(id=>world.platforms[id].needsMark && !Object.hasOwn(state.rooms.story.marks,world.platforms[id].needsMark))) return null;
    }
    if (world.valley) {
      const water = state.rooms.water;
      if (WATER_CHANNELS.some(key => water[key] > state.elapsed)) return null;
      const savedTiles = [...state.players.map(p => p.safeId), state.revival?.platformId].filter(id => id != null);
      if (savedTiles.some(id => world.platforms[id].channel && growthFraction(world.platforms[id], water, state.elapsed) < .8)) return null;
    }
    for (const {ride} of state.players) {
      if (ride===undefined) continue;
      const deck=world.platforms[ride?.id];
      if (!world.field || !Number.isInteger(ride?.id) || !deck?.isMoving || deck.roomId!==state.rooms.roomId ||
          !Number.isFinite(ride.offset) || Math.abs(ride.offset)>deck.width/2+.29) return null;
    }
    if (world.field) {
      if (!validField(world,state.rooms,state.elapsed)) return null;
      const safe = [...state.players.map(p=>p.safeId),state.revival?.platformId].filter(id=>id!=null);
      if (safe.some(id=>world.platforms[id].fieldGate && !hasMark(world.rooms[world.platforms[id].roomId],state.rooms.field,world.platforms[id].fieldGate))) return null;
    }
    if (world.forest && (state.rooms.forest.crown !== 5 || state.rooms.forest.roots !== 5)) {
      const boss = state.enemies[world.rooms[0].bossId - 1];
      if (!boss.isDormant || boss.isDefeated || state.rooms.cleared.length) return null;
    }
    // 旧档可能还记着已迁成主动技的武器冷却键，先清掉再校验。
    for (const player of state.players || []) {
      if (player.weaponCycles) for (const id of Object.keys(player.weaponCycles)) if (!WEAPONS[id]) delete player.weaponCycles[id];
      if (player.weaponShots) for (const id of Object.keys(player.weaponShots)) if (!WEAPONS[id]) delete player.weaponShots[id];
    }
    if(!isValidProjectiles(state.projectiles,world))return null;
    if (!isValidCombatLoot(state.combatLoot,world,state.defeatedIds)) return null;
    if (state.combatLoot?.pendingId!=null && (state.survival.phase!=='alive'||state.isCompleted||state.journey.pending)) return null;
    if(state.players.some(p=>p.weaponCycles&&Object.entries(p.weaponCycles).some(([id,n])=>!WEAPONS[id]||!Number.isInteger(n)||n<0||n>=60)))return null;
    if (state.players.some(p => p.weaponShots && Object.entries(p.weaponShots).some(([id,value])=>!WEAPONS[id] || !Number.isFinite(value) || value<0 || value>2))) return null;
    if (state.players.some(p => !isOptionalNumber(p.attackRemaining, 2.500001) || !isOptionalNumber(p.companionRemaining, 3.000001))) return null;
    state.survival = migrateSurvival(state.survival);
    return saved;
  } catch { return null; }
}
