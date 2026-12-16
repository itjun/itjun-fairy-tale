import { createCourse } from './course-parts.js';

export function buildSky(seed, stage) {
  const map = createCourse(seed, stage);
  const { ledge, mark, watch, flag, platform, course, gem, supply } = map;
  const island = (y, width = 8, gap = 2) => ledge(y, width, gap, 'island');
  const cloud = (y, width = 6, gap = 3) => ledge(y, width, gap, 'cloud');
  function wind(x, y, top, width) {
    course.winds.push({ x, y, top, width, phase: course.winds.length * 1.7 });
  }
  function aerie(p) {
    return platform(p.x, p.y + 5, 6, 'island', { isSecret: true });
  }
  course.returns = [];
  // 下方的回风把失足的人带回起跳口，云团到崖壁就结束。
  function updraft(top, width) {
    const base = map.height;
    wind(map.edge + width / 2, base - 4, top + 2.4, width);
    const pad = cloud(base - 2, width - 2, 1.2);
    course.returns.push({ x: pad.x, width: width + 7, y: pad.y - 2, retry: pad });
    return island(top, 11, 2);
  }

  map.start();
  const mill = map.edge;
  wind(mill, -1, 5.3, 6);
  wind(mill + 10, -1, 7.3, 6);
  gem(1, island(3, 7, 1.5)); island(5, 7, 3);
  platform(mill + 5, -1, 7, 'cloud');
  platform(mill + 15, 0, 7, 'cloud');
  watch(19, island(3)); gem(2, cloud(1)); watch(14, island(-1)); watch(20, island(-2));
  watch(4, island(0)); mark('风车起点', island(2, 10));

  watch(9, island(1)); flag(island(2)); gem(3, updraft(15, 14));
  watch(22, island(14)); gem(5, aerie(island(13)));
  watch(21, island(12)); gem(4, cloud(13)); watch(1, island(15));
  watch(15, island(16)); mark('红风袋岛', island(15, 12));

  wind(map.edge + 6, 9, 16, 8);
  course.winds.at(-1).cross = true;
  cloud(11, 5, 5); gem(6, cloud(8, 6, 4)); cloud(10, 6, 4);
  watch(24, island(12)); supply('medkit', island(11));
  watch(5, island(10)); gem(7, cloud(9)); watch(25, island(10));
  watch(23, island(12)); mark('紫风袋岛', island(9, 11));

  watch(26, island(9)); gem(8, cloud(6, 5)); watch(28, island(4));
  flag(island(3)); watch(10, island(5)); island(4);
  watch(27, island(3)); gem(9, cloud(2)); watch(6, island(3));
  mark('瀑布小岛', island(3, 11));
  course.waterfall = { x: map.edge - 5, y: 4 };
  gem(11, platform(course.waterfall.x, -1, 7, 'cloud', { isSecret: true }));

  watch(2, island(3)); supply('medkit', island(1)); gem(10, cloud(-1));
  watch(29, island(-2)); watch(16, island(-1)); gem(12, cloud(0));
  watch(17, island(1));
  const edge = map.edge;
  wind(edge + 5, -4, 9, 10);
  wind(edge + 26, 3, 17, 11);
  const rest = platform(edge + 19, 4, 6, 'cloud');
  const takeoff = { x: edge - 3, y: 1 };
  map.basin(edge, rest.x, -4, takeoff);
  map.basin(rest.x, edge + 43, -4, rest, takeoff);
  island(15, 9, 32);
  cloud(11);
  mark('画片谷岛', island(7, 12));

  watch(30, island(5)); flag(island(4)); gem(13, updraft(18, 17));
  watch(7, island(17)); gem(14, cloud(16)); watch(11, island(15));
  watch(31, island(16)); watch(18, island(17)); const peak = island(18, 11);
  gem(17, platform(peak.x + 3, 13, 6, 'island', { isSecret: true }));
  mark('彩翼峰', peak);

  wind(map.edge + 5, 10, 17, 6);
  cloud(13, 6, 5); gem(15, cloud(9, 6, 5)); cloud(10, 5, 4);
  watch(32, island(12)); island(11); watch(12, island(10));
  supply('medkit', island(9)); watch(33, island(8)); gem(16, cloud(9));
  watch(3, island(10)); mark('背风台', island(11));

  watch(34, island(9)); flag(island(8)); gem(18, cloud(6, 7, 5));
  watch(8, island(5)); watch(13, island(4)); gem(19, cloud(3)); watch(35, island(4));
  watch(36, island(5));
  const port = map.edge;
  wind(port + 6, 1, 14, 12);
  map.basin(port, port + 24, 0, { x: port - 3, y: 5 });
  mark('飞船港', island(5, 14, 24));

  return map.finish({
    bossArena, enemies: ['puff', 'umbrella', 'leaf'], originalCount: 3, patrolCount: 5,
    elites: { 21: 'big', 26: 'fast', 30: 'shield', 35: 'big' },
  });
}

function bossArena({ road, deck, arena, course, left, y }) {
  for (let i = 0; i < 4; i++) road(6, 'cloud');
  for (const side of [-1,1]) {
    const x = 12 + side * 8;
    deck(x, 3.2, 6, 'island', { islandSide: side });
    course.winds.push({ x:left+x, y:y-.2, width:5, top:y+9.6, side });
  }
  arena.cameraHeight = 6.3;
  return { homeX: 12, homeY: 3.2, size: 5.2 };
}
