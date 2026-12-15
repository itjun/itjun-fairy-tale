import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLAYABLE_WORLDS, WATERWAYS } from '../shared/levels.js';
import { createRoomWorld } from '../shared/room-world.js';
import { advanceStory } from '../shared/story-mechanisms.js';
import { newRoomState } from '../src/game/rooms.js';
import { createPlayer } from '../src/game/physics.js';
import { addStoryViews } from '../src/game/story-views.js';
import { paintWind } from '../src/game/wind-streams.js';
import { GardenEngine } from '../src/game/engine.js';

test('新旧双渠都能看见水面，踩哪一渠哪一渠出水，续关时仍通水', t => {
  // 只替代木轮贴图的画布。水面、出水口、房间、触点和计时均使用游戏本身。
  const pen = Object.fromEntries(['scale','beginPath','ellipse','fill','stroke','lineTo','moveTo','closePath'].map(k=>[k,()=>{}]));
  globalThis.document = { createElement: () => ({getContext:()=>pen}) };
  t.after(()=>{ delete globalThis.document; });
  for (const stage of [WATERWAYS, PLAYABLE_WORLDS[0]]) {
    const world=createRoomWorld(42,stage), room=world.rooms.find(r=>r.name==='双渠水磨');
    const state=newRoomState(world);
    state.roomId=room.id;
    const engine=Object.assign(Object.create(GardenEngine.prototype),{
      world, scene:new THREE.Scene(), resources:[], textures:[], planeGeometry:new THREE.PlaneGeometry(),
      platformViews:new Map(world.platforms.map(p=>[p.id,new THREE.Group()])),
      players:[createPlayer(world.platforms[room.startId])], elapsed:0, textureFor:()=>null,
      spriteMaterial(name) { return this.material(new THREE.MeshBasicMaterial({name})); },
    });
    const views={engine,items:[]};
    addStoryViews(views);
    const draw=(rooms=state)=>views.items.forEach(v=>v.update(rooms,v.roomId===rooms.roomId));
    const visible = name => engine.scene.children.filter(obj=>obj.visible && obj.name===name);
    draw();
    const rivers=engine.scene.children.filter(obj=>obj.visible && obj.material?.name==='water-pond');
    assert.equal(rivers.length,1,stage.id+' 关闸时已有河水');
    assert.equal(visible('water-stream').length,0);
    const river=rivers[0], riverBox=new THREE.Box3().setFromObject(river);
    assert.ok(riverBox.max.x-riverBox.min.x > room.right-room.left-1);
    const open=[];
    for(const stop of room.stations) {
      const p=world.platforms[stop.platformId];
      assert.equal(advanceStory(world,state,createPlayer(p),engine.elapsed),stop.label);
      engine.elapsed+=.3;draw();
      const jet=visible('water-stream').find(o=>o.position.x>p.x && o.position.x<p.x+2 && o.position.y>p.y);
      assert.ok(jet,'水流从刚打开的木槽右端流出');
      open.push(jet);
      assert.ok(open.every(o=>o.visible),'先打开的水槽持续出水');
      const u=jet.material.uniforms;
      assert.ok(u.front.value>0 && u.front.value<u.duration.value,'刚开闸时水还在空中');
      engine.elapsed+=15;draw(structuredClone(state));
      assert.ok(u.front.value>=u.duration.value,'续关时水已经到达落点');
      const inPool=visible('water-impact').filter(o=>o.material.uniforms.pool.value===1);
      assert.equal(inPool.length,open.length,'每一股水最终流进河里');
      for(const splash of inPool) assert.ok(Math.abs(splash.position.y-.78-(river.position.y+1.6))<.001);
    }
    draw({...state,roomId:3});
    assert.equal(river.visible,false);
    assert.equal(visible('water-stream').length+visible('water-impact').length,0,'离开水磨后水流与水花都隐藏');
  }
});

test('现在能玩的世界是一整条路，不再摆炉子、灯塔和道岔', () => {
  for (const stage of PLAYABLE_WORLDS) {
    const world = createRoomWorld(42, stage);
    assert.equal(world.rooms.reduce((count, room) => count + (room.stops?.length || 0), 0), 0, stage.id);
    assert.ok(world.platforms.some(platform => platform.isFinish), stage.id);
  }
});

test('风场解锁后按实际风向绘制，减少动态时保持方向，离开房间时收起', () => {
  const engine={scene:new THREE.Scene(),resources:[],planeGeometry:new THREE.PlaneGeometry(),
    material:m=>m,players:[{x:0}],elapsed:2};
  const views={engine,items:[],paper:()=>({mesh:new THREE.Object3D(),draw(){}})};
  const room={id:3,stops:[],wind:[{x:0,y:0,width:5,height:6,dx:-6,dy:2,after:'flag'}]};
  paintWind(views,room);
  const [particles,arrow]=engine.scene.children;
  const update=(field,here)=>views.items[0].update({field},here);
  update({},true);
  assert.equal(particles.visible,false);
  const field={'3/flag':1};
  update(field,true);
  assert.ok(particles.visible && arrow.visible && particles.geometry.isInstancedBufferGeometry);
  assert.deepEqual(particles.material.uniforms.flow.value.toArray(),[-6,2]);
  assert.equal(arrow.rotation.z,Math.atan2(2,-6));
  assert.equal(particles.material.uniforms.clock.value,2);
  engine.isReducedMotion=true;
  update(field,true);
  const still=particles.material.uniforms.clock.value;
  engine.elapsed=7;update(field,true);
  assert.equal(particles.material.uniforms.clock.value,still);
  update(field,false);
  assert.equal(particles.visible || arrow.visible,false);
});
