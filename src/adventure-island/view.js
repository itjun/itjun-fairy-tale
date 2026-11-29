// Three.js 4:3 高清正交彩笔卷轴渲染器：绘制《冒险岛》32 关地形、五大主题视差背景、
// 女儿原画主角（红裙姐姐/紫裙妹妹）、滑板、水果、彩蛋、11 种小怪、换头大魔王与彩笔粒子。

import * as THREE from 'three';
import { VIEW_H, VIEW_W } from './stages.js';
import { FRUIT_DATA } from './entities.js';

const BASE = './adventure-island/';
export const QUALITY_KEY = 'garden-adventure-island-quality';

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
    /* 存储不可用时仅本次生效 */
  }
}

const ENEMY_CELL = {
  snail: [0, 1],
  snake: [2, 3],
  frog: [4, 5],
  spider: [6, 7],
  crow: [8, 9],
  bat: [10, 11],
  fish: [12, 13],
  octopus: [14, 15],
  fire: [16, 17],
  boulder: [18, 18],
  skull: [19, 19],
};

const PICKUP_CELL = {
  axe: 9,
  fireball: 10,
  skateboard: 11,
  fairy: 12,
  bee: 13,
  pepper: 14,
  one_up: 15,
  eggplant: 16,
  milk: 5,
};

const lerp = (a, b, t) => (Math.abs(b - a) > 24 ? b : a + (b - a) * t);

function makeRadialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTextTexture(text, color = '#fff7cc', stroke = '#1c2438') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 42px GardenHand, "LXGW WenKai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, 128, 42);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createIslandView(host, onResize) {
  let quality = readQuality();
  const reduceMotionQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, quality === 'high' ? 3 : 1.5);
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label', '冒险岛彩笔横版战场');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, VIEW_W, VIEW_H, 0, 0.1, 30);
  camera.position.z = 12;

  const plane = new THREE.PlaneGeometry(1, 1);
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const ownedTextures = new Set();
  const ownedMaterials = new Set();

  function setupTex(tex, { alpha = true, repeat = false } = {}) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    if (alpha) tex.premultiplyAlpha = true;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    ownedTextures.add(tex);
    return tex;
  }

  const loadTex = (file, opts) =>
    new Promise((resolve, reject) => {
      loader.load(BASE + file, (tex) => resolve(setupTex(tex, opts)), undefined, reject);
    });

  const [charsTex, enemiesTex, itemsTex, bossesTex, tilesTex, ...bgTexList] = await Promise.all([
    loadTex('characters.webp', { alpha: true }),
    loadTex('enemies.webp', { alpha: true }),
    loadTex('items.webp', { alpha: true }),
    loadTex('bosses.webp', { alpha: true }),
    loadTex('tiles.webp', { alpha: true }),
    loadTex('bg-1.webp', { alpha: false, repeat: true }),
    loadTex('bg-2.webp', { alpha: false, repeat: true }),
    loadTex('bg-3.webp', { alpha: false, repeat: true }),
    loadTex('bg-4.webp', { alpha: false, repeat: true }),
    loadTex('bg-5.webp', { alpha: false, repeat: true }),
    loadTex('bg-6.webp', { alpha: false, repeat: true }),
    loadTex('bg-7.webp', { alpha: false, repeat: true }),
    loadTex('bg-8.webp', { alpha: false, repeat: true }),
  ]);

  // 为图集每一格创建带独立 UV offset/repeat 的共享材质，避免运行时分配
  function sliceAtlas(baseTex, cols, rows) {
    const mats = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = baseTex.clone();
        t.needsUpdate = true;
        t.repeat.set(1 / cols, 1 / rows);
        t.offset.set(c / cols, 1 - (r + 1) / rows);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = maxAniso;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.premultiplyAlpha = true;
        ownedTextures.add(t);
        const m = new THREE.MeshBasicMaterial({
          map: t,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          premultipliedAlpha: true,
        });
        ownedMaterials.add(m);
        mats.push(m);
      }
    }
    return mats;
  }

  const charMats = sliceAtlas(charsTex, 5, 4);
  const enemyMats = sliceAtlas(enemiesTex, 5, 4);
  const itemMats = sliceAtlas(itemsTex, 5, 4);
  const bossMats = sliceAtlas(bossesTex, 4, 4);
  const tileMats = sliceAtlas(tilesTex, 8, 2);

  // 背景平面
  const bgMats = bgTexList.map((tex) => {
    const m = new THREE.MeshBasicMaterial({ map: tex, depthWrite: false, depthTest: false });
    ownedMaterials.add(m);
    return m;
  });
  const bgMesh = new THREE.Mesh(plane, bgMats[0]);
  bgMesh.scale.set(VIEW_W, VIEW_H, 1);
  bgMesh.position.set(VIEW_W * 0.5, VIEW_H * 0.5, 0);
  scene.add(bgMesh);

  // 软影、柔光环与篝火炽热警示材质
  const shadowTex = makeRadialTexture([[0, 'rgba(16,24,48,0.42)'], [0.7, 'rgba(16,24,48,0.2)'], [1, 'rgba(16,24,48,0)']]);
  const auraTex = makeRadialTexture([[0, 'rgba(255,236,120,0.68)'], [0.55, 'rgba(255,196,64,0.34)'], [1, 'rgba(255,180,40,0)']]);
  const fireGlowTex = makeRadialTexture([[0, 'rgba(255,90,24,0.58)'], [0.5, 'rgba(235,44,24,0.3)'], [1, 'rgba(235,44,24,0)']]);
  const emberTex = makeRadialTexture([[0, 'rgba(255,248,140,1)'], [0.45, 'rgba(255,112,28,0.92)'], [1, 'rgba(230,36,24,0)']]);
  ownedTextures.add(shadowTex);
  ownedTextures.add(auraTex);
  ownedTextures.add(fireGlowTex);
  ownedTextures.add(emberTex);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    map: auraTex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const fireGlowMat = new THREE.MeshBasicMaterial({
    map: fireGlowTex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const emberMat = new THREE.MeshBasicMaterial({
    map: emberTex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  ownedMaterials.add(shadowMat);
  ownedMaterials.add(auraMat);
  ownedMaterials.add(fireGlowMat);
  ownedMaterials.add(emberMat);

  // 轻量级 Mesh 池（每帧复用，零对象分配）
  const pool = [];
  let poolUsed = 0;
  function sprite(mat, x, y, w, h, z = 2, { flipX = false, rot = 0, opacity = 1 } = {}) {
    let mesh = pool[poolUsed];
    if (!mesh) {
      mesh = new THREE.Mesh(plane, mat);
      scene.add(mesh);
      pool.push(mesh);
    }
    poolUsed++;
    mesh.visible = true;
    mesh.material = mat;
    mesh.position.set(x, VIEW_H - y, z);
    mesh.scale.set(flipX ? -w : w, h, 1);
    mesh.rotation.z = rot;
    if (mat.opacity !== opacity && mat !== shadowMat && mat !== auraMat) {
      // 仅对需要半透明闪动的精灵不污染共享材质，改用隐藏闪烁
    }
    return mesh;
  }

  // 飘字贴图缓存（容量上限 32）
  const popupTexCache = new Map();
  function getPopupMat(text) {
    let mat = popupTexCache.get(text);
    if (!mat) {
      if (popupTexCache.size > 32) {
        const firstKey = popupTexCache.keys().next().value;
        const old = popupTexCache.get(firstKey);
        old.map?.dispose();
        old.dispose();
        popupTexCache.delete(firstKey);
      }
      const tex = makeTextTexture(text);
      mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
      popupTexCache.set(text, mat);
    }
    return mat;
  }

  // 彩笔粒子（吃水果火花、滑板尾迹、破蛋碎片、怪物爆炸火花与冲击环）
  const particles = [];
  const blastRings = [];
  function burst(x, y, count = 6, kind = 'star') {
    if (reduceMotionQuery?.matches || quality !== 'high') return;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sp = (kind === 'blast' ? 1.4 : 0.8) + Math.random() * (kind === 'blast' ? 2.4 : 1.6);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (kind === 'blast' ? 0.5 : 0.8),
        life: 18 + Math.floor(Math.random() * 14),
        maxLife: 32,
        size: (kind === 'blast' ? 8 : 6) + Math.random() * 6,
        kind: kind === 'blast' && i % 2 === 0 ? 'ember' : 'star',
      });
    }
  }

  function blastPop(x, y, radius = 44) {
    if (reduceMotionQuery?.matches) return;
    blastRings.push({ x, y, life: 14, maxLife: 14, maxSize: radius });
    burst(x, y, 14, 'blast');
  }

  function ingestEvents(events) {
    if (!events?.length) return;
    for (const ev of events) {
      if (ev.type === 'fruit') burst(ev.x, ev.y, 6);
      else if (ev.type === 'eggCrack' || ev.type === 'rockBreak') burst(ev.x, ev.y, 8);
      else if (ev.type === 'enemyKill') blastPop(ev.x, ev.y, 46);
      else if (ev.type === 'bossHit') blastPop(ev.x, ev.y, 38);
      else if (ev.type === 'bossDefeat') blastPop(ev.x, ev.y, 76);
      else if (ev.type === 'powerup' || ev.type === 'oneUp') burst(ev.x, ev.y, 12);
    }
  }

  function resize() {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    onResize?.(w, h);
  }
  resize();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  ro?.observe(host);

  let prevPose = null;
  function capturePose(state) {
    prevPose = {
      stageIndex: state.stageIndex,
      cameraX: state.cameraX,
      px: state.player.x,
      py: state.player.y,
    };
  }

  function render(state, alpha = 1) {
    if (!state) return;
    poolUsed = 0;

    const useLerp = prevPose && prevPose.stageIndex === state.stageIndex;
    const camX = useLerp ? lerp(prevPose.cameraX, state.cameraX, alpha) : state.cameraX;
    const px = useLerp ? lerp(prevPose.px, state.player.x, alpha) : state.player.x;
    const py = useLerp ? lerp(prevPose.py, state.player.y, alpha) : state.player.y;

    const themeIdx = Math.max(0, Math.min(bgMats.length - 1, (state.stage.themeId || 1) - 1));
    const bgMat = bgMats[themeIdx];
    bgMesh.material = bgMat;
    if (!reduceMotionQuery?.matches) {
      bgMat.map.offset.x = (camX * 0.0011) % 1;
    }

    const visLeft = camX - 24;
    const visRight = camX + VIEW_W + 24;
    const topTileMat = tileMats[themeIdx];
    const fillTileMat = tileMats[8 + themeIdx];

    // 1. 地面段
    for (const seg of state.stage.segments) {
      if (seg.x + seg.w < visLeft || seg.x > visRight) continue;
      const startCol = Math.max(0, Math.floor((visLeft - seg.x) / 16));
      const endCol = Math.ceil((Math.min(seg.x + seg.w, visRight) - seg.x) / 16);
      for (let c = startCol; c < endCol; c++) {
        const wx = seg.x + c * 16 + 8;
        const sx = wx - camX;
        sprite(topTileMat, sx, seg.y + 8, 16.5, 16.5, 1);
        for (let rowY = seg.y + 24; rowY <= VIEW_H + 16; rowY += 16) {
          sprite(fillTileMat, sx, rowY, 16.5, 16.5, 1);
        }
      }
    }

    // 2. 高空平台与移动浮云
    for (const pl of state.stage.platforms) {
      if (pl.x + pl.w < visLeft || pl.x > visRight) continue;
      const sx = pl.x + pl.w * 0.5 - camX;
      if (pl.kind === 'cloud') {
        sprite(bossMats[12], sx, pl.y + 8, pl.w + 10, 22, 1.5);
      } else {
        const cols = Math.max(1, Math.round(pl.w / 16));
        for (let c = 0; c < cols; c++) {
          sprite(topTileMat, pl.x + c * 16 + 8 - camX, pl.y + 7, 16.5, 14, 1.5);
        }
      }
    }

    // 3. 检查点路标 & 终点彩笔花牌
    for (const cp of state.stage.checkpoints) {
      if (cp.index === 1 || cp.x < visLeft || cp.x > visRight) continue;
      sprite(itemMats[19], cp.x - camX, cp.y - 16, 28, 32, 1.6);
    }
    if (!state.stage.isBossStage && state.stage.goalX >= visLeft && state.stage.goalX <= visRight) {
      sprite(itemMats[19], state.stage.goalX - camX, 204 - 22, 38, 44, 1.8);
    }

    // 4. 弹簧垫、花盆与绊脚大石头
    for (const sp of state.stage.springs) {
      if (sp.x < visLeft || sp.x > visRight) continue;
      const stretch = sp.bounceTimer > 0 ? 1.3 : 1;
      sprite(itemMats[18], sp.x - camX, sp.y + 4, 22, 18 * stretch, 2);
    }
    for (const pot of state.stage.pots) {
      if (pot.triggered || pot.x < visLeft || pot.x > visRight) continue;
      sprite(bossMats[13], pot.x - camX, pot.y + 2, 24, 26, 2);
    }
    for (const rk of state.stage.rocks) {
      if (!rk.alive || rk.x < visLeft || rk.x > visRight) continue;
      sprite(itemMats[17], rk.x - camX, rk.y + 2, 20, 18, 2.2);
    }

    // 5. 水果与牛奶
    const bob = reduceMotionQuery?.matches ? 0 : Math.sin(state.frame * 0.1) * 2.2;
    for (const fr of state.stage.fruits) {
      if (fr.collected || fr.x < visLeft || fr.x > visRight) continue;
      const cell = (FRUIT_DATA[fr.kind] || FRUIT_DATA.banana).cell;
      sprite(itemMats[cell], fr.x - camX, fr.y + bob, 18, 18, 2.5);
    }

    // 6. 白色斑点蛋 / 紫色坏蛋
    for (const egg of state.stage.eggs) {
      if (egg.opened || egg.hidden || egg.x < visLeft || egg.x > visRight) continue;
      const cell = egg.kind === 'purple' ? 8 : egg.hits > 0 ? 7 : 6;
      sprite(itemMats[cell], egg.x - camX, egg.y + 2, 20, 22, 2.6);
    }

    // 7. 蛋里孵出的道具
    for (const pk of state.pickups) {
      if (pk.collected || pk.x < visLeft || pk.x > visRight) continue;
      const cell = PICKUP_CELL[pk.kind] ?? 9;
      sprite(itemMats[cell], pk.x - camX, pk.y, 20, 20, 2.8);
    }

    // 8. 敌人
    const animBit = Math.floor(state.frame / 10) & 1;
    const fireBit = Math.floor(state.frame / 6) & 1;
    const allowFx = !reduceMotionQuery?.matches && quality === 'high';
    for (const en of state.stage.enemies) {
      if (!en.alive || en.x < visLeft || en.x > visRight) continue;
      const pair = ENEMY_CELL[en.type] || [0, 1];
      if (en.type === 'fire') {
        const pulse = reduceMotionQuery?.matches ? 1 : 0.92 + Math.sin(state.frame * 0.28 + en.x * 0.1) * 0.12;
        // 篝火热浪红橙警示光圈 + 火焰摇曳缩放 + 上升火星
        sprite(fireGlowMat, en.x - camX, en.y + 3, 36 * pulse, 28 * pulse, 2.85);
        sprite(enemyMats[pair[fireBit]], en.x - camX, en.y - 1, 26, 28 * (0.96 + (fireBit ? 0.08 : 0)), 3);
        if (allowFx && state.phase === 'play' && (state.frame + Math.round(en.x)) % 9 === 0) {
          particles.push({
            x: en.x + (Math.random() - 0.5) * 10,
            y: en.y - 8,
            vx: (Math.random() - 0.5) * 0.35,
            vy: -0.65 - Math.random() * 0.55,
            life: 24,
            maxLife: 24,
            size: 5.5,
            kind: 'ember',
          });
        }
        continue;
      }
      const cell = en.type === 'frog' ? (en.vy !== 0 ? pair[1] : pair[0]) : pair[animBit];
      sprite(enemyMats[cell], en.x - camX, en.y, 24, 24, 3, {
        flipX: en.dir > 0,
        rot: en.rot || 0,
      });
    }

    // 9. 换头大魔王与炽焰弹
    if (state.boss) {
      const b = state.boss;
      const bx = b.x - camX;
      if (!b.defeated) {
        const bodyCell = b.hurtTimer > 0 && (b.hurtTimer & 2) ? 2 : b.telegraph > 0 ? 1 : 0;
        if (b.telegraph > 0) {
          const pulse = 36 + Math.sin(state.frame * 0.6) * 6;
          sprite(auraMat, bx - 14, b.y - 16, pulse, pulse, 2.9);
        }
        sprite(bossMats[bodyCell], bx, b.y + 2, 46, 46, 3.2);
        const headCell = 4 + (b.headIndex % 8);
        const headBob = Math.sin(state.frame * 0.14) * 1.5;
        sprite(bossMats[headCell], bx, b.y - 22 + headBob, 36, 36, 3.4);
      } else if (b.headFly) {
        sprite(bossMats[4 + (b.headIndex % 8)], b.headFly.x - camX, b.headFly.y, 36, 36, 3.6, {
          rot: b.headFly.rot,
        });
      }
      for (const shot of state.bossShots) {
        if (!shot.alive) continue;
        sprite(bossMats[3], shot.x - camX, shot.y, 18, 18, 3.8, { rot: state.frame * 0.25 });
      }
    }

    // 10. 主角（女儿原画：姐姐 0..9 / 妹妹 10..19）
    const p = state.player;
    const baseCell = state.hero === 'little' ? 10 : 0;
    let poseOffset = 0;
    if (state.phase === 'miss') poseOffset = 9;
    else if (p.tripTimer > 0) poseOffset = 8;
    else if (p.skateboard) poseOffset = p.grounded ? 6 : 7;
    else if (p.throwTimer > 0) poseOffset = 5;
    else if (!p.grounded) poseOffset = 4;
    else if (Math.abs(p.vx) > 0.2) poseOffset = [1, 2, 3, 2][Math.floor(p.runFrame) % 4];

    const psx = px - camX;
    if (p.grounded && state.phase === 'play') {
      sprite(shadowMat, psx, py - 1, 22, 5, 3.5);
    }

    // 滑板高速星光尾迹
    if (p.skateboard && state.phase === 'play' && state.frame % 4 === 0 && !reduceMotionQuery?.matches && quality === 'high') {
      particles.push({ x: px - 10, y: py - 4, vx: -0.9, vy: -0.3, life: 14, maxLife: 14, size: 7 });
    }

    const blinkSkip = p.invuln > 0 && state.phase === 'play' && (Math.floor(p.invuln / 4) & 1) === 1;
    if (!blinkSkip) {
      sprite(charMats[baseCell + poseOffset], psx, py - 16, 32, 34, 4, { flipX: p.dir < 0 });
    }

    // 甜心妖精绕身无敌光环
    if (p.fairyTimer > 0) {
      const fx = psx + Math.cos(state.frame * 0.18) * 18;
      const fy = py - 22 + Math.sin(state.frame * 0.18) * 10;
      sprite(itemMats[12], fx, fy, 18, 18, 4.3);
    }
    // 坏茄子头顶附身提示
    if (p.eggplantTimer > 0) {
      sprite(itemMats[16], psx, py - 38 + Math.sin(state.frame * 0.2) * 2, 16, 16, 4.3);
    }

    // 11. 主角投掷武器（自动跟踪圆月弯刀 / 红火球 + 跟踪尾迹）
    for (const pr of state.projectiles) {
      if (!pr.alive) continue;
      const cell = pr.kind === 'fireball' ? 10 : 9;
      const sz = pr.kind === 'fireball' ? 18 : 20;
      const sx = pr.x - camX;
      sprite(pr.kind === 'fireball' ? fireGlowMat : auraMat, sx, pr.y, sz * 1.35, sz * 1.35, 4.1);
      sprite(itemMats[cell], sx, pr.y, sz, sz, 4.2, { rot: pr.rot });
      if (allowFx && state.phase === 'play' && state.frame % 2 === 0) {
        particles.push({
          x: pr.x - pr.vx * 0.8,
          y: pr.y - pr.vy * 0.8,
          vx: -pr.vx * 0.12,
          vy: -pr.vy * 0.12,
          life: 10,
          maxLife: 10,
          size: pr.kind === 'fireball' ? 7 : 6,
          kind: pr.kind === 'fireball' ? 'ember' : 'star',
        });
      }
    }

    // 11.5 怪物被打爆的炽烈扩散光环
    for (let i = blastRings.length - 1; i >= 0; i--) {
      const br = blastRings[i];
      br.life--;
      if (br.life <= 0) {
        blastRings.splice(i, 1);
        continue;
      }
      const prog = 1 - br.life / br.maxLife;
      const size = 14 + prog * br.maxSize;
      const sx = br.x - camX;
      sprite(fireGlowMat, sx, br.y, size, size, 4.4);
      sprite(auraMat, sx, br.y, size * 0.65, size * 0.65, 4.45);
    }

    // 12. 彩笔星光与篝火火星粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += pt.kind === 'ember' ? -0.015 : 0.06;
      pt.life--;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const scale = pt.size * (pt.life / pt.maxLife);
      if (pt.kind === 'ember') {
        sprite(emberMat, pt.x - camX, pt.y, scale, scale, 4.5);
      } else {
        sprite(bossMats[15], pt.x - camX, pt.y, scale, scale, 4.5, { rot: pt.life * 0.25 });
      }
    }

    // 13. 飘字
    for (const pop of state.popups) {
      const sx = pop.x - camX;
      if (sx < -30 || sx > VIEW_W + 30) continue;
      sprite(getPopupMat(pop.text), sx, pop.y, 44, 14, 5);
    }

    // 隐藏多余池中 Mesh
    for (let i = poolUsed; i < pool.length; i++) {
      pool[i].visible = false;
    }

    renderer.render(scene, camera);
  }

  return {
    render,
    capturePose,
    ingestEvents,
    setQuality(next) {
      quality = next === 'standard' ? 'standard' : 'high';
      writeQuality(quality);
      resize();
    },
    getQuality: () => quality,
    dispose() {
      ro?.disconnect();
      for (const m of pool) scene.remove(m);
      plane.dispose();
      for (const mat of ownedMaterials) mat.dispose();
      for (const tex of ownedTextures) tex.dispose();
      for (const mat of popupTexCache.values()) {
        mat.map?.dispose();
        mat.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
