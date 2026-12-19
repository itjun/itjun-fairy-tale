// 把十二幅原画钉在世界坐标上，镜头扫过时同时看见相邻的几幅和连路。
import * as THREE from 'three';
import { BOARD_H, BOARD_UNIT, BOARD_W, paintedMarks, toWorld } from '../../shared/courses/painted-ground.js';
import { PAINTED_ROUTES } from '../../shared/courses/painted-routes.js';
import { mapPoint, paintedMap } from '../../shared/courses/painted-map.js';
import {
  BLEED, CHUNK, drawChunk, paintMask, paintRoute, sampleWorld,
} from './painted-landscape.js';

const DRAW = new Set(['rope', 'star', 'wind', 'cap', 'sand']);

function portsOn(map, scene) {
  const origin = map.origins?.[scene] || { u: 0, v: 0 };
  const ports = [];
  for (const path of map.paths || []) {
    if (!path.points?.length) continue;
    const end = path.from === scene ? path.points[0] : path.to === scene ? path.points[path.points.length - 1] : null;
    if (!end) continue;
    ports.push({ u: end[0] - origin.u, v: end[1] - origin.v, r: end[2] || 12 });
  }
  return ports;
}

function viewRect(live) {
  const hw = live.camera?.right || 22;
  const hh = live.camera?.top || 12;
  const cx = live.cameraX || 0;
  const cy = live.cameraY || 0;
  const minU = (cx - hw) * BOARD_UNIT;
  const maxU = (cx + hw) * BOARD_UNIT;
  const top = BOARD_H - (cy + hh) * BOARD_UNIT;
  const bottom = BOARD_H - (cy - hh) * BOARD_UNIT;
  return {
    minU, maxU, minV: Math.min(top, bottom), maxV: Math.max(top, bottom),
    cu: (minU + maxU) / 2, cv: (top + bottom) / 2,
  };
}

function sees(origin, rect, pad) {
  return origin.u - pad < rect.maxU && origin.u + BOARD_W + pad > rect.minU
    && origin.v - pad < rect.maxV && origin.v + BOARD_H + pad > rect.minV;
}

function sharpen(game, texture) {
  if (!texture) return;
  const maxA = game.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
  if ((texture.anisotropy || 1) < maxA) texture.anisotropy = maxA;
}

export function mountStage(game, api) {
  const {
    SCALE, SPRITE, makeCanvas, bindMap, spriteMesh, resize, useBoard,
    paintVine, vineEnds, vineBox, drawRope, drawStars, drawWind, drawBounce, drawSand,
    noteSpot, drawNoteArt, drawFeatherArt, drawSparkArt, drawShadowArt, drawDustArt,
    handOf, sameSpan, groundSpot, airLift, feetOf, pointAt, strap,
  } = api;

  const group = new THREE.Group();
  group.name = 'painted-world';
  game.scene.add(group);

  const plates = Array.from({ length: 12 }, (_, index) => {
    const material = game.material(new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.02,
    }));
    const mesh = new THREE.Mesh(game.planeGeometry, material);
    mesh.visible = false;
    mesh.frustumCulled = true;
    mesh.renderOrder = -30 + (index + 1) * 0.01;
    group.add(mesh);
    return {
      scene: index + 1, material, mesh, origin: { u: 0, v: 0 }, lines: [], ports: [],
      marked: false, onScreen: false, state: null, overlay: null,
    };
  });

  const shadowCanvas = makeCanvas(28 * SPRITE, 10 * SPRITE);
  drawShadowArt(shadowCanvas.getContext('2d'));
  const shadow = spriteMesh(game, bindMap(game, shadowCanvas), 1, group);
  shadow.mesh.scale.set(28 / BOARD_UNIT, 10 / BOARD_UNIT, 1);

  const dustCanvas = makeCanvas(16 * SPRITE, 14 * SPRITE);
  drawDustArt(dustCanvas.getContext('2d'));
  const dust = spriteMesh(game, bindMap(game, dustCanvas), 4, group);
  dust.mesh.scale.set(16 / BOARD_UNIT, 14 / BOARD_UNIT, 1);

  const noteCanvas = makeCanvas(11 * SPRITE, 16 * SPRITE);
  drawNoteArt(noteCanvas.getContext('2d'));
  const noteMap = bindMap(game, noteCanvas);
  const notes = Array.from({ length: 8 }, () => {
    const item = spriteMesh(game, noteMap, 4, group);
    item.mesh.scale.set(11 / BOARD_UNIT, 16 / BOARD_UNIT, 1);
    return item;
  });

  const sparkCanvas = makeCanvas(8 * SPRITE, 8 * SPRITE);
  drawSparkArt(sparkCanvas.getContext('2d'));
  const sparkMap = bindMap(game, sparkCanvas);
  const sparks = Array.from({ length: 18 }, (_, i) => {
    const item = spriteMesh(game, sparkMap, 4, group);
    item.mesh.scale.set(8 / BOARD_UNIT, 8 / BOARD_UNIT, 1);
    item.phase = i * 1.17;
    return item;
  });

  const featherCanvas = makeCanvas(10 * SPRITE, 18 * SPRITE);
  drawFeatherArt(featherCanvas.getContext('2d'));
  const featherMap = bindMap(game, featherCanvas);
  const featherMat = game.material(new THREE.MeshBasicMaterial({
    map: featherMap, transparent: true, depthWrite: false, toneMapped: false,
  }));
  const feathers = Array.from({ length: 6 }, (_, i) => {
    const mesh = new THREE.Mesh(game.planeGeometry, featherMat);
    mesh.scale.set(10 / BOARD_UNIT, 18 / BOARD_UNIT, 1);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, lane: i };
  });

  const clipCanvas = makeCanvas(72 * SCALE, 72 * SCALE);
  const clipCtx = clipCanvas.getContext('2d');
  const clip = spriteMesh(game, bindMap(game, clipCanvas), 5, group);
  clip.mesh.scale.set(72 / BOARD_UNIT, 72 / BOARD_UNIT, 1);
  let clipKey = '';

  function vineSlot() {
    const restCanvas = makeCanvas(4, 4);
    const liveCanvas = makeCanvas(4, 4);
    const rest = spriteMesh(game, bindMap(game, restCanvas), 5, group);
    const live = spriteMesh(game, bindMap(game, liveCanvas), 5, group);
    group.remove(rest.mesh);
    const pivot = new THREE.Group();
    pivot.add(rest.mesh);
    pivot.visible = false;
    group.add(pivot);
    return {
      restCanvas, liveCanvas, restCtx: restCanvas.getContext('2d'), liveCtx: liveCanvas.getContext('2d'),
      restMap: rest.material.map, liveMap: live.material.map, rest, live, pivot,
      mark: null, scene: 1, box: null, ends: null, hand: null, phase: 0,
    };
  }
  const vines = [vineSlot(), vineSlot(), vineSlot(), vineSlot()];

  const chunks = new Map();
  const routes = [];
  let worldId = '';
  let scenery = null;
  let sampled = false;
  let disposed = false;

  function forget(resource) {
    if (!resource) return;
    const list = game.resources;
    const index = list?.indexOf(resource) ?? -1;
    if (index >= 0) list.splice(index, 1);
    resource.dispose?.();
  }

  function put(mesh, scene, u, v, z) {
    const spot = mapPoint(worldId, scene || 1, u, v);
    const home = toWorld(spot.u, spot.v);
    mesh.position.set(home.x, home.y, z);
    mesh.visible = true;
  }

  function placeCenter(mesh, scene, boardW, boardH, z) {
    const spot = mapPoint(worldId, scene, BOARD_W / 2, BOARD_H / 2);
    const home = toWorld(spot.u, spot.v);
    mesh.position.set(home.x, home.y, z);
    mesh.scale.set(boardW / BOARD_UNIT, boardH / BOARD_UNIT, 1);
    mesh.visible = true;
  }

  function dropChunks() {
    for (const chunk of chunks.values()) {
      chunk.mesh.removeFromParent();
      forget(chunk.texture);
      forget(chunk.material);
    }
    chunks.clear();
  }

  function dropRoutes() {
    for (const route of routes) {
      route.mesh.removeFromParent();
      forget(route.texture);
      forget(route.material);
    }
    routes.length = 0;
  }

  function releasePlateArt(plate) {
    plate.marked = false;
    plate.state = null;
    if (plate.overlay) plate.overlay.mesh.visible = false;
    forget(plate.maskMap);
    plate.maskMap = null;
    plate.material.alphaMap = null;
  }

  function buildRoutes(id, map) {
    dropRoutes();
    for (const path of map.paths || []) {
      const drawn = paintRoute(path, id);
      if (!drawn) continue;
      const texture = bindMap(game, drawn.canvas);
      const material = game.material(new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.02,
      }));
      const mesh = new THREE.Mesh(game.planeGeometry, material);
      const home = toWorld(drawn.u, drawn.v);
      mesh.position.set(home.x, home.y, -3.2);
      mesh.scale.set(drawn.boardW / BOARD_UNIT, drawn.boardH / BOARD_UNIT, 1);
      mesh.renderOrder = 0;
      mesh.frustumCulled = false;
      group.add(mesh);
      routes.push({ mesh, texture, material });
    }
  }

  function setupVines(id) {
    const found = [];
    for (let scene = 1; scene <= 12; scene++) {
      for (const mark of paintedMarks(id, scene)) {
        if (mark.kind === 'vine' && mark.to) found.push({ scene, mark });
      }
    }
    vines.forEach((slot, index) => {
      const item = found[index];
      if (!item) {
        slot.mark = null;
        slot.pivot.visible = false;
        slot.live.mesh.visible = false;
        return;
      }
      const ends = vineEnds(item.mark);
      const box = vineBox(ends);
      slot.mark = item.mark;
      slot.scene = item.scene;
      slot.ends = ends;
      slot.box = box;
      slot.phase = item.mark.u * 0.01;
      slot.hand = null;
      resize(slot.restCanvas, box.bw, box.bh, SCALE);
      resize(slot.liveCanvas, box.bw, box.bh, SCALE);
      paintVine(slot.restCtx, box, ends, null);
      slot.restMap.needsUpdate = true;
      const anchor = mapPoint(id, item.scene, ends.anchor[0], ends.anchor[1]);
      const home = toWorld(anchor.u, anchor.v);
      slot.pivot.position.set(home.x, home.y, 0.7);
      slot.pivot.rotation.z = 0;
      slot.pivot.visible = true;
      const centerU = box.minU + box.bw / 2;
      const centerV = box.minV + box.bh / 2;
      slot.rest.mesh.position.set((centerU - ends.anchor[0]) / BOARD_UNIT, (ends.anchor[1] - centerV) / BOARD_UNIT, 0);
      slot.rest.mesh.scale.set(box.bw / BOARD_UNIT, box.bh / BOARD_UNIT, 1);
      slot.rest.mesh.visible = true;
      const liveSpot = mapPoint(id, item.scene, centerU, centerV);
      const liveHome = toWorld(liveSpot.u, liveSpot.v);
      slot.live.mesh.position.set(liveHome.x, liveHome.y, 0.7);
      slot.live.mesh.scale.set(box.bw / BOARD_UNIT, box.bh / BOARD_UNIT, 1);
      slot.live.mesh.visible = false;
    });
  }

  function applyLayout(id, map) {
    dropChunks();
    clipKey = '';
    for (const plate of plates) {
      releasePlateArt(plate);
      const scene = plate.scene;
      const origin = map.origins?.[scene] || { u: 0, v: 0 };
      plate.origin = origin;
      plate.lines = PAINTED_ROUTES[id]?.[scene - 1] || [];
      plate.ports = portsOn(map, scene);
      const art = game.textureFor?.(`${id}scene${scene}`);
      sharpen(game, art);
      if (!art) {
        plate.mesh.visible = false;
        continue;
      }
      const mask = paintMask(plate.lines, plate.ports, scene === 1);
      plate.maskMap = bindMap(game, mask, THREE.NoColorSpace);
      plate.material.map = art;
      plate.material.alphaMap = plate.maskMap;
      plate.material.needsUpdate = true;
      placeCenter(plate.mesh, scene, BOARD_W, BOARD_H, -4.8);
      plate.mesh.renderOrder = -30 + scene * 0.01;
    }
    buildRoutes(id, map);
    setupVines(id);
  }

  function ensureScenery(id) {
    if (sampled) return;
    const images = [];
    let pending = false;
    let ready = 0;
    for (let scene = 1; scene <= 12; scene++) {
      const texture = game.textureFor?.(`${id}scene${scene}`);
      const image = texture?.image;
      if (texture && !image?.width) pending = true;
      images.push(image?.width ? image : null);
      if (image?.width) ready++;
    }
    if (pending || ready < 1) return;
    scenery = sampleWorld(images, id);
    sampled = true;
  }

  function ensureChunk(u0, v0) {
    const key = `${u0},${v0}`;
    const chunk = chunks.get(key);
    if (chunk) {
      chunk.mesh.visible = true;
      return;
    }
    const canvas = drawChunk(u0, v0, scenery);
    const texture = bindMap(game, canvas);
    const material = game.material(new THREE.MeshBasicMaterial({
      map: texture, depthWrite: false, toneMapped: false,
    }));
    const mesh = new THREE.Mesh(game.planeGeometry, material);
    const span = CHUNK + BLEED;
    const home = toWorld(u0 + span / 2, v0 + span / 2);
    mesh.position.set(home.x, home.y, -6);
    mesh.scale.set(span / BOARD_UNIT, span / BOARD_UNIT, 1);
    mesh.renderOrder = -40;
    mesh.frustumCulled = true;
    group.add(mesh);
    chunks.set(key, { mesh, texture, material });
  }

  function syncChunks(rect) {
    if (!scenery?.base) return;
    const pad = 180;
    const minU = Math.floor((rect.minU - pad) / CHUNK) * CHUNK;
    const maxU = Math.floor((rect.maxU + pad) / CHUNK) * CHUNK;
    const minV = Math.floor((rect.minV - pad) / CHUNK) * CHUNK;
    const maxV = Math.floor((rect.maxV + pad) / CHUNK) * CHUNK;
    const need = new Set();
    for (let u = minU; u <= maxU; u += CHUNK) {
      for (let v = minV; v <= maxV; v += CHUNK) {
        const key = `${u},${v}`;
        need.add(key);
        ensureChunk(u, v);
      }
    }
    for (const [key, chunk] of chunks) if (!need.has(key)) chunk.mesh.visible = false;
    if (chunks.size <= 14) return;
    const extra = [...chunks.keys()].filter(key => !need.has(key)).sort((a, b) => {
      const [au, av] = a.split(',').map(Number);
      const [bu, bv] = b.split(',').map(Number);
      const da = Math.hypot(au - rect.cu, av - rect.cv);
      const db = Math.hypot(bu - rect.cu, bv - rect.cv);
      return db - da;
    });
    while (chunks.size > 14 && extra.length) {
      const key = extra.shift();
      const chunk = chunks.get(key);
      chunk.mesh.removeFromParent();
      forget(chunk.texture);
      forget(chunk.material);
      chunks.delete(key);
    }
  }

  function ensureMarks(plate) {
    if (plate.marked) return;
    plate.marked = true;
    const marks = paintedMarks(worldId, plate.scene);
    const state = { sparks: [], winds: [], ropes: [], notes: [] };
    plate.state = state;
    const drawable = marks.filter(mark => DRAW.has(mark.kind));
    if (drawable.length) {
      const canvas = makeCanvas(BOARD_W * SCALE, BOARD_H * SCALE);
      const ctx = canvas.getContext('2d');
      useBoard(ctx, 0, 0, SCALE);
      for (const mark of drawable) {
        if (mark.kind === 'rope' && mark.to) state.ropes.push({ mark, ends: drawRope(ctx, [mark.u, mark.v], mark.to) });
        else if (mark.kind === 'star' && mark.to) {
          for (const dot of drawStars(ctx, mark)) state.sparks.push(dot);
        } else if (mark.kind === 'wind' && mark.to) state.winds.push(drawWind(ctx, mark));
        else if (mark.kind === 'cap' && mark.to) drawBounce(ctx, mark);
        else if (mark.kind === 'sand') drawSand(ctx, mark.u, mark.v);
      }
      if (!plate.overlay) {
        plate.overlay = spriteMesh(game, bindMap(game, canvas), 3, group);
        plate.overlay.mesh.frustumCulled = true;
      } else {
        forget(plate.overlay.material.map);
        plate.overlay.material.map = bindMap(game, canvas);
        plate.overlay.material.needsUpdate = true;
      }
      placeCenter(plate.overlay.mesh, plate.scene, BOARD_W, BOARD_H, 0.32);
      plate.overlay.mesh.renderOrder = 3;
    }
    if (worldId !== 'castle') return;
    const feet = feetOf(marks);
    const used = [];
    const bell = marks.find(mark => mark.kind === 'bell');
    const drum = marks.find(mark => mark.kind === 'drum' && !mark.to);
    const gap = marks.find(mark => mark.kind === 'drum' && mark.to);
    if (bell) state.notes.push({ slot: 0, home: noteSpot(feet, used, bell.u, bell.v, 14, -14) });
    if (gap) {
      const midU = (gap.u + gap.to[0]) / 2;
      const midV = Math.min(gap.v, gap.to[1]) - 16;
      state.notes.push({ slot: 1, home: noteSpot(feet, used, midU, midV, 10, -8) });
    }
    if (drum && (bell || gap)) {
      state.notes.push({ slot: 2, home: noteSpot(feet, used, drum.u - 8, drum.v, 0, -16) });
      state.notes.push({ slot: 3, home: noteSpot(feet, used, drum.u + 9, drum.v, 0, -18) });
    }
  }

  function hideActors() {
    shadow.mesh.visible = false;
    dust.mesh.visible = false;
    clip.mesh.visible = false;
    for (const note of notes) note.mesh.visible = false;
    for (const spark of sparks) spark.mesh.visible = false;
    for (const feather of feathers) feather.mesh.visible = false;
    for (const slot of vines) {
      if (!slot.mark) continue;
      slot.pivot.visible = true;
      slot.live.mesh.visible = false;
    }
  }

  return {
    mesh: group,
    show(id, _scene) {
      if (disposed || !id || worldId === id) return;
      if (!game.textureFor?.(`${id}scene1`)) return;
      const map = paintedMap(id);
      worldId = id;
      scenery = null;
      sampled = false;
      applyLayout(id, map);
    },
    update(live) {
      if (disposed || !worldId) return;
      ensureScenery(worldId);
      const rect = viewRect(live);
      syncChunks(rect);
      for (const plate of plates) {
        plate.onScreen = sees(plate.origin, rect, 70);
        if (!plate.mesh.visible) continue;
        if (plate.onScreen) ensureMarks(plate);
        if (plate.overlay) plate.overlay.mesh.visible = plate.onScreen;
      }
      const player = live.players?.[0];
      const body = player?.painted;
      if (!body || live.world?.course?.id !== worldId) {
        hideActors();
        return;
      }
      const scene = body.scene || 1;
      const motion = live.isReducedMotion ? 0 : live.elapsed;
      const [gu, gv] = groundSpot(body);
      const lift = airLift(body);
      const shadowScale = 1 / (1 + lift * 0.2);
      put(shadow.mesh, scene, gu, gv + 1.2, 0.16);
      shadow.mesh.scale.set(
        (28 / BOARD_UNIT) * shadowScale * (body.sand ? 1.35 : 1),
        (10 / BOARD_UNIT) * shadowScale * (body.sand ? 0.72 : 1),
        1,
      );
      shadow.material.opacity = Math.max(0.28, 0.7 - lift * 0.14);
      if (body.sand) {
        put(dust.mesh, scene, body.u, body.v - 2, 0.8);
        dust.mesh.rotation.z = motion ? Math.sin(motion * 2) * 0.2 : 0;
      } else dust.mesh.visible = false;

      const breathe = motion ? 0.84 + Math.sin(motion * 2.1) * 0.16 : 1;
      let noteN = 0;
      for (const plate of plates) {
        if (!plate.onScreen || !plate.state) continue;
        const open = !!body.bells?.has?.(plate.scene);
        for (const note of plate.state.notes) {
          const item = notes[noteN++];
          if (!item) break;
          const showNote = note.slot < 2 ? !open : open;
          if (!showNote || !note.home) {
            if (item) item.mesh.visible = false;
            continue;
          }
          put(item.mesh, plate.scene, note.home[0], note.home[1], 0.55);
          item.material.opacity = (note.slot < 2 ? 0.62 : 0.9) * breathe;
        }
      }
      for (let i = noteN; i < notes.length; i++) notes[i].mesh.visible = false;

      let sparkN = 0;
      for (const plate of plates) {
        if (!plate.onScreen || !plate.state) continue;
        for (const dot of plate.state.sparks) {
          const spark = sparks[sparkN++];
          if (!spark) break;
          put(spark.mesh, plate.scene, dot[0], dot[1], 0.6);
          spark.material.opacity = motion ? 0.28 + Math.abs(Math.sin(motion * 3.1 + spark.phase)) * 0.72 : 0.8;
        }
      }
      for (let i = sparkN; i < sparks.length; i++) sparks[i].mesh.visible = false;

      const winds = [];
      for (const plate of plates) {
        if (!plate.onScreen || !plate.state) continue;
        for (const curve of plate.state.winds) winds.push({ curve, scene: plate.scene });
      }
      feathers.forEach((feather, index) => {
        const wind = winds.length ? winds[index % winds.length] : null;
        if (!wind) {
          feather.mesh.visible = false;
          return;
        }
        const t = motion ? (motion * 0.13 + feather.lane * 0.31) % 1 : 0.22 + feather.lane * 0.26;
        const { a, c, b } = wind.curve;
        const p = pointAt(a, c, b, t);
        const bob = motion ? Math.sin(motion * 1.6 + feather.lane) * 1.6 : 0;
        put(feather.mesh, wind.scene, p[0], p[1] + bob, 0.62);
        feather.mesh.rotation.z = motion ? Math.sin(motion * 1.3 + feather.lane) * 0.4 : -0.25;
      });

      for (const slot of vines) {
        if (!slot.mark) continue;
        const held = slot.scene === scene && sameSpan(slot.mark, body.vine);
        if (!held) {
          slot.pivot.visible = true;
          slot.live.mesh.visible = false;
          slot.pivot.rotation.z = motion ? Math.sin(motion * 1.15 + slot.phase) * 0.1 : 0;
          slot.hand = null;
          continue;
        }
        slot.pivot.visible = false;
        const hand = handOf(player, body, true);
        slot.live.mesh.visible = true;
        const moved = !slot.hand || Math.hypot(hand[0] - slot.hand[0], hand[1] - slot.hand[1]) > 0.55;
        if (moved) {
          paintVine(slot.liveCtx, slot.box, slot.ends, hand);
          slot.liveMap.needsUpdate = true;
          slot.hand = hand;
        }
      }

      let clipDrawn = false;
      if (body.rope) {
        for (const plate of plates) {
          const ride = plate.state?.ropes?.find(rope => sameSpan(rope.mark, body.rope));
          if (!ride || plate.scene !== scene) continue;
          const t = Math.min(1, body.rope.age / (body.rope.dur || 1));
          const cable = apiCable(ride.ends, t);
          const hand = handOf(player, body, false);
          const key = `${plate.scene}:${Math.round(cable[0])},${Math.round(cable[1])},${Math.round(hand[0])},${Math.round(hand[1])}`;
          if (key !== clipKey) {
            const midU = (cable[0] + hand[0]) / 2;
            const midV = (cable[1] + hand[1]) / 2;
            useBoard(clipCtx, midU - 36, midV - 36, SCALE);
            strap(clipCtx, cable, hand);
            clip.material.map.needsUpdate = true;
            put(clip.mesh, scene, midU, midV, 0.74);
            clipKey = key;
          } else clip.mesh.visible = true;
          clipDrawn = true;
          break;
        }
      }
      if (!clipDrawn) clip.mesh.visible = false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dropChunks();
      dropRoutes();
      for (const plate of plates) releasePlateArt(plate);
      group.removeFromParent();
    },
  };
}

function apiCable(ends, t) {
  return [
    ends.a[0] + (ends.b[0] - ends.a[0]) * t,
    ends.a[1] + (ends.b[1] - ends.a[1]) * t + ends.sag * 4 * t * (1 - t),
  ];
}
