import { overlapsDepth } from '../../shared/courses/depth-layout.js';
import { arcTo, catchVine, enterRiver, swing, swim, tickBells, windSpeed } from './course-actions.js';

// 绳面、琴键的碰撞和画面共用同一条曲线和同一个游戏时钟。
export function ropeHeight(rope, x) {
  const t = Math.max(0, Math.min(1, (x - rope.x) / (rope.end - rope.x)));
  const bend = rope.loadX == null ? 0 : .35 / (1 + ((x - rope.loadX) / 2) ** 2);
  return rope.y - 4 * (rope.sag + bend) * t * (1 - t);
}

export function keyLit(p, time) {
  if (p.inArena) return !!p.lit;
  return Math.floor(time / .64) % 4 === p.beat;
}

function nearLight(course, p) {
  return course.lights.find(light => !light.off && p.usedLight !== light && overlapsDepth(p, light) && Math.hypot(p.x - light.x, p.y + .9 - light.y) <= 2.55);
}
function nearWall(course, p) {
  return course.walls.find(w => overlapsDepth(p, w) && Math.abs(p.x - w.x) < 1.6 && p.y >= w.y - .2 && p.y < w.top - 1);
}

export function motionHint(course, p, elapsed) {
  if (p.arc?.isReturn) return '回到起跳的地方，再来一次！';
  if (p.retryDirection != null) {
    if (p.stream) return p.retryDirection > 0 ? '松开再按右，钻进金沙！' : '向右钻沙，跳起来出水！';
    if (p.ground?.spring) return p.ground.spring.side > 0 ? '跳起来，踩右边的斑点！' : '跳起来，踩左边的斑点！';
    if (p.ground?.slope) return p.retryDirection > 0 ? '松开再按右，滑下雪坡！' : '向右滑下雪坡！';
    if (p.retryDirection) return '松开方向键，再按一次！';
  }
  if (p.vine) return p.angle > .1 ? '再跳一下，落到对岸！' : '抓住啦，等藤向前荡高';
  if (p.stream) return '水会送你回沙坡，也可以跳出水面';
  if (course.id === 'cave' && nearLight(course, p)) return '现在按跳跃，借光飞起来！';
  if (p.sand && course.lights.some(l => l.x > p.x && l.x - p.x < 18)) return '等滑出沙坡，碰到亮星再跳！';
  if (p.sand) return '按跳跃，从金沙里飞出来！';
  if (p.boardGlide && !p.glideRope) return '放平雪板，向前滑翔';
  if (p.boardGlide) return p.x < p.glideRope.x ? '按住跳跃，滑向彩旗绳' : '松开跳跃，落上彩旗绳';
  if (course.id === 'snow' && course.ropes.some(r => Math.abs(r.launchX - p.x) < 6))
    return '到坡尖跳起来，按住跳跃飞过冰沟';
  const spring = course.springs?.find(s => Math.abs(s.x-p.x) < 12 && p.y >= s.y-5 && p.y < s.y+7);
  if (spring) return ['踩左边的斑点，向左弹！','踩伞心，往上弹！','踩右边的斑点，向右弹！'][spring.spring.side+1];
  if (course.bells?.some(b => b.openedAt === null && Math.abs(p.x - b.x) < 13)) return '踩鼓弹起来，顶响金钟';
  if (course.vines?.some(v => v.x > p.x && v.x - p.x < 21)) return course.blurb;
  if (p.rope?.tutorial) return '滑过彩旗，绳尾会把你弹起来！';
  if (p.rope) return p.rope.leadsToRoof ? '快到绳尾时，跳上屋顶' : '快到绳尾时，跳到下一条绳上';
  if (p.gliding && course.winds.some(w => w.cross && Math.abs(w.x-p.x) <= w.width/2)) return '随风向右飞，到云朵上方松开';
  if (p.gliding) return course.winds.some(w => Math.abs(w.x-p.x) <= w.width/2 && p.y < w.top-1)
    ? '按住跳跃，跟着风往上飞' : '飞到岛上方，松开跳跃';
  if (course.id === 'cave' && nearWall(course, p)) return '贴着水晶，再按跳跃往上爬';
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
  if (p.rope) p.rope.loadX = null;
  Object.assign(p, { arc: null, struckDrum: null, vine: null, released: null, swingSpeed: 0, sand: null, stream: null,
    retryDirection: null, sandSpeed: 0, glideRope: null, boardGlide: false, bounceSpeed: 0, rope: null, gliding: false, usedLight: null, flight: null, momentum: 0, trail: null });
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
    const accel = input.direction < 0 ? -25 : p.ground.slope > 0 ? -2 : 7;
    p.vx = Math.min(11, Math.max(input.direction > 0 ? 6 : -6, previousVx + accel * dt));
    p.momentum = Math.max(0, p.vx);
  } else if (p.ground?.isRunout && previousVx > 6 && input.direction >= 0) {
    p.vx = p.momentum = Math.max(6, previousVx - 1.2 * dt);
  } else if (input.direction < 0 || p.isGrounded) p.momentum = 0;
  p.boardGlide = false;
  if (p.rope) {
    const rope = p.rope;
    if (input.drop || input.direction < 0) {
      rope.loadX = null;
      p.rope = null;
      p.momentum = 0;
      p.dropTime = .25;
      p.vy = -2;
      return false;
    }
    p.vx = p.momentum = 10.5;
    if (input.jump || p.x + p.vx * dt >= rope.end) {
      rope.loadX = null;
      p.rope = null;
      return launch(p, 12.6);
    }
    rope.loadX = p.x + p.vx * dt;
    p.vy = (ropeHeight(rope, p.x + p.vx * dt) - p.y) / dt;
  } else if (p.momentum > 6) {
    // 雪沿的上升气流托住放平的雪板。松键恢复重力，第二次起跳会失去坡速。
    const lip = input.course.ropes.find(r => p.x > r.launchX - 6 && p.x < r.x + 5);
    if ((lip || p.glideRope) && p.isAirJumpUsed) {
      p.momentum = 0;
      p.glideRope = null;
      return false;
    }
    if (lip && input.held && p.vy < 0 && p.momentum >= 7.3) {
      p.glideRope = lip;
      p.boardGlide = true;
      p.vx = p.momentum = 12;
      p.vy = Math.max(-1.25, p.vy);
      return false;
    }
    p.momentum -= dt * 1.1;
    p.vx = p.momentum;
    if (!p.glideRope && input.held && p.vy < 0 && p.momentum > 8) {
      p.boardGlide = true;
      p.vy = Math.max(-3.4, p.vy);
      p.momentum -= dt * 1.8;
    }
  }
  return false;
}

function glide(p, course, input, dt) {
  const isOpen = p.gliding;
  p.gliding = !p.isGrounded && input.held && !input.jump && (p.gliding || p.vy <= 0);
  if (!p.gliding) return;
  p.vz = (input.depth || 0) * 4.5;
  if (!isOpen) p.openedAt = input.elapsed;
  const wind = course.winds.find(w => overlapsDepth(p, w) && Math.abs(p.x - w.x) <= w.width / 2 && p.y >= w.y && p.y < w.top);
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
  if (wind) {
    // 在高风柱内可一直按右，接近崖口后才随风移出。
    if (wind.cross) {
      p.vx = 9;
      p.vy = Math.max(-.6, p.vy);
      return;
    }
    if (wind.width > 10 && p.y < wind.top - 1) p.vx *= .64;
    p.vy = Math.min(windSpeed(wind, input.elapsed), Math.max(0, p.vy) + 48 * dt);
  }
  else p.vy = Math.max(-2.1, p.vy);
}

// 普通行走和二段跳已经算好，本世界只接管额外的借力。
export function applyMotion(p, input, dt, previousVx, gravity) {
  const { course } = input;
  // 受击仍扣血，但不能让上一次按住的方向重新生效。
  if (p.stream) return swim(p, input, dt);
  if (p.retryDirection != null && !input.jump && !input.drop) {
    const direction = Math.sign(input.direction);
    if (!direction || direction === p.retryDirection) {
      p.retryDirection = direction;
      p.vx = 0;
      return false;
    }
  }
  p.retryDirection = null;
  if (p.isGrounded || p.knockTime > 0) resetMotion(p);
  if (p.knockTime > 0) return false;
  if (p.arc) {
    const arc = p.arc;
    if (input.direction !== arc.heldDirection) arc.heldDirection = null;
    const reversing = input.direction * arc.vx < 0 && !arc.heldDirection;
    if (!arc.isReturn && (input.jump || input.drop || reversing)) p.arc = null;
    else {
      p.vx = arc.vx;
      if (arc.isReturn) p.buffer = 0;
      if ((arc.remaining -= dt) <= 0 && !arc.isReturn) p.arc = null;
      return false;
    }
  }
  if (p.vine) return swing(p, input, dt);
  if (p.swingSpeed || p.bounceSpeed) {
    const speed = p.swingSpeed || p.bounceSpeed;
    p.vx = speed + input.direction * 3;
    p.swingSpeed *= .99;
    p.bounceSpeed *= .97;
    if (Math.abs(speed) < 3 || input.direction * speed < 0) p.swingSpeed = p.bounceSpeed = 0;
  }
  if (course.id === 'cave') {
    if (p.sand) return swim(p, input, dt);
    if (p.sandSpeed && !input.jump && !p.flight) p.vx = p.sandSpeed + input.direction * 2;
    else p.sandSpeed = 0;
    return lightJump(p, course, input, dt, gravity);
  }
  if (course.id === 'snow') return ride(p, input, dt, previousVx);
  if (course.id === 'sky') glide(p, course, input, dt);
  return false;
}

export function landMotion(p, input, previousX, previousY, previousGround, dt) {
  const { course, elapsed } = input;
  if (p.arc?.isReturn) {
    if (p.isGrounded) {
      resetMotion(p);
      p.vx = 0;
      if (course.id !== 'castle') p.retryDirection = Math.sign(input.direction);
    }
    return false;
  }
  if (p.retryDirection != null) return false;
  if (!p.isGrounded && !p.vine && !p.rope && p.vy < 0) {
    const basin = course.basins?.find(b => p.x >= b.left - .2 && p.x <= b.right + .2 &&
      previousY >= b.bottom && p.y <= b.bottom);
    const wind = course.returns?.find(w => Math.abs(p.x-w.x) <= w.width/2 && previousY >= w.y && p.y <= w.y);
    if (basin || wind) {
      resetMotion(p);
      p.protection = Math.max(p.protection, 1.6);
      p.knockTime = 0;
      // 掠过松树或云台下方不算到过中途，仍从前半段重试。
      const { retry: target, fallback } = basin ?? wind;
      const retry = fallback && p.safe.x < target.x ? fallback : target;
      const isDrumBase = retry.surface === 'keyboard';
      const x = isDrumBase && p.safe === retry ? p.safeX : retry.x;
      // 最后一帧穿过台面，避免浮点误差让人多滑一帧。
      arcTo(p, x, retry.y - .001, wind ? 1 : 1.35, dt, true);
      return true;
    }
  }
  if (course.vines && !p.isGrounded) catchVine(p, input);
  if (course.rivers && (!p.isGrounded || p.ground.surface === 'sand')) enterRiver(p, input, previousY);
  if (course.bells && tickBells(course.bells, elapsed, p)) p.chimeAt = elapsed;
  if (p.rope?.flags) {
    const rope = p.rope;
    for (let i = 1; i < 16; i++) {
      const x = rope.x + (rope.end - rope.x) * i / 16;
      if (rope.tutorial && i % 4) continue;
      if (previousX <= x && x <= p.x && !rope.flags[i]) rope.flags[i] = { at: elapsed, y: ropeHeight(rope, x) };
    }
  }
  if (course.id === 'snow' && !p.rope && !p.isGrounded && p.vy <= 0 && !p.dropTime && !p.knockTime && input.direction >= 0) {
    const rope = course.ropes.find(r => overlapsDepth(p, r) && p.x >= r.x && p.x <= r.end
      && previousY >= ropeHeight(r, previousX) - .04 && p.y <= ropeHeight(r, p.x) + .04);
    if (rope) {
      p.boardGlide = false;
      p.glideRope = null;
      p.rope = rope;
      rope.loadX = p.x;
      p.y = ropeHeight(rope, p.x);
      p.vy = p.buffer = 0;
      p.facing = 1;
      p.isAirJumpUsed = false;
    }
  }
  if (p.flight || p.rope || p.sandSpeed || p.boardGlide) {
    p.trail ??= [];
    const last = p.trail[0];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > .21) {
      p.trail.unshift({ x: p.x, y: p.y, z: p.z || 0 });
      if (p.trail.length > 12) p.trail.pop();
    }
  } else p.trail?.pop();
  const ground = p.ground;
  if (!ground) return false;
  // 琴键亮起时，已经站在键面也能被托起。
  if (previousGround === ground && !(ground.inArena && ground.lit)) return false;
  resetMotion(p);
  if (ground.surface === 'cap' || ground.surface === 'drum') {
    ground.pressedAt = elapsed;
    if (ground.surface === 'drum') p.struckDrum = ground;
    if (ground.isFlexible) {
      const offset = Math.max(-1, Math.min(1, 2 * (p.x - ground.x) / ground.width));
      ground.lean = offset;
      p.bounceSpeed = Math.abs(offset) < .3 ? 0 : offset * 9;
      if (p.bounceSpeed) p.vx = p.bounceSpeed;
      if (ground.spring) {
        const { side, x, y } = ground.spring;
        const aim = Math.abs(offset) <= .3 ? 0 : Math.sign(offset);
        if (aim === side) {
          arcTo(p, x, y, 1.35, dt);
          // 从右菇折返时，沿用上一跳的方向键不会马上抵消这次左弹。
          p.arc.heldDirection = input.direction;
          p.bounceSpeed = 0;
          return launch(p, p.vy);
        }
        // 踩偏时保留左右弹力，低弹一轮便能在同一朵上调整。
        return launch(p, 12.25);
      }
    }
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
