// 八向对照复用战场的关节、手中武器和出手时刻。用一轮动作的百分比逐帧查看。
const study={id:'sister',mode:'walk',phase:.12,paused:matchMedia('(prefers-reduced-motion: reduce)').matches,slow:false,from:'pick'}
const poseNames={walk:'走路',shot:'Z 普攻',skill:'K 技能'}
function paintStudy(){
 const {id,mode,phase}=study,g=$('directions').getContext('2d')
 const f=family[id],motion=heroMotion[id],walk=mode==='walk',skill=mode==='skill'
 const span=skill?.42:motion.span,release=skill?.42:motion.release/span
 const pct=phase*1.23,elapsed=pct*span
 const caption=walk?'交替迈步':pct<release*.6?'抬手':pct<release?'蓄力':pct<.62?'出手':pct<1?'收招':'站稳'
 const weapon=img['arms'+id]
 g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,840,492)
 g.lineJoin='round';g.lineCap='round';g.textAlign='center';g.textBaseline='middle'
 function ellipse(x,y,w,h,color,border){
  g.beginPath();g.ellipse(x,y,w,h,0,0,turn);g.fillStyle=color;g.fill()
  if(border){g.lineWidth=1.6;g.strokeStyle=border;g.stroke()}
 }
 for(let i=0;i<8;i++){
  const a=i*turn/8,dx=Math.cos(a),dy=Math.sin(a)
  const x=420+Math.round(dx)*259,y=288+Math.round(dy)*155
  const h=(walk?94:85)+4*(f.height-20)/5.6
  const p={x,y,dir:i,isMoving:walk,stride:phase,attack:walk?null:{start:0,dir:i,kind:mode,span}}
  if(walk){
   g.save();g.translate(x,y);g.scale(1,.75);g.rotate(a)
   for(let j=0;j<6;j++){
    const off=(j+phase*2)%6
    g.globalAlpha=.42*(1-off/6)
    ellipse(-15-off*11,j%2?6:-6,4.4,2.6,'#94724a')
   }
   g.restore()
  }
  if(skill&&pct<1){
   g.save();g.globalAlpha=Math.sin(Math.PI*pct)
   ellipse(x,y,76,17,f.color+'55',f.ink)
   ellipse(x,y,49,10,'transparent',f.ink)
   g.restore()
  }
  ellipse(x,y,30,6.5,'#51332435')
  drawFamily(g,id,p,elapsed,h,img)
  if(!walk&&pct>=release&&pct<1){
   const u=(pct-release)/(1-release)
   const hand=heroPose(id,p,span*release)
   const sx=x+hand.wx*.01*h,sy=y+hand.wy*.01*h
   g.save();g.globalAlpha=Math.min(1,(1-u)*4)
   if(skill){
    for(let j=-1;j<=1;j++){
     const b=a+j*.56
     ellipse(sx+Math.cos(b)*u*47,sy+Math.sin(b)*u*34,4.4,4.4,f.color,f.ink)
    }
   }else{
    const w=motion.size*(1+u*.44),ht=w*weapon.height/weapon.width
    const ex=sx+dx*u*64,ey=sy+dy*u*43-Math.sin(u*Math.PI)*8
    g.strokeStyle=f.ink+'80';g.lineWidth=2;g.setLineDash([3,5]);g.beginPath()
    g.moveTo(sx,sy);g.quadraticCurveTo((sx+ex)/2,ey-5,ex,ey);g.stroke()
    g.translate(ex,ey)
    if(id!=='mom')g.rotate(hand.flip*(.6+u*turn))
    g.drawImage(weapon,-w/2,-ht/2,w,ht)
   }
   g.restore()
  }
  g.fillStyle='#203f55';g.font='bold 19px wen,sans-serif'
  g.fillText(['右 →','右下 ↘','下 ↓','左下 ↙','左 ←','左上 ↖','上 ↑','右上 ↗'][i],x,y+27)
 }
 ellipse(420,245,74,63,'#fffdf4','#b79568')
 g.fillStyle=f.ink;g.font='bold 23px wen,sans-serif'
 g.fillText(walk?f.name:skill?f.skill:f.weapon,420,232)
 g.fillStyle='#63442d';g.font='bold 18px wen,sans-serif';g.fillText(caption,420,260)
 $('scrub').value=Math.round(phase*1000)
 $('scrub').setAttribute('aria-valuetext',caption+'，'+Math.round(phase*100)+'%')
}
function studyMode(mode){
 study.mode=mode;study.phase=mode==='walk'?.12:.38
 for(const b of $('poseModes').children)b.setAttribute('aria-pressed',mode===b.value)
 paintStudy()
}
function holdStudy(stop){
 study.paused=stop
 $('holdStudy').textContent=stop?'继续播放':'暂停动作'
}
function familyPage(){
 study.from=modal
 if(modal==='pause')study.id=state.id
 modal='study'
 $('family').hidden=$('avatar').hidden=$('detail').hidden=true
 $('sheet').classList.remove('pick')
 $('sheet').classList.add('study')
 $('title').textContent='家人的八个方向'
 $('study').hidden=false
 const group=(parent,options,current,select)=>{
  parent.replaceChildren()
  for(const [key,title] of Object.entries(options)){
   const b=document.createElement('button')
   b.value=key;b.textContent=title;b.setAttribute('aria-pressed',key===current)
   b.onclick=()=>{
    for(const other of parent.children)other.setAttribute('aria-pressed',other===b)
    select(key)
   }
   parent.append(b)
  }
 }
 group($('actors'),Object.fromEntries(Object.entries(family).map(([id,f])=>[id,f.name])),study.id,id=>{study.id=id;paintStudy()})
 group($('poseModes'),poseNames,study.mode,studyMode)
 const box=$('sheet').querySelector('.buttons')
 box.replaceChildren()
 const back=document.createElement('button')
 back.textContent=study.from==='pick'?'返回选人':'返回暂停页'
 back.className='major';back.onclick=()=>overlay(study.from)
 $('playControls').append(back)
 holdStudy(study.paused)
 $('holdStudy').onclick=()=>holdStudy(!study.paused)
 $('scrub').oninput=()=>{holdStudy(true);study.phase=Number($('scrub').value)/1000;paintStudy()}
 $('slowStudy').onclick=()=>{
  study.slow=!study.slow
  $('slowStudy').textContent=study.slow?'恢复原速':'半速看'
  holdStudy(false)
 }
 $('sheet').scrollTop=0;paintStudy()
}
