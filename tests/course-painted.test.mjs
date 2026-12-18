import test from 'node:test';
import assert from 'node:assert/strict';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { createPaintedBody, paintedContains, paintedFrame, stepBody } from '../shared/courses/painted-ground.js';

const worlds = ['forest', 'cave', 'mushroom', 'snow', 'sky', 'castle'];
const dt = 1 / 60;

function stand(world, scene, u, v) {
  const body = createPaintedBody(scene, u, v);
  body.safe = { scene, u, v };
  return body;
}

test('72 幅都有可走线，弯道没有被收成一条直线', () => {
  for (const world of worlds) {
    assert.equal(PAINTED_ROUTES[world].length, 12);
    for (const scene of PAINTED_ROUTES[world]) {
      assert.ok(scene.length >= 1);
      assert.ok(scene.some(line => line.length >= 1 && line[0].length === 3));
    }
  }
  const sand = PAINTED_ROUTES.cave[2][0];
  assert.ok(sand.length >= 8);
  const ax = sand.at(-1)[0] - sand[0][0];
  const ay = sand.at(-1)[1] - sand[0][1];
  const span = ax * ax + ay * ay;
  let bend = 0;
  for (const point of sand) {
    const t = ((point[0] - sand[0][0]) * ax + (point[1] - sand[0][1]) * ay) / span;
    bend = Math.max(bend, Math.hypot(point[0] - (sand[0][0] + ax * t), point[1] - (sand[0][1] + ay * t)));
  }
  assert.ok(bend > 40, `沙道弯度只有 ${bend}`);
});

test('只能站在画出的形状里，走到岸边会被挡住', () => {
  const shore = PAINTED_ROUTES.forest[0][0][1];
  assert.equal(paintedContains('forest', 1, shore[0], shore[1]), true);
  assert.equal(paintedContains('forest', 1, 210, 145), false);
  const body = stand('forest', 1, shore[0], shore[1]);
  for (let i = 0; i < 200; i++) stepBody('forest', body, { x: 1, y: 0 }, dt);
  assert.equal(body.scene, 1);
  assert.ok(body.u < 180, `走出了左岸 ${body.u}`);
  assert.equal(paintedContains('forest', 1, body.u, body.v), true);
});

test('普通跳跃跨不过藤蔓缺口，抓住藤再跳才能落到对岸', () => {
  const lip = PAINTED_ROUTES.forest[0][0].at(-1);
  const missed = stand('forest', 1, 40, 200);
  let rescued = false;
  for (let i = 0; i < 80; i++) {
    const result = stepBody('forest', missed, { x: -1, y: -1, jump: i === 0 }, dt);
    if (result.isRescued) rescued = true;
  }
  assert.equal(rescued, true);
  assert.ok(missed.u < 80);

  const body = stand('forest', 1, lip[0] - 4, lip[1]);
  let landed = false;
  for (let i = 0; i < 200; i++) {
    const phase = body.vine ? Math.abs(Math.sin(body.vine.age * Math.PI / body.vine.period)) : 0;
    stepBody('forest', body, { x: 1, y: 0, jump: i === 0 || (body.vine && phase > 0.75) }, dt);
    if (!body.vine && !body.flight && body.grounded && body.u > 270) { landed = true; break; }
  }
  assert.equal(landed, true);
  assert.equal(paintedContains('forest', 1, body.u, body.v), true);
});

test('洞穴弯沙可以顺着弯走，滑翔要按住跳跃才过得了岛', () => {
  const sand = PAINTED_ROUTES.cave[2][0];
  const body = stand('cave', 3, sand[0][0], sand[0][1]);
  for (let n = 1; n < sand.length - 1; n++) {
    let reached = false;
    for (let i = 0; i < 180; i++) {
      const dx = sand[n][0] - body.u;
      const dy = sand[n][1] - body.v;
      const len = Math.hypot(dx, dy) || 1;
      if (len < 8) { reached = true; break; }
      const result = stepBody('cave', body, { x: dx / len, y: -dy / len }, dt);
      assert.equal(result.isRescued, false);
      assert.equal(body.scene, 3);
    }
    assert.equal(reached, true, `没走到沙道第 ${n} 个弯`);
  }

  const sky = PAINTED_ROUTES.sky[0];
  const from = sky[0].at(-1);
  const to = sky[1][0];
  const dropped = stand('sky', 1, from[0] - 1, from[1]);
  let missed = false;
  for (let i = 0; i < 100; i++) {
    const result = stepBody('sky', dropped, { x: 1, y: -0.3, jump: i === 0, held: false }, dt);
    if (result.isRescued) missed = true;
  }
  assert.equal(missed, true);
  const glider = stand('sky', 1, from[0] - 1, from[1]);
  for (let i = 0; i < 220; i++) {
    const dx = to[0] - glider.u;
    const dy = to[1] - glider.v;
    const len = Math.hypot(dx, dy) || 1;
    stepBody('sky', glider, { x: dx / len, y: -dy / len, jump: i === 0, held: true }, dt);
  }
  assert.equal(paintedContains('sky', 1, glider.u, glider.v), true);
  assert.ok(glider.u > 280);
});

test('失手后按着原来的方向不会自己走，镜头不会露出画外', () => {
  const body = stand('forest', 1, 40, 200);
  for (let i = 0; i < 90; i++) {
    const result = stepBody('forest', body, { x: 0, y: 1, jump: i === 0 }, dt);
    if (result.isRescued) break;
  }
  assert.deepEqual(body.retry, { x: 0, y: 1 });
  const held = [body.u, body.v];
  for (let i = 0; i < 40; i++) stepBody('forest', body, { x: 0, y: 1 }, dt);
  assert.deepEqual([body.u, body.v], held);
  // 失手提示要求先松开按键，摇杆回中后才开始下一次尝试。
  stepBody('forest', body, { x: 0, y: 0 }, dt);
  assert.equal(body.retry, null);
  stepBody('forest', body, { x: 1, y: 0 }, dt);
  assert.ok(body.u > held[0]);

  const frame = paintedFrame(10, 10, 1280, 720);
  assert.ok(frame.u - frame.halfW * 8.0706 >= -1);
  assert.ok(frame.v - frame.halfH * 8.0706 >= -1);
  const edge = paintedFrame(390, 210, 800, 450);
  assert.ok(edge.u + edge.halfW * 8.0706 <= 401);
  assert.ok(edge.v + edge.halfH * 8.0706 <= 226);
});
