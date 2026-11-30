// 五星红旗：旗面 3∶2（30×20 单位），大星在左上，四颗小星各以一角对准大星。
// 战机机身贴花（Canvas）和界面里的小旗（SVG）共用同一套星位，保证两边一致。
export const FLAG_RED = '#de2910';
export const FLAG_GOLD = '#ffde00';
export const FLAG_WIDTH = 30;
export const FLAG_HEIGHT = 20;

const BIG = { cx: 5, cy: 5, r: 3 };
const SMALL_R = 1;
const SMALL_CENTERS = [
  [10, 2],
  [12, 4],
  [12, 7],
  [10, 9],
];

/** 一颗五角星的 10 个顶点；rot 是第一个尖角相对正上方的顺时针弧度。 */
export function starPoints(cx, cy, r, rot = 0) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + rot + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.382 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}

/** 五颗星：小星的一个尖角指向大星中心。 */
export function flagStars() {
  const stars = [{ cx: BIG.cx, cy: BIG.cy, r: BIG.r, rot: 0 }];
  for (const [cx, cy] of SMALL_CENTERS) {
    // 尖角朝向大星的方向：从小星指向大星的角度，减去「正上方」的基准。
    const toBig = Math.atan2(BIG.cy - cy, BIG.cx - cx);
    stars.push({ cx, cy, r: SMALL_R, rot: toBig + Math.PI / 2 });
  }
  return stars;
}

/** 在 Canvas 上画一面旗，左上角 (x, y)，宽 width，高度按 3∶2。 */
export function paintFlag(g, x, y, width) {
  const k = width / FLAG_WIDTH;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = FLAG_RED;
  g.fillRect(0, 0, FLAG_WIDTH, FLAG_HEIGHT);
  g.fillStyle = FLAG_GOLD;
  for (const star of flagStars()) {
    g.beginPath();
    starPoints(star.cx, star.cy, star.r, star.rot).forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fill();
  }
  g.restore();
}
