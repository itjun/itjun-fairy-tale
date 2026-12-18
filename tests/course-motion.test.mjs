import test from 'node:test';
import assert from 'node:assert/strict';
import { headless } from './helpers/headless-engine.mjs';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { readAdventure, writeAdventure } from '../src/game/save.js';
import { COURSE_ATTACKS } from '../src/game/characters.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { PAINTED_ROUTES } from '../shared/courses/painted-routes.js';
import { createPaintedBody, paintedContains, stepBody } from '../shared/courses/painted-ground.js';

const dt = 1 / 120;
const family = ['dad', 'mom', 'sister', 'little'];

function stand(scene, u, v) {
  const body = createPaintedBody(scene, u, v);
  body.safe = { scene, u, v };
  return body;
}

function jumpMul(who) {
  return COURSE_ATTACKS[who].jump / 100;
}

function toward(body, u, v) {
  const dx = u - body.u;
  const dy = v - body.v;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: -dy / len };
}

test('四位家人都能抓住藤，荡过 0.72 再跳上对岸', () => {
  const lip = PAINTED_ROUTES.forest[0][0].at(-1);
  const far = PAINTED_ROUTES.forest[0][1][0];
  for (const who of family) {
    const body = stand(1, lip[0] - 10, lip[1]);
    let isGrabbed = false;
    let maxPhase = 0;
    let isLanded = false;
    for (let i = 0; i < 600; i++) {
      const phase = body.vine ? Math.abs(Math.sin(body.vine.age * Math.PI / body.vine.period)) : 0;
      maxPhase = Math.max(maxPhase, phase);
      const jump = i === 20 || (!!body.vine && phase > 0.72);
      stepBody('forest', body, { ...toward(body, far[0], far[1]), jump, jumpMul: jumpMul(who) }, dt);
      if (body.vine) isGrabbed = true;
      if (isGrabbed && !body.vine && !body.flight && body.grounded && body.u > 260) {
        isLanded = true;
        break;
      }
    }
    assert.equal(isGrabbed, true, who);
    assert.ok(maxPhase > 0.72, `${who} 摆幅 ${maxPhase}`);
    assert.equal(isLanded, true, who);
    assert.equal(body.vine, null);
    assert.equal(paintedContains('forest', 1, body.u, body.v), true);
    assert.ok(body.u > 270, who);
  }
});

test('掉出路面会回到落脚点，按着原来的方向不会自己走，松手后才动', () => {
  const body = stand(1, 40, 200);
  body.momentum = 9;
  let isRescued = false;
  for (let i = 0; i < 300; i++) {
    const result = stepBody('forest', body, { x: 0, y: -1, jump: i === 0, jumpMul: jumpMul('sister') }, dt);
    if (result.isRescued) isRescued = true;
    if (isRescued) break;
  }
  assert.equal(isRescued, true);
  assert.equal(body.u, 40);
  assert.equal(body.v, 200);
  assert.deepEqual(body.retry, { x: 0, y: -1 });
  assert.equal(body.momentum, 0);
  assert.equal(body.vine, null);
  assert.equal(body.rope, null);
  const held = body.u;
  for (let i = 0; i < 30; i++) stepBody('forest', body, { x: 0, y: -1 }, dt);
  assert.equal(body.u, held);
  assert.ok(body.retry);
  stepBody('forest', body, { x: 0, y: 0 }, dt);
  assert.equal(body.retry, null);
  const before = body.u;
  stepBody('forest', body, { x: 1, y: 0 }, dt);
  assert.ok(body.u > before);
});

test('四位家人连借两处星光跳过缺口，落地后再跳不会再飞一次', () => {
  for (const who of family) {
    for (const scene of [4, 5]) {
      const lines = PAINTED_ROUTES.cave[scene - 1];
      const from = lines[0].at(-1);
      const to = lines[1][0];
      const body = stand(scene, from[0] - 12, from[1]);
      assert.equal(body.usedLight, false);
      let isLit = false;
      for (let i = 0; i < 500; i++) {
        const near = body.grounded && Math.hypot(body.u - from[0], body.v - from[1]) < 18 && !isLit;
        stepBody('cave', body, { ...toward(body, to[0], to[1]), jump: near, jumpMul: jumpMul(who) }, dt);
        if (body.usedLight) isLit = true;
        if (isLit && body.grounded && !body.flight) break;
      }
      assert.equal(isLit, true, `${who} 第 ${scene} 幅`);
      assert.equal(body.flight, null);
      assert.equal(paintedContains('cave', scene, body.u, body.v), true);
      assert.ok(Math.hypot(body.u - to[0], body.v - to[1]) < 8, `${who} 落在 ${body.u},${body.v}`);
      const landed = body.u;
      stepBody('cave', body, { x: 0, y: 0, jump: true, jumpMul: jumpMul(who) }, dt);
      for (let i = 0; i < 80; i++) stepBody('cave', body, { x: 0, y: 0, jumpMul: jumpMul(who) }, dt);
      assert.equal(body.flight, null, who);
      assert.equal(body.usedLight, true);
      assert.equal(body.scene, scene);
      assert.ok(Math.abs(body.u - landed) < 20, who);
    }
  }
});

test('第三幅要按互动钻进 L 形沙，顺着弯走，再跳才冲出去', () => {
  const sand = PAINTED_ROUTES.cave[2][0];
  const hops = [];
  for (const who of family) {
    const slow = stand(3, sand[1][0], sand[1][1]);
    const fast = stand(3, sand[1][0], sand[1][1]);
    fast.sand = true;
    for (let i = 0; i < 40; i++) {
      stepBody('cave', slow, { ...toward(slow, sand[3][0], sand[3][1]), jumpMul: jumpMul(who) }, dt);
      stepBody('cave', fast, { ...toward(fast, sand[3][0], sand[3][1]), jumpMul: jumpMul(who) }, dt);
    }
    const slowDist = Math.hypot(slow.u - sand[1][0], slow.v - sand[1][1]);
    const fastDist = Math.hypot(fast.u - sand[1][0], fast.v - sand[1][1]);
    assert.ok(fast.sand && fastDist > slowDist * 1.7, `${who} 钻沙 ${fastDist} / 步行 ${slowDist}`);
    assert.equal(fast.scene, 3);

    const body = stand(3, sand[0][0] + 6, sand[0][1]);
    let isRight = false;
    let isReturned = false;
    for (let n = 1; n <= 7; n++) {
      for (let i = 0; i < 400 && body.scene === 3 && !body.retry; i++) {
        if (Math.hypot(sand[n][0] - body.u, sand[n][1] - body.v) < 8) break;
        stepBody('cave', body, { ...toward(body, sand[n][0], sand[n][1]), use: n === 1 && i < 2, jumpMul: jumpMul(who) }, dt);
        if (body.sand && body.u > 220 && body.v < 50) isRight = true;
        if (isRight && body.sand && body.u < 150 && body.v > 90) isReturned = true;
      }
    }
    assert.equal(isRight, true, who);
    assert.equal(isReturned, true, who);
    assert.equal(body.sand, true, who);
    assert.equal(body.scene, 3, who);
    const result = stepBody('cave', body, { x: 0, y: 0, jump: true, jumpMul: jumpMul(who) }, dt);
    assert.equal(result.isJumped, true);
    assert.equal(body.sand, false);
    assert.equal(body.grounded, false);
    assert.equal(body.scene, 3);
    assert.ok(body.hopV > 10, `${who} 冲出 ${body.hopV}`);
    hops.push(body.hopV);
  }
  for (let i = 1; i < hops.length; i++) assert.ok(hops[i] > hops[i - 1], hops.join(','));
});

test('金菇伞心停住，背向的边朝外弹，朝下一朵的边斜弹过去', () => {
  const cap = PAINTED_ROUTES.mushroom[0][1];
  const next = PAINTED_ROUTES.mushroom[0][2][0];
  const heart = cap[1];
  for (const who of family) {
    function land(pt) {
      const body = stand(1, pt[0], pt[1]);
      body.grounded = false;
      body.hop = 0.05;
      body.hopV = -2;
      for (let i = 0; i < 30; i++) {
        stepBody('mushroom', body, { x: 0, y: 0, jumpMul: jumpMul(who) }, dt);
        if (body.flight || (body.grounded && body.hop === 0)) break;
      }
      return body;
    }
    const stayed = land(heart);
    assert.equal(stayed.flight, null, who);
    assert.equal(stayed.grounded, true);
    assert.ok(Math.hypot(stayed.u - heart[0], stayed.v - heart[1]) < 1);

    const back = land(cap[0]);
    assert.ok(back.flight, who);
    assert.ok(back.flight.u < cap[0][0], `${who} 朝外 ${back.flight.u}`);
    assert.ok(Math.hypot(back.flight.u - next[0], back.flight.v - next[1]) > 40);

    const forward = land(cap[2]);
    assert.ok(forward.flight, who);
    assert.ok(Math.hypot(forward.flight.u - next[0], forward.flight.v - next[1]) < 5, who);
    assert.ok(Math.abs(forward.flight.u - cap[2][0]) > 20 && Math.abs(forward.flight.v - cap[2][1]) > 20);
  }
});

test('滑索会把人压到直线下面，不到一半起跳仍挂在绳上，滑完或后半段起跳都落到对岸', () => {
  const from = PAINTED_ROUTES.snow[2][0].at(-1);
  const to = PAINTED_ROUTES.snow[2][1][0];
  function ride(who, mode) {
    // 雪坡向右上倾斜，从坡面折点沿路跑向绳头。
    const [u, v] = PAINTED_ROUTES.snow[2][0].at(-2);
    const body = stand(3, u, v);
    assert.ok(paintedContains('snow', 3, u, v));
    let sag = 0;
    let isEarlyJump = false;
    let isReleased = false;
    for (let i = 0; i < 900; i++) {
      const rope = body.rope;
      const t = rope ? rope.age / rope.dur : 0;
      if (rope) {
        const straight = rope.sv + (rope.to[1] - rope.sv) * Math.min(1, t);
        sag = Math.max(sag, straight - body.v);
      }
      const atLip = body.grounded && !rope && Math.hypot(body.u - from[0], body.v - from[1]) < 16;
      let jump = atLip;
      if (mode === 'early' && rope && !isEarlyJump && t > 0.2 && t < 0.45) {
        jump = true;
        isEarlyJump = true;
      }
      if (mode === 'late' && rope && !isEarlyJump && t > 0.55) {
        jump = true;
        isEarlyJump = true;
      }
      const hadRope = !!rope;
      const aim = body.grounded && !atLip ? from : to;
      stepBody('snow', body, { ...toward(body, aim[0], aim[1]), jump, held: !body.grounded, jumpMul: jumpMul(who) }, dt);
      if (hadRope && !body.rope) isReleased = true;
      if (mode === 'early' && isEarlyJump) return { body, sag, isReleased, t };
      if (body.grounded && !body.rope && !body.flight && body.u > 250) return { body, sag, isReleased, t };
    }
    return { body, sag, isReleased, t: 0 };
  }
  for (const who of family) {
    const early = ride(who, 'early');
    assert.equal(early.body.rope == null, false, who);
    assert.equal(early.isReleased, false, who);
    assert.ok(early.t < 0.5, `${who} 离绳于 ${early.t}`);

    const late = ride(who, 'late');
    assert.equal(late.isReleased, true, who);
    assert.equal(late.body.grounded, true, who);
    assert.ok(late.sag > 10, `${who} 下压 ${late.sag}`);
    assert.equal(paintedContains('snow', 3, late.body.u, late.body.v), true);
    assert.ok(late.body.u > 250, who);

    const held = ride(who, 'hold');
    assert.equal(held.body.grounded, true, who);
    assert.ok(held.sag > 10, who);
    assert.equal(paintedContains('snow', 3, held.body.u, held.body.v), true);
    assert.ok(held.body.u > 250, who);
  }
});

test('雪坡上反向跑会把冲劲刹掉', () => {
  const spot = PAINTED_ROUTES.snow[0][0][2];
  for (const who of family) {
    const body = stand(1, spot[0], spot[1]);
    for (let i = 0; i < 90; i++) stepBody('snow', body, { x: 1, y: 0, jumpMul: jumpMul(who) }, dt);
    assert.ok(body.momentum > 8, `${who} ${body.momentum}`);
    assert.equal(body.scene, 1);
    for (let i = 0; i < 8; i++) stepBody('snow', body, { x: -1, y: 0, jumpMul: jumpMul(who) }, dt);
    assert.ok(body.momentum < 2, `${who} 刹住 ${body.momentum}`);
  }
});

test('按住跳跃才滑得过天空缺口，松开收翼后仍能落在对岸', () => {
  const from = PAINTED_ROUTES.sky[0][0].at(-1);
  const to = PAINTED_ROUTES.sky[0][1][0];
  for (const who of family) {
    const dropped = stand(1, from[0] - 16, from[1]);
    let isMissed = false;
    for (let i = 0; i < 500; i++) {
      const near = i === 40;
      const result = stepBody('sky', dropped, { ...toward(dropped, to[0], to[1]), jump: near, held: false, jumpMul: jumpMul(who) }, dt);
      if (result.isRescued) isMissed = true;
    }
    assert.equal(isMissed, true, who);
    assert.ok(dropped.u < 200, `${who} 没按住却到了 ${dropped.u}`);

    const body = stand(1, from[0] - 16, from[1]);
    let isGliding = false;
    let isReleased = false;
    for (let i = 0; i < 900; i++) {
      const near = body.grounded && !isGliding && Math.hypot(body.u - from[0], body.v - from[1]) < 14;
      const held = !body.grounded && body.u < 290;
      if (body.gliding) isGliding = true;
      if (isGliding && body.u > 290) isReleased = true;
      stepBody('sky', body, { ...toward(body, to[0], to[1]), jump: near, held, jumpMul: jumpMul(who) }, dt);
      if (isReleased && !body.gliding && body.grounded && !body.flight) break;
    }
    assert.equal(isGliding, true, who);
    assert.equal(isReleased, true, who);
    assert.equal(body.gliding, false);
    assert.equal(body.grounded, true);
    assert.equal(paintedContains('sky', 1, body.u, body.v), true);
    assert.ok(body.u > 290, `${who} 落在 ${body.u}`);
  }
});

test('敲响这一幅的鼓只打开这一幅的桥，另一幅要自己再敲', () => {
  const drum = PAINTED_ROUTES.castle[0][0].at(-1);
  const locked = PAINTED_ROUTES.castle[3][2][0];
  for (const who of family) {
    const body = stand(1, drum[0], drum[1]);
    const rung = stepBody('castle', body, { x: 0.2, y: 0, jump: true, jumpMul: jumpMul(who) }, dt);
    assert.equal(rung.note, true, who);
    assert.equal(rung.isJumped, true);
    assert.deepEqual([...body.bells], [1]);
    for (let i = 0; i < 160 && (body.flight || !body.grounded); i++) stepBody('castle', body, { x: 0, y: 0, jumpMul: jumpMul(who) }, dt);
    assert.equal(body.grounded, true, who);
    assert.equal(paintedContains('castle', 1, body.u, body.v), true);
    const opened = body.u;
    for (let i = 0; i < 40; i++) stepBody('castle', body, { x: 1, y: 0, jumpMul: jumpMul(who) }, dt);
    assert.ok(body.u > opened + 8, `${who} 桥上 ${body.u}`);
    assert.equal(body.scene, 1);

    const other = stand(4, PAINTED_ROUTES.castle[3][0][0][0], PAINTED_ROUTES.castle[3][0][0][1]);
    other.bells = new Set([1]);
    for (let i = 0; i < 80; i++) {
      stepBody('castle', other, { ...toward(other, locked[0], locked[1]), jump: i === 10, jumpMul: jumpMul(who) }, dt);
    }
    assert.deepEqual([...other.bells], [1], who);
    assert.ok(Math.hypot(other.u - locked[0], other.v - locked[1]) > 20, `${who} 走到了锁住的桥 ${other.u},${other.v}`);

    const second = stand(4, 333, 41);
    second.bells = new Set([1]);
    const again = stepBody('castle', second, { x: -0.2, y: 0, jump: true, jumpMul: jumpMul(who) }, dt);
    assert.equal(again.note, true, who);
    assert.deepEqual([...second.bells], [1, 4]);
    for (let i = 0; i < 160 && (second.flight || !second.grounded); i++) stepBody('castle', second, { x: 0, y: 0, jumpMul: jumpMul(who) }, dt);
    assert.equal(second.grounded, true, who);
    assert.ok(Math.hypot(second.u - locked[0], second.v - locked[1]) < 12, `${who} 第二幅 ${second.u},${second.v}`);
    assert.equal(paintedContains('castle', 4, second.u, second.v), true);
  }
});

test('六张旧地图分别迁到新图的红旗，画片、得分和生命保留。新存档不重复迁移', () => {
  const saved = new Map();
  const storage = { removeItem:k => saved.delete(k), setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null };
  for (const stage of COURSE_LEVELS) {
    const {run, state} = roomFixture('room',stage.id);
    const {world} = headless('room',stage.id);
    delete state.courseRevision;
    state.players[0].safeX = 320;
    state.collectedIds = [1,2];
    state.supplies = [world.supplies[0].id];
    state.survival.lives = 3;
    writeAdventure(run,state,storage);
    const migrated = readAdventure(storage).state;
    const flag = world.platforms[migrated.players[0].safeId];
    assert.ok(flag.isCheckpoint && flag.id > 0);
    assert.equal(migrated.players[0].safeX, flag.x);
    assert.equal(migrated.survival.lives,3);
    assert.deepEqual(migrated.supplies,state.supplies);
    assert.deepEqual(migrated.collectedIds,state.collectedIds);
    migrated.players[0].safeX += 1;
    writeAdventure(run,migrated,storage);
    assert.equal(readAdventure(storage).state.players[0].safeX,flag.x + 1);
  }
});

test('加怪前的存档保留原位置和击败记录，新增小怪只补一次', () => {
  const saved = new Map();
  const storage = { removeItem:k => saved.delete(k), setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null };
  for (const stage of COURSE_LEVELS) for (const firstVersion of [false, true]) {
    const { run, state } = roomFixture('room', stage.id);
    const { world } = headless('room', stage.id);
    const count = !firstVersion ? world.course.previousEnemyCount : ['forest','mushroom','castle'].includes(stage.courseWorld) ? 6 : 3;
    state.courseRevision = world.course.revision;
    state.enemies.length = count;
    Object.assign(state.enemies[0], { hp: 0, isDefeated: true });
    state.defeatedIds = [1];
    const flag = world.platforms.find(p => p.isCheckpoint && p.id > 0);
    Object.assign(state.players[0], { safeId: flag.id, safeX: flag.x + 1 });
    state.checkpointId = flag.id;
    writeAdventure(run, state, storage);
    const restored = readAdventure(storage).state;
    assert.equal(restored.players[0].safeX, flag.x + 1);
    assert.equal(restored.checkpointId, flag.id);
    assert.deepEqual(restored.defeatedIds, [1]);
    assert.ok(restored.enemies[0].isDefeated);
    assert.deepEqual(restored.enemies.slice(0,-1).map(e => e.id), world.rooms[0].enemyIds);
    assert.ok(restored.enemies.at(-1).isDormant);
    assert.ok(restored.enemies.slice(count,-1).every(e => !e.isDormant && !e.isDefeated));
    writeAdventure(run, restored, storage);
    assert.deepEqual(readAdventure(storage).state.enemies, restored.enemies);
  }
});
