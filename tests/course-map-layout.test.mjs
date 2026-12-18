import test from 'node:test';
import assert from 'node:assert/strict';
import { PAINTED_DETOURS, PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { mapPoint, paintedMap } from '../shared/courses/painted-map.js';

const worlds = ['forest', 'cave', 'mushroom', 'snow', 'sky', 'castle'];
const BOARD_W = 400;
const BOARD_H = 225;

function closestPoint(line, u, v) {
  if (line.length === 1) {
    const [x, y] = line[0];
    return { x, y, d: Math.hypot(u - x, v - y) };
  }
  let best = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const len2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((u - a[0]) * abx + (v - a[1]) * aby) / len2));
    const x = a[0] + abx * t;
    const y = a[1] + aby * t;
    const d = Math.hypot(u - x, v - y);
    if (!best || d < best.d) best = { x, y, d };
  }
  return best;
}

function snapOn(lines, u, v) {
  let best = null;
  for (const line of lines) {
    const hit = closestPoint(line, u, v);
    if (!best || hit.d < best.d) best = hit;
  }
  return { u: best.x, v: best.y };
}

function tip(lines, atEnd) {
  const line = atEnd ? lines[lines.length - 1] : lines[0];
  const point = atEnd ? line[line.length - 1] : line[0];
  return { u: point[0], v: point[1] };
}

function bend(points) {
  const start = points[0];
  const end = points[points.length - 1];
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const len2 = dx * dx + dy * dy || 1;
  let off = 0;
  for (const point of points) {
    const t = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / len2;
    off = Math.max(off, Math.hypot(point[0] - (start[0] + dx * t), point[1] - (start[1] + dy * t)));
  }
  return off;
}

function gap(a, b) {
  const horizontal = Math.max(0, Math.max(a.u, b.u) - Math.min(a.u + BOARD_W, b.u + BOARD_W));
  const vertical = Math.max(0, Math.max(a.v, b.v) - Math.min(a.v + BOARD_H, b.v + BOARD_H));
  if (horizontal > 0 && vertical > 0) return Math.hypot(horizontal, vertical);
  return Math.max(horizontal, vertical);
}

test('六张图各有 12 块平移原画，起点在全局原点', () => {
  const layouts = [];
  for (const id of worlds) {
    const map = paintedMap(id);
    assert.deepEqual(map.origins[1], { u: 0, v: 0 });
    for (let scene = 1; scene <= 12; scene++) {
      assert.equal(typeof map.origins[scene].u, 'number');
      assert.equal(typeof map.origins[scene].v, 'number');
    }
    layouts.push(JSON.stringify(map.origins));
  }
  assert.equal(new Set(layouts).size, worlds.length);
});

test('66 条连接都连着下一段或藏路，半宽和弧度够用', () => {
  let count = 0;
  for (const id of worlds) {
    const { paths } = paintedMap(id);
    assert.equal(paths.length, 11);
    for (let from = 1; from <= 8; from++) {
      const path = paths[from - 1];
      assert.equal(path.from, from);
      assert.equal(path.to, from + 1);
    }
    PAINTED_DETOURS[id].forEach((door, index) => {
      const path = paths[8 + index];
      assert.equal(path.from, door.from);
      assert.equal(path.to, 10 + index);
    });
    for (const path of paths) {
      count += 1;
      assert.ok(path.points.length >= 3);
      for (const point of path.points) {
        assert.equal(point.length, 3);
        assert.ok(point[2] >= 12 && point[2] <= 17);
      }
      assert.ok(bend(path.points) >= 12, `${id} ${path.from}->${path.to} 太平`);
    }
  }
  assert.equal(count, 66);
});

test('主路端点落在出口和入口，藏路从门口接到支线入口', () => {
  for (const id of worlds) {
    for (const path of paintedMap(id).paths) {
      const from = paintedMap(id).origins[path.from];
      const to = paintedMap(id).origins[path.to];
      let exit = tip(PAINTED_ROUTES[id][path.from - 1], true);
      if (path.to >= 10) {
        const door = PAINTED_DETOURS[id][path.to - 10];
        exit = snapOn(PAINTED_ROUTES[id][door.from - 1], door.at[0], door.at[1]);
      }
      const start = tip(PAINTED_ROUTES[id][path.to - 1], false);
      const head = path.points[0];
      const tail = path.points[path.points.length - 1];
      assert.equal(head[0], from.u + exit.u);
      assert.equal(head[1], from.v + exit.v);
      assert.equal(tail[0], to.u + start.u);
      assert.equal(tail[1], to.v + start.v);
    }
  }
});

test('城堡第 2 幅入口同时是藏路岔口，洞穴两条路也靠在一起', () => {
  const castle = paintedMap('castle').paths;
  const intoCastle = castle.find(path => path.to === 2).points.at(-1);
  const secretCastle = castle.find(path => path.to === 10).points[0];
  assert.equal(intoCastle[0], secretCastle[0]);
  assert.equal(intoCastle[1], secretCastle[1]);

  const cave = paintedMap('cave').paths;
  const intoCave = cave.find(path => path.to === 2).points.at(-1);
  const secretCave = cave.find(path => path.to === 10).points[0];
  const fork = Math.hypot(intoCave[0] - secretCave[0], intoCave[1] - secretCave[1]);
  assert.ok(fork < 30, `洞穴岔口拉开了 ${fork}`);
});

test('相邻原画可以留小空隙，连接路仍把下一段留在近处', () => {
  for (const id of worlds) {
    const { origins, paths } = paintedMap(id);
    for (const path of paths) {
      const distance = gap(origins[path.from], origins[path.to]);
      assert.ok(distance <= 40, `${id} ${path.from}->${path.to} 空隙 ${distance}`);
    }
  }
});

test('mapPoint 按场景原点把局部坐标平移成全局', () => {
  const origin = paintedMap('forest').origins[7];
  assert.deepEqual(mapPoint('forest', 7, 12, -8), { u: origin.u + 12, v: origin.v - 8 });
  assert.deepEqual(mapPoint('forest', 1, 0, 0), { u: 0, v: 0 });
  const outside = mapPoint('snow', 3, 430, 240);
  assert.equal(outside.u, paintedMap('snow').origins[3].u + 430);
  assert.equal(outside.v, paintedMap('snow').origins[3].v + 240);
});
