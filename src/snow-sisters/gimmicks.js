// 机关：碎冰、升降台、传送带、弹簧云、风口、岩浆、喷火口。
// 每层载入时把机关平台并入一份"活地图"（s.live），物理、怪物、雪球、渲染都读这份活地图；
// 活地图不写进存档，读档后按层重置机关状态。

export const BOUNCE_POWER = 7.0; // 弹簧云起跳速度：约 106px 高
export const CRUMBLE_DELAY = 42; // 碎冰踩上去后多久塌
export const CRUMBLE_RESPAWN = 210; // 碎冰塌掉后多久长回来
export const JET_WARN = 45; // 喷火口预警帧数
export const JET_ON = 54; // 喷火持续帧数
export const CONVEYOR_SPEED = 0.5; // 传送带每帧带动物体的速度
export const BOUNCE_SQUASH = 24; // 弹簧云被踩后压扁、弹高、回正的帧数（只给画面用）

const tri = (u) => (u < 0.5 ? u * 2 : 2 - u * 2);

export function buildLiveFloor(def) {
  const platforms = def.platforms.map((p) => ({ ...p, dx: 0, dy: 0 }));
  const winds = [];
  const lavas = [];
  const jets = [];
  let jetSeq = 0;
  for (const g of def.gimmicks || []) {
    if (g.type === 'crumble') {
      platforms.push({ x1: g.x1, x2: g.x2, y: g.y, oneWay: true, gimmick: 'crumble', state: 'solid', timer: 0, off: false, dx: 0, dy: 0 });
    } else if (g.type === 'move') {
      platforms.push({
        x1: g.x1, x2: g.x2, y: g.y, oneWay: true, gimmick: 'move',
        bx1: g.x1, bx2: g.x2, by: g.y, ax: g.ax, ay: g.ay, period: g.period || 240, phase: g.phase || 0, dx: 0, dy: 0,
      });
    } else if (g.type === 'conveyor') {
      platforms.push({ x1: g.x1, x2: g.x2, y: g.y, oneWay: true, gimmick: 'conveyor', conveyor: g.dir, dx: 0, dy: 0 });
    } else if (g.type === 'bounce') {
      platforms.push({ x1: g.x1, x2: g.x2, y: g.y, oneWay: true, gimmick: 'bounce', power: g.power || BOUNCE_POWER, dx: 0, dy: 0, squash: 0 });
    } else if (g.type === 'wind') {
      winds.push({ ...g });
    } else if (g.type === 'lava') {
      lavas.push({ ...g });
    } else if (g.type === 'jet') {
      jets.push({ ...g, id: ++jetSeq, state: 'idle', fired: false });
    }
  }
  return { ...def, platforms, winds, lavas, jets, tick: 0 };
}

/** 每帧先更新机关，再让角色、怪物和雪球移动。 */
export function updateGimmicks(s, live) {
  for (const pl of live.platforms) {
    if (pl.gimmick === 'move') {
      const u = (((live.tick / pl.period + pl.phase) % 1) + 1) % 1;
      const t = tri(u);
      const nx1 = pl.bx1 + pl.ax * t;
      const ny = pl.by + pl.ay * t;
      pl.dx = nx1 - pl.x1;
      pl.dy = ny - pl.y;
      pl.x1 = nx1;
      pl.x2 = pl.bx2 + pl.ax * t;
      pl.y = ny;
    } else if (pl.gimmick === 'crumble') {
      if (pl.state === 'shaking') {
        if (--pl.timer <= 0) {
          pl.state = 'gone';
          pl.off = true;
          pl.timer = CRUMBLE_RESPAWN;
          s.sounds.push('crumble');
        }
      } else if (pl.state === 'gone') {
        if (--pl.timer <= 0) {
          pl.state = 'solid';
          pl.off = false;
        }
      }
    } else if (pl.gimmick === 'bounce' && pl.squash > 0) {
      pl.squash--;
    }
  }

  for (const j of live.jets) {
    const m = (live.tick + j.phase) % j.period;
    j.state = m < JET_WARN ? 'warn' : m < JET_WARN + JET_ON ? 'on' : 'idle';
    if (j.state === 'on' && !j.fired) {
      j.fired = true;
      const n = Math.max(1, Math.round(j.height / 11));
      for (let i = 0; i < n; i++) {
        s.hazards.push({ id: ++s.serial, kind: 'jet', jetId: j.id, x: j.x, y: j.y - 6 - i * 11, vx: 0, vy: 0, life: JET_ON, r: 7 });
      }
      s.sounds.push('jet');
    } else if (j.state !== 'on') {
      j.fired = false;
    }
  }
  live.tick++;
}

/** 站在机关平台上：被升降台带着走、被传送带推着走。ent.groundIdx 指向活地图里的平台。 */
export function carryByPlatform(ent, live, conveyorSpeed = CONVEYOR_SPEED) {
  const plat = ent.groundIdx == null ? null : live.platforms[ent.groundIdx];
  if (!plat || plat.off) {
    ent.groundIdx = null;
    return;
  }
  if (plat.dx) ent.x += plat.dx;
  if (plat.dy) ent.y += plat.dy;
  if (plat.conveyor) ent.x += plat.conveyor * conveyorSpeed;
}

/** 踩到碎冰：开始抖动倒计时。 */
export function touchPlatform(s, plat) {
  if (plat.gimmick === 'crumble' && plat.state === 'solid') {
    plat.state = 'shaking';
    plat.timer = CRUMBLE_DELAY;
  }
}

/** 落到机关平台上：弹簧云把物体弹起，碎冰开始倒计时。返回 true 表示被弹起。 */
export function landOnPlatform(s, ent, plat) {
  if (!plat) return false;
  if (plat.gimmick === 'bounce') {
    ent.vy = -plat.power;
    ent.onGround = false;
    ent.groundIdx = null;
    plat.squash = BOUNCE_SQUASH;
    s.sounds.push('spring');
    return true;
  }
  touchPlatform(s, plat);
  return false;
}

export function windAt(live, x, y) {
  for (const w of live.winds) {
    if (x >= w.x1 && x <= w.x2 && y >= w.y1 && y <= w.y2) return w;
  }
  return null;
}

/** 某位置是否在岩浆里；在岩浆里时返回那块岩浆（方便取它的高度），否则返回 null。 */
export function lavaAt(live, x, y) {
  for (const l of live.lavas) {
    if (x >= l.x1 && x <= l.x2 && y >= l.y - 1) return l;
  }
  return null;
}
