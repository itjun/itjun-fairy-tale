import * as THREE from 'three';
import { drawPilot, gliderView } from './glider-view.js';
import { coverFace, drawPortrait, portraitSource } from './family-art.js';
import { movementFrame, gaitPose, swingArms, drawSteps } from './family-gait.js';
import { familyIndex, familyFrame, bodyCenter, skeleton, release, poseAt, rad } from './family-motion.js';
import { COURSE_ATTACKS } from './characters.js';
import { GRIP_HEIGHT } from './course-actions.js';
import { THROW_RELEASE } from './course-play.js';

// 以 627 单位的原画为基准。四周留出手臂和飞来骨经过头顶的空间。
const extent=1024;
function layer(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=512;
 const c=canvas.getContext('2d');
 c.scale(.5,.5);c.lineCap='round';
 return c;
}

function drawFingers(c,t,pose,front){
 const gap=6+Math.min(1,Math.max(0,(t-release)/52))*7
 c.save()
 c.translate(...pose.hand);c.rotate(pose.turn)
 c.lineCap='round';c.lineJoin='round'
 c.strokeStyle='#242224'
 if(!front){
  c.lineWidth=18;c.beginPath();c.moveTo(-3,0);c.lineTo(10,0);c.stroke()
  c.lineWidth=10;c.beginPath();c.moveTo(4,-3);c.quadraticCurveTo(19,-gap-5,39,-gap);c.stroke()
 }
 if(front){
  c.lineWidth=10;c.beginPath();c.moveTo(4,3);c.quadraticCurveTo(21,gap+5,44,gap);c.stroke()
 }
 c.restore()
}

function drawActor(t,id,art,body,ctx,prop,reachUp,catchReach,gait,isSwinging,isHanging,rear){
 const foot=extent/2+bodyCenter(id)
 const chosen=familyIndex[id], pose=skeleton(t,chosen)
 if(isSwinging)swingArms(pose,gait)
 const {r,angle,width,shoulder,other,free,elbow,wrist,hand,turn,grip,tilt}=pose
 const knotY= r.feet-bodyCenter(id)-GRIP_HEIGHT
 if(isHanging && reachUp){
   hand.splice(0,2,r.cx+12,knotY)
   elbow.splice(0,2,r.cx+158,shoulder[1]-125)
   wrist.splice(0,2,hand[0]+25,knotY+18)
 }else if(catchReach){
   // 飞来骨回到腰前时，姐姐伸手接住，再收回到原画的站姿。
   elbow[0]+=29*catchReach;elbow[1]+=9*catchReach
   wrist[0]+=54*catchReach;hand[0]+=64*catchReach
 }else if(reachUp){
   elbow[0]=shoulder[0]+53;elbow[1]=shoulder[1]-105
   hand[0]=shoulder[0]+60;hand[1]=shoulder[1]-200
   wrist[0]=hand[0];wrist[1]=hand[1]+20
 }
 for(const c of [body,ctx]){
   c.clearRect(0,0,extent,extent)
   c.save();c.translate(extent/2-r.cx,foot-r.feet)
 }
 function piece(points,isTorso=false){
  body.save();body.beginPath()
  for(const [a,b] of points)body.lineTo(a,b)
  body.closePath();body.clip()
  if(isTorso){
   const lag=poseAt(Math.max(0,t-95),chosen)[1]-poseAt(t,chosen)[1]
   drawPortrait(body,id,art,isSwinging?gait.hair:rad(lag*.9))
   if(rear)coverFace(body)
  }else body.drawImage(art,0,0,627,627)
  body.restore()
 }
 if(gait)drawSteps(body,art,r,gait,chosen)
 else for(const [i,leg] of r.leg.entries()){
  const start=i?r.cx:r.cx-120
  piece([[leg-8,r.hip],[leg+8,r.hip],[leg+12,r.hip+19],[start+120,r.feet-34],
         [start+120,627],[start,627],[start,r.feet-34],[leg-12,r.hip+19]])
 }
 body.save()
 body.lineWidth=r.width*.8;body.strokeStyle='#242224'
 const reach=r.reach*.62
 if(isHanging){
   body.beginPath();body.moveTo(...other);body.lineTo(r.cx-158,other[1]-125);body.lineTo(r.cx-12,knotY);body.stroke()
 }else{
   body.translate(...other);body.rotate(reachUp ? rad(-112) : rad(free))
   body.beginPath();body.moveTo(0,0);body.quadraticCurveTo(reach*.52,11,reach,0);body.stroke()
 }
 body.restore()
 body.translate(r.cx,r.hip+7);body.rotate(angle);body.scale(width,1);body.translate(-r.cx,-r.hip)
 piece([[0,0],[627,0],...r.edge,[627,r.hem],[0,r.hem],...r.left],true)
 body.restore()
 const [ax,ay,bx,by,cx,cy]=r.arm
 function bone(sx,sy,tx,ty,from,to,isLast=false){
  const len=Math.hypot(tx-sx,ty-sy)
  const wide=isLast&&chosen>=2?27:r.width*.42
  ctx.save();ctx.translate(...from);ctx.rotate(Math.atan2(to[1]-from[1],to[0]-from[0]))
  ctx.scale(Math.hypot(to[1]-from[1],to[0]-from[0])/len,1)
  ctx.beginPath();ctx.roundRect(-3,-wide,len+(isLast?24:6),2*wide,wide);ctx.clip()
  ctx.rotate(-Math.atan2(ty-sy,tx-sx));ctx.translate(-sx,-sy)
  ctx.drawImage(art,0,0,627,627);ctx.restore()
 }
 ctx.lineWidth=r.width*.73;ctx.lineJoin='round';ctx.strokeStyle='#242224'
 ctx.beginPath();ctx.moveTo(...shoulder);ctx.lineTo(...elbow);ctx.lineTo(...hand);ctx.stroke()
 const wx=bx+(cx-bx)*.71,wy=by+(cy-by)*.71
 bone(ax,ay,bx,by,shoulder,elbow)
 bone(bx,by,wx,wy,elbow,wrist)
 if(chosen===0&&!isSwinging){
  drawFingers(ctx,t,pose,false)
  if(!prop)drawFingers(ctx,t,pose,true)
 }else bone(wx,wy,cx,cy,wrist,hand,true)
 if(chosen===1&&!isSwinging){
  ctx.beginPath();ctx.moveTo(...hand)
  ctx.quadraticCurveTo(hand[0]+15,hand[1]+3,hand[0]+34,hand[1]-7);ctx.stroke()
 }
 // 手臂从头侧绕过时，让脸处在前景，保留刘海和双马尾的原画轮廓。
 const [fx,fy,rx,ry]=[[304,133,77,78],[305,176,109,102],[318,135,115,110],[318,135,115,110]][chosen]
 ctx.translate(r.cx,r.hip+7);ctx.rotate(angle);ctx.scale(width,1);ctx.translate(-r.cx,-r.hip)
 ctx.globalCompositeOperation='destination-out'
 ctx.beginPath();ctx.ellipse(fx,fy,rx,ry,0,0,Math.PI*2);ctx.fill()
 ctx.restore()

 body.drawImage(ctx.canvas,0,0,extent,extent)
 if(!prop)return
 body.save()
 if(id==='sister'&&t>180&&t<505)body.globalCompositeOperation='destination-over'
 body.translate(extent/2+grip[0],foot+grip[1])
 if(id==='dad'){body.scale(1,tilt);body.rotate(turn+rad(17))}
 const span=[104,145,214,118][chosen],height=span*prop.height/prop.width
 body.drawImage(prop,-span/2,-height/2,span,height)
 body.restore()
 if(id==='dad'){
   body.save();body.translate(extent/2-r.cx,foot-r.feet)
   drawFingers(body,t,pose,true);body.restore()
 }
}

// 俯视小镇也用同一套原画、关节和步态，以地面行程驱动双腿。
export function townActor(id, art, weapon) {
 const body=layer(),arm=layer()
 let last
 return (p,elapsed,isReduced)=>{
   const age=elapsed-(p.thrown??-1)
   const isThrowing=age>=0&&age<.24
   const frame=p.leap?'up':p.isMoving?Math.floor(p.walk/16)%8:null
   const direction=isThrowing?p.aim:p.facing
   const t=isThrowing?release+Math.round((1000-release)*age/.24):0
   const key=[t,frame,direction,p.facing].join('/')
   if(key!==last){
     const gait=frame===null?null:gaitPose({frame:isReduced?1:frame,direction:p.facing,slope:0},direction)
     drawActor(t,id,art,body,arm,isThrowing?null:weapon,false,0,gait,!!gait&&!isThrowing,false)
     last=key
   }
   return {image:body.canvas,direction,scale:extent/627}
 }
}

// 一张可复用的 Three.js 贴图。关节、手持武器、发梢用同一时钟，在暂停时停在原帧。
export function familyThrowView(game){
 const body=layer(),arm=layer()
 const map=new THREE.CanvasTexture(body.canvas)
 map.colorSpace=THREE.SRGBColorSpace
 map.generateMipmaps=false;map.minFilter=THREE.LinearFilter
 game.textures.push(map)
 const material=game.material(new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,forceSinglePass:true,transparent:true,alphaTest:.08}))
 const updateGlider=game.world.course.id==='sky'?gliderView(game,extent):null
 let lastFrame
 return function update(mesh,player,size){
   // 场景先于选角加载，出发和读档都以当前角色为准。
   const id=game.survival.character,attack=COURSE_ATTACKS[id]
   const art=game.textureFor(portraitSource(id)).image
   const duration=Math.min(.39,attack.interval)
   const pending=game.waves.find(w=>w.isWindingUp&&!w.slope)
   const age=pending?.age ?? (game.elapsed-(player.throwAt ?? -1))
   const throwing=age>=0&&age<duration
   const reaching=!throwing&&!!(player.gliding||player.flight||player.vine||player.rope||player.grip)
   const canCatch=id==='sister'&&!throwing&&!reaching&&!game.isReducedMotion
   const incoming=canCatch&&game.waves.find(w=>w.isReturning&&!w.slope&&w.remaining<w.speed*.14)
   const sinceCatch=game.elapsed-(player.caughtAt??-1)
   const catchReach=canCatch ? 1-THREE.MathUtils.smoothstep(incoming?incoming.remaining/incoming.speed:sinceCatch,0,.14) : 0
   const movement=movementFrame(player,size,game.world.course.id,game.isReducedMotion)
   const depthPose=!!movement && (movement.rear||movement.front)
   const direction=throwing?(pending?.direction??player.throwDirection):
     catchReach?(incoming?.direction??player.catchDirection):(depthPose?1:(movement?.direction||player.facing))
   const hold=!!pending
   const frame=throwing?Math.round(age<THROW_RELEASE?release*age/THROW_RELEASE:
     release+(1000-release)*(age-THROW_RELEASE)/(duration-THROW_RELEASE)):0
   const t=game.isReducedMotion?(hold?110:throwing?release:0):frame
   const fireIndex=game.isReducedMotion?0:Math.floor(game.elapsed*24)%16
   const isGliding=!!player.gliding
   const step=movement ? `:${movement.frame}:${movement.direction*direction}:${movement.slope*direction}` : ''
   const key=id+':'+!!player.vine+':'+isGliding+':'+(movement?.rear?'rear':movement?.front?'front':'')+':'+(throwing?t+':'+hold:catchReach?'catch'+catchReach:reaching?'reach':'stand')+step
   if(key!==lastFrame){
     if(throwing||reaching||catchReach||movement){
       const prop=hold?(id==='mom'?game.skillEffects.materials.fireFrames[fireIndex].map.image:game.textureFor(attack.icon).image):null
       const gait=movement&&gaitPose(movement,direction)
       if(isGliding)drawPilot(body,extent,id,art,t,prop,drawFingers)
       else drawActor(catchReach?1000:t,id,art,body,arm,prop,reaching,catchReach,gait,!!gait&&!throwing&&!catchReach,!!player.vine,!!movement?.rear)
     }else{
       body.clearRect(0,0,extent,extent)
       const {x,top,bottom}=familyFrame[id]
       body.save();body.translate(extent/2-x,extent/2-(top+bottom)/2)
       drawPortrait(body,id,art)
       body.restore()
     }
     map.needsUpdate=true;lastFrame=key
   }
   material.opacity=mesh.material.opacity
   mesh.material=material
   mesh.scale.set(direction*size*extent/627,size*extent/627,1)
   if(isGliding||throwing||movement||player.isGrounded)mesh.rotation.z=0
   if(player.vine){
     const offset=size*GRIP_HEIGHT/627
     const tilt=player.angle*.46
     mesh.rotation.z=tilt
     mesh.position.x+=offset*Math.sin(tilt)
     mesh.position.y+=offset*(1-Math.cos(tilt))
   }
   updateGlider?.(player)
 }
}
