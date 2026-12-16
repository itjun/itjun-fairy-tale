import * as THREE from 'three';
import { drawPortrait } from './family-art.js';
import { familyIndex, glideArm, rad } from './family-motion.js';

// 翼面绕操纵架顶端俯仰，握杆和人物共用原画坐标，不随风拉伸。
const mount = [202,-315];
export function gliderView(game,extent) {
  const pivot = new THREE.Group();
  pivot.visible = false;
  pivot.position.set(mount[0]/extent,-mount[1]/extent,.025);
  game.playerViews[0].add(pivot);
  const sail = new THREE.Mesh(game.planeGeometry,game.spriteMaterial('sky-glider'));
  const width = 1720/extent;
  sail.scale.set(width,width*sail.material.map.image.height/sail.material.map.image.width,1);
  sail.position.set(-.17*width,.015*width,0);
  pivot.add(sail);
  return player => {
    pivot.visible = !!player.gliding;
    if (!pivot.visible) return;
    if (game.isReducedMotion) { pivot.rotation.z=0; return; }
    const open = THREE.MathUtils.smoothstep(game.elapsed-player.openedAt,0,.18);
    pivot.rotation.z = THREE.MathUtils.clamp(player.vy*.009,-.05,.08) - .1*(1-open);
  };
}

// 原画的衣服随身体向前倾，头和马尾保持直立。躯干由吊带托住，握杆的手不参与投掷。
export function drawPilot(c,extent,id,art,t,prop,drawFingers) {
  const {r,turn,tilt,hand,elbow,grip}=glideArm(id,t);
  const ink='#242224';
  c.clearRect(0,0,extent,extent);
  c.save();
  c.translate(extent/2,extent/2);
  c.lineJoin='round';
  function line(points,width,color=ink){
    c.beginPath();
    for(const point of points)c.lineTo(...point);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function tube(points){
    line(points,28,'#302c37');
    line(points,18,'#9296a2');
    line(points,8,'#f5f2eb');
  }
  const rear=[-43,166], front=[407,143];
  tube([mount,front,rear]);
  line([[-72,-295],[-73,47]],16);
  c.save();
  c.translate(99,16);
  c.rotate(rad(78));
  const top=id==='dad'?236:id==='mom'?286:250;
  c.scale(.66,254/(r.hip-top));
  c.translate(-r.cx,-top);
  c.beginPath();c.rect(0,top,627,r.hem-top);c.clip();
  c.beginPath();
  for(const point of [[0,0],[627,0],...r.edge,[627,r.hem],[0,r.hem],...r.left])c.lineTo(...point);
  c.clip();
  drawPortrait(c,id,art);
  c.restore();
  for(const y of [48,101]) {
    line([[-152,y],[-295,y+18],[-329,y+29]],17);
    line([[-318,y+23],[-335,y+33]],28);
  }
  line([[-83,-8],[-70,56],[-56,116]],61);
  line([[-83,-8],[-70,56],[-56,116]],40,'#504858');
  line([[-94,-17],[-85,32]],6,'#8e8390');
  tube([mount,rear]);
  line([[68,50],[46,109],[83,160]],18);
  line([[72,161],[95,160]],36);

  line([[71,21],[145,-18]],18);
  line([[81,18],elbow,hand],17);
  if(id==='dad') drawFingers(c,t,{hand,turn},false);
  else if(id==='mom') line([hand,[hand[0]+35,hand[1]-7]],14);
  else for(const dy of [-17,0,16])line([hand,[hand[0]+29,hand[1]+dy]],10);

  if(prop){
    const width=[104,145,214,118][familyIndex[id]];
    const height=width*prop.height/prop.width;
    c.save();
    c.translate(...grip);
    if(id==='dad'){c.scale(1,tilt);c.rotate(turn+rad(17))}
    c.drawImage(prop,-width/2,-height/2,width,height);
    c.restore();
  }
  if(id==='dad')drawFingers(c,t,{hand,turn},true);

  const [cx,cy,cut]=id==='dad'?[304,133,213]:id==='mom'?[305,176,283]:[318,135,247];
  c.translate(165,-62);
  c.scale(.84,.84);
  c.translate(-cx,-cy);
  c.beginPath();c.rect(0,0,627,cut);c.clip();
  drawPortrait(c,id,art,.21);
  c.restore();
}
