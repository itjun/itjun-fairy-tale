// Three.js 4:3 高清正交彩笔卷轴渲染器：绘制《冒险岛》8 条长关的地形、9 套三层视差背景（跨地貌处渐变）与前景、
// 分地貌地砖与机关、女儿原画主角（红裙姐姐/紫裙妹妹）、滑板、水果、彩蛋、小怪、换头大魔王招式与环境粒子。

import * as THREE from 'three';
import { BONUS_THEME_ID, VIEW_H, VIEW_W, sectionAt } from './stages.js';
import { FLAME_HEIGHT, FRUIT_DATA, hazardPhase } from './entities.js';
import { blendMotion } from './motion.js';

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

const DECOR_CELL = {
  palm: 0,
  flowerBush: 1,
  shell: 2,
  crystal: 3,
  mushroom: 4,
  stalagmite: 5,
  totem: 6,
  tikiTorch: 7,
  reeds: 8,
  mossRock: 9,
  nightTree: 10,
  glowFlower: 11,
  snowPine: 12,
  snowman: 13,
  lavaRock: 14,
  skullPost: 15,
  sparkle: 16,
  tuft: 17,
  gate: 18,
  fgRock: 19,
};

const HZ = {
  raft: 0,
  crumble: 1,
  crumbleCracked: 2,
  fallRock: 3,
  drip: 4,
  icicle: 5,
  coconut: 6,
  vent: 7,
  flame: 8,
  bolt: 9,
  iceCone: 10,
  crystal: 11,
  bubble: 12,
  gush: 13,
  lily: 14,
  log: 15,
  lift: 16,
  warn: 17,
  warp: 18,
  iceCrumble: 19,
  snowball: 20,
  chute: 21,
  smoke: 22,
  splash: 23,
  lavaPillar: 24,
};

// 地砖每行 9 格：草皮顶 / 左收边 / 右收边、土层 / 左收边 / 右收边、薄平台左 / 中 / 右
const TILE = { top: 0, topL: 1, topR: 2, fill: 3, fillL: 4, fillR: 5, thinL: 6, thinM: 7, thinR: 8 };
const BG_LAYERS = ['far', 'mid', 'near'];
const BG_RATES = [0.1, 0.3, 0.6];
// 两段地貌交界处，镜头中心前后这么宽的一段里背景逐渐换成下一段
const THEME_BLEND = 320;

// 镜头中心所在的地貌；走到交界附近时返回前后两段和下一段的混合比例
function sceneThemes(state, camX) {
  if (state.inBonus) return { from: BONUS_THEME_ID, to: BONUS_THEME_ID, t: 0 };
  const center = camX + VIEW_W / 2;
  const secs = state.stage.sections;
  for (let i = 1; i < secs.length; i++) {
    const d = center - secs[i].x0;
    if (Math.abs(d) < THEME_BLEND / 2) {
      return { from: secs[i - 1].themeId, to: secs[i].themeId, t: (d + THEME_BLEND / 2) / THEME_BLEND };
    }
  }
  const id = sectionAt(state.stage, center).themeId;
  return { from: id, to: id, t: 0 };
}

// 每个地貌的环境粒子：海滩飘叶、洞窟闪光、云崖花瓣、夕阳飞尘、飞瀑水雾、夜林萤火、冰原飘雪、火山火星、奖励关星光
const AMBIENT = [
  { kind: 'leaf', count: 10, vx: -0.25, vy: 0.22, size: 4.5 },
  { kind: 'glint', count: 12, vx: 0, vy: 0, size: 4 },
  { kind: 'petal', count: 10, vx: -0.35, vy: 0.12, size: 3.5 },
  { kind: 'dust', count: 14, vx: -0.12, vy: -0.05, size: 3 },
  { kind: 'mist', count: 14, vx: -0.1, vy: -0.12, size: 6 },
  { kind: 'firefly', count: 12, vx: 0.05, vy: 0, size: 5 },
  { kind: 'snow', count: 22, vx: -0.18, vy: 0.42, size: 3.4 },
  { kind: 'ember', count: 16, vx: 0.08, vy: -0.38, size: 3.6 },
  { kind: 'glint', count: 16, vx: 0, vy: 0, size: 5 },
];

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const wrap = (v, size) => ((v % size) + size) % size;

const lerp = blendMotion;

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

  const bgFiles = [];
  for (let t = 1; t <= BONUS_THEME_ID; t++) {
    for (const layer of BG_LAYERS) bgFiles.push({ file: `bg-${t}-${layer}.webp`, alpha: layer !== 'far' });
  }
  const [charsTex, enemiesTex, itemsTex, bossesTex, tilesTex, decorTex, hazardsTex, ...bgTexList] = await Promise.all([
    loadTex('characters.webp', { alpha: true }),
    loadTex('enemies.webp', { alpha: true }),
    loadTex('items.webp', { alpha: true }),
    loadTex('bosses.webp', { alpha: true }),
    loadTex('tiles.webp', { alpha: true }),
    loadTex('decor.webp', { alpha: true }),
    loadTex('hazards.webp', { alpha: true }),
    ...bgFiles.map(({ file, alpha }) => loadTex(file, { alpha, repeat: true })),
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
  const tileMats = sliceAtlas(tilesTex, 9, 9);
  const decorMats = sliceAtlas(decorTex, 5, 4);
  const hzMats = sliceAtlas(hazardsTex, 5, 5);

  // 三层视差背景：远景不透明，中景和近景透明叠加
  const bgMats = bgTexList.map((tex, i) => {
    const alpha = i % 3 !== 0;
    const m = new THREE.MeshBasicMaterial({
      map: tex,
      depthWrite: false,
      depthTest: false,
      transparent: alpha,
      premultipliedAlpha: alpha,
    });
    ownedMaterials.add(m);
    return m;
  });
  const bgMeshes = BG_LAYERS.map((_, layer) => {
    const mesh = new THREE.Mesh(plane, bgMats[layer]);
    mesh.scale.set(VIEW_W, VIEW_H, 1);
    mesh.position.set(VIEW_W * 0.5, VIEW_H * 0.5, layer * 0.1);
    mesh.renderOrder = -10 + layer;
    scene.add(mesh);
    return mesh;
  });
  // 跨地貌渐变：下一段的三层背景按比例淡入，盖在当前三层之上
  const bgFadeMats = bgTexList.map((tex, i) => {
    const alpha = i % 3 !== 0;
    const m = new THREE.MeshBasicMaterial({
      map: tex,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      premultipliedAlpha: alpha,
      opacity: 0,
    });
    ownedMaterials.add(m);
    return m;
  });
  const bgFadeMeshes = BG_LAYERS.map((_, layer) => {
    const mesh = new THREE.Mesh(plane, bgFadeMats[layer]);
    mesh.scale.set(VIEW_W, VIEW_H, 1);
    mesh.position.set(VIEW_W * 0.5, VIEW_H * 0.5, 0.35 + layer * 0.1);
    mesh.renderOrder = -7 + layer;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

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

  function glowMat(stops) {
    const tex = makeRadialTexture(stops);
    ownedTextures.add(tex);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    ownedMaterials.add(m);
    return m;
  }
  function shapeMat(draw) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    draw(c.getContext('2d'));
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTextures.add(tex);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    ownedMaterials.add(m);
    return m;
  }
  const ambientMats = {
    leaf: shapeMat((ctx) => {
      ctx.fillStyle = '#5fc46a';
      ctx.strokeStyle = '#2f7a3e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(32, 32, 26, 12, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }),
    petal: shapeMat((ctx) => {
      ctx.fillStyle = '#ffd6ec';
      ctx.strokeStyle = '#e88aa6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(32, 32, 22, 14, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }),
    glint: bossMats[15],
    dust: glowMat([[0, 'rgba(255,230,170,0.9)'], [0.6, 'rgba(255,200,120,0.35)'], [1, 'rgba(255,200,120,0)']]),
    mist: glowMat([[0, 'rgba(240,255,255,0.75)'], [0.6, 'rgba(200,244,255,0.3)'], [1, 'rgba(200,244,255,0)']]),
    firefly: glowMat([[0, 'rgba(255,255,200,1)'], [0.3, 'rgba(255,240,110,0.85)'], [1, 'rgba(255,230,80,0)']]),
    snow: glowMat([[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]),
    ember: emberMat,
  };

  // 按图集格子的实际画面位置对齐：artTop 为画面顶边在格子里的比例，让平台表面正好落在碰撞高度
  function spriteTop(mat, x, topY, w, h, artTop, z, opts) {
    return sprite(mat, x, topY - artTop * h + h * 0.5, w, h, z, opts);
  }
  function spriteBottom(mat, x, bottomY, w, h, z, opts) {
    return sprite(mat, x, bottomY - h * 0.5, w, h, z, opts);
  }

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
      else if (ev.type === 'powerup' || ev.type === 'oneUp' || ev.type === 'warp' || ev.type === 'section') burst(ev.x, ev.y, 12);
      else if (ev.type === 'hazardLand' || ev.type === 'bossLand') burst(ev.x, ev.y, 6);
      else if (ev.type === 'flame') burst(ev.x, ev.y - 20, 8, 'blast');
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
      frame: state.frame,
      cameraX: state.cameraX,
      px: state.player.x,
      py: state.player.y,
      projectiles: new Map(state.projectiles.map((pr) => [pr.id, { x: pr.x, y: pr.y }])),
      enemies: new Map(state.stage.enemies.map((en) => [en.id, { x: en.x, y: en.y }])),
      hazards: new Map(state.stage.hazards.map((hz) => [hz.id, { fy: hz.fy }])),
      platforms: new Map(state.stage.platforms.map((pl) => [pl.id, { x: pl.x, y: pl.y }])),
      pickups: new Map(state.pickups.map((pk) => [pk.id, { x: pk.x, y: pk.y }])),
      shots: new Map(state.bossShots.map((shot) => [shot.id, { x: shot.x, y: shot.y }])),
      boss: state.boss ? { x: state.boss.x, y: state.boss.y, headX: state.boss.headFly?.x, headY: state.boss.headFly?.y } : null,
    };
  }

  // 地面段两端是否需要收边：相邻地面与本段同高或更高时视为连续，不画收边；
  // leftBelow / rightBelow 为侧面露出到哪一高度（相邻较矮地面的表面，或屏幕底）
  const capCache = new WeakMap();
  function segmentCaps(stage) {
    let caps = capCache.get(stage);
    if (caps) return caps;
    caps = new Map();
    for (const seg of stage.segments) {
      let left = true;
      let right = true;
      let leftBelow = VIEW_H + 32;
      let rightBelow = VIEW_H + 32;
      for (const o of stage.segments) {
        if (o === seg || o.zone !== seg.zone) continue;
        if (Math.abs(o.x + o.w - seg.x) < 2) {
          if (o.y <= seg.y) left = false;
          else leftBelow = Math.min(leftBelow, o.y);
        }
        if (Math.abs(o.x - (seg.x + seg.w)) < 2) {
          if (o.y <= seg.y) right = false;
          else rightBelow = Math.min(rightBelow, o.y);
        }
      }
      caps.set(seg, { left, right, leftBelow, rightBelow });
    }
    capCache.set(stage, caps);
    return caps;
  }

  function drawHazards(state, camX, visLeft, visRight, motionOk, frame, fyOf) {
    for (const hz of state.stage.hazards) {
      if (hz.x < visLeft - 30 || hz.x > visRight + 30) continue;
      const sx = hz.x - camX;
      if (hz.type === 'fallRock' || hz.type === 'coconut' || hz.type === 'icicle') {
        if (hz.state === 'done') continue;
        const cell = HZ[hz.type];
        const size = hz.type === 'fallRock' ? 24 : hz.type === 'coconut' ? 16 : 20;
        const y = hz.state === 'fall' ? fyOf(hz) : hz.topY;
        const shake = hz.state === 'warn' && motionOk ? Math.sin(frame * 1.9) * 1.4 : 0;
        sprite(hzMats[cell], sx + shake, y, size, size, 2.3);
        if (hz.state === 'warn' || hz.state === 'fall') {
          const drop = hz.state === 'fall' ? Math.min(1, (hz.fy - hz.topY) / Math.max(1, hz.groundY - hz.topY)) : 0.2;
          sprite(shadowMat, sx, hz.groundY - 1, 12 + drop * 14, 4 + drop * 2, 2.2);
          if (hz.state === 'warn') sprite(hzMats[HZ.warn], sx, hz.groundY - 6, 20, 20, 2.25);
        }
      } else if (hz.type === 'drip') {
        const ph = hazardPhase(hz, frame);
        if (ph.phase === 'active') {
          sprite(hzMats[HZ.drip], sx, ph.y, 9, 11, 2.3);
        } else {
          const grow = ph.phase === 'warn' ? 0.5 + (ph.t / 30) * 0.5 : 0.45;
          sprite(hzMats[HZ.drip], sx, hz.topY + 4 * grow, 9 * grow, 11 * grow, 2.3);
          if (ph.phase === 'warn') sprite(shadowMat, sx, hz.groundY - 1, 10, 3, 2.2);
        }
      } else if (hz.type === 'flame') {
        const ph = hazardPhase(hz, frame);
        if (ph.phase === 'active') {
          const flick = motionOk ? 1 + Math.sin(frame * 0.9) * 0.06 : 1;
          const rise = Math.min(1, (ph.t + 1) / 8);
          const h = FLAME_HEIGHT * rise;
          sprite(fireGlowMat, sx, hz.groundY - h * 0.5, 36, h + 16, 2.5);
          spriteBottom(hzMats[HZ.flame], sx, hz.groundY - 4, 22 * flick, h, 2.6);
        } else if (ph.phase === 'warn') {
          const puff = (ph.t % 20) / 20;
          sprite(hzMats[HZ.smoke], sx + (motionOk ? Math.sin(frame * 0.3) * 2 : 0), hz.groundY - 12 - puff * 18, 14 + puff * 8, 14 + puff * 8, 2.5);
          sprite(fireGlowMat, sx, hz.groundY - 6, 22, 12, 2.45);
        }
        spriteBottom(hzMats[HZ.vent], sx, hz.groundY + 4, 26, 26, 2.7);
      } else if (hz.type === 'gush') {
        const ph = hazardPhase(hz, frame);
        const w = ph.phase === 'active' ? 30 : ph.phase === 'warn' ? 12 : 5;
        sprite(hzMats[HZ.gush], sx, hz.groundY * 0.5, w, hz.groundY + 4, 0.95);
        if (ph.phase === 'active') {
          const bounce = motionOk ? Math.sin(frame * 0.5) * 2 : 0;
          sprite(hzMats[HZ.splash], sx, hz.groundY - 8 + bounce, 34, 20, 2.35);
        }
      } else if (hz.type === 'boulderGen') {
        spriteBottom(hzMats[HZ.chute], sx + 10, hz.groundY + 2, 44, 44, 0.95);
      }
    }
  }

  // 环境粒子：位置只由游戏帧数和镜头决定，暂停时自然冻结
  function drawAmbient(themeIdx, frame, camX) {
    const cfg = AMBIENT[themeIdx];
    const mat = ambientMats[cfg.kind];
    for (let i = 0; i < cfg.count; i++) {
      const depth = 0.35 + hash(i * 3.1 + themeIdx) * 0.6;
      const baseX = hash(i * 7.7 + themeIdx * 13) * (VIEW_W + 40);
      const baseY = hash(i * 5.3 + themeIdx * 17) * (VIEW_H + 40);
      const sway = Math.sin(frame * 0.03 + i * 1.7) * 6;
      let x = wrap(baseX + frame * cfg.vx * depth - camX * depth * 0.6 + sway, VIEW_W + 40) - 20;
      let y = wrap(baseY + frame * cfg.vy * depth, VIEW_H + 40) - 20;
      let size = cfg.size * (0.6 + depth * 0.6);
      if (cfg.kind === 'firefly') {
        y = 110 + baseY * 0.4 + Math.sin(frame * 0.02 + i) * 12;
        size *= 0.6 + Math.max(0, Math.sin(frame * 0.05 + i * 2.3)) * 0.8;
      } else if (cfg.kind === 'glint') {
        size *= Math.max(0, Math.sin(frame * 0.04 + i * 1.9));
        if (size < 0.4) continue;
      } else if (cfg.kind === 'mist') {
        y = 120 + wrap(baseY + frame * cfg.vy * depth, 100);
      }
      sprite(mat, x, y, size, size, 4.6, { rot: cfg.kind === 'leaf' || cfg.kind === 'petal' ? frame * 0.02 + i : 0 });
    }
  }

  // 魔王招式：预告期在落点画警示圈，生效后画对应主题的火球、泡泡、晶石、冰锥、火柱、落雷或骷髅
  function drawBossShot(shot, camX, frame) {
    const GROUND = 204;
    const sx = shot.x - camX;
    if (shot.markX != null && (shot.warn > 0 || shot.kind === 'fire' || shot.kind === 'crystal' || shot.kind === 'icicle')) {
      const pulse = 0.85 + Math.sin(frame * 0.5) * 0.15;
      sprite(hzMats[HZ.warn], shot.markX - camX, GROUND - 7, 24 * pulse, 24 * pulse, 2.2);
    }
    if (shot.warn > 0) {
      if (shot.kind === 'pillar') {
        sprite(hzMats[HZ.smoke], sx, GROUND - 10 - (frame % 16), 16, 16, 2.4);
        sprite(fireGlowMat, sx, GROUND - 4, 28, 14, 2.3);
      } else if (shot.kind === 'bolt') {
        sprite(hzMats[HZ.smoke], sx, 26, 44, 26, 3.7);
        sprite(hzMats[HZ.smoke], sx - 14, 30, 30, 20, 3.7);
      }
      return;
    }
    switch (shot.kind) {
      case 'bubble':
        sprite(hzMats[HZ.bubble], sx, shot.y, 18, 18, 3.8);
        break;
      case 'crystal':
        sprite(hzMats[HZ.crystal], sx, shot.y, 12, 20, 3.8);
        break;
      case 'icicle':
        sprite(hzMats[HZ.icicle], sx, shot.y, 14, 20, 3.8);
        break;
      case 'iceCone':
        sprite(hzMats[HZ.iceCone], sx, shot.y - 2, 24, 24, 3.8);
        break;
      case 'pillar':
        sprite(fireGlowMat, sx, shot.y, 34, shot.h + 14, 3.75);
        sprite(hzMats[HZ.lavaPillar], sx, shot.y, shot.w + 6, shot.h, 3.8);
        break;
      case 'bolt':
        sprite(auraMat, sx, shot.y, 36, shot.h, 3.75);
        sprite(hzMats[HZ.bolt], sx, shot.y, 28, shot.h, 3.8);
        break;
      case 'skull':
        sprite(enemyMats[ENEMY_CELL.skull[0]], sx, shot.y, 18, 18, 3.8, { rot: frame * 0.2 });
        break;
      default:
        sprite(bossMats[3], sx, shot.y, 18, 18, 3.8, { rot: frame * 0.25 });
    }
  }

  function render(state, alpha = 1) {
    if (!state) return;
    poolUsed = 0;

    const useLerp = prevPose && prevPose.stageIndex === state.stageIndex;
    const camX = useLerp ? lerp(prevPose.cameraX, state.cameraX, alpha) : state.cameraX;
    const visualFrame = useLerp ? state.frame - (1 - alpha) : state.frame;
    const at = (group, id, key, next) => (useLerp ? lerp(prevPose[group]?.get(id)?.[key], next, alpha) : next);
    const px = useLerp ? lerp(prevPose.px, state.player.x, alpha) : state.player.x;
    const py = useLerp ? lerp(prevPose.py, state.player.y, alpha) : state.player.y;

    const stageTheme = state.stage.themeId || 1;
    const themes = sceneThemes(state, camX);
    const fromIdx = themes.from - 1;
    const toIdx = themes.to - 1;
    const themeIdx = themes.t < 0.5 ? fromIdx : toIdx;
    const motionOk = !reduceMotionQuery?.matches;
    const fading = toIdx !== fromIdx && themes.t > 0;
    for (let layer = 0; layer < bgMeshes.length; layer++) {
      const mat = bgMats[fromIdx * 3 + layer];
      bgMeshes[layer].material = mat;
      if (motionOk) mat.map.offset.x = wrap((camX * BG_RATES[layer]) / VIEW_W, 1);
      bgFadeMeshes[layer].visible = fading;
      if (fading) {
        const fade = bgFadeMats[toIdx * 3 + layer];
        fade.opacity = themes.t;
        bgFadeMeshes[layer].material = fade;
        if (motionOk) fade.map.offset.x = wrap((camX * BG_RATES[layer]) / VIEW_W, 1);
      }
    }

    const visLeft = camX - 24;
    const visRight = camX + VIEW_W + 24;
    const bonusRow = (BONUS_THEME_ID - 1) * 9;
    const rowOf = (theme) => ((theme ?? stageTheme) - 1) * 9;
    const caps = segmentCaps(state.stage);

    // 1. 地面段（两端带收边，与相邻同高或更高的地面相接时不收边）
    for (const seg of state.stage.segments) {
      if (seg.x + seg.w < visLeft || seg.x > visRight) continue;
      const row = seg.zone === 'bonus' ? bonusRow : rowOf(seg.theme);
      const cap = caps.get(seg);
      const cols = Math.max(1, Math.round(seg.w / 16));
      const cw = seg.w / cols;
      const startCol = Math.max(0, Math.floor((visLeft - seg.x) / cw));
      const endCol = Math.min(cols, Math.ceil((visRight - seg.x) / cw));
      for (let c = startCol; c < endCol; c++) {
        const sx = seg.x + c * cw + cw * 0.5 - camX;
        const edgeL = c === 0 && cap.left;
        const edgeR = c === cols - 1 && cap.right;
        const topCell = edgeL && !edgeR ? TILE.topL : edgeR && !edgeL ? TILE.topR : TILE.top;
        sprite(tileMats[row + topCell], sx, seg.y + 8, cw + 0.5, 16.5, 1);
        for (let rowY = seg.y + 24; rowY <= VIEW_H + 16; rowY += 16) {
          const sideL = edgeL && rowY - 8 < cap.leftBelow;
          const sideR = edgeR && rowY - 8 < cap.rightBelow;
          const fillCell = sideL && !sideR ? TILE.fillL : sideR && !sideL ? TILE.fillR : TILE.fill;
          sprite(tileMats[row + fillCell], sx, rowY, cw + 0.5, 16.5, 1);
        }
      }
    }

    // 2. 平台：薄跳台、浮云、碎石台、木筏、荷叶、浮木、熔岩升降台
    for (const pl of state.stage.platforms) {
      const plx = at('platforms', pl.id, 'x', pl.x);
      const ply = at('platforms', pl.id, 'y', pl.y);
      if (plx + pl.w < visLeft - 20 || plx > visRight + 20) continue;
      const cx = plx + pl.w * 0.5 - camX;
      if (pl.kind === 'cloud') {
        sprite(bossMats[12], cx, ply + 8, pl.w + 10, 22, 1.5);
      } else if (pl.kind === 'crumble') {
        if (pl.crumble === 'gone') continue;
        const shaking = pl.crumble === 'shake';
        const jitter = shaking && motionOk ? Math.sin(visualFrame * 1.7) * 1.2 : 0;
        const cell = pl.theme === 7 ? HZ.iceCrumble : shaking || pl.crumble === 'fall' ? HZ.crumbleCracked : HZ.crumble;
        const w = pl.w + 8;
        spriteTop(hzMats[cell], cx + jitter, ply - 1, w, w, 70 / 256, 1.5);
      } else if (pl.kind === 'raft') {
        // 停靠时木筏贴近岸边水面，不插进左右泥土地砖（同时兼容旧存档）
        let left = plx;
        let right = plx + pl.w;
        const bob = motionOk ? Math.sin(visualFrame * 0.08 + (pl.startX ?? plx)) * 1.2 : 0;
        for (const seg of state.stage.segments) {
          if (seg.zone === 'bonus' || seg.y > ply + 8) continue;
          const sx1 = seg.x + seg.w;
          if (sx1 <= plx + pl.w * 0.5 && sx1 > left - 1) left = sx1 + 1;
          if (seg.x >= plx + pl.w * 0.5 && seg.x < right + 1) right = seg.x - 1;
        }
        const rw = Math.max(pl.w * 0.75, right - left);
        const rcx = (left + right) * 0.5 - camX;
        spriteTop(hzMats[HZ.raft], rcx, ply - 1 + bob, rw, rw, 96 / 256, 1.5);
      } else if (pl.kind === 'lily' || pl.kind === 'log' || pl.kind === 'lift') {
        const cell = HZ[pl.kind];
        const artTop = { lily: 86, log: 88, lift: 76 }[pl.kind] / 256;
        const w = pl.w + (pl.kind === 'lily' ? 14 : 6);
        spriteTop(hzMats[cell], cx, ply - 1 + (motionOk ? pl.bob || 0 : 0), w, w, artTop, 1.5);
      } else {
        const row = ply < 0 || pl.zone === 'bonus' ? bonusRow : rowOf(pl.theme);
        const cols = Math.max(2, Math.round(pl.w / 16));
        const cw = pl.w / cols;
        for (let c = 0; c < cols; c++) {
          const cell = c === 0 ? TILE.thinL : c === cols - 1 ? TILE.thinR : TILE.thinM;
          sprite(tileMats[row + cell], plx + c * cw + cw * 0.5 - camX, ply + 8, cw + 0.4, 16.5, 1.5);
        }
      }
    }

    // 2.5 地貌装饰（立在地面上，位于地砖之后；闪光提示隐藏蛋位置）
    for (const d of state.stage.decorations) {
      if (d.x < visLeft - 40 || d.x > visRight + 40) continue;
      const cell = DECOR_CELL[d.kind];
      if (cell === undefined) continue;
      if (d.kind === 'sparkle') {
        const tw = motionOk ? 0.75 + Math.sin(state.frame * 0.15 + d.x) * 0.25 : 1;
        sprite(decorMats[cell], d.x - camX, d.y, 14 * d.scale * tw, 14 * d.scale * tw, 2.4, { rot: motionOk ? state.frame * 0.02 : 0 });
        continue;
      }
      const size = 40 * d.scale;
      spriteBottom(decorMats[cell], d.x - camX, d.y + 3, size, size, 0.9, { flipX: d.flip });
    }

    // 2.6 云端奖励关出口彩虹门
    for (const room of state.stage.bonusRooms) {
      if (room.exitX < visLeft || room.exitX > visRight) continue;
      spriteBottom(decorMats[DECOR_CELL.gate], room.exitX - camX, room.startY + 2, 54, 54, 0.95);
    }

    // 2.7 场景机关
    drawHazards(state, camX, visLeft, visRight, motionOk, visualFrame, (hz) => at('hazards', hz.id, 'fy', hz.fy));

    // 3. 检查点路标旗（立在复活点偏左一旁、旗面高出主角头顶，避免与人物头部重叠）
    for (const cp of state.stage.checkpoints) {
      if (cp.index === 1 || cp.x < visLeft || cp.x > visRight) continue;
      spriteBottom(itemMats[19], cp.x - 16 - camX, cp.y + 1, 24, 44, 1.6);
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
      const pkx = at('pickups', pk.id, 'x', pk.x);
      const pky = at('pickups', pk.id, 'y', pk.y);
      if (pk.collected || pkx < visLeft || pkx > visRight) continue;
      if (pk.kind === 'warp') {
        sprite(auraMat, pkx - camX, pky - 2, 34, 34, 2.75);
        sprite(hzMats[HZ.warp], pkx - camX, pky, 26, 26, 2.8);
        continue;
      }
      const cell = PICKUP_CELL[pk.kind] ?? 9;
      sprite(itemMats[cell], pkx - camX, pky, 20, 20, 2.8);
    }

    // 8. 敌人
    const animBit = Math.floor(state.frame / 10) & 1;
    const fireBit = Math.floor(state.frame / 6) & 1;
    const allowFx = !reduceMotionQuery?.matches && quality === 'high';
    for (const en of state.stage.enemies) {
      const ex = at('enemies', en.id, 'x', en.x);
      const ey = at('enemies', en.id, 'y', en.y);
      if (!en.alive || ex < visLeft || ex > visRight) continue;
      const pair = ENEMY_CELL[en.type] || [0, 1];
      if (en.type === 'fire') {
        const pulse = reduceMotionQuery?.matches ? 1 : 0.92 + Math.sin(visualFrame * 0.28 + ex * 0.1) * 0.12;
        // 篝火热浪红橙警示光圈 + 火焰摇曳缩放 + 上升火星
        sprite(fireGlowMat, ex - camX, ey + 3, 36 * pulse, 28 * pulse, 2.85);
        sprite(enemyMats[pair[fireBit]], ex - camX, ey - 1, 26, 28 * (0.96 + (fireBit ? 0.08 : 0)), 3);
        if (allowFx && state.phase === 'play' && (state.frame + Math.round(en.x)) % 9 === 0) {
          particles.push({
            x: ex + (Math.random() - 0.5) * 10,
            y: ey - 8,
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
      if (en.type === 'boulder' && en.skin === 'snow') {
        sprite(hzMats[HZ.snowball], ex - camX, ey, 24, 24, 3, { rot: en.rot || 0 });
        continue;
      }
      const cell = en.type === 'frog' ? (en.vy !== 0 ? pair[1] : pair[0]) : pair[animBit];
      sprite(enemyMats[cell], ex - camX, ey, 24, 24, 3, {
        flipX: en.dir > 0,
        rot: en.rot || 0,
      });
    }

    // 9. 换头大魔王与炽焰弹
    if (state.boss) {
      const b = state.boss;
      const bossX = useLerp && prevPose.boss ? lerp(prevPose.boss.x, b.x, alpha) : b.x;
      const bossY = useLerp && prevPose.boss ? lerp(prevPose.boss.y, b.y, alpha) : b.y;
      const bx = bossX - camX;
      if (!b.defeated) {
        const bodyCell = b.hurtTimer > 0 && (b.hurtTimer & 2) ? 2 : b.telegraph > 0 ? 1 : 0;
        if (b.telegraph > 0) {
          const pulse = 36 + Math.sin(visualFrame * 0.6) * 6;
          sprite(auraMat, bx - 14, bossY - 16, pulse, pulse, 2.9);
        }
        sprite(bossMats[bodyCell], bx, bossY + 2, 46, 46, 3.2);
        const headCell = 4 + (b.headIndex % 8);
        const headBob = Math.sin(visualFrame * 0.14) * 1.5;
        sprite(bossMats[headCell], bx, bossY - 22 + headBob, 36, 36, 3.4);
      } else if (b.headFly) {
        const headX = useLerp && prevPose.boss ? lerp(prevPose.boss.headX, b.headFly.x, alpha) : b.headFly.x;
        const headY = useLerp && prevPose.boss ? lerp(prevPose.boss.headY, b.headFly.y, alpha) : b.headFly.y;
        sprite(bossMats[4 + (b.headIndex % 8)], headX - camX, headY, 36, 36, 3.6, {
          rot: b.headFly.rot,
        });
      }
      for (const shot of state.bossShots) {
        if (!shot.alive) continue;
        drawBossShot({ ...shot, x: at('shots', shot.id, 'x', shot.x), y: at('shots', shot.id, 'y', shot.y) }, camX, visualFrame);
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

    // 11. 主角投掷武器（石斧翻滚 / 红火球 + 尾迹）
    for (const pr of state.projectiles) {
      if (!pr.alive) continue;
      const cell = pr.kind === 'fireball' ? 10 : 9;
      const sz = pr.kind === 'fireball' ? 18 : 20;
      const prev = useLerp ? prevPose.projectiles.get(pr.id) : null;
      const sx = (prev ? lerp(prev.x, pr.x, alpha) : pr.x) - camX;
      const sy = prev ? lerp(prev.y, pr.y, alpha) : pr.y;
      if (pr.kind === 'fireball') sprite(fireGlowMat, sx, sy, sz * 1.35, sz * 1.35, 4.1);
      sprite(itemMats[cell], sx, sy, sz, sz, 4.2, { rot: pr.rot });
      if (allowFx && state.phase === 'play' && state.frame % 2 === 0) {
        particles.push({
          x: pr.x - pr.vx * 0.8,
          y: pr.y - pr.vy * 0.8,
          vx: -pr.vx * 0.12,
          vy: -pr.vy * 0.12,
          life: 10,
          maxLife: 10,
          size: pr.kind === 'fireball' ? 7 : 5,
          kind: 'ember',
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

    // 12.5 环境粒子（减少动效时关闭粒子）
    if (motionOk && quality === 'high') drawAmbient(themeIdx, visualFrame, camX);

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
