import { overlapsDepth } from '../../shared/courses/depth-layout.js';
import { heal, resourcesFor } from './expedition.js';
import { addLife } from './characters.js';
import { stepNet } from './safety-net.js';
import { TIMED_ITEMS } from '../../shared/adventure-catalog.js';

export const ICICLE_SIZE = { width: 2.4, height: 1.7 };

export function hazardState(hazard, elapsed) {
  if (hazard.isBroken) return { isWarning: false, isActive: false, angle: 0, x: hazard.x, y: hazard.y };
  // 刺丛、积木堆这类障碍一直在原地，没有节拍。
  if(hazard.kind==='block')return {isWarning:false,isActive:true,angle:0,x:hazard.x,y:hazard.y};
  const beat=(elapsed+hazard.phase)%hazard.period;
  const isWarning=beat<hazard.warning, isActive=beat>=hazard.warning&&beat<hazard.warning+hazard.active;
  const swing=Math.sin(elapsed*1.25+hazard.phase)*.7;
  const fallingY=hazard.y+5-Math.max(0,(beat-hazard.warning)/hazard.active)*5;
  return {isWarning,isActive,angle:swing,x:hazard.x+(hazard.kind==='pendulum'?Math.sin(swing)*hazard.length:0),y:hazard.kind==='icicle'?fallingY:hazard.y+(hazard.kind==='pendulum'?hazard.length-Math.cos(swing)*hazard.length+1:0)};
}

export function icicleTargets(world, roomId, elapsed) {
  const targets = [];
  for (const hazard of world.hazards) {
    if (hazard.kind !== 'icicle' || hazard.isBroken || world.platforms[hazard.platformId].roomId !== roomId) continue;
    const state = hazardState(hazard, elapsed);
    if (state.isWarning || state.isActive) {
      targets.push({ hazard, x: state.x, y: state.y + ICICLE_SIZE.height / 2, ...ICICLE_SIZE, isActive: true });
    }
  }
  return targets;
}

export function breakIcicle(wave, target) {
  target.hazard.isBroken = true;
  target.isActive = false;
  wave.isActive = false;
  wave.clash = { x: target.x, y: target.y, isIcicle: true };
}

export function stepMechanisms(world, player, elapsed, dt, isReducedMotion = false) {
  for(const p of world.platforms){
    if (p.skin === 'safety-net') stepNet(p, player, dt, isReducedMotion);
    if(p.isCrumbling){
      if(player.ground?.id===p.id&&p.collapseAt===undefined)p.collapseAt=elapsed+2.2;
      if(p.collapseAt!==undefined){p.isEnabled=elapsed<p.collapseAt||elapsed>=p.collapseAt+4;if(elapsed>=p.collapseAt+4)delete p.collapseAt;}
    }
    if(p.isSeesaw){const previous=p.slope;const target=player.ground?.id===p.id?Math.max(-.22,Math.min(.22,-(player.x-p.x)*.06)):0;p.slope+=Math.max(-dt*.25,Math.min(dt*.25,target-p.slope));if(player.ground?.id===p.id)player.y+=(player.x-p.x)*(p.slope-previous);}
  }
}
export function touchingHazard(player,hazard,elapsed){
  if(player.protection>0||!overlapsDepth(player,hazard))return false;
  const state=hazardState(hazard,elapsed);
  if(hazard.kind==='block')return Math.abs(player.x-hazard.x)<.9&&player.y<hazard.y+1.1&&player.y+1.6>hazard.y;
  if(hazard.kind==='pendulum')return Math.abs(player.x-state.x)<1.2&&Math.abs(player.y+.8-state.y)<1.4;
  if(hazard.kind==='icicle')return state.isActive&&Math.abs(player.x-hazard.x)<1.1&&Math.abs(player.y+.8-state.y-.8)<1.6;
  return state.isActive&&Math.abs(player.x-hazard.x)<1.3&&player.y<hazard.y+(hazard.kind==='thorns'?1.2:3)&&player.y+1.6>hazard.y;
}
export function takeRoomSupply(world,claimed,player,survival,adventure,powers={}){
  const item=world.supplies?.find(s=>!claimed.includes(s.id) && world.platforms[s.platformId].roomId===player.safe.roomId
    && !player.safe.isCave && !player.crawl && overlapsDepth(player,s) && Math.abs(player.x-s.x)<1&&Math.abs(player.y+.8-s.y)<1.5);
  if(!item||survival.phase!=='alive')return null;
  if(item.bossId && !world.enemies[item.bossId-1]?.isDefeated)return null;
  if (item.kind === 'piece') {
    claimed.push(item.id);
    return item;
  }
  if (item.kind === 'hotAirBalloon') {
    adventure.effects.hotAirBalloon = TIMED_ITEMS.hotAirBalloon.duration;
    adventure.revision++;
    Object.assign(player, { grip: null, launch: null, ground: null, isGrounded: false,
      vy: 0, coyote: 0, buffer: 0, fallPeak: player.y });
  } else if (item.kind === 'medkit') {
    // 跳台红心碰到就收走。旧房间的药包满血时仍需有空位才能存成备用点心。
    if (!heal(survival, 50) && !world.course) {
      if (!adventure || !powers.snack || resourcesFor(adventure).snack) return null;
      adventure.resources.snack = 1;
    }
  } else if (!addLife(survival)) return null;
  claimed.push(item.id);return item;
}
export function mechanismSave(world) {
  return world.platforms.filter(p => p.collapseAt !== undefined || p.isSeesaw || p.netMotion).map(p => {
    const saved = { id: p.id };
    if (p.collapseAt !== undefined) saved.collapseAt = p.collapseAt;
    if (p.isSeesaw) saved.slope = p.slope;
    if (p.netMotion) {
      const { bend, speed, focus } = p.netMotion;
      saved.net = { bend, speed, focus };
    }
    return saved;
  });
}
export function restoreMechanisms(world, states, elapsed) {
  for (const p of world.platforms) if (p.netMotion) delete p.netMotion;
  for (const saved of states || []) {
    const p = world.platforms[saved.id];
    if (saved.collapseAt !== undefined) {
      p.collapseAt = saved.collapseAt;
      p.isEnabled = elapsed < p.collapseAt || elapsed >= p.collapseAt + 4;
    }
    if (saved.slope !== undefined) p.slope = saved.slope;
    if (saved.net) p.netMotion = { ...saved.net, previousBend: saved.net.bend, previousFocus: saved.net.focus };
  }
}
