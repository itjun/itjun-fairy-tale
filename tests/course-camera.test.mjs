import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, Vector3 } from 'three';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { CHARACTERS } from '../src/game/characters.js';
import { COURSE_PLAYER_SCALE } from '../src/game/course-play.js';
import { BOARD_H, BOARD_UNIT, PAINT_ZOOM, paintedContains, placeBody } from '../shared/courses/painted-ground.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { COURSE_BODY_MID, COURSE_HOP_FOLLOW } from '../src/game/engine.js';
import { paintWorld, placePaintedPlayer } from '../src/game/painted-course.js';
import { headless, run } from './helpers/headless-engine.mjs';

const sizes = [
  [1920, 1080], [1710, 1073], [1280, 800], [1280, 720], [1280, 540],
  [1100, 900], [772, 956], [720, 900], [768, 1024], [390, 844], [390, 740],
  [844, 390], [568, 320],
];

function setup(stage) {
  const game = headless('room', stage.id);
  // 起点的限位单独在 course-painted-start 验收。第二幅起仍要每帧居中。
  const [u, v] = PAINTED_ROUTES[stage.courseWorld][1][0][1] || PAINTED_ROUTES[stage.courseWorld][1][0][0];
  placePaintedPlayer(game.players[0], { scene: 2, u, v });
  game.camera = new OrthographicCamera();
  game.renderer = { setSize() {} };
  game.host = { clientWidth: 1280, clientHeight: 720 };
  game.resize();
  return game;
}

function look(game) {
  game.updateCamera(1 / 60);
  game.camera.updateMatrixWorld();
  const player = game.players[0];
  const body = player.painted;
  const halfH = (BOARD_H / PAINT_ZOOM) / 2 / BOARD_UNIT;
  const halfW = halfH * (game.host.clientWidth / game.host.clientHeight);
  const hop = Math.max(0, body.hop || 0);
  const size = CHARACTERS[player.character].height * COURSE_PLAYER_SCALE;
  const x = player.x;
  const y = player.y - hop + size * COURSE_BODY_MID + hop * COURSE_HOP_FOLLOW;
  assert.ok(Math.abs(game.camera.top - halfH) < 1e-6, '缩放被单张图缩小了');
  assert.ok(Math.abs(game.camera.right - halfW) < 1e-6);
  assert.ok(Math.abs(game.camera.left + halfW) < 1e-6);
  assert.ok(Math.abs(game.camera.bottom + halfH) < 1e-6);
  assert.ok(Math.abs(game.cameraX - x) < 1e-6, '镜头没有跟住脚下');
  assert.ok(Math.abs(game.cameraY - y) < 1e-6, '镜头没有按头脚中点跟随');
  assert.ok(Math.abs(game.camera.position.x - x) < 1e-6);
  assert.ok(Math.abs(game.camera.position.y - y) < 1e-6);
  assert.equal(game.camera.position.z, 30);
  return { halfW, halfH, x, y };
}

function project(game, x, y) {
  return game.screenPoint(new Vector3(x, y, 0));
}

function assertBody(game, label) {
  const player = game.players[0];
  const body = player.painted;
  const size = CHARACTERS[player.character].height * COURSE_PLAYER_SCALE;
  const hop = Math.max(0, body.hop || 0);
  const mid = project(game, player.x, player.y - hop * (1 - COURSE_HOP_FOLLOW) + size * COURSE_BODY_MID);
  const sole = project(game, player.x, player.y - size * 0.07);
  const head = project(game, player.x, player.y + size * 0.93);
  assert.ok(Math.abs(mid.x) < 1e-4 && Math.abs(mid.y) < 1e-4, label + ' 头脚中点不在画面正中');
  assert.ok(Math.abs(sole.x) < 1 && sole.y > -1, label + ' 鞋底出了画面');
  assert.ok(Math.abs(head.x) < 1 && head.y < 1, label + ' 头出了画面');
  assert.equal(player.z, 0);
}

function nearbyRoad(world, body) {
  const lines = PAINTED_ROUTES[world][body.scene - 1];
  const spots = [];
  for (const line of lines) {
    for (const [u, v] of line) {
      if (Math.hypot(u - body.u, v - body.v) > 3 && Math.hypot(u - body.u, v - body.v) < 48) spots.push([u, v]);
    }
  }
  for (const [du, dv] of [[6, 0], [-6, 0], [0, 6], [0, -6], [8, 4], [-5, 7]]) {
    if (paintedContains(world, body.scene, body.u + du, body.v + dv)) spots.push([body.u + du, body.v + dv]);
  }
  return spots;
}

function assertRoad(game, label) {
  const body = game.players[0].painted;
  const world = game.world.course.id;
  const spots = nearbyRoad(world, body).filter(([u, v]) => paintedContains(world, body.scene, u, v));
  assert.ok(spots.length > 0, label + ' 脚下没有可走的路面');
  const visible = spots.some(([u, v]) => {
    const spot = paintWorld(world, body.scene, u, v);
    const point = project(game, spot.x, spot.y);
    return Math.abs(point.x) < 1 && Math.abs(point.y) < 1;
  });
  assert.ok(visible, label + ' 身边的路面不在画面里');
}

test('六张图各屏幕比例下，人和身边路面都在画内，换人不变视野', () => {
  for (const stage of COURSE_LEVELS) {
    const game = setup(stage);
    for (const [width, height] of sizes) {
      game.host = { clientWidth: width, clientHeight: height };
      game.survival.character = 'sister';
      game.players[0].character = 'sister';
      game.resize();
      const frame = look(game);
      const zoom = game.camera.top;
      assertBody(game, `${stage.id} ${width}×${height}`);
      assertRoad(game, `${stage.id} ${width}×${height}`);
      const home = project(game, game.cameraX, game.cameraY);
      const right = project(game, game.cameraX + game.camera.right, game.cameraY);
      const up = project(game, game.cameraX, game.cameraY + game.camera.top);
      assert.ok(Math.hypot(home.x, home.y) < 1e-4, '窗口中心不在画面正中');
      assert.ok(Math.abs(right.x - 1) + Math.abs(right.y) < 1e-4, '向右走出了画面或被抬高');
      assert.ok(Math.abs(up.y - 1) + Math.abs(up.x) < 1e-4, '向上走出了画面或被带偏');
      const spans = {};
      for (const id of Object.keys(CHARACTERS)) {
        game.survival.character = id;
        game.players[0].character = id;
        game.resize();
        assert.equal(game.camera.top, zoom);
        assert.equal(game.cameraX, frame.x);
        const sizeNow = CHARACTERS[id].height * COURSE_PLAYER_SCALE;
        const midY = game.players[0].y + sizeNow * COURSE_BODY_MID;
        assert.ok(Math.abs(game.cameraY - midY) < 1e-6);
        const size = CHARACTERS[id].height * COURSE_PLAYER_SCALE;
        const fraction = size / (2 * game.camera.top);
        assert.ok(fraction > 0.11 && fraction < 0.2, `${id} 在 ${width}×${height} 占屏高 ${fraction}`);
        const feet = project(game, game.players[0].x, game.players[0].y);
        const crown = project(game, game.players[0].x, game.players[0].y + size);
        spans[id] = crown.y - feet.y;
      }
      assert.ok(spans.dad > spans.mom && spans.mom > spans.sister);
      assert.ok(Math.abs(spans.little / spans.sister - 0.94) < 1e-6);
    }
  }
});

test('出了起点镜头固定缩放，不按单张图夹紧，跟着脚下的全局像素走', () => {
  const game = setup(COURSE_LEVELS[0]);
  const player = game.players[0];
  const tops = [];
  for (const [width, height] of sizes) {
    game.host = { clientWidth: width, clientHeight: height };
    placePaintedPlayer(player, { scene: 2, u: 8, v: 8 });
    game.resize();
    const frame = look(game);
    tops.push(game.camera.top);
    const global = paintWorld('forest', 2, 8, 8);
    assert.ok(Math.abs(player.x - global.x) < 1e-4);
    const left = (frame.x - frame.halfW - paintWorld('forest', 2, 0, 0).x) * BOARD_UNIT;
    if (width / height > 1.4) assert.ok(left < -1, '宽屏仍被夹回单张图');
  }
  assert.equal(new Set(tops.map(value => value.toFixed(6))).size, 1, '不同窗口把全图缩小了');
  game.host = { clientWidth: 1280, clientHeight: 720 };
  placePaintedPlayer(player, { scene: 2, u: 200, v: 128 });
  game.resize();
  look(game);
  const x0 = game.cameraX;
  const y0 = game.cameraY;
  placePaintedPlayer(player, { scene: 2, u: 210, v: 120 });
  game.updateCamera(1 / 60);
  assert.ok(Math.abs((game.cameraX - x0) * BOARD_UNIT - 10) < 1e-4, '横向没有跟着脚走');
  assert.ok(Math.abs((game.cameraY - y0) * BOARD_UNIT - 8) < 1e-4, '纵向没有跟着脚走');
  const here = paintWorld('forest', 2, 180, 90);
  const origin1 = paintWorld('forest', 2, 0, 0);
  const origin2 = paintWorld('forest', 3, 0, 0);
  placePaintedPlayer(player, { scene: 2, u: 180, v: 90 });
  game.updateCamera(1 / 60);
  const px = player.x;
  const py = player.y;
  const cx = game.cameraX;
  const cy = game.cameraY;
  placePaintedPlayer(player, {
    scene: 3,
    u: 180 + (origin1.x - origin2.x) * BOARD_UNIT,
    v: 90 + (origin2.y - origin1.y) * BOARD_UNIT,
  });
  game.updateCamera(1 / 60);
  assert.ok(Math.abs(player.x - px) < 1e-6, '换幅后脚跳了');
  assert.ok(Math.abs(player.y - py) < 1e-6, '换幅后脚跳了');
  assert.ok(Math.abs(game.cameraX - cx) < 1e-6, '换幅后镜头跳了');
  assert.ok(Math.abs(game.cameraY - cy) < 1e-6, '换幅后镜头跳了');
  assert.ok(Math.abs(player.x - here.x) < 1e-6);
});

test('六张图跑动和跳跃时镜头每帧对准脚下的原画，缩放不变，人仍在画面里', () => {
  for (const stage of COURSE_LEVELS) {
    for (const [width, height] of [[1710, 1073], [1280, 720], [390, 844], [844, 390]]) {
      const game = setup(stage);
      const player = game.players[0];
      game.host = { clientWidth: width, clientHeight: height };
      game.resize();
      const zoom = game.camera.top;
      const label = `${stage.id} ${width}×${height}`;
      for (const code of ['KeyD', 'KeyW']) {
        game.keys.clear();
        game.keyDown({ code, preventDefault() {}, repeat: false });
        for (let frame = 0; frame < 42; frame++) {
          run(game, 1 / 120);
          look(game);
          assert.equal(game.camera.top, zoom);
          assertBody(game, label);
          assert.equal(player.painted.grounded, true);
          assert.equal(player.painted.hop, 0);
          assert.equal(paintedContains(stage.courseWorld, player.painted.scene, player.painted.u, player.painted.v), true);
        }
        game.keys.clear();
      }
      assertRoad(game, label);
      game.keyDown({ code: 'Space', preventDefault() {}, repeat: false });
      game.keys.delete('Space');
      let hopped = false;
      for (let frame = 0; frame < 220; frame++) {
        run(game, 1 / 120);
        look(game);
        assert.equal(game.camera.top, zoom, label + ' 跳跃时缩放变了');
        assertBody(game, label);
        if (player.painted.hop > 1 || player.painted.flight || player.painted.vine || player.painted.rope) hopped = true;
        if (player.painted.hop > 0) {
          const ground = paintWorld(stage.courseWorld, player.painted.scene, player.painted.u, player.painted.v, 0);
          assert.ok(Math.abs(player.y - ground.y - player.painted.hop) < 1e-6, label + ' 人没有留在跳起的高度');
          const size = CHARACTERS[player.character].height * COURSE_PLAYER_SCALE;
          const risen = player.y + size * COURSE_BODY_MID;
          assert.ok(game.cameraY < risen - player.painted.hop * 0.5, label + ' 跳跃把窗口整段抬走了');
        }
        if (hopped && player.painted.grounded && !player.painted.flight && !player.painted.vine && !player.painted.rope) break;
      }
      assert.ok(hopped, label + ' 没有真正跳起来');
      assert.equal(player.painted.grounded, true);
      assert.equal(paintedContains(stage.courseWorld, player.painted.scene, player.painted.u, player.painted.v), true);
    }
  }
});

test('借力、首领战和终点仍按脚下的原画取景，跳跃高度不把窗口抬走', () => {
  for (const stage of COURSE_LEVELS) {
    const game = setup(stage);
    const player = game.players[0];
    const body = player.painted;
    for (const id of Object.keys(CHARACTERS)) {
      game.survival.character = id;
      player.character = id;
      for (const flag of ['vine', 'flight', 'rope', 'gliding']) {
        body.hop = 1.6;
        body[flag] = flag === 'gliding' ? true : { age: 0.2 };
        placeBody(player, body);
        const lifted = paintWorld(stage.courseWorld, body.scene, body.u, body.v, body.hop);
        player.x = lifted.x;
        player.y = lifted.y;
        const frame = look(game);
        assertBody(game, `${stage.id} ${id} ${flag}`);
        const ground = paintWorld(stage.courseWorld, body.u == null ? 1 : body.scene, body.u, body.v, 0);
        assert.ok(Math.abs(player.y - ground.y - 1.6) < 1e-6);
        const size = CHARACTERS[id].height * COURSE_PLAYER_SCALE;
        assert.ok(Math.abs(game.cameraY - (ground.y + size * COURSE_BODY_MID + 1.6 * COURSE_HOP_FOLLOW)) < 1e-6);
        body[flag] = null;
        body.hop = 0;
        placeBody(player, body);
      }
    }
    const boss = game.world.enemies.find(enemy => enemy.isBoss);
    placePaintedPlayer(player, { scene: 9, u: boss.paintedU, v: boss.paintedV });
    game.resize();
    look(game);
    assertBody(game, stage.id + ' 首领战');
    assertRoad(game, stage.id + ' 首领战');
    placePaintedPlayer(player, game.world.finish.painted, game.world.finish);
    game.resize();
    look(game);
    assertBody(game, stage.id + ' 终点');
    assert.equal(player.painted.scene, 9);
    assert.equal(paintedContains(stage.courseWorld, 9, player.painted.u, player.painted.v), true);
  }
});
