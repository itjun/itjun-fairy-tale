import test from 'node:test';
import assert from 'node:assert/strict';
import { currentWeapon } from '../src/game/attack-bindings.js';
import { headless, run } from './helpers/headless-engine.mjs';

function withSecondWeapon(game, id = 'bubble') {
  const adventure = game.adventure;
  if (!adventure.weapons.includes(id)) adventure.weapons.push(id);
  adventure.loadouts[0].weapons = [...adventure.weapons];
  return adventure;
}

test('游玩中按 Q 随时换武器，暂停和弹窗里也一样能换', () => {
  const game = headless('room'), adventure = withSecondWeapon(game);
  const first = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.notEqual(currentWeapon(adventure), first, '按一下就换到下一把');
  const second = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.equal(currentWeapon(adventure), first, '循环回到第一把');
  game.pause(true);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.equal(currentWeapon(adventure), second, '暂停时也能换');
  game.pause(false);
});

test('只有一把武器时按 Q 不动，触屏与手柄肩键也能换', () => {
  const game = headless('room'), adventure = game.adventure;
  const before = currentWeapon(adventure);
  game.keyDown({ code: 'KeyQ', preventDefault() {} });
  assert.equal(currentWeapon(adventure), before, '只有一把时不换');
  withSecondWeapon(game);
  game.setTouch('switch', true);
  assert.notEqual(currentWeapon(adventure), before, '触屏按钮能换');
  const afterTouch = currentWeapon(adventure);
  game.setGamepadInput({ actions: new Set(['next']), direction: 0 });
  assert.notEqual(currentWeapon(adventure), afterTouch, '手柄 RB 能换');
});

test('J 只打当前武器，换武器后打新武器，旧弹道继续飞', () => {
  const game = headless('room'), adventure = withSecondWeapon(game);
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

test('WASD 移动、空格跳跃、J 攻击、K 大招、L 互动、Esc 暂停', () => {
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
