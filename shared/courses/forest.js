import { createCourse } from './course-parts.js';

export function buildForest(seed, stage) {
  const map = createCourse(seed, stage);
  const { course, ledge, platform, flag, mark, watch, gem, hazard, supply } = map;
  const bank = (y, width = 8, gap = 1.6) => ledge(y, width, gap, 'root');
  const branch = (y, width = 6) => ledge(y, width, 1.8, 'branch');
  function treeHouse(trunk, isSecret = false) {
    platform(trunk.x - 2, trunk.y + 3, 4.6, 'branch');
    return platform(trunk.x, trunk.y + 6, 6, 'house', { isSecret });
  }
  course.vines = [];
  // 藤根只固定在背景树冠，不在空中额外铺可站立的平台。
  function vine(length, height, gap, surface = 'branch') {
    const edge = map.edge, base = map.height;
    const x = edge + 2.3 + length * Math.sin(.82);
    const y = map.height + 5.1 + length * Math.cos(.82);
    const shore = ledge(height, 10, gap, surface);
    course.vines.push({ x, y, length, shore });
    map.basin(edge, edge + gap, Math.min(height, y - length - 4) - 2, { x: edge - 3.5, y: base });
    return shore;
  }

  map.start();
  vine(8, 2, 17, 'stump');
  gem(1, bank(1)); watch(11, bank(1.8)); watch(19, ledge(2, 7, 2, 'stump'));
  treeHouse(bank(0, 10));
  watch(20, branch(2)); gem(2, ledge(2, 9, 0, 'bridge')); watch(1, bank(1));
  mark('林口浅溪', bank(2, 10));

  watch(7, bank(-1, 10)); gem(3, branch(-4)); flag(bank(-4, 9));
  watch(22, ledge(-6, 7, 2, 'stump')); watch(15, bank(-7));
  hazard('thorns', bank(-6, 9)); watch(21, branch(-4)); gem(4, branch(-3));
  const falls = bank(-5);
  watch(8, falls);
  gem(5, treeHouse(falls, true));
  course.waterfall = { x: falls.x, y: falls.y }; mark('瀑布石阶', bank(-4, 9));

  watch(12, branch(-8)); gem(6, ledge(-11, 5, 2, 'stump')); watch(23, bank(-14));
  supply('medkit', bank(-14, 7, 0)); watch(2, bank(-13));
  gem(7, branch(-11)); watch(24, bank(-12)); mark('溪心小树', bank(-12, 9, 0));

  gem(8, vine(10, -10, 20));
  watch(26, bank(-9)); watch(27, ledge(-7, 7, 1.6, 'stump')); flag(bank(-5, 9));
  watch(9, branch(-3)); const arch = ledge(-3, 10, 0, 'bridge');
  gem(9, arch);
  gem(11, platform(arch.x, -8, 7, 'branch', { isSecret: true })); watch(16, branch(-4));
  watch(25, bank(-5)); mark('拱形树根', bank(-3));

  watch(3, branch(-1)); gem(10, branch(1)); watch(29, bank(3));
  treeHouse(bank(2, 11)); supply('medkit', branch(4));
  watch(17, branch(5)); gem(12, ledge(5, 11, 0, 'bridge')); watch(28, bank(4));
  mark('林脊树屋', ledge(4, 8, 1.6, 'house'));

  watch(13, bank(1)); flag(bank(0)); watch(32, branch(-2)); gem(13, bank(-4, 11));
  watch(30, ledge(-5, 7, 2, 'stump')); hazard('thorns', bank(-5, 10));
  watch(4, branch(-4)); gem(14, branch(-2));
  course.vines.push({ x: map.edge + 6, y: 7, length: 6 }); watch(31, bank(-1));
  supply('medkit', bank(-1, 8, 0));
  mark('蕨叶浅谷', bank(-3));

  watch(10, bank(-6)); gem(15, branch(-9)); watch(33, bank(-11, 9)); flag(bank(-11, 8, 0));
  const log = vine(12, -10, 21, 'bridge'); gem(16, log);
  gem(17, platform(log.x - 1.5, -15, 6, 'branch', { isSecret: true }));
  vine(8, -8, 17); watch(18, bank(-9.5)); watch(34, bank(-7));
  mark('溪上倒木', ledge(-8, 10, 2, 'bridge'));

  bank(-8); watch(5, branch(-6)); watch(35, bank(-4)); gem(18, branch(-2));
  watch(14, bank(0)); treeHouse(bank(1, 10));
  supply('medkit', branch(3)); watch(36, bank(2)); gem(19, branch(1));
  watch(6, bank(2)); ledge(2, 10, 0, 'root', { slope: .2 });
  mark('叠层树崖', bank(5, 9));

  return map.finish({
    bossArena, enemies: ['jelly', 'leaf', 'squirrel'], originalCount: 6, patrolCount: 4,
    elites: { 21: 'big', 25: 'fast', 30: 'shield', 35: 'big' },
  });
}

function bossArena({ road, deck, course, left, y }) {
  road(5, 'root');
  for (let i = 0; i < 3; i++) road(4, 'stump');
  road(7, 'root');
  const shore = deck(15, 5.4, 10, 'bridge');
  course.vines.push({ x: left + 8, y: y + 10.5, length: 7, shore, inArena: true });
  return { homeX: 21, homeY: 0, size: 6.6 };
}
