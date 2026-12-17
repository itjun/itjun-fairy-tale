import * as THREE from 'three';
import { CHARACTERS, COURSE_ATTACKS } from '../game/characters.js';
import { portraitSource } from '../game/family-art.js';
import { townActor } from '../game/family-throw-view.js';
import { weaponSource } from '../game/family-fire.js';
import { width, height, scenery } from './town.js';
import { terrain, paintTextures, particles } from './paint.js';

export async function loadTown(character) {
  const names = new Set([
    ...scenery.map(o => o.name),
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

export function townView(canvas, images, character) {
  paintTextures(images);
  const actor = townActor(character, images.actor, images.weapon);
  const engine = sceneRenderer(canvas, images);
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = CHARACTERS[character].height * 74;
  const frame = { x: 0, y: 0, w: 1, h: 1 };
  function draw(id, x, y, w, h, angle = 0, opacity = 1) {
    if (
      !h ||
      x + Math.abs(w) < frame.x ||
      x - Math.abs(w) > frame.x + frame.w ||
      y + h < frame.y ||
      y - h > frame.y + frame.h
    )
      return;
    engine.draw(id, x, y, w, h, angle, opacity);
  }
  const border = [];
  for (let x = 0; x <= width; x += 180) for (const y of [-146, 4, height + 156]) border.push({ x, y });
  for (let y = 150; y < height + 215; y += 155) for (const x of [-85, width + 85]) border.push({ x, y });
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
    frame.w = Math.min(width, Math.max(890, ratio * 840));
    frame.h = Math.min(height, frame.w / ratio);
    frame.x = Math.max(-95, Math.min(width + 95 - frame.w, p.x - frame.w / 2));
    frame.y = Math.max(-265, Math.min(height + 98 - frame.h, p.y - size * 0.46 - frame.h / 2));
    const hero = actor(p, s.elapsed, isReduced);
    images.hero = hero.image;
    engine.begin(frame.x, frame.y, frame.w, frame.h);
    terrain(draw, s, t);
    for (const o of border) draw('pink', o.x, o.y - 72, 223, 192);
    for (const drop of s.drops) {
      const wave = Math.cos(t * 4 + drop.x),
        y = drop.y - 27 + wave * 4;
      const r = drop.kind === 'heart' ? 69 : 55;
      draw('pulse', drop.x, y, r + 8, r + 8, 0, 0.5);
      draw(drop.kind, drop.x, y, r, r);
      draw('glint', drop.x + 22, y - 24, 17 + wave * 7, 17 + wave * 7, t);
    }
    const entries = [...scenery, ...s.enemies].sort((a, b) => a.y - b.y);
    // 即使被围住，也要看得见孩子操纵的人物和脚下的预警圈。
    entries.push(p);
    for (const o of entries) {
      const { x, y } = o;
      if (o.name) {
        const image = images[o.name],
          height = (o.size * image.height) / image.width;
        const isHidden = p.y < y && p.y > y - height - 50 && Math.abs(p.x - x) < o.size * 0.56;
        draw('shadow', x, y + 12, o.size, Math.min(o.size / 3, 99));
        draw(o.name, x, y + o.ry * 0.72 - height / 2, o.size, height, 0, isHidden ? 0.46 : 1);
      } else if (o === p) {
        const lift = 100 * Math.sin((Math.PI * p.leap) / 0.55);
        draw('shadow', x, y, 111, 29);
        const isDim = !isReduced && p.protection > 0 && Math.cos(t * 22) > 0;
        draw(
          'hero',
          x,
          y - size * 0.48 - lift,
          hero.direction * size * hero.scale,
          size * hero.scale,
          0,
          isDim ? 0.65 : 1,
        );
        if (s.armor || p.protection > 0)
          draw('bubble', x, y - size * 0.48 - lift, size * 1.35, size * 1.35, 0, 0.9);
      } else {
        const isBoss = o.kind === 'boss';
        const id = isBoss
          ? o.warningUntil
            ? 'stomp'
            : 'boss'
          : o.hasHat
            ? 'pot'
            : o.kind === 'runner'
              ? 'runner'
              : o.id % 2
                ? 'orange'
                : 'walker';
        const h = isBoss ? 286 : o.kind === 'runner' ? 110 : 133;
        const crouch = o.kind === 'runner' && o.warningUntil ? 0.7 : 1;
        const stride = isReduced || o.stun || o.warningUntil ? 0 : Math.sin(o.walk * 0.076);
        draw('shadow', x, y, h * 0.69, h * 0.19);
        draw(
          id,
          x,
          y - (h * crouch) / 2 - Math.abs(stride) * 9,
          (o.facing * h * images[id].width) / images[id].height,
          h * crouch,
          stride * 0.09,
          o.flash ? 0.53 : 1,
        );
        if (o.stun)
          for (let i = 0; i < 3; i++)
            draw('star', x + 43 * Math.cos(t * 5 + i * 2), y - h - 8 + 14 * Math.sin(t * 5 + i * 2), 24, 24);
        if (o.flash) draw('glint', x, y - h / 2, 78, 78);
      }
    }
    for (const q of s.shots) {
      const w = character === 'sister' ? 134 : character === 'little' ? 90 : 78;
      const angle = character === 'mom' ? 0 : isReduced ? 0 : t * 13;
      const y = q.y - 72;
      if (!isReduced)
        for (let i = 1; i <= 3; i++)
          draw(
            'glint',
            q.x - 23 * i * Math.cos(q.angle),
            y - 23 * i * Math.sin(q.angle),
            25 - i * 5,
            25 - i * 5,
            angle,
            0.78,
          );
      draw('weapon', q.x, y, w, (w * images.weapon.height) / images.weapon.width, angle);
    }
    if (!isReduced) particles(draw, s);
    engine.end();
  }
  return { render, dispose: engine.dispose };
}
