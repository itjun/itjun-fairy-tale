// 只在设计稿里比较同一镜头下的走位。地面坐标以 1280 × 720 画幅为准。
const $=id=>document.getElementById(id), W=1280,H=720,step=8,cols=W/step,rows=H/step
const pub='../../../public/',assets={},loads={},keys=new Set()
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const icon=k=>'<i aria-hidden="true" style="background-image:url('+icons[k]+')"></i>'
const unit=(x,y)=>({x,y}), point=([x,y])=>unit(x,y)
const metric=(x,y)=>Math.hypot(x,y/.7), gap=(a,b)=>metric(a.x-b.x,a.y-b.y)
const cell=n=>unit((n%cols+.5)*step,(Math.floor(n/cols)+.5)*step)
const index=(x,y)=>Math.floor(x/step)+Math.floor(y/step)*cols
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const stage=$('view'),ctx=stage.getContext('2d')
const species=['walker','orange','runner','pot','valley/door','valley/drummer','valley/frog']
function load(key,path){
 if(!loads[key]){
  const a=assets[key]=new Image()
  a.src=path
  loads[key]=a.decode()
 }
 return loads[key]
}
const common=Promise.all([load('sister',pub+'assets/sister-player.webp'),load('bone',pub+'assets/sister-boomerang.webp'),...species.map(k=>load(k,pub+'town/'+k+'.webp'))])
function art(i){
 return Promise.all([common,load('map'+i,'v11/'+i+'.webp'),...['c','o','t'].map(k=>load(k+i,'v10/'+k+i+'.webp'))])
}
function ground(f){
 const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 c.canvas.width=W;c.canvas.height=H
 c.fill(new Path2D(f.land),'evenodd')
 c.globalCompositeOperation='destination-out'
 for(const [[x,y],r] of [[f.gem,28],[f.tower,60]]){
  c.beginPath();c.ellipse(x,y,r,r*.56,0,0,Math.PI*2);c.fill()
 }
 const pixels=c.getImageData(0,0,W,H).data
 const inside=(x,y)=>x>=0&&x<W&&y>=0&&y<H&&pixels[4*(Math.floor(x)+W*Math.floor(y))+3]>127
 const fit=(x,y)=>inside(x,y)&&inside(x-20,y)&&inside(x+20,y)&&inside(x,y-14)&&inside(x,y+14)&&inside(x-14,y-10)&&inside(x+14,y+10)&&inside(x-14,y+10)&&inside(x+14,y-10)
 const free=new Uint8Array(rows*cols),edge=new Uint8Array(rows*cols)
 for(let n=0;n<free.length;n++){const {x,y}=cell(n);free[n]=y>=76&&fit(x,y)&&fit(x-2,y-2)&&fit(x+2,y-2)&&fit(x-2,y+2)&&fit(x+2,y+2)
  if(free[n])for(const r of [32,44,58])if(!inside(x-r,y)||!inside(x+r,y)||!inside(x,y-r*.7)||!inside(x,y+r*.7)||y<r+62)edge[n]+=3}
 function nearest(p,limit){
  let best=-1,d=Infinity
  for(let n=0;n<free.length;n++)if(free[n]&&(!limit||limit[n]>=0)){
   const {x,y}=cell(n),s=(p.x-x)**2+(p.y-y)**2
   if(s<d){best=n;d=s}
  }
  return best
 }
 // 从终点向外铺路。斜向必须同时能通过两个相邻的正交格。
 function flood(goal){
  const links=new Int32Array(free.length).fill(-1),cost=new Int32Array(free.length).fill(1e7)
  const buckets=[[goal]]
  cost[goal]=0;links[goal]=goal
  for(let k=0;k<buckets.length;k++){
   if(!buckets[k])continue
   for(const a of buckets[k]){
    if(cost[a]!==k)continue
    for(const dy of [-cols,0,cols])for(const dx of [-1,0,1]){
     const n=a+dy+dx
     if(!free[n]||!free[a+dy]||!free[a+dx])continue
     const next=k+edge[n]+(dy?(dx?17:14):10)
     if(next<cost[n]){
      cost[n]=next;links[n]=a
      ;(buckets[next]??=[]).push(n)
     }
    }
   }
  }
  return links
 }
 const home=flood(nearest(point(f.hero)))
 const nearGem=flood(nearest(point(f.gem),home))
 function route(p,target){
  const dest=nearest(target,home),link=flood(dest),path=[]
  let n=nearest(p,home)
  if(gap(cell(n),p)>2)path.push(cell(n))
  while(n!==dest&&n>=0){n=link[n];if(n>=0)path.push(cell(n))}
  return path
 }
 // 遮罩和尺子都从同一张通行图读数。纵深 28 对应横向 40。
 const rulers=f.lines.map(([x,y,vertical])=>{
  const dx=vertical?0:1,dy=1-dx
  let l=0,r=0
  while(inside(x+dx*(l-1),y+dy*(l-1)))l--
  while(inside(x+dx*(r+1),y+dy*(r+1)))r++
  return {x,y,l,r,vertical,count:Math.floor((r-l+1)/(vertical?28:40))}
 })
 const shade=document.createElement('canvas').getContext('2d')
 shade.canvas.width=W;shade.canvas.height=H
 shade.fillStyle='#111f47a3';shade.fillRect(0,0,W,H)
 shade.globalCompositeOperation='destination-out';shade.drawImage(c.canvas,0,0)
 return {fit,home,nearGem,nearest,route,rulers,mask:shade.canvas}
}
function arrange(s,count){
 const {f,d,grid}=s
 const kinds=[d.guard[0],'walker',d.flank,'orange',d.guard[1],'walker','runner',d.guard[0],'orange','walker','orange',d.flank,'walker','runner',d.guard[1],'walker']
 s.foes=[]
 const avoid=[s.hero,point(f.gem),point(f.tower),unit(f.tower[0],f.tower[1]-61)]
 for(let j=0;j<count;j++){
  const p=point(f.pack[j%f.pack.length])
  let pick=null,cost=Infinity
  for(let n=0;n<grid.home.length;n++)if(grid.home[n]>=0){
   const a=cell(n),dist=gap(a,p)
   if(dist>=cost||a.y<89||avoid.some((b,i)=>gap(a,b)<(i<4?108:76)))continue
   pick=a;cost=dist
  }
  if(!pick)break
  avoid.push(pick)
  s.foes.push({...pick,kind:kinds[j],stun:0,step:0,facing:pick.x<f.gem[0]?1:-1})
 }
 s.shot=null
}
function setup(i,pop){
 const f=fields[i],d=districts[i],grid=ground(f)
 const hero={...point(f.hero),walk:0,facing:f.hero[0]<f.tower[0]?1:-1,aim:1,isMoving:false,thrown:-1}
 const s={i,d,f,grid,hero,actor:townActor('sister',assets.sister,assets.bone),foes:[],path:[],time:0,playing:false,shot:null}
 arrange(s,pop)
 return s
}
function move(s,p,dx,dy){
 const ok=(x,y)=>y>=76&&s.grid.fit(x,y)
 if(ok(p.x+dx,p.y+dy)){p.x+=dx;p.y+=dy;return true}
 if(dx&&ok(p.x+dx,p.y)){p.x+=dx;return true}
 if(dy&&ok(p.x,p.y+dy)){p.y+=dy;return true}
 return false
}
function throwBone(s){
 const h=s.hero
 if(s.time-h.thrown<.55||s.shot)return
 const t=s.foes.reduce((a,b)=>gap(h,b)<gap(h,a)?b:a,point(s.f.tower))
 h.thrown=s.time;h.aim=t.x<h.x?-1:1
 s.shot={x:h.x,y:h.y-42,tx:t.x,ty:t.y-39,t:0,hit:new Set()}
}
function update(s,dt){
 const h=s.hero
 s.time+=dt
 const x=h.x,y=h.y
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 const dx=down('d','arrowright')-down('a','arrowleft'),dy=down('s','arrowdown')-down('w','arrowup')
 const stride=dt*290*H/1090
 if(dx||dy){
  s.path=[];const k=stride/Math.hypot(dx,dy);move(s,h,dx*k,dy*k*.7)
 }else if(s.path.length){
  const p=s.path[0],k=Math.min(1,stride/(gap(p,h)||1))
  if(!move(s,h,(p.x-x)*k,(p.y-y)*k)||k===1)s.path.shift()
 }
 const travel=gap(h,{x,y});h.isMoving=travel>.01;h.walk+=travel*1090/H
 if(Math.abs(h.x-x)>.02)h.facing=Math.sign(h.x-x)
 if(keys.has('j'))throwBone(s)
 if(s.shot){
  const a=s.shot;a.t+=dt
  const k=Math.sin(Math.PI*a.t/.55)
  a.p=unit(h.x+(a.tx-h.x)*k,h.y-42+(a.ty-h.y+42)*k-34*Math.sin(2*Math.PI*a.t/.55))
  for(const z of s.foes)if(!a.hit.has(z)&&Math.hypot(z.x-a.p.x,z.y-33-a.p.y)<49){
   a.hit.add(z);z.stun=.52
   const g=gap(z,h)||1
   for(let i=0;i<16;i++)move(s,z,(z.x-h.x)/g*3,(z.y-h.y)/g*3)
  }
  if(a.t>=.55)s.shot=null
 }
 for(const z of s.foes){
  z.stun=Math.max(0,z.stun-dt)
  if(!s.playing||z.stun>0||gap(z,point(s.f.gem))<65)continue
  let n=index(z.x,z.y)
  if(s.grid.nearGem[n]<0)n=s.grid.nearest(z,s.grid.home)
  const target=cell(s.grid.nearGem[n])
  const length=gap(z,target)||1
  const speed=dt*(z.kind==='runner'?93:54)
  let ax=(target.x-z.x)/length,ay=(target.y-z.y)/length
  for(const other of s.foes)if(z!==other){
   const g=gap(z,other)||1
   if(g<54){ax+=(z.x-other.x)/g*(54-g)*.12;ay+=(z.y-other.y)/g*(54-g)*.12}
  }
  const size=Math.max(1,metric(ax,ay))
  const old=unit(z.x,z.y)
  if(move(s,z,ax*speed/size,ay*speed/size))z.step+=speed
  if(gap(z,old)<speed*.1&&gap(z,point(s.f.gem))>96){
   const a=cell(n),d=gap(z,a)||1
   move(s,z,(a.x-z.x)*speed/d,(a.y-z.y)*speed/d)
  }
  if(Math.abs(ax)>.15)z.facing=Math.sign(ax)
 }
}
function oval(c,x,y,w,h,color,border='',lw=2){
 c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill()
 if(border){c.lineWidth=lw;c.strokeStyle=border;c.stroke()}
}
function block(c,x,y,w,h,r,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
 c.lineWidth=2;c.strokeStyle=edge;c.stroke()
}
function sprite(c,image,x,y,h,facing=1,angle=0){
 const w=h*image.width/image.height
 c.save();c.translate(x,y);c.rotate(angle);c.scale(facing,1)
 c.drawImage(image,-w/2,-h,w,h);c.restore()
}
function measure(c,{x,y,l,r,vertical,count}){
 const mid=(r+l)/2
 c.save();c.translate(x,y)
 if(vertical)c.rotate(Math.PI/2)
 c.beginPath();c.moveTo(l,-12);c.lineTo(l,12);c.moveTo(r,-12);c.lineTo(r,12);c.moveTo(l,0);c.lineTo(r,0)
 for(let n=1;n<count;n++){const u=l+(r-l)*n/count;c.moveTo(u,-5);c.lineTo(u,5)}
 c.lineWidth=7;c.strokeStyle='#174047';c.stroke();c.lineWidth=3;c.strokeStyle='#fff9cc';c.stroke()
 c.restore()
 const ax=clamp(vertical?x+57:x+mid,57,W-57),ay=clamp(vertical?y+mid:y-28,23,H-20)
 block(c,ax-47,ay-18,94,36,10,'#174047','#fff9cc')
 c.fillStyle='white';c.font='bold 22px wen, sans-serif';c.textAlign='center';c.textBaseline='middle'
 c.fillText('约 '+count+' 人',ax,ay+1)
}
function draw(c,s,widths=false){
 const {i,hero:h,grid,f}=s,[gx,gy]=f.gem,[tx,ty]=f.tower
 const t=reduced?0:s.time
 c.save();c.scale(c.canvas.width/W,c.canvas.height/H);c.lineJoin='round';c.lineCap='round'
 c.drawImage(assets['map'+i],0,0,W,H)
 if(widths)c.drawImage(grid.mask,0,0)
 const layers=[]
 if(s.path.length){
  c.beginPath();c.moveTo(h.x,h.y)
  for(const a of s.path)c.lineTo(a.x,a.y)
  c.setLineDash([2,11]);c.strokeStyle='#07494c';c.lineWidth=7;c.stroke();c.strokeStyle='#fffa8d';c.lineWidth=4;c.stroke();c.setLineDash([])
  const a=s.path.at(-1);oval(c,a.x,a.y,12,8,'#ffdb43','#15445a',3)
 }
 oval(c,gx,gy,51,24,'#12cfea45','#ebffff',3)
 oval(c,gx,gy,38,17,'#206f8c63','#07b5c9',3)
 oval(c,tx+6,ty-4,74,24,'#35223954')
 const th=f.end?165:149
 layers.push([ty,()=>{
  if(h.y<ty&&h.y>ty-th-20&&Math.abs(h.x-tx)<95)c.globalAlpha=.47
  sprite(c,assets[(f.end?'t':'o')+i],tx,ty+5,th)
  block(c,tx-47,ty-th-13,94,11,5,'#ff5b48','#4d211d')
  c.fillStyle='#ffb089';c.fillRect(tx-43,ty-th-11,85,3)
 }])
 layers.push([gy,()=>{
  if(h.y<gy&&h.y>gy-120&&Math.abs(h.x-gx)<62)c.globalAlpha=.45
  sprite(c,assets['c'+i],gx,gy-2-Math.sin(t*2)*2,86)
  block(c,gx-39,gy-110,78,15,7,'#103c59','#fff8dd')
  for(let j=-2;j<=2;j++)oval(c,gx+j*14,gy-102.5,5,5,'#85fcff')
 }])
 for(const z of s.foes){
  oval(c,z.x,z.y,22,8,'#3c2b3660')
  if(widths)oval(c,z.x,z.y,20,14,'#ff805436','#a23323')
  layers.push([z.y,()=>{
   const a=reduced?0:Math.sin(z.step*.12)
   c.globalAlpha=widths?.55:(gap(z,h)<68?.53:1)
   sprite(c,assets[z.kind],z.x,z.y-Math.abs(a)*4,(z.kind==='runner'?92:108)*H/1090,z.facing,z.stun?.32*z.facing:.08*a)
   if(z.stun>0){c.font='bold 28px sans-serif';c.fillStyle='#fff175';c.lineWidth=4;c.strokeStyle='#7a3e12';c.strokeText('✦',z.x-12,z.y-72);c.fillText('✦',z.x-12,z.y-72)}
  }])
 }
 oval(c,h.x,h.y,30,13,'#623d273d','#fff7c0',4)
 const contact=s.foes.some(z=>gap(z,h)<62*H/1090)
 oval(c,h.x,h.y,25,10,contact?'#de1b29cc':'#ffdb5338',contact?'#c51c12':'#d27c13',contact?5:2)
 layers.push([h.y,()=>{
  const pose=s.actor(h,s.time,reduced),size=2.2*53*H/1090
  sprite(c,pose.image,h.x,h.y+size*(pose.scale/2-.48),size*pose.scale,pose.direction)
 }])
 layers.sort((a,b)=>a[0]-b[0])
 for(const [,fn] of layers){c.save();fn();c.restore()}
 if(s.shot?.p){
  const {p,t}=s.shot
  c.save();c.translate(p.x,p.y);c.rotate(t*24);c.drawImage(assets.bone,-40,-20,80,41);c.restore()
 }
 if(widths)for(const line of grid.rulers)measure(c,line)
 c.translate(h.x,Math.max(7,h.y-106))
 c.beginPath();c.moveTo(-14,0);c.lineTo(14,0);c.lineTo(0,16);c.closePath()
 c.strokeStyle='#643c1c';c.lineWidth=5;c.stroke();c.fillStyle='#ffde38';c.fill()
 c.restore()
}
let scene,request=0,isWidth=false,isBig=false
const hint=$('status').textContent
const img=id=>'<img alt="" src="'+assets[id].src+'">'
function labels(){
 const {i,d,f,playing,foes}=scene
 $('area').value=i
 $('guide').innerHTML=img('c'+i)+'<b>'+d.cards[f.prize][0]+'</b><span>'+f.note+'</span>'
 $('info').innerHTML=img((f.end?'t':'o')+i)+(f.end?'终塔　':'外塔　')+d.cards[f.end?6:2][0]
 $('status').textContent=isWidth?'暗处不能走。尺上每格约占一个人的脚下位置，按空场计算。':hint
 $('widths').setAttribute('aria-pressed',isWidth)
 $('play').innerHTML=icon(playing?'Pause':'Play')+(playing?'暂停来袭':'僵尸来袭')
 $('play').disabled=!foes.length
}
async function openArea(i){
 const seq=++request
 keys.clear();scene=null;$('load').hidden=false;$('area').value=i
 try{
  await art(i)
  if(request!==seq)return
  scene=setup(i,Number($('population').value))
  labels();draw(ctx,scene,isWidth);$('load').hidden=true
 }catch(e){$('load').textContent='地图没有加载好，点回到起点再试。';console.error(e)}
}
$('area').innerHTML=districts.map((d,i)=>'<option value="'+i+'">'+(i+1)+'　'+d.name+'</option>').join('')
$('area').onchange=e=>{openArea(+e.target.value);e.target.blur()}
$('population').onchange=e=>{if(scene){scene.playing=false;arrange(scene,+e.target.value);labels();draw(ctx,scene,isWidth)}e.target.blur()}
function button(id,k,fn){
 if(k)$(id).insertAdjacentHTML('afterbegin',icon(k))
 $(id).onclick=fn
}
button('prev','CaretLeft',()=>openArea((+$('area').value+8)%9))
button('next','CaretRight',()=>openArea((+$('area').value+1)%9))
button('reset','ArrowCounterClockwise',()=>openArea(+$('area').value))
button('widths','Path',()=>{isWidth=!isWidth;if(scene){labels();draw(ctx,scene,isWidth)}})
button('play','Play',()=>{if(scene){scene.playing=!scene.playing;labels()}})
button('throw',null,()=>{if(scene)throwBone(scene)})
button('expand','ArrowsOut',()=>{
 isBig=!isBig;document.body.classList.toggle('big',isBig)
 $('expand').innerHTML=icon(isBig?'ArrowsIn':'ArrowsOut')
 $('expand').title=isBig?'退出大图':'展开大图'
 $('expand').setAttribute('aria-label',$('expand').title)
})
stage.onpointerdown=e=>{
 if(!scene)return
 const r=stage.getBoundingClientRect()
 scene.path=scene.grid.route(scene.hero,unit((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height))
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
}
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&isBig)$('expand').click()
 if(!scene||$('viewer').hidden||e.target.tagName==='SELECT'||e.ctrlKey||e.metaKey||e.altKey)return
 const k=e.key.toLowerCase()
 if(['arrowleft','arrowright','arrowup','arrowdown','a','s','d','w','j'].includes(k)){
  e.preventDefault();keys.add(k)
  if(k==='j')throwBone(scene)
 }
})
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
window.addEventListener('blur',()=>keys.clear())
function page(isGrid){
 keys.clear()
 $('viewer').hidden=isGrid;$('contact').hidden=!isGrid
 $('single').setAttribute('aria-pressed',!isGrid);$('compare').setAttribute('aria-pressed',isGrid)
 window.scrollTo(0,0)
 if(!isGrid||document.querySelector('.tiles button'))return
 districts.forEach(async (d,i)=>{
  const b=document.createElement('button')
  b.innerHTML='<canvas width="800" height="450"></canvas><span>'+d.name+'</span>'
  b.onclick=()=>{page(false);openArea(i)}
  document.querySelector('.tiles').append(b)
  await art(i);draw(b.firstChild.getContext('2d'),setup(i,10))
 })
}
button('compare','MapTrifold',()=>page(true));button('single','Compass',()=>page(false))
let last=0
function frame(now){
 const dt=Math.min(.04,(now-last)/1000)
 if(dt>=1/61){
  last=now
  if(scene&&!$('viewer').hidden){
   const active=scene.shot||scene.hero.isMoving||keys.size||scene.path.length||scene.playing||scene.foes.some(z=>z.stun>0)
   update(scene,dt)
   if(active||scene.time<.1)draw(ctx,scene,isWidth)
  }
 }
 requestAnimationFrame(frame)
}
openArea(0);requestAnimationFrame(frame)
