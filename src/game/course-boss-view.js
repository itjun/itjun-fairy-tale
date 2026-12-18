import { snowBall } from './course-bosses.js';

export const arenaImages = {
  forest:['treehouse-tall','mini-gem-leaf'], snow:['snow-expedition-ball'],
  sky:['mini-gem-leaf'], castle:['clock-golden-bell'],
};

export function arenaView(game,{effect,stroke,dot,tile,updates,moveAnchor}) {
  const [a] = game.world.bossArenas, boss = game.world.enemies[a.bossId-1];
  const {left,y} = a;
  const group = effect(left,y);
  const materials = new Map();
  function image(name,x,h,w,height = w,z = .8) {
    if (!materials.has(name)) materials.set(name,game.spriteMaterial(name));
    const part = game.sprite(materials.get(name),x,h,w,height,z);
    group.add(part);
    return part;
  }
  const star = (x,h,w=1.25) => image('collectible-star',x,h,w,w,1.3);
  const heart = image('collectible-heart',0,0,1.3,1.3,1.25);
  const halo = dot(group,0,0,1.1,0xffdf6b,.48,1.15);
  updates.push((p,t)=>{
    group.visible = p.x>left-44;
    heart.visible = halo.visible = !boss.isDefeated && !boss.isDormant && boss.attackStage==='weak';
    if (heart.visible) {
      const h = boss.y-y+boss.height*.28;
      heart.position.set(boss.x-left,h,1.25);
      halo.position.set(boss.x-left,h,1.15);
      halo.scale.setScalar(1+Math.sin(t*7)*.14);
    }
  });
  if (a.layout==='forest') {
    image('treehouse-tall',2.1,5.4,7,10.6,-2);
    for (let i=0;i<4;i++) {
      const water = Array.from({length:20},(_,j)=>[3+j*.8,-1.15-i*.53+Math.sin(j*2+i)*.14]);
      stroke(group,water,.36,0x21cbcd,-1.8,.77);
      stroke(group,water,.04,0xf0ffff,-1.4);
    }
    const roots = effect(0,0);
    const path = [[0,0],[3,.23],[7,-.1],[10,.12],[13,-.18],[15,.07]];
    stroke(roots,path,.43,0x643122,.64);
    stroke(roots,path,.33,0xb55723,.67);
    stroke(roots,path,.11,0xf8a44c,.7);
    const leaves = Array.from({length:7},(_,i)=>image('mini-gem-leaf',6+i*2.1,1,.91));
    updates.push((p,t)=>{
      roots.visible = !boss.isDefeated && boss.attackStage==='attack';
      const amount = Math.min(1,boss.attackTime/1.35);
      roots.scale.x = amount;
      moveAnchor(roots, left + 20 - 15 * amount, (boss.warningY ?? y) - .3, boss.z || 0, 0.2);
      leaves.forEach((leaf,i)=>{
        leaf.visible = !boss.isDormant && !boss.isDefeated && (boss.isWarning || roots.visible);
        leaf.position.y = boss.warningY-y+.4+Math.sin(t*8+i)*.28;
        leaf.rotation.z = Math.sin(t*14-i)*.65;
      });
    });
  }
  if (a.layout==='cave') {
    for (let i=0;i<5;i++) {
      const x = .45+i*.55;
      const points = [[x,14],[x-.3,8],[x+.18,4],[x-.3,.2],[x+1,0]];
      stroke(group,points,.45,0x4bbcff,-3,.34);
      stroke(group,points,.046,0xb9ffff,-2,.77);
    }
    for (const side of [-1,1]) for (let i=0;i<4;i++) {
      const wall = tile(group,'cliff',4.15,3.3,1.55+3.38*i,-2.6,12+side*(12.4+Math.sin(i*3.7)*.48));
      wall.rotation.z = side*Math.PI/2;
    }
    const trail = Array.from({length:13},(_,i)=>dot(group,3+1.3*i,0,.12,0xffaf55,.94,.6));
    const sparks = [star(1.1,8.6),star(3.2,9.1,.83),star(4.6,8.3)];
    updates.push((p,t)=>{
      trail.forEach((part,i)=>{
        part.visible = boss.isWarning && !boss.isDefeated;
        part.position.y = boss.warningY-y;
        part.scale.setScalar(.14+.065*Math.sin(t*8+i));
      });
      for (const s of sparks) {
        s.visible = !boss.isDefeated && boss.attackStage==='weak';
        s.rotation.z = Math.sin(t*7+s.position.x)*.35;
      }
    });
  }
  if (a.layout==='mushroom') {
    const target = star(12,6.5,1.55);
    const pivot = game.platforms[a.capId];
    updates.push((p,t)=>{
      target.visible = !boss.isDefeated && boss.attackStage!=='weak';
      target.position.x = boss.isEnraged ? 16.3 : 11.7;
      target.position.y = pivot.y-y+1.25+.16*Math.sin(t*6);
    });
  }
  if (a.layout==='snow') {
    for (const r of game.world.course.ropes.filter(r=>r.inArena)) star(r.end-left-.45,r.y-y+.9,1.1);
    for (const run of a.runs) {
      const x=run.x-left, h=run.start-y;
      for (const [dx,r] of [[0,1.25],[1,.75],[-1,.66]]) dot(group,x+30+dx,h-3,r,0xf6fcff,1,.75);
    }
    const ball = image('snow-expedition-ball',0,0,3);
    const flakes = Array.from({length:9},()=>image('collectible-snowflake',0,0,.7));
    updates.push(()=>{
      const run = a.runs[Number(boss.isEnraged)];
      const rolling = boss.attackStage==='attack';
      const time = rolling ? boss.attackTime : 0;
      const pos = snowBall(run,time);
      ball.visible = !boss.isDefeated && !boss.isDormant && (boss.isWarning || (rolling && !pos.broken));
      ball.position.set(pos.x-left,pos.y-y,.95);
      ball.scale.setScalar(2*pos.radius);
      ball.rotation.z = game.isReducedMotion ? 0 : -time*6;
      flakes.forEach((f,i)=>{
        const age = time-3.18;
        f.visible = pos.broken && age<.8 && !game.isReducedMotion;
        f.position.set(pos.x-left+(i-4)*age,pos.y-y+(7+i%3)*age-12*age*age,1.1);
      });
    });
  }
  if (a.layout==='sky') {
    const leaves = Array.from({length:6},()=>image('mini-gem-leaf',0,0,.95));
    const land = star(20,4.3);
    updates.push((p,t)=>{
      const dir = boss.isEnraged ? -1 : 1;
      land.position.x = 12+dir*8;
      land.visible = !boss.isDefeated && boss.attackStage!=='weak';
      leaves.forEach((leaf,i)=>{
        leaf.visible = land.visible;
        leaf.position.set(12+dir*((t*5+i*2.6)%15.6-7.8),9.15+Math.sin(t*3+i)*.45,.5);
        leaf.rotation.z = dir*-.72;
        leaf.scale.x = dir*.95;
      });
    });
  }
  if (a.layout==='castle') {
    for (const side of [-1,1]) {
      const x = 12+side*7.5;
      stroke(group,[[x,14],[x,12],[x,10]],.075,0xb96e22,-1);
      const bell = image('clock-golden-bell',x,9.7,3.2,3.2,.6);
      const glow = dot(group,x,9.7,2.25,0xffcc36,.53,-.4);
      const mark = star(x+side*1.5,8.5);
      updates.push((p,t)=>{
        const first = boss.isEnraged ? 1 : -1;
        mark.visible = boss.progress===2 || (side===first && boss.progress===1);
        glow.visible = !boss.isDefeated && !mark.visible && (side===first || boss.progress===1);
        glow.scale.setScalar(2.17+.18*Math.sin(t*7));
        bell.rotation.z = glow.visible ? .18*Math.sin(t*6) : 0;
      });
    }
    for (let i=0;i<3;i++) tile(group,'glass',8,3,-2.2,-1,4+i*8);
  }
}
