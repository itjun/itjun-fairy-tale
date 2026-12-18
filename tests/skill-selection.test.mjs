import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseReward, newJourney } from '../src/game/adventure.js';
import { skillOptions, selectedSkillId, selectSkill } from '../src/game/skill-selection.js';
import { HANDLED_KEYS, currentWeapon } from '../src/game/attack-bindings.js';
import { SPELLS } from '../shared/combat-catalog.js';
import { newMagic } from '../src/game/magic.js';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { headless, run } from './helpers/headless-engine.mjs';
import { placePaintedPlayer, syncPaintedCourse } from '../src/game/painted-course.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';

function grant(a, type, id, rarity = 'legendary') {
  const j = newJourney();
  j.pending = { id: crypto.randomUUID(), player: 0, choices: [{ type, id, rarity }] };
  assert.ok(chooseReward(a, j, 0, a.survival));
}

// 2026-12-11：选技能面板只列主动技能；被动本领在本领一览里看。
test('学会的主动技能进面板，被动本领不进；第一个主动技自动成为当前技能', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'fire', 'epic');
  grant(adventure, 'upgrade', 'petal', 'common');
  const options = skillOptions(adventure);
  assert.ok(options.some(option => option.id === 'fire' && option.kind === 'active'), '充能大招进面板');
  assert.equal(options.some(option => option.id === 'petal'), false, '被动本领不进面板');
  assert.equal(selectedSkillId(adventure), 'fire');
  grant(adventure, 'spell', 'flame', 'epic');
  assert.equal(selectSkill(adventure, 'flame'), true);
  assert.equal(selectedSkillId(adventure), 'flame', '选中的主动技一直有效');
  assert.equal(selectSkill(adventure, 'petal'), false, '被动不能选成 K 键技能');
  assert.equal(selectSkill(adventure, '没学会的技能'), false, '没学会的不能选');
});

test('K 放当前选中的技能：没蓄满不放并说明原因，蓄满就放出来', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'fire', 'epic');
  adventure.magic.selected = 'fire';
  const messages = [];
  game.publish = message => messages.push(message);
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.equal(adventure.magic.active.length, 0, '没蓄满不放');
  assert.ok(messages.some(message => message.includes('还没蓄满')), '说清楚为什么放不出来');
  adventure.magic.charges.fire = SPELLS.fire.charge;
  adventure.magic.ready.push('fire');
  game.keys.delete('KeyK'); // 松开再按一次
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.equal(adventure.magic.active.length, 1, '蓄满后按 K 放出来');
  assert.equal(adventure.magic.active[0].id, 'fire');
});

test('冷却型主动技按 K 放一波，冷却中会说明', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'flame', 'epic');
  adventure.magic.selected = 'flame';
  adventure.magic.cooldowns.flame = 0;
  const sounds = [];
  game.callbacks.onSound = sound => sounds.push(sound);
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.ok(sounds.some(sound => sound.startsWith('flame:')), '喷火出手');
  assert.ok(adventure.magic.cooldowns.flame > 0, '进入冷却');
  // 等短 gap 走完；五团火还在飞时先清掉弹道，只测冷却提示。
  game.keys.delete('KeyK');
  run(game, .5);
  game.waves.length = 0;
  game.players[0].weaponWaves = [];
  const messages = [];
  game.publish = message => messages.push(message);
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.ok(messages.some(message => message.includes('冷却')), '冷却中说清楚');
});

test('键盘只有约定的 15 个键，不多接一个字母键', () => {
  const expected = [
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'KeyA', 'KeyD', 'KeyW', 'KeyS',
    'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'Escape', 'KeyP',
  ];
  assert.deepEqual([...HANDLED_KEYS].sort(), [...expected].sort(), '键盘键位就是约定的这一份');
  assert.equal(HANDLED_KEYS.length, 15, '一共 15 个键');
  const letterKeys = HANDLED_KEYS.filter(code => /^Key[A-Z]$/.test(code));
  assert.deepEqual(
    letterKeys.sort(),
    ['KeyA', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyP', 'KeyQ', 'KeyS', 'KeyW'].sort(),
    '只接约定的字母键，不再有别的专用键',
  );
});

test('清单之外的键按了没有任何反应：不开面板、不换武器、不扣血', () => {
  const game = headless('room');
  let opened = 0;
  game.callbacks.onSkillPicker = () => { opened++; };
  const before = currentWeapon(game.adventure);
  const unbound = 'Key' + 'Z';
  assert.ok(!HANDLED_KEYS.includes(unbound), '这个键本来就不在清单里');
  game.keyDown({ code: unbound, preventDefault() {} });
  run(game, .2);
  assert.equal(opened, 0, '按它不打开面板');
  assert.equal(game.isPaused, false, '游戏照常继续');
  assert.equal(currentWeapon(game.adventure), before, '不换武器');
  assert.equal(game.survival.hp, 100, '不造成伤害');
  assert.equal(game.openSkillPicker(), true, '面板仍能从按钮打开');
  assert.equal(opened, 1);
});

test('按住 K 不会打开面板（6 岁的孩子按不住长按），只有按钮入口才打开', () => {
  const game = headless('room');
  let opened = 0;
  game.callbacks.onSkillPicker = () => { opened++; };
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, 1.2);
  assert.equal(opened, 0, '按住 K 不弹面板');
  assert.equal(game.isPaused, false, '游戏照常继续');
  assert.equal(game.openSkillPicker(), true, '按钮入口能打开面板');
  assert.equal(opened, 1);
  assert.equal(game.isPaused, true, '打开时暂停，选完再回');
});

test('六张跳台图里旧按键和面板入口都不能改招式', () => {
  const game = headless('room');
  game.world.course = {};
  const before = structuredClone(game.adventure);
  for (const code of ['KeyQ', 'KeyK', 'KeyL']) game.keyDown({ code, preventDefault() {} });
  for (const action of ['spell','switch','use']) game.setTouch(action, true);
  game.setGamepadInput({ actions: new Set(['interact','next','previous','back','spell']) });
  assert.equal(game.openSkillPicker(), false);
  assert.equal(game.switchWeapon(), false);
  assert.equal(game.selectSkill('stars'), false);
  assert.deepEqual(game.adventure, before);
  assert.equal(game.isPaused, false);
  assert.equal(game.isInteracting || false, false);
  assert.deepEqual([...game.keys], ['KeyL']);
  assert.deepEqual([...game.touch], ['use']);
  assert.deepEqual([...game.gamepad], ['use']);
  assert.equal(game.hasControl('use'), true);
  assert.equal(game.gamepad.has('previous') || game.gamepad.has('lb') || game.touch.has('spell') || game.touch.has('switch'), false);

  const plain = headless('room');
  const weapon = currentWeapon(plain.adventure);
  plain.keyDown({ code: 'KeyL', preventDefault() {} });
  assert.equal(plain.isInteracting, true);
  plain.isInteracting = false;
  plain.setTouch('use', true);
  assert.equal(plain.isInteracting, true);
  assert.equal(plain.touch.has('use'), false);
  plain.setGamepadInput({ actions: new Set(['previous']) });
  assert.notEqual(currentWeapon(plain.adventure), weapon);
  assert.equal(plain.gamepad.has('previous'), true);
  assert.equal(plain.gamepad.has('use'), false);
});

function step(game, frames = 1) {
  while (frames--) {
    game.elapsed += 1 / 120;
    game.tick();
  }
}

test('洞穴里 L、触摸和手柄都可钻沙，按着不会重复触发或换武器', () => {
  const inputs = [
    {
      name: '键盘 L',
      hold(game) { game.keyDown({ code: 'KeyL', preventDefault() {} }); },
      release(game) { game.keys.delete('KeyL'); },
    },
    {
      name: '触摸钻沙',
      hold(game) { game.setTouch('use', true); },
      release(game) { game.setTouch('use', false); },
    },
    {
      name: '手柄 LB',
      hold(game) { game.setGamepadInput({ actions: new Set(['previous']) }); },
      release(game) { game.setGamepadInput({ actions: new Set() }); },
    },
  ];
  for (const input of inputs) {
    const game = headless('room', 'course-cave');
    const player = game.players[0];
    const weapon = currentWeapon(game.adventure);
    const stand = () => {
      const [u, v] = PAINTED_ROUTES.cave[2][0][2];
      placePaintedPlayer(player, { scene: 3, u, v });
      player.painted.portal = 0;
      syncPaintedCourse(game.world, player);
    };
    stand();
    input.hold(game);
    assert.equal(game.isInteracting || false, false, input.name);
    assert.equal(game.keys.has('KeyL') || game.hasControl('use'), true, input.name);
    assert.equal(game.gamepad.has('lb'), false, input.name);
    step(game, 3);
    assert.ok(player.painted.sand, input.name);
    assert.equal(currentWeapon(game.adventure), weapon, input.name);
    game.keyDown({ code: 'Space', preventDefault() {} });
    step(game);
    game.keys.delete('Space');
    assert.ok(!player.painted.sand && !player.painted.grounded, input.name);
    step(game, 180);
    assert.ok(player.painted.grounded && !player.painted.sand, input.name);
    input.release(game);
    step(game, 2);
    input.hold(game);
    step(game, 4);
    assert.ok(player.painted.sand, input.name);
    game.pause(true);
    stand();
    game.pause(false);
    assert.equal(game.isPaused, false, input.name);
    assert.equal(game.keys.has('KeyL') || game.touch.has('use') || game.gamepad.has('use'), false, `${input.name} 暂停没清掉按住`);
    input.hold(game);
    step(game, 4);
    assert.ok(player.painted.sand, input.name);
    assert.equal(currentWeapon(game.adventure), weapon, input.name);
    assert.equal(game.isInteracting || false, false, input.name);
  }
});

test('选角、游玩和暂停都不再显示搭配和技能菜单', () => {
  for (const name of ['CharacterCamp','PlatformGame','PauseBook','RoomHud']) {
    const source = readFileSync(new URL('../src/game/' + name + '.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /StarterPicker|SkillPicker|WeaponPicker|RunOverview|换武器|选技能|本领一览/);
  }
});

test('旧版存档能解析多个主动技的切换', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'stars', 'epic');
  grant(adventure, 'spell', 'flame', 'epic');
  assert.equal(selectedSkillId(adventure), 'stars');
  assert.equal(selectSkill(adventure, 'flame'), true);
  assert.equal(selectedSkillId(adventure), 'flame');
  assert.equal(selectSkill(adventure, 'stars'), true);
  assert.equal(selectedSkillId(adventure), 'stars');
});

test('选中的技能随存档保留，旧档没有就按第一个大招算', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'snow', 'epic');
  grant(adventure, 'spell', 'fire', 'epic');
  selectSkill(adventure, 'fire');
  const f = roomFixture('room'), mem = storage();
  f.state.adventure = adventure;
  writeAdventure(f.run, f.state, mem);
  const loaded = readAdventure(mem);
  assert.ok(loaded);
  assert.equal(loaded.state.adventure.magic.selected, 'fire');
});

function storage() {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
}
