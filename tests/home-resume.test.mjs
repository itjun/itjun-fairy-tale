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

const ISLAND_KEY = 'garden-adventure-island-v1';
const FLIGHT_KEY = 'garden-gun-nac-flight-v1';
const SNOW_KEY = 'garden-snow-sisters-v1';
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
  assert.deepEqual(pickResume([{ game: 'gun-nac', isOver: false }], null), { game: 'gun-nac', isOver: false });
  assert.equal(resumeLabel({ game: 'gun-nac', isOver: false }), '继续飞行');
  assert.equal(resumeLabel({ game: 'adventure-island', isOver: false }), '继续冒险岛');
  assert.equal(resumeLabel({ game: 'snow-sisters', isOver: false }), '继续高塔');
  assert.equal(resumeLabel({ game: 'roller-pinball', isOver: false }), '继续弹珠城');
  assert.equal(resumeLabel({ game: 'platform', isOver: true }), '查看探险结算');
});

test('记下最近一局后，继续进那一局', () => {
  const active = [
    { game: 'platform', isOver: false },
    { game: 'adventure-island', isOver: false },
    { game: 'gun-nac', isOver: false },
  ];
  assert.equal(pickResume(active, 'gun-nac').game, 'gun-nac');
  assert.equal(pickResume(active, 'platform').game, 'platform');
  assert.equal(pickResume(active, 'adventure-island').game, 'adventure-island');
});

test('还没记下时，不因为跳台存档还在就跳过唯一的怀旧游戏', () => {
  const active = [
    { game: 'platform', isOver: false },
    { game: 'adventure-island', isOver: false },
  ];
  assert.equal(pickResume(active, null).game, 'adventure-island');
  assert.equal(pickResume(active, 'snow-sisters').game, 'choose');
});

test('冒险岛和空军基地都有存档、又分不清时，先打开地图并落在冒险岛', () => {
  const storage = memoryStorage();
  storage.setItem(ISLAND_KEY, JSON.stringify({ phase: 'play' }));
  storage.setItem(FLIGHT_KEY, JSON.stringify({ version: 2, phase: 'shop' }));
  const resume = readHomeResume(storage);
  assert.equal(resume.game, 'choose');
  assert.equal(resumeLabel(resume), '继续冒险');
  assert.equal(resumeLandmark(resume, storage), 'beach');
});

test('跳台存档还在时，继续冒险岛或空军基地', () => {
  const storage = memoryStorage();
  const fixture = roomFixture('door');
  writeAdventure(fixture.run, fixture.state, storage);
  storage.setItem(ISLAND_KEY, JSON.stringify({ phase: 'play' }));
  assert.equal(readHomeResume(storage).game, 'adventure-island');
  assert.equal(resumeLabel(readHomeResume(storage)), '继续冒险岛');

  rememberResume('gun-nac', storage);
  storage.setItem(FLIGHT_KEY, JSON.stringify({ version: 2, phase: 'flight' }));
  assert.equal(readHomeResume(storage).game, 'gun-nac');
  assert.equal(resumeLandmark(readHomeResume(storage), storage), 'airbase');

  storage.setItem(FLIGHT_KEY, JSON.stringify({ version: 2, phase: 'ending' }));
  rememberResume('platform', storage);
  assert.equal(readHomeResume(storage).game, 'platform');
  assert.equal(resumeLabel(readHomeResume(storage)), '继续冒险');
});

test('打完的结局不算可继续，只剩高塔时继续高塔', () => {
  const storage = memoryStorage();
  storage.setItem(ISLAND_KEY, JSON.stringify({ version: 2, phase: 'ending' }));
  storage.setItem(SNOW_KEY, JSON.stringify({ phase: 'play' }));
  storage.setItem(FLIGHT_KEY, JSON.stringify({ version: 1, phase: 'flight' }));
  assert.equal(isStandaloneInProgress('gun-nac', storage), false, '九区旧存档不算可继续');
  storage.setItem(FLIGHT_KEY, '{');
  const resume = readHomeResume(storage);
  assert.equal(resume.game, 'snow-sisters');
  assert.equal(resumeLabel(resume), '继续高塔');
  assert.equal(resumeLandmark(resume, storage), 'snow');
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
