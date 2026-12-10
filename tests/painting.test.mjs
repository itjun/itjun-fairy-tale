import test from 'node:test';
import assert from 'node:assert/strict';
import { PAINTINGS, paintingFor } from '../shared/paintings.js';
import { MONSTERS, EXPANDED_THEME_MONSTERS } from '../shared/adventure-catalog.js';
import { LEVELS, PLAYABLE_WORLDS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';
import {
  boardAt, boardSpot, collectPiece, convertSparePieces, ensurePainting, isValidPaintings,
  paintingProgress, placePiece, placedCount, sparePieces, wantedKinds,
} from '../src/game/painting.js';
import { newAdventure } from '../src/game/adventure.js';
import { albumPieces, emptyAlbum, isValidAlbum, recordAlbum } from '../src/album/album.js';

test('九个世界各有一幅画，空位要的都是这个世界会出现的小怪', () => {
  assert.equal(Object.keys(PAINTINGS).length, 9);
  for (const level of LEVELS) {
    const painting = paintingFor(level.id);
    assert.ok(painting, `${level.id} 没有画`);
    assert.ok(painting.holes.length >= 4, `${level.id} 的空位太少`);
    assert.ok(painting.source.startsWith('./slideshow/'), `${level.id} 的底稿不是原画`);
    for (const hole of painting.holes) {
      assert.ok(MONSTERS[hole.kind], `${hole.kind} 不是小怪`);
      assert.ok(EXPANDED_THEME_MONSTERS[level.id].includes(hole.kind), `${level.id} 里不会出现 ${hole.kind}`);
    }
  }
});

test('打倒小怪留下一片画片，贴对了才落位', () => {
  const adventure = newAdventure(1);
  const state = ensurePainting(adventure, 'rainbow');
  assert.ok(state);
  assert.equal(collectPiece(state, 'heart'), true);
  assert.equal(collectPiece(state, 'heart'), true);
  assert.equal(state.pieces.length, 2);
  const holes = paintingFor('rainbow').holes;
  const heart = holes.find(item => item.kind === 'heart');
  const other = holes.find(item => item.kind !== 'heart');
  assert.equal(placePiece(state, 'no-such-hole').reason, 'unknown');
  const missing = placePiece(state, other.id);
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'missing');
  assert.equal(state.pieces.length, 2, '贴错不能丢片');
  const placed = placePiece(state, heart.id);
  assert.equal(placed.ok, true);
  assert.equal(placed.isComplete, false);
  assert.equal(placedCount(state), 1);
  assert.equal(placePiece(state, heart.id).reason, 'filled');
});

test('六个空位都贴上才算补完，多余画片能换成碎片', () => {
  const adventure = newAdventure(1);
  const state = ensurePainting(adventure, 'rainbow');
  const holes = paintingFor('rainbow').holes;
  collectPiece(state, 'round');
  collectPiece(state, 'round');
  assert.equal(sparePieces(state), 1);
  assert.equal(convertSparePieces(state), 1);
  assert.equal(state.pieces.length, 1);
  for (const hole of holes) {
    collectPiece(state, hole.kind);
    const result = placePiece(state, hole.id);
    assert.equal(result.ok, true);
  }
  assert.equal(placedCount(state), holes.length);
  const progress = paintingProgress(state);
  assert.equal(progress.placed, holes.length);
  assert.equal(progress.total, holes.length);
  assert.equal(progress.carrying, 1, '多出来的那片圆圆怪还留在手里');
  assert.deepEqual(wantedKinds(state), []);
});

test('画片和进度跟着这次冒险走，旧存档没有这一块也能读', () => {
  const adventure = newAdventure(1);
  ensurePainting(adventure, 'rainbow');
  assert.ok(isValidPaintings(adventure.paintings));
  assert.ok(isValidPaintings(undefined), '旧存档没有 paintings 时按空处理');
  assert.ok(!isValidPaintings({ rainbow: { themeId: 'rainbow', pieces: ['ghost'], placed: {} } }));
  assert.ok(!isValidPaintings({ rainbow: { themeId: 'family', pieces: [], placed: {} } }));
  assert.ok(!isValidPaintings({ rainbow: { themeId: 'rainbow', pieces: [], placed: { r1: 'puff' } } }));
  assert.ok(!isValidPaintings([]));
});

test('每间房门口都有一块画板，站在台子上就能按到', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(42, stage.id);
    assert.ok(world.rooms.length >= 1, `${stage.id} 没有房间`);
    for (const room of world.rooms) {
      const board = boardSpot(world, room.id);
      assert.ok(board, `${stage.id} 第 ${room.id} 间房没有画板`);
      const platform = world.platforms[board.platformId];
      assert.ok(platform, '画板要落在平台上');
      assert.ok(Math.abs(board.x - platform.x) <= platform.width / 2, '画板要站在平台上');
      const player = { isGrounded: true, ground: platform, x: board.x, y: platform.y };
      assert.equal(boardAt(world, player)?.roomId, room.id);
      assert.equal(boardAt(world, { isGrounded: false, ground: null, x: board.x, y: platform.y }), null);
    }
  }
});

test('画板只在脚下那间房旁边才认，远处按不到', () => {
  const stage = PLAYABLE_WORLDS[0];
  const world = createRoomWorld(42, stage.id);
  const room = world.rooms[0];
  const platform = world.platforms[room.startId];
  const board = boardSpot(world, room.id);
  const far = { isGrounded: true, ground: platform, x: board.x + 6, y: platform.y };
  assert.equal(boardAt(world, far), null);
});

test('补完一幅画，画册里点亮一块', () => {
  const album = emptyAlbum();
  assert.ok(isValidAlbum(album));
  const result = recordAlbum(album, { type: 'painting', themeId: 'rainbow' });
  assert.equal(result.gained, 1);
  assert.equal(albumPieces(result.album), 1);
  const again = recordAlbum(result.album, { type: 'painting', themeId: 'rainbow' });
  assert.equal(again.gained, 0, '同一幅画只算一次');
  assert.equal(recordAlbum(album, { type: 'painting', themeId: 'nowhere' }).gained, 0);
});
