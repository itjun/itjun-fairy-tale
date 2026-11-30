import test from 'node:test';
import assert from 'node:assert/strict';
import { screenOf } from '../src/adventure-island/motion.js';

test('椰子和小怪跟着镜头补间，逻辑帧交界不会在屏幕上弹一下', () => {
  const prevCam = 20;
  const cam = 21.6;
  const prevCoconut = 80;
  const coconut = 86;
  const endOfStep = screenOf(prevCoconut, coconut, prevCam, cam, 1);
  const startOfNext = screenOf(coconut, coconut + 6, cam, cam + 1.6, 0);
  assert.ok(Math.abs(endOfStep - startOfNext) < 1e-9, `交界处应连续，实际从 ${endOfStep} 跳到 ${startOfNext}`);

  const snapped = (coconut + 6) - cam;
  assert.ok(Math.abs(snapped - startOfNext) > 1, '不补间时，新位置会在旧镜头上突然出现');
});
