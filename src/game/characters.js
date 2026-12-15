// 2026-12-11 用户确认：血瓶默认 5 条，奖励里可以一直叠加，不设上限（999 只是存档格式上限）。
export const INITIAL_LIVES = 5;
export const CHARACTERS = Object.freeze({
  dad: { name: '爸爸', image: 'dad-player', attack: 'dad-attack', height: 2.65, talent: '彩虹护盾', icon: 'collectible-rainbow', hint: '抵挡一次伤害，游玩 20 秒后恢复。', detail: '护盾挡不住掉坑。' },
  mom: { name: '妈妈', image: 'mom-player', attack: 'mom-attack', height: 2.5, talent: '花朵缠绕', icon: 'flower', hint: '每攻击四次，花朵让小怪慢下来。', detail: '命中时开花，让附近小怪减速 2 秒。' },
  sister: { name: '姐姐', image: 'sister-player', attack: 'sister-attack', height: 2.2, talent: '星雨连击', icon: 'collectible-star', hint: '每第四轮武器攻击附上星光，伤害提高 25%。', detail: '可以和每一种武器搭配。' },
  little: { name: '妹妹', image: 'little-player', attack: 'little-attack', height: 1.9, talent: '更高的二段跳', icon: 'lift-leaf', hint: '大家都能再跳一次，妹妹这一下跳得更高。', detail: '落地后恢复，按住不会自动连跳。' },
});
export const COURSE_ATTACKS = {
  dad: { kind: 'blade', name: '彩虹光波', hint: '光波能穿过一排小怪' },
  mom: { kind: 'bubble', name: '花朵泡泡', hint: '泡泡一破，附近的小怪就慢下来' },
  sister: { kind: 'boomerang', name: '飞来骨', hint: '飞来骨会追着小怪飞，回来还能再打一次' },
  little: { kind: 'moonblade', name: '小月亮', hint: '小月亮会拐弯找小怪' },
};
export const INITIAL_HP = 100;
export function newSurvival(character = 'sister') {
  return { version: 5, character, lives: INITIAL_LIVES, hp: INITIAL_HP, maxHp: INITIAL_HP, phase: 'alive', shieldRemaining: 0, attacks: 0, revision: 0 };
}
export function isValidSurvival(s) {
  if (!s || ![1,2,3,4,5].includes(s.version) || !CHARACTERS[s.character] || !['alive','fallen','over'].includes(s.phase)) return false;
  if (!Number.isInteger(s.lives) || s.lives < 0 || s.lives > 999 || (s.phase === 'over' ? s.lives !== 0 : s.lives === 0)) return false;
  if (![s.shieldRemaining,s.attacks,s.revision].every(Number.isFinite) || s.shieldRemaining < 0 || s.shieldRemaining > 20 || !Number.isInteger(s.attacks) || s.attacks < 0 || s.attacks >= 4 || !Number.isSafeInteger(s.revision) || s.revision < 0) return false;
  if (s.version >= 4) return Number.isInteger(s.maxHp) && s.maxHp >= 100 && s.maxHp <= 2100 && Number.isInteger(s.hp) && s.hp >= 0 && s.hp <= s.maxHp && (s.phase === 'alive' ? s.hp > 0 : s.hp === 0);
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
