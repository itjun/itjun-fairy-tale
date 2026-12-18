// 僵尸模式专用。距离按地面坐标计算，冷却和持续时间只消耗游玩时间。
const family={
 dad:{name:'爸爸',hp:140,speed:62,height:25.6,weapon:'雪花',icon:'collectible-snowflake',power:34,gap:.5,range:110,
  skill:'冰封大地',cd:12,ink:'#125986',color:'#81edff',effect:'冻住身边的小怪 2 秒，再震一次',damage:'42 × 2'},
 mom:{name:'妈妈',hp:110,speed:68,height:24.2,weapon:'火球',icon:'fire',power:22,gap:.34,range:105,
  skill:'烈焰花园',cd:14,ink:'#943517',color:'#ff9237',effect:'在最密的尸群脚下点燃一片火海',damage:'26 × 5'},
 sister:{name:'姐姐',hp:100,speed:74,height:21.3,weapon:'飞来骨',icon:'sister-boomerang',power:28,gap:.54,range:103,
  skill:'飞旋风暴',cd:11,ink:'#88365c',color:'#ff94bc',effect:'旋风跟着你跑，连续打击沿途敌人',damage:'18 × 6'},
 little:{name:'妹妹',hp:90,speed:81,height:20,weapon:'小月亮',icon:'weapon-moonblade',power:19,gap:.29,range:115,
  skill:'三月齐落',cd:9,ink:'#5f3c8c',color:'#c5a5ff',effect:'月光落在三处，重叠处只打一次',damage:'76'}
}
function skill(s){
 if(s.lost||s.won||s.time<s.readyAt||s.step==='exit')return
 s.started=true
 const f=family[s.id],h=s.hero
 s.readyAt=s.time+f.cd
 const enemies=s.monsters.filter(z=>z.hp>0&&dist(h,z)<156).sort((a,b)=>dist(h,a)-dist(h,b))
 const nearest=enemies[0]||h
 let target=nearest
 const area=(p,r,power,times,interval,duration,delay=0,group=null)=>{
  s.zones.push({x:p.x,y:p.y,r,power,times,interval,duration,age:-delay,next:0,group})
 }
 switch(s.id){
  case 'dad':
   area(h,98,42,2,1.5,2)
   break
  case 'mom':{
   // 命中数相同，优先离自己近的位置。
   let center=nearest,max=0
   for(const p of enemies){
    const n=enemies.filter(z=>dist(p,z)<=75).length
    if(n>max){max=n;center=p}
   }
   target=center
   area(center,75,26,5,.7,3.3)
   break
  }
  case 'sister':
   area(h,73,18,6,.48,2.85)
   break
  case 'little':{
   const group=new Set(),centers=[nearest]
   for(const z of enemies){
    if(centers.every(p=>dist(p,z)>56))centers.push(z)
    if(centers.length===3)break
   }
   for(const dx of [-1,1])if(centers.length<3)centers.push({x:nearest.x+dx*64,y:nearest.y})
   centers.forEach((p,i)=>area(p,55,76,1,0,.8,.1*i,group))
   break
  }
 }
 faceShot(s,target,'skill')
 // 放技能时，已经离手的普攻继续飞，正在蓄力的那一发等施法后再出手。
 if(s.shots.some(b=>b.delay>0)){
  s.shots=s.shots.filter(b=>!b.delay)
  s.counts--;s.shoot=s.time
 }
 s.shoot=Math.max(s.shoot,s.time+.38)
 msg(s,f.skill,1.1)
}
function pulse(s,dt){
 for(const a of s.zones){
  a.age+=dt
  if(s.id==='sister'){a.x=s.hero.x;a.y=s.hero.y}
  if(!a.times||a.age<a.next)continue
  for(const z of s.monsters){
   if(!z.hp||a.group?.has(z)||dist(a,z)>a.r)continue
   a.group?.add(z)
   if(s.id==='dad'&&a.times===2&&!z.boss){z.freeze=2;z.arming=0}
   hit(s,z,a.power,{skill:true})
  }
  a.next+=a.interval;a.times--
 }
 s.zones=s.zones.filter(a=>a.age<a.duration)
}
// 炮弹只追踪到预警那一刻。沿路选一个能跑出危险区，又不离水晶太远的位置。
function dodge(s){
 const h=s.hero,spots=[]
 for(let j=0;j<16;j++){
  const angle=Math.PI*j/8,dx=Math.cos(angle),dy=.75*Math.sin(angle)
  for(let r=4;r<=48;r+=4){
   const p={x:h.x+dx*r,y:h.y+dy*r}
   if(!s.g.ok(p.x,p.y)||dist(p,s.gate)<13)break
   if(r>=32&&s.warnings.every(w=>w.burst||dist(w,p)>w.r+5))spots.push(p)
  }
 }
 const score=p=>dist(p,aim(s))+s.monsters.reduce((n,z)=>n+Math.max(0,(z.boss?55:20)-dist(z,p))*4,0)
 const p=spots.sort((a,b)=>score(a)-score(b))[0]
 if(p){s.started=true;s.path=[p]}
}
function inDanger(s){
 return s.warnings.some(w=>!w.burst&&dist(w,s.hero)<w.r+1)||
  s.monsters.some(z=>z.hp>0&&z.freeze<=0&&dist(z,s.hero)<(z.boss?25:13))
}
