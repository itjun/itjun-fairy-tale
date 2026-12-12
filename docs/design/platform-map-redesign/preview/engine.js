// 预览页引擎：把"世界单位"的地图布局渲染成 1280×720 的界面设计稿。
// 只读 public/ 里的真实彩笔素材和字体，不引用、不修改任何游戏代码。
const here = new URL('.', import.meta.url);
export const ASSET_ROOT = new URL('../../../public/assets/', here).href;
export const FONT_URL = new URL('../../../public/fonts/LXGWWenKai-Regular.woff2', here).href;
export const asset = name => ASSET_ROOT + name + '.webp';

// 舞台：设计稿固定 1280×720；1 个世界单位 = 40 像素；横向 32 格、纵向 18 格。
export const STAGE = { w: 1280, h: 720, u: 40, worldW: 32, worldH: 18 };
export const X = x => x * STAGE.u;
export const Y = y => (STAGE.worldH - y) * STAGE.u;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// 界面里固定展示的一局状态，各版界面用自己的方式画出来。
export const HUD = Object.freeze({
  hp: 72, maxHp: 100, lives: 5,
  weapons: [['weapon-moonblade', '圆月弯刀'], ['weapon-lightblade', '光刃'], ['weapon-seed', '种子']],
  skills: [['upgrade-chain', '连击'], ['upgrade-petal', '花瓣护心']],
  score: 1280, shards: 12,
  room: 2, rooms: 5, roomName: '花丘分岔',
  buff: { name: '彩虹祝福', seconds: 42 },
});

// 跳台规范（与 probe-jump.mjs 的 DESIGN_RULES 同源；页面启动时会用 jump-envelope.json 覆盖）。
export let RULES = [
  { id: 'flat', name: '平地小跳', kind: '主路', rise: 0, maxGap: 2.4, minLanding: 6 },
  { id: 'half', name: '上半层', kind: '主路', rise: 0.6, maxGap: 2.4, minLanding: 6 },
  { id: 'step', name: '上一层', kind: '主路', rise: 1.2, maxGap: 2.2, minLanding: 6 },
  { id: 'ledge', name: '上高台', kind: '主路', rise: 1.8, maxGap: 1.8, minLanding: 6 },
  { id: 'bonus', name: '支路高台', kind: '支路', rise: 2.4, maxGap: 1.2, minLanding: 6 },
  { id: 'drop-half', name: '往下半层', kind: '主路', rise: -0.6, maxGap: 3.0, minLanding: 6 },
  { id: 'drop', name: '往下跳', kind: '主路', rise: -1.2, maxGap: 3.0, minLanding: 6 },
  { id: 'drop-more', name: '往下跳一层半', kind: '主路', rise: -1.8, maxGap: 3.0, minLanding: 6 },
  { id: 'drop-deep', name: '往下跳两层', kind: '主路', rise: -2.4, maxGap: 3.0, minLanding: 6 },
];
export function setRules(rows) { if (Array.isArray(rows) && rows.length) RULES = rows.map(row => ({ ...row })); }

// 这段高差适用哪条规范：向上取不超过它的最近一档，向下取不小于它的最近一档。
export function ruleFor(rise) {
  const up = RULES.filter(row => row.rise >= 0 && row.rise <= rise + 1e-6).sort((a, b) => b.rise - a.rise)[0];
  if (rise >= -1e-6) return up || RULES[0];
  return RULES.filter(row => row.rise < 0 && row.rise >= rise - 1e-6).sort((a, b) => a.rise - b.rise)[0] || RULES.at(-1);
}

// 布局：steps 依次往右接，branches 从主路某块台再接一块支路台。
// step: { rise, gap, w, tag }；branch: { from, rise, gap, w, tag }。
export function buildLayout({ seed = 1, baseY = 6.4, start = { w: 7.5 }, steps = [], branches = [], playerAt = 0, playerDx = 0, monsters = [], treasures = [], goal = true }) {
  const random = mulberry32(seed);
  const platforms = [];
  const push = p => { p.id = platforms.length; p.left = p.x - p.w / 2; p.right = p.x + p.w / 2; platforms.push(p); return p; };
  let cursor = push({ x: 0.4 + start.w / 2, y: baseY, w: start.w, role: 'start', main: true });
  for (const step of steps) cursor = push({ x: cursor.right + step.gap + step.w / 2, y: cursor.y + step.rise, w: step.w, role: 'main', main: true, tag: step.tag });
  for (const branch of branches) {
    const from = platforms[branch.from];
    push({ x: from.right + branch.gap + branch.w / 2, y: from.y + branch.rise, w: branch.w, role: 'branch', main: false, tag: branch.tag, from: from.id });
  }
  const main = platforms.filter(p => p.main);
  const hops = [];
  for (let i = 0; i + 1 < main.length; i++) hops.push(makeHop(main[i], main[i + 1], '主路'));
  for (const p of platforms.filter(item => !item.main)) hops.push(makeHop(platforms[p.from], p, '支路'));
  const at = (index, dx = 0) => { const p = platforms[index]; return { x: p.x + dx, y: p.y, platform: p.id }; };
  const actors = {
    player: at(playerAt, playerDx),
    monsters: monsters.map(m => ({ kind: m.kind, ...at(m.on, m.dx || 0), flip: !!m.flip })),
    treasures: treasures.map(t => ({ kind: t.kind, x: t.x, y: t.y })),
  };
  // 没指定宝物时：每块主路台正上方一件，另在第一跳的弧线上排三件小的，引着孩子跳。
  if (!treasures.length) {
    main.forEach((p, index) => { if (index !== playerAt) actors.treasures.push({ kind: 'auto', x: p.x + (index % 2 ? 1 : -1), y: p.y + 1.5, on: p.id }); });
    if (hops[0]) for (const t of [0.25, 0.5, 0.75]) { const h = hops[0]; actors.treasures.push({ kind: 'auto', x: h.from.right + (h.gap + 1.2) * t, y: h.from.y + h.rise * t + 1.2 + Math.sin(t * Math.PI) * 1.5, small: true }); }
  }
  const last = main.at(-1);
  return { seed, platforms, main, hops, actors, goal: goal ? { x: last.x + last.w / 2 - 1.2, y: last.y, platform: last.id } : null, random, width: last.right };
}

export function makeHop(from, to, kind) {
  const gap = Math.round((to.left - from.right) * 100) / 100;
  const rise = Math.round((to.y - from.y) * 100) / 100;
  const rule = ruleFor(rise);
  const gapOk = gap <= rule.maxGap + 1e-6;
  const widthOk = to.w >= rule.minLanding - 1e-6;
  const riseOk = Math.abs(rise % 0.6) < 1e-6 && Math.abs(rise) <= 2.4 + 1e-6;
  return { from: from.id, to: to.id, kind, gap, rise, rule, gapOk, widthOk, riseOk, ok: gapOk && widthOk && riseOk };
}

// 平台在舞台上的像素框。h 为平台身体高度（世界单位），默认按贴图 3:1。
export function box(p, h = p.w / 3) { return { left: X(p.left), top: Y(p.y), width: p.w * STAGE.u, height: h * STAGE.u }; }

// 贴图：底边中点落在世界坐标 (x, y)，高度 h 个世界单位。
export function sprite(name, x, y, h, { flip = false, cls = '', style = '', alt = '' } = {}) {
  return '<img class="spr ' + cls + '" src="' + asset(name) + '" alt="' + alt + '" style="left:' + X(x) + 'px;top:' + Y(y + h) + 'px;height:' + h * STAGE.u + 'px;transform:translateX(-50%)' + (flip ? ' scaleX(-1)' : '') + ';' + style + '">';
}
export function platformImg(p, name, { h = p.w / 3, cls = '', style = '' } = {}) {
  const b = box(p, h);
  return '<img class="plat ' + cls + '" src="' + asset(name) + '" alt="" style="left:' + b.left + 'px;top:' + b.top + 'px;width:' + b.width + 'px;height:' + b.height + 'px;' + style + '">';
}

// 一段跳的弧线：从起跳台边缘到落点台近边往里 1 格。
export function hopPath(hop, layout, lift = 2.1) {
  const from = layout.platforms[hop.from], to = layout.platforms[hop.to];
  const x0 = X(from.right), y0 = Y(from.y), x1 = X(to.left + 1), y1 = Y(to.y);
  const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - lift * STAGE.u;
  return { d: 'M' + x0 + ' ' + y0 + ' Q' + cx + ' ' + cy + ' ' + x1 + ' ' + y1, mid: { x: cx, y: (y0 + y1) / 2 * 0.5 + cy * 0.5 } };
}

// 跳距标注层：每跳一条虚线弧和一块小标签，标出间距、高差和是否合规。
export function annotations(layout) {
  const parts = [];
  for (const hop of layout.hops) {
    const path = hopPath(hop, layout);
    const sign = hop.rise > 0 ? '+' : '';
    parts.push('<svg class="hop-arc" viewBox="0 0 ' + STAGE.w + ' ' + STAGE.h + '" aria-hidden="true"><path d="' + path.d + '" class="' + (hop.ok ? 'ok' : 'bad') + '"/></svg>');
    parts.push('<div class="hop-pill ' + (hop.ok ? 'ok' : 'bad') + '" style="left:' + path.mid.x + 'px;top:' + (path.mid.y - 14) + 'px">' + (hop.ok ? '一段跳 ✓' : '超出规范 ✗') + '　间距 ' + hop.gap.toFixed(1) + '　高差 ' + sign + hop.rise.toFixed(1) + '</div>');
  }
  return '<div class="layer notes" data-notes>' + parts.join('') + '</div>';
}

export function layoutReport(layout) {
  return { hops: layout.hops, ok: layout.hops.every(h => h.ok), worstGap: Math.max(...layout.hops.map(h => h.gap / h.rule.maxGap)) };
}

// 把一版界面装进舞台。version.build(ctx) 返回各图层的 HTML。
export function renderStage(version, world) {
  const layout = version.layout || world.layout;
  const ctx = { world, version, layout, X, Y, STAGE, asset, sprite, platformImg, box, hopPath, HUD, RULES };
  const body = version.build(ctx);
  return '<div class="stage v-' + version.id + ' ' + (version.className || '') + '" data-version="' + version.id + '">' + body + annotations(layout) + '</div>';
}
