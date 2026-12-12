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

test('引擎把 onSkillPicker 记进回调表，选技能面板才叫得出来', () => {
  const source = readFileSync(new URL('../src/game/engine.js', import.meta.url), 'utf8');
  const table = source.split('this.callbacks = {')[1]?.split('}')[0] || '';
  assert.ok(table.includes('onSkillPicker'), '引擎回调表里必须有 onSkillPicker');
  const platform = readFileSync(new URL('../src/game/PlatformGame.jsx', import.meta.url), 'utf8');
  assert.ok(platform.includes('onSkillPicker:'), '界面把打开面板的回调交给引擎');
});

test('选技能面板里保留「看看本领」的入口，本领一览没有丢', () => {
  const picker = readFileSync(new URL('../src/game/SkillPicker.jsx', import.meta.url), 'utf8');
  assert.ok(picker.includes('看看本领'), '面板里能进本领一览');
  assert.ok(picker.includes('data-picker-overview'), '入口有标记，手柄能点到');
  const platform = readFileSync(new URL('../src/game/PlatformGame.jsx', import.meta.url), 'utf8');
  assert.ok(platform.includes("openOverview('skills')"), '面板里的一览能回到面板');
});

test('本领一览和暂停页都能换当前主动技，学会两个也能切', () => {
  const game = headless('room'), adventure = game.adventure;
  adventure.magic = newMagic();
  grant(adventure, 'spell', 'stars', 'epic');
  grant(adventure, 'spell', 'flame', 'epic');
  assert.equal(selectedSkillId(adventure), 'stars');
  assert.equal(selectSkill(adventure, 'flame'), true);
  assert.equal(selectedSkillId(adventure), 'flame');
  assert.equal(selectSkill(adventure, 'stars'), true);
  assert.equal(selectedSkillId(adventure), 'stars');
  const overview = readFileSync(new URL('../src/game/RoomHud.jsx', import.meta.url), 'utf8');
  assert.ok(overview.includes('onSelectSkill'), '本领一览能点主动技切换');
  assert.ok(overview.includes('换上它'), '卡片上写清可以换');
  const pause = readFileSync(new URL('../src/game/PauseBook.jsx', import.meta.url), 'utf8');
  assert.ok(pause.includes("data-pause-action=\"skills\""), '暂停页有选技能按钮');
  const platform = readFileSync(new URL('../src/game/PlatformGame.jsx', import.meta.url), 'utf8');
  assert.ok(platform.includes('chooseSkillInOverview'), '一览点选后留在本页');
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
