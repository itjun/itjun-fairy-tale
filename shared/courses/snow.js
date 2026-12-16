import { createCourse } from './course-parts.js';

export function buildSnow(seed, stage) {
  const map = createCourse(seed, stage);
  const { ledge, platform, course, mark, watch, flag, gem, hazard, supply } = map;
  const snow = (y, width = 9, gap = 1.5) => ledge(y, width, gap, 'snow');
  const ice = (y, width = 10) => ledge(y, width, 0, 'snow', { isIce: true });
  function hill(y, width) {
    return ledge(map.height, width, 0, 'snow', { slope: (y - map.height) / width, isIce: true });
  }
  function icicle(y) {
    hazard('icicle', snow(y), { y: y + 4.2, period: 3.1, warning: 1.15, active: .7 });
  }
  const loft = p => platform(p.x, p.y + 5, 8, 'roof', { isSecret: true });
  function line(x, length, y, sag, leadsToRoof) {
    course.ropes.push({ x, end: x + length, y, sag, leadsToRoof, flags: [] });
  }

  map.start();
  hill(-4, 14);
  line(map.edge, 10, -4.3, .8, false);
  course.ropes[0].tutorial = true;
  snow(-6.5, 10, 0); hill(-3, 5); gem(1, ice(-3)); watch(22, snow(1)); watch(10, snow(2)); gem(2, ice(2));
  watch(23, snow(1)); watch(4, snow(-1)); icicle(-2); watch(24, snow(-1));
  mark('雪檐', snow(-4, 11));

  hill(-6, 17); watch(1, ice(-6)); gem(3, ice(-6)); watch(25, ice(-6));
  hill(-9, 18); watch(16, ice(-9)); gem(6, loft(snow(-9, 10, 0)));
  watch(26, ice(-9)); gem(4, ice(-9)); ice(-9);
  flag(snow(-9, 9, 0)); watch(11, ice(-9)); hill(-13, 16); hill(-12, 5);
  mark('松林长坡', ledge(-12, 7, 0, 'snow', { isRunout: true }));

  // 越过坡口之后是整条冰沟，滑翔接索，雪窝弹回加速坡。
  const lip = map.edge;
  line(lip + 22, 16, -13, 1.8, true);
  Object.assign(course.ropes.at(-1), { launchX: lip, launchY: map.height });
  map.basin(lip, lip + 39, -18, { x: lip - 26, y: -9.5 });
  gem(5, ledge(-10, 10, 39, 'roof')); watch(27, snow(-11)); watch(29, snow(-12));
  supply('medkit', snow(-12)); watch(5, snow(-13)); gem(7, snow(-14));
  watch(30, snow(-13)); watch(28, snow(-12)); mark('单索冰沟', snow(-9));

  watch(17, snow(-10)); gem(8, snow(-8, 6)); watch(12, snow(-6));
  const hut = ledge(-5, 10, 1.5, 'roof');
  flag(hut);
  gem(12, loft(hut)); watch(33, snow(-6)); gem(9, ice(-6));
  icicle(-5); watch(6, snow(-4)); watch(31, snow(-6)); mark('木屋山鞍', snow(-5));

  watch(32, ice(-5)); hill(-12, 16); watch(18, ice(-12)); gem(10, ice(-12));
  watch(34, ice(-12)); hill(-15, 17); supply('medkit', snow(-15, 9, 0));
  watch(13, ice(-15)); ice(-15); watch(35, ice(-15));
  gem(11, ice(-15)); watch(2, ice(-15)); mark('长弯雪道', snow(-16));

  flag(snow(-16, 9, 0)); watch(36, ice(-16)); gem(13, ice(-16)); watch(19, ice(-16));
  hill(-19, 15);
  const start = map.edge;
  // 两根长索在孤松处分成前后两截，中间留一块能重新起跳的树顶。
  [3, 5, 4, 6].forEach((rise, i) => {
    line(start + i * 15 + .5, 13, -19 + rise, 1.75, i === 3);
  });
  const pine = platform(start + 30, -16.5, 6, 'snow');
  const takeoff = { x: start - 13, y: -16.4 };
  map.basin(start, pine.x, -23, takeoff);
  map.basin(pine.x, start + 62, -23, pine, takeoff);
  const roof = ledge(-11, 10, 62, 'roof');
  gem(14, roof); watch(7, snow(-13)); watch(37, snow(-14));
  snow(-14); watch(14, snow(-13)); mark('孤松换索', snow(-12));

  watch(20, snow(-17)); gem(15, ice(-17)); hill(-20, 20);
  watch(39, ice(-20)); flag(snow(-20, 10, 0)); watch(40, snow(-19));
  supply('medkit', snow(-18)); watch(8, snow(-19)); gem(16, ice(-19));
  watch(38, snow(-20)); const village = snow(-21, 10);
  gem(18, platform(village.x, -25, 7, 'snow', { isSecret: true }));
  mark('雪村低口', village);

  watch(21, snow(-19)); gem(17, snow(-17, 6)); watch(3, snow(-16));
  snow(-15); watch(15, snow(-14)); icicle(-15);
  watch(42, snow(-14)); gem(19, snow(-13)); watch(9, snow(-12));
  watch(41, snow(-11));
  hill(-15, 15);
  hill(-14, 5);
  const ridge = map.edge;
  line(ridge + 22, 15, -13, 1.5, true);
  Object.assign(course.ropes.at(-1), { launchX: ridge, launchY: map.height });
  map.basin(ridge, ridge + 38, -20, { x: ridge - 19, y: -11.3 });
  mark('屋脊上坡', ledge(-10, 12, 38, 'roof'));

  return map.finish({
    bossArena, enemies: ['snowball', 'icicle', 'snowflower'], originalCount: 3, patrolCount: 6,
    elites: { 25: 'big', 31: 'fast', 36: 'shield', 41: 'big' },
  });
}

function bossArena({ road, deck, arena, course, left, y }) {
  arena.runs = [];
  for (const index of [0,1]) {
    const x = left + index * 36, start = y - index * 3;
    road(12, 'snow', { slope: -.25, isIce: true });
    for (let i = 0; i < 3; i++) road(8, 'snow', { isIce: true });
    const roof = deck(index * 36 + 31, index ? -1 : .5, 10, 'roof', { summit: index });
    deck(index * 36 + 23, -index * 3 - .6, 3.4, 'snow');
    arena.runs.push({ x, start, roofId: roof.id });
    for (const i of [0,1]) course.ropes.push({ x:x+4+i*11.5, end:x+14+i*11.5,
      y:start+2.25-i*.55, sag:1.35, leadsToRoof:i===1, inArena:true });
  }
  return { homeX: 16, homeY: -.5, size: 4.6 };
}
