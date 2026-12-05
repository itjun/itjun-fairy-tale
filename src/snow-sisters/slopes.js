// 斜坡的画法：只管画面，碰撞仍用 floors.js 里的落脚线。
// 厚冰坡贴在落脚线下方，雪沿在可踩的一侧；两端按接到的平台裁齐，不压到平台上。

export const SLOPE_THICKNESS = 13; // 冰坡厚度（垂直于坡面）
export const PLATFORM_HEIGHT = 11; // 平台贴图在竖直方向占的高度（平台四边形的高度）
export const TEXTURE_ROWS = 1152; // 平台贴图的总行数
export const SNOW_PEAK_ROW = 160; // 贴图里雪顶扇贝最高的一行，再往上是透明的
export const TEXTURE_LAST_ROW = 1096; // 贴图里冰块底边最下面的一行，再往下是透明的
export const SNOW_ABOVE = 2; // 平台四边形的顶边高出落脚线多少
export const PLATFORM_BELOW = 8.5; // 平台贴图不透明的部分在落脚线下方的距离（底边圆角收在这里）
export const TILE_WIDTH = 36; // 贴图一格在坡道上对应的长度
export const INK_WIDTH = 1; // 被裁开的边上补的墨线粗细

const near = (a, b) => Math.abs(a - b) < 0.01;

/** 平台看得见的雪顶高出落脚线多少（贴图顶部那截透明的不算）。 */
export const PLATFORM_SNOW_ABOVE = SNOW_ABOVE - (PLATFORM_HEIGHT * SNOW_PEAK_ROW) / TEXTURE_ROWS;

/**
 * 坡道贴图条：始终从左往右画，雪沿才朝上（从右往左画会整条上下颠倒）。
 * 贴图最上面有一截透明，坡道条比平台高，透明那截也更长；整条按竖直方向对齐，
 * 让看得见的雪顶和平台的雪顶一样高。
 */
export function slopeStrip(sl, thickness = SLOPE_THICKNESS) {
  const forward = sl.x1 <= sl.x2;
  const ax = forward ? sl.x1 : sl.x2;
  const ay = forward ? sl.y1 : sl.y2;
  const bx = forward ? sl.x2 : sl.x1;
  const by = forward ? sl.y2 : sl.y1;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const cos = Math.max(0.2, Math.abs(dx) / len);
  const sin = Math.max(0.2, Math.abs(dy) / len);
  const below = thickness / cos; // 贴图条竖直方向的总高
  const lift = ((below - PLATFORM_HEIGHT) * SNOW_PEAK_ROW) / TEXTURE_ROWS;
  // 两端各多画一截：端面是竖直切的，贴图条的端头是斜的，下端要够到平台底边。
  const extend = (SNOW_ABOVE + PLATFORM_BELOW + lift) * sin + 0.5;
  return {
    ax,
    ay,
    bx,
    by,
    len,
    below,
    lift,
    extend,
    offset: below / 2 - SNOW_ABOVE - lift, // 贴图条中心线比落脚线低多少（竖直方向）
    angle: Math.atan2(dy, dx),
    cx: (ax + bx) / 2,
    cy: (ay + by) / 2 + below / 2 - SNOW_ABOVE - lift,
    length: len + extend * 2,
    thickness,
  };
}

/** 平台贴图横向铺几格（平台材质也按这个数重复；两端正好落在格边上）。 */
export function platformTiles(width) {
  return Math.max(1, Math.round((width / TILE_WIDTH) * 4) / 4);
}

/** 坡道这一端接在哪个平台上：落在顶面中间（atEnd=false），还是顶在平台的一端（atEnd=true）。 */
export function platformAtSlopeEnd(fDef, x, y) {
  for (const pl of fDef.platforms) {
    if (!near(pl.y, y) || x < pl.x1 - 0.01 || x > pl.x2 + 0.01) continue;
    return { pl, atEnd: near(x, pl.x1) || near(x, pl.x2) };
  }
  return null;
}

/**
 * 坡道两端的裁剪面（半平面，保留 nx*x + ny*y + c >= 0 的部分；游戏坐标 y 向下）。
 * - 落在平台顶面中间：坡脚只到落脚面为止，不扎进平台里。
 * - 顶在平台的一端：端面和平台端面贴齐，只留落脚线所在的一侧；下端再把底边裁到平台底边。
 */
export function slopeClips(fDef, sl) {
  const out = [];
  for (const [ex, ey, ox, oy] of [
    [sl.x1, sl.y1, sl.x2, sl.y2],
    [sl.x2, sl.y2, sl.x1, sl.y1],
  ]) {
    const hit = platformAtSlopeEnd(fDef, ex, ey);
    if (!hit) continue;
    if (!hit.atEnd) {
      out.push({ nx: 0, ny: -1, c: hit.pl.y });
      continue;
    }
    out.push(ox < ex ? { nx: -1, ny: 0, c: ex } : { nx: 1, ny: 0, c: -ex });
    if (ey > oy) out.push({ nx: 0, ny: -1, c: hit.pl.y + PLATFORM_BELOW });
  }
  return out;
}

/**
 * 裁剪面切过贴图的地方没有描边：给露在背景里的裁剪边补一条墨线。返回线段数组。
 * snowRowAt(u)：贴图第 u 列（0～1）雪顶所在的行。端面是竖直切的，往下走贴图的列会沿坡向挪一点，
 * 所以取端面上雪顶那一列，墨线顶端才正好贴着雪面，不会戳出去。
 * 端面和平台端面贴齐：平台那一端的雪顶若更高，墨线也把它露出来的那一截描上。
 */
export function slopeInk(fDef, sl, snowRowAt = () => SNOW_PEAK_ROW, lastRowAt = () => TEXTURE_LAST_ROW) {
  const st = slopeStrip(sl);
  const m = (st.by - st.ay) / (st.bx - st.ax || 1);
  const sinSigned = (st.by - st.ay) / st.len;
  const lines = [];
  for (const [ex, ey, ox, oy] of [
    [sl.x1, sl.y1, sl.x2, sl.y2],
    [sl.x2, sl.y2, sl.x1, sl.y1],
  ]) {
    const hit = platformAtSlopeEnd(fDef, ex, ey);
    if (!hit || !hit.atEnd) continue;
    // 端面离贴图条左端多远（沿坡道量）：贴图条中心线比落脚线低，端面上落脚点那一列要往回挪。
    const along = (ex === st.ax ? st.extend : st.extend + st.len) - st.offset * sinSigned;
    let k = 0; // 雪顶相对落脚线的竖直偏移，负数在上
    for (let i = 0; i < 3; i++) {
      k = (snowRowAt((along + k * sinSigned) / TILE_WIDTH) * st.below) / TEXTURE_ROWS - SNOW_ABOVE - st.lift;
    }
    const tiles = platformTiles(hit.pl.x2 - hit.pl.x1);
    const platformTop = hit.pl.y - SNOW_ABOVE + (snowRowAt(near(ex, hit.pl.x1) ? 0 : tiles) * PLATFORM_HEIGHT) / TEXTURE_ROWS;
    // 墨线两端各多画半个线宽（inkLine）：顶端收回去，线头才正好落在雪面上。
    const top = Math.min(ey + k, platformTop) + INK_WIDTH / 2;
    // 底端：沿着端面往下，贴图的列会沿坡向挪；找到贴图还看得见的最下面一点，墨线只画到那里。
    const faceTop = -SNOW_ABOVE - st.lift; // 贴图条顶边相对落脚线
    let seen = faceTop;
    for (let d = faceTop; d <= faceTop + st.below + 1e-6; d += 0.05) {
      const row = ((d - faceTop) / st.below) * TEXTURE_ROWS;
      if (row > lastRowAt((along + d * sinSigned) / TILE_WIDTH)) break;
      seen = d;
    }
    let bottom = ey + seen - INK_WIDTH / 2;
    if (ey > oy) {
      // 下端顶在平台一端：坡身底边被平台底边裁平，补一条横墨线。
      const floorY = hit.pl.y + PLATFORM_BELOW;
      bottom = Math.min(bottom, floorY - INK_WIDTH / 2);
      const cut = (SNOW_ABOVE + st.lift + PLATFORM_BELOW - st.below) / m;
      const xa = ex + Math.min(0, cut);
      const xb = ex + Math.max(0, cut);
      if (xb - xa > 1) lines.push({ x1: xa, y1: floorY, x2: xb, y2: floorY });
    }
    lines.push({ x1: ex, y1: top, x2: ex, y2: bottom });
  }
  return lines;
}
