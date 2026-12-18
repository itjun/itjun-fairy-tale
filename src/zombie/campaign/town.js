// 九关共用第十稿的世界坐标。入口与上一关的出口重合，不另设传送点。
// 两次守晶分别给本关招式和防守本领，随后拆塔，最后一波才出首领。
const journey = [
  {
    id: 0,
    name: '灯火广场',
    boss: '墨水大脚',
    skill: '墨点连爆',
    tower: '墨水炮楼',
    gifts: ['喷泉推手', '水泡护身'],
    gem: [
      [747, 544],
      [568, 448],
    ],
    fort: [494, 504],
    out: [420, 478, -1, 0],
    land: [
      407, 473, 446, 459, 535, 421, 616, 405, 633, 378, 626, 363, 734, 328, 767, 280, 805, 281, 831, 317, 982,
      371, 1038, 398, 1000, 467, 852, 546, 756, 598, 686, 597, 565, 554, 486, 525, 407, 498,
    ],
    holes: [
      [590, 487, 609, 459, 687, 417, 759, 395, 877, 380, 920, 399, 902, 438, 812, 486, 707, 513, 623, 509],
    ],
  },
  {
    id: 4,
    name: '萤火果园',
    boss: '果篮大脚',
    skill: '苹果雨',
    tower: '苹果树哨',
    gifts: ['脆苹果', '萤火披风'],
    gem: [
      [303, 427],
      [151, 454],
    ],
    fort: [243, 404],
    out: [365, 305, 0, -1],
    land: [
      436, 481, 408, 500, 381, 476, 362, 435, 322, 442, 281, 473, 199, 501, 133, 484, 100, 451, 128, 415, 181,
      391, 301, 369, 346, 352, 338, 296, 388, 293, 398, 354, 429, 386, 409, 425,
    ],
  },
  {
    id: 1,
    name: '风车麦田',
    boss: '铁翼大脚',
    skill: '风车十字斩',
    tower: '铁翼风车堡',
    gifts: ['顺风脚', '麦穗盾'],
    gem: [
      [217, 267],
      [199, 154],
    ],
    fort: [337, 140],
    out: [553, 223, 1, 0],
    land: [
      336, 321, 319, 299, 185, 281, 115, 245, 150, 216, 119, 182, 149, 143, 276, 80, 392, 92, 472, 120, 507,
      187, 565, 214, 562, 241, 478, 243, 397, 295, 389, 323,
    ],
    holes: [
      [214, 192, 273, 139, 316, 144, 250, 241, 215, 222],
      [293, 244, 344, 157, 400, 144, 450, 183, 444, 222, 355, 251],
    ],
  },
  {
    id: 2,
    name: '月亮钟楼',
    boss: '月牙大脚',
    skill: '钟摆三连',
    tower: '铜铃岗亭',
    gifts: ['钟声回响', '月光披肩'],
    gem: [
      [688, 225],
      [836, 205],
    ],
    fort: [930, 236],
    out: [1016, 220, 1, 0],
    land: [
      541, 207, 616, 209, 645, 171, 721, 152, 859, 169, 908, 188, 924, 222, 1003, 210, 1027, 192, 1035, 235,
      959, 258, 867, 262, 815, 277, 788, 311, 742, 301, 750, 267, 660, 251, 601, 235, 540, 242,
    ],
  },
  {
    id: 3,
    name: '水车磨坊',
    boss: '浪花大脚',
    skill: '水柱横扫',
    tower: '水轮弩塔',
    gifts: ['水涡', '露珠盾'],
    gem: [
      [1102, 182],
      [1280, 77],
    ],
    fort: [1421, 155],
    out: [1330, 296, 0, 1],
    land: [
      1000, 240, 1000, 201, 1057, 131, 1140, 91, 1200, 71, 1246, 78, 1326, 52, 1437, 77, 1474, 149, 1505, 242,
      1399, 267, 1351, 318, 1302, 312, 1320, 272, 1410, 230, 1443, 214, 1397, 185, 1373, 137, 1326, 101, 1270,
      123, 1222, 108, 1152, 131, 1178, 187, 1205, 211, 1150, 252, 1063, 247,
    ],
  },
  {
    id: 5,
    name: '星河双桥',
    boss: '铁链大脚',
    skill: '双桥夹击',
    tower: '锁链塔',
    gifts: ['桥头风', '铁索甲'],
    gem: [
      [1408, 379],
      [1093, 412],
    ],
    fort: [1403, 506],
    out: [1418, 579, 0, 1],
    land: [
      1299, 286, 1340, 282, 1357, 351, 1438, 318, 1503, 398, 1514, 465, 1471, 531, 1454, 592, 1391, 601, 1350,
      518, 1305, 508, 1219, 499, 1136, 519, 1051, 492, 997, 464, 1067, 370, 1138, 353, 1225, 335, 1314, 342,
    ],
    holes: [[1149, 388, 1228, 369, 1358, 390, 1320, 428, 1330, 463, 1230, 446, 1146, 463, 1178, 416]],
  },
  {
    id: 8,
    name: '灯塔海湾',
    boss: '探照灯大脚',
    skill: '追光炮',
    tower: '海螺瞭望塔',
    gifts: ['引航灯', '浮标护身'],
    gem: [
      [1374, 648],
      [1197, 711],
    ],
    fort: [1089, 751],
    out: [1035, 807, -1, 0],
    land: [
      1392, 564, 1447, 568, 1508, 630, 1491, 707, 1439, 715, 1423, 672, 1386, 654, 1341, 694, 1308, 722, 1198,
      782, 1105, 804, 1037, 838, 1009, 809, 1034, 716, 1124, 657, 1260, 625, 1335, 591,
    ],
  },
  {
    id: 7,
    name: '积木车站',
    boss: '汽笛大脚',
    skill: '列车冲线',
    tower: '汽笛塔',
    gifts: ['小火车', '站台护栏'],
    gem: [
      [891, 835],
      [647, 845],
    ],
    fort: [555, 819],
    out: [494, 780, -1, 0],
    land: [
      1056, 789, 1053, 840, 997, 873, 910, 894, 779, 915, 614, 906, 523, 865, 473, 802, 475, 742, 528, 736,
      562, 776, 675, 791, 838, 784, 951, 761, 934, 706, 1008, 703, 1015, 776,
    ],
    holes: [[815, 891, 825, 867, 941, 829, 994, 828, 944, 869]],
  },
  {
    id: 6,
    name: '星星乐园',
    boss: '礼花大脚',
    skill: '星星烟火',
    tower: '旋转马戏堡',
    gifts: ['转转圈', '星光护甲'],
    gem: [
      [379, 750],
      [268, 841],
    ],
    fort: [328, 674],
    out: [134, 826, -1, 0],
    land: [
      515, 808, 452, 862, 369, 900, 276, 913, 185, 891, 117, 850, 93, 799, 126, 765, 229, 776, 263, 737, 248,
      682, 322, 635, 418, 658, 480, 714, 510, 746,
    ],
  },
];
const start = [779, 562];
const styles = [
  ['每 4 秒击退前排', '每 9 秒挡一次伤害'],
  ['每 5 发追加 24 点伤害', '每 8 秒恢复 8 点血'],
  ['跑速提高 20%', '受到的伤害减少 25%'],
  ['每 4 次出手震晕小怪', '每 7 秒挡一次伤害'],
  ['普通僵尸减速 25%', '每 6 秒恢复 8 点血'],
  ['每 3 秒击退前排', '受到的伤害减少 35%'],
  ['出手快 20%', '每 6 秒挡一次伤害'],
  ['每 3 发追加 18 点伤害', '每 5 秒恢复 8 点血'],
  ['出手快 25%', '每 5 秒挡一次伤害'],
];
const point = ([x, y]) => ({ x, y }),
  span = (x, y) => Math.hypot(x, y / 0.75),
  dist = (a, b) => span(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const S = 3,
  N = 512,
  xy = (k) => ({ x: (k % N) * S + 1.5, y: Math.floor(k / N) * S + 1.5 });
const cell = (x, y) => Math.floor(x / S) + Math.floor(y / S) * N;
function inside(x, y, p) {
  let hit = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i])
      hit = !hit;
  }
  return hit;
}
function terrain(i) {
  const a = journey[i],
    entry = point(i ? journey[i - 1].out : start),
    exit = point(a.out);
  const bounds = a.land,
    xs = bounds.filter((_, n) => n % 2 === 0),
    ys = bounds.filter((_, n) => n % 2);
  const free = new Uint8Array(N * 342),
    cost = new Uint8Array(free.length),
    cells = [];
  function walk(x, y) {
    return (
      (inside(x, y, bounds) && !a.holes?.some((p) => inside(x, y, p))) ||
      dist({ x, y }, entry) < 18 ||
      dist({ x, y }, exit) < 19
    );
  }
  const left = Math.floor((Math.min(...xs) - 24) / S),
    top = Math.floor((Math.min(...ys) - 24) / S);
  const right = Math.ceil((Math.max(...xs) + 24) / S),
    bottom = Math.ceil((Math.max(...ys) + 24) / S);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const k = y * N + x,
        p = xy(k);
      if (
        !walk(p.x, p.y) ||
        !walk(p.x - 5, p.y) ||
        !walk(p.x + 5, p.y) ||
        !walk(p.x, p.y - 4) ||
        !walk(p.x, p.y + 4)
      )
        continue;
      cells.push(k);
      free[k] = 1;
    }
  for (const k of cells)
    for (const u of [2, 3, 5])
      if (!free[k - u] || !free[k + u] || !free[k - N * u] || !free[k + N * u]) cost[k] += 4;
  const ok = (x, y) => !!free[cell(x, y)];
  function nearest(p, links) {
    let best = -1,
      d = Infinity;
    for (const k of cells) {
      if (links && !links[k]) continue;
      const x = (k % N) * S + 1.5,
        y = Math.floor(k / N) * S + 1.5;
      const q = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (q < d) {
        d = q;
        best = k;
      }
    }
    return best;
  }
  function flood(goal) {
    const link = new Int32Array(free.length),
      weights = new Int32Array(free.length),
      q = [[goal]];
    link[goal] = goal;
    for (let n = 0; n < q.length; n++) {
      if (!q[n]) continue;
      for (const a of q[n]) {
        if (weights[a] !== n) continue;
        for (const y of [0, -N, N])
          for (const x of [-1, 0, 1]) {
            const b = a + x + y;
            if (!free[b] || !free[a + x] || !free[a + y]) continue;
            const w = n + (y ? (x ? 17 : 13) : 10) + cost[b];
            if (!link[b] || weights[b] > w) {
              link[b] = a;
              weights[b] = w;
              if (!q[w]) q[w] = [];
              q[w].push(b);
            }
          }
      }
    }
    return link;
  }
  const home = flood(nearest(entry));
  function path(from, to) {
    const dest = nearest(to, home),
      links = flood(dest),
      result = [];
    let k = nearest(from, home);
    if (dist(xy(k), from) > 1) result.push(xy(k));
    while (k !== dest && links[k]) {
      k = links[k];
      result.push(xy(k));
    }
    return result;
  }
  const targets = [...a.gem, a.fort, a.out].map((p) => xy(nearest(point(p), home)));
  return { entry, exit, ok, home, nearest, path, flood, targets, cells };
}

export { journey, start, styles, span, dist, clamp, xy, cell, terrain };
