import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, Vector3 } from 'three';
import { CourseLens } from '../src/game/course-camera.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { CHARACTERS, COURSE_ATTACKS } from '../src/game/characters.js';
import { COURSE_PLAYER_SCALE } from '../src/game/course-play.js';
import { platformY, RULES } from '../src/game/physics.js';
import { headless, run } from './helpers/headless-engine.mjs';

function setup(stage) {
  const game = headless('room', stage.id);
  game.camera = new OrthographicCamera();
  game.renderer = { setSize() {} };
  game.host = { clientWidth: 1280, clientHeight: 720 };
  game.resize();
  return game;
}

// 站姿原画中实际可见的头顶与鞋底，去掉上下透明留白。
const visibleHeight = { dad: 593, mom: 573, sister: 612.5, little: 612.5 };

function checkCenter(game, depth = .6) {
  const player = game.players[0];
  const id = game.survival.character;
  const center = player.y + CHARACTERS[id].height * COURSE_PLAYER_SCALE * visibleHeight[id] / 627 / 2;
  game.updateCamera(1 / 60);
  game.camera.updateMatrixWorld();
  const point = game.screenPoint(new Vector3(player.x, center, depth));
  assert.ok(Math.hypot(point.x, point.y) < 1e-6, game.stage.id + ' 角色偏离画面中心');
}

test('洞穴桌面画面里姐姐站在正中，身高占屏高约 12%', () => {
  const game = setup(COURSE_LEVELS.find(stage => stage.courseWorld === 'cave'));
  game.survival.character = 'sister';
  game.host = { clientWidth: 1710, clientHeight: 1073 };
  game.resize();
  checkCenter(game);
  const player = game.players[0];
  const feet = new Vector3(player.x, player.y, .6).project(game.camera);
  const head = new Vector3(player.x, player.y + CHARACTERS.sister.height * COURSE_PLAYER_SCALE * visibleHeight.sister / 627, .6).project(game.camera);
  const fraction = (head.y - feet.y) / 2;
  assert.ok(fraction >= .118 && fraction <= .121, `人物占屏高 ${fraction * 100}%`);
  assert.ok(Math.abs(head.y + feet.y) < .005);
  assert.ok(game.camera.top < 13.5, '视野应比上一版更近');
});

test('宽屏、竖屏和矮屏都比上一版更近，四人同比例放大，切换角色不改变视野', () => {
  const game = setup(COURSE_LEVELS[0]);
  // 上一版相同窗口下，从身体中心到画面上沿的世界距离。
  for (const [width, height, oldTop] of [[1920,1080,14.6942], [1710,1073,14.6979], [1280,800,15.0452],
    [1280,720,15.3341], [1280,540,16.3829], [390,844,21.8574], [844,390,18.1178]]) {
    game.host = { clientWidth: width, clientHeight: height };
    game.resize();
    const top = game.camera.top;
    assert.ok(Math.abs(oldTop / top - 1.10) < .001, `${width} × ${height} 再拉近一成`);
    const heights = {};
    for (const [id, person] of Object.entries(CHARACTERS)) {
      game.survival.character = id;
      game.resize();
      checkCenter(game);
      assert.equal(game.camera.top, top);
      const feet = game.screenPoint(new Vector3(game.players[0].x, game.players[0].y, .6));
      heights[id] = -feet.y * height;
      const original = person.height * visibleHeight[id] / 627 * 1.48 * height / (2 * oldTop);
      assert.ok(Math.abs(heights[id] / original - oldTop / top) < 1e-6);
    }
    assert.ok(heights.dad > heights.mom && heights.mom > heights.sister);
    assert.ok(Math.abs(heights.little / heights.sister - .94) < 1e-6);
  }
});

test('显示网格、飘字与屏幕范围一致，镜头边缘连续且不翻转', () => {
  const game = setup(COURSE_LEVELS[0]);
  const lens = new CourseLens();
  try {
    for (const [width, height] of [[1280,800], [772,956], [390,740], [568,320], [844,390]]) {
      game.host = { clientWidth: width, clientHeight: height };
      game.resize();
      checkCenter(game);
      lens.resize({ domElement: { width, height } }, game.camera, game.frameView);
      const { position, uv } = lens.mesh.geometry.attributes;
      const bounds = game.attackBounds();
      const row = lens.mesh.geometry.parameters.widthSegments + 1;
      for (let i = 0; i < uv.count; i++) {
        const x = lens.camera.left + uv.getX(i) * (lens.camera.right - lens.camera.left);
        const y = lens.camera.bottom + uv.getY(i) * (lens.camera.top - lens.camera.bottom);
        const point = game.screenPoint(new Vector3(x + game.cameraX, y + game.cameraY, 0));
        assert.ok(Math.abs(point.x - position.getX(i)) * width < .01);
        assert.ok(Math.abs(point.y - position.getY(i)) * height < .01);
        if (i % row) assert.ok(position.getX(i) > position.getX(i - 1));
        if (i >= row) assert.ok(position.getY(i) < position.getY(i - row));
      }
      const corner = game.screenPoint(new Vector3(bounds.right, bounds.bottom, 0));
      assert.ok(Math.abs(corner.x - 1) + Math.abs(corner.y + 1) < 1e-6);
    }
  } finally {
    lens.dispose();
  }
});

test('六张地图从起点跑动、二段跳到落地，镜头每帧跟上人物，缩放不变', () => {
  for (const stage of COURSE_LEVELS) {
    const game = setup(stage);
    const player = game.players[0], zoom = game.camera.top;
    const start = game.cameraTarget();
    checkCenter(game);
    game.keys.add('ArrowRight');
    for (let frame = 0; frame < 120; frame++) {
      if (frame === 0 || frame === 30) game.jumps[0] = true;
      run(game, 1 / 60);
      checkCenter(game);
      assert.equal(game.camera.top, zoom);
      if (frame === 59) {
        assert.ok(game.cameraY > start.y + 6.5);
        assert.ok(game.cameraX > start.x + 4);
        game.keys.clear();
      }
    }
    assert.ok(player.isGrounded);
    assert.equal(game.cameraY, start.y);
  }
});

test('四人的借力、首领战两端和终点都按人物中心取景', () => {
  for (const stage of COURSE_LEVELS) {
    const game = setup(stage);
    const { world, players: [player] } = game;
    const arena = world.bossArenas[0], boss = world.enemies[arena.bossId - 1];
    for (const character of Object.keys(CHARACTERS)) {
      game.survival.character = character;
      for (const action of ['gliding', 'flight', 'rope', 'vine']) {
        Object.assign(player, { x: 100, y: 12, [action]: true });
        checkCenter(game);
        player[action] = null;
      }
      boss.isDormant = false;
      for (const x of [arena.left + 3, arena.right - 3]) {
        player.x = x;
        for (const y of [arena.y, arena.y + 12, arena.y - 6]) {
          player.y = y;
          checkCenter(game, 1.45);
        }
      }
      boss.isDormant = true;
      Object.assign(player, { x: world.finish.x, y: world.finish.y });
      checkCenter(game);
    }
  }
});

// 长距离借力时，起跳沿先看清握点、亮星、跳板指示或风柱，再随角色到达下一段。
function firstTarget(course, p, next) {
  const edge = p.x + p.width / 2;
  if (p.spring) return { x: p.x + p.spring.side * p.width * .3, y: p.y, width: 1 };
  const vine = course.vines?.find(v => v.shore === next);
  if (vine) return { x: vine.x - vine.length * Math.sin(.82), y: vine.y - vine.length * Math.cos(.82), width: 1 };
  const river = course.rivers?.find(r => r.light && r.sand.includes(p));
  if (river) return { ...river.light, width: 1 };
  if (course.id === 'snow') {
    const rope = course.ropes.find(r => r.x >= edge && r.x < next.x);
    if (rope) return { x: rope.launchX ?? rope.x, y: rope.launchY ?? rope.y, width: 1 };
  }
  if (course.id === 'sky' && (next.y - p.y > 8 || next.x - next.width/2 - edge > 6)) {
    const wind = course.winds.find(w => Math.abs(edge - w.x) <= w.width/2 && w.top > p.y);
    return { x: Math.max(edge, wind.x - wind.width/2) + 2, y: p.y + 3, width: 2 };
  }
  return next;
}

function checkLandingVisibility(who) {
  const doubleJump = RULES.jump ** 2 / (2 * RULES.gravity) * (1 + COURSE_ATTACKS[who].jump / 100);
  for (const stage of COURSE_LEVELS) {
    const game = setup(stage);
    game.survival.character = who;
    const path = game.world.mainPath.map(id => game.platforms[id]);
    for (const [width, height] of [[3420, 2146], [1920, 1080], [1710, 1073], [1280, 800], [1280, 720], [1280, 540], [1100, 900], [772, 956], [720, 900], [768, 1024], [390, 844], [390, 740], [844, 390], [568, 320]]) {
      game.host = { clientWidth: width, clientHeight: height };
      game.resize();
      for (const [i, p] of path.entries()) {
        if (!path[i + 1]) break;
        const next = firstTarget(game.world.course, p, path[i + 1]);
        const x = p.x + p.width / 2, landing = next.x - next.width / 2;
        const foothold = landing + Math.min(2, next.width);
        const ahead = game.frameView.project({ x: (foothold - x + RULES.speed * .5) / game.camera.right, y: 0 });
        assert.ok(ahead.x < 1, stage.id + ' 跑到坑沿前半秒应看清落脚点');
        const jump = ['cap', 'drum'].includes(p.surface) ? 10.1 : p.surface === 'key' ? 8 : doubleJump;
        Object.assign(game.players[0], { x, y: platformY(p, x) + jump });
        checkCenter(game);
        for (const [platform, edge] of [[p, x], [next, landing], [next, foothold]]) {
          const point = game.screenPoint(new Vector3(edge, platformY(platform, edge), 0));
          const label = stage.id + ' 平台 ' + platform.id;
          assert.ok(Math.abs(point.x) < 1 && point.y < 1, label + ' 超出画面');
          const bottom = (point.y + 1) * height / 2;
          const screenX = (point.x + 1) * width / 2;
          assert.ok(bottom >= 20, label + ' 对岸露出的台面太少');
          if (bottom < 57) {
            assert.ok(width > 650, label + ' 坑沿被整排触摸键挡住');
            assert.ok(screenX > 330 && width - screenX >= (width >= 1100 ? 240 : 156) - 1e-6, label + ' 落脚点被两角按键挡住');
          }
        }
      }
    }
  }
}

for (const who of Object.keys(CHARACTERS)) {
  test(CHARACTERS[who].name + '在宽屏和窄屏上二段跳或弹起，起跳处和对岸都看得清且避开按键', () => {
    checkLandingVisibility(who);
  });
}
