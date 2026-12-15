// 绳面、琴键的碰撞和画面共用同一条曲线和同一个游戏时钟。
export function ropeHeight(rope, x) {
  const t = Math.max(0, Math.min(1, (x - rope.x) / (rope.end - rope.x)));
  return rope.y - 4 * rope.sag * t * (1 - t);
}

export function keyLit(p, time) {
  if (p.inArena) return !!p.lit;
  return Math.floor(time / .64) % 4 === p.beat;
}

function nearLight(course, p) {
  return course.lights.find(light => !light.off && p.usedLight !== light && Math.hypot(p.x - light.x, p.y + .9 - light.y) <= 2.55);
}
function nearWall(course, p) {
  return course.walls.find(w => Math.abs(p.x - w.x) < 1.6 && p.y >= w.y - .2 && p.y < w.top - 1);
}

export function motionHint(course, p, elapsed) {
  if (p.rope) return p.rope.leadsToRoof ? '快到绳尾时，跳上屋顶' : '快到绳尾时，跳到下一条绳上';
  if (p.gliding) return '松开跳跃，落到小岛上';
  if (course.id === 'cave' && nearWall(course, p)) return '贴着水晶，再按跳跃往上爬';
  if (course.id === 'cave' && nearLight(course, p)) return '现在按跳跃，借光飞起来！';
  if (course.id === 'snow' && p.ground?.slope) return '顺坡加速，反方向可以刹车';
  const nearby = field => field.some(item => item.x >= p.x - 2 && item.x < p.x + 11);
  if (nearby(course.lights) || nearby(course.winds) || nearby(course.ropes)) return course.blurb;
  return elapsed < 7 ? course.blurb : '';
}

function launch(p, vy) {
  Object.assign(p, { vy, isGrounded: false, ground: null, coyote: 0, buffer: 0, isAirJumpUsed: false });
  return true;
}

export function resetMotion(p) {
  Object.assign(p, { rope: null, gliding: false, usedLight: null, flight: null, momentum: 0, trail: null });
}

function lightJump(p, course, input, dt, gravity) {
  if (input.jump && !p.isGrounded) {
    const light = nearLight(course, p);
    if (light) {
      // 按早按晚都能接上。用实际起跳点解抛物线，让下一颗星落在下降段。
      const duration = .83;
      p.usedLight = light;
      p.vx = (light.nextX - p.x) / duration;
      p.flight = { vx: p.vx, remaining: duration };
      p.facing = Math.sign(p.vx) || p.facing;
      return launch(p, (light.nextY - p.y) / duration + gravity * (duration + dt) / 2);
    }
    if (nearWall(course, p)) {
      p.flight = null;
      return launch(p, 13.3);
    }
  }
  if (p.flight && (input.direction * p.flight.vx < 0 || input.jump || (p.flight.remaining -= dt) <= 0)) p.flight = null;
  if (p.flight) p.vx = p.flight.vx;
  else if (nearWall(course, p)) p.vy = Math.max(p.vy, -2.3);
  return false;
}

function ride(p, input, dt, previousVx) {
  if (p.ground?.slope) {
    const accel = input.direction < 0 ? -25 : 7;
    p.vx = Math.min(11, Math.max(-6, previousVx + accel * dt));
    p.momentum = Math.max(0, p.vx);
  } else if (input.direction < 0 || p.isGrounded) p.momentum = 0;
  if (p.rope) {
    const rope = p.rope;
    if (input.drop || input.direction < 0) {
      p.rope = null;
      p.momentum = 0;
      p.dropTime = .25;
      p.vy = -2;
      return false;
    }
    p.vx = p.momentum = 10.5;
    if (input.jump || p.x + p.vx * dt >= rope.end) {
      p.rope = null;
      return launch(p, 12.6);
    }
    p.vy = (ropeHeight(rope, p.x + p.vx * dt) - p.y) / dt;
  } else if (p.momentum > 6) {
    p.momentum -= dt * 1.1;
    p.vx = p.momentum;
  }
  return false;
}

function glide(p, course, input, dt) {
  p.gliding = !p.isGrounded && input.held && !input.jump && (p.gliding || p.vy <= 0);
  if (!p.gliding) return;
  const wind = course.winds.find(w => Math.abs(p.x - w.x) <= w.width / 2 && p.y >= w.y && p.y < w.top);
  p.fallPeak = p.y;
  p.vx = input.direction * (wind ? 5.2 : 7.6);
  if (course.gust && p.y>course.winds.at(-1).y+7.5) {
    const direction = course.gust;
    const target = course.winds.find(w => w.side===direction);
    if (direction*(target.x-p.x)>0) {
      p.vx = direction*8.7;
      p.vy = Math.max(p.vy,-.55);
      return;
    }
  }
  if (wind) p.vy = Math.min(7.2, Math.max(0, p.vy) + 48 * dt);
  else p.vy = Math.max(-2.1, p.vy);
}

// 普通行走和二段跳已经算好，本世界只接管额外的借力。
export function applyMotion(p, input, dt, previousVx, gravity) {
  const { course } = input;
  if (p.isGrounded || p.knockTime > 0) resetMotion(p);
  if (p.knockTime > 0) return false;
  if (course.id === 'cave') return lightJump(p, course, input, dt, gravity);
  if (course.id === 'snow') return ride(p, input, dt, previousVx);
  if (course.id === 'sky') glide(p, course, input, dt);
  return false;
}

export function landMotion(p, input, previousX, previousY, previousGround) {
  const { course, elapsed } = input;
  if (course.id === 'snow' && !p.rope && !p.isGrounded && p.vy <= 0 && !p.dropTime && !p.knockTime && input.direction >= 0) {
    const rope = course.ropes.find(r => p.x >= r.x && p.x <= r.end
      && previousY >= ropeHeight(r, previousX) - .04 && p.y <= ropeHeight(r, p.x) + .04);
    if (rope) {
      p.rope = rope;
      p.y = ropeHeight(rope, p.x);
      p.vy = p.buffer = 0;
      p.facing = 1;
      p.isAirJumpUsed = false;
    }
  }
  if (p.flight || p.rope || p.gliding) {
    p.trail ??= [];
    const last = p.trail[0];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > .21) {
      p.trail.unshift({ x: p.x, y: p.y });
      if (p.trail.length > 12) p.trail.pop();
    }
  } else p.trail?.pop();
  const ground = p.ground;
  if (!ground) return false;
  resetMotion(p);
  // 琴键亮起时，已经站在键面也能被托起。
  if (previousGround === ground && !(ground.inArena && ground.lit)) return false;
  if (ground.surface === 'cap' || ground.surface === 'drum') {
    ground.pressedAt = elapsed;
    if (ground.pivot) p.bouncedOn = ground.id;
    if (ground.soft) return launch(p,input.held ? 17.5 : 11.4);
    if (ground.inArena && ground.surface==='drum') return launch(p,ground.drumSide ? 15.7 : 11);
    return launch(p, input.held ? 17.5 : 13.8);
  }
  if (ground.surface === 'key' && keyLit(ground, elapsed)) {
    ground.pressedAt = elapsed;
    return launch(p, 14.5);
  }
  return false;
}
