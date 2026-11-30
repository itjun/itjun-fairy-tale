// 逻辑步进用的帧间隔。60Hz、120Hz、144Hz、240Hz 都必须走出同样的距离。
// 墙钟和 requestAnimationFrame 时间戳取更短的那个：高刷新屏上若回调按显示频率触发、
// 时间戳却仍按约 16.7ms 往前跳，直接累加时间戳会把移动放大到刷新率 / 60 倍。

export const LOGIC_STEP_MS = 1000 / 60;

export function createFrameClock({ maxCatchUpMs = 100, now = () => performance.now() } = {}) {
  let lastRaf = null;
  let lastWall = null;

  return {
    // 每个动画帧调用一次，返回这一帧可以累加的毫秒数。暂停时也要调用，避免把暂停时长存下来。
    delta(rafNow) {
      const wall = now();
      if (lastWall == null || !Number.isFinite(wall)) {
        lastRaf = Number.isFinite(rafNow) ? rafNow : wall;
        lastWall = wall;
        return 0;
      }
      const wallDt = wall - lastWall;
      const rafDt = Number.isFinite(rafNow) && Number.isFinite(lastRaf) ? rafNow - lastRaf : wallDt;
      lastRaf = Number.isFinite(rafNow) ? rafNow : wall;
      lastWall = wall;
      let dt = Number.isFinite(wallDt) && wallDt > 0 ? wallDt : 0;
      if (Number.isFinite(rafDt) && rafDt > 0 && rafDt < dt) dt = rafDt;
      if (dt > maxCatchUpMs) dt = maxCatchUpMs;
      return dt;
    },
    // 页面藏起来之后调用，下一帧从零开始，不把后台的时间补进动画。
    reset() {
      lastRaf = null;
      lastWall = null;
    },
  };
}
