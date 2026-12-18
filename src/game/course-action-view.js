import * as THREE from 'three';
import { SHEAR, liftY, projectX, viewZ } from '../../shared/courses/depth-layout.js';
import { sandHeight, windSpeed } from './course-actions.js';
import { ropeHeight } from './course-motion.js';

export function actionView(game, { effect, mesh, paint, dot, stroke, updates, sparkle, tile, moveAnchor }) {
  const course = game.world.course;
  const isStill = game.isReducedMotion;
  const ink = 0x352654;
  function shape(points) {
    return game.material(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)))));
  }
  function strip(group, x, y, w, h, color, z, opacity = 1) {
    const part = mesh(group, game.planeGeometry, paint(color, opacity), x, y, z);
    part.scale.set(w, h, 1);
    return part;
  }

  // 沿岸的高度逐渐降到水面，避免画出悬在空中的矩形水池。
  function pool(group, width, depth, color, rim, z) {
    const waves = Array.from({ length: Math.ceil(width*2)+1 }, (_,i) =>
      [Math.min(width, i*.5), .13*Math.sin(i*.85) + .07*Math.cos(i*1.31)]);
    const bottom = waves.map(([x]) => [x, -depth*Math.min(1, x/5, (width-x)/5) + .08*Math.sin(x)]).reverse();
    mesh(group, shape([...waves,...bottom]), paint(color,.87),0,0,z);
    for (let i=1;i<=3;i++) {
      const inset = 1.8*i;
      const path = waves.filter(([x]) => x>inset && x<width-inset).map(([x,h]) => [x,h - .65*i + .21*Math.sin(x*.6+i)]);
      stroke(group,path,.18,0x37cbe5,z+.1,.4);
    }
    stroke(group,waves,.16,0x51dbee,z+.15);
    stroke(group,waves,.075,rim,z+.22);
  }

  function depthAt(x, y) {
    let best = 0, score = Infinity;
    for (const platform of game.platforms) {
      if (Math.abs(x - platform.x) > platform.width / 2 + 6) continue;
      const dy = Math.abs(y - platform.y);
      if (dy < score) { score = dy; best = platform.z || 0; }
    }
    return best;
  }
  function waterfall(x, y, h, width, z = depthAt(x, y)) {
    const group = effect(x, y, z);
    tile(group,course.id==='forest'?'root':'cliff',width*2.7,3.3,h+.35,-3.4);
    strip(group, 0, h/2, width, h, 0x5de8ff, -3, .68);
    const drops = [];
    for (let i = 0; i < 12; i++) {
      const dx = (i/11 - .5) * width;
      strip(group, dx, h/2, .08 + .12*(i%3), h, 0xdcffff, -2.9, .4);
      drops.push(strip(group, dx, 0, .1, .8 + i%3*.5, 0xffffff, -2.8));
      dot(group, dx*1.5, 0, .45 + i%3*.13, 0xd7ffff, .85, -2);
    }
    updates.push((p,t) => {
      drops.forEach((d,i) => { d.position.y = (h-.8) * (1 - ((t * .85 + i * .37) % 1) ** 2); });
    });
  }

  if (course.id === 'mushroom' || course.id === 'sky') {
    const mark = course.landmarks[course.id === 'sky' ? 0 : 5];
    const p = game.platforms[mark.platformId];
    const mill = game.sprite(game.spriteMaterial('windmill-tall'),p.x-2,p.y+4.9,7.5,10,-2);
    updates.push(player => {
      mill.position.set(projectX(p.x - 2, p.z, player.z), liftY(p.y + 4.9, p.z), viewZ(p.z, -2));
    });
  }
  for (const vine of course.vines ?? []) {
    tile(effect(vine.x, vine.y, vine.z), 'root', 6, 2, .6, -1);
    const g = effect(vine.x, vine.y, vine.z);
    const length = vine.length;
    const path = [[0,0],[-.12,-length*.3],[.1,-length*.65],[0,-length]];
    stroke(g, path, .245, 0x214424, .1);
    stroke(g, path, .155, 0x70bd31, .27);
    stroke(g, path.map(([x,y]) => [x-.06,y]), .038, 0xd7ee5c, .43);
    for (let i = 0; i <= 5; i++) {
      const dir = i % 2 ? 1 : -1;
      const leaf = game.sprite(game.spriteMaterial('mini-gem-leaf'), .34*dir, -length*(.1 + i*.17), 1.08, 1.1, .44);
      leaf.rotation.z = dir * .7;
      g.add(leaf);
    }
    dot(g, 0, -length, .52, 0x55371c, 1, .48);
    dot(g, 0, -length, .41, 0xffb323, 1, .49);
    stroke(g,[[-.37,-length-.13],[0,-length],[.34,-length+.12]],.095,0xffed86,.51);
    const sign = mesh(g, sparkle, paint(0xfff596), 0, -length-.95, .58);
    updates.push((p,t) => {
      const caught = p.vine === vine;
      moveAnchor(g, vine.x, vine.y, caught ? p.z : vine.z, 0.2);
      g.rotation.z = caught ? p.angle : -.82;
      sign.visible = !caught || p.angle > .1;
      sign.scale.setScalar((caught ? .55 : .32) + .07 * Math.sin(t * 6));
    });
    if (vine.shore) {
      const { x, y, width } = vine.shore;
      const leaves = effect(x - width/2 + 1, y + .4, vine.z);
      for (const side of [-1, 1]) {
        const leaf = game.sprite(game.spriteMaterial('mini-gem-leaf'), side*.45, 0, 1.35, 1.5, .4);
        leaves.add(leaf);
        updates.push((p,t) => {
          const ready = p.vine === vine && p.angle > .1;
          leaf.rotation.z = side * (ready ? .35 : 1.1);
          leaf.position.y = ready ? .7 + .16*Math.sin(t*7) : 0;
        });
      }
    }
  }
  if (course.id === 'forest') waterfall(course.waterfall.x, course.waterfall.y - 10, 15, 3);
  for (const { left, right, bottom } of course.basins) {
    const g = effect(left, bottom, depthAt((left + right) / 2, bottom)), width = right - left;
    if (course.id === 'forest') {
      pool(g, width, 4, 0x289eae, 0xd7ffef, -2);
      tile(g, 'root', 6, 1.5, -.3, -.8, 2);
    } else {
      // 低处没有能站立的横桥，弧面和向上的标记指向接住人的位置。
      const [line, fill] = { snow: [0x80bef2,0xf8fdff], sky: [0x87cfec,0xffffff],
        mushroom: [0xe47592,0xffd69b], castle: [0xa389e7,0xffdbf3] }[course.id];
      for (let x=2.5; x<width; x+=5) {
        const rim = [[x-2.2,.08],[x-1.4,-.6],[x,-.82],[x+1.4,-.6],[x+2.2,.08]];
        stroke(g,rim,.43,line,-1);
        stroke(g,rim,.28,fill,-.7);
      }
    }
    for (let x=2.5; x<width; x+=5) {
      const points = [[x+.6,.45],[x,1.1],[x-.6,.45]];
      stroke(g, points, .2, ink, -.5);
      stroke(g, points, .11, 0xffed86, -.3);
    }
  }

  for (const r of course.rivers ?? []) {
    const g = effect(r.x,r.y,r.z), width = r.end - r.x;
    if (r.inArena) continue;
    waterfall(r.x + 1, r.y, r.fall, 2.5);
    pool(g,width,5,0x175399,0xe8fffe,-.8);
    const foam = Array.from({ length: 20 }, (_,i) => strip(g,0,-.35-i%5*.31,.7+i%4*.45,.06,0xdcffff,-.38,.8));
    updates.push((p,t) => {
      foam.forEach((f,i) => {
        f.position.x = 3 + (i*7.61 + t*(3+i%3)) % (width-6);
        f.position.y = -.35 - i%5*.31 + .15*Math.sin(t*4+i);
      });
    });
  }
  if (course.rivers) {
    const wake = effect(0,0);
    const grains = Array.from({length: 17}, (_,i) => dot(wake,0,0,.09+i%4*.038, i%2?0xfff09c:0xffac18,1,1));
    const splash = effect(0,0);
    const spray = Array.from({length: 14}, (_,i) => dot(splash,0,0,.09+i%3*.035,0xffffff,1,1));
    updates.push((p,t) => {
      wake.visible = !!p.sand;
      if (p.sand) {
        moveAnchor(wake, p.x, sandHeight(p.sand, p.x), p.z, 0.35);
        grains.forEach((d,i) => {
          const f = (i/17+t*2)%1;
          d.position.set(.5 - f*2.5, 3*f*(1-f), 1);
        });
      }
      const isGold = (p.burst?.at ?? -1) > (p.splash?.at ?? -1);
      const hit = isGold ? p.burst : p.splash;
      const age = game.elapsed - hit?.at;
      splash.visible = !isStill && age < .68;
      if (!splash.visible) return;
      moveAnchor(splash, hit.x, hit.y, hit.z, 0.4);
      spray.forEach((d,i) => {
        d.material = paint(isGold ? 0xffcb24 : 0x9bfcff);
        d.position.set((i-7)*age*.75, Math.max(-.25,(5+i%5)*age - 13*age*age),1);
      });
    });
  }

  function sandDeck(group, p) {
    const half = p.width/2;
    const front = (p.depth || 4.8) / 2 + 0.12;
    const lipX = SHEAR * (p.depth || 4.8) / 2;
    const atFront = (part) => { part.position.x += lipX; return part; };
    const top = Array.from({length:21}, (_,i) => {
      const x = p.width*i/20-half;
      return [x,sandHeight(p,p.x+x)-p.y];
    });
    const edge = [...top,[half-.55,.25],[half-.8,-1.5],[half-2,-2.6],[0,-3.3],[-half+1,-2.6],[-half+.3,-1.4]];
    atFront(mesh(group,shape(edge),paint(0xb9581a),0,0,front-.08));
    atFront(mesh(group,shape([...top,[half-1,-1.1],[1,-2.4],[-half+.3,-1.5]]),paint(0xf69818),0,0,front-.04));
    atFront(stroke(group,top,.43,0xffb62e,front+.22));
    atFront(stroke(group,top,.22,0xffdf58,front+.42));
    atFront(stroke(group,top,.065,0xfffce1,front+.62));
    for (const i of [1,2,3]) atFront(stroke(group,top.map(([x,h])=>[x*.93,h*.75-i*.5+.14*Math.sin(x)]),.07,0xffc247,front+.24));
    for (let i=0;i<17;i++) {
      const [x,h] = top[i+2];
      const y = h-.55-(i*1.741)%1.28;
      atFront(stroke(group,[[x-.15,y],[x+.1,y+.11],[x+.4,y+.19]],.044,i%2 ? 0xffd555 : 0xfff6b6,front+.28,.8));
      atFront(mesh(group,sparkle,paint(0xfff9c1),x,h+.26+.35*Math.sin(i*2),front+.73)).scale.setScalar(.09+.06*(i%3));
    }
  }

  if (course.id === 'snow') {
    for (const r of course.ropes.filter(r => r.launchX)) {
      const g = effect(r.launchX - 2, r.launchY, r.z);
      for (const offset of [0, 1.1]) {
        const arrow = [[offset-1.3,.5],[offset-.35,1.3],[offset-.3,.35]];
        stroke(g, arrow, .23, 0xffffff, -.3);
        stroke(g, arrow, .15, 0xeb3658, -.1);
      }
      for (let x=4; x<r.x-r.launchX; x+=4) {
        const h = 4.5 - x*.09;
        stroke(g, [[x-1,h],[x,h+.1],[x+.65,h]], .095, 0x2289b2, -1);
      }
    }
    const board = effect(0,0);
    const edge = [[-1.8,.33],[-1.45,0],[1.45,0],[1.8,.33]];
    stroke(board,edge,.19,ink,.85);
    stroke(board,edge,.11,0xff5359,1);
    const powder = Array.from({length:8},(_,i)=>dot(board,0,0,.1+i%3*.05,0xe8fcff,.9,.85));
    updates.push((p,t) => {
      moveAnchor(board, p.x, p.y + .06, p.z, 0.45);
      let slope = p.ground?.slope || 0;
      if (p.rope) slope = (ropeHeight(p.rope,p.x+.1)-ropeHeight(p.rope,p.x-.1))*5;
      else if (!p.isGrounded && !p.boardGlide) slope = Math.max(-.45,Math.min(.45,p.vy*.03));
      board.rotation.z = Math.atan(slope);
      powder.forEach((d,i) => {
        d.visible = !isStill && p.isGrounded && p.vx > 7;
        const f = (t*2+i*.23)%1;
        d.position.set(-1-f*2.7, f*(1-f)*(3+i%4), .85);
      });
    });
  }

  if (course.curtain) waterfall(course.curtain.x,course.curtain.y-5,10,3);
  if (course.id === 'sky' && course.waterfall) {
    const {x,y} = course.waterfall;
    const g = effect(x, y, depthAt(x, y));
    for (let i=0; i<10; i++) {
      const run = strip(g, i*.38-1.7,-7,.48,14,i%3?0x4ecff4:0xffffff,-2,.58);
      updates.push((p,t) => { run.position.x = i*.38-1.7 + .1*Math.sin(t*4+i); });
    }
  }
  for (const wind of course.returns ?? []) {
    const g = effect(wind.x,wind.y,wind.z);
    for (const side of [-1,1]) {
      const x = side*(wind.width/2-2);
      stroke(g,[[x,1],[x,0],[x*.7,-.65],[x*.5,.1],[x*.45,1]],.09,0xffffff,-1,.9);
    }
  }
  if (course.winds.length) {
    for (const wind of course.winds.filter(w => !w.side)) {
      const g = effect(wind.x + wind.width/2 + 3, wind.top - 2.3, wind.z);
      strip(g,0,1.9,.16,3.8,ink,-.85);
      const sock = new THREE.Group();
      sock.position.y = 3.6;
      g.add(sock);
      for (let i=0;i<5;i++) strip(sock,i*.53,0,.54,1.25-i*.135,i%2?0xffffed:0xff4353,-.63);
      const feathers = Array.from({length: 7},(_,i)=> {
        const d=dot(g,0,0,.15,0xfffff3,1,-.32);
        d.scale.y=.54;
        return d;
      });
      updates.push((p,t)=>{
        const speed=windSpeed(wind,t);
        sock.rotation.z = (speed-7.6)*.18;
        sock.scale.x = speed/8;
        feathers.forEach((d,i)=>{
          const f=(i/7 + (7.6*t-.7*Math.cos(t*2+wind.phase)+1)/(wind.top-wind.y))%1;
          const anchor = g.userData.anchor;
          if (wind.cross) d.position.set(wind.x - anchor.x + (f - .5) * wind.width, -1 + i % 4, -.35);
          else d.position.set(wind.x - anchor.x + Math.sin(i * 4 + f * 5) * wind.width * .32, wind.y - anchor.y + f * (wind.top - wind.y), -.35);
          d.rotation.z=.6*Math.cos(i+f*6);
        });
      });
    }
  }

  for (const bell of course.bells ?? []) {
    const g = effect(bell.x,bell.y,bell.z);
    const body = game.sprite(game.spriteMaterial('clock-golden-bell'),0,1.5,3.8,3.8,-.5);
    g.add(body);
    stroke(g,[[0,3],[0,4],[0,5]],.11,0xffcc35,-.8);
    const notes = bell.keys.map((key,i) => {
      const note = new THREE.Group();
      g.add(note);
      dot(note,0,0,.4,0xffcc22,1,.56);
      strip(note,.3,.6,.14,1.2,0xffda28,.6);
      strip(note,.57,1.15,.66,.2,0xffda28,.6);
      return note;
    });
    updates.push(()=>{
      const age = bell.openedAt === null ? -1 : game.elapsed-bell.openedAt;
      body.rotation.z = age<0 || isStill ? 0 : .5*Math.sin(age*16)*Math.exp(-3*age);
      notes.forEach((note,i)=>{
        const key=bell.keys[i], f=age/(.16*(i+1));
        note.visible = !isStill && f>=0 && f<=1;
        if (note.visible) note.position.set((key.x-bell.x)*f,(key.y-bell.y)*f+6*f*(1-f),0);
      });
    });
  }
  return { sandDeck };
}
