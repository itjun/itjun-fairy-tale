import * as THREE from 'three';
import { THROW_RELEASE } from './course-play.js';

// 手持和飞行都按原图比例等比缩放，保留两臂的夹角。
export const BOOMERANG_WIDTH = 3.2;
export const BOOMERANG_HEIGHT = BOOMERANG_WIDTH * 897 / 1753;

// 用姐姐原画上的像素坐标划出关节。各部分共用原图，围绕肩、胯转动。
const SIZE = 1254;
const HIP = [640, 980];
const SHOULDER = [704, 534];
const { smoothstep, lerp } = THREE.MathUtils;

export function sisterThrowView(game) {
  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);
  game.scene.add(root);
  const material = game.characterMaterials.sister.standing;
  function part(parent, pivot, outline, depth) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, -y)));
    const geometry = new THREE.ShapeGeometry(shape);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / SIZE, 1 + uv.getY(i) / SIZE);
    geometry.translate(-pivot[0], pivot[1], 0);
    game.resources.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(pivot[0] - HIP[0], HIP[1] - pivot[1], depth);
    parent.add(mesh);
    return mesh;
  }
  const head = part(torso, [640, 482], [[140,0],[1130,0],[1130,500],[720,500],[700,490],[580,490],[555,505],[140,505]], 3);
  part(torso, HIP, [[575,478],[706,478],[732,575],[920,996],[375,996],[542,585]], 1);
  const arm = part(torso, SHOULDER, [[683,522],[708,502],[980,750],[940,812],[875,797],[731,575]], 2);
  const otherArm = part(torso, [572, 534], [[596,527],[571,505],[302,755],[348,806],[401,799],[542,585]], 0);
  const backLeg = part(root, [566, 987], [[410,996],[620,996],[620,1254],[410,1254]], -1);
  const frontLeg = part(root, [715, 987], [[655,996],[870,996],[870,1254],[655,1254]], -1);
  const held = new THREE.Mesh(game.planeGeometry, game.skillEffects.materials.sisterBoomerang);
  arm.add(held);

  return function update(mesh, player, size) {
    // 彩虹三发共用中间这一把的动作。连发时，下一次投掷优先于接回上一把。
    const shot = game.waves.find(w => w.kind === 'boomerang' && !w.slope && w.age < .37);
    const incoming = game.waves.find(w => w.isReturning && !w.slope && w.remaining > 0 && w.remaining < w.speed * .14);
    const sinceCatch = game.elapsed - (player.caughtAt ?? -1);
    root.visible = !!shot || !!incoming || sinceCatch < .14;
    mesh.visible = !root.visible;
    if (!root.visible) return;

    const direction = shot?.direction ?? incoming?.direction ?? player.catchDirection;
    const scale = size / SIZE;
    const motion = game.isReducedMotion ? .35 : 1;
    root.scale.set(direction * scale, scale, .01);
    material.opacity = mesh.material.opacity;
    held.visible = !!shot?.isWindingUp;
    let lean, stride, swing, balance;
    arm.position.x = SHOULDER[0] - HIP[0];
    if (shot) {
      const t = game.isReducedMotion ? (held.visible ? .08 : THROW_RELEASE) : shot.age;
      const draw = smoothstep(t, 0, .07);
      const cast = smoothstep(t, .075, THROW_RELEASE);
      const settle = 1 - smoothstep(t, .21, .37);
      lean = lerp(.28 * draw, -.3, cast) * settle;
      stride = (.22 * draw + .31 * cast) * settle;
      // 从身后经肩上挥到身前，再放下手。
      swing = lerp(4.08 - .75 * draw, 1.02, cast) * settle;
      arm.position.x -= 115 * (1 - cast);
      balance = lerp(1.95 * draw, -.86, cast) * settle;
      if (held.visible) {
        // 握点沿回旋镖右臂移到弯处。离手时与飞行贴图等大、同向。
        held.rotation.z = -swing - lean * motion;
        held.scale.set(BOOMERANG_WIDTH / scale, BOOMERANG_HEIGHT / scale, 1);
        const grip = lerp(480, -70, cast);
        const lift = lerp(-64, 200, cast);
        // 甩出前从脸后掠过，出手时仍在裙子前面。
        held.position.set(202, -210, cast < .84 ? -7 : 0);
        held.position.x += Math.sin(held.rotation.z) * lift - Math.cos(held.rotation.z) * grip;
        held.position.y -= Math.cos(held.rotation.z) * lift + Math.sin(held.rotation.z) * grip;
      }
    } else {
      const reach = incoming ? 1 - smoothstep(incoming.remaining / incoming.speed, .02, .14)
        : 1 - smoothstep(sinceCatch, 0, .14);
      lean = -.13 * reach;
      stride = .2 * reach;
      swing = .8 * reach;
      balance = -.42 * reach;
    }
    const drop = 250 * (1 - Math.cos(stride * motion));
    root.position.set(player.x + (HIP[0] - SIZE / 2) * scale * direction, player.y + (SIZE * .99 - HIP[1] - drop) * scale, mesh.position.z);
    torso.rotation.z = lean * motion;
    head.rotation.z = -lean * .45 * motion;
    frontLeg.rotation.z = stride * motion;
    backLeg.rotation.z = -stride * motion;
    arm.rotation.z = swing;
    otherArm.rotation.z = balance;
  };
}
