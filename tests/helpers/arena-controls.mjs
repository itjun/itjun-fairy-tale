// 只发按键。朝向用短按调整，不动角色坐标、伤害、首领进度或计时。
export function playArena(g) {
  const p = g.players[0], [a] = g.world.bossArenas;
  const b = g.world.enemies[a.bossId-1];
  const x = p.x-a.left, h = p.y-a.y;
  const weak = b.attackStage==='weak', second = b.isEnraged;
  const move = (target, face=0) => {
    const dir = Math.abs(target-x)>.22 ? Math.sign(target-x) : face && face!==p.facing ? face : 0;
    if (dir) g.keys.add(dir>0?'KeyD':'KeyA');
  };
  const jump = () => { g.jumps[0]=true; };
  const rise = () => { if (p.isGrounded || (!p.isAirJumpUsed && p.vy<=1)) jump(); };
  for (const key of ['KeyD','KeyA','Space','KeyS','KeyW','ArrowUp','ArrowDown']) g.keys.delete(key);
  if (b.isDefeated) { g.keys.add('KeyD'); return; }
  switch (a.layout) {
    case 'forest':
      if (p.vine) { if (p.angle > .45) jump(); break; }
      if (p.arc) break;
      if (b.warningY-a.y>3 && h>4) move(2.9,1);
      else move(b.warningY-a.y>3 || h>4 ? 14 : 2.9,1);
      if (!(b.warningY-a.y>3) && h<5.3 && p.isGrounded) jump();
      break;
    case 'cave': {
      if (weak) { move(12,-1); if (h<4) rise(); break; }
      const light = g.world.course.lights.find(l=>l.reversed===second);
      if (p.flight) {
        if (p.flight.remaining<.1 && p.usedLight===light) jump();
      } else {
        move(second?17:7);
        if (p.isGrounded && b.attackTime>1.72 && b.isWarning) jump();
        if (b.attackTime>1.5 && !p.isGrounded && Math.hypot(p.x-light.x,h-2.4)<2.1 && !p.usedLight) jump();
      }
      break;
    }
    case 'mushroom':
      move(second ? 16 : 12,second?-1:1);
      if (!weak && h<5.3) { g.keys.add('Space'); rise(); }
      break;
    case 'snow': {
      const run = a.runs[Number(second)], roof = g.platforms[run.roofId];
      move(roof.x-a.left-2.5,1);
      if (p.isGrounded && p.x<roof.x && p.y<roof.y && p.x>run.x+19) rise();
      if (p.ground?.slope && p.x>run.x+1) jump();
      if (p.rope && p.rope.end-p.x<1) jump();
      break;
    }
    case 'sky': {
      const dir = second?-1:1;
      const goal = 12+8*dir, start = 12-8*dir;
      if (weak) move(goal,-dir);
      else if (b.progress) { if ((goal-x)*dir>1) g.keys.add('Space'); move(goal,-dir); }
      else {
        move(start,dir);
        if (Math.abs(x-start)<2) {
          if (p.isGrounded) jump();
          g.keys.add('Space');
        }
      }
      break;
    }
    case 'castle': {
      const side = (second ? 1:-1)*(b.progress ? -1:1);
      if (weak) { move(8.4,1); if (h<3.7) rise(); }
      else { move(12+7.5*side); if (p.isGrounded) jump(); }
      break;
    }
  }
  if ((p.z || 0) > 1) g.keys.add('KeyS');
  else if ((p.z || 0) < -1) g.keys.add('KeyW');
}
