import { at, centers, distance, roads, signs, tile, width, height } from './town.js';

// 沿九区插画的屋檐勾出立面。坐标与地形共用 500 × 282 的画纸，桥面和台阶仍在地面层。
const outlines = [
  [
    [54,21,69,7,88,23,104,6,123,21,104,39,122,59,113,69,107,68,108,82,88,88,66,81,67,68,58,70,53,58,71,39],
    [377,46,401,21,432,1,451,8,473,32,468,63,450,75,435,73,430,54,407,53,401,70,379,67],
  ],
  [
    [192,0,308,0,303,39,276,52,220,51,193,39],
    [66,0,120,0,128,17,92,28,64,19],
    [0,28,13,27,31,43,28,66,14,78,0,75],
    [457,47,484,32,500,32,500,96,486,96,463,78],
    [0,165,31,153,51,166,49,194,22,214,0,206],
    [73,216,104,186,112,177,153,197,149,228,105,246,77,236],
    [128,224,160,204,188,198,209,214,203,252,159,276,127,257],
    [27,267,50,232,89,216,110,237,90,271,57,282,27,282],
    [94,282,107,252,140,244,167,264,175,282],
    [265,197,292,175,318,192,320,225,290,243,266,227],
    [299,220,333,197,366,213,369,249,338,269,304,245],
    [328,282,342,261,372,246,406,263,414,282],
    [399,254,424,234,460,227,487,209,500,212,500,282,409,282],
  ],
  [
    [15,47,43,32,52,10,76,0,126,0,149,32,147,62,131,78,105,79,90,71,81,79,19,74],
  ],
  [],
  [
    [0,29,10,25,24,4,46,0,50,10,27,35,21,59,0,61],
    [54,6,84,0,126,0,122,15,91,33,69,29],
    [162,22,176,0,216,0,219,14,216,47,186,49,164,43],
    [287,33,299,4,324,0,345,14,373,29,369,60,350,67,308,54,286,44],
    [396,19,413,0,448,0,442,25,413,43,395,42],
    [464,56,477,40,500,35,500,80,476,83,463,72],
    [0,101,25,90,39,109,28,138,0,150],
    [147,80,195,61,213,72,205,94,173,110,152,106],
    [123,131,146,112,167,121,159,146,143,155,125,145],
    [263,75,271,59,307,69,310,86,300,103,267,97],
    [305,106,320,90,351,104,349,128,331,139,306,125],
    [311,161,330,145,357,159,354,179,333,192,314,183],
    [398,155,422,135,445,150,441,172,421,184,398,174],
    [468,193,483,174,500,166,500,221,474,219],
    [370,244,388,222,419,225,446,245,441,263,405,280,376,271],
    [194,119,206,100,216,97,216,87,228,83,234,95,249,103,257,119,247,133,222,137,203,131],
  ],
  [
    [90,44,111,21,137,30,139,51,109,65,93,57],
    [67,105,91,84,124,97,123,119,93,134,73,126],
    [340,42,348,26,365,20,390,36,382,61,367,69,345,59],
    [401,157,418,134,452,148,451,183,429,188,406,178],
    [248,210,272,190,305,208,303,231,279,245,250,231],
  ],
  [
    [49,39,59,13,81,3,104,4,128,23,135,50,127,73,86,84,55,66],
    [130,61,146,49,162,59,157,76,137,82],
    [363,88,393,65,421,79,426,95,413,117,383,121,362,111],
  ],
  [
    [132,45,168,39,172,16,215,15,240,3,260,12,304,17,314,42,306,74,269,74,257,58,230,58,223,74,140,74],
    [362,47,411,19,459,6,482,37,486,69,466,86,436,79,425,64,388,71],
  ],
  [
    [221,106,235,91,260,85,261,72,271,60,280,61,289,74,289,105,295,118,277,129,258,121,247,128,222,122],
  ],
  [
    [420,40,446,25,463,26,465,4,490,0,500,0,500,83,463,86,427,67],
  ],
];

export const facades = outlines.flatMap((paths, zone) => paths.map((path, j) => {
  const xs = path.filter((_, k) => k % 2 === 0), ys = path.filter((_, k) => k % 2);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(...xs) - left, h = Math.max(...ys) - top;
  return { id: 'building' + zone + '-' + j, zone, path, left, top, w, h, ...at(zone, left + w / 2, top + h / 2) };
}));

// 地砖和花圃留在屋子下面，转动镜头时不会露出第二个屋顶。只在载入时拆一次。
export function separateBuildings(images, zone, ground, paper, shrubs) {
  const image = images['area' + zone];
  const sx = image.width / 500, sy = image.height / 282;
  ground.save();
  ground.scale(sx, sy);
  for (const b of facades) {
    if (b.zone !== zone) continue;
    const shape = new Path2D();
    for (let i = 0; i < b.path.length; i += 2) shape.lineTo(b.path[i], b.path[i + 1]);
    shape.closePath();
    if (b.id !== 'building1-0') {
      images[b.id] = paper(Math.ceil(b.w * sx), Math.ceil(b.h * sy), c => {
        c.scale(sx, sy);
        c.translate(-b.left, -b.top);
        c.clip(shape);
        c.filter = 'blur(5px)';
        c.fill(shape);
        c.filter = 'none';
        c.globalCompositeOperation = 'source-in';
        c.drawImage(image, 0, 0, 500, 282);
      });
    }
    ground.save();
    ground.clip(shape);
    if (zone === 4 && b.top > 55 && b.top < 160 && b.left > 95 && b.left < 360) {
      // 集市和喷泉下方延续广场本身的鹅卵石。
      for (let x = b.left; x < b.left + b.w; x += 27)
        for (let y = b.top; y < b.top + b.h; y += 23)
          ground.drawImage(image, 214 * sx, 150 * sy, 27 * sx, 23 * sy, x, y, 27, 23);
    } else {
      ground.fillStyle = '#819832';
      ground.fill(shape);
      for (let x = b.left; x < b.left + b.w + 12; x += 15)
        for (let y = b.top; y < b.top + b.h + 12; y += 15)
          ground.drawImage(shrubs[(x + y) % shrubs.length], x - 21, y - 21, 42, 42);
    }
    ground.restore();
  }
  if (zone === 7) {
    // 西端车棚下面原本画有静止的火车。沿相邻铁轨铺回去，避免转向时与进站列车重叠。
    ground.drawImage(image, 171 * sx, 171 * sy, 145 * sx, 50 * sy, 21, 171, 148, 50);
  }
  ground.restore();
}

export function buildings(sprite, state) {
  const c = Math.cos(state.angle), h = Math.sin(state.angle);
  for (const b of facades) {
    // 钟楼在底图顶端被截断，直接用同一座钟楼的完整立绘。
    const isClock = b.id === 'building1-0';
    const w = isClock ? 376 : b.w * 4, height = isClock ? 410 : b.h * 4;
    const dy = isClock ? -100 : 0;
    const x = state.player.x - b.x, y = state.player.y - b.y;
    const isNear = Math.abs(x * c + y * h) < w * 0.42 && Math.abs(y * c - x * h - dy) < height * 0.42;
    sprite('shadow', b, 0, dy + height * 0.38, w, height * 0.34);
    sprite(isClock ? 'clock' : b.id, b, 0, dy, w, height, 0, isNear ? 0.6 : 1);
  }
}

// 把沿海地形与种植共用的海岸线保留在世界坐标内。
export function coastline(c) {
  c.moveTo(0, 13150);
  c.lineTo(8200, 12140);
  c.bezierCurveTo(9400, 11480, 10500, 11980, 11380, 12000);
  c.lineTo(12050, 11550);
  c.quadraticCurveTo(12800, 10600, 13620, 11780);
  c.lineTo(14550, 11600);
  c.quadraticCurveTo(14980, 10600, 16140, 10760);
  c.quadraticCurveTo(16700, 10670, 16800, 9740);
  c.lineTo(width, 8440);
  c.lineTo(width, height + 350);
  c.closePath();
}

export const roadside = [];
export const medallions = [];
const blocks = new Map();
function nearby(x, y, radius, visit) {
  for (let row = Math.floor((y - radius) / 800); row <= (y + radius) / 800; row++) {
    for (let col = Math.floor((x - radius) / 800); col <= (x + radius) / 800; col++) {
      const items = blocks.get(row * 100 + col);
      if (items && visit(items)) return true;
    }
  }
  return false;
}
function place(id, x, y, w) {
  if (x < 0 || x > width || y < 0 || y > height || tile(x, y)) return;
  if (centers.some(c => Math.abs(x - c.x) < 960 && Math.abs(y - c.y) < 525)) return;
  if (signs.some(p => distance(p, { x, y }) < 175)) return;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    if (tile(x + Math.cos(a) * w * 0.43, y + Math.sin(a) * w * 0.43)) return;
  }
  const item = { id, x, y, w };
  if (nearby(x, y, 220, group => group.some(p => distance(p, item) < (p.w + w) * 0.42))) return;
  const key = Math.floor(y / 800) * 100 + Math.floor(x / 800);
  if (!blocks.has(key)) blocks.set(key, []);
  blocks.get(key).push(item);
  roadside.push(item);
}
function plant(x, y, k) {
  if (y < 4300 && x < 6400) return ['hay', 'flowers', 'apples'][k % 3];
  if (y > 9000 || x > 11600) return ['pink', 'flowers', 'flowers'][k % 3];
  return ['apples', 'pink', 'pink', 'apples', 'flowers'][k % 5];
}
// 沿路累计距离，避免在连续短弯道上漏掉路灯和花坛。
for (const { points, r } of roads) {
  let next = 128, k = 0;
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1], b = points[j], n = distance(a, b);
    if (!n) continue;
    const dx = (b.x - a.x) / n, dy = (b.y - a.y) / n;
    for (; next < n; next += 122, k++) {
      const x = a.x + dx * next, y = a.y + dy * next;
      if (k % 9 === 4 && !centers.some(c => Math.abs(x - c.x) < 1080 && Math.abs(y - c.y) < 620))
        medallions.push({ x, y, r: r * 0.42 });
      for (const side of [-1, 1]) {
        const pattern = k + (side > 0 ? 3 : 0);
        const isLamp = pattern % 6 === 0;
        const offset = side * (r + (isLamp ? 57 : 78));
        const id = isLamp ? 'lamp' : pattern % 2 ? 'flowers' : plant(x, y, pattern);
        const size = isLamp ? 64 : pattern % 2 ? 99 : 142;
        place(id, x - dy * offset, y + dx * offset, size);
        if (pattern % 4 === 0) {
          const d = side * (r + 285);
          place(pattern % 12 === 0 ? 'cottage' : plant(x, y, pattern + 1), x - dy * d, y + dx * d, 236);
        }
      }
    }
    next -= n;
  }
}

export function streetView(images) {
  const sea = new Path2D();
  coastline(sea);
  const c = document.createElement('canvas').getContext('2d');
  const coast = new Set(roadside.filter(p => p.y > 8400 && c.isPointInPath(sea, p.x, p.y)));
  return (sprite, player, radius, depth) => {
    const visible = [];
    nearby(player.x, player.y, radius, group => {
      for (const p of group) if (!coast.has(p) && distance(player, p) < radius) visible.push(p);
    });
    for (const p of visible.sort(depth)) {
      const h = p.w * images[p.id].height / images[p.id].width;
      sprite('shadow', p, 0, 0, p.w, p.w * 0.28);
      sprite(p.id, p, 0, -h * 0.36, p.w, h);
    }
  };
}
