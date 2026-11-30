// F 无人机雷达：从机身向四周连发几道 WiFi 图标那样的水波纹，波前扫到的敌人吃一记重伤，
// 波圈内的敌弹全部消除。几何只在这里算一次，战场、说明书演示和玩法判定共用。

export const RADAR = {
  speed: 4.4, // 波前每步外扩的像素
  gap: 24, // 两道波之间隔多少步
  waves: 4, // 一次放几道
  maxR: 300, // 超过战场对角线，扫满全屏
  arcSpan: 1.05, // 每段弧约 60°，四个方向各一段，留出缺口才像 WiFi
};

/** 当前所有在外扩的波：r 是波前半径，prev 是上一步的半径（用来判断「这一步刚扫过」）。 */
export function radarWaves(age) {
  const waves = [];
  for (let k = 0; k < RADAR.waves; k++) {
    const a = age - k * RADAR.gap;
    if (a <= 0) break;
    const r = a * RADAR.speed;
    if (r > RADAR.maxR) continue;
    waves.push({ k, r, prev: a === 1 ? -Infinity : r - RADAR.speed });
  }
  return waves;
}

/** 一道波画成几段弧：四个方向各三条（外粗内细，像 WiFi 图标的三格信号），隔一道波转 45°，让缺口错开。 */
export function radarArcs(wave, age) {
  const fade = Math.min(1, wave.r / RADAR.maxR);
  const turn = (wave.k % 2) * (Math.PI / 4) + age * 0.012;
  const arcs = [];
  for (let i = 0; i < 4; i++) {
    const mid = turn + (i * Math.PI) / 2;
    for (const [scale, width] of [
      [1, 4 - 1.6 * fade],
      [0.82, 3.2 - 1.3 * fade],
      [0.64, 2.6 - 1.1 * fade],
    ]) {
      if (wave.r * scale < 6) continue;
      arcs.push({
        r: wave.r * scale,
        from: mid - RADAR.arcSpan / 2,
        to: mid + RADAR.arcSpan / 2,
        width,
        inner: scale < 1,
      });
    }
  }
  return arcs;
}
