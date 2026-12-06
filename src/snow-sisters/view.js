// Three.js 4:3 正交彩笔舞台渲染器：绘制 50 层地形、斜坡、角色/怪物/雪球动画、Boss 战、尖刺天花板、道具与飘字。

import * as THREE from 'three';
import { WALL_LEFT, WALL_RIGHT, WORLD_THEMES, getFloor } from './floors.js';
import { BOUNCE_SQUASH, buildLiveFloor } from './gimmicks.js';
import { INK_WIDTH, SNOW_PEAK_ROW, TEXTURE_LAST_ROW, platformTiles, slopeClips, slopeInk, slopeStrip } from './slopes.js';

const BASE = './snow-sisters/';

// 画质：默认「最高」（像素比最高 3、全部特效）；「标准」只在个别机器掉帧时手动降档，从不自动降。
export const QUALITY_KEY = 'garden-snow-sisters-quality';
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

// 画布贴图按 4 倍像素绘制（逻辑尺寸不变），放大到大屏仍然清晰。
const CANVAS_SCALE = 4;
function makeCanvasTex(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = width * CANVAS_SCALE;
  c.height = height * CANVAS_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paint(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createSnowView(host, onResize) {
  let quality = readQuality();
  const reduceMotionQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.localClippingEnabled = true; // 坡道两端按平台裁齐要用裁剪面
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, quality === 'high' ? 3 : 1.5);
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label', '小雪人姐妹彩笔冒险战场');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 256, 240, 0, 0.1, 20);
  camera.position.z = 5;

  const plane = new THREE.PlaneGeometry(1, 1);
  const loader = new THREE.TextureLoader();
  const textures = new Set();
  const materials = new Map();
  const popupKeys = [];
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
  // 带透明边的彩笔图：上传时预乘 alpha，避免缩小或各向异性过滤时边缘发黑。
  const withAlpha = (tex) => {
    tex.premultiplyAlpha = true;
    return tex;
  };

  function material(key, tex, transparent = true, extra = {}) {
    const m = new THREE.MeshBasicMaterial({
      map: tex,
      transparent,
      depthWrite: false,
      depthTest: false,
      premultipliedAlpha: Boolean(tex.premultiplyAlpha),
      ...extra,
    });
    materials.set(key, m);
    return m;
  }

  // 图集按格取样；每格四周收进 0.3%，高倍缩小时 mipmap 不会串到相邻格子的颜色。
  const CELL_INSET = 0.003;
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

  // 同一贴图的半透明版本，供粒子淡出使用（按 6 档量化，避免材质无限增长）。
  function fadedKey(key, alpha) {
    const level = Math.max(1, Math.min(6, Math.round(alpha * 6)));
    if (level >= 6) return key;
    const fk = `${key}@${level}`;
    if (!materials.has(fk)) {
      const base = materials.get(key);
      if (!base) return key;
      materials.set(
        fk,
        new THREE.MeshBasicMaterial({
          map: base.map,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          premultipliedAlpha: base.premultipliedAlpha,
          blending: base.blending,
          opacity: level / 6,
        }),
      );
    }
    return fk;
  }

  let used = 0;
  function draw(key, x, y, width, height = width, rotation = 0) {
    const mat = materials.get(key);
    if (!mat) return null;
    let mesh = meshes[used];
    if (!mesh) {
      mesh = new THREE.Mesh(plane, mat);
      scene.add(mesh);
      meshes.push(mesh);
    }
    mesh.material = mat;
    mesh.position.set(x, 240 - y, 0);
    mesh.scale.set(width, height, 1);
    mesh.rotation.z = -rotation;
    mesh.renderOrder = used++;
    mesh.visible = true;
    return mesh;
  }

  function popupMaterial(text, color) {
    const key = `pop:${text}:${color}`;
    if (!materials.has(key)) {
      if (popupKeys.length > 40) {
        const old = popupKeys.shift();
        const om = materials.get(old);
        if (om) {
          om.map?.dispose();
          om.dispose();
          materials.delete(old);
        }
      }
      // 先量字宽，长中文（开场提示、一球全灭等）不被 192 画布裁掉。
      const measure = document.createElement('canvas').getContext('2d');
      measure.font = 'bold 28px "LXGW WenKai", "PingFang SC", sans-serif';
      const textW = Math.ceil(measure.measureText(text).width);
      const width = Math.max(192, textW + 36);
      const height = 48;
      const tex = makeCanvasTex(width, height, (g) => {
        g.font = 'bold 28px "LXGW WenKai", "PingFang SC", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 7;
        g.strokeStyle = '#152038';
        g.strokeText(text, width / 2, height / 2);
        g.fillStyle = color;
        g.fillText(text, width / 2, height / 2);
      });
      textures.add(tex);
      material(key, tex, true);
      popupKeys.push(key);
    }
    return key;
  }

  // 平台：彩笔雪顶冰台按宽度平铺，同一宽度档共用一份材质。
  let bankBase = null;
  const BANK_TILE_WIDTH = 36; // 9 格高时贴图的原始宽度（4∶1）
  function bankKeyOf(width) {
    const repeat = platformTiles(width);
    const key = 'bank' + repeat;
    if (!materials.has(key)) {
      const tex = bankBase.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(repeat, 1);
      tex.needsUpdate = true;
      material(key, own(tex), true);
    }
    return key;
  }

  // 斜坡：和平台同一张冰台贴图，但每条坡道有自己的裁剪面（按两端接到的平台裁齐）。
  function slopeKeyOf(length, clips) {
    const key = 'slope' + length.toFixed(2) + ':' + clips.map((c) => c.nx + ',' + c.ny + ',' + c.c).join(';');
    if (!materials.has(key)) {
      const tex = bankBase.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, length / BANK_TILE_WIDTH), 1);
      tex.needsUpdate = true;
      // 裁剪面用世界坐标：游戏坐标 y 向下，世界坐标 y = 240 - y。
      const planes = clips.map((c) => new THREE.Plane(new THREE.Vector3(c.nx, -c.ny, 0), c.c + 240 * c.ny));
      material(key, own(tex), true, { clippingPlanes: planes });
    }
    return key;
  }

  // 雪顶轮廓：贴图每一列最上面一行不透明像素。补墨线时顶端跟着端面那一列的雪顶走，不会戳出雪面。
  const SNOW_SCAN_ROWS = 420; // 雪顶扇贝都在贴图最上面这一段里
  let snowRows = null;
  function snowRowAt(u) {
    if (!snowRows) {
      const img = bankBase?.image;
      const width = img?.width || 0;
      // 贴图还没加载好：先按雪顶最高的一行算，下次再算，不能把兜底值存下来。
      if (!width) return SNOW_PEAK_ROW;
      snowRows = new Uint16Array(width).fill(SNOW_PEAK_ROW);
      try {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = Math.min(SNOW_SCAN_ROWS, img.height);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        for (let x = 0; x < width; x++) {
          let y = 0;
          while (y < c.height && d[(y * width + x) * 4 + 3] < 128) y++;
          snowRows[x] = y;
        }
      } catch {
        // 读不到贴图像素就按雪顶最高的一行算。
      }
    }
    const n = snowRows.length;
    return snowRows[Math.min(n - 1, Math.floor((((u % 1) + 1) % 1) * n))];
  }

  // 冰块底边：贴图每一列最下面一行不透明像素。补墨线时底端跟着端面那一列的底边走，不会画进空白里。
  let lastRows = null;
  function lastRowAt(u) {
    if (!lastRows) {
      const img = bankBase?.image;
      const width = img?.width || 0;
      // 贴图还没加载好：先按冰块底边最下面的一行算，下次再算，不能把兜底值存下来。
      if (!width) return TEXTURE_LAST_ROW;
      lastRows = new Uint16Array(width).fill(TEXTURE_LAST_ROW);
      try {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = img.height;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        for (let x = 0; x < width; x++) {
          let y = c.height - 1;
          while (y >= 0 && d[(y * width + x) * 4 + 3] < 128) y--;
          lastRows[x] = y;
        }
      } catch {
        // 读不到贴图像素就按冰块底边最下面的一行算。
      }
    }
    const n = lastRows.length;
    return lastRows[Math.min(n - 1, Math.floor((((u % 1) + 1) % 1) * n))];
  }

  // 墨线：和平台贴图的描边同色的细线，补在被裁开的边上（裁剪面切过贴图的地方没有描边）。
  const INK_COLOR = '#151d31';
  function inkLine(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.5) return;
    if (!materials.has('ink')) {
      material(
        'ink',
        makeCanvasTex(4, 4, (g) => {
          g.fillStyle = INK_COLOR;
          g.fillRect(0, 0, 4, 4);
        }),
        false,
      );
    }
    draw('ink', (x1 + x2) / 2, (y1 + y2) / 2, len + INK_WIDTH, INK_WIDTH, Math.atan2(y2 - y1, x2 - x1));
  }

  // 机关平台长条：1 列 × 5 行，每行一种机关（碎冰、升降台、传送带、弹簧云、岩浆），横向重复平铺。
  let gimmickTilesBase = null;
  const GIMMICK_ROW = { crumble: 0, move: 1, conveyor: 2, bounce: 3, lava: 4 };
  // vFrom / vTo：只取这一格从上往下的一段（占整格高度的比例），默认取整格。
  // uFrom / uTo：只取这一格从左往右的一段（占整格宽度的比例），默认取整格。
  function gimmickKeyOf(row, width, vFrom = CELL_INSET, vTo = 1 - CELL_INSET, uFrom = 0, uTo = 1) {
    const repeat = Math.max(1, Math.round((width / BANK_TILE_WIDTH) * 4) / 4);
    const key = 'gt' + row + ':' + repeat + ':' + vFrom + ':' + vTo + ':' + uFrom + ':' + uTo;
    if (!materials.has(key)) {
      const tex = gimmickTilesBase.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(repeat * (uTo - uFrom), (vTo - vFrom) / 5);
      tex.offset.set(uFrom, (4 - row) / 5 + (1 - vTo) / 5);
      tex.needsUpdate = true;
      material(key, own(tex), true);
    }
    return key;
  }

  // 取某一格里的左半格（小史莱姆一格画了两只，单独一只时只用左半）。
  function subTile(key, tex, cols, rows, index, uFrac) {
    const u = 1 / cols;
    const v = 1 / rows;
    const tile = own(tex.clone());
    tile.repeat.set(u * uFrac * (1 - 2 * CELL_INSET), v * (1 - 2 * CELL_INSET));
    tile.offset.set((index % cols) * u + u * CELL_INSET, (rows - 1 - Math.floor(index / cols)) * v + v * CELL_INSET);
    tile.needsUpdate = true;
    material(key, tile, true);
  }

  // 墙：16 × 16 世界单位一块，宽高按半块取整，同一尺寸共用一份材质。
  let wallBase = [];
  function wallKeyOf(themeId, width, height) {
    const rx = Math.max(0.5, Math.round((width / 16) * 2) / 2);
    const ry = Math.max(0.5, Math.round((height / 16) * 2) / 2);
    const key = `wall${themeId}:${rx}x${ry}`;
    if (!materials.has(key)) {
      const tex = wallBase[themeId - 1].clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.needsUpdate = true;
      material(key, own(tex), true);
    }
    return key;
  }

  let observer;
  function dispose() {
    observer?.disconnect();
    for (const m of materials.values()) m.dispose();
    for (const t of textures) t.dispose();
    plane.dispose();
    renderer.domElement.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  try {
    const [chars, enemies, bosses, items, titleImg, endingImg, bankImg, enemiesExtra, gimmickSpritesImg, gimmickTilesImg, ...fields] = await Promise.all([
      loader.loadAsync(BASE + 'characters.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'enemies.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'bosses.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'items.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'title.webp').then(own),
      loader.loadAsync(BASE + 'ending.webp').then(own),
      loader.loadAsync(BASE + 'platform-bank.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'enemies-extra.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'gimmick-sprites.webp').then(withAlpha).then(own),
      loader.loadAsync(BASE + 'gimmick-tiles.webp').then(withAlpha).then(own),
      ...Array.from({ length: 5 }, (_, i) => loader.loadAsync(BASE + 'field-' + (i + 1) + '.webp').then(own)),
    ]);

    tileAtlas('p', chars, 5, 4);
    tileAtlas('e', enemies, 5, 4);
    tileAtlas('b', bosses, 4, 4);
    tileAtlas('i', items, 5, 4);
    tileAtlas('x', enemiesExtra, 3, 4);
    tileAtlas('g', gimmickSpritesImg, 3, 2);
    gimmickTilesBase = gimmickTilesImg;
    subTile('x11a', enemiesExtra, 3, 4, 11, 0.5);

    material('titleBg', titleImg, false);
    material('endingBg', endingImg, false);
    fields.forEach((tex, i) => material('field' + (i + 1), tex, false));
    bankBase = bankImg;

    // 五个世界的彩笔砖墙：小块纹理，按墙的尺寸重复铺开。
    wallBase = await Promise.all(
      WORLD_THEMES.map((wt) => loader.loadAsync(BASE + 'wall-' + wt.id + '.webp').then(own)),
    );

    // 雪球包裹渐冻半透明雪堆与特效贴图
    material(
      'frost',
      own(
        makeCanvasTex(64, 64, (g) => {
          g.fillStyle = 'rgba(232, 248, 255, 0.78)';
          g.strokeStyle = '#152038';
          g.lineWidth = 5;
          g.beginPath();
          g.arc(32, 32, 26, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }),
      ),
      true,
    );
    material(
      'hurtRing',
      own(
        makeCanvasTex(64, 64, (g) => {
          g.strokeStyle = '#ffe566';
          g.lineWidth = 6;
          g.beginPath();
          g.arc(32, 32, 26, 0, Math.PI * 2);
          g.stroke();
        }),
      ),
      true,
    );
    material(
      'shuriken',
      own(
        makeCanvasTex(48, 48, (g) => {
          g.fillStyle = '#212b45';
          g.strokeStyle = '#d4e8ff';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(24, 4);
          g.lineTo(30, 18);
          g.lineTo(44, 24);
          g.lineTo(30, 30);
          g.lineTo(24, 44);
          g.lineTo(18, 30);
          g.lineTo(4, 24);
          g.lineTo(18, 18);
          g.closePath();
          g.fill();
          g.stroke();
        }),
      ),
      true,
    );
    material(
      'orb',
      own(
        makeCanvasTex(48, 48, (g) => {
          g.fillStyle = '#ff6d38';
          g.strokeStyle = '#fff2a6';
          g.lineWidth = 4;
          g.beginPath();
          g.arc(24, 24, 15, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }),
      ),
      true,
    );
    // 云朵怪的雨滴：蓝水滴加深色描边
    material(
      'drop',
      own(
        makeCanvasTex(24, 32, (g) => {
          g.beginPath();
          g.moveTo(12, 3);
          g.bezierCurveTo(19, 12, 21, 17, 21, 21);
          g.arc(12, 21, 9, 0, Math.PI, false);
          g.bezierCurveTo(3, 17, 5, 12, 12, 3);
          g.closePath();
          g.fillStyle = '#5ec4ff';
          g.strokeStyle = '#152038';
          g.lineWidth = 3;
          g.fill();
          g.stroke();
        }),
      ),
      true,
    );
    material(
      'warpGlow',
      own(
        makeCanvasTex(64, 64, (g) => {
          g.strokeStyle = '#ff98eb';
          g.lineWidth = 6;
          g.beginPath();
          g.arc(32, 32, 26, 0, Math.PI * 2);
          g.stroke();
        }),
      ),
      true,
    );

    // 特效贴图：脚下软阴影、雪团、彩笔雪花、金色星星与加色光晕。
    const radial = (w, h, stops) =>
      makeCanvasTex(w, h, (g) => {
        g.translate(w / 2, h / 2);
        g.scale(1, h / w);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
        for (const [at, color] of stops) grad.addColorStop(at, color);
        g.fillStyle = grad;
        g.fillRect(-w / 2, -w / 2, w, w);
      });
    material('shadow', own(radial(64, 32, [[0, 'rgba(18,28,58,0.55)'], [0.6, 'rgba(18,28,58,0.28)'], [1, 'rgba(18,28,58,0)']])), true);
    material('puff', own(radial(48, 48, [[0, 'rgba(255,255,255,0.95)'], [0.55, 'rgba(236,247,255,0.7)'], [1, 'rgba(236,247,255,0)']])), true);
    for (const [name, rgb] of [
      ['glowGold', '255,210,70'],
      ['glowRed', '255,80,70'],
      ['glowCyan', '90,210,255'],
      ['glowPink', '255,130,200'],
      ['glowWhite', '255,255,255'],
    ]) {
      material(name, own(radial(64, 64, [[0, `rgba(${rgb},0.85)`], [0.45, `rgba(${rgb},0.35)`], [1, `rgba(${rgb},0)`]])), true, { blending: THREE.AdditiveBlending });
    }
    material(
      'flake',
      own(
        makeCanvasTex(32, 32, (g) => {
          g.translate(16, 16);
          for (const [color, width] of [['#3b5a9a', 4.6], ['#ffffff', 2.4]]) {
            g.strokeStyle = color;
            g.lineWidth = width;
            for (let i = 0; i < 3; i++) {
              g.rotate(Math.PI / 3);
              g.beginPath();
              g.moveTo(-11, 0);
              g.lineTo(11, 0);
              g.moveTo(-6, -4);
              g.lineTo(-9.5, 0);
              g.lineTo(-6, 4);
              g.moveTo(6, -4);
              g.lineTo(9.5, 0);
              g.lineTo(6, 4);
              g.stroke();
            }
          }
        }),
      ),
      true,
    );
    material(
      'spark',
      own(
        makeCanvasTex(32, 32, (g) => {
          g.translate(16, 16);
          g.beginPath();
          for (let i = 0; i < 8; i++) {
            const r = i % 2 === 0 ? 14 : 4.6;
            const a = (Math.PI / 4) * i - Math.PI / 2;
            g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          g.closePath();
          g.fillStyle = '#ffe36b';
          g.strokeStyle = '#152038';
          g.lineWidth = 3;
          g.fill();
          g.stroke();
        }),
      ),
      true,
    );
    // 冰圆月弯刀：冰蓝月牙，深描边加白芯，飞的时候会跟着方向转。
    material(
      'shotCrescent',
      own(
        makeCanvasTex(48, 48, (g) => {
          g.translate(24, 24);
          g.lineJoin = 'round';
          g.lineCap = 'round';
          const drawMoon = (fill, stroke, width) => {
            g.beginPath();
            g.arc(2, 0, 17, -2.35, 2.35, false);
            g.arc(9, 0, 11.5, 2.15, -2.15, true);
            g.closePath();
            g.fillStyle = fill;
            g.strokeStyle = stroke;
            g.lineWidth = width;
            g.fill();
            g.stroke();
          };
          drawMoon('#d8f4ff', '#152038', 4.2);
          drawMoon('#9adfff', '#7fd6ff', 2.2);
          g.beginPath();
          g.arc(0, -2, 6, -1.2, 0.6, false);
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2.4;
          g.stroke();
        }),
      ),
      true,
    );
    // 旧雪片贴图留着给背景飘雪用。
    material(
      'shotFlake',
      own(
        makeCanvasTex(40, 40, (g) => {
          g.translate(20, 20);
          g.lineCap = 'round';
          for (const [color, width] of [['#152038', 8], ['#7fd6ff', 4.8], ['#ffffff', 2.2]]) {
            g.save();
            g.strokeStyle = color;
            g.lineWidth = width;
            for (let i = 0; i < 3; i++) {
              g.rotate(Math.PI / 3);
              g.beginPath();
              g.moveTo(-15, 0);
              g.lineTo(15, 0);
              g.moveTo(-8, -5);
              g.lineTo(-12, 0);
              g.lineTo(-8, 5);
              g.moveTo(8, -5);
              g.lineTo(12, 0);
              g.lineTo(8, 5);
              g.stroke();
            }
            g.restore();
          }
        }),
      ),
      true,
    );
  } catch (err) {
    dispose();
    throw err;
  }

  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (width && height) {
      renderer.setPixelRatio(pixelRatio());
      renderer.setSize(width, height, false);
      camera.left = 0;
      camera.right = 256;
      camera.top = 240;
      camera.bottom = 0;
      camera.updateProjectionMatrix();
      onResize?.(256);
    }
  };
  observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  // 冰盾兵刚挡掉雪片后的十几帧用举盾姿势
  const blockUntil = new Map();
  function enemySpriteIndex(e, frame) {
    const tick = Math.floor(frame / 8) % 2;
    switch (e.kind) {
      case 'goblin':
        return e.rollTimer > 0 ? 2 : tick;
      // 新小怪用新图集（x0～x11）：冰盾兵、弹簧怪、云朵怪、分身史莱姆
      case 'shield':
        return (blockUntil.get(e.id) || 0) > frame ? 'x2' : 'x' + tick;
      case 'springer':
        return e.onGround ? 'x5' : e.vy < 0 ? 'x4' : 'x3';
      case 'cloud':
        return e.aiTimer % 110 > 100 ? 'x8' : 'x' + (6 + tick);
      case 'slime':
        return 'x' + (9 + tick);
      case 'slimeSmall':
        return 'x11a';
      case 'yellowMonkey':
        return 3 + tick;
      case 'fireSpitter':
        return 5 + (e.aiTimer % 115 > 95 ? 1 : 0);
      case 'tornado':
        return e.spinTimer > 0 ? 8 : 7;
      case 'fireYeti':
        return 9 + (e.aiTimer % 130 > 110 ? 1 : 0);
      case 'ogre':
        return e.chargeTimer > 0 ? 12 : 11;
      case 'blueBat':
        return 13 + tick;
      case 'sumo':
        return 15;
      case 'bonusKun':
        return 16 + tick;
      case 'pumpkin':
        return 18;
      case 'ghost':
        return 19;
      case 'togera':
        return 'b2';
      case 'bombJoe':
        return 'b5';
      case 'beep':
        return 'b9';
      case 'pangPang':
        return 'b12';
      default:
        return 0;
    }
  }

  // ───────────────────────── 高清特效（只做视觉，不改任何游戏状态） ─────────────────────────
  const particles = [];
  const MAX_PARTICLES = 900;
  const seen = { frame: -1, floor: -1, enemies: new Map(), balls: new Map(), items: new Map(), players: new Map(), bosses: new Map() };
  let shiftX = 0;
  let shiftY = 0;
  const motionOn = () => !reduceMotionQuery?.matches;
  const density = () => (quality === 'high' ? 1 : 0.5);

  function emit(p) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ rot: 0, vr: 0, g: 0, grow: 0, vx: 0, vy: 0, ...p, max: p.life });
  }

  function burst(x, y, { count = 10, keys = ['puff'], speed = 1.4, up = 0.6, life = 26, size = 7, g = 0.06, grow = 0 }) {
    const n = Math.max(1, Math.round(count * density()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      emit({
        key: keys[i % keys.length],
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - up,
        g,
        life: life * (0.7 + Math.random() * 0.6),
        size: size * (0.7 + Math.random() * 0.6),
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.3,
        grow,
      });
    }
  }

  const snowBurst = (x, y, count = 12) => burst(x, y, { count, keys: ['puff', 'flake', 'puff'], speed: 1.5, size: 7, grow: 0.5 });
  const sparkBurst = (x, y, count = 8) => burst(x, y, { count, keys: ['spark', 'glowGold'], speed: 1.9, up: 0.9, life: 30, size: 6, g: 0.07 });
  // 每位玩家每次出手只爆一次手部火花（同一模拟帧只记一次，避免重复渲染时重复爆）。
  const lastFireFlash = new WeakMap();

  /** 比较上一拍与这一拍的状态，把「被打倒、落地、起跳、拾取、受击」变成粒子。 */
  function stepEffects(s) {
    if (s.frame < seen.frame || s.floor !== seen.floor) {
      particles.length = 0;
      for (const m of [seen.enemies, seen.balls, seen.items, seen.players, seen.bosses]) m.clear();
      seen.frame = s.frame;
      seen.floor = s.floor;
    }
    const steps = Math.min(4, s.frame - seen.frame);
    if (steps <= 0) return;
    seen.frame = s.frame;
    if (!motionOn()) {
      particles.length = 0;
      return;
    }

    for (let t = 0; t < steps; t++) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.g;
        p.vx *= 0.985;
        p.rot += p.vr;
        if (--p.life <= 0) particles.splice(i, 1);
      }
    }

    const enemies = new Map();
    for (const e of s.enemies) enemies.set(e.id, { x: e.x, y: e.y, kind: e.kind });
    for (const [id, e] of seen.enemies) {
      if (!enemies.has(id)) {
        snowBurst(e.x, e.y - 9, 14);
        sparkBurst(e.x, e.y - 9, 6);
      }
    }
    seen.enemies = enemies;

    const balls = new Map();
    for (const b of s.snowballs) {
      balls.set(b.id, { x: b.x, y: b.y });
      if (b.state === 'rolling' && s.frame % 3 === 0) {
        emit({ key: 'puff', x: b.x - Math.sign(b.vx || 1) * 7, y: b.y - 1, vx: -Math.sign(b.vx || 1) * 0.25, vy: -0.15, g: -0.004, life: 18, size: 6, grow: 0.8 });
      }
    }
    for (const [id, b] of seen.balls) if (!balls.has(id)) snowBurst(b.x, b.y - 9, 18);
    seen.balls = balls;

    const items = new Map();
    for (const it of s.items) items.set(it.id, { x: it.x, y: it.y, life: it.life });
    for (const [id, it] of seen.items) if (!items.has(id) && it.life > 3) sparkBurst(it.x, it.y - 8, 9);
    seen.items = items;

    const players = new Map();
    for (const p of s.players) {
      if (!p.active) continue;
      const before = seen.players.get(p.id);
      players.set(p.id, { onGround: p.onGround, state: p.state });
      if (!before) continue;
      if (before.onGround && !p.onGround && p.state === 'alive') burst(p.x, p.y, { count: 4, keys: ['puff'], speed: 0.7, up: 0.1, life: 16, size: 6, grow: 0.7 });
      if (!before.onGround && p.onGround && p.state === 'alive') burst(p.x, p.y - 1, { count: 7, keys: ['puff', 'flake'], speed: 1.1, up: 0.5, life: 20, size: 6, grow: 0.7 });
      if (before.state === 'alive' && p.state !== 'alive') snowBurst(p.x, p.y - 8, 18);
    }
    seen.players = players;

    for (const shot of s.shots) {
      if (s.frame % 2 === 0) emit({ key: 'glowCyan', x: shot.x, y: shot.y, life: 8, size: shot.r > 5 ? 9 : 7, grow: -0.5 });
    }

    if (s.boss) {
      s.boss.units.forEach((u, idx) => {
        const before = seen.bosses.get(idx);
        const alive = u.hp > 0;
        if (before) {
          if (u.hurtTimer > before.hurt) sparkBurst(u.x, u.y - 22, 7);
          if (before.alive && !alive) {
            snowBurst(u.x, u.y - 22, 30);
            sparkBurst(u.x, u.y - 22, 22);
            emit({ key: 'glowGold', x: u.x, y: u.y - 22, life: 28, size: 70, grow: 1.4 });
          }
        }
        seen.bosses.set(idx, { hurt: u.hurtTimer, alive });
      });
    } else {
      seen.bosses.clear();
    }
  }

  /** BOSS 出招前的预告强度 0～1：对应引擎里各 BOSS 的出招周期，只读不改。 */
  function bossWarn(kind, u) {
    const ramp = (m, from, len) => (m >= from ? Math.min(1, (m - from) / len) : 0);
    if (kind === 'lizard') return u.onGround ? ramp(u.timer % 120, 94, 26) : 0;
    if (kind === 'frog') return ramp(u.timer % 175, 143, 32);
    if (kind === 'birds') {
      if (u.diveTimer > 0) return 0;
      const every = Math.max(150, 260 - (u.phase || 0) * 40);
      return ramp(u.timer % every, every - 30, 30);
    }
    if (kind === 'bigNose') return u.onGround ? ramp(u.timer % 110, 84, 26) : 0;
    if (kind === 'bubbleStatues') return ramp(u.timer % 120, 88, 32);
    return 0;
  }

  // 背景远近两层缓慢飘落的彩笔雪花；位置只由游戏帧数决定，暂停时静止。
  const FLAKES = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 97.3) % 256,
    y: (i * 53.7) % 240,
    z: i % 3,
    sway: 4 + (i % 5) * 1.6,
    phase: i * 1.7,
  }));
  function drawFlakes(frame, near) {
    const count = quality === 'high' ? FLAKES.length : 12;
    for (let i = 0; i < count; i++) {
      const f = FLAKES[i];
      if ((f.z === 2) !== near) continue;
      const speed = [0.2, 0.32, 0.5][f.z];
      const y = (f.y + frame * speed) % 250;
      const x = (f.x + Math.sin(frame * 0.018 + f.phase) * f.sway + 256) % 256;
      const size = [3.4, 4.6, 6.4][f.z];
      draw(near ? fadedKey('flake', 0.7) : fadedKey('flake', 0.5), x, y - 5, size, size, frame * 0.01 * (f.z + 1) + f.phase);
    }
  }

  // 读档后到第一次逻辑步之前还没有活地图：按层临时建一份，只用于画。
  const fallbackLives = new Map();
  function fallbackLive(fDef) {
    let live = fallbackLives.get(fDef.floor);
    if (!live) {
      live = buildLiveFloor(fDef);
      fallbackLives.set(fDef.floor, live);
    }
    return live;
  }

  function frame(s) {
    used = 0;

    if (!s) {
      draw('titleBg', 128, 120, 256, 240);
      for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
      renderer.render(scene, camera);
      return;
    }

    if (s.phase === 'ending') {
      draw('endingBg', 128, 120, 256, 240);
      draw('i19', 128, 134, 48, 48);
      draw('p0', 76, 152, 24, 24);
      draw('p10', 180, 154, -22, 22);
      for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
      renderer.render(scene, camera);
      return;
    }

    const fDef = getFloor(s.floor);
    const tId = fDef.theme;

    stepEffects(s);

    // 背景：略放大，随角色左右上下缓慢错位，远景雪花慢慢飘。
    const live = s.players.filter((p) => p.active && p.state === 'alive');
    const moving = motionOn() && live.length > 0;
    const avgX = moving ? live.reduce((a, p) => a + p.x, 0) / live.length : 128;
    const avgY = moving ? live.reduce((a, p) => a + p.y, 0) / live.length : 120;
    shiftX += ((-(avgX - 128) / 128) * 4.2 - shiftX) * 0.06;
    shiftY += (((avgY - 120) / 120) * 3 - shiftY) * 0.06;
    const zoom = motionOn() ? 1.07 : 1;
    draw('field' + tId, 128 + shiftX, 120 + shiftY, 256 * zoom, 240 * zoom);
    if (motionOn()) drawFlakes(s.frame, false);

    // 两侧塔墙
    draw(wallKeyOf(tId, WALL_LEFT, 232), WALL_LEFT / 2, 124, WALL_LEFT, 232);
    draw(wallKeyOf(tId, 256 - WALL_RIGHT, 232), WALL_RIGHT + (256 - WALL_RIGHT) / 2, 124, 256 - WALL_RIGHT, 232);

    // 内墙阻挡
    for (const w of fDef.walls) {
      draw(wallKeyOf(tId, w.x2 - w.x1, w.y2 - w.y1), (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, w.x2 - w.x1, w.y2 - w.y1);
    }

    // 平台砖块：只画活地图（它已经包含普通平台和机关平台），和物理读的是同一份。
    const liveMap = s.live || fallbackLive(fDef);
    for (const pl of liveMap.platforms) {
      const w = pl.x2 - pl.x1;
      const cx = (pl.x1 + pl.x2) / 2;
      if (pl.gimmick === 'crumble') {
        // 碎冰：塌掉后不画；快塌时左右抖。
        if (pl.state === 'gone') continue;
        const shake = pl.state === 'shaking' && motionOn() ? Math.sin(s.frame * 1.7) * 0.7 : 0;
        draw(gimmickKeyOf(GIMMICK_ROW.crumble, w), cx + shake, pl.y + 3.5, w, 11);
      } else if (pl.gimmick === 'move') {
        draw(gimmickKeyOf(GIMMICK_ROW.move, w), cx, pl.y + 3.5, w, 11);
      } else if (pl.gimmick === 'conveyor') {
        // 传送带：箭头朝推动方向，dir 为负时整条左右翻过来；箭头顺着推的方向滚动。
        const key = gimmickKeyOf(GIMMICK_ROW.conveyor, w);
        const mat = materials.get(key);
        // 贴图往左移还是往右移由绘制时的翻转决定：两种朝向都让偏移递减，箭头就都顺着推力走。
        if (mat && motionOn()) mat.map.offset.x = 1 - ((s.frame * 0.012) % 1);
        draw(key, cx, pl.y + 3.5, pl.conveyor < 0 ? -w : w, 11);
      } else if (pl.gimmick === 'bounce') {
        // 弹簧云：贴图这一格从上到下是云朵、弹簧波浪线、底边线，云朵左右也只占中间一段。
        // 只取云朵这一段（0.25～0.55 高、0.113～0.895 宽）铺满整条平台，三朵云正好对齐平台两端，
        // 不会出现悬空的半朵。画面横向比纵向多拉伸 1.25 倍，云高按这个比例补回来才和设计稿一样；
        // 云底压在雪顶下沿，云顶高出落脚线；被踩下去先压扁、再弹高一点、最后回正。
        const full = Math.min(8, Math.max(4.5, w * 0.13));
        const k = pl.squash > 0 && motionOn() ? pl.squash / BOUNCE_SQUASH : 0;
        const amt = k * Math.cos(k * Math.PI * 2);
        const h = full * (1 - 0.42 * amt);
        const top = pl.y + 2.1 - full + (full - h) * 0.6;
        draw(gimmickKeyOf(GIMMICK_ROW.bounce, BANK_TILE_WIDTH, 0.25, 0.55, 0.113, 0.895), cx, top + h / 2, w * (1 + 0.06 * amt), h);
      } else {
        // 只画厚一点（雪顶略高出落脚线），碰撞仍以 pl.y 为准。
        draw(bankKeyOf(w), cx, pl.y + 3.5, w, 11);
      }
    }

    // 斜坡：厚冰坡贴在落脚线下方，雪沿在可踩的一侧；两端按接到的平台裁齐，不压在平台上。
    for (const sl of fDef.slopes) {
      const strip = slopeStrip(sl);
      draw(slopeKeyOf(strip.length, slopeClips(fDef, sl)), strip.cx, strip.cy, strip.length, strip.thickness, strip.angle);
      for (const ln of slopeInk(fDef, sl, snowRowAt, lastRowAt)) inkLine(ln.x1, ln.y1, ln.x2, ln.y2);
    }

    // 岩浆：冒泡的橙红表面，贴着落脚线往下画。
    for (const lv of liveMap.lavas) {
      const w = lv.x2 - lv.x1;
      const key = gimmickKeyOf(GIMMICK_ROW.lava, w);
      const mat = materials.get(key);
      if (mat && motionOn()) mat.map.offset.x = (s.frame * 0.006) % 1; // 慢慢流动
      draw(key, (lv.x1 + lv.x2) / 2, lv.y + 1, w, 14);
    }

    // 风口：漏斗口朝气流方向；雪花被气流吹着从漏斗口一直飞到气流尽头，铺满整个风口宽度，
    // 每片雪花身后拖一小段白气，看得出风往哪边吹、有多快；减少动态效果时只留静止的雪花。
    for (const wd of liveMap.winds) {
      const vertical = Math.abs(wd.ay) >= Math.abs(wd.ax);
      const dx = vertical ? 0 : Math.sign(wd.ax) || 1;
      const dy = vertical ? Math.sign(wd.ay) || -1 : 0;
      const cx = (wd.x1 + wd.x2) / 2;
      const cy = (wd.y1 + wd.y2) / 2;
      const bx = vertical ? cx : dx > 0 ? wd.x1 + 6 : wd.x2 - 6;
      const by = vertical ? (dy < 0 ? wd.y2 - 6 : wd.y1 + 6) : cy;
      const rot = Math.atan2(dy, dx) + Math.PI / 2;
      draw('g0', bx, by, 26, 26, rot);
      const span = Math.max(10, (vertical ? wd.y2 - wd.y1 : wd.x2 - wd.x1) - 19);
      const n = 12;
      for (let i = 0; i < n; i++) {
        const u = motionOn() ? (s.frame * 0.012 + i / n) % 1 : (i + 0.5) / n;
        const along = 13 + u * span;
        const side = ((i % 4) - 1.5) * 10 + (motionOn() ? Math.sin(s.frame * 0.09 + i * 1.7) * 2 : 0);
        const px = bx + dx * along + (vertical ? side : 0);
        const py = by + dy * along + (vertical ? 0 : side);
        const alpha = Math.min(1, Math.sin(Math.PI * u) * 1.6);
        if (motionOn()) draw(fadedKey('puff', 0.5 * alpha), px - dx * 7, py - dy * 7, vertical ? 5 : 16, vertical ? 16 : 5, 0);
        draw(fadedKey('flake', alpha), px, py, i % 2 ? 6 : 5, i % 2 ? 6 : 5, s.frame * 0.02 + i);
      }
    }

    // 喷火口：小火山坐在落脚点上；预警时发红光并冒出感叹号，喷火时换成喷发造型。
    for (const j of liveMap.jets) {
      draw(j.state === 'on' ? 'g5' : 'g1', j.x, j.y - 9, 30, 30);
      if (j.state === 'warn') {
        draw(fadedKey('glowRed', 0.5 + 0.4 * Math.sin(s.frame * 0.5)), j.x, j.y - 14, 32, 32);
        draw(popupMaterial('!', '#ff5a4e'), j.x, j.y - 30, 18, 18);
      }
    }

    // 开场过场：阿奇奇大魔王掠走双胞胎公主；1P 只出场姐姐，2P 姐妹同屏。
    if (s.phase === 'intro') {
      const lift = Math.max(0, 150 - s.introTimer) * 0.45;
      const isCoop = s.mode === 2 || s.players[1]?.active;
      draw('b15', 128, 92 - lift, 44, 44);
      draw('i19', 128, 134 - lift, 34, 34);
      if (isCoop) {
        draw('p4', 86, 206, 22, 22);
        draw('p14', 170, 206, -22, 22);
      } else {
        draw('p4', 128, 206, 24, 24);
      }
      const tip = isCoop ? '救出双胞胎公主！' : '救出被抓走的公主！';
      const pop = popupMaterial(tip, '#ffe67b');
      const tipW = Math.min(220, 28 + tip.length * 18);
      draw(pop, 128, 174, tipW, 28);
      for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
      renderer.render(scene, camera);
      return;
    }

    // 50 层下降尖刺天花板
    if (s.boss?.kind === 'bubbleStatues') {
      for (let x = 24; x <= 232; x += 36) {
        draw('i18', x, s.boss.spikeY - 6, 36, 20);
      }
    }

    // 道具与战利品
    for (const it of s.items) {
      if (it.life < 60 && Math.floor(it.life / 5) % 2 === 1) continue;
      let key = 'i5';
      if (it.kind === 'red') key = 'i0';
      else if (it.kind === 'blue') key = 'i1';
      else if (it.kind === 'yellow') key = 'i2';
      else if (it.kind === 'green') key = 'i3';
      else if (it.kind === 'snowHead') key = 'i4';
      else if (it.kind === 'sushi') key = it.tier < 3 ? 'i5' : it.tier < 7 ? 'i6' : 'i7';
      else if (it.kind === 'money10k') key = 'i8';
      else if (it.kind === 'money20k') key = 'i9';
      else if (it.kind === 'warp') key = 'i9';
      else if (it.kind === 'sundae') key = 'i11';
      else if (['pie', 'milk', 'burger'].includes(it.kind)) key = 'i10';

      const glow = it.kind === 'red' ? 'glowRed' : it.kind === 'blue' ? 'glowCyan' : it.kind === 'green' ? 'glowWhite' : 'glowGold';
      draw(fadedKey(glow, 0.5 + 0.2 * Math.sin(s.frame * 0.12 + it.id)), it.x, it.y - 8, 26, 26);
      if (it.kind === 'warp') {
        draw('warpGlow', it.x, it.y - 8, 22 + Math.sin(s.frame * 0.2) * 3);
      }
      draw('shadow', it.x, it.y + 0.5, 12, 4);
      draw(key, it.x, it.y - 8, 17, 17);
    }

    // 敌人弹幕与地面残火
    for (const h of s.hazards) {
      if (h.kind === 'shuriken') draw('shuriken', h.x, h.y - 4, 11, 11, s.frame * 0.35);
      else if (h.kind === 'firePatch') {
        draw(fadedKey('glowRed', 0.5 + 0.2 * Math.sin(s.frame * 0.3 + h.id)), h.x, h.y - 9, 30, 30);
        draw('i14', h.x, h.y - 8, 16, 16);
      }
      else if (h.kind === 'trapBubble') draw('i15', h.x, h.y - 6, 18, 18);
      else if (h.kind === 'blast') draw('hurtRing', h.x, h.y - 6, 28, 28);
      else if (h.kind === 'jet') draw('g2', h.x, h.y - 1, s.frame % 4 < 2 ? 18 : 16, 17);
      else if (h.kind === 'rain') draw('drop', h.x, h.y - 2, 8, 11);
      else draw('orb', h.x, h.y - 5, 11, 11);
    }

    // Boss 本体：出招前身体蓄力抖动、脚下红光预告、头顶出现感叹号。
    if (s.boss) {
      for (const u of s.boss.units) {
        if (u.hp <= 0) continue;
        let bIdx = 0;
        let size = 56;
        if (s.boss.kind === 'lizard') bIdx = u.onGround ? 0 : 1;
        else if (s.boss.kind === 'frog') bIdx = u.timer % 175 > 140 ? 4 : 3;
        else if (s.boss.kind === 'birds') {
          bIdx = 6 + (u.phase || 0);
          size = 52;
        } else if (s.boss.kind === 'bigNose') {
          bIdx = s.timeMode ? 11 : 10;
          size = 54;
        } else if (s.boss.kind === 'bubbleStatues') {
          bIdx = u.side === 'left' ? 13 : 14;
          size = 54;
        }
        const warn = bossWarn(s.boss.kind, u);
        const wobble = warn > 0 && motionOn() ? Math.sin(s.frame * 0.9) * 0.9 * warn : 0;
        const cy = u.y - size * 0.44;
        if (s.boss.kind !== 'birds' && u.onGround !== false) draw('shadow', u.x, u.y + 1, size * 0.9, size * 0.28);
        if (warn > 0) {
          draw(fadedKey('glowRed', 0.4 + 0.5 * warn), u.x, cy, size * (1.15 + 0.5 * warn), size * (1.15 + 0.5 * warn));
          draw(popupMaterial('!', '#ff5a4e'), u.x, u.y - size * 0.98, 20, 20);
        }
        draw('b' + bIdx, u.x + wobble, cy, u.dir < 0 ? size : -size, size * (1 - 0.05 * warn));
        if (u.hurtTimer > 0) draw('hurtRing', u.x, cy, size * 0.95, size * 0.95);
      }
    }

    // 冰盾兵举盾：刚挡掉一发雪片（引擎弹出「当!」）后的十几帧用举盾姿势。
    for (const pop of s.popups) {
      if (pop.text !== '当!') continue;
      for (const e of s.enemies) {
        if (e.kind === 'shield' && Math.abs(e.x - pop.x) < 14 && Math.abs(e.y - 18 - pop.y) < 22) blockUntil.set(e.id, s.frame + 14);
      }
    }

    // 敌怪（含半结冰雪堆罩与 Bonus Kun 字母标识）
    for (const e of s.enemies) {
      const raw = enemySpriteIndex(e, s.frame);
      const key = typeof raw === 'string' ? raw : 'e' + raw;
      const size = e.kind === 'cloud' ? 24 : e.kind === 'slime' ? 22 : e.kind === 'slimeSmall' ? 15 : e.kind === 'shield' ? 20 : 18;
      const sx = e.dir >= 0 ? size : -size;
      if (e.kind !== 'blueBat' && e.kind !== 'ghost' && e.kind !== 'cloud' && e.onGround !== false) draw('shadow', e.x, e.y + 0.5, 15, 4.5);
      draw(key, e.x, e.y - size / 2, sx, size);
      if (e.snow > 0) {
        const sc = (8 + (e.snow / 9) * 11) * (size / 18);
        draw('frost', e.x, e.y - size / 2, sc, sc);
      }
      if (e.kind === 'bonusKun' && e.letter) {
        draw(popupMaterial(e.letter, '#ffffff'), e.x, e.y - 22, 34, 14);
      }
    }

    // 雪球（白 / 1P 蓝连锁 / 2P 红连锁）
    for (const ball of s.snowballs) {
      if (ball.state === 'still' && ball.thaw < 90 && Math.floor(ball.thaw / 5) % 2 === 1) continue;
      // 彩虹雪球：姐妹合击踢飞的那颗
      const size = ball.rainbow ? 21 : 19;
      const key = ball.rainbow ? 'g3' : ball.color === 'p1' ? 'i12' : ball.color === 'p2' ? 'i13' : 'p19';
      const rot = ball.state === 'rolling' ? (s.frame * (ball.vx >= 0 ? 0.25 : -0.25)) : 0;
      draw('shadow', ball.x, ball.y + 0.5, 17, 5);
      draw(key, ball.x, ball.y - 9, size, size, rot);
    }

    // 雪花弹丸：跟着飞的方向轻微转动
    for (const shot of s.shots) {
      const sz = shot.r > 5 ? 17 : 14;
      const rot = Math.atan2(shot.vy, shot.vx || shot.dir || 1) + s.frame * 0.2;
      draw('shotFlake', shot.x, shot.y, sz, sz, rot);
    }

    // 近景雪花先画。盖在脸上会让姐妹看起来一闪一闪。
    if (motionOn()) drawFlakes(s.frame, true);

    // 玩家 1P 姐姐（红裙）& 2P 妹妹（紫裙）
    for (const p of s.players) {
      if (!p.active || p.state === 'dead') continue;
      if (p.invuln > 0 && Math.floor(p.invuln / 4) % 2 === 1 && p.state === 'alive') continue;
      const base = p.id === 1 ? 0 : 10;
      const facing = p.dir >= 0 ? 1 : -1;
      let cell = 0;
      let tilt = 0; // 弧度，正值向身后倾（相对朝向）
      let bob = 0; // 走路时身体轻微起伏
      if (p.state === 'dying') {
        cell = p.id === 1 ? (p.deathTimer > 28 ? 7 : 8) : 7;
      } else if (p.state === 'downed') {
        cell = 7; // 躺着等姐妹来救
      } else if (p.giantTimer > 0) {
        cell = Math.floor(s.frame / 8) % 2 === 0 ? 5 : 6;
      } else if (p.throwPose > 0) {
        // 出手三段：蓄力后仰（待机图）→ 前探伸手（伸手图）→ 收回站直。总长与 throwPose 计时一致。
        const phase = 8 - p.throwPose;
        if (phase < 3) {
          cell = 0;
          tilt = 0.16;
        } else if (phase < 6) {
          cell = 4;
          tilt = -0.08;
        } else {
          cell = 0;
          tilt = -0.02;
        }
        if (phase === 0 && motionOn() && lastFireFlash.get(p) !== s.frame) {
          lastFireFlash.set(p, s.frame);
          burst(p.x + facing * 10, p.y - 16, { count: 5, keys: ['spark', 'glowGold', 'puff'], speed: 1.1, up: 0.3, life: 14, size: 5, g: 0.04 });
        }
      } else if (!p.onGround) {
        cell = 3;
      } else if (Math.abs(p.vx) > 0.2) {
        const step = Math.floor(s.frame / 8);
        cell = step % 2 === 0 ? 1 : 2;
        bob = motionOn() ? Math.abs(Math.sin((s.frame / 8) * Math.PI)) * 1.2 : 0;
      }
      const size = p.giantTimer > 0 ? 38 : 26;
      const w = facing * size;
      if (p.onGround) draw('shadow', p.x, p.y + 0.5, size * 0.8, size * 0.24);
      draw('p' + (base + cell), p.x, p.y - size * 0.45 - bob, w, size, tilt * facing);
      if (p.ridingBallId != null) {
        draw('hurtRing', p.x, p.y - 9, 22, 22);
      }
    }

    // 特效粒子留在角色前面，落地和击倒的雪团仍能看见。
    if (motionOn()) {
      for (const pt of particles) {
        const t = pt.life / pt.max;
        const size = Math.max(0.5, pt.size * (1 + pt.grow * (1 - t)));
        draw(fadedKey(pt.key, Math.min(1, t * 2)), pt.x, pt.y, size, size, pt.rot);
      }
    }

    // 加分/奖命/提示飘字（按字数加宽，避免中文被挤扁裁切）
    for (const pop of s.popups) {
      const key = popupMaterial(pop.text, pop.color);
      if (pop.fixed) {
        // 开场横幅（层名、机关提示）：按文字实际宽度画，长句子不被挤扁
        const img = materials.get(key)?.map?.image;
        const aspect = img && img.width ? img.width / img.height : 4;
        draw(key, pop.x, pop.y, Math.min(244, 15 * aspect), 15);
      } else {
        const popW = Math.max(76, 20 + String(pop.text).length * 12);
        draw(key, pop.x, pop.y, popW, 18);
      }
    }

    // 救援雪人飘在倒地的姐妹上方，招呼另一位姐妹过来碰一下。
    // 画在飘字之后：头顶有「姐妹来救我!」时，雪人不会被字盖住。
    for (const p of s.players) {
      if (!p.active || p.state !== 'downed') continue;
      const bobY = motionOn() ? Math.sin(s.frame * 0.12) * 2 : 0;
      draw('g4', p.x + 13, p.y - 24 + bobY, 20, 20);
    }

    for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
    renderer.render(scene, camera);
  }

  function setQuality(next) {
    quality = next === 'standard' ? 'standard' : 'high';
    writeQuality(quality);
    resize();
  }

  return { frame, dispose, setQuality, getQuality: () => quality };
}
