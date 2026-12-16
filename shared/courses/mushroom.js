import { createCourse } from './course-parts.js';

export function buildMushroom(seed, stage) {
  const map = createCourse(seed, stage);
  const { ledge, platform, mark, watch, flag, gem, supply, hazard } = map;
  const grass = (y, width = 7) => ledge(y, width, 1.6, 'bank');
  const cap = (y, beat, width = 6) => ledge(y, width, 1.8, 'cap', { beat, isFlexible: true });
  function pocket(p) {
    return platform(p.x, p.y + 5.5, 6, 'bank', { isSecret: true });
  }

  // 伞边的斑点指向下一朵，落脚点决定弹射方向。高处折回，谷底不铺直通出口的草阶。
  map.course.springs = [];
  function spring(from, side, target, offset = 0) {
    map.course.springs.push(from);
    from.spring = { side, x: target.x + offset, y: target.y };
  }
  map.start();
  watch(19, grass(1)); gem(1, cap(-1, 0)); grass(1); watch(11, grass(2));
  gem(2, cap(0, 1)); watch(20, grass(2)); hazard('thorns', grass(2, 9));
  watch(1, grass(3)); mark('红菇草坡', grass(2));

  const wide = cap(2, 1, 9);
  gem(3, wide);
  const hill = ledge(10.5, 9, 11, 'bank');
  spring(wide, 1, hill);
  map.basin(wide.x - 5, hill.x + 4, -2, wide);
  watch(15, grass(9)); watch(21, grass(7));
  flag(grass(7)); cap(7, 2, 9); gem(6, pocket(grass(9)));
  watch(7, grass(10)); gem(4, cap(9, 1)); watch(22, grass(11));
  supply('medkit', grass(10)); watch(12, grass(9)); mark('宽伞山头', grass(10, 10));

  watch(23, grass(8)); gem(5, cap(6, 0, 5)); cap(4, 2, 5);
  watch(24, grass(3)); gem(7, grass(4)); watch(8, grass(5));
  supply('medkit', grass(4, 9)); hazard('thorns', grass(3, 9)); watch(2, grass(2)); mark('斑点坡', grass(1));

  watch(26, grass(0)); gem(8, cap(-2, 2)); watch(27, grass(-3)); flag(grass(-4));
  watch(16, grass(-5)); gem(9, grass(-3)); watch(25, platform(grass(-4).x, 1, 6, 'bank')); watch(9, grass(-6));
  const rim = grass(-5, 9);
  gem(13, pocket(rim));
  mark('金菇深洼', rim);

  const gold = cap(-5, 1, 10);
  const right = cap(3.5, 3, 9);
  const upper = platform(gold.x + 1, 12, 9, 'cap', { beat: 2, isFlexible: true });
  const top = ledge(20.5, 12, 1.8, 'bank');
  spring(gold, 1, right, -2.5);
  spring(right, -1, upper);
  const crown = platform(upper.x + 5, top.y, 17, 'bank');
  spring(upper, 0, crown, -5);
  gem(10, right); gem(11, upper);
  map.basin(gold.x - 6, top.x + 6, -9, gold);
  watch(3, grass(17)); grass(14); watch(29, grass(11));
  gem(12, cap(8, 2)); watch(28, grass(7)); supply('medkit', grass(5));
  watch(13, grass(6)); mark('三连弹', grass(6));

  gem(14, cap(5, 1)); watch(30, grass(7)); flag(grass(8)); watch(32, grass(9));
  cap(9, 3, 8); gem(15, cap(12, 2)); grass(14, 10);
  watch(4, grass(13)); watch(31, grass(12)); gem(16, cap(12, 2, 8));
  supply('medkit', grass(14, 9)); watch(14, grass(14)); const ridge = grass(14, 10);
  gem(20, platform(ridge.x + 1, 9, 6, 'bank', { isSecret: true }));
  mark('风车岭', ridge);

  watch(17, grass(11)); gem(17, cap(8, 2)); watch(35, grass(6)); cap(4, 0, 5);
  watch(33, grass(3)); grass(1); gem(18, cap(0, 3));
  watch(34, grass(-2)); supply('medkit', grass(-2)); mark('小菇漏斗', grass(-1));

  const lip = cap(-2, 2, 9);
  gem(19, lip);
  const above = platform(lip.x - 7, 6.5, 8, 'cap', { beat: 1, isFlexible: true });
  const flower = ledge(15, 9, 3, 'bank');
  spring(lip, -1, above);
  const petal = platform(above.x + 5, flower.y, 16, 'bank');
  spring(above, 0, petal, -5);
  map.basin(lip.x - 5, flower.x + 4, -6, lip);
  grass(11); watch(5, grass(8)); flag(grass(5));
  watch(10, grass(3)); hazard('thorns', grass(3, 10)); watch(36, grass(4));
  gem(21, cap(2, 1)); watch(18, grass(4)); gem(22, grass(5)); watch(6, grass(6));
  mark('花岸', grass(5, 11));

  return map.finish({
    bossArena, enemies: ['round', 'mushroom', 'burrow'], originalCount: 6, patrolCount: 4,
    elites: { 21: 'big', 25: 'fast', 30: 'shield', 36: 'big' },
  });
}

function bossArena({ road, deck, arena }) {
  road(5, 'bank');
  for (const width of [4, 5, 5]) road(width, 'cap', { soft: true });
  road(5, 'bank');
  deck(3, 2.4, 4, 'cap');
  deck(7, 4.7, 3.8, 'cap', { beat: 1 });
  arena.capId = deck(14, 5.4, 8, 'cap', { pivot: true, beat: 2 }).id;
  deck(21.6, 4, 4.8, 'bank');
  return { homeX: 16.2, homeY: 5.4, size: 4.4 };
}
