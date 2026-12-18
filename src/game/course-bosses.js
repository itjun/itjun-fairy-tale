// 坐标、计时和碰撞来自固定步长。画面只读取这些状态，暂停时机关也一起停。
import { toWorld } from '../../shared/courses/painted-ground.js';
import { shiftPainted } from './painted-course.js';
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (x, end, t) => x + (end - x) * clamp(t);

function stage(b, name) {
  b.attackStage = name;
  b.attackTime = 0;
  b.isWarning = name === 'warning';
  if (name === 'weak') b.openingHp = b.hp;
}
function shoot(b, shots, x, y, vx, vy = 0) {
  shots.push({ id:'arena:'+b.id+':'+b.attackIndex+':'+shots.length, bossId:b.id,
    kind:'boss', image:b.skills[0].image, size:1, age:0, life:5, isActive:true,
    x,y,z:b.z||0,depth:0.9,vx,vy,gravity:0,damage:12 });
}

export function snowBall(run, time) {
  const d = Math.min(30, 4 + time * 5 + time ** 2);
  const radius = .65 + d * .037;
  return { x:run.x+d, y:run.start-Math.min(3,d*.25)+radius, radius, broken:d>=30 };
}

function feetOf(p) {
  return p.painted || { u: 0, v: 0, hop: 0, grounded: p.isGrounded, gliding: !!p.gliding };
}

function park(b, world) {
  if (b.paintedU == null) return;
  const home = toWorld(b.paintedU, b.paintedV);
  const id = world?.course?.id;
  const placed = id ? shiftPainted(id, 9, home.x, home.y) : home;
  b.x = placed.x;
  b.y = placed.y;
  b.warningX = placed.x;
  b.warningY = placed.y;
}

function jumped(p) {
  const feet = feetOf(p);
  return feet.hop > 0.35 || !feet.grounded && (p.vy > 0 || feet.hop > 0.2);
}

function forest({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  b.hint = b.isEnraged ? '藤扫过来了，跳起来！' : '等藤荡低，跳过去再打！';
  if (b.isWarning) {
    if (t >= 1.35) { stage(b,'attack'); shoot(b,shots,b.x,b.y,-7); }
    return;
  }
  const near = Math.hypot(feet.u - b.paintedU, feet.v - b.paintedV) < 22;
  if (near && feet.grounded && feet.hop < 0.15) b.hazardHit = true;
  if (jumped(p)) b.progress = 1;
  if (t >= 1.15) stage(b, b.progress ? 'weak' : 'rest');
}

function cave({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  b.hint = feet.sand ? '从沙子里跳出来打！' : '蟹钳冲来时跳开，或钻进沙子！';
  if (b.isWarning) {
    if (t >= 1.45) { stage(b,'attack'); shoot(b,shots,b.x,b.y,6); }
    return;
  }
  const near = b.paintedU != null && Math.hypot(feet.u - b.paintedU, feet.v - b.paintedV) < 20 && feet.grounded && !feet.sand;
  if (near) b.hazardHit = true;
  if (jumped(p) || feet.sand || p.usedLight || p.painted?.usedLight) b.progress = 1;
  if (t >= 1.2) stage(b, b.progress ? 'weak' : 'rest');
}

function mushroom({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  const side = b.isEnraged ? -1 : 1;
  b.hint = side===1 ? '踩到伞边弹起来，再打！' : '换边，从另一侧弹起来！';
  if (b.isWarning) {
    if (t >= 1.4) {
      stage(b,'attack');
      for (let i=0;i<3;i++) shoot(b,shots,b.x+side*i*1.2,b.y,-5*side,2);
    }
    return;
  }
  if (p.bouncedOn || p.painted?.bouncedUntil > 0 || jumped(p)) b.progress = 1;
  if (t >= 1.15) stage(b, b.progress ? 'weak' : 'rest');
}

function snow({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  b.hint = feet.gliding || p.gliding ? '松开跳跃，落到雪地上打！' : '雪球滚来时跳上滑索，或跳开！';
  if (b.isWarning) {
    if (t >= 1.4) { stage(b,'attack'); shoot(b,shots,b.x,b.y,-6); }
    return;
  }
  const near = b.paintedU != null && Math.hypot(feet.u - b.paintedU, feet.v - b.paintedV) < 18 && feet.grounded && !p.gliding && !feet.rope;
  if (near) b.hazardHit = true;
  if (p.gliding || feet.gliding || feet.rope || p.rope || jumped(p)) b.progress = 1;
  if (t >= 1.2) stage(b, b.progress ? 'weak' : 'rest');
}

function sky({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  b.hint = p.gliding || feet.gliding ? '松开滑翔翼，落到云上打！' : '跳起来按住跳跃，展开滑翔翼！';
  if (b.isWarning) {
    if (t >= 1.3) { stage(b,'attack'); shoot(b,shots,b.x,b.y,b.isEnraged ? -6 : 6); }
    return;
  }
  if (p.gliding || feet.gliding) b.progress = 1;
  if (t >= 1.15) stage(b, b.progress ? 'weak' : 'rest');
}

function castle({b,p,t,shots,world}) {
  park(b, world);
  const feet = feetOf(p);
  const want = b.progress === 0 ? -1 : 1;
  b.hint = want < 0 ? '先在钟的左边跳一下！' : '再到右边跳一下，顶响金钟！';
  if (b.isWarning) {
    if (t >= 1.2) stage(b,'attack');
    return;
  }
  const side = b.paintedU == null ? 0 : Math.sign(feet.u - b.paintedU) || 1;
  const rising = jumped(p) && side === want;
  if (rising && !b.rose) {
    b.progress = Math.min(2, b.progress + 1);
    b.bellTime = b.elapsed;
  }
  b.rose = rising;
  if (b.progress >= 2) { b.progress = 0; stage(b,'weak'); return; }
  if (t >= 1.7) {
    if (b.isEnraged) for (let i=0;i<6;i++) shoot(b,shots,b.x,b.y,5*Math.cos(i*Math.PI/3),5*Math.sin(i*Math.PI/3));
    stage(b,'rest');
  }
}

const encounters = { forest, cave, mushroom, snow, sky, castle };
const weakHints = { forest:'朝右打树心！', cave:'落到中间，朝左打蟹王！', snow:'站上屋顶，朝右攻击！', castle:'守卫停下了，跳起来打钟盘！' };

export function openingLimit(b) {
  return Math.max(b.isEnraged ? 0 : Math.floor(b.maxHp/2), b.openingHp-Math.ceil(b.maxHp/4));
}

function opening({b,a,p,t,world}) {
  park(b, world);
  b.hint = weakHints[a.layout] || (b.x>p.x ? '朝右攻击！' : '朝左攻击！');
  if (t < 4.2 && (b.hp>openingLimit(b) || t<1.8)) return;
  b.attackIndex++;
  stage(b,'rest');
}

export function stepCourseBoss(world,a,b,p,dt,shots) {
  park(b, world);
  if (p.painted && p.painted.scene !== 9) return;
  b.attackTime = Math.min(60,b.attackTime+dt);
  b.hazardHit = false;
  if (b.attackStage==='rest') {
    if (!b.isEnraged && b.hp<=b.maxHp/2) {
      b.isEnraged = true;
      b.attackIndex = 0;
    }
    if (a.layout !== 'castle') b.progress = 0;
    b.warningX = b.x;
    b.warningY = b.y;
    stage(b,'warning');
  }
  const args = {world,a,b,p,shots,t:b.attackTime,x:p.x-a.left,h:p.y-a.y};
  if (b.attackStage!=='weak') encounters[a.layout](args);
  if (b.attackStage==='weak') opening({...args,t:b.attackTime});
  p.bouncedOn = null;
  b.direction = b.x>p.x ? -1 : 1;
  if (Math.abs((p.z || 0) - (b.z || 0)) > 1.35) b.hazardHit = false;
  b.isWarning = b.attackStage==='warning';
}

export function snowLimit(a,b) {
  return a.layout==='snow' && !b.isEnraged ? a.left+36 : a.right;
}
