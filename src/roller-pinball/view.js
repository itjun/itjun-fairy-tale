// Three.js 4:3 正交高清彩笔弹珠舞台渲染器
// 像素比最高 3、mipmap 与各向异性过滤、帧间位置插值、彩笔弹簧板＋角色动画、粒子合批、瞄准虚线与飘字。
// 机关贴图：横移/竖移砖、锁与钥匙、护盾与开关、彩冰、再生、弹簧、传送带、翻转砖在砖块图集里；
// 磁铁井与风车挡板在 mechanics.webp 里。

import * as THREE from 'three';
import {
  PADDLE_H,
  PADDLE_Y,
  SHIELD_Y,
} from './engine.js';
import {
  PINBALL_THEMES,
  WALL_LEFT,
  WALL_RIGHT,
  WALL_TOP,
  WORLD_H,
  WORLD_W,
} from './stages.js';

const BASE = './roller-pinball/';
export const QUALITY_KEY = 'garden-roller-pinball-quality';

export function readQuality() {
  try {
    return localStorage.getItem(QUALITY_KEY) === 'standard' ? 'standard' : 'high';
  } catch {
    return 'high';
  }
}

export function writeQuality(q) {
  try {
    localStorage.setItem(QUALITY_KEY, q === 'standard' ? 'standard' : 'high');
  } catch {
    /* 存储不可用时只在本次生效 */
  }
}

const CANVAS_SCALE = 4;
function makeCanvasTex(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width * CANVAS_SCALE));
  c.height = Math.max(1, Math.round(height * CANVAS_SCALE));
  const ctx = c.getContext('2d');
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paint(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function lerp(a, b, alpha) {
  if (!Number.isFinite(a) || Math.abs(b - a) > 28) return b;
  return a + (b - a) * alpha;
}

export async function createPinballView(host) {
  let quality = readQuality();
  const reduceMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, quality === 'high' ? 3 : 1.5);
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label', '滚滚弹珠城彩笔战场');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, WORLD_W, WORLD_H, 0, 0.1, 20);
  camera.position.z = 5;

  const plane = new THREE.PlaneGeometry(1, 1);
  const loader = new THREE.TextureLoader();
  const textures = new Set();
  const materials = new Map();
  const popupMaterials = new Map();
  const meshes = [];

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function own(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    textures.add(tex);
    return tex;
  }

  function material(key, tex, transparent = true, extra = {}) {
    if (transparent) tex.premultiplyAlpha = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent,
      depthWrite: false,
      depthTest: false,
      premultipliedAlpha: Boolean(tex.premultiplyAlpha),
      ...extra,
    });
    materials.set(key, mat);
    return mat;
  }

  const CELL_INSET = 0.004;
  function tileAtlas(prefix, tex, cols, rows) {
    for (let i = 0; i < cols * rows; i++) {
      const tile = own(tex.clone());
      const u = 1 / cols;
      const v = 1 / rows;
      tile.repeat.set(u * (1 - 2 * CELL_INSET), v * (1 - 2 * CELL_INSET));
      tile.offset.set((i % cols) * u + u * CELL_INSET, (rows - 1 - Math.floor(i / cols)) * v + v * CELL_INSET);
      tile.needsUpdate = true;
      material(prefix + i, tile, true);
    }
  }

  // 加载高清图集与 4 张主题背景
  const loadTex = (file) => new Promise((resolve) => {
    loader.load(
      BASE + file,
      (tex) => resolve(own(tex)),
      undefined,
      () => resolve(own(makeCanvasTex(8, 8, (ctx) => { ctx.fillStyle = '#20305a'; ctx.fillRect(0, 0, 8, 8); }))),
    );
  });

  const [charsTex, itemsTex, bossesTex, bricksTex, wellTex, spinnerTex, f1, f2, f3, f4] = await Promise.all([
    loadTex('characters.webp'),
    loadTex('items.webp'),
    loadTex('bosses.webp'),
    loadTex('bricks.webp'),
    loadTex('well.webp'),
    loadTex('spinner.webp'),
    loadTex('field-1.webp'),
    loadTex('field-2.webp'),
    loadTex('field-3.webp'),
    loadTex('field-4.webp'),
  ]);

  tileAtlas('char_', charsTex, 4, 2);
  tileAtlas('item_', itemsTex, 4, 3);
  tileAtlas('boss_', bossesTex, 4, 2);
  tileAtlas('brick_', bricksTex, 6, 5);
  material('well_tex', wellTex);
  material('spinner_tex', spinnerTex);
  material('bg_0', f1, false);
  material('bg_1', f2, false);
  material('bg_2', f3, false);
  material('bg_3', f4, false);

  // 程序化高清彩笔辅助贴图（墙框、弹簧板、瞄准点、橡皮筋护盾、涂鸦弹、火花）
  function buildPaddleTex(mainColor, stripeColor) {
    return own(makeCanvasTex(64, 16, (ctx, w, h) => {
      ctx.fillStyle = mainColor;
      ctx.strokeStyle = '#2b2038';
      ctx.lineWidth = 2.4;
      const r = 6;
      ctx.beginPath();
      ctx.roundRect(2, 2, w - 4, h - 4, r);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = stripeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(10, 5.2);
      ctx.lineTo(w - 10, 5.2);
      ctx.stroke();

      // 两侧彩笔圆帽
      ctx.fillStyle = '#ffe266';
      ctx.beginPath();
      ctx.arc(8, h / 2, 3.3, 0, Math.PI * 2);
      ctx.arc(w - 8, h / 2, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }));
  }

  material('paddle_0', buildPaddleTex('#549be8', '#d6f0ff'));
  material('paddle_1', buildPaddleTex('#e0699c', '#ffd6ea'));
  material('paddle_magnet', buildPaddleTex('#44c2b8', '#d4fffb'));
  material('paddle_stun', buildPaddleTex('#9c88b8', '#e6dcff'));

  material('frame_wall', own(makeCanvasTex(16, 16, (ctx, w, h) => {
    ctx.fillStyle = '#3c5c96';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#73a3e8';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  })), false);

  material('shield_band', own(makeCanvasTex(128, 12, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#ff7aa2');
    grad.addColorStop(0.5, '#ffe266');
    grad.addColorStop(1, '#6fd4ff');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2, h / 2);
    ctx.lineTo(w - 2, h / 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff9ee';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(4, h / 2);
    ctx.lineTo(w - 4, h / 2);
    ctx.stroke();
  })));

  material('aim_dot', own(makeCanvasTex(12, 12, (ctx) => {
    ctx.fillStyle = '#fff3b0';
    ctx.strokeStyle = '#2b2038';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(6, 6, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  })));

  material('enemy_shot', own(makeCanvasTex(20, 20, (ctx) => {
    ctx.fillStyle = '#ff5978';
    ctx.strokeStyle = '#2b2038';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(10, 10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe699';
    ctx.beginPath();
    ctx.arc(7.5, 7.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  })));

  material('reflected_shot', own(makeCanvasTex(20, 20, (ctx) => {
    ctx.fillStyle = '#6be6ff';
    ctx.strokeStyle = '#2b2038';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(10, 10, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7.5, 7.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  })));

  material('spark', own(makeCanvasTex(12, 12, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(6, 6, 4.8, 0, Math.PI * 2);
    ctx.fill();
  })));

  material('warn_ring', own(makeCanvasTex(40, 40, (ctx) => {
    ctx.strokeStyle = '#ffdf5e';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(20, 20, 16, 0, Math.PI * 2);
    ctx.stroke();
  })));

  function getPopupMat(text, color) {
    const key = `${text}|${color}`;
    if (popupMaterials.has(key)) return popupMaterials.get(key);
    if (popupMaterials.size > 32) {
      const oldest = popupMaterials.keys().next().value;
      const oldMat = popupMaterials.get(oldest);
      oldMat.map?.dispose();
      oldMat.dispose();
      popupMaterials.delete(oldest);
    }
    const tex = own(makeCanvasTex(76, 18, (ctx, w, h) => {
      ctx.font = 'bold 11px "ZCOOL KuaiLe", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#2b2038';
      ctx.strokeText(text, w / 2, h / 2);
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, h / 2);
    }));
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      premultipliedAlpha: true,
    });
    popupMaterials.set(key, mat);
    return mat;
  }

  let used = 0;
  function drawMat(mat, x, y, width, height = width, rotation = 0) {
    if (!mat) return null;
    let mesh = meshes[used];
    if (!mesh) {
      mesh = new THREE.Mesh(plane, mat);
      scene.add(mesh);
      meshes.push(mesh);
    } else if (mesh.material !== mat) {
      mesh.material = mat;
    }
    mesh.visible = true;
    mesh.position.set(x, WORLD_H - y, 0);
    mesh.scale.set(width, height, 1);
    mesh.rotation.z = -rotation;
    mesh.renderOrder = used + 1;
    used++;
    return mesh;
  }

  function draw(key, x, y, width, height = width, rotation = 0) {
    return drawMat(materials.get(key), x, y, width, height, rotation);
  }

  // 粒子与瞄准点合批：几十个精灵只占两次绘制
  const MAX_SPARKS = 96;
  const MAX_AIM = 40;
  const dummy = new THREE.Object3D();
  const sparkMesh = new THREE.InstancedMesh(plane, materials.get('spark'), MAX_SPARKS);
  sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 600;
  sparkMesh.count = 0;
  scene.add(sparkMesh);

  const aimMesh = new THREE.InstancedMesh(plane, materials.get('aim_dot'), MAX_AIM);
  aimMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  aimMesh.frustumCulled = false;
  aimMesh.renderOrder = 500;
  aimMesh.count = 0;
  scene.add(aimMesh);

  let lastState = null;
  let lastAlpha = 1;

  function resize() {
    const rect = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    // 暂停/标题页不空转渲染，但窗口变化时要把上一帧重新画一次，避免画面被拉伸
    if (lastState) render(lastState, lastAlpha);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  function render(state, alpha = 1) {
    lastState = state;
    lastAlpha = alpha;
    used = 0;
    const reduceMotion = Boolean(reduceMotionQuery?.matches);
    const shakeMag = reduceMotion ? 0 : (state.shake || 0) * 0.45;
    const sx = shakeMag > 0.1 ? (Math.sin(state.frame * 2.1) * shakeMag) : 0;
    const sy = shakeMag > 0.1 ? (Math.cos(state.frame * 2.7) * shakeMag) : 0;
    camera.position.x = sx;
    camera.position.y = sy;

    // 1. 主题背景
    const themeIdx = Math.max(0, Math.min(3, state.theme || 0));
    draw(`bg_${themeIdx}`, WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H);

    // 2. 彩笔三面围墙框
    draw('frame_wall', WALL_LEFT / 2, WORLD_H / 2, WALL_LEFT, WORLD_H);
    draw('frame_wall', WORLD_W - (WORLD_W - WALL_RIGHT) / 2, WORLD_H / 2, WORLD_W - WALL_RIGHT, WORLD_H);
    draw('frame_wall', WORLD_W / 2, WALL_TOP / 2, WORLD_W, WALL_TOP);

    // 3. 底线橡皮筋护盾
    if (state.bottomShield > 0) {
      const bounceOffset = Math.sin(state.frame * 0.15) * (reduceMotion ? 0 : 0.8);
      draw('shield_band', WORLD_W / 2, SHIELD_Y + bounceOffset, WALL_RIGHT - WALL_LEFT - 4, state.bottomShield >= 2 ? 7 : 4.5);
    }

    // 4. 彩色传送门
    for (const portal of state.portals) {
      const spin = reduceMotion ? 0 : state.frame * 0.06;
      const scaleBoost = portal.pulse > 0 ? 1 + portal.pulse * 0.018 : 1;
      const sz = portal.r * 2.35 * scaleBoost;
      draw('brick_28', portal.a.x, portal.a.y, sz, sz, spin);
      draw('brick_29', portal.b.x, portal.b.y, sz, sz, -spin);
    }

    // 5. 砖块（含滑动砖、锁砖、护盾砖、翻转砖等机关）
    for (const brick of state.bricks) {
      if (brick.hp <= 0) {
        // 正在长回来的再生砖：先画一圈绿色虚线影子，告诉孩子它还会回来
        if (brick.kind === 'regen' && brick.regenTimer > 0) {
          draw('brick_20', brick.x, brick.y, brick.w * 1.12, brick.h * 2.02);
        }
        continue;
      }
      const bx = lerp(brick.prevX ?? brick.x, brick.x, alpha);
      const by = lerp(brick.prevY ?? brick.y, brick.y, alpha);
      const flashScale = brick.hitFlash > 0 ? 1.08 : 1;
      const blink = brick.blink && !reduceMotion ? 1.06 + Math.sin(state.frame * 0.6) * 0.05 : 1;
      draw(`brick_${brick.sprite}`, bx, by, brick.w * 1.12 * flashScale * blink, brick.h * 2.02 * flashScale * blink);
    }

    // 6. 圆形弹珠保险杠
    for (const bumper of state.bumpers) {
      const lit = bumper.flash > 0;
      const scale = lit ? 1.18 : 1;
      draw(lit ? 'item_9' : 'item_8', bumper.x, bumper.y, bumper.r * 2.25 * scale, bumper.r * 2.25 * scale);
    }

    // 7. 磁铁井：吸住弹珠的漩涡
    for (const well of state.wells) {
      const pulse = reduceMotion ? 1 : 1 + Math.sin(state.frame * 0.09) * 0.06;
      draw('well_tex', well.x, well.y, well.r * 2 * pulse, well.r * 2 * pulse, reduceMotion ? 0 : state.frame * 0.03);
    }

    // 8. 旋转风车挡板
    for (const spinner of state.spinners) {
      const angle = lerp(spinner.prevAngle ?? spinner.angle, spinner.angle, alpha);
      const flash = spinner.flash > 0 ? 1.12 : 1;
      draw('spinner_tex', spinner.x, spinner.y, spinner.len * flash, 13 * flash, angle);
    }

    // 9. 巡逻涂鸦小怪
    for (const m of state.patrols) {
      if (!m.alive) continue;
      const mx = lerp(m.prevX, m.x, alpha);
      const my = lerp(m.prevY, m.y, alpha) + (reduceMotion ? 0 : Math.sin(state.frame * 0.16 + m.id) * 1.4);
      draw('item_10', mx, my, m.r * 2.4, m.r * 2.4);
    }

    // 10. 关底 BOSS
    if (state.boss && state.boss.hp > 0) {
      const b = state.boss;
      const bx = lerp(b.prevX, b.x, alpha);
      const by = lerp(b.prevY, b.y, alpha) + (reduceMotion ? 0 : Math.sin(b.phaseAngle) * 2);
      if (b.telegraph > 0) {
        const ringSize = Math.max(b.w, b.h) * (1.2 + Math.sin(state.frame * 0.5) * 0.12);
        draw('warn_ring', bx, by, ringSize, ringSize, state.frame * 0.1);
      }
      const angry = b.telegraph > 0 || b.invuln > 0;
      const bossSprite = b.id + (angry ? 4 : 0);
      const scale = b.invuln > 0 ? 1.08 : 1;
      draw(`boss_${bossSprite}`, bx, by, b.w * 1.25 * scale, b.h * 1.48 * scale);
    }

    // 11. 掉落道具胶囊
    for (const item of state.powerups) {
      const ix = lerp(item.prevX, item.x, alpha);
      const iy = lerp(item.prevY, item.y, alpha);
      draw(`item_${item.sprite}`, ix, iy, item.w * 1.25, item.w * 1.25);
    }

    // 12. 弹簧板与圆球小怪兽托板角色
    for (const p of state.players) {
      if (!p.active) continue;
      const px = lerp(p.prevX, p.x, alpha);
      const py = p.bumpTimer > 0 ? PADDLE_Y - 3 : PADDLE_Y;
      const padKey = p.stunTimer > 0 ? 'paddle_stun' : p.magnetTimer > 0 ? 'paddle_magnet' : `paddle_${p.id}`;
      draw(padKey, px, py, p.w, PADDLE_H);

      // 小怪兽角色站在弹板正下方托着弹簧板
      const charIdx = p.id === 0
        ? (p.poseTimer > 0 || p.bumpTimer > 0 ? 1 : 0)
        : (p.poseTimer > 0 || p.bumpTimer > 0 ? 3 : 2);
      const bob = p.bumpTimer > 0 ? -2.4 : (Math.abs(p.vx) > 0.2 && !reduceMotion ? Math.sin(state.frame * 0.45) * 1.2 : 0);
      draw(`char_${charIdx}`, px, py + 12.5 + bob, 22, 22);
    }

    // 13. 蓝格泡泡炮弹 & BOSS 涂鸦弹
    for (const shot of state.bubbles) {
      const sxp = lerp(shot.prevX, shot.x, alpha);
      const syp = lerp(shot.prevY, shot.y, alpha);
      draw('item_11', sxp, syp, shot.r * 3.1, shot.r * 3.1);
    }
    for (const shot of state.enemyShots) {
      const sxp = lerp(shot.prevX, shot.x, alpha);
      const syp = lerp(shot.prevY, shot.y, alpha);
      draw(shot.reflected ? 'reflected_shot' : 'enemy_shot', sxp, syp, shot.r * 2.5, shot.r * 2.5);
    }

    // 14. 弹珠（笑脸滚滚 / 蓝格轮轮 / 火焰 / 金色合击）
    for (const ball of state.balls) {
      const bx = lerp(ball.prevX, ball.x, alpha);
      const by = lerp(ball.prevY, ball.y, alpha);

      const spriteIdx = ball.goldTimer > 0
        ? 7
        : ball.fireTimer > 0
          ? 6
          : ball.kind === 'blue'
            ? 4
            : 5;
      const size = ball.r * (ball.fireTimer > 0 || ball.goldTimer > 0 ? 2.75 : 2.35);
      draw(`char_${spriteIdx}`, bx, by, size, size, reduceMotion ? 0 : ball.spin);
    }

    // 15. 瞄准虚线（合批）
    let aimCount = 0;
    for (const ball of state.balls) {
      if (ball.heldBy < 0) continue;
      const bx = lerp(ball.prevX, ball.x, alpha);
      const by = lerp(ball.prevY, ball.y, alpha);
      for (let k = 1; k <= 5; k++) {
        if (aimCount >= MAX_AIM) break;
        const dist = k * 8.5;
        const size = 3.8 - k * 0.35;
        dummy.position.set(bx + Math.cos(ball.aimAngle) * dist, WORLD_H - (by + Math.sin(ball.aimAngle) * dist), 0);
        dummy.scale.set(size, size, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        aimMesh.setMatrixAt(aimCount++, dummy.matrix);
      }
    }
    aimMesh.count = aimCount;
    if (aimCount > 0) aimMesh.instanceMatrix.needsUpdate = true;
    aimMesh.visible = aimCount > 0;

    // 16. 彩笔碰撞粒子（合批）
    let sparkCount = 0;
    if (!reduceMotion && quality === 'high') {
      for (const sp of state.sparks) {
        if (sparkCount >= MAX_SPARKS) break;
        const s = sp.r * (sp.life / sp.maxLife) * 2.2;
        if (s <= 0.4) continue;
        dummy.position.set(sp.x, WORLD_H - sp.y, 0);
        dummy.scale.set(s, s, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        sparkMesh.setMatrixAt(sparkCount++, dummy.matrix);
      }
    }
    sparkMesh.count = sparkCount;
    if (sparkCount > 0) sparkMesh.instanceMatrix.needsUpdate = true;
    sparkMesh.visible = sparkCount > 0;

    // 17. 漂浮加分与提示字（画在所有机关之上，文字始终清楚）
    let popupOrder = 700;
    for (const pop of state.popups) {
      const mat = getPopupMat(pop.text, pop.color);
      const mesh = drawMat(mat, pop.x, pop.y, 44, 11);
      if (mesh) mesh.renderOrder = popupOrder++;
    }

    for (let i = used; i < meshes.length; i++) {
      meshes[i].visible = false;
    }
    renderer.render(scene, camera);
  }

  function setQuality(q) {
    quality = q === 'standard' ? 'standard' : 'high';
    writeQuality(quality);
    resize();
  }

  function dispose() {
    ro.disconnect();
    for (const mesh of meshes) scene.remove(mesh);
    scene.remove(sparkMesh);
    scene.remove(aimMesh);
    sparkMesh.dispose();
    aimMesh.dispose();
    plane.dispose();
    for (const m of materials.values()) m.dispose();
    for (const m of popupMaterials.values()) {
      m.map?.dispose();
      m.dispose();
    }
    for (const t of textures) t.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { render, resize, setQuality, getQuality: () => quality, dispose, themes: PINBALL_THEMES };
}
