import { createCourse } from './course-parts.js';

export function buildCave(seed, stage) {
  const map = createCourse(seed, stage);
  const { ledge, platform, mark, watch, flag, gem, course, hazard, supply } = map;
  const rock = (y, width = 7, gap = 1.6) => ledge(y, width, gap, 'rock');
  const crystal = (y, width = 7) => ledge(y, width, 1.8, 'crystal');
  const hidden = p => platform(p.x, p.y + 5, 6, 'crystal', { isSecret: true });
  function ice(y) {
    const p = rock(y, 9);
    hazard('icicle', p, { y: y + 4.2, period: 3.1, warning: 1.15, active: .7 });
  }
  course.rivers = [];
  function river(level, heights, fall) {
    const x = map.edge;
    const sand = heights.map(h => ledge(h, 11, 4, 'sand'));
    course.rivers.push({ x, end: map.edge + 4, y: level, sand, fall });
    return sand;
  }
  function light(x, y, nextX, nextY) {
    const star = { x, y, nextX, nextY };
    course.lights.push(star);
    return star;
  }

  // 沙尾飞出的高度够不到井口。错过光圈就顺着井底回流到同一片沙。
  function starWell(bank, height) {
    const x = map.edge;
    // 一直按右也要接住沙尾飞出的最远落点，回水湾延伸到岩架下面。
    course.rivers.at(-1).end = x + 24;
    const shelf = ledge(height, 9, 13, 'crystal');
    course.rivers.at(-1).light = light(x + 6, bank.y + 5.3, shelf.x, height);
    return shelf;
  }

  map.start();
  river(-4, [-2], 6);
  rock(-1, 8, 4);
  const entrance = map.edge + 3.5;
  light(entrance, 3, entrance + 7, 5);
  light(entrance + 7, 5, entrance + 14, 7);
  gem(1, rock(-1, 6)); watch(4, rock(-2)); rock(-2);
  platform(entrance + 14, 7, 6, 'crystal');
  platform(entrance + 16, 3, 4, 'rock');
  watch(19, crystal(-1)); gem(2, rock(1)); watch(20, rock(2)); watch(9, rock(1));
  mark('天光入口', crystal(-3));

  watch(22, rock(-2)); ice(-5); watch(14, crystal(-7)); gem(3, rock(-8, 10));
  flag(rock(-9)); watch(21, rock(-10)); supply('medkit', rock(-8));
  watch(1, crystal(-6)); const alcove = hidden(rock(-6));
  gem(5, alcove);
  course.curtain = { x: alcove.x, y: alcove.y }; gem(4, rock(-7));
  watch(15, rock(-8)); mark('瀑布凹台', rock(-9, 9));

  // 水帘下有回头落脚的岩台，桥洞在下一层。
  const lip = map.edge;
  platform(lip - 4, -12, 7, 'crystal');
  platform(lip - 8, -16, 6, 'rock');
  watch(24, rock(-13)); gem(6, rock(-16)); watch(5, rock(-17));
  const shoals = river(-19, [-17, -16, -17], 12);
  gem(7, platform(shoals[1].x, -11, 5, 'crystal'));
  watch(25, rock(-17, 8, 4)); watch(23, crystal(-16));
  mark('金沙暗河', rock(-17));

  watch(26, rock(-18)); gem(8, crystal(-19)); watch(10, rock(-20)); ice(-20);
  watch(27, rock(-19)); watch(16, crystal(-18)); supply('medkit', rock(-19));
  watch(6, rock(-20)); gem(9, rock(-19)); flag(rock(-19, 10, 0));
  mark('井底沙坡', rock(-19, 7, 0));

  const [ramp] = river(-21, [-19], 6);
  const shelf = starWell(ramp, -8);
  const shaft = shelf.x;
  light(shaft, -5, shaft - 6, -2);
  light(shaft - 6, -1, shaft + 5, 1);
  course.walls.push({ x: shaft + 10, y: -8, top: 2 });
  gem(11, platform(shaft - 6, -2, 5, 'crystal', { isSecret: true }));
  watch(17, rock(-6)); rock(-4); gem(10, crystal(-2));
  rock(-1); watch(28, crystal(-3)); watch(2, rock(-5));
  gem(12, rock(-5)); watch(29, rock(-7)); mark('交错岩壁', crystal(-6));

  const well = map.edge + 4;
  light(well, -5, well + 7, -2);
  light(well + 7, -1, well + 15, 2);
  course.walls.push({ x: well - 1, y: -8, top: 2 });
  rock(-7); gem(13, crystal(-5)); crystal(-3);
  watch(11, rock(-1)); watch(32, rock(1)); flag(crystal(2, 9)); watch(7, rock(3));
  ice(2); watch(30, crystal(1)); gem(14, rock(0)); watch(31, rock(1));
  mark('晶簇井口', crystal(3, 11));

  watch(34, rock(-1)); gem(15, rock(-4, 5)); watch(18, rock(-7));
  supply('medkit', rock(-8)); watch(33, rock(-10)); gem(17, platform(rock(-11).x, -16, 6, 'rock', { isSecret: true }));
  gem(16, crystal(-10)); watch(12, rock(-8)); mark('碎石侧沟', rock(-10));

  const [last] = river(-12, [-10], 7);
  starWell(last, 1);
  crystal(-1); gem(18, crystal(-3)); watch(35, rock(-4)); watch(3, rock(-3));
  flag(crystal(-3)); watch(8, rock(-5)); ice(-6); watch(36, rock(-5));
  gem(19, crystal(-4)); watch(13, rock(-2)); mark('蓝晶出口', crystal(-2, 10));

  return map.finish({
    bossArena, enemies: ['wool', 'firefly', 'moth'], originalCount: 3, patrolCount: 5,
    elites: { 21: 'big', 26: 'fast', 30: 'shield', 36: 'big' },
  });
}

function bossArena({ road, deck, arena, course, left, y }) {
  road(3, 'cliff');
  const ramp = road(4, 'sand');
  course.rivers.push({ x: left + 3, end: left + 7, y: y - 2, sand: [ramp], inArena: true });
  road(10, 'rock'); road(7, 'cliff');
  course.walls.push({ x: left + 1.5, y, top: y + 10, inArena:true });
  for (let i = 1; i <= 3; i++) deck(2 + i % 2, i * 2.8, 4.5, 'rock');
  deck(12, 4.2, 5.4, 'rock');
  for (const h of [2.8, 7.2]) deck(21, h, 6, 'crystal');
  for (const reversed of [false, true]) {
    const x = n => left + (reversed ? 24 - n : n);
    course.lights.push({ x:x(7), y:y+3.3, nextX:x(11), nextY:y+6.4, reversed },
      { x:x(11), y:y+7.2, nextX:x(15), nextY:y+8.2, reversed });
  }
  arena.cameraHeight = 6.4;
  return { homeX: 21, homeY: 2.8, size: 3.8 };
}
