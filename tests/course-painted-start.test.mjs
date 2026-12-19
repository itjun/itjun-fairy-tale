import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera } from 'three';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { BOARD_H, BOARD_UNIT, BOARD_W, paintedMarks } from '../shared/courses/painted-ground.js';
import { placePaintedPlayer, syncPaintedCourse } from '../src/game/painted-course.js';
import { CHARACTERS } from '../src/game/characters.js';
import { COURSE_PLAYER_SCALE } from '../src/game/course-play.js';
import { headless, run } from './helpers/headless-engine.mjs';

for (const id of Object.keys(PAINTED_ROUTES)) {
  test(id + ' 出发时原画铺满常用屏幕，走到第一处机关仍看得到前路', () => {
    const game = headless('room', 'course-' + id);
    game.camera = new OrthographicCamera();
    const player = game.players[0];
    const start = game.world.start.painted;
    const [u, v] = PAINTED_ROUTES[id][0][0].at(-1);
    for (const [width, height] of [[2724, 1712], [3840, 2160], [390, 844]]) {
      game.host = { clientWidth: width, clientHeight: height };
      placePaintedPlayer(player, start);
      game.snapCamera();
      const left = (game.cameraX - game.camera.right) * BOARD_UNIT;
      const bottom = (game.cameraY - game.camera.top) * BOARD_UNIT;
      assert.ok(left >= -1e-6 && bottom >= -1e-6, JSON.stringify({ left, bottom }));
      assert.ok((game.cameraX + game.camera.right) * BOARD_UNIT <= BOARD_W + 1e-6);
      assert.ok((game.cameraY + game.camera.top) * BOARD_UNIT <= BOARD_H + 1e-6);
      if (id !== 'forest' || width < height) continue;
      placePaintedPlayer(player, { scene: 1, u, v });
      game.updateCamera(1 / 60);
      assert.ok(game.cameraX >= game.camera.right && game.cameraY >= game.camera.top);
      assert.ok((game.cameraX + game.camera.right) * BOARD_UNIT > PAINTED_ROUTES.forest[0][1][0][0]);
    }
  });

  test(id + ' 起点退到路边、沿路跨出首屏，人物始终在画内', () => {
    const game = headless('room', 'course-' + id);
    game.camera = new OrthographicCamera();
    const player = game.players[0];
    const [u, v, r] = PAINTED_ROUTES[id][0][0][0];
    for (const [width, height] of [[1280, 540], [844, 390], [2724, 1712], [1920, 1080], [768, 1024], [390, 844]]) {
      game.host = { clientWidth: width, clientHeight: height };
      for (const who of Object.keys(CHARACTERS)) {
        player.character = who;
        for (const [x, y] of [[u - r, v], [u, v + r], ...PAINTED_ROUTES[id][0].flat()]) {
          placePaintedPlayer(player, { scene: 1, u: x, v: y });
          game.snapCamera();
          assert.ok(Math.abs(game.cameraX - player.x) < game.camera.right);
          assert.ok(player.y > game.cameraY - game.camera.top);
          assert.ok(player.y + CHARACTERS[who].height * COURSE_PLAYER_SCALE < game.cameraY + game.camera.top);
        }
      }
    }
  });

  test(id + ' 在出生点等半分钟，不扣血也不掉命', () => {
    const game = headless('room', 'course-' + id);
    const { hp, lives } = game.survival;
    run(game, 30);
    assert.equal(game.survival.hp, hp);
    assert.equal(game.survival.lives, lives);
  });

  test(id + ' 小怪不堵机关两端', () => {
    const game = headless('room', 'course-' + id);
    for (const enemy of game.world.enemies.filter(e => !e.isBoss)) {
      for (const mark of paintedMarks(id, enemy.paintedScene).filter(m => m.to)) {
        for (const [u, v] of [[mark.u, mark.v], mark.to]) {
          assert.ok(Math.hypot(enemy.paintedU - u, enemy.paintedV - v) >= 18, id + ' 第' + enemy.paintedScene + '段');
        }
      }
    }
  });
}

test('三处树藤往返都只前进一次，松手等候不受伤，再跳才落地', () => {
  for (let scene = 1; scene <= 8; scene++) {
    for (const mark of paintedMarks('forest', scene).filter(m => m.kind === 'vine')) {
      for (const reverse of [false, true]) {
        const game = headless('room', 'course-forest');
        const player = game.players[0];
        const [u, v] = reverse ? mark.to : [mark.u, mark.v];
        const target = reverse ? [mark.u, mark.v] : mark.to;
        placePaintedPlayer(player, { scene, u, v });
        syncPaintedCourse(game.world, player);
        player.protection = 0;
        const hp = game.survival.hp;
        const press = code => game.keyDown({ code, preventDefault() {} });
        press(target[0] > u ? 'KeyD' : 'KeyA');
        press('Space');
        const body = player.painted;
        run(game, .1, () => body.vine);
        assert.ok(body.vine, scene + ' ' + reverse);
        game.keys.clear();
        run(game, 1);
        const stop = [body.u, body.v];
        run(game, 10);
        assert.equal(game.survival.hp, hp);
        assert.ok(body.vine && !body.grounded);
        assert.deepEqual([body.u, body.v], stop);
        press('Space');
        run(game, 1, () => body.grounded);
        assert.ok(body.grounded && !body.retry && !body.vine);
        assert.ok(Math.hypot(body.u - target[0], body.v - target[1]) < 1);
        run(game, .75);
        assert.equal(game.survival.hp, hp);
      }
    }
  }
});
