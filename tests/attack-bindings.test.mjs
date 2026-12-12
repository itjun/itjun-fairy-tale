import test from 'node:test';
import assert from 'node:assert/strict';
import { SPELLS, BURST_SKILLS } from '../shared/combat-catalog.js';
import { carryToNextWorld } from '../shared/adventure-cycle.js';
import { ATTACK_KEYS, SWITCH_KEY, attackBindings, currentWeapon, ownedWeapons, switchWeapon, isValidAttackBindings } from '../src/game/attack-bindings.js';
import { weaponPressure, migrateAdventure } from '../src/game/adventure.js';
import { starterAdventure } from '../src/game/starter-build.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { headless, run } from './helpers/headless-engine.mjs';
import { fireBurstSkill, stepAdventureWave } from '../src/game/adventure-combat.js';
import { grantActiveSkill } from '../src/game/magic.js';

function storage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}
function teachSpell(adventure, id) {
  const magic = adventure.magic;
  magic.ranks[id] = 1; magic.equipped.push(id);
  if (SPELLS[id]) { magic.charges[id] = SPELLS[id].charge; magic.ready.push(id); }
  magic.cooldowns ||= {};
  if (BURST_SKILLS[id]) magic.cooldowns[id] = 0;
  if (!magic.selected) magic.selected = id;
}

test('单人键位：J 攻击、K 主动技能、L 互动、Q 换武器，和 WASD、空格、Esc 都不冲突', () => {
  assert.deepEqual(ATTACK_KEYS.map(key => [key.code, key.action]), [['KeyJ', 'attack'], ['KeyK', 'spell'], ['KeyL', 'use']]);
  assert.deepEqual([SWITCH_KEY.code, SWITCH_KEY.action, SWITCH_KEY.keyboard], ['KeyQ', 'switch', 'Q']);
  const codes = [...ATTACK_KEYS.map(key => key.code), SWITCH_KEY.code, 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Escape'];
  assert.equal(new Set(codes).size, codes.length, '键位不能互相打架');
});

test('三把基础武器随时循环切换，不必先捡到', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  assert.deepEqual(ownedWeapons(adventure), ['moonblade']);
  assert.equal(currentWeapon(adventure), 'moonblade');
  // BASIC_WEAPONS 固定顺序：lightblade → moonblade → boomerang
  assert.equal(switchWeapon(adventure), 'boomerang', '弯刀下一把是星镖');
  assert.ok(!adventure.weapons.includes('boomerang'), '切过去不必先入库');
  assert.equal(switchWeapon(adventure), 'lightblade');
  assert.equal(switchWeapon(adventure), 'moonblade', '循环回到弯刀');
  assert.equal(switchWeapon(adventure, -1), 'lightblade', '往回也是循环');
  assert.deepEqual(adventure.attackBindings, ['lightblade', null, null]);
  assert.equal(isValidAttackBindings(adventure.attackBindings, adventure), true, '未入库的当前武器也能存档');
});

test('旧档三格绑定迁移成一把当前武器，特效武器收进主动技能', () => {
  const { run: score, state } = roomFixture('stack'), mem = storage(), a = state.adventure;
  a.weapons = ['boomerang', 'blade', 'bubble'];
  a.loadouts[0] = { weapon: 'boomerang', weapons: ['boomerang'], upgrades: Object.keys(a.upgrades) };
  a.attackBindings = ['boomerang', 'blade', 'bubble'];
  teachSpell(a, 'snow');
  writeAdventure(score, state, mem);
  const loaded = readAdventure(mem);
  assert.ok(loaded, '旧格式的绑定不能把存档判死');
  const adventure = loaded.state.adventure;
  assert.deepEqual(adventure.attackBindings, ['boomerang', null, null]);
  assert.deepEqual(ownedWeapons(adventure), ['boomerang']);
  assert.ok(adventure.magic.equipped.includes('blade'));
  assert.ok(adventure.magic.equipped.includes('bubble'));
  assert.equal(adventure.magic.equipped.includes('snow'), true, '大招不丢');
  assert.deepEqual(carryToNextWorld(adventure, 2, 9).attackBindings, adventure.attackBindings);
  for (const invalid of [['bow', null, null], [null, null, null], [], ['boomerang', 'unknown', null]]) {
    writeAdventure(score, { ...loaded.state, adventure: { ...adventure, attackBindings: invalid } }, mem);
    assert.equal(readAdventure(mem), null, JSON.stringify(invalid));
  }
});

test('没有绑定字段的旧档按主武器接着走，迁移后仍是一把当前武器', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], skills: ['bubble'], upgrades: [] });
  delete adventure.attackBindings;
  assert.deepEqual(attackBindings(adventure), ['moonblade', null, null]);
  const migrated = migrateAdventure(structuredClone(adventure));
  assert.deepEqual(migrated.attackBindings, ['moonblade', null, null]);
  assert.equal(isValidAttackBindings(migrated.attackBindings, migrated), true);
});

test('蓄满的大招按 K 就放，不用再绑到某个键', () => {
  const game = headless('room'), adventure = game.adventure;
  teachSpell(adventure, 'snow');
  adventure.magic.selected = 'snow';
  const sounds = [];
  game.callbacks.onSound = sound => sounds.push(sound);
  game.setGamepadInput({ actions: new Set(['spell']), direction: 0 });
  run(game, .05);
  assert.equal(adventure.magic.active.some(effect => effect.id === 'snow'), true);
  assert.ok(sounds.includes('snow:cast'));
});

test('冷却型主动技按 K 放一波加强弹道', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  grantActiveSkill(adventure, 'flame');
  adventure.magic.selected = 'flame';
  const waves = fireBurstSkill({ x: 0, y: 0, facing: 1 }, 0, { left: -20, right: 20 }, adventure, 'flame');
  assert.equal(waves.length, 5, '一次喷出 5 团火');
  assert.ok(waves.every(wave => wave.kind === 'flame' && wave.headingX !== undefined));
  assert.ok(waves[0].damage >= 36);
  assert.ok(waves[0].isBurst);
  assert.ok(adventure.magic.cooldowns.flame > 0);
  assert.deepEqual(fireBurstSkill({ x: 0, y: 0, facing: 1 }, 0.1, { left: -20, right: 20 }, adventure, 'flame'), []);
});

test('喷火自动拐弯追小怪', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  grantActiveSkill(adventure, 'flame');
  const [wave] = fireBurstSkill({ x: 0, y: 0, facing: 1 }, 0, { left: -20, right: 20 }, adventure, 'flame');
  wave.headingX = 1; wave.headingY = 0; wave.x = 0; wave.y = 0;
  const enemy = { id: 1, x: 6, y: 4, width: 2, height: 2, isDefeated: false, isDormant: false, isHidden: false };
  for (let i = 0; i < 30; i++) stepAdventureWave(wave, [enemy], [], 1 / 60, i / 60);
  assert.ok(wave.headingY > 0.15, '朝上方的小怪抬头追');
  assert.equal(wave.targetId, 1);
});

test('三把基础武器都参与首领血量估算，叠发射数后会加厚', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  const base = weaponPressure(adventure);
  adventure.weaponRanks = { moonblade: 1, lightblade: 4, boomerang: 1 };
  adventure.weapons = ['moonblade', 'lightblade', 'boomerang'];
  adventure.loadouts[0].weapons = [...adventure.weapons];
  assert.ok(weaponPressure(adventure) > base, '光刀叠到 4 发后输出更高');
});
