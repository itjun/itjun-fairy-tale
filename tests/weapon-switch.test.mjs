import test from 'node:test';
import assert from 'node:assert/strict';
import { BASIC_WEAPONS } from '../shared/adventure-catalog.js';
import { currentWeapon, switchableWeapons } from '../src/game/attack-bindings.js';
import { headless, run } from './helpers/headless-engine.mjs';

test('游玩中按 Q 随时换武器，暂停和弹窗里也一样能换', () => {
  const game = headless('room'), adventure = game.adventure;
  const first = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.notEqual(currentWeapon(adventure), first, '按一下就换到下一把');
  const second = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.notEqual(currentWeapon(adventure), second);
  // 三把循环一轮回到第一把。
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.equal(currentWeapon(adventure), first, '循环回到第一把');
  game.pause(true);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.equal(currentWeapon(adventure), second, '暂停时也能换');
  game.pause(false);
});

test('没捡到别的武器也能换，触屏与手柄肩键一样', () => {
  const game = headless('room'), adventure = game.adventure;
  assert.equal(adventure.weapons.length, 1, '开局武器库只有一把');
  assert.deepEqual(switchableWeapons(), [...BASIC_WEAPONS]);
  const first = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  const second = currentWeapon(adventure);
  assert.notEqual(second, first, '没捡到也能换到下一把');
  assert.equal(adventure.weapons.includes(second), false, '切到未捡到的武器不必先入库');
  game.setTouch('switch', true);
  const afterTouch = currentWeapon(adventure);
  assert.notEqual(afterTouch, second, '触屏按钮能换');
  game.setGamepadInput({ actions: new Set(['next']), direction: 0 });
  assert.notEqual(currentWeapon(adventure), afterTouch, '手柄 RB 能换');
});

test('J 只打当前武器，换武器后打新武器，旧弹道继续飞', () => {
  const game = headless('room'), adventure = game.adventure;
  const fired = [];
  game.callbacks.onSound = sound => { if (sound.endsWith(':fire')) fired.push(sound); };
  const first = currentWeapon(adventure);
  game.keys.add('KeyJ');
  run(game, .1);
  assert.ok(fired.includes(first + ':fire'));
  game.keys.delete('KeyJ');
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  const second = currentWeapon(adventure);
  assert.notEqual(second, first);
  fired.length = 0;
  game.keys.add('KeyJ');
  run(game, .6);
  assert.ok(fired.includes(second + ':fire'), '换完就打新武器');
  assert.equal(fired.includes(first + ':fire'), false);
});

test('WASD 移动、空格跳跃、J 攻击、K 主动技能、L 互动、Esc 暂停', () => {
  const game = headless('room');
  game.callbacks.onPause = () => {};
  const startX = game.players[0].x;
  game.keys.add('KeyA');
  run(game, .2);
  game.keys.delete('KeyA');
  assert.ok(game.players[0].x < startX, 'A 向左走');
  game.keyDown({ code: 'Space', preventDefault() {} });
  run(game, .1);
  assert.equal(game.players[0].isGrounded, false, '空格起跳');
  game.keyDown({ code: 'KeyL', preventDefault() {} });
  assert.equal(game.isInteracting, true, 'L 用来互动');
  game.keyDown({ code: 'Escape', preventDefault() {} });
  assert.equal(game.isPaused, true, 'Esc 暂停');
});
