import { arenaImages, arenaView } from './course-boss-view.js';
import * as THREE from 'three';
import { actionView } from './course-action-view.js';
import { keyLit, ropeHeight } from './course-motion.js';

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
  const images = [ART[id][0], ...(arenaImages[id] || [])];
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
  function effect(x, y) {
    const group = new THREE.Group();
    group.position.set(x, y, 0);
    game.scene.add(group);
    return group;
  }
  function deck(group, p) {
    const width = p.width * Math.hypot(1, p.slope || 0);
    const kind = p.surface;
    if (kind === 'sand') return actions.sandDeck(group, p);
    if (kind === 'house' && !p.inArena) {
      tile(group, 'house', 6, 3.6, 1.7, -1);
      tile(group, 'root', 4.3, 6, -3, -1.5);
    }
    if (kind === 'keyboard') {
      for (const dx of [-.25, .25]) tile(group, 'key', width / 2, 1.55, -.5, .2, dx * width);
      return;
    }
    if (kind === 'key' || kind === 'drum' || kind === 'cap') {
      const height = kind === 'key' ? 2 : p.pivot ? 4 : p.soft ? 1.9 : 2.6;
      const part = tile(group, kind, width, height, -height * .39);
      if (kind === 'cap' && p.beat) {
        part.material = game.material(part.material.clone());
        // 保留原画的明暗和斑点，只给高处的伞盖叠一层暖黄或粉色。
        part.material.color.setRGB(1.15, p.beat % 2 ? 2.2 : .85, p.beat % 2 ? .62 : 1.8);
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
      tile(group, 'bridge', width + .2, 2.1, .77);
      return;
    }
    const alias = { house: 'root', branch: 'root', crystal: 'cliff' };
    const name = alias[kind] || (CELLS.includes(kind) ? kind : base);
    const thin = ['branch','house','crystal','roof'].includes(kind) || width < 4;
    const height = thin ? (kind === 'roof' ? 3.1 : 1.6) : Math.min(width * .54, 5.7);
    const lip = name === 'stump' ? .2 : name === 'bank' ? .11 : .046;
    tile(group, name, width + .15, height, height * (lip - .5));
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

  const actions = actionView(game, { effect, mesh, paint, dot, stroke, updates, sparkle, tile });
  if (course.lights.length) {
    const ring = game.material(new THREE.RingGeometry(1.19, 1.245, 64));
    for (const light of course.lights) {
      const g = effect(light.x, light.y);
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
      const g = effect(wall.x, wall.y);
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
      const g = effect(rope.x, rope.y);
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
      const g = effect(w.x,w.y), height = w.cross ? w.width : w.top - w.y;
      if (w.cross) {
        g.position.set(w.x - w.width/2, (w.top+w.y)/2, 0);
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
        if (mark) part.position.set(mark.x, mark.y + .18, .45);
      });
    });
  }
  arenaView(game,{effect,stroke,dot,tile,updates});
  return {
    deck,
    addTreasureSparkles,
    update() {
      const time = game.isReducedMotion ? 0 : game.elapsed;
      for (const update of updates) update(game.players[0], time);
    },
  };
}
