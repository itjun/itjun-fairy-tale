// 逻辑是 60Hz，画面跟着显示器走。镜头已经在两步之间补间；
// 椰子、木筏、小怪如果还停在新的一步上，就会相对地面弹一下。

export function blendMotion(prev, next, alpha) {
  if (typeof prev !== 'number' || typeof next !== 'number') return next;
  if (Math.abs(next - prev) > 24) return next;
  return prev + (next - prev) * alpha;
}

export function screenOf(prevWorld, world, prevCam, cam, alpha) {
  return blendMotion(prevWorld, world, alpha) - blendMotion(prevCam, cam, alpha);
}
