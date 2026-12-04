import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS, findStage } from '../shared/levels.js';
import { ATLAS_LANDMARKS, ADVENTURE_WORLDS, findLandmark, isLastAdventureWorld, nextAdventureWorld } from '../shared/world-atlas.js';

test('世界地图包含 11 个地标：7 处跳台、北方雪山小雪人姐妹、东海海岛冒险岛、空军基地中国战机、滚滚弹珠城', () => {
  assert.equal(ATLAS_LANDMARKS.length, 11);
  const ids = ATLAS_LANDMARKS.map(item => item.id);
  assert.equal(new Set(ids).size, 11);

  const snow = findLandmark('snow');
  assert.equal(snow.game, 'snow-sisters');
  assert.equal(snow.name, '小雪人姐妹');
  assert.equal(snow.region, '北方雪山');
  assert.equal(snow.stage, null);

  const beach = findLandmark('beach');
  assert.equal(beach.game, 'adventure-island');
  assert.equal(beach.name, '冒险岛');
  assert.equal(beach.region, '东海海岛');
  assert.equal(beach.stage, null);

  const airbase = findLandmark('airbase');
  assert.equal(airbase.game, 'gun-nac');
  assert.equal(airbase.name, '空军基地');
  assert.equal(airbase.region, '中国战机');
  assert.equal(airbase.stage, null);
  assert.ok(airbase.art.endsWith('atlas-airbase.webp'));

  const pinball = findLandmark('pinball');
  assert.equal(pinball.game, 'roller-pinball');
  assert.equal(pinball.name, '滚滚弹珠城');
  assert.equal(pinball.region, '弹珠乐园');
  assert.equal(pinball.stage, null);
  assert.ok(pinball.art.endsWith('atlas-pinball.webp'));

  const platforms = ATLAS_LANDMARKS.filter(item => item.game === 'platform');
  assert.equal(platforms.length, 7);
  assert.ok(!platforms.some(item => item.id === 'snow' || item.id === 'beach'));
  assert.ok(platforms.every(item => item.stage && item.stage.themeId === item.id));
});

test('跳台冒险推进自动跳过已替换为怀旧游戏的东海与雪山，并兼容历史存档', () => {
  assert.equal(ADVENTURE_WORLDS.length, 7);
  assert.ok(!ADVENTURE_WORLDS.some(world => world.themeId === 'snow' || world.themeId === 'beach'));

  const sweet = PLAYABLE_WORLDS.find(world => world.themeId === 'sweet');
  const meadow = PLAYABLE_WORLDS.find(world => world.themeId === 'meadow');
  const forest = PLAYABLE_WORLDS.find(world => world.themeId === 'forest');
  const desert = PLAYABLE_WORLDS.find(world => world.themeId === 'desert');
  const rainbow = PLAYABLE_WORLDS.find(world => world.themeId === 'rainbow');

  assert.equal(nextAdventureWorld(sweet).id, meadow.id, '甜甜城堡通关后跳过东海直达风车草地');
  assert.equal(nextAdventureWorld(meadow).id, forest.id, '风车草地通关后跳过雪山直达蘑菇森林');
  assert.equal(isLastAdventureWorld(meadow), false);

  assert.equal(isLastAdventureWorld(desert), true, '沙漠绿洲仍是跳台最后一关');
  assert.equal(nextAdventureWorld(desert).id, rainbow.id, '沙漠绿洲通关后回到彩虹花园开始下一轮');

  // 兼容历史雪山与贝壳海边跳台存档：findStage 仍可解析，且通关后自然推进到下一个跳台世界。
  const legacySnow = findStage('snow-expedition-terraces');
  assert.ok(legacySnow);
  assert.equal(nextAdventureWorld(legacySnow).id, forest.id);

  const legacyBeach = findStage('beach-tide-lights-terraces');
  assert.ok(legacyBeach);
  assert.equal(nextAdventureWorld(legacyBeach).id, meadow.id);
});
