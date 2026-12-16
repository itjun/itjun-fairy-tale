import { createCourse } from './course-parts.js';

export function buildCastle(seed, stage) {
  const map = createCourse(seed, stage);
  const { ledge, mark, watch, flag, platform, course, hazard, gem, supply } = map;
  const hall = (y, width = 8) => ledge(y, width, 1.6, 'glass');
  const key = (y, beat) => ledge(y, 6.4, 1.4, 'key', { beat });
  function arch(p, isSecret = true) {
    return platform(p.x, p.y + 5.5, 6, 'glass', { isSecret });
  }
  function pendulum(y) {
    hazard('pendulum', hall(y, 10), { y: y + 3.4, length: 2.1, period: 2.5, active: 1.05 });
  }
  course.bells = [];
  function chime(y, heights) {
    const drum = ledge(y, 8, 1.5, 'drum');
    const width = heights.length === 2 ? 8.8 : 5.6;
    const keys = heights.map((h, i) => ledge(h, width, 1.6, 'key', { beat: i, isEnabled: false }));
    course.bells.push({ x: drum.x, y: y + 5.6, keys, drum, openedAt: null });
    // 失手只回到鼓座，玩家要自己跳上鼓面才能顶钟。
    const base = platform(drum.x + 4, y - 3, 7, 'keyboard');
    map.basin(drum.x + 4, map.edge + 2, y - 5, base);
  }

  map.start();
  gem(1, key(0, 0)); chime(0, [1, 3]);
  watch(19, hall(3)); watch(7, hall(2)); key(1, 1);
  watch(1, hall(-1)); gem(2, key(-2, 2)); watch(20, hall(-1));
  mark('门厅', hall(3, 10));

  watch(11, hall(1)); gem(3, key(3, 0)); key(5, 1); watch(22, hall(5));
  flag(hall(5, 10)); watch(21, hall(4)); gem(6, arch(hall(4)));
  watch(15, hall(5)); gem(4, key(7, 2)); key(9, 3); watch(23, hall(9));
  mark('西塔琴阶', hall(9));

  watch(16, hall(10)); supply('medkit', hall(12)); watch(25, hall(13));
  gem(5, key(13, 0)); watch(2, hall(13)); arch(hall(12), false);
  pendulum(12); watch(24, hall(13)); mark('彩窗高廊', hall(13, 12));

  watch(26, hall(12)); gem(7, key(10, 1)); watch(28, hall(9)); flag(hall(9));
  watch(8, hall(10)); watch(27, hall(11)); gem(8, hall(9, 6)); watch(12, hall(8));
  mark('悬花台', hall(6));

  watch(3, hall(5)); key(3, 2); watch(30, hall(2)); gem(9, hall(1)); pendulum(1);
  watch(9, hall(0)); supply('medkit', hall(-1)); watch(29, hall(0));
  chime(0, [1, 3, 4]);
  const court = hall(1);
  gem(11, platform(court.x, 6, 6, 'glass', { isSecret: true }));
  mark('下层钟庭', court);

  flag(hall(1)); chime(1, [3, 5, 6]);
  watch(32, hall(6)); watch(13, hall(5)); gem(10, hall(6));
  chime(6, [8, 10, 12]);
  watch(4, hall(12)); watch(17, hall(11)); watch(31, hall(10));
  mark('东塔双鼓', hall(12));

  ledge(12, 7, 2, 'drum'); gem(12, hall(14)); watch(34, hall(15));
  gem(16, arch(hall(14))); watch(10, hall(13)); supply('medkit', hall(13));
  watch(35, hall(14)); watch(33, hall(15)); mark('玫瑰花窗', hall(17, 11));

  watch(5, hall(14)); gem(13, key(12, 0)); watch(18, hall(10)); flag(hall(10, 10));
  watch(36, hall(9)); pendulum(8); watch(14, hall(7)); gem(14, key(5, 1)); key(3, 2);
  watch(6, hall(3)); gem(15, key(4, 3)); supply('medkit', hall(4, 10)); mark('回声阶梯', hall(4, 10));

  return map.finish({
    bossArena, enemies: ['toy', 'bell', 'pillow'], originalCount: 6, patrolCount: 4,
    elites: { 21: 'big', 26: 'fast', 31: 'shield', 36: 'big' },
  });
}

function bossArena({ road, deck, arena }) {
  arena.keys = [];
  for (let i = 0; i < 8; i++) arena.keys.push(road(3, 'key', { beat: i % 4 }).id);
  for (const side of [-1,0,1]) deck(12 + side * 7.5, side ? 2.8 : 4.2, side ? 4 : 6, 'drum', { drumSide: side });
  arena.cameraHeight = 6.5;
  return { homeX: 12, homeY: 7.4, size: 4.2 };
}
