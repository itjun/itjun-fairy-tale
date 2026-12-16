// 第 16 稿的关节坐标，出手时画面与追踪起点使用同一个握点。
export const familyIndex = {dad:0,mom:1,sister:2,little:3};
// 627 × 627 站姿原画中的身体中线、头顶和鞋底。镜头不跟着单马尾或手里的道具偏移。
const sisterFrame = { x: 313.5, top: 8, bottom: 620.5 };
export const familyFrame = {
  dad: { x: 313.5, top: 22.5, bottom: 615.5 },
  mom: { x: 308, top: 46.5, bottom: 619.5 },
  sister: sisterFrame,
  little: sisterFrame,
};
export function bodyCenter(id) {
  const {top, bottom} = familyFrame[id];
  return (bottom - top) / 2;
}
// 用原画的 627 × 627 坐标标记肩、胯和四肢。脚留在台面，躯干绕胯转动。
const sisterRig={cx:320,feet:617,edge:[[627,250],[358,250],[355,261],[376,303],[418,400],[627,403]],
  left:[[0,405],[229,405],[285,273],[285,250],[0,250]],hip:489,hem:498,leg:[284,357],
  arm:[357,268,411,320,453,370],width:22,shoulder:[286,353,266],reach:247,grip:[56,-9]}
const rigs=[
 {cx:303,feet:612,edge:[[627,299],[405,299],[407,337],[414,389],[627,405]],
  left:[[0,397],[201,397],[204,297],[0,297]],hip:455,hem:464,leg:[259,342],
  arm:[403,314,455,347,503,385],width:20,shoulder:[210,398,307],reach:300,grip:[73,0]},
 {cx:308,feet:617,edge:[[627,329],[395,329],[372,303],[346,304],[359,345],[397,414],[627,420]],
  left:[[0,427],[219,427],[263,336],[270,313],[224,330],[0,330]],hip:500,hem:511,leg:[263,347],
  arm:[349,318,403,361,451,403],width:23,shoulder:[269,344,318],reach:263,grip:[15,-62]},
 sisterRig,{...sisterRig,grip:[32,-5]}
]
export const release=555

// 时间、躯干倾角、侧身宽度、肩位、肘与手相对肩线中心的位置、另一臂的摆角。
// 肩先转，手滞后于肘。越过头顶时手加速，离手以后肘、手依次向下。
const overhand=[
 [0,0,1,-1, -145,74,-195,139, 42],
 [155,-6,.92,-1, -202,7,-244,-102, 12],
 [295,-12,.84,-1, -213,-44,-164,-187, -16],
 [360,-12,.84,-1, -213,-44,-164,-187, -16],
 [430,-7,.89,-.83, -160,-98,-188,-214, 8],
 [470,0,.94,-.32, -60,-147,-144,-260, 48],
 [502,5,.98,.25, 41,-156,-16,-308, 94],
 [525,8,.99,.71, 178,-119,100,-291, 122],
 [555,11,1,.91, 186,-100,214,-240, 145],
 [608,15,.95,1, 229,-9,347,-49, 165],
 [688,16,.92,1, 182,76,256,181, 162],
 [755,14,.94,1, 146,104,175,219, 154],
 [880,6,.98,1, 143,91,181,186, 143],
 [1000,0,1,1, 147,61,202,122, 138]
]
const moves=[
 {  // 末两项分别是手指的朝向和冰花倾斜后露出的正面比例。
  frames:[
   [0,0,1,1, 167,93,225,33,135, -37,.87],
   [110,-2,.98,1, 189,76,218,-12,142, -59,.86],
   [204,-4,.90,1, 191,45,139,-16,146, -133,.72],
   [303,-7,.82,.94, 124,61,39,22,133, -167,.64],
   [360,-7,.82,.94, 124,61,39,22,133, -167,.64],
   [442,-2,.92,1, 168,52,84,24,149, -156,.61],
   [488,2,.98,1, 190,38,148,-13,163, -118,.57],
   [518,5,.99,1, 197,14,215,-45,171, -68,.52],
   [555,8,.96,1, 199,-2,279,-50,173, -8,.55],
   [602,10,.94,1, 203,-7,313,-18,170, 22,.65],
   [675,9,.93,1, 198,15,282,49,160, 39,.8],
   [821,4,.98,1, 172,72,246,112,146, 45,.88],
   [1000,0,1,1, 157,79,211,132,135, 47,.9]
  ]},
 {frames:[
   [0,0,1,1, 110,104,213,60,143],
   [110,-2,.99,1, 96,111,212,76,142],
   [265,-7,.91,1, 13,115,105,181,160],
   [330,-7,.91,1, 13,115,105,181,160],
   [418,-2,.96,1, 106,122,206,170,164],
   [490,5,.97,1, 160,80,283,61,174],
   [555,9,.94,1, 166,15,265,-87,183],
   [645,8,.92,1, 148,-26,204,-169,175],
   [710,6,.94,1, 150,-7,232,-132,164],
   [850,2,.99,1, 124,76,240,-9,151],
   [1000,0,1,1, 110,104,213,60,143]
  ]},
 {frames:overhand},
 {frames:[
   [0,0,1,1, 124,93,196,119,138],
   [140,-3,.95,.54, 79,144,-28,160,95],
   [270,-9,.77,-.84, -121,81,-242,12,18],
   [345,-9,.77,-.84, -121,81,-242,12,18],
   [418,-6,.82,-.5, -67,126,-171,106,34],
   [464,-2,.91,.08, 52,129,-49,171,69],
   [505,4,.98,.61, 122,86,124,167,128],
   [555,9,.90,1, 158,49,265,39,165],
   [637,11,.82,1, 164,1,279,-36,184],
   [706,8,.89,1, 156,32,267,-12,175],
   [840,3,.96,1, 134,68,228,91,151],
   [1000,0,1,1, 124,93,196,119,138]
  ]}
]
export const rad=a=>a*Math.PI/180
export function poseAt(t,index){
 const poses=moves[index].frames
 const i=poses.findIndex(f=>f[0]>=t)
 if(i<=0)return poses[i===0?0:poses.length-1]
 const a=poses[i-1],b=poses[i],u=(t-a[0])/(b[0]-a[0])
 // 按相邻帧的速度平滑插值，蓄力时短暂停住。
 return b.map((v,j)=>{
  const before=poses[Math.max(0,i-2)],after=poses[Math.min(poses.length-1,i+1)]
  const slope=(l,m,r)=>(m[j]-l[j])*(r[j]-m[j])>0?(r[j]-l[j])/(r[0]-l[0]):0
  const d=b[0]-a[0]
  return a[j]+(v-a[j])*u*u*(3-2*u)+d*u*(1-u)*((1-u)*slope(before,a,b)-u*slope(a,b,after))
 })
}
export function skeleton(t,index){
 const r=rigs[index]
 const [,lean,width,side,ex,ey,hx,hy,free,fingers=0,tilt=1]=poseAt(t,index)
 const angle=rad(lean),sn=Math.sin(angle),cs=Math.cos(angle)
 const [left,right,sy]=r.shoulder
 const shoulderAt=f=>{
  const dx=((left+right)/2+f*(right-left)/2-r.cx)*width,dy=sy-r.hip
  return [r.cx+dx*cs-dy*sn,r.hip+7+dx*sn+dy*cs]
 }
 const shoulder=shoulderAt(side),other=shoulderAt(-side),[mx,my]=shoulderAt(0)
 const point=(a,b)=>[mx+a*r.reach/300,my+b*r.reach/300*(b>0?[.9,.8,.83,.61][index]:1)]
 // 姐姐的过肩动作保留原来的肘部轨迹，另外三人各自编排。
 const offset=index===2?22*Math.max(0,Math.min(1,(ex-40)/130,(610-t)/55)):0
 const elbow=point(ex+offset,ey),hand=point(hx+offset*.62,hy)
 const wrist=hand.map((v,i)=>v+(elbow[i]-v)*.18)
 const screen=([a,b])=>[a-r.cx,b-r.feet]
 const turn=rad(fingers)
 // 冰花侧倾时，沿手指方向缩短到中心的距离，保持指尖夹在外缘。
 const edge=r.grip[0]-34*(1-tilt)*Math.sin(turn)**2
 const grip=index===0?screen([hand[0]+edge*Math.cos(turn),hand[1]+edge*Math.sin(turn)]):
  screen([hand[0]+r.grip[0]*side,hand[1]+r.grip[1]])
 return {r,angle,width,shoulder,other,free,elbow,wrist,hand,grip,turn,tilt}
}

export const releaseGrip = moves.map((_,index)=>skeleton(release,index).grip)

// 侧飞时以人物中心为原点，操纵杆在身下。各帧记录出招手的肘和手掌，时间沿用地面动作。
const glideRest = [220,95,299,74]
const glideThrows = {
  dad: [[310,163,95,206,53],[release,246,39,360,12],[690,252,54,365,87]],
  mom: [[295,182,111,272,98],[release,235,76,354,25],[660,235,48,344,-11]],
  sister: [[238,12,7,-46,-92],[360,23,-65,41,-163],[480,98,-106,183,-191],
    [520,212,-94,302,-133],[release,242,38,365,7],[631,251,49,426,38],[756,229,75,356,111]],
  little: [[295,40,42,-54,56],[440,145,83,183,100],[release,235,57,365,30],[645,244,28,356,-8]],
}
export function glideArm(id,t) {
  let start=[0,...glideRest]
  const frames=glideThrows[id]
  let end=[1000,...glideRest]
  for(const frame of frames){
    if(t<=frame[0]){end=frame;break}
    start=frame
  }
  const f=(t-start[0])/(end[0]-start[0])
  const [ex,ey,x,y]=start.slice(1).map((v,i)=>v+(end[i+1]-v)*f)
  const index=familyIndex[id], r=rigs[index]
  const {turn,tilt}=skeleton(t,index)
  const [dx,dy]=r.grip
  const edge=dx-34*(1-tilt)*Math.sin(turn)**2
  const grip=id==='dad'?[x+edge*Math.cos(turn),y+edge*Math.sin(turn)]:[x+dx,y+dy]
  return {r,turn,tilt,elbow:[ex,ey],hand:[x,y],grip}
}
