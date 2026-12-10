import test from 'node:test';
import assert from 'node:assert/strict';
import { writeAdventure } from '../src/game/save.js';
import {
  isStandaloneInProgress,
  rememberResume,
  pickResume,
  readHomeResume,
  resumeLabel,
  resumeLandmark,
} from '../src/home-resume.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';

const PINBALL_KEY = 'garden-roller-pinball-v1';

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

test('只有一局时继续这一局', () => {
  assert.deepEqual(pickResume([{ game: 'roller-pinball', isOver: false }], null), { game: 'roller-pinball', isOver: false });
  assert.equal(resumeLabel({ game: 'roller-pinball', isOver: false }), '继续弹珠城');
  assert.equal(resumeLabel({ game: 'platform', isOver: false }), '继续冒险');
  assert.equal(resumeLabel({ game: 'platform', isOver: true }), '查看探险结算');
});

test('记下最近一局后，继续进那一局', () => {
  const active = [
    { game: 'platform', isOver: false },
    { game: 'roller-pinball', isOver: false },
  ];
  assert.equal(pickResume(active, 'roller-pinball').game, 'roller-pinball');
  assert.equal(pickResume(active, 'platform').game, 'platform');
});

test('跳台存档还在时，继续弹珠城', () => {
  const storage = memoryStorage();
  const fixture = roomFixture('door');
  writeAdventure(fixture.run, fixture.state, storage);
  storage.setItem(PINBALL_KEY, JSON.stringify({ version: 1, phase: 'playing', stage: 3 }));
  assert.equal(readHomeResume(storage).game, 'roller-pinball');
  assert.equal(resumeLabel(readHomeResume(storage)), '继续弹珠城');
  assert.equal(resumeLandmark(readHomeResume(storage), storage), 'pinball');
});

test('存档坏掉时不认这一局', () => {
  const storage = memoryStorage();
  storage.setItem(PINBALL_KEY, '{');
  assert.equal(isStandaloneInProgress('roller-pinball', storage), false);
  assert.equal(readHomeResume(storage), null);
});

test('跳台结算没看时，按钮仍是查看探险结算', () => {
  const storage = memoryStorage();
  const fixture = roomFixture('over');
  writeAdventure(fixture.run, fixture.state, storage);
  const resume = readHomeResume(storage);
  assert.equal(resume.game, 'platform');
  assert.equal(resume.isOver, true);
  assert.equal(resumeLabel(resume), '查看探险结算');
});

test('滚滚弹珠城有进行中存档时，首页显示继续弹珠城并指向新地标', () => {
  const storage = memoryStorage();
  storage.setItem(PINBALL_KEY, JSON.stringify({ version: 1, phase: 'playing', stage: 3 }));
  rememberResume('roller-pinball', storage);
  const resume = readHomeResume(storage);
  assert.equal(resume.game, 'roller-pinball');
  assert.equal(resumeLabel(resume), '继续弹珠城');
  assert.equal(resumeLandmark(resume, storage), 'pinball');
});
