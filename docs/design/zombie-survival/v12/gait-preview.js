// 步态对照与战场共用姿势和步幅。移动脚印模拟随行镜头，方便同时看八个方向。
const poses={kind:'walker',time:0,paused:matchMedia('(prefers-reduced-motion: reduce)').matches,slow:false,from:'pick'}
function showGait(){
 const screen=$('tracks'),p=screen.getContext('2d'),kind=poses.kind
 const [name,cycle]=gaitKinds[kind],speed=kind==='runner'?29:kind==='boss'?25:19
 const stride=poses.time*speed/cycle%1
 p.setTransform(2,0,0,2,0,0)
 p.clearRect(0,0,720,414)
 p.textAlign='center';p.textBaseline='middle';p.lineJoin='round'
 function disc(x,y,w,h,col){
  p.beginPath();p.ellipse(x,y,w,h,0,0,turn);p.fillStyle=col;p.fill()
 }
 for(let i=0;i<8;i++){
  const a=turn*i/8,dx=Math.cos(a),dy=Math.sin(a)
  const x=360+Math.round(dx)*221,y=241+Math.round(dy)*135
  p.save();p.translate(x,y);p.scale(1,.75);p.rotate(a)
  for(let j=0;j<8;j++){
   const offset=(j+stride*2)%8
   p.globalAlpha=.4*(1-offset/8)
   disc(-12-offset*10,5*(j%2?1:-1),4,2.7,'#996039')
  }
  p.restore()
  disc(x,y,38,9,'#54352236')
  drawMonster(p,{x,y,kind,dir:i,stride,moving:true},97)
  p.fillStyle='#24455b';p.font='bold 18px wen,sans-serif'
  p.fillText(['右 →','右下 ↘','下 ↓','左下 ↙','左 ←','左上 ↖','上 ↑','右上 ↗'][i],x,y+21)
 }
 disc(360,204,64,60,'#fef9ea')
 for(let i=0;i<8;i++){
  const a=i*turn/8
  p.save();p.translate(360,204);p.rotate(a)
  p.fillStyle='#ad813e';p.beginPath();p.moveTo(50,-5);p.lineTo(61,0);p.lineTo(50,5);p.fill();p.restore()
 }
 p.fillStyle='#23425a';p.font='bold 21px wen,sans-serif';p.fillText(name,360,194)
 p.font='bold 16px wen,sans-serif';p.fillText(poses.paused?'已暂停':poses.slow?'半速':'行走中',360,220)
}
function gaitPage(){
 poses.from=modal
 modal='gait'
 $('sheet').classList.remove('pick')
 $('sheet').classList.add('gait')
 $('family').hidden=$('avatar').hidden=$('detail').hidden=true
 $('motions').hidden=false
 $('title').textContent='僵尸的八个方向'
 const list=$('species'),box=$('sheet').querySelector('.buttons')
 list.replaceChildren();box.replaceChildren()
 for(const [kind,[name]] of Object.entries(gaitKinds)){
  const btn=document.createElement('button')
  btn.textContent=name;btn.setAttribute('aria-pressed',kind===poses.kind)
  btn.onclick=()=>{
   poses.kind=kind
   for(const b of list.children)b.setAttribute('aria-pressed',b===btn)
   showGait()
  }
  list.append(btn)
 }
 const option=(label,fn)=>{
  const b=document.createElement('button')
  b.textContent=label;b.onclick=fn;box.append(b);return b
 }
 const pause=option(poses.paused?'继续走':'暂停动作',()=>{
  poses.paused=!poses.paused;pause.textContent=poses.paused?'继续走':'暂停动作';showGait()
 })
 const slow=option(poses.slow?'恢复原速':'半速看',()=>{
  poses.slow=!poses.slow;slow.textContent=poses.slow?'恢复原速':'半速看';showGait()
 })
 option(poses.from==='pick'?'返回选人':'返回暂停页',()=>overlay(poses.from)).className='major'
 $('sheet').scrollTop=0;showGait()
}
