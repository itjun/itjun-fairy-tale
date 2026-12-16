// 2026-12-11 用户确认：血瓶默认 5 条，奖励里可以一直叠加，不设上限（999 只是存档格式上限）。
export const INITIAL_LIVES = 5;
export const CHARACTERS = Object.freeze({
  dad: { name: '爸爸', image: 'dad-player', attack: 'dad-attack', height: 2.65, talent: '彩虹护盾', icon: 'collectible-rainbow', hint: '抵挡一次伤害，游玩 20 秒后恢复。', detail: '护盾挡不住掉坑。' },
  mom: { name: '妈妈', image: 'mom-player', attack: 'mom-attack', height: 2.5, talent: '花朵缠绕', icon: 'flower', hint: '每攻击四次，花朵让小怪慢下来。', detail: '命中时开花，让附近小怪减速 2 秒。' },
  sister: { name: '姐姐', image: 'sister-player', attack: 'sister-attack', height: 2.2, talent: '星雨连击', icon: 'collectible-star', hint: '每第四轮武器攻击附上星光，伤害提高 25%。', detail: '可以和每一种武器搭配。' },
  little: { name: '妹妹', image: 'little-player', attack: 'little-attack', height: 2.2 * .94, talent: '更高的二段跳', icon: 'lift-leaf', hint: '大家都能再跳一次，妹妹这一下跳得更高。', detail: '落地后恢复，按住不会自动连跳。' },
});
// 跳台固定招式。跳高按平地第一跳的高度百分比计算。
export const COURSE_ATTACKS = {
  dad: { kind: 'snowflake', icon: 'collectible-snowflake', name: '雪花', hp: 120, jump: 100, damage: 27, interval: .45,
    hint: '爸爸甩出雪花，越过前排，追血量最多的小怪。' },
  mom: { kind: 'fireball', icon: 'mom-fireball', name: '火球', hp: 110, jump: 107, damage: 18, interval: .30,
    hint: '妈妈托起火球，先追高处的小怪，打中一只就散开。' },
  sister: { kind: 'boomerang', icon: 'sister-boomerang', name: '飞来骨', hp: 100, jump: 114, damage: 30, interval: .55, returnDamage: 6,
    hint: '姐姐过肩甩出飞来骨，连追前方的小怪。回来再打中同一只，加 6 点伤害。' },
  little: { kind: 'moonblade', icon: 'weapon-moonblade', name: '小月亮', hp: 90, jump: 121, damage: 24, interval: .40,
    hint: '妹妹转身甩出小月亮，追最近的小怪，身后和脚下也能追。' },
};
// 旋转时按长边的一半判定，扣掉贴图外圈的透明留白。
function shotSize(width, height = width, coverage = 1) {
  return { width, height, radius: Math.max(width, height) * coverage / 2 };
}
const boomerangWidth = 3.2;
const moonbladeWidth = 2.16;
export const COURSE_SHOT_SIZE = {
  snowflake: shotSize(1.7),
  fireball: shotSize(1.86, 1.95),
  boomerang: shotSize(boomerangWidth, boomerangWidth * 897 / 1753),
  moonblade: shotSize(moonbladeWidth, moonbladeWidth, .875),
};
export const COURSE_MAX_HP = Math.max(...Object.values(COURSE_ATTACKS).map(a => a.hp));
export const INITIAL_HP = 100;
export function newSurvival(character = 'sister') {
  return { version: 5, character, lives: INITIAL_LIVES, hp: INITIAL_HP, maxHp: INITIAL_HP, phase: 'alive', shieldRemaining: 0, attacks: 0, revision: 0 };
}
export function isValidSurvival(s) {
  if (!s || ![1,2,3,4,5].includes(s.version) || !CHARACTERS[s.character] || !['alive','fallen','over'].includes(s.phase)) return false;
  if (!Number.isInteger(s.lives) || s.lives < 0 || s.lives > 999 || (s.phase === 'over' ? s.lives !== 0 : s.lives === 0)) return false;
  if (![s.shieldRemaining,s.attacks,s.revision].every(Number.isFinite) || s.shieldRemaining < 0 || s.shieldRemaining > 20 || !Number.isInteger(s.attacks) || s.attacks < 0 || s.attacks >= 4 || !Number.isSafeInteger(s.revision) || s.revision < 0) return false;
  if (s.version >= 4) return Number.isInteger(s.maxHp) && (s.maxHp >= 100 || s.maxHp === COURSE_ATTACKS[s.character]?.hp) && s.maxHp <= 2100 && Number.isInteger(s.hp) && s.hp >= 0 && s.hp <= s.maxHp && (s.phase === 'alive' ? s.hp > 0 : s.hp === 0);
  if (s.version === 1) return s.lives <= 9 && Number.isInteger(s.hp) && s.hp >= 0 && s.hp <= 3 && (s.phase === 'alive' ? s.hp > 0 : s.hp === 0);
  return s.hp === undefined && (s.version === 2 ? s.lives <= 9 : Number.isInteger(s.maxLives) && s.maxLives >= 9 && s.maxLives <= 99 && s.lives <= s.maxLives);
}
export function migrateSurvival(s) {
  const migrated = structuredClone(s);
  if (s.version === 5) return migrated;
  if (s.version === 4) {
    // 旧存档命数不足 5 条时补到 5 条（只补这一次，之后按实际命数保存，不会反复刷命）。
    if (migrated.phase === 'alive' && migrated.lives < INITIAL_LIVES) migrated.lives = INITIAL_LIVES;
    migrated.version = 5;
    return migrated;
  }
  migrated.maxHp = Math.min(2100, INITIAL_HP + Math.max(0, (s.maxLives || 9) - 9) * 20);
  migrated.hp = s.phase === 'alive' ? Math.max(1, Math.round(migrated.maxHp * (s.version === 1 ? s.hp / 3 : s.version === 2 ? 1 : s.lives / (s.maxLives || 9)))) : 0;
  migrated.lives = s.version === 3 ? (s.phase === 'over' ? 0 : INITIAL_LIVES) : s.lives;
  delete migrated.maxLives;
  migrated.version = 5;
  return migrated;
}
export function addLife(s, amount = 1) {
  if (s.phase !== 'alive' || s.lives >= 999) return false;
  s.lives = Math.min(999, s.lives + amount); s.revision++; return true;
}
export function takeDamage(s, isFall = false, amount = isFall ? 25 : 10, canShield = true) {
  if (s.phase !== 'alive') return false;
  s.revision++;
  if (canShield && !isFall && s.character === 'dad' && s.shieldRemaining <= 0) { s.shieldRemaining = 20; return 'shield'; }
  s.hp = Math.max(0, s.hp - Math.max(1, Math.round(amount)));
  if (!s.hp) { s.lives = Math.max(0, s.lives - 1); s.phase = s.lives ? 'fallen' : 'over'; return 'death'; }
  return 'hurt';
}
export function reviveSurvival(s) {
  if (s.phase !== 'fallen' || s.lives <= 0) return false;
  s.phase = 'alive'; s.hp = s.maxHp; s.revision++; return true;
}
export function recordAttack(s) {
  if (s.phase !== 'alive' || !['mom','sister'].includes(s.character)) return false;
  s.attacks = (s.attacks + 1) % 4; s.revision++;
  return s.attacks === 0;
}
export function bloomAtHit(wave, hits, enemies, elapsed) {
  if (!(wave.isFloral || wave.floralCharge && !wave.floralCharge.isUsed) || !hits.length) return null;
  wave.isFloral = false; if (wave.floralCharge) wave.floralCharge.isUsed = true;
  const target = hits[0].enemy;
  for (const enemy of enemies) if (!enemy.isDefeated && !enemy.isDormant && Math.hypot(enemy.x-target.x, enemy.y-target.y) < 4) enemy.slowUntil = Math.max(enemy.slowUntil || 0, elapsed + 2);
  return { x: target.x, y: target.y + 0.8, at: elapsed };
}

export function applyWeaponTalent(survival, waves) {
  if (!recordAttack(survival)) return;
  if (survival.character === 'mom') {
    const charge = { isUsed: false };
    for (const wave of waves) wave.floralCharge = charge;
  } else if (survival.character === 'sister') {
    for (const wave of waves) {
      wave.damage = Math.round(wave.damage * 1.25);
      wave.bonusEffect = 'stars';
    }
  }
}
