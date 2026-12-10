import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_WORLDS, findStage } from '../shared/levels.js';
import { ATLAS_LANDMARKS, ADVENTURE_WORLDS, findLandmark, isLastAdventureWorld, nextAdventureWorld } from '../shared/world-atlas.js';

test('世界地图包含 9 个地标，全部是跳台世界', () => {
  assert.equal(ATLAS_LANDMARKS.length, 9);
  const ids = ATLAS_LANDMARKS.map(item => item.id);
  assert.equal(new Set(ids).size, 9);

  const snow = findLandmark('snow');
  assert.equal(snow.game, 'platform');
  assert.equal(snow.name, '雪人乐园');
  assert.equal(snow.region, '北方雪山');
  assert.ok(snow.stage && snow.stage.themeId === 'snow');

  const beach = findLandmark('beach');
  assert.equal(beach.game, 'platform');
  assert.equal(beach.name, '贝壳海边');
  assert.equal(beach.region, '东海海岸');
  assert.ok(beach.stage && beach.stage.themeId === 'beach');

  const platforms = ATLAS_LANDMARKS.filter(item => item.game === 'platform');
  assert.equal(platforms.length, 9);
  assert.ok(!ATLAS_LANDMARKS.some(item => item.game !== 'platform'), '怀旧游戏与弹珠城都已移出地图');
  assert.ok(platforms.every(item => item.stage && item.stage.themeId === item.id));
});

test('怀旧游戏移出后，跳台主线恢复成九个世界', () => {
  assert.equal(ADVENTURE_WORLDS.length, 9);
  assert.ok(!ADVENTURE_WORLDS.some(world => world.themeId === 'snow' || world.themeId === 'beach') === false);

  const byTheme = theme => PLAYABLE_WORLDS.find(world => world.themeId === theme);
  const rainbow = byTheme('rainbow'), family = byTheme('family'), sweet = byTheme('sweet');
  const beach = byTheme('beach'), meadow = byTheme('meadow'), snow = byTheme('snow');
  const forest = byTheme('forest'), cartoon = byTheme('cartoon'), desert = byTheme('desert');

  assert.equal(nextAdventureWorld(rainbow).id, family.id);
  assert.equal(nextAdventureWorld(sweet).id, beach.id, '甜甜城堡通关后进入贝壳海边');
  assert.equal(nextAdventureWorld(beach).id, meadow.id);
  assert.equal(nextAdventureWorld(meadow).id, snow.id, '风车草地通关后进入雪人乐园');
  assert.equal(nextAdventureWorld(snow).id, forest.id);
  assert.equal(nextAdventureWorld(cartoon).id, desert.id);

  assert.equal(isLastAdventureWorld(desert), true, '沙漠绿洲仍是跳台最后一关');
  assert.equal(nextAdventureWorld(desert).id, rainbow.id, '沙漠绿洲通关后回到彩虹花园开始下一轮');

  // 旧的雪山与贝壳海边跳台存档仍能解析，通关后自然推进到下一个世界。
  const legacySnow = findStage('snow-expedition-terraces');
  assert.ok(legacySnow);
  assert.equal(nextAdventureWorld(legacySnow).id, forest.id);

  const legacyBeach = findStage('beach-tide-lights-terraces');
  assert.ok(legacyBeach);
  assert.equal(nextAdventureWorld(legacyBeach).id, meadow.id);
});
