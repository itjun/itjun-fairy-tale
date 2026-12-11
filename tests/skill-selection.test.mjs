import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseReward, newJourney } from '../src/game/adventure.js';
import { skillOptions, selectedSkillId, selectSkill } from '../src/game/skill-selection.js';
import { SPELLS } from '../shared/combat-catalog.js';
import { headless, run } from './helpers/headless-engine.mjs';

function grant(a, type, id, rarity = 'legendary') {
  const j = newJourney();
  j.pending = { id: crypto.randomUUID(), player: 0, choices: [{ type, id, rarity }] };
  assert.ok(chooseReward(a, j, 0, a.survival));
}

// 2026-12-11 用户确认：K 是唯一的技能键，放「当前选中的技能」，游玩中可换。
test('学会的大招和本领都进技能面板，学会的第一个大招自动成为当前技能', () => {
  const game = headless('room'), adventure = game.adventure;
  grant(adventure, 'spell', 'fire', 'epic');
  grant(adventure, 'upgrade', 'petal', 'common');
  const options = skillOptions(adventure);
  assert.ok(options.some(option => option.id === 'fire' && option.kind === 'spell'), '大招进面板');
  assert.ok(options.some(option => option.id === 'petal' && option.kind === 'upgrade'), '本领进面板');
  assert.equal(selectedSkillId(adventure), 'fire');
  assert.equal(selectSkill(adventure, 'petal'), true);
  assert.equal(selectedSkillId(adventure), 'petal', '选中的技能一直有效');
  assert.equal(selectSkill(adventure, '没学会的技能'), false, '没学会的不能选');
});

test('K 放当前选中的技能：没蓄满不放并说明原因，蓄满就放出来', () => {
  const game = headless('room'), adventure = game.adventure, magic = adventure.magic;
  grant(adventure, 'spell', 'fire', 'epic');
  const messages = [];
  game.publish = message => messages.push(message);
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.equal(magic.active.length, 0, '没蓄满不放');
  assert.ok(messages.some(message => message.includes('还没蓄满')), '说清楚为什么放不出来');
  magic.charges.fire = SPELLS.fire.charge;
  magic.ready.push('fire');
  game.keys.delete('KeyK'); // 松开再按一次
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.equal(magic.active.length, 1, '蓄满后按 K 放出来');
  assert.equal(magic.active[0].id, 'fire');
});

test('选中被动本领时按 K 会说明它一直生效', () => {
  const game = headless('room'), adventure = game.adventure;
  grant(adventure, 'spell', 'fire', 'epic');
  grant(adventure, 'upgrade', 'petal', 'common');
  selectSkill(adventure, 'petal');
  const messages = [];
  game.publish = message => messages.push(message);
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .05);
  assert.equal(adventure.magic.active.length, 0, '被动本领不靠 K 放');
  assert.ok(messages.some(message => message.includes('被动')), '告诉孩子它一直生效');
});

test('按住 K 打开技能面板并暂停，短按只放技能', () => {
  const game = headless('room');
  let opened = 0;
  game.callbacks.onSkillPicker = () => { opened++; };
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .3);
  assert.equal(opened, 0, '按住不到 0.6 秒不打开');
  run(game, .5);
  assert.equal(opened, 1, '按住 0.6 秒打开面板');
  assert.equal(game.isPaused, true, '打开时暂停，选完再回');
});

test('技能已经放出去时，按住 K 不再弹面板打断；放不出来时按住就打开面板', () => {
  const game = headless('room'), adventure = game.adventure, magic = adventure.magic;
  grant(adventure, 'spell', 'fire', 'epic');
  magic.charges.fire = SPELLS.fire.charge;
  magic.ready.push('fire');
  let opened = 0;
  game.callbacks.onSkillPicker = () => { opened++; };
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .1);
  assert.equal(magic.active.length, 1, '短按就把技能放出去了');
  run(game, .8);
  assert.equal(opened, 0, '已经放出来了，继续按住也不打断战斗');
  game.keys.delete('KeyK'); // 松开
  game.keyDown({ code: 'KeyK', preventDefault() {} });
  run(game, .8);
  assert.equal(opened, 1, '这次放不出来，按住就打开选技能面板');
});

test('选中的技能随存档保留，旧档没有就按第一个大招算', () => {
  const game = headless('room'), adventure = game.adventure;
  grant(adventure, 'spell', 'fire', 'epic');
  grant(adventure, 'spell', 'snow', 'epic');
  selectSkill(adventure, 'snow');
  const restored = headless('room');
  restored.restoreState(game.exportState());
  assert.equal(selectedSkillId(restored.adventure), 'snow', '读档后还是同一个技能');
  const legacy = headless('room');
  delete legacy.adventure.magic.selected;
  legacy.adventure.magic.equipped = ['fire'];
  assert.equal(selectedSkillId(legacy.adventure), 'fire', '旧档按第一个大招算');
});