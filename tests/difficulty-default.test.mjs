import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../src/game/difficulty.js';

// 2026-12-11 用户确认：取消选择角色页面的难度选择，默认就是普通难度。
test('默认普通难度，选角与出发页不再选难度', () => {
  assert.equal(DEFAULT_DIFFICULTY, 'normal');
  assert.equal(DIFFICULTIES.normal.name, '标准');
  const camp = readFileSync(new URL('../src/game/CharacterCamp.jsx', import.meta.url), 'utf8');
  assert.ok(!camp.includes('departure-difficulty'), '选角页不再有难度按钮');
  assert.ok(camp.includes('departure-preview'), '出发前有只读预览');
  assert.ok(camp.includes('INITIAL_LIVES'), '预览写明血瓶数');
  const options = readFileSync(new URL('../src/OptionsPage.jsx', import.meta.url), 'utf8');
  assert.ok(!options.includes('setPlaySettings({ difficulty'), '选项页也不改难度');
  const platform = readFileSync(new URL('../src/game/PlatformGame.jsx', import.meta.url), 'utf8');
  assert.ok(!platform.includes('getPlaySettings().difficulty'), '新局不再读难度设置');
  assert.ok(platform.includes('DEFAULT_DIFFICULTY'), '新局按默认难度出发');
});
