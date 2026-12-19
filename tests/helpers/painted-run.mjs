import { OrthographicCamera } from 'three';
import { PAINTED_ROUTES as ROUTES } from '../../shared/courses/painted-routes.js';
import { BOARD_H, BOARD_UNIT, paintedContains } from '../../shared/courses/painted-ground.js';
import { mapPoint, paintedMap } from '../../shared/courses/painted-map.js';

// 模拟键盘交替按斜向和直向。长斜坡上一直按两个键会沿 45 度冲出弯道。
function steerLine(from, to, u, v) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const t = Math.min(1, Math.max(0, ((u - from[0]) * dx + (v - from[1]) * dy) / length ** 2) + 2 / length);
  const x = from[0] + t * dx - u, y = from[1] + t * dy - v;
  return [Math.abs(x) < .42 ? 0 : x, Math.abs(y) < .42 ? 0 : y];
}

// 按住方向沿连接路走，包含弯道。起点、终点都在第四稿的原画上。
// 不改人物位置。走不通、传送、意外跳段或在路中掉落都应让验收失败。
export function followRoad(id, body, path, tick, reverse = false) {
  const points = reverse ? path.points.toReversed() : path.points;
  const start = reverse ? path.to : path.from;
  const end = reverse ? path.from : path.to;
  const label = id + ' ' + start + '→' + end;
  let distance = 0;
  let blocked = 0;
  let crossed = false;
  const position = () => mapPoint(id, body.scene, body.u, body.v);
  for (let i = 0; i < points.length; i++) {
    const [u, v] = points[i];
    const last = i === points.length - 1;
    for (let step = 0; step < 4000; step++) {
      const prev = position();
      const dx = u - prev.u, dy = v - prev.v;
      if (Math.hypot(dx, dy) < (last ? 0.6 : 1.4)) break;
      tick(...steerLine(points[i - 1] || [prev.u, prev.v], points[i], prev.u, prev.v));
      const next = position();
      const delta = Math.hypot(next.u - prev.u, next.v - prev.v);
      if (!(delta < 1) || body.retry || (body.scene !== start && body.scene !== end)) {
        throw Error(`${label} 第${i}个弯发生跳变 ${JSON.stringify({prev, next, scene: body.scene, delta})}`);
      }
      distance += delta;
      crossed ||= body.pathTo === path.to;
      blocked = delta < .001 ? blocked + 1 : 0;
      if (step === 3999 || blocked > 20) throw Error(`${label} 第${i}个弯卡在 ${next.u},${next.v}`);
    }
  }
  if (!crossed || body.scene !== end || body.pathTo || !distance) {
    throw Error(`${label} 没有沿路走到另一头，停在 ${body.scene} 路段 ${body.pathTo}`);
  }
}

// 前 8 幅是验收脚本的按键走法。第 9 幅才进入战斗，打死后再沿原画走出。
export function playPainted(game, id) {
  game.camera = new OrthographicCamera();
  game.host = game.host || { clientWidth: 1280, clientHeight: 720 };
  const p = game.players[0];
  const b = p.painted;
  const boss = game.world.enemies.find(enemy => enemy.isBoss);
  const used = { vine: false, sand: false, light: false, rope: false, glide: false, bell: false, bounce: false };
  const scenes = ROUTES[id];
  let frame = 0;
  let jumpFrame = -500;
  const tick = (x, y, jump = false, held = false) => {
    if (game.isPaused || game.isCompleted || frame > 90000) return;
    frame++;
    const keys = new Set(['KeyJ']);
    if (x) keys.add(x > 0 ? 'KeyD' : 'KeyA');
    if (y) keys.add(y > 0 ? 'KeyS' : 'KeyW');
    if (jump || held) keys.add('Space');
    if (jump && game.keys.has('Space')) game.keys.delete('Space');
    for (const code of [...game.keys]) if (!keys.has(code)) game.keys.delete(code);
    for (const code of keys) if (!game.keys.has(code)) game.keyDown({ code, preventDefault() {} });
    if (jump) jumpFrame = frame;
    if (b.vine) used.vine = true;
    if (b.sand) used.sand = true;
    if (b.usedLight) used.light = true;
    if (b.rope) used.rope = true;
    if (b.gliding) used.glide = true;
    if (b.bells?.size) used.bell = true;
    if (b.bouncedUntil > 0) used.bounce = true;
    game.elapsed += 1 / 120;
    // 小怪按视野决定是否出手，通关时镜头也要跟着人物走。
    game.updateCamera(1 / 120);
    game.tick();
  };
  const steer = (limit) => {
    let stage = 0;
    let si = 0;
    let k = 0;
    let landed = 0;
    let miss = 0;
    for (let ttl = 0; ttl < limit && !game.isPaused && !game.isCompleted; ttl++) {
      const s = b.scene;
      if (s !== stage) {
        if (s >= 10) break;
        stage = s;
        si = 0;
        k = 1;
        landed = 0;
      }
      if (s === 9) break;
      const lines = scenes[s - 1];
      if (b.retry) { tick(0, 0); continue; }
      if (b.flight) { tick(0, 0); continue; }
      if (b.vine) { tick(0, 0, b.vine.age > .39); continue; }
      if (si >= lines.length) break;
      const line = lines[si];
      let jump = false;
      let held = false;
      let [x, y] = line[Math.min(k, line.length - 1)];
      if (b.grounded && Math.hypot(x - b.u, y - b.v) < 2 && k < line.length) { k++; landed = 0; continue; }
      // 第三片菇林的地面绕过三把伞。从弯道的伞边起跳，再按顺序弹过三把伞。
      const gap = k >= line.length || (id === 'mushroom' && s === 3 && si === 0 && k >= 5);
      if (id === 'mushroom' && b.grounded && b.stroke > si) { si = b.stroke; k = lines[si].length - 1; landed = 0; continue; }
      if (gap && si + 1 < lines.length) {
        const next = lines[si + 1];
        const near = id === 'mushroom'
          ? next[Math.floor((next.length - 1) / 2)]
          : next.reduce((a, t) => Math.hypot(b.u - t[0], b.v - t[1]) < Math.hypot(b.u - a[0], b.v - a[1]) ? t : a, next[0]);
        [x, y] = near;
        if (id === 'mushroom' && b.grounded && b.stroke > si) { si = b.stroke; k = lines[si].length - 1; landed = 0; continue; }
        let dist = Math.hypot(x - b.u, y - b.v);
        if (id === 'mushroom' && Math.hypot(line[Math.floor((line.length - 1) / 2)][0] - x, line[Math.floor((line.length - 1) / 2)][1] - y) > 93) {
          const [xx, yy, r] = line[Math.floor((line.length - 1) / 2)];
          const d = Math.hypot(x - xx, y - yy);
          x = xx + (x - xx) / d * r * .68;
          y = yy + (y - yy) / d * r * .68;
          dist = Math.hypot(x - b.u, y - b.v) + 18;
        }
        if (b.grounded && dist < Math.min(near[2] * .75, 10)) { si++; k = Math.min(next.indexOf(near) + 1, next.length); landed = 0; continue; }
        jump = b.grounded && landed++ > 2;
        if (jump) landed = 0;
        if (!b.grounded) {
          if (id === 'sky') held = dist > 19;
          else if (id === 'snow') held = dist > 19;
          if (id === 'sky' && s === 3 && game.survival.character === 'dad' && frame - jumpFrame === 93 && !b.airUsed) jump = true;
          if (frame - jumpFrame > 96 && !b.airUsed && dist > 11 && !held) jump = true;
        }
      } else if (gap) {
        const road = paintedMap(id).paths.find(path => path.to === s + 1);
        followRoad(id, b, road, tick);
        continue;
      }
      let dx = x - b.u;
      let dy = y - b.v;
      if (Math.abs(dx) < .5) dx = 0;
      if (Math.abs(dy) < .5) dy = 0;
      if (!gap && k > 0 && b.grounded) [dx, dy] = steerLine(line[k - 1], line[k], b.u, b.v);
      // 路上的怪贴着脚，先站住用追踪武器打掉再走。只在测试里停，不改地形。
      if (!jump && b.grounded && !gap) {
        const threat = game.world.enemies.find(enemy => !enemy.isBoss && !enemy.isDefeated && !enemy.isDormant
          && enemy.paintedScene === s && Math.hypot(enemy.paintedU - b.u, enemy.paintedV - b.v) < 22);
        if (threat) {
          threat._hold ??= frame;
          if (frame - threat._hold < 220) { dx = 0; dy = 0; jump = false; }
        }
      }
      const before = b.retry;
      tick(dx, dy, jump, held);
      if (b.retry && !before) miss++;
      if (miss > 4) break;
      if (b.grounded && !paintedContains(id, b.scene, b.u, b.v)) break;
    }
    return miss;
  };
  steer(35000);
  const fightPts = scenes[8].flat();
  let guard = 0;
  while (b.scene === 9 && boss && !boss.isDefeated && !game.isPaused && guard++ < 9000) {
    const bu = boss.paintedU ?? boss.x * BOARD_UNIT;
    const bv = boss.paintedV ?? (BOARD_H - boss.y * BOARD_UNIT);
    const attack = boss.attackStage === 'attack' || boss.attackStage === 'warning';
    const safe = { forest: 1, snow: 1, cave: -1, mushroom: 1, sky: boss.isEnraged ? 1 : -1 }[id] || (b.u < bu ? -1 : 1);
    const gap = boss.attackStage === 'weak' ? 16 : 40;
    let aimU = bu + (id === 'castle' ? ((boss.progress || 0) === 0 ? -48 : 48) : safe * gap);
    let aimV = bv;
    if (id === 'forest') {
      let spot = fightPts.find(pt => pt[0] > bu + 24) || fightPts[fightPts.length - 1];
      let way = spot;
      if (Math.hypot(spot[0] - b.u, spot[1] - b.v) > 18) {
        for (const pt of fightPts) {
          const d = Math.hypot(pt[0] - b.u, pt[1] - b.v);
          if (d > 6 && d < 26 && pt[0] > b.u - 2 && Math.hypot(pt[0] - spot[0], pt[1] - spot[1]) < Math.hypot(way[0] - spot[0], way[1] - spot[1])) way = pt;
        }
      }
      aimU = way[0];
      aimV = way[1];
    }
    const dx = Math.abs(aimU - b.u) < 6 ? 0 : aimU - b.u;
    const dy = Math.abs(aimV - b.v) < 6 ? 0 : aimV - b.v;
    if (b.retry) tick(0, 0);
    else tick(dx, dy, attack && b.grounded, (id === 'sky' || id === 'snow') && (attack || !b.grounded));
  }
  if (boss?.isDefeated && b.scene === 9 && !game.isCompleted) {
    const lines = scenes[8];
    // 蘑菇擂台的终点在右侧伞面上。从右下绕到旗的左边再向右走出。
    if (id === 'mushroom') {
      const [flagU, flagV] = lines.at(-1).at(-1);
      for (let i = 0; i < 1500 && !game.isPaused && !game.isCompleted; i++) {
        if (!b.grounded || b.retry) { tick(0, 0); continue; }
        if (b.u > flagU - 20 && b.u < flagU - 6 && Math.abs(b.v - flagV) < 9) break;
        const x = flagU - 14 - b.u;
        const y = (b.u < flagU - 48 ? lines[0][3][1] : flagV) - b.v;
        tick(Math.abs(x) > 1 ? x : 0, Math.abs(y) > 1 ? y : 0);
      }
      for (let i = 0; i < 160 && !game.isPaused && !game.isCompleted; i++) tick(1, 0);
    }
    // 最后一击可能发生在空中。失足回到起跳岸后，要从新位置重新找路。
    const routeFromFeet = () => {
      let best = { si: 0, k: 1, d: Infinity };
      lines.forEach((line, i) => line.forEach((pt, j) => {
        const d = Math.hypot(pt[0] - b.u, pt[1] - b.v);
        if (d < best.d) best = { si: i, k: j + 1, d };
      }));
      return best;
    };
    let { si, k } = routeFromFeet();
    let landed = 0;
    for (let ttl = 0; ttl < 8000 && b.scene === 9 && !game.isPaused && !game.isCompleted; ttl++) {
      if (b.retry) {
        tick(0, 0);
        ({ si, k } = routeFromFeet());
        landed = 0;
        continue;
      }
      if (b.grounded && b.stroke > si) { si = b.stroke; k = lines[si].length; landed = 0; }
      const line = lines[si];
      let [x, y] = line[Math.min(k, line.length - 1)];
      if (b.grounded && k < line.length && Math.hypot(x - b.u, y - b.v) < 6) { k++; landed = 0; continue; }
      const gap = k >= line.length;
      let jump = false;
      let held = false;
      if (gap && si + 1 < lines.length) {
        const next = lines[si + 1];
        const near = next[0];
        [x, y] = near;
        const dist = Math.hypot(x - b.u, y - b.v);
        if (b.grounded && dist < Math.min(near[2] + 6, 16)) { si++; k = 1; landed = 0; continue; }
        jump = b.grounded && landed++ > 2;
        if (jump) landed = 0;
        if (!b.grounded && (id === 'sky' || id === 'snow')) held = dist > 19;
      } else if (gap) {
        const tip = line.at(-1);
        const prev = line.at(-2) || [tip[0] - 10, tip[1]];
        const ox = tip[0] - prev[0];
        const oy = tip[1] - prev[1];
        const len = Math.hypot(ox, oy) || 1;
        const push = Math.max(len, (tip[2] || 8) + 18);
        x = tip[0] + ox / len * push;
        y = tip[1] + oy / len * push;
      }
      let dx = x - b.u;
      let dy = y - b.v;
      if (Math.abs(dx) < .5) dx = 0;
      if (Math.abs(dy) < .5) dy = 0;
      tick(dx, dy, jump, held);
    }
  }
  return { used, scene: b.scene, hp: game.survival.hp, boss: boss?.hp, paused: game.isPaused, done: game.isCompleted, frame };
}
