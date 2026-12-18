import { arenaImages, arenaView } from './course-boss-view.js';
import * as THREE from 'three';
import { actionView } from './course-action-view.js';
import { keyLit, ropeHeight } from './course-motion.js';
import { OBLIQUE, SHEAR, liftY, onSurface, projectX, viewZ } from '../../shared/courses/depth-layout.js';
import { platformY } from './physics.js';
import { coverFrame, scenePlan, shownScenes, slabLook } from './course-oblique.js';

export function courseSceneNames(id) {
  return Array.from({ length: 12 }, (_, index) => `${id}scene${index + 1}`);
}

const ART = {
  forest: ['course-hills', true, 'root'],
  mushroom: ['course-hills', false, 'bank'],
  cave: ['course-mountains', true, 'cliff'],
  snow: ['course-mountains', false, 'snow'],
  sky: ['course-heights', true, 'island'],
  castle: ['course-heights', false, 'glass'],
};
const CELLS = ['cliff','rock','snow','roof','root','stump','bank','cap',
  'island','cloud','glass','key','drum','glider','bridge','house'];
const BOUNDS = [[24,31,720,322],[24,87,720,210],[24,76,720,232],[24,36,720,311],
  [126,19,515,346],[24,34,720,315],[24,77,720,229],[88,19,592,346]];
const palette = [0xf44269,0xffb922,0x18c296,0x49aaff,0xad5edf];

export function courseImages(id) {
  const images = [ART[id][0], ...courseSceneNames(id), ...(arenaImages[id] || [])];
  if (id === 'sky') images.push('sky-glider');
  if (id === 'mushroom' || id === 'sky') images.push('windmill-tall');
  if (!['sky','castle'].includes(id)) images.push('course-ledges');
  if (['forest','sky','castle'].includes(id)) images.push('course-islands');
  return images;
}

export function courseView(game) {
  const course = game.world.course;
  const [scene, top, base] = ART[course.id];
  const background = game.textureFor(scene);
  background.repeat.y = .494;
  background.offset.y = top ? .503 : .003;
  const materials = new Map(), updates = [];
  function cell(name) {
    if (materials.has(name)) return materials.get(name);
    const index = CELLS.indexOf(name);
    const atlas = game.textureFor(index < 8 ? 'course-ledges' : 'course-islands');
    const map = atlas.clone();
    const [left, y, width, height] = BOUNDS[index - 8] || [4,4,760,376];
    map.repeat.set(width / 1536, height / 1536);
    map.offset.set((index % 2 * 768 + left) / 1536, 1 - (Math.floor(index % 8 / 2) * 384 + y + height) / 1536);
    map.needsUpdate = true;
    game.textures.push(map);
    const material = game.material(new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .1 }));
    materials.set(name, material);
    return material;
  }
  function paint(color, opacity = 1) {
    const key = color + '/' + opacity;
    if (!materials.has(key)) materials.set(key, game.material(new THREE.MeshBasicMaterial({
      color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    })));
    return materials.get(key);
  }
  function mesh(parent, geometry, material, x, y, z) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function tile(group, name, width, height, y, z = .2, x = 0) {
    const part = mesh(group, game.planeGeometry, cell(name), x, y, z);
    part.scale.set(width, height, 1);
    return part;
  }
  const disc = game.material(new THREE.CircleGeometry(1, 24));
  function dot(parent, x, y, size, color, opacity, z = -.5) {
    const part = mesh(parent, disc, paint(color, opacity), x, y, z);
    part.scale.setScalar(size);
    return part;
  }
  function stroke(group, points, radius, color, z, opacity) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const shape = game.material(new THREE.TubeGeometry(curve, 24, radius, 5, false));
    return mesh(group, shape, paint(color, opacity), 0, 0, z);
  }
  const anchored = [];
  function moveAnchor(group, x, y, z = 0, bias = 0) {
    group.userData.anchor = { x, y, z: z || 0, bias };
  }
  function applyAnchor(group, anchorZ) {
    const anchor = group.userData.anchor;
    if (!anchor) return;
    group.position.set(projectX(anchor.x, anchor.z, anchorZ), liftY(anchor.y, anchor.z), viewZ(anchor.z, anchor.bias));
  }
  const retired = new THREE.Group();
  retired.visible = false;
  game.scene.add(retired);
  function effect(x, y, z = 0, bias = 0) {
    const group = new THREE.Group();
    moveAnchor(group, x, y, z, bias);
    applyAnchor(group, game.players[0]?.z || 0);
    anchored.push(group);
    retired.add(group);
    return group;
  }
  function deck(group, p) {
    const shaped = ['sand', 'keyboard', 'key', 'drum', 'cap', 'bridge', 'cloud'].includes(p.surface);
    layTop(group, p, shaped);
    const frontZ = (p.depth || 4.8) / 2 + 0.08;
    const lipX = SHEAR * (p.depth || 4.8) / 2;
    const width = p.width * Math.hypot(1, p.slope || 0);
    const kind = p.surface;
    if (kind === 'sand') return actions.sandDeck(group, p);
    if (kind === 'house' && !p.inArena) {
      tile(group, 'house', 6, 3.6, 1.7, -1);
      tile(group, 'root', 4.3, 6, -3, -1.5);
    }
    if (kind === 'keyboard') {
      for (const dx of [-.25, .25]) tile(group, 'key', width / 2, 1.55, -.5, frontZ, dx * width + lipX);
      return;
    }
    if (kind === 'key' || kind === 'drum' || kind === 'cap') {
      const height = kind === 'key' ? 2 : p.pivot ? 4 : p.soft ? 1.9 : 2.6;
      const part = tile(group, kind, width, height, -height * .39, frontZ, lipX);
      if (kind === 'cap' && p.beat) {
        part.material = game.material(part.material.clone());
        // 保留原画的明暗和斑点，只给高处的伞盖叠一层暖黄或粉色。
        part.material.color.setRGB(1.15, p.beat % 2 ? 2.2 : .85, p.beat % 2 ? .62 : 1.8);
        if (group.userData.surface) group.userData.surface.material.color.copy(part.material.color);
      }
      if (p.spring) {
        const { side } = p.spring;
        const x = width * .3 * side;
        dot(group, x, 0, .8, 0x52244a, 1, .38);
        dot(group, x, 0, .67, 0xffe453, 1, .4);
        const arrow = stroke(group, [[-.38,0],[0,.38],[.38,0]], .12, 0x552045, .5);
        arrow.position.x = x;
        arrow.rotation.z = -side*.85;
        for (const dx of [-.3, 0, .3]) if (dx !== side*.3) dot(group, dx*width, -.22, .26, 0xfff3ce, 1, .4);
      }
      const glow = kind === 'key' && dot(group, 0, -.3, 3.6, 0xffde5a, .48);
      if (glow) {
        part.material = game.material(part.material.clone());
        glow.scale.y = 1.8;
      }
      updates.push(() => {
        if (!group.visible) return;
        if (glow) {
          glow.visible = keyLit(p, game.elapsed);
          if (p.revealAt != null && !game.isReducedMotion) {
            part.rotation.x = Math.max(0, 1 - (game.elapsed-p.revealAt)/.16) * 1.35;
          }
          if (p.inArena) part.position.y = glow.visible ? -.57 : -.78;
          part.material.color.set(glow.visible ? 0xffffff : [0xaaceff,0xb5ffeb,0xb8d6ff,0xe3baff][p.beat]);
          part.material.color.multiplyScalar(glow.visible ? 1.55 : .82);
          if (group.userData.surface) group.userData.surface.material.color.copy(part.material.color);
        }
        const age = game.elapsed - p.pressedAt;
        const press = !game.isReducedMotion && age < .4 ? Math.sin(age * 19) * Math.exp(-age * 7) * .85 : 0;
        if (p.isFlexible) part.rotation.z = -press * (p.lean || 0) * .46;
        part.scale.y = height - press;
        if (!p.inArena || !glow) part.position.y = -height * .39 - press / 2;
      });
      return;
    }
    if (kind === 'bridge') {
      tile(group, 'bridge', width + .2, 2.1, .77, frontZ, lipX);
      return;
    }
  }

  const star = new THREE.Shape();
  star.moveTo(0,.88);
  for (const [cx, cy, x, y] of [[.08,.08,.88,0],[.08,-.08,0,-.88],[-.08,-.08,-.88,0],[-.08,.08,0,.88]]) {
    star.quadraticCurveTo(cx, cy, x, y);
  }
  const sparkle = game.material(new THREE.ShapeGeometry(star));
  function addTreasureSparkles(treasure) {
    // 星光挂在宝物上，拾取、读档和离开画面时一起隐藏。
    const glints = [[-.51,.24,.21],[.4,.5,.27],[.54,-.16,.16]].map(([x,y,size]) => {
      const rim = mesh(treasure, sparkle, paint(0xb65719), x, y, .01);
      rim.scale.setScalar(size);
      mesh(rim, sparkle, paint(0xffd431), 0, 0, .02).scale.setScalar(.81);
      mesh(rim, sparkle, paint(0xfffef1), 0, 0, .04).scale.setScalar(.52);
      return { rim, size };
    });
    if (game.isReducedMotion) return;
    updates.push((player, time) => {
      if (!treasure.visible) return;
      glints.forEach(({ rim, size }, i) => {
        const pulse = .78 + .36 * Math.sin(time * 4 + treasure.position.x + i * 2.1);
        rim.scale.setScalar(size * pulse);
      });
    });
  }

  const actions = actionView(game, { effect, mesh, paint, dot, stroke, updates, sparkle, tile, moveAnchor });
  if (course.lights.length) {
    const ring = game.material(new THREE.RingGeometry(1.19, 1.245, 64));
    for (const light of course.lights) {
      const g = effect(light.x, light.y, light.z);
      mesh(g, ring, paint(0x5efaff), 0, 0, -.36);
      mesh(g, ring, paint(0x59dfff,.45), 0, 0, -.4).scale.setScalar(1.2);
      for (let i = 1; i <= 7; i++) dot(g, 0, 0, .18*i, 0xffc121, .1, -.3);
      const core = mesh(g, sparkle, paint(0xfff5a3), 0, 0, -.2);
      dot(g, 0, 0, .18, 0xffffff, 1, -.1);
      for (let i = 2; i <= 5; i++) {
        const f = i / 7;
        const y = (light.nextY - light.y)*f + 1.9*f*(1-f);
        dot(g, (light.nextX-light.x)*f, y, .19, 0xffce31, .25);
        dot(g, (light.nextX-light.x)*f, y, .11, 0xffdf72, 1);
      }
      updates.push((player, time) => {
        if (light.reversed!==undefined) g.visible = !light.off && (light.off!==undefined || !light.reversed);
        const spent = player.usedLight === light;
        core.scale.setScalar(spent ? .45 : 1 + Math.sin(time * 5) * .13);
        core.rotation.z = Math.sin(time * 3) * .12;
      });
    }
    for (const wall of course.walls) {
      const g = effect(wall.x, wall.y, wall.z);
      if (wall.inArena) continue;
      for (let i = 0; i < 5; i++) {
        const step = tile(g, 'cliff', 1.4, 2, i * 1.5 + .7, -1, Math.sin(i) * .24);
        step.rotation.z = Math.PI / 2;
      }
    }
  }

  if (course.ropes.length) {
    const pennant = new THREE.Shape();
    pennant.moveTo(-.41, 0); pennant.lineTo(.41, 0); pennant.lineTo(0, -.85); pennant.closePath();
    const flag = game.material(new THREE.ShapeGeometry(pennant));
    for (const rope of course.ropes) {
      const g = effect(rope.x, rope.y, rope.z);
      const length = rope.end - rope.x;
      const points = Array.from({ length: 17 }, (_, i) => [length*i/16, ropeHeight(rope, rope.x + length*i/16) - rope.y]);
      const cables = [stroke(g, points, .115, 0x352458, -.14), stroke(g, points, .048, 0x6698ff, -.06)]
        .map(part => {
          const position = part.geometry.attributes.position;
          return { position, rest: position.array.slice() };
        });
      let loadX = null;
      const flags = points.slice(1,-1).map(([x,y],i) => mesh(g, flag, paint(palette[i%5]), x, y, -.21));
      for (const x of [0,length]) {
        const post = mesh(g, game.planeGeometry, paint(0x713a28), x, -rope.sag, -.7);
        post.scale.set(.31, rope.sag*2 + 1, 1);
        dot(g,x,.47,.34,0xfffaff,1);
      }
      const banks = flags.map((_,i) => {
        const x = rope.x + points[i+1][0];
        return Math.max(-10,...game.platforms.filter(p => Math.abs(x-p.x) <= p.width/2 && p.y < rope.y+points[i+1][1]).map(p => p.y-rope.y));
      });
      updates.push((p,t) => {
        moveAnchor(g, rope.x, rope.y, p.rope === rope ? p.z : rope.z, 0.25);
        if (loadX !== rope.loadX) {
          loadX = rope.loadX;
          for (const {position,rest} of cables) {
            for (let j=0; j<position.count; j++) {
              const dx = rest[3*j], u = Math.max(0,Math.min(1,dx/length));
              position.setY(j,rest[3*j+1] + ropeHeight(rope,rope.x+dx) - rope.y + 4*rope.sag*u*(1-u));
            }
            position.needsUpdate = true;
          }
        }
        flags.forEach((f,i) => {
          const x = points[i+1][0];
          const hit = rope.flags?.[i+1];
          const age = game.elapsed - hit?.at;
          f.visible = (!rope.tutorial || (i+1)%4 === 0) && (!hit || (!game.isReducedMotion && age < 1.7));
          if (!f.visible) return;
          if (hit) {
            const fall = hit.y - rope.y + age*.8 - 5*age*age;
            f.position.x = x + .45*Math.sin(age*8);
            f.position.y = Math.max(banks[i], fall);
            f.rotation.z = fall > banks[i] ? age*6 + i : Math.PI*.5;
            f.scale.setScalar(Math.min(1, (1.7-age)*3));
          } else {
            f.position.y = ropeHeight(rope,rope.x+x) - rope.y;
            f.rotation.z = Math.sin(t*4 - i*.6) * .12;
          }
        });
      });
    }
  }

  if (course.winds.length) {
    for (const w of course.winds) {
      const g = effect(w.x,w.y,w.z), height = w.cross ? w.width : w.top - w.y;
        if (w.cross) {
        moveAnchor(g, w.x - w.width / 2, (w.top + w.y) / 2, w.z);
        applyAnchor(g, game.players[0]?.z || 0);
        g.rotation.z = -Math.PI/2;
      }
      if (w.side) updates.push(()=>{ g.scale.y=(w.top-w.y)/height; });
      for (let j = -1; j <= 1; j++) {
        const line = Array.from({ length: 10 }, (_, i) => [j*1.3 + Math.sin(i*.7)*.47, i*height/9]);
        stroke(g, line, .67, 0x22dddb, -2, .23);
        stroke(g, line, .062, 0xffffff, -1.4, .9);
      }
      for (let i = 0; i < 5; i++) {
        const arrow = stroke(g, [[-.36,-.36],[0,0],[.36,-.36]], .085, 0x147583, -.5);
        updates.push((p,t) => {
          const phase = (t*.48+i*.2)%1;
          arrow.position.set(Math.sin(phase*6.3)*.5 + (i%3 - 1)*1.3, phase*height, -.5);
        });
      }
    }
  }
  // 拖尾采样自固定步长运动的实际位置，停下来或减少动效时不再绘制。
  if (['snow','cave'].includes(course.id) && !game.isReducedMotion) {
    const dots = Array.from({length: 12}, (_,i) => dot(game.scene, 0, 0, .14 - .008*i,
      course.id === 'cave' ? 0xffde77 : palette[i%5], .85 - .06*i, .45));
    updates.push(p => {
      dots.forEach((part, i) => {
        const mark = p.trail?.[i];
        part.visible = !!mark;
        if (mark) part.position.set(projectX(mark.x, mark.z, p.z), liftY(mark.y + .18, mark.z), viewZ(mark.z, 0.2));
      });
    });
  }
  arenaView(game,{effect,stroke,dot,tile,updates,moveAnchor});

  const plan = scenePlan(game.world);
  const tops = new Map();
  function topPalette(surface) {
    if (course.id === 'snow' || surface === 'snow' || surface === 'ice') {
      return { fill: '#f7fbff', band: '#d5e7f6', light: '#ffffff', ink: '#3d5870', fleck: '#7eadd4', kind: 'snow', side: 0xc5d7ea };
    }
    if (course.id === 'cave' || surface === 'crystal' || surface === 'rock' || surface === 'cliff') {
      return { fill: '#5c4d9a', band: '#c4b4f0', light: '#f7fbff', ink: '#241838', fleck: '#8ec8ff', kind: 'crystal', side: 0x2e2848 };
    }
    if (course.id === 'castle' || surface === 'glass') {
      return { fill: '#f3b7d8', band: '#ffe7a0', light: '#ffffff', ink: '#4a2858', fleck: '#7ec8ff', kind: 'glass', side: 0x8d4d78 };
    }
    if (course.id === 'sky' || surface === 'island') {
      return { fill: '#f0d78a', band: '#8fd0c8', light: '#fff8d8', ink: '#3d4a38', fleck: '#e07a62', kind: 'island', side: 0xd8a15a };
    }
    return { fill: '#e6c36a', band: '#8fce55', light: '#fff6c4', ink: '#3a2a14', fleck: '#2f7a28', kind: 'grass', side: 0x8d5a32 };
  }
  function crayon(seed) {
    let state = seed || 1;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }
  function paintTop(surface) {
    const palette = topPalette(surface);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 168;
    const g = canvas.getContext('2d');
    const rand = crayon(palette.kind.length * 97 + surface.length * 13);
    g.fillStyle = palette.fill;
    g.fillRect(0, 0, 512, 168);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < 70; i++) {
      const x = rand() * 512;
      const y = rand() * 150;
      g.strokeStyle = i % 3 ? palette.band : palette.light;
      g.globalAlpha = 0.35 + rand() * 0.4;
      g.lineWidth = 3 + rand() * 7;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (rand() - 0.5) * 36, y + (rand() - 0.5) * 18, x + (rand() - 0.5) * 48, y + (rand() - 0.5) * 22);
      g.stroke();
    }
    if (palette.kind === 'grass' || palette.kind === 'island') {
      g.strokeStyle = palette.fleck;
      g.globalAlpha = 0.85;
      for (let i = 0; i < 36; i++) {
        const x = (i * 14.2 + rand() * 8) % 512;
        const y = 128 + rand() * 28;
        g.lineWidth = 2 + rand() * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x - 4, y - 10, x + (rand() - 0.6) * 10, y - 16 - rand() * 8);
        g.stroke();
      }
    } else if (palette.kind === 'crystal') {
      g.globalAlpha = 0.8;
      g.fillStyle = palette.light;
      for (let i = 0; i < 11; i++) {
        const x = 24 + rand() * 460;
        const y = 36 + rand() * 90;
        g.beginPath();
        g.moveTo(x, y - 12);
        g.lineTo(x + 9, y);
        g.lineTo(x, y + 11);
        g.lineTo(x - 9, y);
        g.fill();
      }
    } else if (palette.kind === 'glass') {
      const panes = ['#ff8ab0', '#ffe28a', '#8fd0ff', '#b48cff', '#ffd0e4'];
      for (let i = 0; i < 10; i++) {
        g.fillStyle = panes[i % panes.length];
        g.globalAlpha = 0.45;
        const x = rand() * 460;
        const y = 30 + rand() * 90;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 28, y - 8);
        g.lineTo(x + 22, y + 24);
        g.lineTo(x - 6, y + 18);
        g.fill();
      }
    } else {
      g.fillStyle = palette.light;
      g.globalAlpha = 0.55;
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.ellipse(rand() * 512, 24 + rand() * 110, 8 + rand() * 10, 3 + rand() * 4, rand(), 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 0.9;
    g.strokeStyle = palette.ink;
    g.lineWidth = 4;
    for (let i = 0; i < 18; i++) {
      const x = rand() * 500;
      const y = 8 + rand() * 150;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 8 + rand() * 18, y + (rand() - 0.5) * 10);
      g.stroke();
    }
    g.globalAlpha = 1;
    return canvas;
  }
  function paintShape(kind, beat) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const g = canvas.getContext('2d');
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const gold = beat % 2 === 1;
    if (kind === 'cap') {
      g.fillStyle = gold ? '#f2c14a' : '#e85b8c';
      g.beginPath();
      g.ellipse(256, 128, 220, 96, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = gold ? '#fff3b0' : '#fff6d8';
      for (const [x, y, r] of [[150, 100, 28], [230, 150, 22], [320, 90, 26], [360, 150, 18], [200, 80, 14], [300, 170, 16]]) {
        g.beginPath();
        g.ellipse(x, y, r, r * 0.72, 0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#5a2040';
      g.lineWidth = 10;
      g.stroke();
    } else if (kind === 'drum') {
      g.fillStyle = '#e7b15a';
      g.beginPath();
      g.ellipse(256, 128, 210, 92, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8a4b22';
      g.lineWidth = 16;
      g.stroke();
      g.fillStyle = '#fff4c4';
      g.beginPath();
      g.moveTo(256, 62);
      for (let i = 1; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5;
        const radius = i % 2 ? 22 : 52;
        g.lineTo(256 + Math.cos(angle) * radius, 128 + Math.sin(angle) * radius * 0.72);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = '#c45a28';
      g.lineWidth = 4;
      g.stroke();
    } else if (kind === 'keyboard') {
      g.fillStyle = '#f7f1e4';
      g.fillRect(16, 28, 480, 200);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#fffdf8' : '#f3efe4';
        g.fillRect(24 + i * 58, 40, 52, 170);
        g.strokeStyle = '#2a2438';
        g.lineWidth = 4;
        g.strokeRect(24 + i * 58, 40, 52, 170);
      }
      for (const i of [0, 1, 3, 4, 5]) {
        g.fillStyle = '#241c33';
        g.fillRect(62 + i * 58, 40, 28, 100);
      }
    } else if (kind === 'key') {
      g.fillStyle = '#f4f7ff';
      g.beginPath();
      g.ellipse(256, 128, 210, 78, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#2c2418';
      g.lineWidth = 8;
      g.stroke();
    } else if (kind === 'bridge') {
      g.fillStyle = '#e39a55';
      g.fillRect(8, 36, 496, 184);
      g.strokeStyle = '#6b3518';
      g.lineWidth = 6;
      for (let x = 28; x < 500; x += 42) {
        g.beginPath();
        g.moveTo(x, 42);
        g.lineTo(x + 6, 210);
        g.stroke();
      }
      g.strokeStyle = '#3d2414';
      g.lineWidth = 8;
      g.strokeRect(12, 40, 488, 176);
    } else if (kind === 'cloud') {
      g.fillStyle = '#fffef8';
      for (const [x, y, rx, ry] of [[160, 140, 90, 54], [260, 110, 120, 70], [360, 145, 90, 50], [250, 160, 150, 48]]) {
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#7eb7d8';
      g.lineWidth = 6;
      g.stroke();
    } else {
      const rand = crayon(11);
      g.fillStyle = '#f0b03a';
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#ffe08a';
      for (let i = 0; i < 40; i++) {
        g.globalAlpha = 0.45;
        g.beginPath();
        g.ellipse(rand() * 512, rand() * 256, 6 + rand() * 14, 3 + rand() * 5, rand(), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    return canvas;
  }
  function topMaterial(surface) {
    const key = `${course.id}:${surface || 'land'}`;
    if (tops.has(key)) return tops.get(key);
    const map = new THREE.CanvasTexture(paintTop(surface));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = 4;
    game.textures.push(map);
    const material = game.material(new THREE.MeshBasicMaterial({
      map, transparent: false, depthWrite: true, side: THREE.DoubleSide,
    }));
    tops.set(key, material);
    return material;
  }
  function faceHeight(kind, width) {
    if (kind === 'root' || kind === 'stump' || kind === 'branch') return 4.4;
    if (kind === 'island' || kind === 'cloud') return Math.min(5.6, Math.max(3.4, width * 0.62));
    if (kind === 'roof') return 3.2;
    if (kind === 'cliff' || kind === 'rock' || kind === 'crystal') return 3.8;
    if (kind === 'house') return 3.6;
    return Math.min(5.2, Math.max(2.6, width * 0.4));
  }
  function shapeMaterial(platform) {
    const beat = platform.beat || 0;
    const key = `shape:${platform.surface}:${beat % 2}`;
    if (tops.has(key)) return tops.get(key);
    const map = new THREE.CanvasTexture(paintShape(platform.surface, beat));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    game.textures.push(map);
    const material = game.material(new THREE.MeshBasicMaterial({
      map, transparent: true, alphaTest: 0.08, depthWrite: true, side: THREE.DoubleSide,
    }));
    tops.set(key, material);
    return material;
  }
  function sideMaterial(color) {
    const key = `side:${color}`;
    if (tops.has(key)) return tops.get(key);
    const material = game.material(new THREE.MeshBasicMaterial({
      color, side: THREE.DoubleSide, depthWrite: true,
    }));
    tops.set(key, material);
    return material;
  }
  function layTop(group, platform, keepShape) {
    const halfX = platform.width / 2;
    const halfD = (platform.depth || 4.8) / 2;
    const slope = platform.slope || 0;
    const xAt = (dx, dz) => dx - SHEAR * dz;
    const yAt = (dx, dz) => slope * dx + OBLIQUE * dz;
    const near = -halfD - 0.22;
    const far = halfD;
    const geometry = new THREE.BufferGeometry();
    const top = [];
    const push = (dx, dz) => top.push(xAt(dx, dz), yAt(dx, dz), -dz);
    for (const [dx, dz] of [[-halfX, far], [halfX, far], [halfX, near], [-halfX, far], [halfX, near], [-halfX, near]]) push(dx, dz);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
    game.resources.push(geometry);
    const rim = { cap: 0xe46a98, drum: 0xc9843a, key: 0x8eb4ff, keyboard: 0x2a2438, bridge: 0xd07a3a, cloud: 0xd7f4ff, sand: 0xe8a030 };
    const material = keepShape ? shapeMaterial(platform) : topMaterial(platform.surface);
    const topMesh = mesh(group, geometry, keepShape && (platform.beat != null || platform.surface === 'key') ? game.material(material.clone()) : material, 0, 0, 0);
    topMesh.renderOrder = 1;
    if (keepShape) group.userData.surface = topMesh;
    const wallHeight = keepShape ? 0.55 : faceHeight(platform.surface, platform.width);
    const walls = new THREE.BufferGeometry();
    const data = [];
    const corner = (dx, dz, drop) => [xAt(dx, dz), yAt(dx, dz) - drop, -dz];
    const quad = (a, b, c, d) => data.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const dx of [-halfX, halfX]) {
      quad(corner(dx, near, 0), corner(dx, far, 0), corner(dx, far, wallHeight), corner(dx, near, wallHeight));
    }
    walls.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    game.resources.push(walls);
    const side = mesh(group, walls, sideMaterial(keepShape ? (rim[platform.surface] || 0xc9843a) : topPalette(platform.surface).side), 0, 0, 0);
    side.renderOrder = 0;
    if (keepShape && platform.surface !== 'cloud') return;
    const alias = { house: 'root', branch: 'root', crystal: 'cliff' };
    const name = keepShape ? 'cloud' : alias[platform.surface] || (CELLS.includes(platform.surface) ? platform.surface : base);
    const height = keepShape ? 1.6 : faceHeight(name, platform.width);
    const overlap = keepShape ? 0.22 : 0.2;
    const face = tile(group, name, platform.width + 0.45, height, yAt(0, near) - height * (0.5 - overlap), -near + 0.02, xAt(0, near));
    face.rotation.z = Math.atan(slope);
    face.renderOrder = 3;
  }

  const backdrop = new THREE.Scene();
  function backdropMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        map: { value: null },
        fade: { value: 1 },
        repeat: { value: new THREE.Vector2(1, 1) },
        offset: { value: new THREE.Vector2(0, 0) },
      },
      toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform sampler2D map; uniform float fade; uniform vec2 repeat; uniform vec2 offset; varying vec2 vUv;',
        'void main(){',
        '  vec3 color = texture2D(map, vUv * repeat + offset).rgb;',
        '  color = mix(color, vec3(0.90, 0.94, 0.90), 0.18);',
        '  gl_FragColor = vec4(color, fade);',
        '  #include <colorspace_fragment>',
        '}',
      ].join('\n'),
      transparent: true, depthTest: false, depthWrite: false,
    });
  }
  const soften = backdropMaterial();
  const overMat = backdropMaterial();
  const baseQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), soften);
  const overQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), overMat);
  backdrop.add(baseQuad, overQuad);
  game.resources.push(soften, overMat, baseQuad.geometry);
  let indoors = false;
  function place(material, key, fade, parallax) {
    const texture = game.textureFor(key);
    const view = game.renderer.domElement;
    const frame = coverFrame(view.width / view.height, texture.image.width / texture.image.height, parallax);
    material.uniforms.map.value = texture;
    material.uniforms.fade.value = fade;
    material.uniforms.repeat.value.set(frame.repeatX, frame.repeatY);
    material.uniforms.offset.value.set(frame.offsetX, frame.offsetY);
  }
  game.courseLens.paintBackdrop = renderer => {
    renderer.setRenderTarget(null);
    if (indoors) {
      renderer.setClearColor(0x1c1634, 1);
      renderer.clear();
      return;
    }
    renderer.render(backdrop, game.courseLens.screen);
  };
  const footShadow = dot(retired, 0, 0, 1, 0x241820, 0.32, 0.48);
  updates.push(player => {
    indoors = !!player.safe?.isCave;
    const shown = shownScenes(plan, player.x, player.y, player.isGrounded);
    const parallax = Math.max(-1, Math.min(1, (player.x - shown.base.x) * 0.012));
    baseQuad.visible = !indoors;
    place(soften, shown.base.key, 1, parallax);
    overQuad.visible = !indoors && !!shown.over && shown.fade > 0.01;
    if (overQuad.visible) place(overMat, shown.over.key, shown.fade, parallax);
    let ground = player.isGrounded ? player.ground : null;
    if (!ground) {
      for (const platform of game.platforms) {
        if (platform.isEnabled === false || platform.y > player.y + 0.05 || !onSurface(platform, player.x, player.z, 0.05)) continue;
        if (!ground || platform.y > ground.y) ground = platform;
      }
    }
    footShadow.visible = !indoors && !!ground;
    if (footShadow.visible) {
      const y = player.isGrounded ? player.y : platformY(ground, player.x);
      footShadow.position.set(projectX(player.x, player.z, player.z), liftY(y, player.z) - 0.02, viewZ(player.z, 0.08));
      footShadow.scale.set(0.72, 0.2, 1);
    }
  });

  return {
    deck,
    addTreasureSparkles,
    update() {
      const time = game.isReducedMotion ? 0 : game.elapsed;
      const player = game.players[0];
      for (const update of updates) update(player, time);
      const anchorZ = player?.z || 0;
      for (const group of anchored) applyAnchor(group, anchorZ);
    },
  };
}
