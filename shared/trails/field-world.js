import { LAYER, MIN_GAP, placeEnemy } from '../room-terrain.js';
import { REGION_STEP, regionIndexOfRoom } from '../regions.js';
import { LEVEL_COLLECTIBLES } from '../collectibles.js';
import { fieldThemes } from './themes.js';
import { ELITE_TRAITS, applyElite, monsterVitality } from '../monster-roles.js';
import { buildChestRoom, buildShopRoom, roomReward, roomTraps } from './battle-room.js';

// Each trail contains explicit turns, bridges and balconies. Only long stretches
// between landmarks are subdivided to keep single jumps within the kids' reach.
function roomBuilder(world, builder, stage, name, kind, theme) {
  const id = world.rooms.length, origin = id ? Math.ceil(world.rooms.at(-1).right) + 55 : 0;
  // 战斗房的选卡门牌轮着来：发射叠加、本领、主动技每个世界各一次。
  const battleIndex = world.rooms.filter(item => item.kind === 'battle').length;
  const room = { id, depth:id, name, kind, platformIds:[], path:[], enemyIds:[], childIds:[], waves:0,
    reward:roomReward(kind, battleIndex), stops:[], gates:[], props:[], moving:[], field:theme.theme };
  world.rooms.push(room);
  builder.state.zoneId = id;
  // 每个区域是一层楼：区域之间抬高一层的楼高，区域内部照旧。
  builder.state.yOffset = regionIndexOfRoom(id) * REGION_STEP;
  room.yOffset = builder.state.yOffset;
  function tile(x, y, width=8, extra={}) {
    const p = builder.add(origin+x, y, width, {roomId:id, ...(theme.theme==='beach' ? {skin:'sand'} : {}), ...extra});
    room.platformIds.push(p.id); room.path.push(p.id);
    return p;
  }
  const points = new Map();
  const fittedWidths = new Map();
  function path(nodes, extra={}, breaks=[]) {
    const samples=[];
    for (const [i,[x,y,width=8]] of nodes.entries()) {
      const split=!i || breaks.includes(i);
      if (!split) {
        const [px,py]=nodes[i-1];
        const steps=Math.max(1,Math.ceil(Math.abs(x-px)/10),Math.ceil(Math.abs(y-py)/2.65));
        for (let j=1;j<steps;j++) {
          const u=j/steps;
          samples.push({x:px+(x-px)*u,y:py+(y-py)*u,width:Math.max(4.2,Math.abs(x-px)/steps-1.35)});
        }
      } else if (i && stage.baseId) {
        // 分层断岸也铺回程台阶，掉到柜台/低岛后还能跳回主路。
        const [px,py]=nodes[i-1];
        const steps=Math.max(2,Math.ceil(Math.abs(x-px)/9),Math.ceil(Math.abs(y-py)/2.5));
        for (let j=1;j<steps;j++) {
          const u=j/steps;
          samples.push({x:px+(x-px)*u,y:py+(y-py)*u,width:Math.max(4.4,Math.abs(x-px)/steps-1.1)});
        }
      }
      samples.push({x,y,width,isAnchor:true,split});
    }
    for (let i=1;i<samples.length;i++) {
      const a=samples[i-1], b=samples[i];
      if (b.split || Math.abs(a.y-b.y)>=LAYER) continue;
      const scale=2*(Math.abs(a.x-b.x)-MIN_GAP)/(a.width+b.width);
      if (scale<1) for (const t of [a,b]) t.fitted=Math.min(t.fitted??t.width,t.width*scale);
    }
    const anchors=[];
    for (const sample of samples) {
      const {x,y,width,fitted,isAnchor}=sample;
      const key=stage.baseId ? [x,y,extra.fieldGate||'',extra.caveId||''].join(',') : x+','+y;
      // 旧局中只有地标共用台面，保留插入次序及原有房间边界供续关使用。
      const shared=isAnchor || stage.baseId;
      let platform=shared && points.get(key);
      if (!platform) {
        const landingWidth=stage.baseId ? Math.max(3.8,fitted??width) : width;
        platform=tile(x,y,landingWidth,extra);
        if (shared) points.set(key,platform);
      }
      if (!stage.baseId && fitted!==undefined) {
        fittedWidths.set(platform,Math.min(fittedWidths.get(platform)??platform.width,fitted));
      }
      if (isAnchor) anchors.push(platform);
    }
    return anchors;
  }
  // 断岸之间由本房间的高路、洞窟、风筒或载具接通。
  function mainTrail(nodes, heights, breaks=[], extra={}) {
    // 主路标一下：后面算捷径要分清主路和支路。
    const trail = { ...extra, isTrail: true };
    return stage.baseId ? path(nodes.map(([x,,width], i) => [x, heights[i], width]), trail, breaks) : path(nodes, trail);
  }
  function station(key,p,icon,label,options={}) {
    const stop={key,platformId:p.id,icon,label,after:[],...options};
    room.stops.push(stop); return stop;
  }
  function gate(key,nodes,extra={}) {
    const ledges=path(nodes,{...extra,isEnabled:false,fieldGate:key});
    room.gates.push(key); return ledges;
  }
  function prop(icon,p,width,height,dx=0,dy=0) {
    room.props.push({icon,x:p.x+dx,y:p.y+dy,width,height});
  }
  // 宝物：不指定种类就按主题随机挑一个；指定种类时只认本主题列表里有的（贴图才画得出来）。
  function prize(p,kind) {
    const options=LEVEL_COLLECTIBLES[stage.themeId];
    world.treasures.push({id:world.treasures.length+1,roomId:id,platformId:p.id,
      kind:options.includes(kind)?kind:options[Math.floor(builder.random()*options.length)],x:p.x,y:p.y+1.3});
  }
  // 补给：命数点、回血包这类，站在旁边就捡起来。
  // 编号带上房间与台子的号，别和首领场写死的 medkit:0 撞上。
  function supply(kind,p,offsetX=0) {
    world.supplies.push({id:`${kind}:${id}:${p.id}`,kind,platformId:p.id,roomId:id,x:p.x+offsetX,y:p.y+1.1});
  }
  function enemy(p,kind,wave=0) {
    const guard=placeEnemy(world,stage,p,kind,builder.random);
    Object.assign(guard,{roomId:id,wave,isDormant:wave>0});room.enemyIds.push(guard.id);return guard;
  }
  function move(x,y,width,toX,toY,options) {
    const p=tile(x,y,width,{isMoving:true,skin:'raft',baseX:origin+x,baseY:y,deltaX:0,deltaY:0});
    room.moving.push({platformId:p.id,x:p.x,y,toX:origin+toX,toY,...options});
    return p;
  }
  // 小店房：进来先上两级台阶，台面上摆四个摊位，站到摊位前按上买东西。
  function shopRoom() {
    const start = tile(0,0,13,{isOneWay:false});
    const built=buildShopRoom(room,(x,y,width,extra)=>tile(x,y,width,extra),{x:10,y:0});
    prize(built.ledge);
    finish(start,built.exit);
  }
  // 宝箱房：没有怪，跳起来翻牌配对，台面上还摆着宝贝。
  function chestRoom() {
    const start = tile(0,0,13,{isOneWay:false});
    const built=buildChestRoom(room,(x,y,width,extra)=>tile(x,y,width,extra),builder.random,{x:10,y:0});
    prize(built.ledge);
    finish(start,built.exit);
  }
  function finish(start,exit) {
    const tiles=room.platformIds.map(i=>world.platforms[i]).filter(t=>!t.isCave);
    Object.assign(room,{startId:start.id,exitId:exit.id,exitPlatformIds:[exit.id],
      left:Math.min(...tiles.map(p=>p.x-p.width/2)),right:Math.max(...tiles.map(p=>p.x+p.width/2)),
      bottom:Math.min(...tiles.map(p=>p.y)),top:Math.max(...tiles.map(p=>p.y))+3});
    for(const m of room.moving) { room.top=Math.max(room.top,m.toY+3);room.bottom=Math.min(room.bottom,m.toY); }
    room.fallY=room.bottom-7;exit.milestone=id+1;
    // 保留房间原点和每个台心，收窄同一路线上挤在一起的台边。
    for (const [platform, width] of fittedWidths) {
      platform.previousWidth = platform.width;
      platform.width = width;
    }
    for (const id of room.enemyIds) {
      const guard = world.enemies[id - 1], home = world.platforms[guard.platformId];
      guard.minX = home.x - home.width / 2 + 1;
      guard.maxX = home.x + home.width / 2 - 1;
    }
    if(!id) world.start=start;
    world.mainPath.push(...room.path);
    world.zones.push({id,kind,name,isBoss:kind==='boss',roomIds:[id],startId:start.id,exitId:exit.id,
      platformIds:room.platformIds,minX:room.left,maxX:room.right,baseY:0});
  }
  return {room,world,builder,stage,id,origin,random:builder.random,tile,path,mainTrail,station,gate,move,prop,prize,supply,enemy,shopRoom,chestRoom,finish};
}

// 战斗房的两种走法：同一片地形换高低和转弯，孩子不会连着遇到一样的房间。
const RELIEF={
  beach:{ a:[6,0,-6,-2,3,-2,5], b:[-4,1,5,-3,2,4,-2] },
  meadow:{ a:[-4,1,-3,3,-2,4,8], b:[3,-2,4,1,-3,5,0] },
  sweet:{ a:[5,0,-5,0,5,0,6], b:[-3,2,4,-1,3,0,5] },
  cartoon:{ a:[-5,0,-6,-2,3,-2,4], b:[4,-1,3,2,-4,1,6] },
  desert:{ a:[-4,2,-4,-1,5,-2,4], b:[2,-3,5,0,-2,3,1] },
};
const FIELD_BATTLES=[
  { key:'a', breaks:[], nodes:[[0,0,13],[24,0,13],[45,-2,11],[68,0,13],[88,1,12],[112,0,13],[134,0,12]],
    high:[[28,2.7],[39,5.4],[57,5.4],[76,3.1]], homes:['g1','h1','g2','g4','g5','h3'], ends:['g2','g5'] },
  { key:'b', breaks:[3,5], nodes:[[0,0,14],[21,0,12],[43,1,12],[64,-1,11],[86,0,13],[108,1,12],[130,0,12]],
    high:[[26,3.4],[38,6],[52,3.6],[72,2.4],[92,4.6]], homes:['g1','h1','g3','g5','h3','h4'], ends:['g3','g5'] },
];
function guardRoom(p,theme,variant=0) {
  // 精英房用第一套地形，紧挨着的战斗房用第二套，两间不会长得一样。
  const layout=FIELD_BATTLES[variant==='elite'?0:variant%FIELD_BATTLES.length];
  const ground=p.mainTrail(layout.nodes,RELIEF[theme.theme][layout.key],layout.breaks);
  const high=p.path(layout.high);
  const spot=key=>key[0]==='g'?ground[Number(key.slice(1))]:high[Number(key.slice(1))];
  if (p.stage.baseId) {
    const crest=p.path([[88,ground[4].y],[97,ground[4].y+3],[106,ground[4].y+5.5],[115,ground[4].y+3]]);
    p.prize(crest[2]);
  }
  const isElite=variant==='elite';
  const heavy=theme.monsters.find(kind=>monsterVitality(kind,p.stage).showBar)||theme.monsters[0];
  layout.homes.forEach((key,index)=>{
    const wave=index<3?0:1;
    const kind=isElite&&index===5?heavy:theme.monsters[index%theme.monsters.length];
    const guard=p.enemy(spot(key),kind,wave);
    if(isElite&&index===5)applyElite(guard,p.stage,Object.keys(ELITE_TRAITS)[Math.floor(p.random()*4)]);
  });
  p.room.waves=2;p.room.encounters=[{endId:spot(layout.ends[0]).id,lastWave:0},{endId:spot(layout.ends[1]).id,lastWave:1}];
  p.prop(theme.landmark,ground[3],8,7);p.prize(high[2]);p.finish(ground[0],ground.at(-1));
}

export function buildFieldWorld(world,stage,builder,placeBoss) {
  const theme=fieldThemes.find(t=>t.id===(stage.baseId || stage.id));
  world.field=theme.theme;
  for(const chapter of theme.chapters(builder.random)) {
    const build=typeof chapter[1]==='function'?chapter[1]:null;
    const variant=chapter[2];
    const kind=build?'mechanism':variant==='elite'?'elite':variant==='shop'?'shop':variant==='puzzle'?'puzzle':'battle';
    const p=roomBuilder(world,builder,stage,chapter[0],kind,theme);
    if(kind==='shop') p.shopRoom();
    else if(kind==='puzzle') p.chestRoom();
    else if(build) build(p);
    else guardRoom(p,theme,variant==='elite'?'elite':(variant||0));
    roomTraps(world,p.room,builder,kind==='battle'||kind==='elite'?2:kind==='mechanism'?3:0);
  }
  const arena=roomBuilder(world,builder,stage,theme.arena,'boss',theme);
  const start=arena.tile(0,0,14,{isCheckpoint:true}),floor=arena.tile(27,0,34,{isOneWay:false,isBossFloor:true});
  const flag=arena.tile(54,stage.baseId?7.8:0,14,{isFinish:true});
  for(const [x,y] of [[16,2.7],[24,5.4],[36,2.7]]) arena.tile(x,y,6.5);
  if (stage.baseId) {
    arena.tile(44,5.3,7);
    arena.tile(32,8,7);
  }
  const boss=placeBoss(world,stage,arena.room,floor);
  // arena.y 必须跟首领台同高：区域抬高后若仍写 0，孩子站在台上也唤不醒首领。
  world.bossArenas.push({id:0,bossId:boss.id,floorId:floor.id,exitId:flag.id,left:floor.x-16,right:floor.x+16,y:floor.y,layout:'platform'});
  world.supplies.push({id:'medkit:0',kind:'medkit',platformId:start.id,x:start.x+1,y:1.2});
  arena.prop(theme.landmark,floor,11,9);arena.finish(start,flag);world.finish=flag;
  theme.finishWorld?.(world,builder);
  for(const r of world.rooms.slice(0,-1)) {
    const next=world.rooms[r.id+1];
    world.doors.push({id:r.id,roomId:r.id,targetRoomId:next.id,platformId:r.exitId,offsetX:2.5,kind:next.kind,reward:next.reward});
  }
  Object.assign(world,{minX:world.rooms[0].left,maxX:world.rooms.at(-1).right,
    minY:Math.min(...world.rooms.map(r=>r.fallY))-3,maxY:Math.max(...world.rooms.map(r=>r.top))+7,
    requiredFlowers:0,signature:world.rooms.map(r=>r.name+':'+r.stops.map(s=>s.key+'@'+s.platformId).join(',')).join('|')});
}
