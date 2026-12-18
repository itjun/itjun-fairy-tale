import assert from 'node:assert/strict';
import test from 'node:test';
import { headless, run } from './helpers/headless-engine.mjs';
import { followRoad } from './helpers/painted-run.mjs';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { paintedMap } from '../shared/courses/painted-map.js';
import { createPaintedBody, paintedContains, stepBody } from '../shared/courses/painted-ground.js';
import { placePaintedPlayer, syncPaintedCourse } from '../src/game/painted-course.js';
import { CHARACTERS } from '../src/game/characters.js';

for (const [id, scenes] of Object.entries(PAINTED_ROUTES)) {
  test(id + ' 从路口出发，走完每条弯路再走回来，全程没有跳变', () => {
    const { origins, paths } = paintedMap(id);
    for (const path of paths) {
      const [[u, v]] = path.points;
      const origin = origins[path.from];
      const b = createPaintedBody(path.from, u - origin.u, v - origin.v);
      b.stroke = path.to < 10 ? scenes[path.from - 1].length - 1 : 0;
      b.bells.add(path.from);
      const walk = (dx, dy) => {
        stepBody(id, b, { x: Math.sign(dx), y: -Math.sign(dy) }, 1 / 120);
        assert.ok(b.grounded && paintedContains(id, b.scene, b.u, b.v), id + ' → ' + path.to);
      };
      followRoad(id, b, path, walk);
      followRoad(id, b, path, walk, true);
    }
  });
}

test('洞穴草岸往低处跳，四人按住向下、向右或右下都能落在第一层紫石阶', () => {
  for (const who of Object.keys(CHARACTERS)) {
    for (const [u, v] of [[106, 121], [101, 106], [110, 110], [122, 106], [135, 97]]) {
      for (const dir of ['DS', 'D', 'S']) {
        const g = headless('room', 'course-cave');
        const p = g.players[0];
        g.survival.character = p.character = who;
        placePaintedPlayer(p, { scene: 1, u, v });
        syncPaintedCourse(g.world, p);
        const label = [who, u, v, dir].join(' ');
        for (const code of [...dir].map(key => 'Key' + key).concat('Space')) {
          g.keyDown({ code, preventDefault() {} });
        }
        run(g, .05);
        assert.ok(!p.painted.grounded && p.painted.hop > 0, label);
        g.keys.delete('Space');
        run(g, 1.7, () => p.painted.grounded);
        const b = p.painted;
        assert.ok(b.grounded && !b.retry && b.scene === 1 && b.stroke === 1, label);
        assert.ok(paintedContains('cave', 1, b.u, b.v, [1]), label);
      }
    }
  }
});
