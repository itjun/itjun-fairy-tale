import * as THREE from 'three';
import { BOARD_UNIT } from '../../shared/courses/painted-ground.js';
import { CHARACTERS } from './characters.js';
import { mountStage } from './painted-stage.js';

const SCALE = 3;
const SPRITE = 4;
const PLAYER_SCALE = 1.48;
const FLAG_COLORS = ['#e34268', '#ffb22b', '#2cbb89', '#74ceff', '#d883ed'];

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function bindMap(game, canvas, colorSpace = THREE.SRGBColorSpace) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = colorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  const maxA = game.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
  map.anisotropy = maxA;
  map.flipY = true;
  map.premultiplyAlpha = false;
  map.needsUpdate = true;
  game.resources.push(map);
  return map;
}

function spriteMesh(game, map, order, parent) {
  const material = game.material(new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }));
  const mesh = new THREE.Mesh(game.planeGeometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  parent.add(mesh);
  return { material, mesh };
}

function resize(canvas, bw, bh, scale) {
  const w = Math.max(1, Math.ceil(bw * scale));
  const h = Math.max(1, Math.ceil(bh * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function useBoard(ctx, minU, minV, scale) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -minU * scale, -minV * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function rand(seed) {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function curve(a, c, b, n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
    ]);
  }
  return pts;
}

function pointAt(a, c, b, t) {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ];
}

function bow(a, b, side, drop) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [
    (a[0] + b[0]) / 2 + (-dy / len) * side,
    (a[1] + b[1]) / 2 + (dx / len) * side + drop,
  ];
}

function roughen(pts, amp, seed) {
  const next = rand(seed);
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    return [p[0] + (next() - 0.5) * amp, p[1] + (next() - 0.5) * amp];
  });
}

function strokeCrayon(ctx, pts, width, dark, light) {
  if (pts.length < 2) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.lineWidth = width * 1.7;
  ctx.strokeStyle = dark;
  ctx.stroke();
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] - width * 0.18) : ctx.moveTo(p[0], p[1] - width * 0.18)));
  ctx.lineWidth = width;
  ctx.strokeStyle = light;
  ctx.stroke();
}

function feetOf(marks) {
  const feet = [];
  for (const mark of marks) {
    feet.push([mark.u, mark.v]);
    if (mark.to) feet.push([mark.to[0], mark.to[1]]);
  }
  return feet;
}

function leaf(ctx, x, y, rot, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(3.3 * scale, 2.5 * scale, 0.15 * scale, 7.4 * scale);
  ctx.quadraticCurveTo(-3.5 * scale, 2.7 * scale, 0, 0);
  ctx.fillStyle = '#b8ed2c';
  ctx.strokeStyle = '#203400';
  ctx.lineWidth = 0.75;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0.5);
  ctx.quadraticCurveTo(0.25 * scale, 3.2 * scale, 0, 6.3 * scale);
  ctx.strokeStyle = '#3f6e10';
  ctx.lineWidth = 0.35;
  ctx.stroke();
  ctx.restore();
}

function ring(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = r > 3.6 ? 2.35 : 1.7;
  ctx.strokeStyle = '#f38600';
  ctx.stroke();
  ctx.lineWidth = r > 3.6 ? 1 : 0.7;
  ctx.strokeStyle = '#fff2ae';
  ctx.stroke();
}

function tendril(ctx, a, b, side, seed, ringR) {
  const pts = roughen(curve(a, bow(a, b, side, 7), b, 22), 1.2, seed);
  strokeCrayon(ctx, pts, 2.05, '#2e3813', '#9ed13c');
  for (let i = 2; i < pts.length - 2; i += 4) {
    const p = pts[i];
    const n = pts[i + 1];
    const ang = Math.atan2(n[1] - p[1], n[0] - p[0]) + (i % 8 ? 1.05 : -1.05);
    leaf(ctx, p[0], p[1], ang, 0.82);
  }
  if (ringR) ring(ctx, b[0], b[1], ringR);
}

function vineEnds(mark) {
  const to = mark.to;
  const anchor = [(mark.u + to[0]) / 2, -6];
  const dx = to[0] - mark.u;
  const dy = to[1] - mark.v;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const near = [mark.u + ux * 14, mark.v - 20];
  const far = [to[0] - ux * 14, to[1] - 20];
  return { anchor, near, far };
}

function vineBox(ends) {
  const minU = Math.min(ends.anchor[0], ends.near[0], ends.far[0]) - 56;
  const maxU = Math.max(ends.anchor[0], ends.near[0], ends.far[0]) + 56;
  const minV = Math.min(ends.anchor[1], ends.near[1] - 48, ends.far[1] - 48) - 8;
  const maxV = Math.max(ends.near[1], ends.far[1]) + 18;
  return { minU, minV, bw: maxU - minU, bh: maxV - minV };
}

function paintVine(ctx, box, ends, hand) {
  useBoard(ctx, box.minU, box.minV, SCALE);
  leaf(ctx, ends.anchor[0] - 2, ends.anchor[1] + 5, -0.5, 0.9);
  leaf(ctx, ends.anchor[0] + 3, ends.anchor[1] + 8, 0.7, 0.75);
  if (!hand) {
    tendril(ctx, ends.anchor, ends.near, 15, 4, 4.3);
    tendril(ctx, ends.anchor, ends.far, -15, 11, 4.3);
    return;
  }
  const slack = Math.hypot(hand[0] - ends.near[0], hand[1] - ends.near[1])
    > Math.hypot(hand[0] - ends.far[0], hand[1] - ends.far[1]) ? ends.near : ends.far;
  const side = hand[0] < ends.anchor[0] ? -16 : 16;
  tendril(ctx, ends.anchor, slack, slack === ends.near ? 15 : -15, 4, 4.1);
  tendril(ctx, ends.anchor, hand, side, 7, 3.3);
}

function cableEnds(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy * 10;
  const py = ux * 10;
  return {
    a: [from[0] - ux * 2 + px, from[1] - 15],
    b: [to[0] + ux * 2 + px, to[1] - 15],
    sag: Math.min(15, Math.max(8, len * 0.075)),
  };
}

function cableAt(ends, t) {
  return [
    ends.a[0] + (ends.b[0] - ends.a[0]) * t,
    ends.a[1] + (ends.b[1] - ends.a[1]) * t + ends.sag * 4 * t * (1 - t),
  ];
}

function drawRope(ctx, from, to) {
  const ends = cableEnds(from, to);
  const pts = [];
  for (let i = 0; i <= 28; i++) pts.push(cableAt(ends, i / 28));
  for (const [x, y] of [ends.a, ends.b]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.5, y + 5, x - 0.2, y + 9);
    ctx.lineWidth = 3.1;
    ctx.strokeStyle = '#45252a';
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ba6823';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 2.1, y);
    ctx.lineTo(x + 2.1, y);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = '#fff6d8';
    ctx.stroke();
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = '#6a3a18';
    ctx.stroke();
  }
  strokeCrayon(ctx, pts, 1.35, '#37234d', '#d8bfa4');
  for (let i = 0; i < 5; i++) {
    const t = 0.16 + i * 0.16;
    const [x, y] = cableAt(ends, t);
    const s = i % 2 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s * 3.1, y + 1.5);
    ctx.lineTo(x + s * 0.3, y + 7.4);
    ctx.closePath();
    ctx.fillStyle = FLAG_COLORS[i];
    ctx.fill();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = '#734053';
    ctx.stroke();
  }
  return ends;
}

function drawStars(ctx, mark) {
  const to = mark.to;
  const dx = to[0] - mark.u;
  const dy = to[1] - mark.v;
  const len = Math.hypot(dx, dy) || 1;
  const a = [mark.u + (dx / len) * 18, mark.v - 22];
  const b = [to[0] - (dx / len) * 16, to[1] - 20];
  const ctrl = bow(a, b, 0, -14);
  const pts = curve(a, ctrl, b, 24);
  shine(ctx, a[0], a[1], 5.6);
  const dots = [];
  for (let i = 4; i <= 20; i += 4) {
    const p = pts[i];
    ctx.beginPath();
    ctx.arc(p[0], p[1], 1.35, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6c8';
    ctx.fill();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = '#e2a020';
    ctx.stroke();
    dots.push(p);
  }
  return dots;
}

function shine(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  const pts = [[0.2, -0.2], [1, 0], [0.2, 0.2], [0, 1], [-0.2, 0.2], [-1, 0], [-0.2, -0.2]];
  for (const [px, py] of pts) ctx.lineTo(x + px * s, y + py * s);
  ctx.closePath();
  ctx.fillStyle = '#fffdf1';
  ctx.fill();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = '#ffbf2b';
  ctx.stroke();
}

function drawWind(ctx, mark) {
  const to = mark.to;
  const dx = to[0] - mark.u;
  const dy = to[1] - mark.v;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const flows = [];
  for (const lift of [16, 28]) {
    const a = [mark.u + ux * 16, mark.v - lift];
    const b = [to[0] - ux * 14, to[1] - lift * 0.85];
    const ctrl = bow(a, b, lift > 20 ? 6 : -8, -6);
    strokeCrayon(ctx, roughen(curve(a, ctrl, b, 18), 0.8, lift), lift > 20 ? 0.7 : 1.15, '#6aa4cc', '#f7fbff');
    flows.push({ a, c: ctrl, b });
  }
  return flows[0];
}

function drawBounce(ctx, mark) {
  const to = mark.to;
  const dx = to[0] - mark.u;
  const dy = to[1] - mark.v;
  const len = Math.hypot(dx, dy) || 1;
  const ox = dx / len;
  const oy = dy / len;
  const px = -oy;
  const py = ox;
  for (let i = 0; i < 3; i++) {
    const base = [mark.u + ox * (12 + i * 3.4), mark.v + oy * (12 + i * 3.4) - 3];
    const span = 3.6 + i * 0.7;
    const a = [base[0] + px * span, base[1] + py * span];
    const b = [base[0] - px * span, base[1] - py * span];
    const c = [base[0] - ox * 2.2, base[1] - oy * 2.2 - 1.6];
    strokeCrayon(ctx, curve(a, c, b, 8), 0.62, '#a85a28', i === 1 ? '#ffd7a8' : '#ff8a4a');
  }
}

function drawSand(ctx, u, v) {
  const next = rand(Math.round(u * 13 + v));
  for (let i = 0; i < 5; i++) {
    const x = u + 12 + next() * 10;
    const y = v - 10 + next() * 6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 3, y - 1.2, x + 6, y + 0.4);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = i % 2 ? '#e6c36a' : '#c4923a';
    ctx.stroke();
  }
}

function noteSpot(feet, used, u, v, dx, dy) {
  const options = [[u + dx, v + dy], [u - dx, v + dy], [u, v - 16], [u + 12, v - 16]];
  for (const [x, y] of options) {
    if (x < 14 || x > 386 || y < 12 || y > 210) continue;
    if (feet.some((f) => Math.hypot(x - f[0], y - f[1]) < 16)) continue;
    if (used.some((f) => Math.hypot(x - f[0], y - f[1]) < 14)) continue;
    return [x, y];
  }
  return [Math.min(386, Math.max(14, u)), Math.max(12, v - 18)];
}

function strap(ctx, a, b) {
  strokeCrayon(ctx, roughen(curve(a, bow(a, b, 7, 4), b, 12), 0.7, 6), 0.85, '#4a3428', '#f4e0c0');
  ctx.beginPath();
  ctx.arc(a[0], a[1], 2.15, 0, Math.PI * 2);
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = '#6a3a18';
  ctx.stroke();
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = '#fff6d8';
  ctx.stroke();
}

function drawNoteArt(ctx) {
  useBoard(ctx, 0, 0, SPRITE);
  ctx.translate(5.5, 13);
  ctx.rotate(-0.45);
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c14e';
  ctx.fill();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = '#6a3a12';
  ctx.stroke();
  ctx.rotate(0.45);
  ctx.beginPath();
  ctx.moveTo(2.1, -0.6);
  ctx.quadraticCurveTo(2.5, -6.5, 1.6, -10.2);
  ctx.lineWidth = 0.95;
  ctx.strokeStyle = '#fff6d4';
  ctx.stroke();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = '#6a3a12';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1.6, -10.2);
  ctx.quadraticCurveTo(6.2, -8, 4.2, -4.6);
  ctx.quadraticCurveTo(2.4, -7.2, 1.6, -6.4);
  ctx.fillStyle = '#ffe7a0';
  ctx.fill();
  ctx.stroke();
}

function drawFeatherArt(ctx) {
  useBoard(ctx, 0, 0, SPRITE);
  ctx.translate(5, 1);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(0.3, 7, -0.15, 15);
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = '#6a5438';
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const y = 1.4 + i * 2.1;
    const side = i % 2 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(side * 2.4, y + 0.8, side * 4.2, y + 2.3);
    ctx.quadraticCurveTo(side * 2, y + 1.6, 0, y + 1);
    ctx.fillStyle = i % 2 ? '#fffef8' : '#e7f4ff';
    ctx.strokeStyle = '#8fb4d4';
    ctx.lineWidth = 0.4;
    ctx.fill();
    ctx.stroke();
  }
}

function drawSparkArt(ctx) {
  useBoard(ctx, 0, 0, SPRITE);
  shine(ctx, 4, 4, 3.1);
}

function drawShadowArt(ctx) {
  useBoard(ctx, 0, 0, SPRITE);
  for (const [rx, ry, a] of [[11.2, 3.15, 0.16], [8.2, 2.25, 0.24], [5, 1.35, 0.22]]) {
    ctx.beginPath();
    ctx.ellipse(14, 5, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(39,20,47,${a})`;
    ctx.fill();
  }
}

function drawDustArt(ctx) {
  useBoard(ctx, 0, 0, SPRITE);
  const next = rand(9);
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(3 + next() * 10, 3 + next() * 8, 0.45 + next() * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#ffdf52' : '#e6c36a';
    ctx.fill();
  }
}

function handOf(player, body, vine) {
  const size = (CHARACTERS[player.character]?.height || 2.2) * PLAYER_SCALE;
  const up = size * (vine ? 0.8 : 0.62) * BOARD_UNIT;
  const lean = (body.vine?.angle || 0) * up * 0.5;
  return [body.u + lean, body.v - (body.hop || 0) * BOARD_UNIT - up];
}

function sameSpan(mark, ride) {
  if (!ride?.to || !mark.to) return false;
  const forward = Math.hypot(mark.u - ride.su, mark.v - ride.sv) < 48
    && Math.hypot(mark.to[0] - ride.to[0], mark.to[1] - ride.to[1]) < 12;
  const back = Math.hypot(mark.to[0] - ride.su, mark.to[1] - ride.sv) < 48
    && Math.hypot(mark.u - ride.to[0], mark.v - ride.to[1]) < 12;
  return forward || back;
}

function groundSpot(body) {
  if (body.vine) {
    const phase = Math.abs(Math.sin(body.vine.age * Math.PI / (body.vine.period || 1)));
    return [body.u, body.v + Math.sin(phase * Math.PI) * 34];
  }
  if (body.rope) {
    const t = Math.min(1, body.rope.age / (body.rope.dur || 1));
    return [body.u, body.v + Math.sin(t * Math.PI) * 12];
  }
  return [body.u, body.v];
}

function airLift(body) {
  let lift = body.hop || 0;
  if (body.vine) {
    const phase = Math.abs(Math.sin(body.vine.age * Math.PI / (body.vine.period || 1)));
    lift += Math.sin(phase * Math.PI) * 34 / BOARD_UNIT;
  }
  if (body.rope) {
    const t = Math.min(1, body.rope.age / (body.rope.dur || 1));
    lift += Math.sin(t * Math.PI) * 12 / BOARD_UNIT;
  }
  return lift;
}

export function mountPaintedView(game) {
  return mountStage(game, {
    SCALE, SPRITE,
    makeCanvas, bindMap, spriteMesh, resize, useBoard,
    paintVine, vineEnds, vineBox, drawRope, drawStars, drawWind, drawBounce, drawSand,
    noteSpot, strap, drawNoteArt, drawFeatherArt, drawSparkArt, drawShadowArt, drawDustArt,
    handOf, sameSpan, groundSpot, airLift, feetOf, pointAt,
  });
}
