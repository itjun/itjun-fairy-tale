import { placeBoss } from '../boss-skills.js';

// 坐标从战前旗右边起算。下层用原来的 step 连进主路，上层沿用沿途的地形动作。
export function buildArena(world, stage, room, gate, step, platform, bossArena) {
  const c = world.course, left = gate.x + gate.width / 2, y = gate.y;
  const a = { id: 0, layout: c.id, checkpointId: gate.id, left, y, cameraHeight: 5.8 };
  const deck = (x, h, width, kind, props) => platform(left + x, y + h, width, kind, { inArena: true, ...props });
  function road(width, kind, props) {
    const p = step(width, 0, 0, kind, { inArena: true, isOneWay: false, ...props });
    a.floorId ??= p.id;
    return p;
  }
  const { homeX, homeY, size } = bossArena({ road, deck, arena: a, course: c, left, y });
  const exit = step(10, 0, 0, 'rest', { isFinish:true, isOneWay:false });
  const boss = placeBoss(world, stage, room, world.platforms[a.floorId]);
  Object.assign(a, { right: exit.x - 5, exitId: exit.id, bossId: boss.id });
  Object.assign(boss, { arenaKind:c.id, x:left+homeX, y:y+homeY, baseY:y, minX:left, maxX:a.right,
    width:size*.81, height:size, progress:0, openingHp:0, isEnraged:false });
  world.bossArenas.push(a);
  c.arenaRevision = 2;
}
