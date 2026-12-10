import assert from 'node:assert/strict';
import test from 'node:test';
import { LOGIC_STEP_MS, createFrameClock } from '../src/frame-clock.js';

test('单帧间隔再长也只补回 100 毫秒，不会一次跳很远', () => {
  let wall = 0;
  const clock = createFrameClock({ maxCatchUpMs: 100, now: () => wall });
  clock.delta(0);
  wall = 500;
  const dt = clock.delta(500);
  assert.equal(dt, 100);
});

test('60Hz 逻辑步长固定为 16.67 毫秒', () => {
  assert.equal(LOGIC_STEP_MS, 1000 / 60);
});
