import { createPlayer, platformY, stepPlayer } from '../../src/game/physics.js';

const dt = 1 / 120;
export const roomTiles = (world, room) => room.platformIds.map(id => world.platforms[id]);

// Try a real single or double jump from the near edge. Platforms between the
// source and destination participate in collision, including overhead ledges.
export function canHop(from, to, tiles, room) {
  if (from === to) return true;
  const target = to.x, dir = Math.sign(target - from.x);
  const offset = Math.min(from.width / 2 - .45, Math.abs(target - from.x)) * dir;
  if (Math.abs(target - (from.x + offset)) > to.width / 2 + 11 || to.y - from.y > 9) return false;
  for (const edge of [offset, 0]) for (const jumpAgain of [0, 45, 72, -1]) {
    const player = createPlayer(from, edge);
    player.y = platformY(from, player.x);
    let airborne = false;
    for (let i = 0; i < 235; i++) {
      const dx = target - player.x;
      stepPlayer(player, { direction: Math.abs(dx) < .08 ? 0 : Math.sign(dx), jump: jumpAgain >= 0 && (i === 0 || i === jumpAgain), drop: jumpAgain === -1 && i === 0 }, tiles, dt, { minX: room.left, maxX: room.right, minY: room.fallY, isFiniteLife: true });
      if (!player.isGrounded) airborne = true;
      if (player.ground === to) return true;
      if ((airborne && player.isGrounded) || player.y < room.fallY) break;
    }
  }
  return false;
}

export function pathExists(world, room, start, destination) {
  const tiles = roomTiles(world, room).filter(p => p.isEnabled !== false), queue = [start], seen = new Set(queue);
  while (queue.length) {
    const from = queue.shift();
    if (from === destination) return true;
    for (const to of tiles) {
      if (seen.has(to)) continue;
      const phases = (room.hands || []).some(id => id === from.id || id === to.id) ? [0, 1.8, 4.9, 6.2] : [0];
      if (!phases.some(t => {
        for (const id of room.hands || []) movingHand(world.platforms[id], t);
        return canHop(from, to, tiles, room);
      })) continue;
      queue.push(to); seen.add(to);
    }
  }
  return false;
}

import { movingHand } from '../../shared/story-mechanisms.js';
