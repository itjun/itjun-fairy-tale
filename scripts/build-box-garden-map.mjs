#!/usr/bin/env node
// 跳台箱庭的立体地图草稿图：用风车草地的真实地图数据画一张静态示意图。
// 这是设计草稿，不接游戏功能；图上每个位置都来自 createRoomWorld 的真实产出。
// 用法：node scripts/build-box-garden-map.mjs
import { createRoomWorld } from '../shared/room-world.js';
import { createPlayer, platformY, stepPlayer } from '../src/game/physics.js';
import { writeFileSync, readFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const WORLD = 'meadow-kite-post-terraces';
const SEED = 42;
const OUT_DIR = path.resolve('docs/design/box-garden-map');
const FONT = path.resolve('public/fonts/LXGWWenKai-Regular.woff2');
const INK = '#3b3229';
const PAPER = '#fdf6e3';
const C = {
  trail: '#efb02c', branch: '#84c26a', loop: '#9d6bc2', boss: '#e2603f',
  unseen: '#ddd6c2', slab: '#f3e8cd', room: '#f8efd8', accent: '#e2603f',
  treasure: '#e8a33d', heart: '#e2739b', life: '#d9544d', medkit: '#6fbf8b',
};
const FONT_STACK = "'LXGW WenKai','PingFang SC',sans-serif";

const world = createRoomWorld(SEED, WORLD);
const rooms = world.rooms;
const platforms = world.platforms;
const regions = world.regions || [];
const currentRoom = rooms.find(room => room.name === '风车机房');
const currentIndex = rooms.indexOf(currentRoom);
const regionOf = platform => regions.find(region => region.platformIds.includes(platform.id));

// 房间内真实走得到的台：用引擎自己的 stepPlayer 跑一遍。
function reachableIn(room) {
  const tiles = room.platformIds.map(id => platforms[id]);
  const seen = new Set([room.startId]);
  const todo = [room.startId];
  while (todo.length) {
    const from = platforms[todo.shift()];
    for (const to of tiles) {
      if (seen.has(to.id) || !canHop(from, to, room)) continue;
      seen.add(to.id);
      todo.push(to.id);
    }
  }
  return seen;
}
function canHop(from, to, room) {
  const dx = to.x - from.x;
  const edge = Math.sign(dx) * Math.min(Math.abs(dx), from.width / 2 - 0.42);
  if (Math.abs(dx - edge) > to.width / 2 + 12 || to.y - from.y > 9.1) return false;
  for (const offset of [edge, 0]) for (const second of [46, 23, -1]) {
    const p = createPlayer(from, offset);
    p.y = platformY(from, p.x);
    let left = false;
    for (let i = 0; i < 260; i++) {
      const direction = Math.abs(to.x - p.x) < .06 ? 0 : Math.sign(to.x - p.x);
      stepPlayer(p, { direction, jump: second >= 0 && (i === 0 || i === second), drop: second === -1 && i === 0 },
        room.platformIds.map(id => platforms[id]), 1 / 120,
        { minX: room.left, maxX: room.right, minY: room.fallY, isFiniteLife: true });
      if (p.ground === to) return true;
      if ((left && p.isGrounded) || p.y < room.fallY) break;
      left ||= !p.isGrounded;
    }
  }
  return false;
}
const reachable = reachableIn(currentRoom);

const f = n => Math.round(n * 100) / 100;
const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function label(x, y, text, size = 13, fill = INK, anchor = 'middle', weight = 'normal') {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(text)}</text>`;
}
function panel(x, y, w, h, title, subtitle) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#fffdf6" stroke="#e2d8bd" stroke-width="2"/>
${label(x + 22, y + 32, title, 19, INK, 'start', 'bold')}
${subtitle ? label(x + 22, y + 54, subtitle, 12.5, '#7a6f5c', 'start') : ''}`;
}
// 轴测投影：x 向右、y 向上、z 是区域（楼板）往里退。
function projector(sx, sy, zx, zy) {
  return (x, y, z = 0) => ({ x: x * sx + z * zx, y: -(y) * sy + z * zy });
}
function slab(projection, platform, fill, stroke = INK, height = 3.2, depth = 0.09, opacity = 1) {
  const left = platform.x - platform.width / 2, right = platform.x + platform.width / 2;
  const a = projection(left, platform.y), b = projection(right, platform.y);
  const c = projection(right, platform.y, depth), d = projection(left, platform.y, depth);
  return `<polygon points="${f(a.x)},${f(a.y)} ${f(b.x)},${f(b.y)} ${f(b.x)},${f(b.y + height)} ${f(a.x)},${f(a.y + height)}" fill="${fill}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round" opacity="${opacity}"/>
<polygon points="${f(a.x)},${f(a.y)} ${f(b.x)},${f(b.y)} ${f(c.x)},${f(c.y)} ${f(d.x)},${f(d.y)}" fill="${fill}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round" opacity="${opacity}"/>`;
}
function box(points, fill, stroke, opacity = 1) {
  return `<polygon points="${points.map(p => f(p.x) + ',' + f(p.y)).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" opacity="${opacity}"/>`;
}

// —— 主视图：整个风车草地，四个区域一层层往上退 ——
function mainView(view) {
  let sx = 0.52, sy = 0.9, zx = 32, zy = -38;
  let raw = projector(sx, sy, zx, zy);
  const roomSlabs = rooms.map(room => {
    const tiles = room.platformIds.map(id => platforms[id]);
    const region = regions.find(item => item.roomIds.includes(room.id));
    const z = region ? region.id : 0;
    const left = Math.min(...tiles.map(p => p.x - p.width / 2));
    const right = Math.max(...tiles.map(p => p.x + p.width / 2));
    const bottom = Math.min(...tiles.map(p => p.y)) - 1.5;
    const top = Math.max(...tiles.map(p => p.y)) + 1.5;
    return { room, z, left, right, bottom, top };
  });
  const regionSlabs = regions.map(region => {
    const z = region.id;
    return { region, z, left: region.left, right: region.right, bottom: region.bottom - 2.5, top: region.top + 3 };
  });
  const all = [...roomSlabs, ...regionSlabs].flatMap(item => [
    raw(item.left, item.top, item.z), raw(item.right, item.top, item.z),
    raw(item.right, item.bottom, item.z), raw(item.left, item.bottom, item.z),
  ]);
  let minX = Math.min(...all.map(p => p.x)), maxX = Math.max(...all.map(p => p.x));
  let minY = Math.min(...all.map(p => p.y)), maxY = Math.max(...all.map(p => p.y));
  // 内容比面板宽就整体缩小，保证一点都不裁掉。
  const fit = Math.min(1, (view.w - 26) / (maxX - minX), (view.h - 236) / (maxY - minY));
  if (fit < 1) {
    sx *= fit; sy *= fit; zx *= fit; zy *= fit;
    raw = projector(sx, sy, zx, zy);
    const again = [...roomSlabs, ...regionSlabs].flatMap(item => [
      raw(item.left, item.top, item.z), raw(item.right, item.top, item.z),
      raw(item.right, item.bottom, item.z), raw(item.left, item.bottom, item.z),
    ]);
    minX = Math.min(...again.map(p => p.x)); maxX = Math.max(...again.map(p => p.x));
    minY = Math.min(...again.map(p => p.y)); maxY = Math.max(...again.map(p => p.y));
  }
  const ox = view.x + (view.w - (maxX - minX)) / 2 - minX;
  const oy = view.y + 72 + (view.h - 228 - (maxY - minY)) / 2 - minY;
  const place = (x, y, z = 0) => { const p = raw(x, y, z); return { x: p.x + ox, y: p.y + oy }; };

  let out = '';
  for (const { region, z, left, right, bottom, top } of regionSlabs) {
    out += box([place(left, top, z), place(right, top, z), place(right, bottom, z), place(left, bottom, z)], C.slab, '#d8c9a4', 0.6);
  }
  for (const { room, z, left, right, bottom, top } of roomSlabs) {
    out += box([place(left, top, z), place(right, top, z), place(right, bottom, z), place(left, bottom, z)],
      room.id <= currentIndex ? C.room : C.unseen, '#cbbc98', room.id <= currentIndex ? 0.9 : 0.55);
    const anchor = place(left, bottom, z);
    const down = room.id % 2 === 0;
    const nameY = anchor.y + (down ? 15 : -8);
    const nameW = room.name.length * 11 + 10;
    out += `<rect x="${f(anchor.x + 1)}" y="${f(nameY - 12)}" width="${f(nameW)}" height="16" rx="8" fill="#fffdf6" opacity="0.88"/>`;
    out += label(anchor.x + 6, nameY, room.name, 11, room.id <= currentIndex ? '#6b6150' : '#a89e8b', 'start');
    if (room.id === currentIndex) {
      out += box([place(left, top, z), place(right, top, z), place(right, bottom, z), place(left, bottom, z)], 'none', C.accent, 0.9);
      const tag = place(right, top, z);
      out += label(tag.x + 8, tag.y - 6, '↑ 右边细看', 11, C.accent, 'start', 'bold');
    }
  }
  for (const platform of platforms) {
    const room = rooms.find(item => item.platformIds.includes(platform.id));
    const z = regionOf(platform)?.id ?? 0;
    let fill = C.unseen, opacity = 0.6;
    if (room && room.id <= currentIndex) {
      fill = platform.isLoop || platform.isShelf ? C.loop : platform.isTrail ? C.trail : C.branch;
      opacity = room.id === currentIndex && !reachable.has(platform.id) ? 0.42 : 1;
    } else if (room && room.kind === 'boss') { fill = C.boss; opacity = 0.8; }
    out += slab((x, y, zz = 0) => place(x, y, zz + z), platform, fill, INK, 3.2, 0.09, opacity);
  }
  for (const region of regions) {
    const z = region.id;
    const anchor = place(region.left, region.top + 4.5, z);
    out += label(anchor.x + 2, anchor.y - 6, '区域 ' + region.id + '（楼板 ' + region.floor + '）', 12.5, '#6b6150', 'start', 'bold');
  }
  const child = place(platforms[currentRoom.startId].x, platforms[currentRoom.startId].y + 1, regionOf(platforms[currentRoom.startId])?.id ?? 0);
  out += `<circle cx="${f(child.x)}" cy="${f(child.y - 10)}" r="12" fill="none" stroke="${C.accent}" stroke-width="2" opacity="0.45"/>
<circle cx="${f(child.x)}" cy="${f(child.y - 10)}" r="4.6" fill="${C.accent}" stroke="${INK}" stroke-width="1"/>
<path d="M ${f(child.x - 4)} ${f(child.y - 4)} q 4 -3 8 0 l 1 9 q -5 3 -10 0 z" fill="${C.accent}" stroke="${INK}" stroke-width="1"/>`;
  out += label(child.x, child.y - 28, '孩子在这（' + currentRoom.name + '）', 12.5, C.accent, 'middle', 'bold');

  // 剖面：四个区域一层层往上叠，只能往前走。
  const baseY = view.y + view.h - 28;
  const rowH = 31;
  for (const region of regions) {
    const rowY = baseY - (regions.length - 1 - region.id) * rowH;
    out += `<line x1="${f(view.x + 26)}" y1="${f(rowY - 6)}" x2="${f(view.x + view.w - 26)}" y2="${f(rowY - 6)}" stroke="#e0d4b6" stroke-width="1.4"/>`;
    out += label(view.x + 32, rowY + 12, '区域 ' + region.id + ' · 楼板 ' + region.floor, 12, '#6b6150', 'start', 'bold');
    let chipX = view.x + 176;
    for (const roomId of region.roomIds) {
      const room = rooms[roomId];
      const width = 26 + room.name.length * 12;
      const visited = room.id <= currentIndex;
      out += `<rect x="${f(chipX)}" y="${f(rowY - 2)}" width="${f(width)}" height="22" rx="11" fill="${visited ? C.room : C.unseen}" stroke="#cbbc98" stroke-width="1"/>`;
      out += label(chipX + width / 2, rowY + 13, room.name, 11, visited ? '#6b6150' : '#a89e8b');
      chipX += width + 12;
    }
    if (region.id < regions.length - 1) {
      out += `<path d="M ${f(chipX + 4)} ${f(rowY + 9)} L ${f(chipX + 26)} ${f(rowY + 9)}" stroke="#c0b294" stroke-width="1.6" marker-end="url(#arrowGrey)"/>`;
    }
  }
  out += label(view.x + view.w - 26, baseY + (regions.length - 1) * rowH + 26, '区域之间只能往前走（方案丙）', 11.5, '#a89e8b', 'end');
  return out;
}

// —— 细看：一间房里的层怎么叠 ——
function roomView(view) {
  const room = currentRoom;
  const tiles = room.platformIds.map(id => platforms[id]);
  const region = regions.find(item => item.roomIds.includes(room.id));
  const left = Math.min(...tiles.map(p => p.x - p.width / 2));
  const right = Math.max(...tiles.map(p => p.x + p.width / 2));
  const bottom = Math.min(...tiles.map(p => p.y)), top = Math.max(...tiles.map(p => p.y));
  const sx = 2.6, sy = 8.4, zx = 4, zy = -5.5;
  const raw = projector(sx, sy, zx, zy);
  const pts = tiles.flatMap(p => [raw(p.x - p.width / 2, p.y), raw(p.x + p.width / 2, p.y)]);
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const ox = view.x + 84 + (view.w - 108 - (maxX - minX)) / 2 - minX;
  const oy = view.y + 96 + (view.h - 150 - (maxY - minY)) / 2 - minY;
  const place = (x, y, z = 0) => { const p = raw(x, y, z); return { x: p.x + ox, y: p.y + oy }; };

  let out = '';
  const layerNames = ['层 0（回廊底）', '层 1（第一级台阶）', '层 2', '层 3（主路）'];
  for (const layer of (region ? region.layers : [])) {
    const layerTiles = layer.platformIds.map(id => platforms[id]).filter(p => p.roomId === room.id);
    if (!layerTiles.length) continue;
    const ly = layerTiles.reduce((sum, p) => sum + p.y, 0) / layerTiles.length;
    const anchor = place(left, ly);
    out += label(view.x + 74, anchor.y + 4, layerNames[layer.id] || ('层 ' + layer.id), 11, '#6b6150', 'end');
    out += `<line x1="${f(view.x + 80)}" y1="${f(anchor.y + 1)}" x2="${f(anchor.x + 10)}" y2="${f(anchor.y + 1)}" stroke="#c3b79c" stroke-width="1" stroke-dasharray="3 3"/>`;
  }
  for (const platform of tiles) {
    const fill = platform.isLoop || platform.isShelf ? C.loop : platform.isTrail ? C.trail : C.branch;
    const opacity = reachable.has(platform.id) ? 1 : 0.38;
    out += slab((x, y, z = 0) => place(x, y, z), platform, fill, INK, 4, 0.08, opacity);
  }
  const items = [
    ...world.treasures.filter(t => t.roomId === room.id).map(t => ({ x: t.x, y: t.y, fill: t.kind === 'rainbow' ? C.treasure : C.heart, label: t.kind === 'rainbow' ? '彩虹' : '爱心' })),
    ...world.supplies.filter(s => tiles.some(p => p.id === s.platformId)).map(s => ({ x: s.x, y: s.y, fill: s.kind === 'life' ? C.life : C.medkit, label: s.kind === 'life' ? '命数点' : '回血包' })),
  ];
  for (const item of items) {
    const p = place(item.x, item.y);
    out += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="4.6" fill="${item.fill}" stroke="${INK}" stroke-width="1"/>`;
    out += label(p.x, p.y - 9, item.label, 10, '#6b6150');
  }
  const loopTiles = tiles.filter(p => p.isLoop).sort((a, b) => a.x - b.x);
  if (loopTiles.length) {
    const from = place(loopTiles[0].x, loopTiles[0].y);
    const to = place(loopTiles[loopTiles.length - 1].x, loopTiles[loopTiles.length - 1].y);
    const midX = (from.x + to.x) / 2, midY = Math.min(from.y, to.y) - 34;
    out += `<path d="M ${f(from.x)} ${f(from.y - 8)} Q ${f(midX)} ${f(midY)} ${f(to.x)} ${f(to.y - 8)}" fill="none" stroke="${C.loop}" stroke-width="2.4" stroke-dasharray="6 4" marker-end="url(#arrow)"/>`;
    out += label(midX, midY - 7, '单向：只能往右绕上去', 11.5, C.loop, 'middle', 'bold');
  }
  const child = place(platforms[room.startId].x, platforms[room.startId].y + 1);
  out += `<circle cx="${f(child.x)}" cy="${f(child.y - 10)}" r="9" fill="none" stroke="${C.accent}" stroke-width="2" opacity="0.5"/>
<circle cx="${f(child.x)}" cy="${f(child.y - 10)}" r="4" fill="${C.accent}" stroke="${INK}" stroke-width="1"/>
<path d="M ${f(child.x - 3.5)} ${f(child.y - 4)} q 3.5 -2.6 7 0 l 0.8 8 q -4.4 2.6 -8.6 0 z" fill="${C.accent}" stroke="${INK}" stroke-width="1"/>`;
  return out;
}

// —— 旋转示意 ——
function rotationView(view) {
  const room = currentRoom;
  const tiles = room.platformIds.map(id => platforms[id]);
  const left = Math.min(...tiles.map(p => p.x - p.width / 2));
  const right = Math.max(...tiles.map(p => p.x + p.width / 2));
  const bottom = Math.min(...tiles.map(p => p.y)), top = Math.max(...tiles.map(p => p.y));
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2 + 8;
  const scale = 1.05;
  let out = `<circle cx="${f(cx)}" cy="${f(cy)}" r="104" fill="none" stroke="#ddd2b6" stroke-width="2" stroke-dasharray="8 7"/>`;
  out += `<path d="M ${f(cx - 104)} ${f(cy)} a 104 104 0 0 1 74 -72" fill="none" stroke="${C.accent}" stroke-width="3.2" marker-end="url(#arrow)"/>`;
  out += `<path d="M ${f(cx + 104)} ${f(cy)} a 104 104 0 0 1 -74 72" fill="none" stroke="${C.accent}" stroke-width="3.2" marker-end="url(#arrow)"/>`;
  for (const [angle, alpha] of [[0, 0.95], [20, 0.55]]) {
    const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    for (const platform of tiles) {
      const px = (platform.x - (left + right) / 2) * scale, py = -(platform.y - (bottom + top) / 2) * scale * 1.5;
      const rx = px * cos - py * sin, ry = px * sin + py * cos;
      const w = platform.width * scale;
      out += `<rect x="${f(cx + rx - w / 2)}" y="${f(cy + ry - 2.4)}" width="${f(w)}" height="4" rx="2" fill="${platform.isLoop || platform.isShelf ? C.loop : platform.isTrail ? C.trail : C.branch}" opacity="${alpha}" stroke="${INK}" stroke-width="0.7"/>`;
    }
  }
  out += label(cx, cy + 62, '转 15°～45° 最能分清上下层', 12, '#7a6f5c');
  out += label(cx, cy + 80, '手指拖或方向键都行', 11.5, '#a89e8b');
  return out;
}

const W = 1680, H = 1040;
const mainBox = { x: 36, y: 104, w: 1140, h: 470 };
const roomBox = { x: 1200, y: 104, w: 444, h: 470 };
const rotateBox = { x: 1200, y: 596, w: 444, h: 412 };

let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<style>text{font-family:${FONT_STACK};}</style>
<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M 0 0 L 10 5 L 0 10 z" fill="#e2603f"/></marker>
<marker id="arrowGrey" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M 0 0 L 10 5 L 0 10 z" fill="#c0b294"/></marker>
</defs>
<rect width="${W}" height="${H}" fill="${PAPER}"/>
`;
svg += label(40, 52, '跳台箱庭 · 风车草地 立体地图（草稿）', 27, INK, 'start', 'bold');
svg += label(40, 80, '用真实地图数据渲染：四个区域一层层叠上去，房间里再分四层；灰色是还没走到的地方。', 13.5, '#7a6f5c', 'start');
svg += panel(mainBox.x, mainBox.y, mainBox.w, mainBox.h, '主视图：整个风车草地', '区域 = 一层楼板（往里退）；每间房是一块底板；台子按主路 / 支路 / 回廊上色');
svg += mainView(mainBox);
svg += panel(roomBox.x, roomBox.y, roomBox.w, roomBox.h, '细看：' + currentRoom.name, '同一间房里，层怎么叠；回廊在最下面一层，只走通一个方向');
svg += roomView(roomBox);
svg += panel(rotateBox.x, rotateBox.y, rotateBox.w, rotateBox.h, '怎么旋转', '绕纵轴转，转到看得清上下层为止');
svg += rotationView(rotateBox);

const legendBox = { x: 36, y: 596, w: 1140, h: 412 };
svg += panel(legendBox.x, legendBox.y, legendBox.w, legendBox.h, '图例与还没定的事', '');
const legend = [
  [C.trail, '主路'], [C.branch, '支路'], [C.loop, '单向回廊'], [C.unseen, '还没到的房间'],
  [C.treasure, '宝物'], [C.life, '命数点'], [C.accent, '孩子'],
];
let lx = legendBox.x + 26;
for (const [color, text] of legend) {
  svg += `<rect x="${lx}" y="${legendBox.y + 78}" width="18" height="12" rx="3" fill="${color}" stroke="${INK}" stroke-width="1"/>`;
  svg += label(lx + 24, legendBox.y + 89, text, 12.5, '#5f5645', 'start');
  lx += 34 + text.length * 13;
}
const notes = [
  '已探索 / 未探索：走过的房间底板是米黄、台子实色；同一个房间里还没走到的台子半透明；没到的房间整块灰掉。',
  '区域和层：区域 = 一层楼板（0 / 7.5 / 15 / 22.5），往里退也往上抬，像一层层叠起来的箱庭；层 = 区域内的高度带，最多四层。',
  '孩子当前在哪儿：红点就是主角站的位置，换房间就跟着换；转图时这个点始终跟着。',
  '怎么旋转：绕纵轴左右转，转 15°～45° 最能分清上下层；也可以直接拖。',
  '还没定：镜头怎么跟手、旋转用手指还是摇杆、地图放暂停页还是单独一页、已探索要不要按区域分别记。',
];
let ny = legendBox.y + 122;
for (const note of notes) {
  svg += `<circle cx="${legendBox.x + 26}" cy="${f(ny - 4)}" r="3" fill="#c9bda0"/>`;
  svg += label(legendBox.x + 38, ny, note, 13, '#5f5645', 'start');
  ny += 26;
}
// 这一版是按真实数据画的：把数都摆出来，方便对。
const regionLayers = regions[0].layers.map(layer => '层' + layer.id + ' ' + layer.platformIds.length + ' 块').join('、');
const facts = [
  ['世界', WORLD + '，种子 ' + SEED],
  ['房间', rooms.length + ' 间：' + rooms.map(room => room.name).join('、')],
  ['区域', regions.length + ' 个，每区域 ' + regions[0].roomIds.length + ' 间房，楼板 ' + regions.map(r => r.floor).join(' / ')],
  ['区域 0 的层', regionLayers],
  ['风车机房', currentRoom.platformIds.length + ' 块台，' + (regions[0].layers.length) + ' 层，回廊台 '
    + currentRoom.platformIds.map(id => platforms[id]).filter(p => p.isLoop).length + ' 块'],
  ['回廊上的回报', '回廊台上的 ' + world.treasures.filter(t => currentRoom.platformIds.includes(t.platformId)
    && currentRoom.platformIds.map(id => platforms[id]).find(p => p.id === t.platformId)?.isLoop).length + ' 件宝物 + '
    + world.supplies.filter(s => currentRoom.platformIds.map(id => platforms[id]).find(p => p.id === s.platformId)?.isLoop).length + ' 份补给（1 条命 + 1 个回血包）'],
];
let fy = legendBox.y + 272;
for (const [key, value] of facts) {
  svg += label(legendBox.x + 26, fy, key, 12.5, '#8a7f6a', 'start', 'bold');
  svg += label(legendBox.x + 132, fy, value, 12.5, '#5f5645', 'start');
  fy += 23;
}
svg += '</svg>';

// 手写字体：先抽字形子集，再内嵌进 SVG（抽不出来就用系统字体）。
function fontFace() {
  if (!existsSync(FONT)) return '';
  try {
    const chars = [...new Set(svg.replace(/<[^>]*>/g, ' ').split('').filter(ch => ch.charCodeAt(0) > 31))].join('');
    const tmp = path.join(tmpdir(), 'box-garden-map-font');
    const ttf = path.join(tmp, 'full.ttf');
    const sub = path.join(tmp, 'sub.ttf');
    const text = path.join(tmp, 'chars.txt');
    mkdirSync(tmp, { recursive: true });
    writeFileSync(text, chars);
    if (!existsSync(ttf)) execFileSync('python3', ['-m', 'fontTools.ttLib.woff2', 'decompress', FONT, '--output-file=' + ttf]);
    execFileSync('python3', ['-m', 'fontTools.subset', ttf, '--text-file=' + text, '--output-file=' + sub, '--no-hinting', '--desubroutinize']);
    const data = readFileSync(sub).toString('base64');
    rmSync(tmp, { recursive: true, force: true });
    return `@font-face{font-family:'LXGW WenKai';src:url(data:font/ttf;base64,${data}) format('truetype');}`;
  } catch (error) {
    console.warn('字体子集失败，用系统字体：', error.message);
    return '';
  }
}
const face = fontFace();
if (face) svg = svg.replace(/<style>text\{[^<]*\}<\/style>/, '<style>' + face + 'text{font-family:' + FONT_STACK + '}</style>');

mkdirSync(OUT_DIR, { recursive: true });
const svgPath = path.join(OUT_DIR, 'box-garden-map-draft.svg');
const pngPath = path.join(OUT_DIR, 'box-garden-map-draft.png');
writeFileSync(svgPath, svg);
await sharp(Buffer.from(svg)).png().toFile(pngPath);
console.log('写了', pngPath, '（字体：' + (face ? '手写体' : '系统字体') + '）');
