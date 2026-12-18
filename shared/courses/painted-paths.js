// 连接路的局部坐标。人物仍站在 from 那一幅上，u/v 可以画出 400×225。
import { paintedMap } from './painted-map.js';

function localLine(origin, path) {
  return path.points.map(([u, v, r]) => [u - origin.u, v - origin.v, r]);
}

export function pathsOut(world, scene) {
  const map = paintedMap(world);
  const origin = map.origins[scene];
  if (!origin) return [];
  return map.paths.filter(path => path.from === scene).map(path => ({
    path,
    line: localLine(origin, path),
  }));
}

export function pathIn(world, scene) {
  const map = paintedMap(world);
  const path = map.paths.find(item => item.to === scene);
  if (!path) return null;
  const origin = map.origins[scene];
  if (!origin) return null;
  return { path, line: localLine(origin, path) };
}

export function shiftFoot(world, from, to, u, v) {
  const map = paintedMap(world);
  const a = map.origins[from];
  const b = map.origins[to];
  return { u: a.u + u - b.u, v: a.v + v - b.v };
}
