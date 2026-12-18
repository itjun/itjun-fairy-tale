// 用两枚弹丸的相对位移求首次相交的时刻。近战刀光的位移为零。
export function findProjectileClash(wave, shots, halfWidth, dx = 0, dy = 0, halfHeight = wave.halfHeight) {
  let nearest = null;
  for (const shot of shots) {
    if (!shot.isActive) continue;
    if (wave.isCourseShot && Math.abs((wave.z || 0) - (shot.z || 0)) > (wave.depth || 0.9) / 2 + (shot.depth || 0.9) / 2) continue;
    const sx = shot.previousX ?? shot.x, sy = shot.previousY ?? shot.y;
    const size = shot.size || .7;
    let enter = 0, leave = 1;
    for (const [position, delta, extent] of [
      [sx - wave.x, shot.x - sx - dx, halfWidth + (shot.width ?? size) / 2],
      [sy - wave.y, shot.y - sy - dy, halfHeight + (shot.height ?? size) / 2],
    ]) {
      if (Math.abs(delta) < 1e-9) { if (Math.abs(position) > extent) { enter = 2; break; } }
      else {
        const a = (-extent - position) / delta, b = (extent - position) / delta;
        enter = Math.max(enter, Math.min(a,b)); leave = Math.min(leave, Math.max(a,b));
      }
    }
    if (enter <= leave && (!nearest || enter < nearest.time)) nearest = {shot,time:enter,x:sx+(shot.x-sx)*enter,y:sy+(shot.y-sy)*enter};
  }
  return nearest;
}
