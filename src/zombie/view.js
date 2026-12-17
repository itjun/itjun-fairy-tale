import * as THREE from 'three';
import { CHARACTERS, COURSE_ATTACKS } from '../game/characters.js';
import { portraitSource } from '../game/family-art.js';
import { townActor } from '../game/family-throw-view.js';
import { weaponSource } from '../game/family-fire.js';
import { width, height, centers, distance } from './town.js';
import { streetView } from './scenery.js';
import { miniMap } from './radar.js';
import { terrain, paintTextures, particles, signposts } from './paint.js';

export async function loadTown(character) {
  const names = new Set([
    'pink',
    'cottage',
    'clock',
    'flowers',
    'apples',
    'hay',
    'lamp',
    'coach',
    'wheel',
    'train',
    'paving',
    'bridge',
    'bounce',
    'bell',
    'walker',
    'orange',
    'runner',
    'boss',
    'pot',
    'stomp',
  ]);
  const sources = Object.fromEntries([...names].map(name => [name, './town/' + name + '.webp']));
  for (let i = 0; i < 10; i++) sources['area' + i] = './town/valley/' + i + '.webp';
  for (let i = 0; i < 9; i++) sources['prop' + i] = './town/valley/prop' + i + '.webp';
  for (const name of ['frog', 'drummer', 'door', 'cat']) sources[name] = './town/valley/' + name + '.webp';
  Object.assign(sources, {
    actor: './assets/' + portraitSource(character) + '.webp',
    weapon: weaponSource(COURSE_ATTACKS[character]),
    heart: './assets/collectible-heart.webp',
    star: './assets/collectible-star.webp',
    bubble: './assets/magic-bubble.webp',
  });
  const images = {};
  await Promise.all(
    Object.entries(sources).map(async ([name, src]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      images[name] = img;
    }),
  );
  return images;
}

// 共享一个几何体。每个平面独立变换，按脚底顺序叠放，镜头之外不提交。
function sceneRenderer(canvas, images) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) return paperRenderer(canvas, images);
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: false, antialias: true });
  renderer.setClearColor(0x91bc79);
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100);
  camera.position.z = 10;
  const scene = new THREE.Scene(),
    plane = new THREE.PlaneGeometry(1, 1);
  const textures = {},
    pool = [];
  let used = 0;
  function texture(id) {
    if (!textures[id]) {
      const map = new THREE.Texture(images[id]);
      map.colorSpace = THREE.SRGBColorSpace;
      if (id === 'hero') {
        map.generateMipmaps = false;
        map.minFilter = THREE.LinearFilter;
      }
      map.needsUpdate = true;
      textures[id] = map;
    }
    return textures[id];
  }
  return {
    resize(w, h) {
      renderer.setSize(w, h, false);
    },
    begin(x, y, w, h) {
      used = 0;
      camera.left = x;
      camera.right = x + w;
      camera.top = -y;
      camera.bottom = -y - h;
      camera.updateProjectionMatrix();
      if (textures.hero) textures.hero.needsUpdate = true;
    },
    draw(id, x, y, w, h, angle, opacity) {
      if (!pool[used]) {
        const mesh = new THREE.Mesh(
          plane,
          new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }),
        );
        mesh.renderOrder = used;
        pool.push(mesh);
        scene.add(mesh);
      }
      const mesh = pool[used++];
      mesh.visible = true;
      mesh.position.set(x, -y, 0);
      mesh.scale.set(w, h, 1);
      mesh.rotation.z = -angle;
      mesh.material.map = texture(id);
      mesh.material.opacity = opacity;
    },
    end() {
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const m of pool) m.material.dispose();
      for (const t of Object.values(textures)) t.dispose();
      plane.dispose();
      renderer.dispose();
    },
  };
}

// 无硬件加速的浏览器也使用同一份绘制队列和物理时钟。
function paperRenderer(canvas, images) {
  const c = canvas.getContext('2d');
  return {
    resize(w, h) {
      canvas.width = w;
      canvas.height = h;
    },
    begin(x, y, w, h) {
      c.resetTransform();
      c.fillStyle = '#91bc79';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.scale(canvas.width / w, canvas.height / h);
      c.translate(-x, -y);
    },
    draw(id, x, y, w, h, angle, opacity) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.globalAlpha = opacity;
      if (w < 0) c.scale(-1, 1);
      c.drawImage(images[id], -Math.abs(w) / 2, -h / 2, Math.abs(w), h);
      c.restore();
    },
    end() {},
    dispose() {},
  };
}

// 先旋转地面坐标，再沿屏幕方向抬高，保证人物、头顶箭头与脚下阴影在同一条线上。
export function townLayer(engine, frame, rotation) {
  const midX = frame.x + frame.w / 2,
    midY = frame.y + frame.h / 2;
  const c = Math.cos(rotation),
    sine = Math.sin(rotation);
  function draw(id, x, y, w, h, angle = 0, opacity = 1, offsetX = 0, offsetY = 0) {
    const dx = x - midX,
      dy = y - midY;
    const u = dx * c + dy * sine + offsetX,
      v = dy * c - dx * sine + offsetY;
    const margin = (Math.abs(w) + h) * 0.55;
    if (!h || Math.abs(u) > frame.w / 2 + margin || Math.abs(v) > frame.h / 2 + margin) return;
    engine.draw(id, midX + u, midY + v, w, h, angle, opacity);
  }
  function ground(id, x, y, w, h, angle = 0, opacity = 1) {
    draw(id, x, y, w, h, angle - rotation, opacity);
  }
  function sprite(id, point, dx, dy, w, h, angle, opacity) {
    draw(id, point.x, point.y, w, h, angle, opacity, dx, dy);
  }
  return { ground, sprite, depth: (a, b) => (a.y - b.y) * c - (a.x - b.x) * sine };
}

export function townView(canvas, images, character) {
  paintTextures(images);
  const verges = streetView(images);
  const actor = townActor(character, images.actor, images.weapon);
  const engine = sceneRenderer(canvas, images);
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = CHARACTERS[character].height * 53;
  const frame = { x: 0, y: 0, w: 1, h: 1 };
  const radar = miniMap(canvas.parentElement.querySelector('.town-radar'));
  function render(s) {
    const p = s.player,
      t = isReduced ? 0 : s.elapsed;
    const ratio = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const pixel = Math.min(devicePixelRatio, 1.7, 2160 / Math.max(canvas.clientWidth, canvas.clientHeight));
    const w = Math.round(canvas.clientWidth * pixel),
      h = Math.round(canvas.clientHeight * pixel);
    if (!w || !h) return;
    if (w !== canvas.width || h !== canvas.height) {
      engine.resize(w, h);
    }
    frame.w = Math.min(width, Math.max(1130, ratio * 1090));
    frame.h = Math.min(height, frame.w / ratio);
    const center = centers.find(o => distance(o, p) < 1150);
    const bias = center?.x ? Math.max(0, 0.85 - distance(center, p) / 1150) : 0;
    frame.x = p.x - frame.w / 2 + (center ? bias * (center.x - p.x) : 0);
    frame.y = p.y - size * 0.25 - frame.h / 2 + (center ? bias * (center.y - p.y) : 0);
    const { ground, sprite, depth } = townLayer(engine, frame, s.angle);
    const hero = actor(p, s.elapsed, isReduced);
    images.hero = hero.image;
    engine.begin(frame.x, frame.y, frame.w, frame.h);
    terrain(ground, sprite, s, t, () => {
      verges(sprite, p, Math.hypot(frame.w, frame.h) / 2 + 550, depth);
    });
    signposts(sprite, s);
    radar(s);
    for (const drop of s.drops) {
      const wave = Math.cos(t * 4 + drop.x),
        y = -27 + wave * 4;
      const r = drop.kind === 'heart' ? 69 : 55;
      sprite('pulse', drop, 0, y, r + 8, r + 8, 0, 0.5);
      sprite(drop.kind, drop, 0, y, r, r);
      sprite('glint', drop, 22, y - 24, 17 + wave * 7, 17 + wave * 7, t);
    }
    const entries = [...s.enemies].sort(depth);
    // 即使被围住，也要看得见孩子操纵的人物和脚下的预警圈。
    entries.push(p);
    for (const o of entries) {
      if (o === p) {
        const lift = 100 * Math.sin((Math.PI * p.leap) / 0.55);
        const centerY = -size * 0.48 - lift;
        sprite('marker', p, 0, 0, 95, 52);
        sprite('arrow', p, 0, -size - 19 - lift, 59, 38);
        const isDim = !isReduced && p.protection > 0 && Math.cos(t * 22) > 0;
        sprite('hero', p, 0, centerY, hero.direction * size * hero.scale, size * hero.scale, 0, isDim ? 0.65 : 1);
        if (s.armor || p.protection > 0)
          sprite('bubble', p, 0, centerY, size * 1.35, size * 1.35, 0, 0.9);
      } else {
        const isBoss = o.kind === 'boss';
        const id = isBoss
          ? o.warningUntil
            ? 'stomp'
            : 'boss'
          : ['door', 'frog', 'drummer'].includes(o.kind)
            ? o.kind
            : o.hasHat
              ? 'pot'
              : o.kind === 'runner'
                ? 'runner'
                : o.id % 2
                  ? 'orange'
                  : 'walker';
        const h = isBoss ? 243 : o.kind === 'runner' ? 92 : 108;
        const crouch = o.kind === 'runner' && o.warningUntil ? 0.7 : 1;
        const stride = isReduced || o.stun || o.warningUntil ? 0 : Math.sin(o.walk * 0.076);
        sprite('shadow', o, 0, 0, h * 0.69, h * 0.19);
        sprite(
          id,
          o,
          0,
          -(h * crouch) / 2 - Math.abs(stride) * 9,
          (o.facing * h * images[id].width) / images[id].height,
          h * crouch,
          stride * 0.09,
          o.flash ? 0.53 : 1,
        );
        if (o.kind === 'drummer' && !o.stun) {
          const pulse = (t % 1) * 390 + 62;
          sprite('pulse', o, 0, 0, pulse, pulse * 0.74, 0, 1 - (t % 1));
        }
        if (o.stun)
          for (let i = 0; i < 3; i++)
            sprite(
              'star',
              o,
              43 * Math.cos(t * 5 + i * 2),
              -h - 8 + 14 * Math.sin(t * 5 + i * 2),
              24,
              24,
            );
        if (o.flash) sprite('glint', o, 0, -h / 2, 78, 78);
      }
    }
    for (const q of s.shots) {
      const w = character === 'sister' ? 134 : character === 'little' ? 90 : 78;
      const angle = character === 'mom' ? 0 : isReduced ? 0 : t * 13;
      const heading = q.angle - s.angle;
      if (!isReduced)
        for (let i = 1; i <= 3; i++)
          sprite(
            'glint',
            q,
            -23 * i * Math.cos(heading),
            -58 - 23 * i * Math.sin(heading),
            25 - i * 5,
            25 - i * 5,
            angle,
            0.78,
          );
      sprite('weapon', q, 0, -58, w, (w * images.weapon.height) / images.weapon.width, angle);
    }
    if (!isReduced) particles(sprite, s);
    engine.end();
  }
  return { render, dispose: engine.dispose };
}
