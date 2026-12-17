// 坐标取脚底，单位为画纸上的像素。场景、寻路和碰撞都读这里的地形。
export const width = 4800,
  height = 3240;
export const districts = [
  ['风车麦田', '顺着落叶往右跑，风会推你一把'],
  ['月亮钟楼', '踩响金铃，小僵尸会晕一会儿'],
  ['水车磨坊', '绕开浅水，让追兵蹚水'],
  ['萤火果园', '绕着苹果树跑，把僵尸引成一排'],
  ['灯火广场', '按住攻击，边跑边捡星星'],
  ['星河双桥', '这座桥堵了，就换另一座'],
  ['星星乐园', '踩蹦床，越过小僵尸'],
  ['积木车站', '从两节玩具车厢中间穿过去'],
  ['灯塔海湾', '退潮后，沿着湿沙抄近路'],
];
export const district = p => Math.floor(p.y / 1080) * 3 + Math.floor(p.x / 1600);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const bridges = [1350, 1900];
export const bell = { x: 2410, y: 630 };
export const spring = { x: 800, y: 2730 };
export const streamY = x => 575 + 45 * Math.cos(x / 110);
export const tide = t => (1 - Math.cos(t * 0.53)) / 2;
export const shore = (y, t) => 4620 - Math.max(0, y - 2350) * 0.65 - 205 * tide(t) + 32 * Math.sin(y / 78);
export const isWindy = t => t % 8 < 6;
export const isFlowing = t => t % 10 < 7;
export const inWind = (p, t = 0) => isWindy(t) && p.x > 420 && p.x < 1480 && Math.abs(p.y - 600) < 102;
export const inWater = (p, t = 0) => isFlowing(t) && p.x > 3240 && p.x < 4040 && Math.abs(p.y - streamY(p.x)) < 54;
export const scenery = [];
function place(name, x, y, size, rx, ry) {
  scenery.push({ name, x, y, size, rx, ry });
}
// 麦垛之间留一条东西风道，钟楼下两座花坛夹着金铃。
place('mill', 480, 380, 415, 164, 86);
for (const [x, y] of [
  [1050, 325],
  [1360, 825],
  [650, 905],
  [220, 775],
])
  place('hay', x, y, 202, 83, 58);
place('clock', 2170, 410, 385, 154, 89);
place('cottage', 2840, 310, 258, 111, 65);
for (const [x, y] of [
  [1980, 695],
  [2810, 670],
  [2580, 955],
  [1800, 250],
  [3010, 918],
])
  place('flowers', x, y, 204, 91, 53);
place('wheel', 4030, 489, 422, 185, 108);
place('pink', 3390, 330, 257, 108, 65);
place('cottage', 4510, 355, 288, 125, 76);
place('flowers', 3630, 890, 215, 92, 58);
// 中街，两边都有回路。
for (const [x, y] of [
  [390, 1350],
  [1020, 1590],
  [430, 1940],
  [1240, 2050],
  [1340, 1200],
])
  place('apples', x, y, 327, 142, 85);
place('duck', 2140, 1660, 323, 136, 89);
for (const [x, y] of [
  [1820, 1320],
  [2850, 1320],
  [1850, 2090],
  [2920, 2070],
])
  place('cottage', x, y, 265, 108, 70);
for (const [x, y] of [
  [1980, 1330],
  [2760, 1960],
  [2610, 1310],
  [3370, 1460],
  [3530, 2020],
  [4390, 1460],
  [4390, 2050],
  [1510, 1800],
  [703, 1480],
  [1670, 722],
  [2130, 885],
  [2940, 450],
  [1080, 2480],
  [2950, 2870],
])
  place('lamp', x, y, 86, 24, 19);
place('flowers', 2460, 1280, 177, 80, 46);
place('flowers', 2420, 2060, 195, 87, 49);
for (const [x, y] of [
  [3600, 1170],
  [3500, 1690],
  [4470, 1730],
  [4600, 1140],
  [3190, 2130],
  [4540, 2190],
])
  place('pink', x, y, 263, 108, 64);
// 南街，玩具列车的两个开口正对广场和乐园。
place('fair', 380, 2540, 411, 178, 100);
place('carousel', 1270, 2940, 322, 131, 76);
place('flowers', 980, 3110, 226, 94, 55);
place('cottage', 1250, 2360, 250, 107, 65);
place('train', 1870, 2630, 445, 198, 62);
place('coach', 2210, 2630, 212, 98, 56);
place('coach', 2640, 2630, 227, 104, 59);
place('coach', 2870, 2630, 227, 104, 59);
place('cottage', 1990, 3080, 270, 117, 67);
place('flowers', 2720, 3000, 212, 88, 53);
place('beacon', 4000, 2570, 265, 111, 66);
place('pink', 3340, 3050, 263, 106, 61);
place('flowers', 3540, 2450, 188, 77, 45);

export function solid(x, y, margin = 0) {
  if (x < 55 || y < 55 || x > width - 55 || y > height - 55) return true;
  if (
    x > 3870 - margin &&
    x < 4160 + margin &&
    y > 440 - margin &&
    y < 2220 + margin &&
    !bridges.some(b => Math.abs(y - b) < 84 - margin)
  )
    return true;
  if (y >= 2220 && x > shore(y, 0)) return true;
  return scenery.some(o => Math.abs(x - o.x) < o.rx + 25 + margin && Math.abs(y - o.y) < o.ry + 25 + margin);
}
export function move(p, dx, dy) {
  if (!solid(p.x + dx, p.y)) p.x += dx;
  if (!solid(p.x, p.y + dy)) p.y += dy;
}

// 每当玩家跨过一格才重建距离表，全镇追兵共用。能直达时直接追脚底。
const cell = 40,
  cols = width / cell,
  count = (cols * height) / cell;
const cx = i => ((i % cols) + 0.5) * cell,
  cy = i => (Math.floor(i / cols) + 0.5) * cell;
const index = p => Math.floor(p.x / cell) + Math.floor(p.y / cell) * cols;
const open = Uint8Array.from({ length: count }, (_, i) => !solid(cx(i), cy(i), 5));
const costs = new Int16Array(count),
  queue = new Int16Array(count);
const edges = [1, -1, cols, -cols];
let origin = -1;
function updatePath(p) {
  if (origin === index(p)) return;
  origin = index(p);
  costs.fill(32000);
  costs[origin] = 0;
  queue[0] = origin;
  let end = 1;
  for (let head = 0; head < end; head++) {
    const a = queue[head];
    for (const d of edges) {
      const b = a + d;
      if (open[b] && costs[b] === 32000) {
        costs[b] = costs[a] + 1;
        queue[end++] = b;
      }
    }
  }
}
export function toward(enemy, p) {
  const steps = Math.ceil(distance(enemy, p) / 17);
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    if (!solid(enemy.x + (p.x - enemy.x) * k, enemy.y + (p.y - enemy.y) * k, 4)) continue;
    updatePath(p);
    const at = index(enemy);
    let best = at;
    for (const d of edges) if (costs[at + d] < costs[best]) best = at + d;
    return { x: cx(best), y: cy(best) };
  }
  return p;
}
