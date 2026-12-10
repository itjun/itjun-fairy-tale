import test from 'node:test';
import assert from 'node:assert/strict';
import { writeAdventure } from '../src/game/save.js';
import {
  rememberResume,
  pickResume,
  readHomeResume,
  resumeLabel,
  resumeLandmark,
} from '../src/home-resume.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

test('只有一局时继续这一局', () => {
  assert.deepEqual(pickResume([{ game: 'platform', isOver: false }], null), { game: 'platform', isOver: false });
  assert.equal(resumeLabel({ game: 'platform', isOver: false }), '继续冒险');
  assert.equal(resumeLabel({ game: 'platform', isOver: true }), '查看探险结算');
});

test('记下最近一局后，继续进那一局', () => {
  const active = [{ game: 'platform', isOver: false }];
  assert.equal(pickResume(active, 'platform').game, 'platform');
});

test('跳台存档还在时，首页接着玩跳台', () => {
  const storage = memoryStorage();
  const fixture = roomFixture('door');
  writeAdventure(fixture.run, fixture.state, storage);
  rememberResume('platform', storage);
  const resume = readHomeResume(storage);
  assert.equal(resume.game, 'platform');
  assert.equal(resumeLabel(resume), '继续冒险');
});

test('没有存档时不显示继续', () => {
  const storage = memoryStorage();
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

test('怀旧游戏移出后，地图不再有额外落点', () => {
  assert.equal(resumeLandmark({ game: 'platform', isOver: false }), null);
});
