import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildForest } from '../shared/courses/forest.js';
import { buildCave } from '../shared/courses/cave.js';
import { buildMushroom } from '../shared/courses/mushroom.js';
import { buildSnow } from '../shared/courses/snow.js';
import { buildSky } from '../shared/courses/sky.js';
import { buildCastle } from '../shared/courses/castle.js';

function withoutPaint(value) {
  if (Array.isArray(value)) return value.map(withoutPaint);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'painted' || key === 'paintedScene' || key === 'paintedU' || key === 'paintedV' || key === 'z') continue;
    if (value.layout && (key === 'left' || key === 'right' || key === 'y')) continue;
    if (value.isBoss && ['x', 'y', 'baseY', 'minX', 'maxX', 'warningX', 'warningY'].includes(key)) continue;
    out[key] = withoutPaint(child);
  }
  return out;
}

test('六个世界可单独生成，入口得到同一张图，切换世界不会沿用上次的机关', () => {
  const builders = { forest: buildForest, cave: buildCave, mushroom: buildMushroom, snow: buildSnow, sky: buildSky, castle: buildCastle };
  for (const stage of COURSE_LEVELS) {
    const id = stage.courseWorld;
    const direct = builders[id](42, stage);
    const world = buildCourseWorld(42, stage);
    assert.deepEqual(withoutPaint(world), withoutPaint(direct), stage.name);
    assert.ok(world.start.painted && !direct.start.painted, stage.name);
    assert.deepEqual(world, buildCourseWorld(42, stage), stage.name);
    assert.equal(world.course.id, id);
    assert.equal(world.bossArenas[0].layout, id);
    const surfaces = new Set(world.platforms.filter(p => !p.inArena).map(p => p.surface));
    for (const [surface, owner] of Object.entries({ house: 'forest', crystal: 'cave', cap: 'mushroom', roof: 'snow', island: 'sky', drum: 'castle' })) {
      assert.equal(surfaces.has(surface), owner === id, stage.name + surface);
    }
    for (const [field, owner] of Object.entries({ lights: 'cave', walls: 'cave', ropes: 'snow', winds: 'sky' })) {
      assert.equal(world.course[field].length > 0, owner === id, stage.name + field);
      assert.notEqual(world.course[field], direct.course[field]);
    }
  }
});

test('没有编排的新世界不能回退到其他地图', () => {
  assert.throws(() => buildCourseWorld(42, { ...COURSE_LEVELS[0], courseWorld: 'unknown' }), RangeError);
});
