// 地面与僵尸共用 compass。足部朝移动方向，出招期间肩、头和手单独转向目标。
const heroMotion={
 dad:{step:35,size:19,release:.14,span:.34},
 mom:{step:32,size:23,release:.095,span:.26},
 sister:{step:30,size:35,release:.16,span:.37},
 little:{step:29,size:22,release:.09,span:.225}
}
function faceShot(s,target,kind){
 const p=s.hero,dir=dist(p,target)<.05?p.dir:compass(target.x-p.x,target.y-p.y)
 if(!p.isMoving)p.dir=dir
 p.attack={dir,kind,start:s.time,span:kind==='skill'?.42:heroMotion[s.id].span}
 return dir
}
function advanceHero(s,x,y,dt,keyboard){
 const p=s.hero,dx=p.x-x,dy=p.y-y,d=span(dx,dy)
 p.isMoving=d>.0001
 if(!p.isMoving){p.vx=null;p.vy=null;return}
 // 键盘立即转向。点击寻路时消掉格点上很短的折线。
 const blend=keyboard||p.vx==null?1:1-Math.exp(-dt*22)
 p.vx=(p.vx||0)*(1-blend)+blend*dx/d
 p.vy=(p.vy||0)*(1-blend)+blend*dy/d
 p.dir=compass(p.vx,p.vy)
 p.stride=(p.stride+d/heroMotion[s.id].step)%1
}
const mixHero=(a,b,t)=>a+(b-a)*t
const easeHero=t=>{const u=clamp(t,0,1);return u*u*(3-2*u)}
// 坐标系的原点是两脚中间，站高 100。出手帧的握点同时决定武器离手位置。
function heroPose(id,p,now,still=false){
 const a=p.attack,t=a?(now-a.start)/a.span:2,active=t>=0&&t<1
 const skill=active&&a.kind==='skill',release=skill?.42:heroMotion[id].release/heroMotion[id].span
 const bodyDir=active?a.dir:p.dir
 const dx=Math.cos(bodyDir*turn/8),dy=Math.sin(bodyDir*turn/8)
 const flip=dx<-.01?-1:1,side=Math.abs(dx),depth=Math.abs(dy)
 const run=p.isMoving,phase=(still?.15:p.stride)*turn
 const swing=run?Math.sin(phase):0,bob=run&&!still?1.8*Math.cos(2*phase):0
 const wind=active?easeHero(t/(release*.61))*(1-easeHero((t/release-.61)/.39)):0
 const extend=active?easeHero((t/release-.53)/.47)*(1-easeHero((t-.57)/.43)):0
 const lean=(run?2.6:0)+extend*4-wind*3
 const cx=dx*lean,cy=bob+dy*lean*.4-(skill?extend*3:0)
 const shoulder=id==='dad'?15:6
 const armX=cx+flip*shoulder*(1-side*.67),armY=cy+(id==='dad'?-51:-54)+side*2
 const restX=armX+flip*(14+side*(5-9*swing)),restY=armY+17+dy*(5-10*swing)
 // 爸爸夹雪花甩腕，妈妈托火上送，姐姐从肩后越顶，妹妹从腰间横扫。
 const prep={dad:[22,-12],mom:[20,7],sister:[side>.2?-29:28,-23],little:[-18,7]}[id]
 const reach=skill?(id==='little'?42:38):33
 const throwX=cx+reach*dx+flip*(side*5+depth*19)
 const throwY=cy-53+dy*24+(id==='sister'?-8:id==='little'?6:-2)-(skill?7:0)
 const high=id==='sister'&&active?Math.sin(Math.PI*clamp((t/release-.54)/.46,0,1))*19:0
 const hx=mixHero(mixHero(restX,cx+flip*prep[0]-(id==='sister'?0:dx*12),wind),throwX,extend)
 const hy=mixHero(mixHero(restY,armY+prep[1],wind),throwY,extend)-high
 // 飞来骨从耳后绕到头顶，转肩完成前保持在头发的后面。
 const wx=hx+flip*(id==='mom'?1:7)+dx*6-(id==='sister'&&side>.2?flip*20*wind:0)
 const wy=hy-(id==='mom'?12:id==='sister'?6:3)+dy*6
 return {id,dir:p.dir,bodyDir,dx,dy,flip,side,depth,cx,cy,swing,phase,run,active,skill,t,release,wind,extend,armX,armY,hx,hy,wx,wy}
}
function releasePoint(s,dir){
 const h=family[s.id].height,p=s.hero
 const hand=heroPose(s.id,{...p,attack:{dir,kind:'shot',start:0,span:heroMotion[s.id].span}},heroMotion[s.id].release)
 const lift=h*.54
 return {x:p.x+hand.wx*h/100,y:p.y+hand.wy*h/100+lift,lift}
}
function drawFamily(g,id,p,now,h,images,still=false){
 const q=heroPose(id,p,now,still)
 const {dx,dy,side,flip,cx,cy,phase,swing,extend,wind,armX,armY,hx,hy,wx,wy}=q
 const dad=id==='dad',mom=id==='mom',kid=!dad&&!mom,back=dy<-.2,profile=side>.95
 const ink='#211e22',hair='#252326',paper='#fffcf6',tie=mom?'#ed4133':id==='little'?'#ae65f3':'#ff87b5'
 const f=family[id],scale=h/100
 g.save();g.translate(p.x,p.y);g.scale(scale,scale)
 g.lineCap='round';g.lineJoin='round'
 function shape(d,fill,weight=3,color=ink){
  const path=typeof d==='string'?new Path2D(d):d
  if(fill){g.fillStyle=fill;g.fill(path)}
  if(weight){g.lineWidth=weight;g.strokeStyle=color;g.stroke(path)}
  return path
 }
 function oval(x,y,w,h,fill,weight=0,color=ink){
  const a=new Path2D();a.ellipse(x,y,w,h,0,0,turn);return shape(a,fill,weight,color)
 }
 function stroke(points,w=3.4,col=ink){
  const a=new Path2D()
  for(const point of points)a.lineTo(...point)
  shape(a,null,w,col)
 }
 function at(x,y,angle,fn){
  g.save();g.translate(x,y);g.rotate(angle);fn();g.restore()
 }
 function texture(path,opacity=.6){
  g.save();g.clip(path);g.globalAlpha*=opacity
  for(let i=0;i<32;i++){
   const a=i*11%43-21,b=i*13%37-20
   stroke([[a,b],[a-3-i%5,b+6+i%8]],.38+i%4*.16,i%3?'#ffffff69':'#38243345')
  }
  g.restore()
 }
 // 左、右脚的前摆相差半个周期，支撑脚接地，另一脚抬脚跟、屈膝。
 const lx=Math.cos(q.dir*turn/8),ly=Math.sin(q.dir*turn/8)
 function leg(k){
  const stride=q.run?k*swing:k*Math.abs(lx)*(.28+.3*extend),up=q.run?Math.max(0,k*Math.cos(phase)):0
  const hip=k*(dad?7:6)*(1-.67*Math.abs(lx))
  const x=hip+lx*stride*(dad?14:12),y=-2+ly*stride*6-up*7
  const knee=hip+lx*(stride*6+up*9+2+(q.run?0:extend*2))
  stroke([[hip,-26],[knee,-12+ly*stride*3-up*4],[x,y]],3.6,k<0?'#41373d':ink)
  at(x,y,lx*(up*.63-stride*.14),()=>{
   oval(lx*3+k*(1-Math.abs(lx))*2,0,4.8+Math.abs(lx)*2.1,2.45,ink)
   if(ly*stride>.46)oval(0,.3,3.7,1.3,'#69515b')
  })
 }
 const near=ly*swing>0?1:-1
 leg(-near);leg(near)
 function torso(){
  at(cx*.46,-37+cy*.65,dx*(.046+extend*.08-wind*.06)+swing*.018,()=>{
   g.scale(1-side*(dad?.47:.19),1)
   if(dad){
    const coat=shape('M-16 -19 L2 -19 L16 -21 L16 12 Q3 15 -17 12 Z','#fff3d6',3.3)
    texture(coat)
    if(!back){
     for(const ax of [-1,1])for(const ay of [-1,1])at(ax*6.7+dx*1.8,ay*6-3,-.044,()=>{
      shape('M-4 -4 L4 -4.5 L4.4 4 L-4.2 4.4 Z',paper,2.4)
     })
    }else shape('M-10 -16 Q0 -10 10 -16',null,1.7,'#a88962')
   }else{
    const skirt=shape('M-3 -25 Q-12 -5 -19 16 Q0 18 19 16 L3 -25 Z',mom?'#eb2b31':id==='little'?'#ac69f6':'#ff98c7',3.4)
    texture(skirt,1)
    if(back)shape('M-6 -16 Q0 -10 6 -16',null,1.6,'#fff3d3')
   }
  })
 }
 function tail(x,y,k,amount){
  at(x,y,(swing*.13+dx*.14+wind*.18*flip),()=>{
   g.scale(k*amount,1)
   const a=shape('M-1 1 C4 -7 12 -6 14 2 C17 10 13 19 22 25 Q18 25 15 23 L16 26 Q6 23 7 9 Q6 1 0 3Z',hair,1.9)
   texture(a,.57)
   shape('M3 -1 Q11 -5 12 7 M10 10 Q11 18 14 20',null,.75,'#b5a6a2')
   stroke([[0,-2],[2,3]],4.7);stroke([[0,-2],[2,3]],2.8,tie)
  })
 }
 function head(){
  const r=dad?14:mom?17:19,base=dad?-83:mom?-77:-80
  const tx=cx+dx*2,ty=base+cy

  at(tx,ty,.04*swing+.038*dx-.085*flip*wind,()=>{
   const straight=side<.2
   const far=-flip
   if(kid&&!profile)tail(flip*(r-1-side*3),-6,flip,1-side*.32)
   if(mom&&!back)tail(far*(r-5),-11,far,1.35)
   if(dad&&straight&&!back){
    g.save();g.beginPath();g.rect(-16,-20,37,35);g.clip()
    g.drawImage(images.bodydad,-52,-19,110,110);g.restore()
   }else{
    const skull=oval(0,0,r,r,hair,2.6)
    texture(skull,.5)
    if(!back){
     g.save();g.clip(skull)
     if(straight){
      const art=images['body'+id]
      if(mom)g.drawImage(art,-50.3,-29,105,105)
      else g.drawImage(art,-53,-21.2,106,106)
     }else{
      g.scale(flip,1)
      g.translate(profile?r*.68:r*.31,0)
      g.scale(profile?.72:.9,1)
      oval(0,2,r-1.3,r-2,paper,1.5)
      if(!dad)shape('M-23 0 Q-8 -4 1 -13 Q11 -4 20 -1 L21 -21 L-22 -21Z',hair,2)
      for(const i of profile?[0]:[-1,1])at(i*r*.39,0,0,()=>shape('M-3.8 2 Q0 -5 3.8 2',null,2.5))
      shape(dad?'M-6 5 Q0 7 6 5 Q0 17 -6 5 Z':'M-7 6 Q0 13 7 6',null,2.6)
     }
     g.restore()
    }else{
     if(side>.3)oval(flip*(r-1),5,3,4.6,paper,1.8)
     shape('M-9 -8 Q-14 -5 -13 1 M-7 -11 L-5 -12',null,1,'#767177')
    }
    if(dad){
     for(let j=-3;j<=3;j++)oval(j*3.9,-14+Math.abs(j)*1.58+(j%2)*.6,4.65,4.65,hair)
    }
   }
   if(kid)tail(far*(r-1-side*5),-6,far,1+side*.18)
   if(mom&&back)tail(far*(side*9+1),-9,far,1.26)
  })
 }
 function offArm(){
  const ax=cx-flip*(dad?15:6)*(1-.7*side),ay=armY-4*side
  const reach=dx*(swing*15+3-extend*14),hand=ax-flip*(12-7*side)+reach
  const lift=dy*swing*12+extend*3-(q.skill?extend*(dad?32:mom?24:kid?15:0):0)
  stroke([[ax,ay],[(ax+hand)/2-flip*4,ay+10],[hand,ay+20+lift]],3.4)
 }
 function weaponArm(){
  const ex=armX+(hx-armX)*.53+flip*(3+wind*(id==='sister'&&side>.2?-11:5))
  const ey=armY+(hy-armY)*.54+4+wind*6
  stroke([[armX,armY],[ex,ey],[hx,hy]],3.65)
  if(mom)stroke([[hx-4,hy-1],[hx,hy],[hx+4,hy-1]],2.5)
  else if(dad)stroke([[hx,hy],[hx+4*flip,hy-3],[hx+flip*5,hy]],1.75)
  else stroke([[hx,hy],[hx+flip*2,hy-3]],2.1)
  if(q.active&&q.skill){
   const v=extend*18+5
   oval(wx,wy,v,v*.84,f.color+'44',1.8,f.ink)
   for(let j=0;j<6;j++){
    const a=turn*j/6+q.t*4
    stroke([[wx+v*Math.cos(a),wy+v*Math.sin(a)],[wx+(v+6)*Math.cos(a),wy+(v+6)*Math.sin(a)]],2.2,f.color)
   }
  }
  if(!q.active||q.t<q.release||q.skill){
   const item=images['arms'+id],w=heroMotion[id].size,ht=w*item.height/item.width
   at(wx,wy,mom?0:flip*(wind*-.9+extend*.6),()=>g.drawImage(item,-w/2,-ht/2,w,ht))
  }
 }
 if(side>.2||back)offArm()
 const behind=back&&!q.active||id==='sister'&&q.active&&q.t<q.release*.84&&side>.2
 if(behind)weaponArm()
 stroke([[cx*.46,-50+cy*.65],[cx+dx*2,(dad?-83:mom?-77:-80)+cy+10]],dad?3.6:4)
 torso()
 if(side<.2&&!back)offArm()
 head()
 if(!behind)weaponArm()
 g.restore()
 return q
}
