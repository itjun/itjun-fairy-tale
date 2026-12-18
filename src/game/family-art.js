// 妈妈的马尾单独绕发圈摆动，选角、跳跃和出手共用同一套画法。

function drawMom(c,momArt,swing){
 c.save()
 c.save();c.translate(232,98);c.rotate(swing);c.scale(.88,.88)
 c.lineJoin='round';c.lineCap='round'
 const tail=new Path2D('M 8 7 C -28 -66 -112 -74 -139 -12 C -161 40 -137 101 -197 120 Q -174 133 -155 125 L -164 137 C -55 132 -82 9 -45 1 Q -22 -3 1 23 Z')
 c.fillStyle='#282527';c.strokeStyle='#1b191b';c.lineWidth=9;c.fill(tail);c.stroke(tail)
 c.save();c.clip(tail)
 for(let i=0;i<20;i++){
  c.strokeStyle=['#181719','#373335','#222022','#484348','#1f1e20'][i%5]
  c.lineWidth=2+i%4;c.beginPath();c.moveTo(1,21-1.1*i)
  c.bezierCurveTo(-105,-50-i*3,-54-i*4,106-i*4,-143-3*i,143-i)
  c.stroke()
 }
 c.restore();c.restore()
 // 用原画的脸、刘海、红裙和四肢，发圈后只留一束头发。
 c.save()
 c.clip(new Path2D('M 0 627 V 333 H 225 L 276 287 L 275 271 C 174 244 166 115 269 81 Q 308 61 350 82 C 445 123 438 244 342 270 L 342 298 L 392 332 H 627 V 627 Z'))
 c.drawImage(momArt,0,0,627,627);c.restore()
 c.lineCap='round';c.lineJoin='round'
 c.strokeStyle='#201d20';c.lineWidth=16
 c.beginPath();c.moveTo(202,180);c.bezierCurveTo(208,34,404,34,409,180);c.stroke()
 c.strokeStyle='#321e22';c.lineWidth=28
 const tie=new Path2D('M 210 105 Q 212 85 235 76')
 c.stroke(tie);c.strokeStyle='#e9393a';c.lineWidth=17;c.stroke(tie)
 c.strokeStyle='#ff9761';c.lineWidth=4;c.stroke(new Path2D('M 216 92 Q 221 83 229 81'))
 c.restore()
}
// 造型和动作共用头发轮廓。用原画的刘海、笑脸和衣裙，发尾绕发圈轻摆。
const purpleDresses=new WeakMap()
// 姐妹共用同一张原画，换色只作用于裙子，保留原来的彩笔纹理。
function purpleArt(sisterArt){
 if(purpleDresses.has(sisterArt))return purpleDresses.get(sisterArt)
 const purpleDress=document.createElement('canvas')
 purpleDress.width=sisterArt.naturalWidth;purpleDress.height=sisterArt.naturalHeight
 const c=purpleDress.getContext('2d')
 c.drawImage(sisterArt,0,0)
 c.scale(purpleDress.width/627,purpleDress.height/627)
 c.clip(new Path2D('M292 241 L339 241 L444 487 L196 490Z'))
 c.globalCompositeOperation='color'
 c.fillStyle='#923aee';c.fillRect(190,238,260,259)
 purpleDresses.set(sisterArt,purpleDress);return purpleDress
}
const sisterOutline=()=>new Path2D('M0 627 V250 H200 V138 L207 122 L196 96 Q168 -18 318 -16 Q462 -15 434 95 L422 123 L430 144 V250 H627 V627Z')
const makeTail=()=>new Path2D('M-5 5 C6 -36 54 -41 74 -2 C99 44 67 117 118 149 Q98 154 77 141 L85 154 C25 142 32 77 28 45 Q24 12 -5 14 Z')
function hairTie(c,path,color,shine){
 c.strokeStyle='#271f26';c.lineWidth=25;c.stroke(path)
 c.strokeStyle=color;c.lineWidth=15;c.stroke(path)
 c.strokeStyle='#ffd9cb';c.lineWidth=4;c.stroke(shine)
}
function drawSister(c,swing,art,tie='#f578a7'){
 const tailShape=makeTail()
 c.save();c.lineJoin='round';c.lineCap='round'
 for(const side of [-1,1]){
  c.save();c.translate(side<0?207:420,side<0?88:85)
  c.rotate(swing);c.scale(side,1)
  c.fillStyle='#242225';c.strokeStyle='#1d1b1e';c.lineWidth=10
  c.fill(tailShape);c.stroke(tailShape)
  c.clip(tailShape)
  for(let i=0;i<24;i++){
   c.strokeStyle=['#141416','#3c393d','#242326','#484446','#19191a'][i%5]
   c.lineWidth=2+i%4;c.beginPath();c.moveTo(-4,17-i)
   c.bezierCurveTo(38+i*2,-13-i*3,11+i*2.8,144-i*2,87+i*1.5,156-i*.23);c.stroke()
  }
  c.strokeStyle='#ece2d6';c.lineWidth=2.5
  c.stroke(new Path2D('M17 -10 Q40 -26 56 -8 M62 19 C68 35 64 51 69 77 M48 89 Q51 113 64 126'))
  c.restore()
 }
 c.save();c.clip(sisterOutline());c.drawImage(art,0,0,627,627);c.restore()
 c.strokeStyle='#211f22';c.lineWidth=12
 c.stroke(new Path2D('M211 147 Q207 119 207 92 M418 149 Q422 116 420 86'))
 for(const side of [-1,1]){
  c.save();c.translate(side<0?204:423,side<0?88:85);c.scale(side,1)
  hairTie(c,new Path2D('M-4 -12 Q10 -4 11 16'),tie,new Path2D('M-3 -14 L3 -9'))
  c.restore()
 }
 c.restore()
}
export function drawPortrait(c,id,art,swing=0){
 if(id==='mom')drawMom(c,art,swing)
 else if(id==='little')drawSister(c,swing,purpleArt(art),'#ad6ceb')
 else if(id==='sister')drawSister(c,swing,art)
 else c.drawImage(art,0,0,627,627)
}
export function coverFace(c){
 const hair=c.getImageData(314,48,1,1).data
 c.fillStyle=`rgb(${hair[0]},${hair[1]},${hair[2]})`
 c.beginPath();c.ellipse(314,188,62,74,0,0,Math.PI*2);c.fill()
}
export const portraitSource=id=>id==='little'?'sister-player':id+'-player'
