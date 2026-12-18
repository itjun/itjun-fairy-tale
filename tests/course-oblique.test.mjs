import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { courseFrame } from '../src/game/course-camera.js';
import {
  FADE_SPAN, SCENE_PIXELS, coverFrame, obliqueK, scenePlan, shownScenes, topShape,
} from '../src/game/course-oblique.js';

const worlds = ['forest', 'cave', 'mushroom', 'snow', 'sky', 'castle'];
const root = new URL('../', import.meta.url);

function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const tag = buf.toString('ascii', 12, 16);
  if (tag === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (tag === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
  return {
    width: 1 + (((b1 & 0x3f) << 8) | b0),
    height: 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
  };
}

function built() {
  return worlds.map(id => buildCourseWorld(7, COURSE_LEVELS.find(stage => stage.courseWorld === id)));
}

test('72 张纯场景原图尺寸与地标名称和第四稿一致', () => {
  const html = fs.readFileSync(new URL('docs/design/six-worlds/2.5d/scenes.html', root), 'utf8');
  const found = new Set();
  for (const line of html.split('\n')) {
    const match = line.match(/^  "((?:forest|cave|mushroom|snow|sky|castle)scene(?:[1-9]|1[0-2]))":/);
    if (match) found.add(match[1]);
  }
  assert.equal(found.size, 72);
  const boards = html.slice(html.indexOf('const boards='), html.indexOf('const unit='));
  for (const id of worlds) {
    const start = boards.indexOf(`${id}:[`);
    const body = boards.slice(start, boards.indexOf('\n],', start));
    assert.equal(body.split('\n').filter(line => line.trim().startsWith('[')).length, 12, id);
  }
  const profiles = JSON.parse(html.slice(html.indexOf('const profiles=') + 'const profiles='.length, html.indexOf('const routes=')).trim().replace(/;$/, ''));
  for (const world of built()) {
    assert.deepEqual(world.course.landmarks.map(mark => mark.name), profiles[world.course.id].stops.map(stop => stop[0]));
    assert.equal(world.course.revision, 5);
    for (let index = 1; index <= 12; index++) {
      const key = `${world.course.id}scene${index}`;
      const size = webpSize(fs.readFileSync(new URL(`public/assets/${key}.webp`, root)));
      assert.equal(size.width, SCENE_PIXELS.width, key);
      assert.equal(size.height, SCENE_PIXELS.height, key);
      assert.ok(found.has(key));
    }
  }
});

test('背景按段整幅切换，底下那张不透明，藏路要站稳才换', () => {
  for (const world of built()) {
    const scenes = scenePlan(world);
    const mains = scenes.filter(scene => scene.kind !== 'secret');
    assert.equal(mains.length, 9);
    const before = shownScenes(scenes, mains[0].x - 30, -80, true);
    assert.equal(before.base.index, 1);
    assert.equal(before.over, null);
    const mid = shownScenes(scenes, mains[0].x + FADE_SPAN / 2, -80, true);
    assert.equal(mid.base.index, 1);
    assert.equal(mid.over.index, 2);
    assert.equal(mid.fade, 0.5);
    assert.ok(mid.span >= 6 && mid.span <= 10);
    const next = shownScenes(scenes, mains[0].x + FADE_SPAN + 0.2, -80, true);
    assert.equal(next.base.index, 2);
    assert.equal(next.over, null);
    const gate = scenes.find(scene => scene.kind === 'boss');
    const approach = shownScenes(scenes, gate.influenceX - 2, -80, true);
    assert.equal(approach.base.index, 8);
    const arena = shownScenes(scenes, gate.influenceX + FADE_SPAN + 1, -80, false);
    assert.equal(arena.base.index, 9);
    assert.equal(arena.over, null);
    const secret = scenes.find(scene => scene.kind === 'secret');
    const stood = shownScenes(scenes, secret.x, secret.y, true);
    assert.equal(stood.base.key, secret.key);
    assert.equal(stood.over, null);
    const passing = shownScenes(scenes, secret.x, secret.y, false);
    assert.notEqual(passing.base.kind, 'secret');
  }
});

test('斜向坡度保持幅度，台面比脚更宽并向后延伸', () => {
  for (const id of worlds) {
    for (let x = 0; x <= 1200; x += 15) {
      const k = obliqueK(id, x);
      assert.ok(k >= 0.18 && k <= 0.24, id);
    }
  }
  const leans = [];
  for (let x = 0; x <= 400; x += 12) {
    const shape = topShape('forest', { x, y: 0, width: 10, slope: 0 });
    assert.ok(shape.front < 0 && shape.depth > 1.2);
    assert.ok(shape.top[2][1] - shape.top[0][1] > 1.6);
    leans.push(shape.lean);
    const sloped = topShape('snow', { x, y: 1, width: 10, slope: 0.25 });
    assert.ok(Math.abs(sloped.localWidth - 10 * Math.hypot(1, 0.25)) < 1e-9);
  }
  assert.ok(Math.max(...leans) > 0.3 && Math.min(...leans) < -0.3);
});

test('斜投影靠近上下边缘归零，横向不超过 0.32，纵向保持单调', () => {
  const frame = courseFrame(1280, 720);
  frame.obliqueK = 0.24;
  const at = (x, y) => frame.project({ x, y });
  const corner = at(frame.side, -frame.bottom);
  assert.ok(Math.abs(corner.x - 1) + Math.abs(corner.y + 1) < 1e-6);
  const home = at(0, 0);
  const ahead = at(0.45, 0);
  assert.ok(ahead.y > home.y && ahead.y - home.y <= 0.32 + 1e-9);
  const high = at(0.5, 0.95);
  const highHome = at(0, 0.95);
  assert.ok(Math.abs(high.y - highHome.y) < 1e-6);
  const feet = at(0, -0.12);
  assert.ok(Math.abs(feet.y + 0.12) < 1e-6);
  let previous = -2;
  for (let y = -0.98; y <= 0.98; y += 0.04) {
    const point = at(0.4, y);
    assert.ok(point.y > previous);
    previous = point.y;
  }
});

test('全屏铺图留有视差余量，四边都盖住', () => {
  const image = SCENE_PIXELS.width / SCENE_PIXELS.height;
  for (const aspect of [16 / 9, 4 / 3, 9 / 16, 21 / 9, 1]) {
    for (const parallax of [-2, -0.4, 0, 0.4, 2]) {
      const frame = coverFrame(aspect, image, parallax);
      assert.ok(frame.offsetX >= -1e-9 && frame.offsetY >= -1e-9);
      assert.ok(frame.offsetX + frame.repeatX <= 1 + 1e-9);
      assert.ok(frame.offsetY + frame.repeatY <= 1 + 1e-9);
      assert.ok(frame.repeatX > 0.2 && frame.repeatY > 0.2);
    }
  }
});
