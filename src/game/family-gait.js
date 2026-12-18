import { rad } from './family-motion.js';

// 单位沿用 627 的原画坐标。一轮走两步，每只脚着地半轮，鞋底相对地面不往前滑。
const reach = 82;
export function movementFrame(p, size, course, isReducedMotion) {
  if (p.grip || p.rope || p.vine || p.flight || p.gliding || p.sand || p.stream || p.knockTime || course === 'snow') return null;
  if (p.isGrounded) {
    if (Math.hypot(p.vx, p.vz || 0) < .05 || !p.walkDistance) return null;
    const frame = isReducedMotion ? 1 : Math.floor(p.walkDistance * 627 / (size * 4 * reach) * 8) % 8;
    const along = Math.abs(p.vz || 0) > Math.abs(p.vx) + 0.15;
    const direction = along ? 0 : Math.sign(p.vx);
    return { direction, frame, slope: p.ground?.slope || 0, rear: along && p.vz > 0, front: along && p.vz < 0 };
  }
  // 空中以水平运动决定是否斜跳。到达顶点时保持收腿，下降后才伸脚。
  const direction = Math.abs(p.vx) > .1 ? Math.sign(p.vx) : 0;
  const frame = p.vy < 0 ? 'down' : 'up';
  return { direction, frame, slope: 0 };
}

export function gaitPose({ direction, frame, slope }, facing) {
  const side = direction * facing;
  if (frame === 'up') {
    return side
      ? { lean: 5, arms: [151, -15], feet: [[-93, 36], [74, 49]], hair: .22 }
      : { lean: 0, arms: [188, -7], feet: [[-52, 35], [52, 35]], hair: -.08 };
  }
  if (frame === 'down') {
    return side
      ? { lean: -3, arms: [194, 16], feet: [[-79, 31], [91, 4]], hair: .28 }
      : { lean: 0, arms: [166, 14], feet: [[-61, 0], [61, 0]], hair: .08 };
  }
  const phase = frame / 8;
  const swing = Math.cos(phase * Math.PI * 2) * side;
  const feet = [.5, 0].map(offset => {
    const t = (phase + offset) % 1;
    const x = (Math.abs(4 * t - 2) - 1) * reach * side;
    const lift = t <= .5 ? 0 : 46 * Math.sin((t - .5) * 2 * Math.PI);
    const ankle = x - lift * .55 * side;
    return [ankle, lift + ankle * slope * facing];
  });
  return { lean: 4, arms: [142 - swing * 24, 64 + swing * 51], feet, hair: .08 + swing * .07 };
}

// 身体绕胯前倾，肩带肘、肘带手。投掷时只换腿，沿用出手时的肩膀和握点。
export function swingArms(pose, gait) {
  const { r } = pose;
  const [left, right, y] = r.shoulder;
  const angle = rad(gait.lean);
  const shoulder = x => [
    r.cx + (x - r.cx) * Math.cos(angle) - (y - r.hip) * Math.sin(angle),
    r.hip + 7 + (x - r.cx) * Math.sin(angle) + (y - r.hip) * Math.cos(angle),
  ];
  pose.angle = angle;
  pose.other = shoulder(left);
  pose.shoulder = shoulder(right);
  pose.free = gait.arms[0];
  const joint = (from, degrees, length) => [
    from[0] + Math.cos(rad(degrees)) * length * r.reach,
    from[1] + Math.sin(rad(degrees)) * length * r.reach,
  ];
  pose.elbow = joint(pose.shoulder, gait.arms[1] + 14, .27);
  pose.hand = joint(pose.elbow, gait.arms[1] - 17, .3);
  pose.wrist = pose.hand.map((v, i) => v + (pose.elbow[i] - v) * .18);
}

export function drawSteps(c, art, r, gait, index) {
  c.save();
  c.strokeStyle = '#242224';
  c.lineWidth = index === 0 ? 19 : 16;
  c.lineJoin = 'round';
  // 两脚都朝行进方向，保留原画的鞋形和笔触。
  const ankleX = [344, 357, 369, 369][index];
  const ankleY = [597, 601, 601, 601][index];
  for (const [i, [offset, lift]] of gait.feet.entries()) {
    const hip = r.cx + (i ? 9 : -9), x = r.cx + offset, y = ankleY - lift;
    const bend = Math.max(0, lift) * .78;
    c.beginPath();
    c.moveTo(hip, r.hip);
    c.lineTo((hip + x) / 2 + bend, (r.hip + y) / 2 - bend * .24);
    c.lineTo(x, y);
    c.stroke();
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(-22, -10, 108, 42);
    c.clip();
    c.drawImage(art, -ankleX, -ankleY, 627, 627);
    c.restore();
  }
  c.restore();
}
