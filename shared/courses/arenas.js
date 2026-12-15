import { placeBoss } from '../boss-skills.js';

// 坐标从战前旗右边起算。下层用原来的 step 连进主路，上层沿用沿途的地形动作。
export function buildArena(world, stage, room, gate, step, platform) {
  const c = world.course, left = gate.x + gate.width / 2, y = gate.y;
  const a = { id: 0, layout: c.id, checkpointId: gate.id, left, y, cameraHeight: 5.8 };
  const deck = (x, h, width, kind, props) => platform(left + x, y + h, width, kind, { inArena: true, ...props });
  function road(width, kind, props) {
    const p = step(width, 0, 0, kind, { inArena: true, isOneWay: false, ...props });
    a.floorId ??= p.id;
    return p;
  }
  let homeX, homeY, size;
  switch (c.id) {
    case 'forest':
      road(5, 'root');
      for (let i = 0; i < 3; i++) road(4, 'stump');
      road(7, 'root');
      deck(3, 2.7, 4.3, 'branch');
      deck(5, 5.4, 4, 'house');
      deck(9, 5.4, 4, 'bridge');
      deck(16.4, 5.4, 7.2, 'bridge');
      [homeX, homeY, size] = [21, 0, 6.6];
      break;
    case 'cave':
      road(7, 'cliff'); road(10, 'rock'); road(7, 'cliff');
      c.walls.push({ x: left + 1.5, y, top: y + 10, inArena:true });
      for (let i = 1; i <= 3; i++) deck(2 + i % 2, i * 2.8, 4.5, 'rock');
      deck(12, 4.2, 5.4, 'rock');
      for (const h of [2.8, 7.2]) deck(21, h, 6, 'crystal');
      for (const reversed of [false, true]) {
        const x = n => left + (reversed ? 24 - n : n);
        c.lights.push({ x:x(7), y:y+3.3, nextX:x(11), nextY:y+6.4, reversed },
          { x:x(11), y:y+7.2, nextX:x(15), nextY:y+8.2, reversed });
      }
      a.cameraHeight = 6.4;
      [homeX, homeY, size] = [21, 2.8, 3.8];
      break;
    case 'mushroom':
      road(5, 'bank');
      for (const width of [4, 5, 5]) road(width, 'cap', { soft: true });
      road(5, 'bank');
      deck(3, 2.4, 4, 'cap');
      deck(7, 4.7, 3.8, 'cap', { beat: 1 });
      a.capId = deck(14, 5.4, 8, 'cap', { pivot: true, beat: 2 }).id;
      deck(21.6, 4, 4.8, 'bank');
      [homeX, homeY, size] = [16.2, 5.4, 4.4];
      break;
    case 'snow':
      a.runs = [];
      for (const index of [0,1]) {
        const x = left + index * 36, start = y - index * 3;
        road(12, 'snow', { slope: -.25, isIce: true });
        for (let i = 0; i < 3; i++) road(8, 'snow', { isIce: true });
        const roof = deck(index * 36 + 31, index ? -1 : .5, 10, 'roof', { summit: index });
        deck(index * 36 + 23, -index * 3 - .6, 3.4, 'snow');
        a.runs.push({ x, start, roofId: roof.id });
        for (const i of [0,1]) c.ropes.push({ x:x+4+i*11.5, end:x+14+i*11.5,
          y:start+2.25-i*.55, sag:1.35, leadsToRoof:i===1, inArena:true });
      }
      [homeX, homeY, size] = [16, -.5, 4.6];
      break;
    case 'sky':
      for (let i = 0; i < 4; i++) road(6, 'cloud');
      for (const side of [-1,1]) {
        const x = 12 + side * 8;
        deck(x, 3.2, 6, 'island', { islandSide: side });
        c.winds.push({ x:left+x, y:y-.2, width:5, top:y+9.6, side });
      }
      a.cameraHeight = 6.3;
      [homeX, homeY, size] = [12, 3.2, 5.2];
      break;
    case 'castle':
      a.keys = [];
      for (let i = 0; i < 8; i++) a.keys.push(road(3, 'key', { beat: i % 4 }).id);
      for (const side of [-1,0,1]) deck(12 + side * 7.5, side ? 2.8 : 4.2, side ? 4 : 6, 'drum', { drumSide: side });
      [homeX, homeY, size] = [12, 7.4, 4.2];
      a.cameraHeight = 6.5;
      break;
  }
  const exit = step(10, 0, 0, 'rest', { isFinish:true, isOneWay:false });
  const boss = placeBoss(world, stage, room, world.platforms[a.floorId]);
  Object.assign(a, { right: exit.x - 5, exitId: exit.id, bossId: boss.id });
  Object.assign(boss, { arenaKind:c.id, x:left+homeX, y:y+homeY, baseY:y, minX:left, maxX:a.right,
    width:size*.81, height:size, progress:0, openingHp:0, isEnraged:false });
  world.bossArenas.push(a);
  c.arenaRevision = 2;
}
