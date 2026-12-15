import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_ACTS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';
import { GardenEngine } from '../src/game/engine.js';
import { newJourney } from '../src/game/adventure.js';
import { openRoomReward } from '../src/game/room-rewards.js';
import { starterAdventure, recommendedStarter } from '../src/game/starter-build.js';
import { newSurvival } from '../src/game/characters.js';
import { resourcesFor } from '../src/game/expedition.js';
import { createPlayer } from '../src/game/physics.js';
import { newRoomState, isValidRoomState, isRoomCleared } from '../src/game/rooms.js';

// 不起画面，只拿引擎里管房间的那几段来跑。
function engine({ seed = 42, act = WORLD_ACTS[0], difficulty = 'normal', locked } = {}) {
  const world = createRoomWorld(seed, act), log = { sounds: [], messages: [], album: [], rewards: 0, pauses: 0 };
  const game = Object.assign(Object.create(GardenEngine.prototype), {
    world, platforms: world.platforms, players: [createPlayer(world.start)], roomState: newRoomState(world), adventure: starterAdventure(seed, recommendedStarter('sister')),
    journey: newJourney(), survival: newSurvival('sister'), levelKey: `${act.id}:${seed}`, elapsed: 5, rewardAt: 0, isPaused: false, isInteracting: false, waves: [{}], enemyShots: [{}],
    camera: { right: 16 }, cameraX: 0, cameraY: 0, skillEffects: { burst() {} },
    callbacks: { onSound: name => log.sounds.push(name), onAlbum: event => log.album.push(event), onReward: () => log.rewards++, onLifeChange() {} },
    publish(message) { if (message) log.messages.push(message); }, pause() { this.isPaused = true; log.pauses++; }, snapshot() { return {}; },
  });
  game.applyRoomRules(difficulty, locked);
  return { game, world, log, player: game.players[0] };
}
const step = game => game.stepRooms(game.players[0], {});
const stand = (game, platform, x = platform.x) => Object.assign(game.players[0], createPlayer(platform, x - platform.x));
function clearIntro(game, world) {
  stand(game, world.platforms[world.rooms[0].exitId]); step(game);
  game.elapsed += 1; step(game);
}

test('新冒险记下难度和画册里还锁着的东西', () => {
  const { game } = engine({ difficulty: 'hard', locked: ['weapon:seed'] });
  assert.deepEqual([game.adventure.ruleset, game.adventure.difficulty, game.adventure.locked], [9, 'hard', ['weapon:seed']]);
  assert.equal(game.difficulty.isExtraWave, true);
  game.applyRoomRules('easy');
  assert.equal(game.adventure.difficulty, 'hard', '难度出发后不再变');
  const easy = engine({ difficulty: 'easy' });
  assert.equal(easy.world.warningBonus, 0.6);
  assert.equal(easy.world.enemies.filter(enemy => !enemy.isBoss).every(enemy => Math.abs(enemy.period - enemy.basePeriod * 1.15) < 1e-9), true);
  easy.game.applyRoomRules();
  assert.equal(easy.world.enemies.filter(enemy => !enemy.isBoss).every(enemy => Math.abs(enemy.period - enemy.basePeriod * 1.15) < 1e-9), true, '读档再套一次不会越放越慢');
});

test('清完开场房不弹选卡；一镜到底走到下一段出口才接上', () => {
  const { game, world, log } = engine();
  assert.equal(world.continuous, true);
  assert.equal(world.doors.length, 0);
  step(game);
  assert.equal(game.journey.pending, null);
  stand(game, world.platforms[world.rooms[0].exitId]); step(game);
  // 同一帧清关并接进下一段，所以当前房是 1，开场房记在 cleared 里。
  assert.ok(isRoomCleared(game.roomState, 0));
  assert.equal(game.roomState.roomId, 1, '站在出口上接进下一段');
  assert.deepEqual(log.album, [{ type: 'stars', count: 3 }]);
  game.elapsed += 1; step(game);
  assert.equal(game.journey.pending, null, '开场房不给选卡');
  assert.deepEqual([log.pauses, log.rewards], [0, 0]);
});

test('一镜到底：镜头跟整张地图，接到下一段时清旧子弹', () => {
  const { game, world, player } = engine();
  clearIntro(game, world);
  assert.equal(game.roomState.roomId, 1);
  const room = world.rooms[1], start = world.platforms[room.startId];
  assert.equal(player.ground, start);
  assert.equal(game.checkpointId, start.id);
  assert.ok(Array.isArray(game.waves));
  assert.ok(Array.isArray(game.enemyShots));
  player.x = (world.minX + world.maxX) / 2;
  const target = game.cameraTarget();
  assert.ok(target.x >= world.minX - 1 && target.x <= world.maxX + 1, `镜头 ${target.x} 出了地图`);
  const view = game.roomSnapshot();
  assert.equal(view.roomId, room.id);
  assert.equal(view.prompt, '');
  assert.equal(view.doors.length, 0);
  assert.equal(isValidRoomState(structuredClone(game.roomState), world), true);
});

test('通关奖励只在首领房；途中房间不挂选卡门牌', () => {
  const { world } = engine();
  for (const room of world.rooms) {
    if (room.kind === 'boss') continue;
    assert.equal(room.reward, null, room.kind);
  }
  assert.ok(world.rooms.some(room => room.kind === 'boss'));
});

test('一镜到底没有小店购买流程', () => {
  for (const act of WORLD_ACTS) {
    const { world } = engine({ act });
    assert.equal(world.doors.length, 0, act.id);
    assert.equal(world.continuous, true, act.id);
  }
});

test('选奖励时用重抽券换一批，重复点不多扣', () => {
  const { game } = engine();
  openRoomReward(game.adventure, game.journey, game.survival, 'room:test', 'door-upgrade', 'power');
  game.isPaused = true;
  const id = game.journey.pending.id, before = structuredClone(game.journey.pending.choices);
  assert.equal(game.rerollPending(id), false, '没有券');
  resourcesFor(game.adventure).rerolls = 1;
  assert.equal(game.rerollPending('别的奖励'), false);
  assert.equal(game.rerollPending(id), true);
  assert.notDeepEqual(game.journey.pending.choices, before);
  assert.equal(game.rerollPending(id), false);
  assert.equal(resourcesFor(game.adventure).rerolls, 0);
});
