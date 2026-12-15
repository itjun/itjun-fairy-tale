// 坐标、计时和碰撞来自固定步长。画面只读取这些状态，暂停时机关也一起停。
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
    x,y,vx,vy,gravity:0,damage:12 });
}

export function snowBall(run, time) {
  const d = Math.min(30, 4 + time * 5 + time ** 2);
  const radius = .65 + d * .037;
  return { x:run.x+d, y:run.start-Math.min(3,d*.25)+radius, radius, broken:d>=30 };
}

function forest({b,a,t,x,h,shots}) {
  const high = b.isEnraged && b.attackIndex % 2 === 0;
  const lane = high ? 5.4 : 0;
  b.warningY = a.y + lane + .8;
  b.hint = high ? '桥在摇，从缺口落到树桩！' : '树根来了，跳上吊桥！';
  if (b.isWarning) {
    b.y = mix(b.y, a.y + lane * .6, .045);
    if (t >= 2.3) {
      stage(b,'attack');
      shoot(b,shots,b.x,b.warningY,-8);
    }
  } else {
    const tip = 20 - 15 * clamp(t / 1.35);
    if (x > tip && x < 20 && h < lane+1 && h > lane-1.6) b.hazardHit = true;
    if (t >= 1.35) {
      if (high ? h < 2 && x > 5 : h >= 5 && x >= 6) {
        stage(b,'weak');
        b.y = a.y + (high ? 0 : 4.3);
      } else stage(b,'rest');
    }
  }
}

function cave({b,a,p,t,h,x}) {
  const line = b.warningY - a.y - .8;
  b.hint = p.usedLight ? '靠近下一颗亮星，再跳！' : '靠近亮星再跳，躲开蟹钳！';
  if (b.isWarning) {
    b.x = mix(b.x,a.left+21,.04);
    // 举钳时先留在横洞，沿预告线落到锁定高度再冲锋。
    const shelf = b.isEnraged ? 7.2 : 2.8;
    b.y = mix(b.y,a.y+mix(shelf,line,(t-1.5)/.65),.055);
    if (t >= 2.35) stage(b,'attack');
  } else {
    b.x = mix(a.left+21,a.left+2.8,t/1.45);
    if (Math.abs(b.x-p.x)<=2 && h >= line+3.5) b.progress = 1;
    if (t >= 1.45) {
      // 借光或沿左墙爬到安全岩架都可以反击。
      if (b.progress || (x < 6 && h > line+3.4)) {
        b.y = a.y+4.1;
        stage(b,'weak');
      } else stage(b,'rest');
    }
  }
}

function mushroom({b,a,p,t,x,world,shots}) {
  const side = b.isEnraged ? -1 : 1;
  const cap = world.platforms[a.capId];
  cap.slope = -.105 * side;
  b.hint = side===1 ? '按住跳跃，踩大菇左边的星星！' : '换边啦，踩大菇右边的星星！';
  b.x = mix(b.x,cap.x+side*2.25,.045);
  b.y = mix(b.y,cap.y-.24,.045);
  if (p.bouncedOn === cap.id) {
    if ((x - 14) * side < 0) {
      stage(b,'weak');
      cap.slope = .17 * side;
      return;
    }
    shoot(b,shots,b.x,a.y+1,-side*6);
  }
  if (b.isWarning && t > 1.6) {
    stage(b,'attack');
    for (let i=0;i<3;i++) shoot(b,shots,b.x+side*i*2,a.y+7.4,-6*side);
  } else if (!b.isWarning && t>4.2) stage(b,'rest');
}

function snow({b,a,p,t,world,shots}) {
  const run = a.runs[Number(b.isEnraged)];
  const roof = world.platforms[run.roofId];
  const ball = snowBall(run,t);
  b.hint = b.isEnraged ? '再滑两条绳，跳上高屋顶！' : '跳上彩旗绳，追到屋顶！';
  if (b.isWarning) {
    b.x = mix(b.x,run.x+16,.035);
    b.y = mix(b.y,run.start-.5,.035);
    if (t>1.55 && p.x>=run.x-6) stage(b,'attack');
    return;
  }
  b.x = Math.min(roof.x+2.5,run.x+16+6*t);
  b.y = mix(run.start-.5,roof.y,t/3.4)+Math.abs(Math.sin(Math.min(t,3.4)*Math.PI/1.7))*2;
  if (!ball.broken && Math.hypot(p.x-ball.x,p.y+.85-ball.y)<ball.radius+.4) b.hazardHit = true;
  if (b.isEnraged && t>1 && b.progress===0) {
    b.progress = 1;
    shoot(b,shots,b.x,run.start+2,-7);
  }
  if (ball.broken) {
    b.hint = '跳上屋顶，朝右攻击！';
    if (p.x >= roof.x-5.3 && p.y >= roof.y-.2) stage(b,'weak');
  }
}

function sky({b,a,p,t,x,h,shots}) {
  const dir = b.isEnraged ? -1 : 1;
  b.y = a.y+3.25+Math.sin(b.elapsed*3)*.3;
  b.hint = b.progress===2 ? (dir>0 ? '松开跳跃，落到右岛！' : '松开跳跃，落到左岛！') :
    b.progress ? '按住跳跃，飘过风车！' : (dir>0 ? '在左岛跳起，按住跳跃开伞！' : '在右岛跳起，按住跳跃开伞！');
  if (p.gliding && h>8.6 && (x-12)*dir < -4) b.progress = 1;
  if (p.gliding && h>7.6 && (x-12)*dir >= 0 && b.progress) b.progress = 2;
  if (b.progress===2 && p.ground?.islandSide===dir) {
    stage(b,'weak');
    b.y = a.y+3.2;
    return;
  }
  if (p.isGrounded && p.ground?.islandSide!==dir) b.progress = 0;
  if (b.isWarning && t>=2) {
    stage(b,'attack');
    shoot(b,shots,b.x,a.y+4,-7*dir);
  } else if (!b.isWarning && t>3) stage(b,'warning');
}

function castle({b,a,p,t,x,h,shots}) {
  const side = (b.isEnraged ? 1 : -1) * (b.progress ? -1 : 1);
  b.y = mix(b.y,a.y+7.4,.04);
  b.hint = side===-1 ? '踩左鼓，跳起来顶左钟！' : '踩右鼓，跳起来顶右钟！';
  if (p.vy>0 && h>=6.8 && Math.abs(x-12-side*7.5)<1.65) {
    b.progress++;
    b.bellTime = b.elapsed;
    if (b.progress===2) {
      stage(b,'weak');
      return;
    }
  }
  if (b.isWarning && t>2.56) {
    stage(b,'attack');
    if (b.isEnraged) for (let i=0;i<8;i++) shoot(b,shots,b.x,b.y,6*Math.cos(i*Math.PI/4),6*Math.sin(i*Math.PI/4));
  } else if (!b.isWarning && t>.64) stage(b,'warning');
}

const encounters = { forest, cave, mushroom, snow, sky, castle };
const weakHints = { forest:'朝右打树心！', cave:'落到中间，朝左打蟹王！', snow:'站上屋顶，朝右攻击！', castle:'守卫停下了，跳起来打钟盘！' };

export function openingLimit(b) {
  return Math.max(b.isEnraged ? 0 : Math.floor(b.maxHp/2), b.openingHp-Math.ceil(b.maxHp/4));
}

function opening({b,a,p,t,world}) {
  b.hint = weakHints[a.layout] || (b.x>p.x ? '朝右攻击！' : '朝左攻击！');
  if (a.layout==='mushroom') {
    const side = b.isEnraged ? -1 : 1;
    b.x = mix(a.left+14+side*2.25, a.left+(side===1 ? 21.6 : 6.5), t/.7);
    b.y = mix(a.y+5.6,a.y+4,t/.7)+2*Math.sin(Math.PI*clamp(t/.7));
    b.hint = side>0 ? '大王翻倒了，朝右攻击！' : '大王翻倒了，朝左攻击！';
    world.platforms[a.capId].slope = side*.17*(1-clamp(t/.9));
  }
  if (a.layout==='castle') b.y = mix(a.y+7.4,a.y+4.2,t/.48);
  // 刚打满本轮伤害时及时换招，给还在找站位的孩子留足时间。
  if (t < 4.2 && (b.hp>openingLimit(b) || t<1.8)) return;
  // 雪人先在屋顶等人。没到半血时重复拍雪，不把孩子送回上一段。
  if (a.layout==='snow' && (b.isEnraged || b.hp>b.maxHp/2)) {
    stage(b,'attack');
    b.attackTime = 4;
    return;
  }
  b.attackIndex++;
  stage(b,'rest');
}

export function stepCourseBoss(world,a,b,p,dt,shots) {
  b.attackTime = Math.min(60,b.attackTime+dt);
  b.hazardHit = false;
  if (b.attackStage==='rest') {
    if (!b.isEnraged && b.hp<=b.maxHp/2) {
      b.isEnraged = true;
      b.attackIndex = 0;
    }
    b.progress = 0;
    b.warningY = a.y+.8;
    if (a.layout==='cave') b.warningY += Math.min(b.isEnraged ? 5 : 2.8,Math.max(b.isEnraged ? 3.2 : 0,p.y-a.y));
    stage(b,'warning');
  }
  const args = {world,a,b,p,shots,t:b.attackTime,x:p.x-a.left,h:p.y-a.y};
  if (b.attackStage!=='weak') encounters[a.layout](args);
  if (b.attackStage==='weak') opening({...args,t:b.attackTime});
  p.bouncedOn = null;
  b.direction = b.x>p.x ? -1 : 1;
  b.isWarning = b.attackStage==='warning';
  const dir = b.isEnraged ? -1 : 1;
  if (a.layout==='sky') {
    for (const w of world.course.winds) if (w.side) w.top = a.y+(w.side===dir ? 5.65 : 9.6);
    world.course.gust = b.progress===1 || b.progress===2 ? dir : 0;
  }
  if (a.layout==='cave') for (const light of world.course.lights) {
    if (light.reversed!==undefined) light.off = light.reversed!==b.isEnraged;
  }
  if (a.layout==='castle') {
    const leftFirst = (dir===1) !== (b.progress===1);
    const beat = Math.min(2,Math.floor(b.attackTime/.64));
    a.keys.forEach((id,i) => {
      world.platforms[id].lit = b.isWarning && i===(leftFirst ? 2-beat : 5+beat);
    });
  }
}

export function snowLimit(a,b) {
  return a.layout==='snow' && !b.isEnraged ? a.left+36 : a.right;
}
