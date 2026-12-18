import { bindPaintedWorld } from './painted-ground.js';
import { buildForest } from './forest.js';
import { buildCave } from './cave.js';
import { buildMushroom } from './mushroom.js';
import { buildSnow } from './snow.js';
import { buildSky } from './sky.js';
import { buildCastle } from './castle.js';

// 血条空了从最近一面不在终点上的小红旗满血继续。旗必须是固定平台。
export function courseContinuePoint(world, checkpointId) {
  const flagged = world.platforms[checkpointId];
  const platform = flagged && flagged.isCheckpoint && !flagged.isMoving && !flagged.isFinish ? flagged : world.start;
  return { platformId: platform.id, offsetX: 0 };
}

export function buildCourseWorld(seed, stage) {
  const world = (() => {
    switch (stage.courseWorld) {
      case 'forest': return buildForest(seed, stage);
      case 'cave': return buildCave(seed, stage);
      case 'mushroom': return buildMushroom(seed, stage);
      case 'snow': return buildSnow(seed, stage);
      case 'sky': return buildSky(seed, stage);
      case 'castle': return buildCastle(seed, stage);
      default: throw new RangeError(`没有为 ${stage.courseWorld} 编排地图`);
    }
  })();
  bindPaintedWorld(world);
  return world;
}
