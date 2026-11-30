import assert from 'node:assert/strict';
import test from 'node:test';
import { LOGIC_STEP_MS, createFrameClock } from '../src/frame-clock.js';
import { newFlight, tick } from '../src/gun-nac/flight.js';

// 按真实游玩的累加方式走一段：先取帧间隔，再按 60 步/秒扣。
function fly(refreshHz, seconds, stampHz = refreshHz) {
  let wall = 0;
  let raf = 0;
  const clock = createFrameClock({ maxCatchUpMs: 100, now: () => wall });
  const state = newFlight({ seed: 1 });
  let carry = 0;
  const frames = Math.round(refreshHz * seconds);
  const frameMs = 1000 / refreshHz;
  const stampMs = 1000 / stampHz;
  for (let i = 0; i < frames; i++) {
    wall += frameMs;
    raf += stampMs;
    carry += clock.delta(raf);
    while (carry >= LOGIC_STEP_MS) {
      carry -= LOGIC_STEP_MS;
      tick(state, { x: 1, y: 0, autoFire: false });
    }
  }
  return { scroll: state.scroll, x: state.ship.x, frame: state.frame };
}

test('144Hz 和 240Hz 的移动距离与 60Hz 相同', () => {
  const slow = fly(60, 2);
  for (const hz of [120, 144, 240]) {
    const fast = fly(hz, 2);
    assert.ok(
      Math.abs(fast.scroll - slow.scroll) < 1.2,
      `${hz}Hz 滚动 ${fast.scroll}，60Hz 滚动 ${slow.scroll}`,
    );
    assert.ok(
      Math.abs(fast.x - slow.x) < 6,
      `${hz}Hz 横坐标 ${fast.x}，60Hz 横坐标 ${slow.x}`,
    );
    assert.ok(Math.abs(fast.frame - slow.frame) <= 2, `${hz}Hz 走了 ${fast.frame} 步，60Hz 走了 ${slow.frame} 步`);
  }
});

test('高刷新回调仍带着 60Hz 时间戳时，移动不会跟着变快', () => {
  const slow = fly(60, 2);
  for (const hz of [120, 144, 240]) {
    const stuck = fly(hz, 2, 60);
    assert.ok(
      Math.abs(stuck.scroll - slow.scroll) < 1.2,
      `${hz}Hz 时间戳卡住时滚动 ${stuck.scroll}，60Hz 为 ${slow.scroll}`,
    );
    assert.ok(Math.abs(stuck.frame - slow.frame) <= 2);
  }
});

test('单帧间隔再长也只补回 100 毫秒，不会一次跳很远', () => {
  let wall = 0;
  const clock = createFrameClock({ maxCatchUpMs: 100, now: () => wall });
  clock.delta(0);
  wall = 500;
  const dt = clock.delta(500);
  assert.equal(dt, 100);
});
