// 跳台规范的数据来源：直接用游戏里的 stepPlayer 和 RULES 量单跳、二段跳的真实包络。
// 只读游戏代码，不改任何游戏文件。运行：node docs/design/platform-map-redesign/probe-jump.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RULES, createPlayer, stepPlayer } from '../../../src/game/physics.js';

const dt = 1 / 120;
const WIDTH = 10;
const platformA = { id: 0, x: 0, y: 0, width: WIDTH, isOneWay: true };
const platformB = (gap, rise, width) => ({ id: 1, x: WIDTH / 2 + gap + width / 2, y: rise, width, isOneWay: true });

// s：起跳点离平台边缘多远（0 = 贴着边）。airJumpAt：第几帧再按一次跳（-1 = 不按）。
// 返回是否落到对面，以及落地时离落点近边有多远。
function attempt(gap, rise, s, { airJumpAt = -1, isLate = false, width = WIDTH } = {}) {
  const target = platformB(gap, rise, width);
  const player = createPlayer(platformA, WIDTH / 2 - s);
  player.character = 'sister';
  for (let i = 0; i < 420; i++) {
    const jump = isLate ? player.x >= WIDTH / 2 + 0.7 : i === 0 || i === airJumpAt;
    stepPlayer(player, { direction: 1, jump, drop: false }, [platformA, target], dt, { minY: -30, isFiniteLife: true });
    if (player.ground === target) return { ok: true, inside: player.x - (target.x - target.width / 2) };
    if (player.y < -20) return { ok: false, inside: null };
  }
  return { ok: false, inside: null };
}

// 孩子站在离边缘 near 格以内任意位置起跳，成功的比例。
function comfort(gap, rise, near, options = {}) {
  let ok = 0, total = 0;
  for (let s = 0; s <= near + 1e-6; s += 0.05) { total++; if (attempt(gap, rise, s, options).ok) ok++; }
  return ok / total;
}

// 极限：贴边起跳时，最高能上多高、平地能飞多远。
function limits() {
  const floor = { id: 0, x: 0, y: 0, width: 400, isOneWay: true };
  const run = frames => {
    const player = createPlayer(floor, 0);
    let maxY = 0, x0 = 0;
    for (let i = 0; i < 600; i++) {
      stepPlayer(player, { direction: 1, jump: frames.includes(i), drop: false }, [floor], dt, {});
      if (i === 0) x0 = player.x;
      maxY = Math.max(maxY, player.y);
      if (i > 2 && player.isGrounded) return { apex: maxY, flatDistance: player.x - x0 };
    }
    return { apex: maxY, flatDistance: null };
  };
  return { single: run([0]), double: run([0, 66]) };
}

const rises = [0, 0.6, 1.2, 1.8, 2.0, 2.4, 2.8, 3.0, 3.2];
const gaps = [];
for (let g = 0.8; g <= 7.2001; g += 0.2) gaps.push(Math.round(g * 10) / 10);
const sweep = (rise, test) => { let best = 0; for (const gap of gaps) if (test(gap, rise)) best = gap; return best; };

// 宽落点（10 格）下的包络：单跳要求站在离边 2 格内 10 次至少 9 次成功；贴边极限；到最高点补一跳。
const single = rises.map(rise => ({ rise, maxGap: sweep(rise, (gap, h) => comfort(gap, h, 2) >= 0.9) }));
const edge = rises.map(rise => ({ rise, maxGap: sweep(rise, (gap, h) => attempt(gap, h, 0).ok) }));
const double = rises.map(rise => ({ rise, maxGap: sweep(rise, (gap, h) => comfort(gap, h, 2, { airJumpAt: 66 }) >= 0.9) }));
const late = rises.map(rise => ({ rise, maxGap: sweep(rise, (gap, h) => attempt(gap, h, 0.3, { isLate: true }).ok) }));

// 设计规范：每类台阶的高差、间距上限和落点最小宽度。
// 验证四件事：
// 1) 一段跳：站在离边 2 格内任意位置起跳，100% 落到对面。
// 2) 跑得过去也停得住：贴边起跳一直按住方向，落地时离落点远边至少还有 1 格。
// 3) 兜底：在单跳确实够不着的站位上（离边 0～6 格），到最高点补一跳，100% 救回。
// 4) 走过头：走出边缘后才按跳（土狼时间最后一刻），100% 落到对面。
export const DESIGN_RULES = [
  { id: 'flat', name: '平地小跳', kind: '主路', rise: 0, maxGap: 2.4, minLanding: 6 },
  { id: 'half', name: '上半层', kind: '主路', rise: 0.6, maxGap: 2.4, minLanding: 6 },
  { id: 'step', name: '上一层', kind: '主路', rise: 1.2, maxGap: 2.2, minLanding: 6 },
  { id: 'ledge', name: '上高台', kind: '主路', rise: 1.8, maxGap: 1.8, minLanding: 6 },
  { id: 'bonus', name: '支路高台', kind: '支路', rise: 2.4, maxGap: 1.2, minLanding: 6 },
  { id: 'drop', name: '往下跳', kind: '主路', rise: -1.2, maxGap: 3.0, minLanding: 6 },
  { id: 'drop-deep', name: '往下跳两层', kind: '主路', rise: -2.4, maxGap: 3.0, minLanding: 6 },
];
const design = DESIGN_RULES.map(rule => {
  const width = rule.minLanding;
  const landing = attempt(rule.maxGap, rule.rise, 0, { width });
  // 兜底：只统计"单跳确实够不着"的站位（离边 0～6 格），看二段跳能不能救回。
  let short = 0, rescued = 0;
  for (let s = 0; s <= 6.0001; s += 0.05) {
    if (attempt(rule.maxGap, rule.rise, s, { width }).ok) continue;
    short++;
    if (attempt(rule.maxGap, rule.rise, s, { airJumpAt: 66, width }).ok) rescued++;
  }
  const lateOk = [0, 0.3, 0.6].every(s => attempt(rule.maxGap, rule.rise, s, { isLate: true, width }).ok);
  const row = {
    ...rule,
    singleRate: comfort(rule.maxGap, rule.rise, 2, { width }),
    runThroughSpare: landing.ok ? Math.round((width - landing.inside) * 100) / 100 : null,
    shortStations: short,
    rescueRate: short ? rescued / short : 1,
    lateRate: lateOk ? 1 : 0,
  };
  row.pass = row.singleRate === 1 && row.runThroughSpare !== null && row.runThroughSpare >= (rule.kind === '主路' ? 1 : 0.5) && row.rescueRate === 1 && row.lateRate === 1;
  return row;
});

const result = { rules: RULES, limits: limits(), single, edge, double, late, gaps, rises, design };
writeFileSync(fileURLToPath(new URL('./jump-envelope.json', import.meta.url)), JSON.stringify(result, null, 2));

const pad = (v, n = 6) => String(v).padStart(n);
console.log('RULES', RULES);
console.log('limits', result.limits);
console.log('\n宽落点包络：高差 / 单跳(90%站位) / 贴边极限 / 二段跳(90%) / 走过头才跳');
for (const [i, rise] of rises.entries()) console.log(pad(rise.toFixed(1)), pad(single[i].maxGap.toFixed(1), 12), pad(edge[i].maxGap.toFixed(1), 10), pad(double[i].maxGap.toFixed(1), 11), pad(late[i].maxGap.toFixed(1), 12));
console.log('\n设计规范验证');
for (const row of design) console.log(row.name.padEnd(6, '　'), row.kind, '高差', pad(row.rise.toFixed(1)), '间距', pad(row.maxGap.toFixed(1)), '落点宽', pad(row.minLanding), '单跳', pad(row.singleRate.toFixed(2)), '跑过去余量', pad(row.runThroughSpare), '够不着时补跳', pad(row.rescueRate.toFixed(2)), '够不着站位', pad(row.shortStations), '走过头', pad(row.lateRate.toFixed(2)), row.pass ? '通过' : '不通过');
