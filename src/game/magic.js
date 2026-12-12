import { SPELLS, BURST_SKILLS, activeSkill, isBurstSkill, isChargeSpell } from '../../shared/combat-catalog.js';
import { damageEnemy } from './combat.js';
import { heal } from './expedition.js';

// selected 是「当前选中的主动技能」：按 K 放的就是它（充能大招或冷却爆发技）。
export function newMagic() { return {ranks:{},equipped:[],charges:{},ready:[],active:[],cooldowns:{},gap:0,shield:0,counterCooldown:0,selected:null}; }
export function isValidMagic(m) {
  if(m===undefined)return true;
  const finite=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max;
  if(!m || !m.ranks || !m.charges || !Array.isArray(m.equipped) || !Array.isArray(m.ready) || !Array.isArray(m.active))return false;
  const known = id => !!activeSkill(id);
  return Object.entries(m.ranks).every(([id,r])=>known(id)&&Number.isInteger(r)&&r>=1&&r<=3)
    && new Set(m.equipped).size===m.equipped.length && m.equipped.every(id=>m.ranks[id])
    && Object.entries(m.charges).every(([id,v])=>isChargeSpell(id)&&m.ranks[id]&&finite(v,SPELLS[id].charge))
    && new Set(m.ready).size===m.ready.length && m.ready.every(id=>isChargeSpell(id)&&m.ranks[id]&&m.charges[id]===SPELLS[id].charge)
    && (m.cooldowns === undefined || m.cooldowns && !Array.isArray(m.cooldowns) && Object.entries(m.cooldowns).every(([id,v])=>isBurstSkill(id)&&m.ranks[id]&&finite(v,20)))
    && finite(m.gap,2.5) && [0,1].includes(m.shield) && finite(m.counterCooldown,6)
    && (m.selected === undefined || m.selected === null || !!activeSkill(m.selected))
    && m.active.length<=4 && new Set(m.active.map(e=>e.id)).size===m.active.length
    && m.active.every(e=>isChargeSpell(e.id)&&m.ranks[e.id]&&finite(e.age,6)&&finite(e.nextTick,7)&&finite(e.duration,6)&&[e.x,e.y].every(Number.isFinite)&&typeof e.isShield==='boolean'&&Array.isArray(e.hitIds)&&e.hitIds.length<=20&&e.hitIds.every(Number.isSafeInteger));
}
function hit(enemy,elapsed,damage,x,source) {
  const isDefeated=damageEnemy(enemy,elapsed,{x,damage});
  return {enemy,isDefeated,damage:enemy.lastDamage,blocked:enemy.lastBlocked,source};
}
export const CHARGE_PER_HIT = 1.5;
export function burstCooldownRemaining(magic, id) {
  return Math.max(0, magic?.cooldowns?.[id] || 0);
}
export function isBurstReady(magic, id) {
  return isBurstSkill(id) && !!magic?.ranks?.[id] && burstCooldownRemaining(magic, id) <= 0;
}
// 学会主动技（充能大招或冷却爆发），旧武器迁出时也走这里。
export function grantActiveSkill(adventure, id, { rank = 1 } = {}) {
  if (!activeSkill(id)) return false;
  const magic = adventure.magic ||= newMagic();
  magic.ranks[id] = Math.min(3, Math.max(magic.ranks[id] || 0, rank));
  if (!magic.equipped.includes(id)) magic.equipped.push(id);
  if (isChargeSpell(id)) magic.charges[id] ||= 0;
  magic.cooldowns ||= {};
  if (isBurstSkill(id)) magic.cooldowns[id] ??= 0;
  if (!magic.selected) magic.selected = id;
  return true;
}
// 只由固定游玩步长调用；充能、持续效果、命中记录一起保存，暂停不推进。
// 房间玩法按命中充能。castId 指定这次按键绑定的充能大招。
export function stepMagic(adventure, survival, player, enemies, shots, dt, elapsed, bounds, { hits: weaponHits = 0, castId = null } = {}) {
  if(dt<=0)return {hits:[],events:[]};
  const m=adventure.magic ||= newMagic(),hits=[],events=[];
  m.gap=Math.max(0,m.gap-dt);m.counterCooldown=Math.max(0,m.counterCooldown-dt);
  m.cooldowns ||= {};
  for (const id of Object.keys(m.cooldowns)) m.cooldowns[id] = Math.max(0, (m.cooldowns[id] || 0) - dt);
  const visible=enemies.filter(e=>!e.isDefeated&&!e.isDormant&&!e.isHidden&&e.x>=bounds.left&&e.x<=bounds.right&&Math.abs(e.y-player.y)<14);
  for(const id of m.equipped) {
    if(!isChargeSpell(id) || !weaponHits || m.active.some(e=>e.id===id) || m.ready.includes(id))continue;
    m.charges[id]=Math.min(SPELLS[id].charge,(m.charges[id] || 0)+weaponHits*CHARGE_PER_HIT);
    if(m.charges[id]===SPELLS[id].charge)m.ready.push(id);
  }
  if (castId && isChargeSpell(castId) && !m.gap && !m.active.length && m.equipped.includes(castId) && m.ready.includes(castId)) {
    const id = castId;
    m.ready = m.ready.filter(key => key !== id); m.charges[id] = 0; m.gap = 2.5;
    m.active.push({id,age:0,nextTick:0,duration:SPELLS[id].duration+(id==='fire'?m.ranks[id]-1:0),x:player.x,y:player.y+1,isShield:id==='fire',hitIds:[]});
    if(id==='rain'){heal(survival,10);for(const shot of shots)if(!shot.bossId&&Math.abs(shot.x-player.x)<20)shot.isActive=false;}
    events.push({type:'cast',id});
  }
  for(const effect of m.active) {
    const id=effect.id,rank=m.ranks[id],isLegend=adventure.qualities?.[`spell:${id}`]==='legendary';
    effect.age+=dt;
    if(id==='fire'){effect.x=player.x;effect.y=player.y+1;}
    const damage=Math.round(SPELLS[id].damage*(1+(rank-1)*.2+(adventure.growth?.power || 0)*.1));
    if(effect.age>=effect.nextTick && effect.age<effect.duration){
      effect.nextTick+=id==='fire'?.5:id==='snow'?1.5:id==='rain'?1:.3;
      let targets=visible;
      if(id==='fire')targets=targets.filter(e=>Math.hypot(e.x-effect.x,e.y+e.height/2-effect.y)<4.5+rank*.3);
      if(id==='rain')targets=targets.filter(e=>Math.abs(e.x-effect.x)<11+rank);
      if(id==='snow')targets=targets.filter(e=>Math.abs(e.x-effect.x)<16);
      if(id==='thunder') {
        const count=id=>effect.hitIds.filter(n=>n===id).length;
        // 先找尚未命中的目标；传奇为结束时的回响留出首目标第二击。
        targets=targets.filter(e=>count(e.id)<(isLegend&&e.id===effect.hitIds[0]?1:2)).sort((a,b)=>count(a.id)-count(b.id)||Math.hypot(a.x-effect.x,a.y-effect.y)-Math.hypot(b.x-effect.x,b.y-effect.y)).slice(0,1);
        if(effect.hitIds.length>=4+rank*2)targets=[];
      }
      for(const enemy of targets){
        hits.push(hit(enemy,elapsed,damage,effect.x,id));
        if(id==='thunder'){effect.hitIds.push(enemy.id);effect.x=enemy.x;effect.y=enemy.y+enemy.height/2;}
        if(id==='snow'){
          if(!enemy.isBoss && !(enemy.freezeImmuneUntil>elapsed)){enemy.frozenUntil=elapsed+1;enemy.freezeImmuneUntil=elapsed+4;}
          enemy.slowUntil=Math.max(enemy.slowUntil || 0,elapsed+2);
        }
      }
    }
    if(effect.age>=effect.duration){
      if(isLegend && id==='rain')m.shield=1;
      if(isLegend && id==='snow')for(const enemy of visible)hits.push(hit(enemy,elapsed,Math.round(damage*.5),effect.x,id));
      if(isLegend && id==='thunder'){const enemy=visible.find(e=>e.id===effect.hitIds[0]);if(enemy && effect.hitIds.filter(n=>n===enemy.id).length<2)hits.push(hit(enemy,elapsed,Math.round(damage*.6),effect.x,id));}
      events.push({type:'end',id});
    }
  }
  m.active=m.active.filter(e=>e.age<e.duration);
  return {hits,events};
}
export function consumeMagicShield(adventure,player,enemies,elapsed) {
  const m=adventure.magic;
  if(!m)return null;
  const fire=m.active.find(e=>e.id==='fire'&&e.isShield);
  if(!fire&&!m.shield)return null;
  if(fire)fire.isShield=false;else m.shield=0;
  const hits=[];
  if(fire&&adventure.qualities?.['spell:fire']==='legendary')for(const enemy of enemies.filter(e=>!e.isDefeated&&!e.isDormant&&Math.hypot(e.x-player.x,e.y-player.y)<6))hits.push(hit(enemy,elapsed,45,player.x,'fire'));
  return hits;
}
export function shieldCounter(adventure,player,enemies,elapsed) {
  const m=adventure.magic;
  if(!adventure.counterShield||!m||m.counterCooldown)return [];
  m.counterCooldown=6;
  return enemies.filter(e=>!e.isDefeated&&!e.isDormant&&Math.hypot(e.x-player.x,e.y-player.y)<5).map(e=>hit(e,elapsed,35,player.x,'shield'));
}
