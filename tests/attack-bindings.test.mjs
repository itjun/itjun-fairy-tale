import test from 'node:test';
import assert from 'node:assert/strict';
import { SPELLS } from '../shared/combat-catalog.js';
import { carryToNextWorld } from '../shared/adventure-cycle.js';
import { ATTACK_KEYS, SWITCH_KEY, attackBindings, currentWeapon, ownedWeapons, switchWeapon, isValidAttackBindings } from '../src/game/attack-bindings.js';
import { weaponPressure, migrateAdventure } from '../src/game/adventure.js';
import { starterAdventure } from '../src/game/starter-build.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { headless, run } from './helpers/headless-engine.mjs';

function storage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}
function teachSpell(adventure, id) {
  const magic = adventure.magic;
  magic.ranks[id] = 1; magic.equipped.push(id);
  magic.charges[id] = SPELLS[id].charge; magic.ready.push(id);
}

test('单人键位：J 攻击、K 大招、L 互动、Q 换武器，和 WASD、空格、Esc 都不冲突', () => {
  assert.deepEqual(ATTACK_KEYS.map(key => [key.code, key.action]), [['KeyJ', 'attack'], ['KeyK', 'spell'], ['KeyL', 'use']]);
  assert.deepEqual([SWITCH_KEY.code, SWITCH_KEY.action, SWITCH_KEY.keyboard], ['KeyQ', 'switch', 'Q']);
  const codes = [...ATTACK_KEYS.map(key => key.code), SWITCH_KEY.code, 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Escape'];
  assert.equal(new Set(codes).size, codes.length, '键位不能互相打架');
});

test('武器按获得的顺序循环切换，只有一把时按 Q 不动', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  adventure.weapons.push('bubble', 'stars');
  adventure.loadouts[0].weapons = [...adventure.weapons];
  assert.deepEqual(ownedWeapons(adventure), ['moonblade', 'bubble', 'stars']);
  assert.equal(currentWeapon(adventure), 'moonblade');
  assert.equal(switchWeapon(adventure), 'bubble');
  assert.equal(switchWeapon(adventure), 'stars');
  assert.equal(switchWeapon(adventure), 'moonblade', '循环回到第一把');
  assert.equal(switchWeapon(adventure, -1), 'stars', '往回也是循环');
  assert.deepEqual(adventure.attackBindings, ['stars', null, null]);
  const single = starterAdventure(42, { weapons: ['blade'], upgrades: [] });
  assert.equal(switchWeapon(single), null);
  assert.equal(single.attackBindings[0], 'blade');
});

test('旧档三格绑定迁移成一把当前武器，其余收进武器库，旧档照样能读', () => {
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
  assert.deepEqual(ownedWeapons(adventure), ['boomerang', 'blade', 'bubble']);
  assert.equal(adventure.magic.equipped.includes('snow'), true, '大招不丢');
  assert.deepEqual(carryToNextWorld(adventure, 2, 9).attackBindings, adventure.attackBindings);
  for (const invalid of [['bow', null, null], [null, null, null], [], ['boomerang', 'unknown', null]]) {
    writeAdventure(score, { ...loaded.state, adventure: { ...adventure, attackBindings: invalid } }, mem);
    assert.equal(readAdventure(mem), null, JSON.stringify(invalid));
  }
});

test('没有绑定字段的旧档按主武器接着走，迁移后仍是一把当前武器', () => {
  const adventure = starterAdventure(42, { weapons: ['bubble'], upgrades: [] });
  delete adventure.attackBindings;
  assert.deepEqual(attackBindings(adventure), ['bubble', null, null]);
  const migrated = migrateAdventure(structuredClone(adventure));
  assert.deepEqual(migrated.attackBindings, ['bubble', null, null]);
  assert.equal(isValidAttackBindings(migrated.attackBindings, migrated), true);
});

test('蓄满的大招按 K 就放，不用再绑到某个键', () => {
  const game = headless('room'), adventure = game.adventure;
  teachSpell(adventure, 'snow');
  const sounds = [];
  game.callbacks.onSound = sound => sounds.push(sound);
  game.setGamepadInput({ actions: new Set(['spell']), direction: 0 });
  run(game, .05);
  assert.equal(adventure.magic.active.some(effect => effect.id === 'snow'), true);
  assert.ok(sounds.includes('snow:cast'));
});

test('武器库里的武器都会算进首领血量估算，只有一把时按原血量', () => {
  const adventure = starterAdventure(42, { weapons: ['moonblade'], upgrades: [] });
  const single = weaponPressure(adventure);
  adventure.weapons.push('seed');
  adventure.loadouts[0].weapons = [...adventure.weapons];
  assert.ok(weaponPressure(adventure) >= single);
});
