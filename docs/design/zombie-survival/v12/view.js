const $=id=>document.getElementById(id),view=$('canvas'),c=view.getContext('2d'),pub='../../../public/'
const img={},art=(k,path)=>{const im=img[k]=new Image();im.src=path;return im.decode()}
const glyph=k=>'<i style="background-image:url('+icons[k]+')" aria-hidden="true"></i>'
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const world={x:0,y:0,w:400,h:230,scale:1}
let state,modal='loading',last=0,lastHUD=''
const spriteKeys=['boss','lamp','flowers','bridge']
const ready=Promise.all([
 art('map','v10/valley.webp'),...Object.entries(family).flatMap(([id,f])=>[
  art('body'+id,pub+'assets/'+(id==='little'?'sister':id)+'-player.webp'),
  art('arms'+id,id==='mom'?'v12/fire.svg':pub+'assets/'+f.icon+'.webp')
 ]),
 ...spriteKeys.map(k=>art(k,pub+'town/'+k+'.webp')),
 ...journey.flatMap(a=>['c','o','t'].map(k=>art(k+a.id,'v10/'+k+a.id+'.webp')))
])
const stamp=(key,x,y,h,dir=1,angle=0)=>{
 const image=typeof key==='string'?img[key]:key,w=h*image.width/image.height
 c.save();c.translate(x,y);c.scale(dir,1);c.rotate(angle);c.drawImage(image,-w/2,-h,w,h);c.restore()
}
function oval(x,y,rx,ry,color,edge,width=.65){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill()
 if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function rectangle(x,y,w,h,fill,edge,r=1){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
 if(edge){c.lineWidth=.55;c.strokeStyle=edge;c.stroke()}
}
function label(x,y,text,bg='#fff9e9',fg='#173753',size=5.2){
 c.save();c.font='bold '+size+'px wen, sans-serif';c.textAlign='center';c.textBaseline='middle'
 const w=c.measureText(text).width+5
 rectangle(x-w/2,y-size*.84,w,size*1.68,bg,'#563620',2)
 c.fillStyle=fg;c.fillText(text,x,y+.18);c.restore()
}
function stroke(points,col,width,dash=[]){
 c.save();c.lineWidth=width;c.strokeStyle=col;c.setLineDash(dash);c.beginPath()
 for(const [x,y] of points)c.lineTo(x,y)
 c.stroke();c.restore()
}
function contour(p){
 c.moveTo(p[0],p[1])
 for(let j=2;j<p.length;j+=2)c.lineTo(p[j],p[j+1])
 c.closePath()
}
// 角落里的接路始终画在世界上，过关只换守卫状态。
function walkway(road){
 c.save()
 c.lineCap='butt'
 stroke(road,'#613e31',30)
 stroke(road,'#b9824b',28.7)
 stroke(road,'#ffcf87',26.8)
 stroke(road,'#ab6a39',26.8,[.65,4.8])
 stroke(road,'#ffe8ad',26.8,[.38,5.07])
 let len=0
 for(let i=1;i<road.length;i++){
  const [x,y]=road[i-1],[dx,dy]=[road[i][0]-x,road[i][1]-y],d=Math.hypot(dx,dy)
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx))
  for(let t=2;t<d;t+=5.45){
   const u=2+Math.sin(t*4+len)*5
   stroke([[t,u-6],[t+.15,u+6]],'#c9975a',.24)
   for(const m of [-1,1])oval(t,m*11,.38,.38,'#7e553b')
  }
  for(const m of [-1,1]){
   stroke([[0,m*13.4],[d,m*13.4]],'#76492e',1.45)
   stroke([[0,m*13],[d,m*13]],'#ffc369',.48)
   for(let t=0;t<=d;t+=d/2){
    oval(t,13.6*m,2,2,'#894623','#542c15',.35)
    oval(t,13.6*m-1,1.55,1.55,'#ffd390','#8c572e',.25)
   }
  }
  c.restore();len+=d
 }
 c.restore()
}
function terrainArt(){
 c.drawImage(img.map,0,0,1536,1024)
 walkway([[424,487],[410,453],[391,419],[364,397]])
 walkway([[1400,536],[1416,565],[1421,600]])
 c.save();c.translate(1185,99);c.rotate(-.17);c.drawImage(img.bridge,-52,-32,104,59);c.restore()
 for(const [x,y] of [[392,456],[406,421],[430,453],[1394,570],[1437,589]])stamp('flowers',x,y,13)
}
const landscape=document.createElement('canvas')
function town(s){
 c.drawImage(landscape,0,0,1536,1024)
 c.beginPath();c.rect(0,0,1536,1024);contour(s.a.land)
 for(const p of s.a.holes||[])contour(p)
 c.fillStyle='#15234039';c.fill('evenodd')
 c.beginPath();contour(s.a.land);c.strokeStyle='#fff7bfbd';c.lineWidth=.96;c.setLineDash([2,3]);c.stroke();c.setLineDash([])
}
function drawGate(s){
 const {x,y}=s.gate,[,,dx,dy]=s.a.out,open=s.step==='exit'
 const line=(a,b)=>[x+(dy||.36)*a,y+dx*a-b]
 if(!open){
  for(const h of [4,10]){stroke([line(-21,h),line(21,h)],'#4d261b',2);stroke([line(-21,h),line(21,h)],'#e76136',1,[2,2])}
 }else{
  oval(x,y,13,8,'#ffe05f75','#fff9cb',1)
  for(let i=-1;i<2;i++){
   c.save();c.translate(x+i*6*dx,y+i*6*dy);c.rotate(Math.atan2(dy,dx));stroke([[-2,-3],[1,0],[-2,3]],'#39743b',1.7);c.restore()
  }
 }
 for(const j of [-1,1]){
  const [a,b]=line(20*j,0);stamp('lamp',a,b,26)
 }
 label(x,y-(dx?48:36),open?(s.i===8?'终点旗':'去'+journey[s.i+1].name):'关口未开',open?'#ffdf64':'#ffeae1')
 if(open){
  stroke([[x+7,y],[x+7,y-29]],'#613b25',1.2)
  c.fillStyle='#e44929';c.beginPath();c.moveTo(x+7,y-28);c.lineTo(x+22,y-24);c.lineTo(x+7,y-19);c.fill()
 }
}
function meter(x,y,w,percent,fill){
 rectangle(x-w/2,y,w,3,'#3b2932','#fff0d1')
 if(percent>0)rectangle(x-w/2+.46,y+.43,(w-.92)*percent,2.1,fill,null,.65)
}
function diamond(s,k){
 const {x,y}=s.gems[k],on=s.gifts===k,done=s.gifts>k
 c.save();if(!on)c.globalAlpha=done?.66:.42
 if(dist(s.hero,s.gems[k])<16)c.globalAlpha=.48
 oval(x,y,13,6,'#0cd9d655',on?'white':'#91d8f4')
 stamp('c'+s.a.id,x,y-1,on?22:16)
 if(on){
  rectangle(x-10,y-28,20,4,'#113653','#fffbe3')
  for(let j=0;j<5;j++)oval(x-7.6+j*3.8,y-26,1.39,1.39,j>=s.life?'#506371':'#77fffd')
  if(dist(s.hero,s.gems[k])>29)label(x,y-34,s.step==='seek'?'靠近守晶':'守住这里')
 }else if(done)label(x,y-21,'已守住','#d3f5da')
 c.restore()
}
function tower(s){
 const {x,y}=s.fort,dim=s.gifts<2,key=(s.i===2||s.i===8?'t':'o')+s.a.id
 if(!s.fort.hp){oval(x,y,14,6,'#5d3e284b');return}
 c.save();if(Math.abs(x-s.hero.x)<20&&s.hero.y<y&&s.hero.y>y-55)c.globalAlpha=.47
 oval(x+3,y,21,6,'#4e36295c');stamp(key,x,y+1,43)
 if(dim){oval(x,y-3,22,9,'#5639ab48','#f1cbff',1);label(x,y-48,'守晶后可拆','#f5e3ff')}
 else{meter(x,y-47,29,s.fort.hp/s.fort.max,'#ff5944');label(x,y-54,s.a.tower)}
 c.restore()
}
function enemy(s,z){
 const {x,y}=z,h=z.boss?41:z.kind==='runner'?16:19.5
 c.save();if(dist(z,s.hero)<13)c.globalAlpha=.64
 oval(x,y,h*.34,h*.1,'#4e323957')
 if(z.flash>0)c.globalAlpha=.53
 if(z.freeze>.35)oval(x,y-h/2,h*.68,h*.7,'#57dfff88','#d7ffff',1.5)
 const action=z.boss&&z.clock-s.time<.55?'lift':z.arming>1?'bite':''
 drawMonster(c,z,h,action,reduced)
 if(z.arming>0)meter(x,y-h-4,14,z.arming/1.65,'#fa4d2c')
 else if(z.hp<z.max&&!z.boss)meter(x,y-h-4,12,z.hp/z.max,'#ff7055')
 if(z.boss){
  stamp('c'+s.a.id,x-7*Math.cos(z.dir*turn/8),y-h+8,9)
  label(x,y-h-6,s.a.boss,'#792834','#fff8d1')
 }
 c.restore()
}
// 用与伤害相同的中心、半径和时间绘制技能，屏幕纵向与路面一同缩短。
function zoneArt(s,a){
 if(a.age<0)return
 const {x,y,r}=a,f=family[s.id],q=a.age/a.duration,t=reduced?0:a.age
 c.save()
 c.globalAlpha=clamp((1-q)*4,0,1)
 oval(x,y,r,r*.75,f.color+'44',f.ink,1.2)
 oval(x,y,r-1.4,(r-1.4)*.75,'transparent','#fffce6',.72)
 if(s.id==='dad'){
  for(let j=0;j<6;j++){
   const v=j*Math.PI/3,pt=(b,d)=>[x+Math.cos(b)*d,y+Math.sin(b)*d*.75]
   stroke([[x,y],pt(v,r*.91)],'#efffff',2.6)
   for(const sign of [-1,1])stroke([pt(v,r*.48),pt(v+sign*.31,r*.72)],'#d8ffff',2.4)
   stamp('armsdad',...pt(v,r*.8),14,1,t*.7)
  }
  const wave=r*Math.min(1,(t%1.5)*2)
  oval(x,y,wave,wave*.75,'#ffffff15','white',1.5)
 }else if(s.id==='mom'){
  for(let j=0;j<18;j++){
   const b=j*2.4,d=r*Math.sqrt((j+.3)/18)*.91
   stamp('armsmom',x+Math.cos(b)*d,y+Math.sin(b)*d*.75,13+4*Math.sin(t*9+j))
  }
 }else if(s.id==='sister'){
  for(let j=0;j<5;j++){
   const b=t*6+j*2*Math.PI/5,d=r*(.76+.1*Math.cos(t*4+j))
   c.beginPath();c.ellipse(x,y,d,d*.75,0,b-.9,b)
   c.strokeStyle='#fff0cd';c.lineWidth=2.7;c.stroke()
   stamp('armssister',x+Math.cos(b)*d,y+Math.sin(b)*d*.75+4,12,1,b)
  }
 }else{
  const d=(1-Math.min(1,q*3))*36
  for(const dx of [-1,0,1])stroke([[x+dx*12,y-74-d],[x+dx*12,y-d]],'#fffab099',2)
  stamp('armslittle',x,y-d+12,35,1,t*3)
  for(let j=0;j<9;j++){
   const b=j*2*Math.PI/9
   oval(x+Math.cos(b)*r*q,y+Math.sin(b)*r*q*.75,1.5,1.5,'#ffff99','white')
  }
 }
 c.restore()
}
function selectFamily(id){
 const f=family[id]
 const i=state.i
 state=level(i,null,id)
 const face=$('face')
 face.getContext('2d').clearRect(0,0,256,256)
 face.getContext('2d').drawImage(f.portrait,-80,-80,416,416)
 face.setAttribute('aria-label',f.name)
 $('attack').querySelector('img').src=img['arms'+id].src
 $('attack').title=f.weapon+'　点一下连续普攻，再点一下停止'
 $('skill').title=f.skill+'　'+f.effect+'，冷却 '+f.cd+' 秒'
 $('skill').style.setProperty('--ink',f.ink)
 lastHUD='';resume()
}
function roster(){
 const basics={dad:'命中短暂冰冻',mom:'周围溅射 9 点',sister:'回程再打 8 点',little:'穿过沿途敌人'}
 for(const [id,f] of Object.entries(family)){
  const card=document.createElement('button')
  card.className='choice'
  card.style.setProperty('--ink',f.ink)
  card.style.setProperty('--tint',f.color+'54')
  card.innerHTML='<span class="picture"></span><span><b>'+f.name+'<small>生命 '+f.hp+'　跑速 '+f.speed+'</small></b>'+
   '<span class="line"><kbd>Z</kbd><img alt="" src="'+img['arms'+id].src+'">'+f.weapon+'　'+f.power+' 点</span>'+
   '<span class="detail">每 '+f.gap+' 秒一发，'+basics[id]+'</span>'+
   '<span class="line"><kbd>K</kbd><strong>'+f.skill+'</strong>　冷却 '+f.cd+' 秒</span>'+
   '<span class="detail">'+f.effect+'<br>范围伤害 '+f.damage+'</span></span>'
  const drawActor=townActor(id,img['body'+id],img['arms'+id])
  const portrait=drawActor({walk:0,aim:1,facing:1},0,true).image
  card.firstChild.append(portrait)
  f.portrait=portrait
  card.onclick=()=>selectFamily(id)
  $('family').append(card)
 }
}
function player(s){
 const p=s.hero,h=family[s.id].height
 oval(p.x,p.y,8,3.8,p.immune?'#fa4444a8':'#eab6478c','#fffde8',1)
 c.save()
 if(p.immune>.65)c.globalAlpha=.65
 drawFamily(c,s.id,p,s.time,h,img,reduced)
 c.restore()
 c.beginPath();c.moveTo(p.x-3.6,p.y-h-8);c.lineTo(p.x+3.6,p.y-h-8);c.lineTo(p.x,p.y-h-3);c.closePath()
 c.fillStyle='#ffe367';c.fill();c.lineWidth=.85;c.strokeStyle='#512d20';c.stroke()
}
function follow(s){
 const ratio=view.width/view.height
 world.w=clamp(224*ratio,228,486);world.h=Math.min(435,world.w/ratio)
 world.w=world.h*ratio
 world.x=clamp(s.hero.x-world.w/2,0,1536-world.w)
 world.y=clamp(s.hero.y-10-world.h/2,0,1024-world.h)
 world.scale=view.width/world.w
}
function draw(s){
 follow(s)
 const {x,y,w,h,scale}=world
 c.setTransform(scale,0,0,scale,-x*scale,-y*scale);c.lineCap='round';c.lineJoin='round'
 town(s)
 if(s.path.length){
  const path=[s.hero,...s.path].map(p=>[p.x,p.y])
  stroke(path,'#165464bd',1.7,[.5,3]);stroke(path,'#fffeaa',.8,[.5,3])
  const end=s.path.at(-1);oval(end.x,end.y,4,2.7,'#ffec80a0','#1b565a')
 }
 if(s.step==='siege'){
  oval(s.fort.x,s.fort.y,TOWER_RANGE,TOWER_RANGE*.75,'#ffda4214','#fff396',1.1)
 }else if(s.step==='boss'){
  oval(s.hero.x,s.hero.y,family[s.id].range,family[s.id].range*.75,'#74e9ff07','#ffffe38c',.6)
 }
 for(const a of s.zones)zoneArt(s,a)
 for(const q of s.warnings){
  oval(q.x,q.y,q.r,q.r*.75,q.burst?'#ffde8ec7':'#ef3c3559','#bb2b1f',.92)
  if(!q.burst)oval(q.x,q.y,q.r*(1-q.life/q.delay),q.r*.75*(1-q.life/q.delay),'#ff50375e','#fffee0')
 }
 const layers=[[s.gate.y,()=>drawGate(s)],[s.fort.y,()=>tower(s)]]
 s.gems.forEach((p,k)=>layers.push([p.y,()=>diamond(s,k)]))
 for(const z of s.monsters)layers.push([z.y,()=>enemy(s,z)])
 layers.sort((a,b)=>a[0]-b[0]);for(const [,fn] of layers)fn()
 player(s)
 for(const b of s.shots){
  if(b.delay>0)continue
  const arm=img['arms'+s.id],progress=clamp(b.t/.085,0,1)
  const handSize=heroMotion[s.id].size*family[s.id].height/100*arm.height/arm.width
  const size=mixHero(handSize,s.id==='sister'?9.2:12,progress)
  stamp('arms'+s.id,b.x,b.y-b.lift+size/2,size,1,s.id==='mom'?0:b.t*22)
 }
 for(const f of s.fx){
  c.save();c.globalAlpha=Math.min(1,f.ttl*4);c.fillStyle=f.color;c.strokeStyle='#522e21';c.lineWidth=1.3;c.font='bold 6px wen, sans-serif';c.textAlign='center'
  const top=f.y-(.64-f.ttl)*20
  c.strokeText(f.text,f.x,top);c.fillText(f.text,f.x,top);c.restore()
 }
 const target=aim(s),dx=target.x-s.hero.x,dy=target.y-s.hero.y
 if(target.x<x+20||target.x>x+w-20||target.y<y+42||target.y>y+h-23){
  const k=Math.min((w*.42)/Math.max(1,Math.abs(dx)),(h*.31)/Math.max(1,Math.abs(dy)))
  const ax=clamp(s.hero.x+dx*k,x+14,x+w-14),ay=clamp(s.hero.y+dy*k,y+20,y+h-29)
  c.save();c.translate(ax,ay);c.rotate(Math.atan2(dy,dx))
  oval(0,0,7,7,'#fff5cf','#673d23')
  stroke([[-2,-3.4],[2,0],[-2,3.4]],'#ac3f17',1.8);c.restore()
 }
}
function map(canvas,s,full){
 const m=canvas.getContext('2d'),k=canvas.width/1536
 m.setTransform(k,0,0,k,0,0)
 m.drawImage(full?landscape:img.map,0,0,1536,1024);m.fillStyle='#0b203644';m.fillRect(0,0,1536,1024)
 const spots=[[760,428],[216,338],[306,170],[793,132],[1305,169],[1251,418],[1282,625],[735,739],[280,703]]
 const dot=(x,y,r,fill)=>{m.beginPath();m.arc(x,y,r,0,2*Math.PI);m.fillStyle=fill;m.fill();m.lineWidth=full?4:10;m.strokeStyle='#fff7de';m.stroke()}
 if(full){
  m.strokeStyle='#fff1a6';m.setLineDash([14,9]);m.lineWidth=7;m.beginPath()
  m.moveTo(...start)
  for(const [x,y] of [[677,536],[564,460],[489,489],[420,478],[391,419],[303,427],[185,447],[236,398],[354,363],[365,305],[223,273],[167,213],[185,145],[331,97],[447,122],[490,217],[553,223],[702,215],[847,208],[1016,220],[1073,149],[1183,108],[1280,77],[1418,111],[1457,226],[1330,296],[1348,365],[1238,353],[1091,399],[1090,484],[1239,473],[1403,498],[1418,579],[1380,645],[1241,683],[1119,752],[1035,807],[889,826],[647,847],[494,780],[377,749],[268,841],[134,826]])m.lineTo(x,y)
  m.stroke();m.setLineDash([])
  spots.forEach(([x,y],i)=>{
   m.fillStyle=i===s.i?'#ffdf7b':i<s.i?'#d2f3dd':'#fff9e9'
   m.strokeStyle='#60381d';m.lineWidth=4;m.beginPath();m.roundRect(x-115,y-32,230,64,14);m.fill();m.stroke()
   m.textAlign='center';m.textBaseline='middle';m.font='bold 36px wen,sans-serif';m.fillStyle='#15354c'
   m.fillText((i+1)+' '+journey[i].name,x,y)
  })
 }else{
  m.strokeStyle='#fff';m.lineWidth=11;m.strokeRect(world.x,world.y,world.w,world.h)
 }
 const p=aim(s)
 dot(p.x,p.y,full?14:28,'#0698cd');dot(s.hero.x,s.hero.y,full?12:23,'#dc2838')
}
function hud(s){
 const boss=s.monsters.find(z=>z.boss),n=s.i+1
 const clock=Math.ceil(Math.max(0,LIMIT-s.time))
 $('time').textContent=String(Math.floor(clock/60)).padStart(2,'0')+':'+String(clock%60).padStart(2,'0')
 $('clock').classList.toggle('urgent',clock<=15)
 const f=family[s.id],wait=Math.max(0,s.readyAt-s.time),danger=inDanger(s)
 $('skill').disabled=wait>0||s.step==='exit'
 $('skill').querySelector('span').textContent=wait?'冷却 '+Math.ceil(wait)+' 秒':f.skill
 $('skill').querySelector('i').style.width=100*(1-wait/f.cd)+'%'
 $('attack').classList.toggle('active',held.has('z'))
 $('health').textContent=s.hero.hp
 $('hp').firstChild.style.width=100*s.hero.hp/f.hp+'%'
 $('bossbar').hidden=!boss
 if(boss){
  $('bossbar').querySelector('span').textContent=s.a.boss+'　'+boss.hp+' / '+boss.max
  $('bossbar').querySelector('b').style.width=100*boss.hp/boss.max+'%'
 }
 $('notice').hidden=s.time>=s.tip||!!boss
 $('notice').textContent=s.toast
 $('hint').hidden=s.started
 const key=[danger,s.id,s.i,s.wave,s.step,s.auto,s.spawn,dist(s.hero,s.fort)<TOWER_RANGE,s.monsters.length,s.life,!!boss,s.fort.hp].join()
 if(key===lastHUD)return
 lastHUD=key
 $('name').textContent='第 '+n+' 关　'+s.a.name
 const cue={
  seek:['靠近第 '+(s.wave+1)+' 颗水晶','守住这一波，获得「'+s.a.gifts[s.wave]+'」','去水晶旁'],
  defend:['第 '+(s.wave+1)+' 波　守住水晶','第 '+s.spawn+' / '+s.packs+' 批　水晶 '+s.life+' / 5','回防水晶'],
  siege:['拆掉'+s.a.tower,(dist(s.hero,s.fort)<TOWER_RANGE?'攻击敌塔，躲开红圈　':'走进金圈才能拆塔　')+s.fort.hp+' / '+s.fort.max,'靠近敌塔'],
  boss:['最后一波　'+(boss?'打败 BOSS':'清掉守军'),(boss?s.a.skill+'　':'')+'还剩 '+s.monsters.length+' 只',boss?'追赶首领':'追赶守军'],
  exit:['关口已开　'+(n===9?'冲向终点':'跑到'+journey[n].name),'时间到之前，穿过金色路标',n===9?'冲向终点':'跑向关口']
 }[s.step]
 $('mission').textContent=cue[0];$('sub').textContent=cue[1];$('way').textContent=danger?'快躲开':cue[2]
 $('way').classList.toggle('danger',danger)
 $('way').title=danger?'跑到旁边的安全位置':'按当前可走的路前往目标'
 $('mark').src=img[s.step==='boss'?'boss':s.step==='exit'?'lamp':s.step==='siege'?(s.i===2||s.i===8?'t':'o')+s.a.id:'c'+s.a.id].src
 $('attack').setAttribute('aria-pressed',s.auto)
 $('attack').querySelector('span').textContent=s.auto?'停止':'普攻'
 $('buffs').innerHTML=s.a.gifts.slice(0,s.gifts).map((t,i)=>'<span title="'+styles[s.i][i]+'"><img src="'+img['c'+s.a.id].src+'" alt="">'+t+'</span>').join('')
}
function drawAll(){
 if(!state)return
 draw(state);hud(state);map($('radar').firstChild,state,false)
}
function resize(){
 const r=view.getBoundingClientRect(),p=Math.min(devicePixelRatio||1,2,2100/r.width)
 view.width=round(r.width*p);view.height=round(r.height*p)
 drawAll()
}
function resume(){
 modal='';held.clear();document.querySelector('main').inert=false;$('cover').hidden=true;last=performance.now();drawAll()
}
function retry(){state=level(state.i,null,state.id);state.started=false;lastHUD='';resume()}
function overlay(type){
 if(!state)return
 const s=state
 held.clear();modal=type
 $('sheet').classList.remove('gait','study')
 $('study').hidden=true;$('playControls').querySelector('.major')?.remove()
 $('motions').hidden=true;$('detail').hidden=false
 const pick=type==='pick',full=type==='map',win=type==='win',lost=type==='lost'
 document.querySelector('main').inert=true;$('cover').hidden=false;$('sheet').classList.toggle('wide',full)
 $('family').hidden=!pick;$('sheet').classList.toggle('pick',pick)
 $('avatar').hidden=full||pick;$('atlas').hidden=!full
 $('avatar').src=img[lost?'boss':'c'+s.a.id].src
 $('title').textContent=pick?'谁来守住小镇？':full?'全镇路线':win?'九关全部通过！':lost?s.lost:'休息一下'
 const gifts=s.a.gifts.slice(0,s.gifts).map((t,i)=>t+'　'+styles[s.i][i]).join('\n')
 $('detail').textContent=pick?(s.started?'选好家人后，从本关入口重新出发。':'选一位家人出发。每关 3 分钟，跑出红圈，守住水晶！'):
 full?'红点是'+family[s.id].name+'，蓝点是目标。黄底是当前关卡。看地图时暂停计时。':
 win?'你守住了 18 颗水晶，拆掉了 9 座塔，打败了 9 个首领。':
 lost?'第 '+(s.i+1)+' 关　'+s.a.name+'\n'+(s.step==='exit'?'打赢了还要在倒计时结束前跑过关口。':'再试一次，从本关入口出发。'):
 '每关 3 分钟，先守两颗水晶，再拆敌塔。\n打败首领和守军，跑过关口才算赢。\n\n点地面或用方向键、WASD 移动。\n按住 Z 普攻，点击普攻按钮可以连续攻击。\n按 K 放「'+family[s.id].skill+'」，冷却 '+family[s.id].cd+' 秒。\n红圈落地前跑出去。空格或 Esc 暂停。'+(gifts?'\n\n本关本领\n'+gifts:'')
 if(full)map($('atlas'),s,true)
 const box=$('sheet').querySelector('.buttons');box.replaceChildren()
 function option(t,fn,primary){
  const b=document.createElement('button');b.textContent=t;b.onclick=fn
  if(primary)b.className='major'
  box.append(b)
 }
 if(pick){
  option('看家人动作',familyPage);option('看僵尸走路',gaitPage)
  if(s.started)option('返回',()=>overlay(s.lost?'lost':'pause'))
 }
 else if(win)option('再闯一次',()=>{state=level(0);lastHUD='';overlay('pick')},true)
 else if(lost){option('重试本关',retry,true);option('换人重试',()=>overlay('pick'))}
 else{
  option('继续闯关',resume,true)
  if(!full){option('看家人动作',familyPage);option('看僵尸走路',gaitPage);option('重试本关',retry);option('换人重试',()=>overlay('pick'))}
 }
}
function frame(now){
 if(modal==='study'&&!study.paused){
  const cycle=study.mode==='walk'?.88:1.23
  study.phase=(study.phase+Math.max(0,Math.min(.08,(now-last)/1000))*(study.slow?.5:1)/cycle)%1
  paintStudy()
 }
 if(modal==='gait'&&!poses.paused){
  poses.time+=Math.max(0,Math.min(.08,(now-last)/1000))*(poses.slow?.5:1)
  showGait()
 }
 if(!modal&&state){
  let delta=Math.max(0,(now-last)/1000)
  if(state.started){
   while(delta>0&&!state.won&&!state.lost){
    const dt=Math.min(delta,1/60)
    state=tick(state,dt);delta-=dt
   }
   drawAll()
   if(state.lost||state.won)overlay(state.lost?'lost':'win')
  }
 }
 last=now;requestAnimationFrame(frame)
}
function guide(){
 if(modal)return
 const s=state
 if(inDanger(s)){dodge(s);return}
 go(s,aim(s))
 const stop={defend:16,seek:15,siege:43,boss:50,exit:0}[s.step]
 while(s.path.length&&dist(s.path.at(-1),aim(s))<stop)s.path.pop()
}
$('way').onclick=guide
function useSkill(){
 if(modal||state.time<state.readyAt||state.step==='exit')return
 if(!state.monsters.length){
  msg(state,state.step==='siege'?'按 Z 拆塔，技能留给首领':'等僵尸靠近再放技能')
  return
 }
 skill(state);hud(state)
}
$('skill').onclick=useSkill
$('attack').onclick=()=>{if(!modal){state.started=true;state.auto=!state.auto;hud(state)}}
$('radar').onclick=$('map').onclick=()=>overlay('map')
$('pause').onclick=()=>overlay('pause')
$('pause').innerHTML=glyph('Pause');$('map').insertAdjacentHTML('afterbegin',glyph('MapTrifold'))
$('way').title='按当前可走的路前往目标'
view.onpointerdown=e=>{
 if(modal||e.button!==0)return
 const r=view.getBoundingClientRect()
 go(state,{x:world.x+(e.clientX-r.left)/r.width*world.w,y:world.y+(e.clientY-r.top)/r.height*world.h})
}
window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(e.ctrlKey||e.metaKey||e.altKey||!state)return
 if(modal==='study'){
  if(k==='escape')overlay(study.from)
  else if(k===' '&&!e.repeat)holdStudy(!study.paused)
  else if(k==='z'||k==='k')studyMode(k==='z'?'shot':'skill')
  else return
  e.preventDefault();return
 }
 if(k==='escape'||k===' '){
  e.preventDefault();if(e.repeat)return
  if(!modal)overlay('pause')
  else if(modal==='gait')overlay(poses.from)
  else if(modal==='pick'&&state.started)overlay(state.lost?'lost':'pause')
  else if(modal==='pause'||modal==='map')resume()
  return
 }
 if(modal)return
 if(k==='k'){
  e.preventDefault()
  if(!e.repeat)useSkill()
  return
 }
 if(['w','a','s','d','z','arrowup','arrowleft','arrowdown','arrowright'].includes(k)){
  e.preventDefault();held.add(k);state.started=true
  if(k==='z')fire(state)
 }
})
window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
function rest(){held.clear();if(!modal&&state?.started)overlay('pause')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)rest()})
window.addEventListener('blur',rest)
window.addEventListener('resize',resize)
ready.then(()=>{
 // 预绘共同底图，切关时镜头、道路和桥面不重建。
 landscape.width=3072;landscape.height=2048
 view.width=3072;view.height=2048
 c.setTransform(2,0,0,2,0,0);c.lineJoin='round';terrainArt()
 landscape.getContext('2d').drawImage(view,0,0)
 roster()
 state=level(0);resize();overlay('pick')
 if(location.hash==='#family-motion')familyPage()
 document.fonts.ready.then(resize);requestAnimationFrame(frame)
}).catch(e=>{$('title').textContent='小镇没能打开，请刷新重试';console.error(e)})
