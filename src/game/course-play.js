import { overlapsDepth } from '../../shared/courses/depth-layout.js';
import { newAdventure } from './adventure.js';
import { CHARACTERS, COURSE_ATTACKS, COURSE_SHOT_SIZE, migrateSurvival } from './characters.js';
import { fireWave, turnTowards } from './combat.js';
import { bodyCenter, familyIndex, glideArm, release, releaseGrip } from './family-motion.js';

export const THROW_RELEASE = .15;
export const COURSE_PLAYER_SCALE = 1.48;

// 三路优先分头追。只有一个目标时可以同时瞄准，但伤害按一轮计算。
function selectTarget(wave, enemies) {
  const {left, right, top, bottom} = wave.throwBounds || wave.flightBounds;
  const {kind, volley} = wave;
  let best, rank;
  for (const enemy of enemies) {
    const y = enemy.y + enemy.height / 2;
    if (enemy.isDefeated || enemy.isHidden || enemy.isDormant || wave.hitIds.has(enemy.id) || !overlapsDepth(wave, enemy)
        || volley?.out.includes(enemy.id) || (enemy.arenaKind && enemy.attackStage !== 'weak')
        || enemy.x < left || enemy.x > right || y < bottom || y > top) continue;
    const weak = enemy.isBoss && enemy.attackStage === 'weak';
    // 斜俯视八方向走，敌人常在脚下或侧向，追踪不能只认面朝的那一侧。
    if (!wave.isCourseShot && !weak && kind === 'boomerang' && (enemy.x-wave.throwX)*wave.direction < 0 && enemy.id !== wave.targetId) continue;
    const originX = wave.isCourseShot ? (wave.throwX ?? wave.x) : wave.x;
    const originY = wave.isCourseShot ? (wave.throwY ?? wave.y) : wave.y;
    const dx = enemy.x-originX, dy = y-originY;
    const taken = volley?.targets.some((id,i)=>id===enemy.id && i!==wave.lane);
    // 先分配目标，再看首领弱点。跳台优先打人物正走向的那只。
    const priority = kind === 'snowflake' ? enemy.hp ?? 0
      : kind === 'fireball' && enemy.y > wave.throwY + .35 ? y-wave.throwY : 0;
    const aimX = wave.aimX || 0, aimY = wave.aimY || 0;
    const along = dx * aimX + dy * aimY;
    const perp = Math.abs(dx * aimY - dy * aimX);
    const ahead = wave.isCourseShot && (aimX || aimY) ? along > 0.4 : true;
    // 正走向的路上那只优先，侧面更近的怪不把武器带走。
    const score = wave.isCourseShot
      ? (aimX || aimY)
        ? [Number(ahead), Number(!!weak), Number(!taken), -perp, -Math.max(0, along)]
        : [Number(!!weak), Number(!taken), -(dx * dx + dy * dy)]
      : [Number(!taken), Number(!!weak), Number(enemy.id === wave.targetId), priority, -(dx*dx+dy*dy)];
    const first = rank ? score.findIndex((v,i)=>v!==rank[i]) : -1;
    if (!best || (first >= 0 && score[first] > rank[first])) {
      best = enemy;
      rank = score;
    }
  }
  return best;
}

export function trackCourseTarget(wave, enemies, dt) {
  const returningWeapon = wave.kind === 'boomerang';
  const seeking = wave.age < THROW_RELEASE + (returningWeapon ? 1.25 : 2.5);
  const target = seeking ? selectTarget(wave, enemies) : null;
  wave.targetId = target?.id ?? null;
  if (wave.volley) wave.volley.targets[wave.lane] = wave.targetId;
  const dx = target ? target.x-wave.x : wave.direction;
  const dy = target ? target.y+target.height/2-wave.y : wave.slope;
  const radius = target ? Math.min(1.7, Math.hypot(dx,dy)/2) : 1.7;
  if (target || returningWeapon) turnTowards(wave, dx, dy, wave.speed*dt/Math.max(.55,radius));
  if (target) {
    wave.remaining = Math.hypot(dx, dy);
    return;
  }
  if (!returningWeapon) return;
  const {left,right,top,bottom} = wave.throwBounds;
  // 按当前飞行方向算到屏幕边缘的距离，保留投掷方向供接回动作使用。
  const edgeX = wave.headingX > 0 ? right : left;
  const edgeY = wave.headingY > 0 ? top : bottom;
  const toX = wave.headingX ? (edgeX - wave.x) / wave.headingX : Infinity;
  const toY = wave.headingY && edgeY != null ? (edgeY - wave.y) / wave.headingY : Infinity;
  wave.remaining = Math.max(0, Math.min(toX, toY));
}

// 沿用旧存档的外层格式，六张跳台图只继承彩虹的有效游玩时间。
export function courseAdventure(seed, saved) {
  const adventure = newAdventure(seed);
  adventure.rainbowRemaining = Number.isFinite(saved?.rainbowRemaining)
    ? Math.max(0, Math.min(15, saved.rainbowRemaining)) : 0;
  return adventure;
}

export function courseSurvival(saved) {
  const state = migrateSurvival(saved);
  const maxHp = COURSE_ATTACKS[state.character].hp;
  if (state.phase === 'alive') state.hp = Math.max(1, Math.round(maxHp * state.hp / state.maxHp));
  return { ...state, maxHp, attacks: 0, shieldRemaining: 0 };
}

// 滑翔时身体横过来，从原画中心换算到脚下的游戏坐标。出手和接回都用空出的手。
function glideGrip(character, frame) {
  const [x,y] = glideArm(character,frame).grip;
  const scale = CHARACTERS[character].height * COURSE_PLAYER_SCALE / 627;
  return { x: x*scale, y: (bodyCenter(character)-y)*scale };
}

export const glideRelease = Object.fromEntries(Object.entries(COURSE_ATTACKS).map(
  ([id,attack]) => [attack.kind,glideGrip(id,release)]
));
export const glideCatch = glideGrip('sister',0);

export function fireCourseAttack(player, elapsed, bounds, character, rainbow) {
  const attack = COURSE_ATTACKS[character];
  const shot = fireWave(player, elapsed, bounds, attack.interval);
  if (!shot) return [];
  const {kind, damage} = attack;
  const volley = { out: [], back: [], targets: [] };
  const [x,y] = releaseGrip[familyIndex[character]];
  const scale = CHARACTERS[character].height * COURSE_PLAYER_SCALE / 627;
  player.throwAt = elapsed;
  player.throwDirection = shot.direction;
  return (rainbow ? [0,-.25,.25] : [0]).map((angle,lane) => {
    const slope = Math.sin(angle);
    const wave = {...shot, kind, firingWeapon:kind, damage, radius:COURSE_SHOT_SIZE[kind].radius, isCourseShot:true, isWindingUp:true,
      gripX:x*scale, gripY:-y*scale, volley, lane, slope, hitIds:new Set(),
      headingX:shot.direction*Math.cos(angle), headingY:slope, targetId:null, z:player.z||0, depth:0.9};
    if (kind === 'boomerang') {
      return {...wave, throwBounds:{...bounds}, speed:Math.max(40,shot.speed)*Math.hypot(1,slope),
        isPiercing:true};
    }
    return {...wave, speed:kind==='snowflake'?25:20, remaining:90, flightBounds:{...bounds}};
  });
}
