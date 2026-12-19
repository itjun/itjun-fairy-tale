// 六张图直接踩 400×225 原画。脚在画面坐标 (u, v) 上，v 向下。
// 跳跃高度单独加在世界 y 上，不改落点。线与线的空隙要跳或用本图机关。
import { pathIn, pathsOut, shiftFoot } from './painted-paths.js';
import { PAINTED_DETOURS, PAINTED_ROUTES } from './painted-routes.js';

export const BOARD_W = 400;
export const BOARD_H = 225;
export const BOARD_UNIT = 225 / (2 * 13.94012369328444);
export const PAINT_ZOOM = 1.12;

const SPEED = 6;
const GRAVITY = 23;
const JUMP = 12.6;
const GAP = 72;

const linkCache = new Map();

export function stayOnStroke(world, scene, x, y) {
  const lines = PAINTED_ROUTES[world][scene - 1];
  const open = lines.map((_, i) => i);
  const u = x * BOARD_UNIT;
  const v = BOARD_H - y * BOARD_UNIT;
  if (contains(lines, open, u, v)) return { x, y };
  const hit = closestPoint(lines, open, u, v);
  return toWorld(hit.x, hit.y);
}

export function toWorld(u, v, hop = 0) {
  return { x: u / BOARD_UNIT, y: (BOARD_H - v) / BOARD_UNIT + hop };
}

export function paintedFrame(u, v, screenW = 1280, screenH = 720) {
  const sw = screenW || 1280;
  const sh = screenH || 720;
  let viewH = BOARD_H / PAINT_ZOOM;
  let viewW = viewH * (sw / sh);
  if (viewW > BOARD_W) { viewW = BOARD_W; viewH = viewW * (sh / sw); }
  if (viewH > BOARD_H) { viewH = BOARD_H; viewW = viewH * (sw / sh); }
  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const cx = Math.min(BOARD_W - halfW, Math.max(halfW, u));
  const cy = Math.min(BOARD_H - halfH, Math.max(halfH, v - 16));
  const world = toWorld(cx, cy);
  return { u: cx, v: cy, x: world.x, y: world.y, halfW: halfW / BOARD_UNIT, halfH: halfH / BOARD_UNIT };
}

export function createPaintedBody(scene = 1, u = 0, v = 0) {
  return {
    scene, u, v, hop: 0, hopV: 0, vx: 0, vy: 0, facing: 1, walk: 0,
    grounded: true, airUsed: false, coyote: 0, portal: 0,
    vine: null, rope: null, sand: false, nearDoor: false, flight: null, gliding: false, retry: null,
    bells: new Set(), momentum: 0, momU: 1, momV: 0,
    pathTo: 0, safe: { scene, u, v, pathTo: 0 }, along: 0, detourFrom: 1, stroke: 0,
    heldX: 0, heldY: 0, usedLight: false, bouncedUntil: 0,
  };
}

function closest(line, u, v) {
  if (line.length === 1) {
    const [x, y, r] = line[0];
    const d = Math.hypot(u - x, v - y);
    return { x, y, r, d, slack: d - r, tx: 1, ty: 0 };
  }
  let best = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const len = Math.hypot(abx, aby) || 1;
    const len2 = len * len;
    const t = Math.max(0, Math.min(1, ((u - a[0]) * abx + (v - a[1]) * aby) / len2));
    const x = a[0] + abx * t;
    const y = a[1] + aby * t;
    const r = a[2] + (b[2] - a[2]) * t;
    const d = Math.hypot(u - x, v - y);
    const slack = d - r;
    if (!best || slack < best.slack) best = { x, y, r, d, slack, tx: abx / len, ty: aby / len };
  }
  return best;
}

function samples(line) {
  if (line.length === 1) return [line[0]];
  const out = [];
  for (let i = 0; i < line.length - 1; i++) {
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const a = line[i];
      const b = line[i + 1];
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

function lips(a, b) {
  let best = null;
  for (const p of samples(a)) {
    const c = closest(b, p[0], p[1]);
    const gap = c.d - p[2] - c.r;
    if (!best || gap < best.gap) best = { gap, from: [p[0], p[1]], to: [c.x, c.y] };
  }
  for (const p of samples(b)) {
    const c = closest(a, p[0], p[1]);
    const gap = c.d - p[2] - c.r;
    if (!best || gap < best.gap) best = { gap, from: [c.x, c.y], to: [p[0], p[1]] };
  }
  return best;
}

function linksOf(world, scene) {
  const key = `${world}:${scene}`;
  if (linkCache.has(key)) return linkCache.get(key);
  const lines = PAINTED_ROUTES[world][scene - 1];
  const list = [];
  for (let i = 0; i < lines.length - 1; i++) list.push({ i, next: i + 1, ...lips(lines[i], lines[i + 1]) });
  linkCache.set(key, list);
  return list;
}

export function paintedContains(world, scene, u, v, open = null) {
  const lines = PAINTED_ROUTES[world]?.[scene - 1];
  if (!lines) return false;
  if (contains(lines, open, u, v)) return true;
  if (open) return false;
  if (pathsOut(world, scene).some(item => contains([item.line], null, u, v))) return true;
  const incoming = pathIn(world, scene);
  return !!(incoming && contains([incoming.line], null, u, v));
}

function contains(lines, open, u, v) {
  const ids = open ? [...open] : lines.map((_, i) => i);
  for (const i of ids) if (closest(lines[i], u, v).slack <= 0.35) return true;
  return false;
}

function strokeAt(lines, open, u, v) {
  let best = null;
  for (const i of open) {
    const c = closest(lines[i], u, v);
    if (c.slack <= 1 && (!best || c.slack < best.slack)) best = { i, ...c };
  }
  return best;
}

function landable(world, lines, scene, bells) {
  const all = new Set(lines.map((_, i) => i));
  if (world !== 'castle' || bells.has(scene)) return all;
  const open = new Set([0]);
  let grew = true;
  while (grew) {
    grew = false;
    for (let i = 0; i < lines.length; i++) {
      if (open.has(i)) continue;
      for (const j of open) {
        if (lips(lines[i], lines[j]).gap <= 2) { open.add(i); grew = true; break; }
      }
    }
  }
  return open;
}

function slide(lines, open, u, v, du, dv) {
  const step = Math.hypot(du, dv);
  if (step < 1e-5) return { u, v };
  const parts = Math.max(1, Math.ceil(step / 1.2));
  let x = u;
  let y = v;
  let moved = 0;
  for (let i = 0; i < parts; i++) {
    const sx = du / parts;
    const sy = dv / parts;
    const part = Math.hypot(sx, sy);
    if (moved + part > step + 1e-4) break;
    if (contains(lines, open, x + sx, y + sy)) { x += sx; y += sy; moved += part; continue; }
    const hit = closestPoint(lines, open, x, y);
    const along = sx * (hit.tx || 0) + sy * (hit.ty || 0);
    let mx = (hit.tx || 0) * along;
    let my = (hit.ty || 0) * along;
    const mag = Math.hypot(mx, my);
    const room = step - moved;
    if (mag > room && mag > 0) { mx *= room / mag; my *= room / mag; }
    const slideLen = Math.hypot(mx, my);
    if (slideLen < 1e-6) break;
    if (contains(lines, open, x + mx, y + my)) { x += mx; y += my; moved += slideLen; }
    else if (contains(lines, open, x + sx, y)) { x += sx; moved += Math.abs(sx); }
    else if (contains(lines, open, x, y + sy)) { y += sy; moved += Math.abs(sy); }
    else break;
  }
  return { u: x, v: y };
}

function closestPoint(lines, open, u, v) {
  let best = null;
  const ids = open ? [...open] : lines.map((_, i) => i);
  for (const i of ids) {
    const c = closest(lines[i], u, v);
    if (!best || c.slack < best.slack) best = c;
  }
  return best || { x: u, y: v, slack: 0 };
}

function heart(line) {
  return line[Math.floor((line.length - 1) / 2)];
}

function rememberSafe(world, lines, open, body) {
  const pathTo = body.pathTo || 0;
  if (pathTo) {
    body.safe = { scene: body.scene, u: body.u, v: body.v, pathTo };
    return;
  }
  const at = strokeAt(lines, open, body.u, body.v);
  if (!at) return;
  body.stroke = at.i;
  if (world === 'mushroom') {
    const h = heart(lines[at.i]);
    body.safe = { scene: body.scene, u: h[0], v: h[1], pathTo: 0 };
  } else body.safe = { scene: body.scene, u: body.u, v: body.v, pathTo: 0 };
}

function miss(body) {
  const safe = body.safe;
  body.scene = safe.scene;
  body.u = safe.u;
  body.v = safe.v;
  body.pathTo = safe.pathTo || 0;
  body.dropLine = null;
  body.hop = 0;
  body.hopV = 0;
  body.vx = 0;
  body.vy = 0;
  body.grounded = true;
  body.vine = null;
  body.flight = null;
  body.gliding = false;
  body.airUsed = false;
  body.momentum = 0;
  body.retry = { x: body.heldX, y: body.heldY };
}

function fly(body, target, seconds) {
  body.flight = { u: target[0], v: target[1], left: seconds, total: seconds, su: body.u, sv: body.v };
  body.grounded = false;
  body.vine = null;
  body.hopV = JUMP * 0.45;
}

function aimed(world, lines, body, su, sv) {
  const stroke = strokeAt(lines, landable(world, lines, body.scene, body.bells), body.u, body.v)?.i ?? body.stroke ?? 0;
  const options = [];
  for (const link of linksOf(world, body.scene)) {
    if (link.gap < GAP) continue;
    if (link.i === stroke) options.push(link);
    if (link.next === stroke) options.push({ ...link, from: link.to, to: link.from });
  }
  let best = null;
  for (const link of options) {
    const near = Math.hypot(body.u - link.from[0], body.v - link.from[1]);
    const dx = link.to[0] - body.u;
    const dy = link.to[1] - body.v;
    const dot = dx * su + dy * sv;
    if (near < 36 && dot > 8 && (!best || dot > best.dot)) best = { ...link, dot };
  }
  return best;
}

function tryGrab(world, lines, body, su, sv) {
  if (world !== 'forest' || body.vine) return;
  const link = aimed(world, lines, body, su, sv);
  if (!link) return;
  body.vine = { su: body.u, sv: body.v, to: link.to, age: 0, progress: 0, lift: 0 };
  body.grounded = false;
  body.flight = null;
}

function tryBell(lines, body) {
  if (body.bells.has(body.scene)) return false;
  const open = landable('castle', lines, body.scene, body.bells);
  if (open.size === lines.length) return false;
  let index = 0;
  for (const i of open) index = Math.max(index, i);
  const drum = lines[index][lines[index].length - 1];
  if (Math.hypot(body.u - drum[0], body.v - drum[1]) > 26) return false;
  const locked = lines.findIndex((_, i) => !open.has(i));
  body.bells.add(body.scene);
  fly(body, lips(lines[index], lines[locked]).to, 0.62);
  return true;
}

function bounce(lines, body, result) {
  const at = body.stroke;
  const line = lines[at];
  if (!line) return;
  const h = heart(line);
  const r = closest(line, body.u, body.v).r;
  if (Math.hypot(body.u - h[0], body.v - h[1]) < r * 0.38) return;
  const forward = linksOf('mushroom', body.scene).find(link => link.i === at && link.gap > 8);
  const back = linksOf('mushroom', body.scene).find(link => link.next === at && link.gap > 8);
  const link = forward || (back && { from: back.to, to: back.from, gap: back.gap });
  if (!link) return;
  const side = (body.u - h[0]) * (link.to[0] - h[0]) + (body.v - h[1]) * (link.to[1] - h[1]);
  body.bouncedUntil = 0.7;
  result.isJumped = true;
  if (side < 0 && Math.hypot(body.u - h[0], body.v - h[1]) > r * 0.28) {
    const dx = body.u - h[0];
    const dy = body.v - h[1];
    const len = Math.hypot(dx, dy) || 1;
    fly(body, [body.u + dx / len * 36, body.v + dy / len * 36], 0.42);
  } else fly(body, link.to, 0.55);
}

function updateFlight(lines, open, body, dt, result) {
  const flight = body.flight;
  flight.left -= dt;
  const t = Math.min(1, 1 - flight.left / flight.total);
  body.u = flight.su + (flight.u - flight.su) * t;
  body.v = flight.sv + (flight.v - flight.sv) * t;
  body.hop = Math.sin(t * Math.PI) * 3.2;
  body.hopV = t < 1 ? 2 : 0;
  body.grounded = false;
  if (t < 1) return result;
  body.flight = null;
  body.hop = 0;
  if (contains(lines, open, body.u, body.v)) {
    body.grounded = true;
    body.airUsed = false;
    body.hopV = 0;
  } else {
    miss(body);
    result.isRescued = true;
  }
  return result;
}

function tryRope(world, lines, body, su, sv) {
  if (world !== 'snow' || body.rope) return;
  const link = aimed(world, lines, body, su, sv);
  if (!link) return;
  body.rope = { su: body.u, sv: body.v, to: link.to, age: 0, dur: 0.9 };
  body.grounded = false;
  body.flight = null;
}

function updateRope(lines, open, body, jump, dt, result) {
  const rope = body.rope;
  rope.age += dt;
  const t = Math.min(1, rope.age / rope.dur);
  body.u = rope.su + (rope.to[0] - rope.su) * t;
  body.v = rope.sv + (rope.to[1] - rope.sv) * t - Math.sin(t * Math.PI) * 12;
  body.hop = 0.35;
  body.grounded = false;
  if (jump && t > 0.5) {
    body.rope = null;
    fly(body, rope.to, 0.24);
    result.isJumped = true;
    return result;
  }
  if (t < 1) return result;
  body.rope = null;
  body.hop = 0;
  body.hopV = 0;
  if (contains(lines, open, body.u, body.v)) {
    body.grounded = true;
    body.airUsed = false;
  } else {
    miss(body);
    result.isRescued = true;
  }
  return result;
}

function updateVine(body, jump, dt, result) {
  const vine = body.vine;
  // 只向对岸走一趟，停在岸前等玩家起跳。提前按下的第二跳也算数。
  vine.age += dt;
  if (jump) vine.isJumpQueued = true;
  const t = Math.min(1, vine.age / 0.5);
  const progress = 0.8 * t * (2 - t);
  vine.progress = progress;
  vine.lift = Math.sin(progress * Math.PI) * 16;
  body.u = vine.su + (vine.to[0] - vine.su) * progress;
  body.v = vine.sv + (vine.to[1] - vine.sv) * progress - vine.lift;
  body.hop = 0.45;
  body.hopV = 0;
  body.grounded = false;
  if (vine.isJumpQueued && progress >= 0.72) {
    fly(body, vine.to, 0.26);
    result.isJumped = true;
  }
  return result;
}

function atTip(line, atEnd, u, v, su, sv) {
  if (line.length === 1) {
    const [x, y, r] = line[0];
    const dx = u - x;
    const dy = v - y;
    const dist = Math.hypot(dx, dy);
    // 必须站在这一只圆上，走到边缘再向外推。远处的圆不能被当成出口。
    if (dist > r + 0.45 || dist < Math.min(r * 0.42, r - 3)) return false;
    return dx * su + dy * sv > 0.2;
  }
  const tip = atEnd ? line[line.length - 1] : line[0];
  const prev = atEnd ? line[line.length - 2] : line[1];
  const ox = tip[0] - prev[0];
  const oy = tip[1] - prev[1];
  const olen = Math.hypot(ox, oy) || 1;
  const outward = su * ox / olen + sv * oy / olen;
  return Math.hypot(u - tip[0], v - tip[1]) < Math.max(10, tip[2] * 0.65) && outward > 0.25;
}

function snap(lines, x, y) {
  let best = null;
  for (const line of lines) {
    const c = closest(line, x, y);
    if (!best || c.d < best.d) best = c;
  }
  return [best.x, best.y];
}

function nudgeOff(lines, x, y) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const len = Math.hypot(dx, dy);
    const u = x + dx / len * 24;
    const v = y + dy / len * 24;
    if (contains(lines, null, u, v)) return { u, v };
  }
  return { u: x, v: y };
}

function put(body, world, scene, atEnd) {
  const lines = PAINTED_ROUTES[world][scene - 1];
  const line = atEnd ? lines[lines.length - 1] : lines[0];
  const tip = atEnd ? line[line.length - 1] : line[0];
  const inner = atEnd ? (line[line.length - 2] || tip) : (line[1] || tip);
  const dx = inner[0] - tip[0];
  const dy = inner[1] - tip[1];
  const len = Math.hypot(dx, dy) || 1;
  let u = tip[0] + dx / len * Math.min(28, len * 0.65);
  let v = tip[1] + dy / len * Math.min(28, len * 0.65);
  if (!contains(lines, null, u, v)) { u = tip[0]; v = tip[1]; }
  body.scene = scene;
  body.u = u;
  body.v = v;
  body.hop = 0;
  body.hopV = 0;
  body.grounded = true;
  body.portal = 0.4;
  body.vine = null;
  body.rope = null;
  body.sand = false;
  body.flight = null;
  body.gliding = false;
  body.airUsed = false;
  body.stroke = atEnd ? lines.length - 1 : 0;
  body.pathTo = 0;
  body.safe = { scene, u, v, pathTo: 0 };
}

function arriveNear(body, world, parent, detourScene) {
  const door = PAINTED_DETOURS[world][detourScene - 10];
  const lines = PAINTED_ROUTES[world][parent - 1];
  const spot = snap(lines, door.at[0], door.at[1]);
  const place = nudgeOff(lines, spot[0], spot[1]);
  body.scene = parent;
  body.u = place.u;
  body.v = place.v;
  body.hop = 0;
  body.hopV = 0;
  body.grounded = true;
  body.portal = 0.45;
  body.vine = null;
  body.flight = null;
  body.pathTo = 0;
  body.safe = { scene: parent, u: place.u, v: place.v, pathTo: 0 };
}

function neighborTip(world, scene, dir) {
  const dest = scene + dir;
  if (dest < 1 || dest > 9) return null;
  const routes = PAINTED_ROUTES[world][dest - 1];
  const line = dir < 0 ? routes[routes.length - 1] : routes[0];
  return dir < 0 ? line[line.length - 1] : line[0];
}

function towardTip(body, tip, su, sv) {
  if (!tip) return false;
  const dx = tip[0] - body.u;
  const dy = tip[1] - body.v;
  const len = Math.hypot(dx, dy) || 1;
  return su * dx / len + sv * dy / len > 0.2;
}

function nearestDoor(world, lines, scene, u, v) {
  let best = null;
  if (scene > 8) return null;
  for (let index = 0; index < 3; index++) {
    const door = PAINTED_DETOURS[world][index];
    if (door.from !== scene) continue;
    const spot = snap(lines, door.at[0], door.at[1]);
    const dist = Math.hypot(u - spot[0], v - spot[1]);
    if (!best || dist < best.dist) best = { index, spot, dist };
  }
  return best;
}

function portals(world, body, lines, su, sv, result, use) {
  const scene = body.scene;
  const door = nearestDoor(world, lines, scene, body.u, body.v);
  body.nearDoor = !body.pathTo && !!(door && door.dist < 18);
  if (use && body.nearDoor) body.asked = true;
  if (!body.nearDoor) body.asked = false;
  if (body.pathTo || scene !== 9 || Math.hypot(su, sv) < 0.2) return;
  const last = lines[lines.length - 1];
  const tip = last[last.length - 1];
  const prev = last[last.length - 2] || [tip[0] - 10, tip[1]];
  const ox = tip[0] - prev[0];
  const oy = tip[1] - prev[1];
  const olen = Math.hypot(ox, oy) || 1;
  const relx = body.u - tip[0];
  const rely = body.v - tip[1];
  // 第 9 幅出口小圆常被宽路面盖住，走出圆外仍算撞上出口。
  if (Math.hypot(relx, rely) <= tip[2] + 40 && relx * ox + rely * oy > -4 * olen && su * ox + sv * oy > 0.2 * olen) result.finish = true;
}

function routeAlong(lines, u, v) {
  const pts = lines.flat();
  if (pts.length < 2) return 0;
  let total = 0;
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    seg.push(d);
    total += d;
  }
  let best = 0;
  let acc = 0;
  let bestD = Infinity;
  for (let i = 0; i < seg.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const len2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((u - a[0]) * abx + (v - a[1]) * aby) / len2));
    const d = Math.hypot(u - (a[0] + abx * t), v - (a[1] + aby * t));
    if (d < bestD) { bestD = d; best = (acc + seg[i] * t) / (total || 1); }
    acc += seg[i];
  }
  return best;
}

function ridingPath(world, body) {
  if (!body.pathTo) return null;
  const found = pathsOut(world, body.scene).find(item => item.path.to === body.pathTo);
  if (!found) body.pathTo = 0;
  return found || null;
}

function bridgeChoices(world, scene) {
  const list = pathsOut(world, scene).map(item => ({ kind: 'out', line: item.line, path: item.path }));
  const incoming = pathIn(world, scene);
  if (incoming) list.push({ kind: 'in', line: incoming.line, path: incoming.path });
  return list;
}

// 桥要和当前能走的笔接上。隔着机关空隙的路不能跳上去。
function touchesOpen(lines, open, bridge) {
  const ids = open ? [...open] : lines.map((_, i) => i);
  for (const i of ids) if (lips(lines[i], bridge).gap <= 2) return true;
  return false;
}

function pickBridge(world, scene, lines, open, u, v) {
  let best = null;
  for (const item of bridgeChoices(world, scene)) {
    if (!touchesOpen(lines, open, item.line)) continue;
    const hit = closest(item.line, u, v);
    if (hit.slack > 0.35) continue;
    if (!best || hit.slack < best.slack) best = { ...item, slack: hit.slack };
  }
  return best;
}

function mountBridge(world, body, bridge, u, v) {
  if (bridge.kind === 'in') {
    const parent = bridge.path.from;
    const shifted = shiftFoot(world, body.scene, parent, u, v);
    body.u = shifted.u;
    body.v = shifted.v;
    body.scene = parent;
    body.pathTo = bridge.path.to;
    body.detourFrom = parent;
    return;
  }
  body.u = u;
  body.v = v;
  body.pathTo = bridge.path.to;
}

function strokeUnder(lines, u, v) {
  let best = 0;
  let slack = Infinity;
  for (let i = 0; i < lines.length; i++) {
    const next = closest(lines[i], u, v).slack;
    if (next < slack) { slack = next; best = i; }
  }
  return best;
}

function movingToward(tip, u, v, du, dv) {
  if (Math.hypot(du, dv) < 1e-4) return true;
  return (tip[0] - u) * du + (tip[1] - v) * dv > 0;
}

// 端点附近、并且脚已经在对应那一笔上，才把桥交还给原画。弯桥中途碰上别的路面不算。
function endContact(tip, u, v, du, dv, lines, stroke, pu, pv, leaving) {
  if (Math.hypot(u - tip[0], v - tip[1]) > Math.max(10, tip[2] || 10)) return false;
  if (!lines[stroke] || !contains([lines[stroke]], null, pu, pv)) return false;
  return movingToward(tip, u, v, du, dv) || leaving;
}

function placeOnPaint(body, scene, u, v, stroke, detourFrom) {
  body.u = u;
  body.v = v;
  body.scene = scene;
  body.pathTo = 0;
  body.stroke = stroke;
  if (detourFrom) body.detourFrom = detourFrom;
}

function releaseBridge(world, body, riding, u, v, du, dv) {
  const line = riding.line;
  const start = line[0];
  const end = line[line.length - 1];
  const from = body.scene;
  const to = riding.path.to;
  const fromLines = PAINTED_ROUTES[world][from - 1];
  const toLines = PAINTED_ROUTES[world][to - 1];
  if (!fromLines || !toLines) return false;
  const leaving = !contains([line], null, u, v);
  const fromStroke = strokeUnder(fromLines, start[0], start[1]);
  const spots = [[u, v]];
  if (leaving && (u !== body.u || v !== body.v)) spots.push([body.u, body.v]);
  for (const [pu, pv] of spots) {
    const shifted = shiftFoot(world, from, to, pu, pv);
    const hitFrom = endContact(start, pu, pv, du, dv, fromLines, fromStroke, pu, pv, leaving);
    const hitTo = endContact(end, pu, pv, du, dv, toLines, 0, shifted.u, shifted.v, leaving);
    if (!hitFrom && !hitTo) continue;
    const step = Math.hypot(du, dv);
    let useTo = hitTo && !hitFrom;
    if (hitTo && hitFrom) {
      if (step >= 1e-4) {
        const toDot = (end[0] - pu) * du + (end[1] - pv) * dv;
        const fromDot = (start[0] - pu) * du + (start[1] - pv) * dv;
        useTo = toDot >= fromDot;
      } else {
        useTo = Math.hypot(pu - end[0], pv - end[1]) <= Math.hypot(pu - start[0], pv - start[1]);
      }
    }
    if (useTo) {
      placeOnPaint(body, to, shifted.u, shifted.v, 0, to >= 10 ? from : 0);
      return true;
    }
    placeOnPaint(body, from, pu, pv, fromStroke, 0);
    return true;
  }
  return false;
}

function moveOnBridge(world, body, riding, du, dv) {
  const nx = body.u + du;
  const ny = body.v + dv;
  if (releaseBridge(world, body, riding, nx, ny, du, dv)) return;
  const moved = slide([riding.line], null, body.u, body.v, du, dv);
  body.u = moved.u;
  body.v = moved.v;
}

function groundMove(world, body, lines, open, du, dv) {
  const riding = ridingPath(world, body);
  if (riding) {
    moveOnBridge(world, body, riding, du, dv);
    return;
  }
  const nx = body.u + du;
  const ny = body.v + dv;
  if (contains(lines, open, nx, ny)) {
    body.u = nx;
    body.v = ny;
    return;
  }
  const bridge = pickBridge(world, body.scene, lines, open, nx, ny);
  if (bridge) {
    mountBridge(world, body, bridge, nx, ny);
    return;
  }
  const moved = slide(lines, open, body.u, body.v, du, dv);
  body.u = moved.u;
  body.v = moved.v;
}

function nearerEnd(line, u, v) {
  const a = line[0];
  const b = line[line.length - 1];
  return Math.hypot(a[0] - u, a[1] - v) <= Math.hypot(b[0] - u, b[1] - v) ? a : b;
}

// 洞穴第一幅的三段下台阶。直接瞄准下一阶靠这边的前部，不拿最近缝隙的 32 像素。
function caveLip(world, lines, body) {
  if (world !== 'cave' || body.pathTo || body.scene !== 1) return null;
  const stroke = body.stroke ?? 0;
  if (stroke < 0 || stroke + 1 >= lines.length) return null;
  const here = lines[stroke];
  const next = lines[stroke + 1];
  if (!here?.length || !next?.length) return null;
  let pair = null;
  for (const tip of [next[0], next[next.length - 1]]) {
    const hereTip = nearerEnd(here, tip[0], tip[1]);
    const gap = Math.hypot(tip[0] - hereTip[0], tip[1] - hereTip[1]);
    if (!pair || gap < pair.gap) pair = { tip, hereTip, gap };
  }
  if (!pair || pair.tip[1] < pair.hereTip[1] + 4 || pair.gap >= GAP) return null;
  if (Math.hypot(body.u - pair.hereTip[0], body.v - pair.hereTip[1]) > 58) return null;
  const inward = pair.tip === next[0] ? (next[1] || next[0]) : (next[next.length - 2] || next[0]);
  const dx = inward[0] - pair.tip[0];
  const dy = inward[1] - pair.tip[1];
  const span = Math.hypot(dx, dy) || 1;
  const pull = Math.min(16, span * 0.62);
  return { line: stroke + 1, u: pair.tip[0] + dx / span * pull, v: pair.tip[1] + dy / span * pull };
}

function caveStep(world, lines, body, su, sv) {
  const lip = caveLip(world, lines, body);
  if (!lip) return null;
  if (su < -0.2 && sv < 0.25) return null;
  if (su <= 0.25 && sv <= 0.25) return null;
  return lip;
}

// 下落时把落点收到下一阶前部。每帧不超过跑步速度，不把人瞬移过去。
function guideDrop(body, du, dv, dt) {
  const dx = body.dropU - body.u;
  const dy = body.dropV - body.v;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(Math.hypot(du, dv), SPEED * BOARD_UNIT * dt);
  if (dist < 0.8) return { du: du * 0.2, dv: dv * 0.2 };
  const speed = Math.min(step * 1.25, dist);
  return { du: dx / dist * speed, dv: dy / dist * speed };
}

function catchDrop(lines, body) {
  if (body.dropLine == null) return false;
  const line = lines[body.dropLine];
  if (!line) return false;
  const hit = closest(line, body.u, body.v);
  if (!hit || hit.slack > 8) return false;
  const take = Math.min(hit.d, 6);
  if (hit.d > 0.05) {
    body.u += (hit.x - body.u) / hit.d * take;
    body.v += (hit.y - body.v) / hit.d * take;
  }
  body.stroke = body.dropLine;
  body.dropLine = null;
  return closest(line, body.u, body.v).slack <= 0.35;
}

function landFoot(world, body, lines, open) {
  if (body.pathTo) {
    const riding = ridingPath(world, body);
    if (!riding) return false;
    if (releaseBridge(world, body, riding, body.u, body.v, 0, 0)) return true;
    return contains([riding.line], null, body.u, body.v);
  }
  if (contains(lines, open, body.u, body.v)) return true;
  const bridge = pickBridge(world, body.scene, lines, open, body.u, body.v);
  if (bridge) {
    mountBridge(world, body, bridge, body.u, body.v);
    return true;
  }
  return false;
}

export function stepBody(world, body, input, dt) {
  const lines = PAINTED_ROUTES[world][body.scene - 1];
  let ax = Math.max(-1, Math.min(1, input.x || 0));
  let ay = Math.max(-1, Math.min(1, input.y || 0));
  const stick = Math.hypot(ax, ay);
  if (stick > 1) { ax /= stick; ay /= stick; }
  const jump = !!input.jump;
  const held = !!input.held;
  const use = !!input.use;
  const pace = SPEED * (input.speed || 1);
  const jumpMul = input.jumpMul || 1;
  body.heldX = Math.sign(ax);
  body.heldY = Math.sign(ay);
  if (body.pathTo == null) body.pathTo = 0;
  if (body.safe && body.safe.pathTo == null) body.safe.pathTo = body.pathTo;
  body.portal = Math.max(0, (body.portal || 0) - dt);
  body.bouncedUntil = Math.max(0, (body.bouncedUntil || 0) - dt);
  body.gliding = false;
  const result = { isJumped: false, isRescued: false, isDropped: false, isTraversed: false, note: false, finish: false };
  if (body.retry) {
    // 失手后要先松开方向和跳跃，按着原来的键不能自动过机关。
    if (body.heldX || body.heldY || jump || held) { body.vx = 0; body.vy = 0; return result; }
    body.retry = null;
  }
  const su = ax;
  const sv = -ay;
  const open = landable(world, lines, body.scene, body.bells);
  if (body.vine) return updateVine(body, jump, dt, result);
  if (body.rope) return updateRope(lines, open, body, jump, dt, result);
  if (body.flight) return updateFlight(lines, open, body, dt, result);

  if (jump && body.grounded) {
    if (!body.pathTo && world === 'cave') {
      const link = aimed(world, lines, body, su, sv);
      if (link) {
        fly(body, link.to, 0.72);
        body.usedLight = true;
        result.isJumped = true;
        return result;
      }
    }
    if (!body.pathTo && world === 'castle' && tryBell(lines, body)) {
      result.isJumped = true;
      result.note = true;
      return result;
    }
    const step = caveStep(world, lines, body, su, sv);
    body.dropLine = step ? step.line : null;
    if (step) { body.dropU = step.u; body.dropV = step.v; }
    body.hopV = JUMP * jumpMul;
    body.grounded = false;
    body.airUsed = false;
    result.isJumped = true;
  } else if (jump && !body.grounded && !body.airUsed) {
    body.hopV = JUMP * jumpMul;
    body.airUsed = true;
    result.isJumped = true;
  }

  if (world === 'cave' && body.scene === 3 && body.grounded && use && !body.nearDoor) body.sand = true;
  if (body.sand && jump) {
    body.sand = false;
    body.hopV = JUMP * jumpMul * 0.85;
    body.grounded = false;
    body.airUsed = false;
    result.isJumped = true;
  }
  const len = Math.hypot(su, sv);
  if (body.grounded && len > 0.2) {
    const ux = su / len;
    const uy = sv / len;
    if (body.momentum > 1 && ux * body.momU + uy * body.momV < 0.2) body.momentum = 0;
    body.momU = ux;
    body.momV = uy;
    body.momentum = Math.min(11, body.momentum + 14 * dt);
  } else if (body.grounded) body.momentum = Math.max(0, body.momentum - 8 * dt);

  const snowGlide = world === 'snow' && !body.grounded && held && body.momentum > 6 && body.hopV <= 0;
  const skyGlide = world === 'sky' && !body.grounded && held && body.hopV <= 0;
  body.gliding = snowGlide || skyGlide;

  const speed = pace * (body.sand ? 1.85 : 1);
  let du;
  let dv;
  if (snowGlide) {
    const spd = Math.min(10, body.momentum);
    du = body.momU * spd * BOARD_UNIT * dt;
    dv = body.momV * spd * BOARD_UNIT * dt;
    body.vx = body.momU * spd;
    body.vy = -body.momV * spd;
  } else if (skyGlide) {
    // 跳得矮的家人把滑翔翼放平一点，同一段云隙也过得去。
    const spd = (len > 0.15 ? 7.6 : 5.2) * (1.14 / Math.max(jumpMul, 0.85));
    du = (len > 0.15 ? su / len : body.momU) * spd * BOARD_UNIT * dt;
    dv = (len > 0.15 ? sv / len : body.momV) * spd * BOARD_UNIT * dt;
    body.vx = du / (BOARD_UNIT * dt || 1);
    body.vy = -dv / (BOARD_UNIT * dt || 1);
  } else {
    body.vx = ax * speed;
    body.vy = ay * speed;
    du = body.vx * BOARD_UNIT * dt;
    dv = -body.vy * BOARD_UNIT * dt;
  }

  if (body.grounded) {
    groundMove(world, body, lines, open, du, dv);
    const here = PAINTED_ROUTES[world][body.scene - 1];
    const hereOpen = body.pathTo ? null : landable(world, here, body.scene, body.bells);
    body.hop = 0;
    body.hopV = 0;
    rememberSafe(world, here, hereOpen, body);
    portals(world, body, here, su, sv, result, use);
  } else {
    if (body.dropLine != null) ({ du, dv } = guideDrop(body, du, dv, dt));
    body.u += du;
    body.v += dv;
    body.hopV -= GRAVITY * dt;
    if (body.gliding) body.hopV = Math.max(body.hopV, world === 'sky' ? -1.25 * Math.max(jumpMul, 0.85) / 1.14 : -1.25);
    body.hop += body.hopV * dt;
    if (!body.pathTo && world === 'forest') tryGrab(world, lines, body, su || body.momU, sv || body.momV);
    if (!body.pathTo && world === 'snow') tryRope(world, lines, body, su || body.momU, sv || body.momV);
    if (body.vine || body.rope) return result;
    if (body.hop <= 0 && body.hopV <= 0) {
      body.hop = 0;
      body.hopV = 0;
      const dropped = body.dropLine;
      const fromBridge = !!body.pathTo;
      const landed = landFoot(world, body, lines, open) || catchDrop(lines, body);
      if (landed) {
        body.grounded = true;
        body.airUsed = false;
        body.dropLine = null;
        const here = PAINTED_ROUTES[world][body.scene - 1];
        const hereOpen = body.pathTo ? null : landable(world, here, body.scene, body.bells);
        if (!body.pathTo) {
          if (dropped != null && here[dropped] && closest(here[dropped], body.u, body.v).slack <= 1) body.stroke = dropped;
          else {
            const at = strokeAt(here, hereOpen, body.u, body.v);
            if (at) body.stroke = at.i;
          }
        }
        if (world === 'mushroom' && !fromBridge && !body.pathTo) bounce(here, body, result);
        if (body.grounded && !body.flight) rememberSafe(world, here, hereOpen, body);
      } else {
        miss(body);
        result.isRescued = true;
      }
    }
  }
  if (!body.pathTo && body.grounded && !paintedContains(world, body.scene, body.u, body.v)) {
    body.u = Math.max(0, Math.min(BOARD_W, body.u));
    body.v = Math.max(0, Math.min(BOARD_H, body.v));
  }
  if (body.scene !== 3) body.sand = false;
  body.stepLip = !!(body.dropLine != null || caveLip(world, PAINTED_ROUTES[world][body.scene - 1], body));
  if ((body.pathTo || 0) > 0 && body.pathTo < 10) body.along = 1;
  else if (!((body.pathTo || 0) >= 10)) body.along = routeAlong(PAINTED_ROUTES[world][body.scene - 1], body.u, body.v);
  if (Math.abs(ax) > 0.2) body.facing = Math.sign(ax);
  if (body.grounded) body.walk += Math.hypot(du, dv) / BOARD_UNIT;
  return result;
}

export function paintedPercent(body) {
  if (!body) return 0;
  if (body.finished) return 100;
  const scene = body.scene >= 10 ? (body.detourFrom || 1) : body.scene;
  const along = body.scene === 9 ? 0.72 + 0.2 * (body.along || 0) : (body.along || 0);
  const base = scene >= 9 ? 8 : scene;
  const t = body.scene >= 10 ? (base - 1 + 0.45) : (base - 1 + along);
  return Math.max(0, Math.min(99, Math.round(100 * t / 8)));
}

const HINTS = {
  forest: '跳起来抓住藤，再跳一次到对岸。',
  cave: '弯沙要自己走。大缺口靠近岸边再跳。',
  mushroom: '落到伞心会停住，落到边上会弹过去。',
  snow: '顺着雪坡跑起来，下落时按住跳跃滑过去。',
  sky: '下落时按住跳跃张开滑翔翼，松开就收。',
  castle: '跳上鼓面，顶响金钟，琴桥才会铺好。',
};

export function paintedHint(world, body) {
  if (!body) return HINTS[world] || '';
  if (body.retry) return '松开按键，再按一次。';
  if ((body.pathTo || 0) >= 10) return '顺着岔路走，走回去就回到大路。';
  if (body.pathTo) return '顺着这条路往前，回头也能走回去。';
  if (body.stepLip) return '朝右、朝下或右下跳，落到下一层石阶。';
  if (body.asked && body.nearDoor) return '顺着岔路走进去，走回来就回到大路。';
  if (body.nearDoor) return '按 L 看这条岔路。';
  if (body.vine) return '抓稳啦，再跳一次到对岸！';
  if (body.rope) return '滑到对岸再跳下来。';
  if (body.sand) return '在沙子里转向，按跳跃冲出去。';
  if (world === 'cave' && body.scene === 3) return '按 L 钻进沙子，再按跳跃冲出去。';
  if (body.flight) return '稳住，落到对面。';
  if (body.gliding && world === 'sky') return '松开跳跃，落到岛上。';
  if (body.gliding) return '按住跳跃滑过去。';
  return HINTS[world] || '';
}

export function placeBody(player, body) {
  const world = toWorld(body.u, body.v, Math.max(0, body.hop));
  player.x = world.x;
  player.y = world.y;
  player.z = 0;
  player.vx = body.vx;
  player.vy = body.hopV;
  player.vz = 0;
  player.isGrounded = body.grounded && !body.flight;
  player.facing = body.facing || 1;
  player.gliding = !!body.gliding;
  player.vine = body.vine ? { isMoving: body.vine.progress < 0.8 } : null;
  player.angle = body.vine?.angle || 0;
  player.flight = body.flight ? { kind: 'paint' } : null;
  player.sand = body.sand ? { buried: true } : null;
  player.rope = body.rope ? { isMoving: true } : null;
  player.grip = null;
  player.walkDistance = body.walk || 0;
  player.usedLight = !!body.usedLight;
  player.painted = body;
}

function polyline(routes, scene) {
  const pts = [];
  for (const line of routes[scene - 1]) {
    if (line.length === 1) { pts.push(line[0]); continue; }
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const steps = Math.max(1, Math.ceil(len / 10));
      for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
        const t = s / steps;
        pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
  }
  return pts.length ? pts : [[200, 112, 8]];
}

function pointOn(routes, scene, t) {
  const pts = polyline(routes, scene);
  const index = Math.max(0, Math.min(pts.length - 1, Math.round(t * (pts.length - 1))));
  return { scene, u: pts[index][0], v: pts[index][1] };
}

function slotsFor(routes, scenes, skipScene1) {
  const slots = [];
  for (const scene of scenes) {
    const pts = polyline(routes, scene);
    let walked = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) walked += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (scene === 1 && walked < skipScene1) continue;
      slots.push({ scene, u: pts[i][0], v: pts[i][1] });
    }
  }
  return slots;
}

function spread(slots, count) {
  if (!count || !slots.length) return [];
  const chosen = [];
  for (let i = 0; i < count; i++) {
    const index = Math.min(slots.length - 1, Math.floor((i + 0.5) * slots.length / count));
    chosen.push(slots[index]);
  }
  return chosen;
}

const MARK_KIND = { forest: 'vine', cave: 'star', mushroom: 'cap', snow: 'rope', sky: 'wind', castle: 'drum' };

export function paintedMarks(world, scene) {
  const lines = PAINTED_ROUTES[world][scene - 1];
  const marks = [];
  const last = lines[lines.length - 1];
  const tip = last[last.length - 1];
  const prev = last[last.length - 2] || tip;
  marks.push({ kind: 'exit', u: tip[0], v: tip[1], dx: tip[0] - prev[0], dy: tip[1] - prev[1] });
  if (scene > 1) {
    const first = lines[0];
    const a = first[0];
    const b = first[1] || a;
    marks.push({ kind: 'back', u: a[0], v: a[1], dx: a[0] - b[0], dy: a[1] - b[1] });
  }
  if (scene <= 8) {
    for (let index = 0; index < 3; index++) {
      const door = PAINTED_DETOURS[world][index];
      if (door.from !== scene) continue;
      const spot = snap(lines, door.at[0], door.at[1]);
      marks.push({ kind: 'door', u: spot[0], v: spot[1] });
    }
  }
  for (const link of linksOf(world, scene)) {
    if (link.gap < GAP) continue;
    marks.push({ kind: MARK_KIND[world] || 'gap', u: link.from[0], v: link.from[1], to: link.to });
  }
  if (world === 'cave' && scene === 3) marks.push({ kind: 'sand', u: lines[0][0][0], v: lines[0][0][1] });
  if (world === 'castle') {
    const open = landable('castle', lines, scene, new Set());
    let index = 0;
    for (const i of open) index = Math.max(index, i);
    const drum = lines[index][lines[index].length - 1];
    marks.push({ kind: 'drum', u: drum[0], v: drum[1] });
    if (open.size < lines.length) {
      const locked = lines.findIndex((_, i) => !open.has(i));
      const bell = lines[locked][0];
      marks.push({ kind: 'bell', u: bell[0], v: bell[1] });
    }
  }
  return marks;
}

export function bindPaintedWorld(world) {
  const id = world.course?.id;
  const routes = PAINTED_ROUTES[id];
  if (!routes) return;
  world.course.revision = 5;
  const spawn = createPaintedBody();
  put(spawn, id, 1, false);
  spawn.portal = 0;
  const bossLines = routes[8];
  const bossTip = bossLines[bossLines.length - 1];
  const tip = bossTip[bossTip.length - 1];
  world.finish.painted = { scene: 9, u: tip[0], v: tip[1] };
  const samples = [];
  for (let scene = 0; scene < 8; scene++) {
    for (const line of routes[scene]) for (const pt of line) samples.push({ scene: scene + 1, u: pt[0], v: pt[1] });
  }
  const flags = world.platforms.filter(p => p.isCheckpoint && !p.isFinish && !p.isMoving).sort((a, b) => a.x - b.x);
  flags.forEach((flag, i) => {
    const t = flags.length <= 1 ? 0 : i / (flags.length - 1);
    flag.painted = samples[Math.round(t * (samples.length - 1))];
  });
  world.start.painted = { scene: 1, u: spawn.u, v: spawn.v };
  const normals = world.enemies.filter(enemy => !enemy.isBoss);
  // 弯路的路程可能很长，怪却还在起点旁。按直线距离留出起步和双向落脚的位置。
  const patrol = slotsFor(routes, [1, 2, 3, 4, 5, 6, 7, 8], 90).filter(({ scene, u, v }) => {
    if (scene === 1 && Math.hypot(u - spawn.u, v - spawn.v) < 100) return false;
    return linksOf(id, scene).every(link =>
      Math.hypot(u - link.from[0], v - link.from[1]) >= 18 &&
      Math.hypot(u - link.to[0], v - link.to[1]) >= 18);
  });
  const enemySlots = spread(patrol, normals.length);
  normals.forEach((enemy, i) => {
    const slot = enemySlots[i] || pointOn(routes, 2 + (i % 7), 0.5);
    enemy.paintedScene = slot.scene;
    enemy.paintedU = slot.u;
    enemy.paintedV = slot.v;
    enemy.z = 0;
  });
  const boss = world.enemies.find(enemy => enemy.isBoss);
  const arena = boss && world.bossArenas[boss.arenaId];
  if (boss && arena) {
    const spot = pointOn(routes, 9, 0.38);
    const pt = [spot.u, spot.v];
    boss.paintedU = pt[0];
    boss.paintedV = pt[1];
    boss.z = 0;
    let minU = 400;
    let maxU = 0;
    let maxV = 0;
    for (const stroke of routes[8]) for (const [u, v] of stroke) {
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      maxV = Math.max(maxV, v);
    }
    arena.left = minU / BOARD_UNIT - 1;
    arena.right = maxU / BOARD_UNIT + 1;
    arena.y = (BOARD_H - maxV) / BOARD_UNIT;
    const home = toWorld(pt[0], pt[1]);
    boss.x = home.x;
    boss.y = home.y;
    boss.baseY = home.y;
    boss.warningX = home.x;
    boss.warningY = home.y;
    boss.minX = arena.left;
    boss.maxX = arena.right;
  }
  const pieceScenes = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12];
  const pieces = (world.supplies || []).filter(item => item.kind === 'piece');
  pieces.forEach((item, i) => {
    const scene = pieceScenes[i % pieceScenes.length];
    const spot = pointOn(routes, scene, 0.62);
    item.painted = spot;
    item.z = 0;
  });
  const otherSupplies = (world.supplies || []).filter(item => item.kind !== 'piece');
  spread(slotsFor(routes, [1, 2, 3, 4, 5, 6, 7, 8], 70), otherSupplies.length).forEach((slot, i) => {
    otherSupplies[i].painted = slot;
    otherSupplies[i].z = 0;
  });
  const treasures = world.treasures || [];
  spread(slotsFor(routes, [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12], 50), treasures.length).forEach((slot, i) => {
    treasures[i].painted = slot;
    treasures[i].z = 0;
  });
  if (treasures[0]) {
    const bank = pointOn(routes, 1, 0.78);
    treasures[0].painted = bank;
  }
}

export function flagNear(world, body) {
  let best = null;
  for (const platform of world.platforms) {
    if (!platform.painted || platform.isFinish || platform.painted.scene !== body.scene) continue;
    const d = Math.hypot(body.u - platform.painted.u, body.v - platform.painted.v);
    if (d < 18 && (!best || d < best.d)) best = { platform, d };
  }
  return best?.platform || null;
}
