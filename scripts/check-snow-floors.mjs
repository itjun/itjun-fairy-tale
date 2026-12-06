// 小雪人姐妹关卡体检：逐层检查平台可达、会不会掉进出不来的坑、小怪与隐藏宝物能否够到，
// 并列出结构最相似的层对。用法：node scripts/check-snow-floors.mjs
import { FLOORS, floorSignature, floorSimilarity } from '../src/snow-sisters/floors.js';

const JUMP_V = 4.75;
const GRAV = 0.23;
const RUN = 1.05;
const MAX_FALL = 4.4;
const BOUNCE_V = 7.0;

const gapOf = (a, b) => Math.max(0, Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2));

/** 跳跃可达的水平距离（px）：rise>0 向上，rise<=0 向下落；留 6px 余量。 */
export function jumpReach(rise, v0 = JUMP_V) {
  const disc = v0 * v0 - 2 * GRAV * rise;
  if (disc < 0) return -1;
  let t;
  if (rise > 0) {
    t = (v0 + Math.sqrt(disc)) / GRAV;
  } else {
    const drop = -rise;
    const tCap = MAX_FALL / GRAV;
    const dCap = (MAX_FALL * MAX_FALL) / (2 * GRAV);
    t = v0 / GRAV + (drop <= dCap ? Math.sqrt(drop / (GRAV / 2)) : tCap + (drop - dCap) / MAX_FALL);
  }
  return t * RUN - 6;
}

export function nodesOf(f) {
  const nodes = [];
  for (const p of f.platforms) nodes.push({ x1: p.x1, x2: p.x2, y: p.y, kind: 'plat', ref: p });
  for (const g of f.gimmicks || []) {
    if (g.type === 'move') {
      nodes.push({ x1: g.x1, x2: g.x2, y: g.y, kind: 'liftBase', ref: g });
      nodes.push({ x1: g.x1 + g.ax, x2: g.x2 + g.ax, y: g.y + g.ay, kind: 'liftEnd', ref: g });
    } else if (g.type === 'crumble' || g.type === 'conveyor' || g.type === 'bounce') {
      nodes.push({ x1: g.x1, x2: g.x2, y: g.y, kind: g.type, ref: g });
    } else if (g.type === 'wind') {
      nodes.push({ x1: g.x1, x2: g.x2, y: g.y1, kind: 'windTop', ref: g });
    }
  }
  return nodes;
}

export function canGo(a, b) {
  if (a.ref && a.ref === b.ref) {
    if (a.kind === 'liftBase' && b.kind === 'liftEnd') return true;
    if (a.kind === 'liftEnd' && b.kind === 'liftBase') return true;
  }
  if (b.kind === 'windTop') return a.y > b.y && gapOf(a, b) <= 10;
  if (a.kind === 'windTop' && b.kind === 'windTop') return false;
  const rise = a.y - b.y;
  const maxRise = a.kind === 'bounce' ? 96 : 44;
  if (rise > maxRise) return false;
  const reach = jumpReach(rise, a.kind === 'bounce' ? BOUNCE_V : JUMP_V);
  if (reach < 0) return false;
  // 雪人兄弟不能下跳穿台：往下只能从平台两端掉进空当，再落到下层。
  // findSupport 左右各多认 5px，角色中心又被墙夹在 15～241，所以 x1≤20 且 x2≥236 的台等于封死两端。
  if (rise < 0) {
    const leaveLeft = a.x1 > 20;
    const leaveRight = a.x2 < 236;
    const dropLeft = leaveLeft && b.x2 >= a.x1 - reach && b.x1 <= a.x1 + 4;
    const dropRight = leaveRight && b.x1 <= a.x2 + reach && b.x2 >= a.x2 - 4;
    return dropLeft || dropRight;
  }
  return gapOf(a, b) <= reach;
}

export function analyzeFloor(f) {
  const nodes = nodesOf(f);
  const starts = nodes.filter((n) => n.kind === 'plat' && n.y === 224 && n.x1 <= 36 && n.x2 >= 36);
  const reached = new Set(starts);
  const queue = [...starts];
  while (queue.length) {
    const cur = queue.shift();
    for (const n of nodes) {
      if (!reached.has(n) && canGo(cur, n)) {
        reached.add(n);
        queue.push(n);
      }
    }
  }
  const unreachable = nodes.filter((n) => !reached.has(n));
  // 出不来的坑：从可达节点出发却回不到出生点的（仅对没有循环坑的层有意义）
  const back = new Set(starts);
  const bq = [...starts];
  while (bq.length) {
    const cur = bq.shift();
    for (const n of nodes) {
      if (!back.has(n) && canGo(n, cur)) {
        back.add(n);
        bq.push(n);
      }
    }
  }
  const traps = f.pit ? [] : nodes.filter((n) => reached.has(n) && !back.has(n));
  const reachedList = [...reached];
  const badSpawns = f.spawns.filter((sp) => {
    if (sp.kind === 'blueBat' || sp.kind === 'cloud') return false;
    return !reachedList.some((n) => n.kind !== 'windTop' && sp.x >= n.x1 - 8 && sp.x <= n.x2 + 8 && Math.abs(sp.y - n.y) <= 3);
  });
  const badClouds = f.spawns.filter(
    (sp) => sp.kind === 'cloud' && !reachedList.some((n) => n.kind !== 'windTop' && n.y <= sp.y + 62 && gapOf(n, { x1: sp.x - 4, x2: sp.x + 4 }) <= 150),
  );
  const badHidden =
    f.hidden && !reachedList.some((n) => n.kind !== 'windTop' && f.hidden.x >= n.x1 - 16 && f.hidden.x <= n.x2 + 16 && Math.abs(f.hidden.y - n.y) <= 3)
      ? f.hidden
      : null;
  // 悬空斜坡：底端下面没有同高的平台（滑下去会掉进空当里）
  const floatingSlopes = f.slopes.filter((sl) => {
    const down = sl.y2 >= sl.y1 ? { x: sl.x2, y: sl.y2 } : { x: sl.x1, y: sl.y1 };
    return !f.platforms.some((p) => Math.abs(p.y - down.y) <= 1 && down.x >= p.x1 - 2 && down.x <= p.x2 + 2);
  });
  // 墙若落到接近地面，会把地面隔成小格子；格子太窄时人/雪球过不去。
  const seals = (f.walls || []).filter((w) => w.y2 >= 218).sort((a, b) => a.x1 - b.x1);
  const pocketEdges = [8, ...seals.flatMap((w) => [w.x1, w.x2]), 248];
  const tightPockets = [];
  for (let i = 0; i + 1 < pocketEdges.length; i += 2) {
    const width = pocketEdges[i + 1] - pocketEdges[i];
    if (width > 0 && width < 48) tightPockets.push({ x1: pocketEdges[i], x2: pocketEdges[i + 1], width });
  }
  // 同高台面之间的缝：要么接上（缝≤4），要么宽到能掉下去/跳上去（≥24）。
  const byY = new Map();
  for (const p of f.platforms) {
    const y = Math.round(p.y);
    if (!byY.has(y)) byY.set(y, []);
    byY.get(y).push(p);
  }
  const tightGaps = [];
  for (const [y, list] of byY) {
    list.sort((a, b) => a.x1 - b.x1);
    for (let i = 0; i + 1 < list.length; i++) {
      const gap = list[i + 1].x1 - list[i].x2;
      if (gap > 4 && gap < 24) tightGaps.push({ y, gap, left: list[i], right: list[i + 1] });
    }
  }
  return { nodes, reached, unreachable, traps, badSpawns, badClouds, badHidden, floatingSlopes, tightPockets, tightGaps };
}

const describe = (n) => `${n.kind}[${Math.round(n.x1)}..${Math.round(n.x2)} @${Math.round(n.y)}]`;

if (import.meta.url === `file://${process.argv[1]}`) {
  let problems = 0;
  for (const f of FLOORS) {
    const r = analyzeFloor(f);
    const lines = [];
    if (r.unreachable.length) lines.push(`  够不到: ${r.unreachable.map(describe).join(' ')}`);
    if (r.traps.length) lines.push(`  出不来: ${r.traps.map(describe).join(' ')}`);
    if (r.badSpawns.length) lines.push(`  小怪悬空: ${r.badSpawns.map((s) => `${s.kind}@${s.x},${s.y}`).join(' ')}`);
    if (r.badClouds.length) lines.push(`  云朵怪够不到: ${r.badClouds.map((s) => `${s.kind}@${s.x},${s.y}`).join(' ')}`);
    if (r.badHidden) lines.push(`  隐藏宝物够不到: ${r.badHidden.kind}@${r.badHidden.x},${r.badHidden.y}`);
    if (r.floatingSlopes.length) lines.push(`  斜坡悬空: ${r.floatingSlopes.map((sl) => `(${sl.x1},${sl.y1})→(${sl.x2},${sl.y2})`).join(' ')}`);
    if (r.tightPockets.length) lines.push(`  地面窄格子: ${r.tightPockets.map((p) => `${p.x1}..${p.x2}(${p.width})`).join(' ')}`);
    if (r.tightGaps.length) lines.push(`  同高窄缝: ${r.tightGaps.map((g) => `y${g.y}缝${g.gap}`).join(' ')}`);
    if (lines.length) {
      problems++;
      console.log(`第 ${f.floor} 层「${f.name}」\n${lines.join('\n')}`);
    }
  }
  if (!problems) console.log('可达性：50 层全部平台、小怪与隐藏宝物都够得到，没有出不来的坑，斜坡都落到平台上，也没有把人卡住的窄缝。');

  const sigs = new Map();
  let dup = 0;
  for (const f of FLOORS) {
    const sig = floorSignature(f);
    if (sigs.has(sig)) {
      dup++;
      console.log(`结构重复：第 ${f.floor} 层与第 ${sigs.get(sig)} 层`);
    }
    sigs.set(sig, f.floor);
  }
  if (!dup) console.log('结构签名：50 层两两不同（镜像不敏感）。');

  const pairs = [];
  for (let i = 0; i < FLOORS.length; i++) {
    for (let j = i + 1; j < FLOORS.length; j++) {
      pairs.push({ a: i + 1, b: j + 1, sim: floorSimilarity(FLOORS[i], FLOORS[j]) });
    }
  }
  pairs.sort((x, y) => y.sim - x.sim);
  console.log('最像的 10 对：');
  for (const p of pairs.slice(0, 10)) console.log(`  第 ${p.a} 层 ↔ 第 ${p.b} 层  相似度 ${p.sim.toFixed(2)}`);
}
