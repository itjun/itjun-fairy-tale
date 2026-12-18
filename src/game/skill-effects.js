import * as THREE from 'three';
import { projectX } from '../../shared/courses/depth-layout.js';
import { THROW_RELEASE } from './course-play.js';
import { COURSE_SHOT_SIZE } from './characters.js';

export const SKILL_ART = {
  lightblade:'weapon-lightblade', blade:'light-wave', bubble:'magic-bubble', stars:'collectible-star',
  flame:'flame-stream', dragon:'weapon-flame', snow:'collectible-snowflake', thunder:'light-wave',
  fire:'flame-stream', rain:'magic-bubble', cloud:'platform-cloud', moonblade:'weapon-moonblade',
  boomerang:'weapon-boomerang', seed:'weapon-seed', firefly:'weapon-firefly', pulse:'collectible-star', flower:'flower',
};

// 仅使用已有彩笔素材组合动效；所有几何和材质复用，不逐帧创建 GPU 资源。
export class SkillEffects {
  constructor(scene, geometry, materials, isReducedMotion) {
    this.scene = scene; this.geometry = geometry; this.materials = materials;
    this.isReducedMotion = isReducedMotion;
    this.magicViews = new Map(); this.shots = new Map(); this.bursts = []; this.halos = [];
  }
  group() { const group = new THREE.Group(); this.scene.add(group); return group; }
  add(group, kind, width, height) {
    const mesh = new THREE.Mesh(this.geometry, this.materials[kind]);
    mesh.scale.set(width, height, 1); group.add(mesh); return mesh;
  }
  attachShot(wave) {
    const group = this.group(); this.shots.set(wave, group);
    const size = COURSE_SHOT_SIZE[wave.kind];
    if (wave.kind === 'pulse' && wave.source==='flame') {
      this.add(group,'dragon',2.8,2.3);
      this.add(group,'flame',3.2,1.2).position.x=2;
    } else if (wave.kind === 'lightblade') {
      this.add(group, 'lightblade', wave.reach-.25, wave.halfHeight*2);
    } else if (wave.isCourseShot && wave.kind === 'boomerang') {
      this.add(group, 'sisterBoomerang', size.width, size.height);
    } else if (wave.kind === 'snowflake') {
      this.add(group,'snow',size.width,size.height);
    } else if (wave.kind === 'fireball') {
      const ball = this.add(group,'fire',size.width,size.height);
      ball.material = this.materials.fireFrames[0];
    } else if (wave.kind === 'blade') {
      if (wave.radius > 1) group.scale.y = 2;
      this.add(group, 'blade', 3.8, 1.5);
      this.add(group, 'blade', 2.6, 0.95).position.x = -1.6;
      this.add(group, 'blade', 1.5, 0.55).position.x = -2.9;
    } else if(wave.kind==='flame'){
      this.add(group,'flame',3.5,1.25);
    } else if (wave.kind==='moonblade') {
      const width = wave.isCourseShot ? size.width : 1.6;
      this.add(group,'moonblade',width,width);
      for(let i=0;i<2;i++)this.add(group,'stars',.24-i*.07,.24-i*.07).position.set(-width/2+.15-i*.4,0,0);
    } else {
      this.add(group, wave.kind, wave.kind === 'bubble' ? 2.1 : 1.1, wave.kind === 'bubble' ? 2.1 : 1.1);
      for (let i = 0; i < 3; i++) {
        const mesh = this.add(group, 'stars', 0.45 - i * 0.1, 0.45 - i * 0.1);
        mesh.position.set(-0.8 - i * 0.55, -(wave.slope || 0) * (0.8 + i * 0.55), 0);
      }
    }
  }
  burst(x, y, at, isReward = false, isCompact = false, spark = 'stars') {
    if (this.bursts.length >= 24) this.scene.remove(this.bursts.shift().group);
    const group = this.group(); group.position.set(x, y, 1.4);
    this.add(group, 'bubble', 1, 1);
    for (let i = 0; i < (this.isReducedMotion || isCompact ? 4 : 10); i++) this.add(group, spark, 0.6, 0.6);
    this.bursts.push({ group, at, isReward, isCompact });
  }
  updateMagic(effects) {
    for(const [id,group] of this.magicViews)if(!effects.some(e=>e.id===id)){this.scene.remove(group);this.magicViews.delete(id);}
    for(const effect of effects){
      let group=this.magicViews.get(effect.id);
      if(!group){group=this.group();this.magicViews.set(effect.id,group);for(let i=0;i<8;i++)this.add(group,effect.id,effect.id==='thunder'?1.6:effect.id==='rain'?.35:.7,effect.id==='thunder'?.3:.7);if(effect.id==='rain')this.add(group,'cloud',6,1.5).position.set(0,6.5,0);}
      group.position.set(effect.x,effect.y,.75);
      group.children.forEach((mesh,i)=>{
        if(i>=8)return;
        const age=this.isReducedMotion?0:effect.age;
        if(effect.id==='fire'){const angle=i*Math.PI/4+age;mesh.position.set(Math.cos(angle)*3.2,Math.sin(angle)*2.3,0);}
        if(effect.id==='snow')mesh.position.set((age%1.5)/1.5*28-14,(i-3.5)*1.1,0);
        if(effect.id==='rain')mesh.position.set((i-3.5)*2.8,6-(age*5+i)%8,0);
        if(effect.id==='thunder')mesh.position.set((i-3.5)*.55,Math.sin(i*2+age*15)*.35,0);
      });
    }
  }
  update(waves, players, elapsed, cameraX, halfWidth, playerKinds) {
    // 高叠加只简化绘制，全部弹道仍由战斗层结算。已经画出来的继续用，避免每帧拆掉重建。
    const budget = 120, reach = halfWidth + 5, wanted = [];
    for (const wave of waves) if (wave.isActive && !wave.isWindingUp && (wave.kind !== 'lightblade' || wave.age>=wave.delay) && (wave.kind !== 'pulse' || wave.source==='flame' && wave.delay>.8) && Math.abs(wave.x-cameraX)<=reach) wanted.push(wave);
    const wantedSet = new Set(wanted);
    for (const [wave, group] of this.shots) if (!wantedSet.has(wave)) { this.scene.remove(group); this.shots.delete(wave); }
    let created = 0;
    const admit = wave => {
      if (this.shots.has(wave) || created >= 8) return;
      if (this.shots.size >= budget) {
        let farthest, far = -1;
        for (const shown of this.shots.keys()) { const distance = Math.abs(shown.x-cameraX); if (distance > far) { far = distance; farthest = shown; } }
        if (!farthest || Math.abs(wave.x-cameraX) + 1 >= far) return;
        this.scene.remove(this.shots.get(farthest)); this.shots.delete(farthest);
      }
      this.attachShot(wave); created++;
    };
    if (this.shots.size < budget) {
      const missing = wanted.filter(wave => !this.shots.has(wave));
      missing.sort((a,b) => Math.abs(a.x-cameraX) - Math.abs(b.x-cameraX));
      for (const wave of missing) admit(wave);
    } else for (const wave of wanted) if (!this.shots.has(wave) && Math.abs(wave.x-cameraX) < halfWidth * 0.45) admit(wave);
    for (const [wave, group] of this.shots) {
      const anchorZ = players[0]?.z || 0;
      group.position.set(wave.z == null ? wave.x : projectX(wave.x, wave.z, anchorZ), wave.y + (wave.z || 0) * 0.62, wave.z == null ? 1.1 : -(wave.z) + 0.35); group.scale.x = wave.direction;
      if (wave.isCourseShot && wave.kind === 'boomerang') {
        const spin = this.isReducedMotion ? 0 : -(wave.age - THROW_RELEASE) * 14;
        // 接近手心时结束旋转，避免最后一帧竖着挡住脸。
        const hand = wave.isReturning && wave.remaining > 0 ? 1 - THREE.MathUtils.smoothstep(wave.remaining, 0, 3) : 0;
        group.children[0].rotation.z = spin - hand * Math.atan2(Math.sin(spin), Math.cos(spin));
        group.position.x += hand * wave.direction * .95;
      } else if ((wave.kind === 'stars' || wave.kind === 'boomerang') && !this.isReducedMotion) group.children[0].rotation.z = elapsed * 6;
      if (wave.kind === 'snowflake') {
        const flight=Math.max(0,wave.age-THROW_RELEASE);
        group.scale.y=.55+.45*Math.min(1,flight*8);
        group.children[0].rotation.z=this.isReducedMotion?0:-flight*17;
      }
      if (wave.kind === 'fireball') {
        const frames=this.materials.fireFrames;
        group.children[0].material=frames[this.isReducedMotion?0:Math.floor(elapsed*24)%frames.length];
      }
      if (wave.kind === 'moonblade') {
        group.scale.x=1;group.rotation.z=Math.atan2(wave.headingY,wave.headingX);
        if(!this.isReducedMotion)group.children[0].rotation.z=-wave.age*10;
      }
    }
    players.forEach((player, i) => {
      if (!this.halos[i]) {
        const group = this.group(); this.add(group, 'bubble', 3, 3);
        this.add(group, 'stars', 0.6, 0.6).position.set(1.2, 1, 0);
        this.halos[i] = group;
      }
      const playerKind = playerKinds[i];
      const halo = this.halos[i]; halo.visible = playerKind !== 'blade' && playerKind !== 'lightblade';
      halo.position.set(player.x, player.y + 1.1, 0.4);
      halo.rotation.z = this.isReducedMotion ? 0 : Math.sin(elapsed * 2) * 0.12;
      halo.children[1].visible = playerKind === 'stars';
    });
    this.bursts = this.bursts.filter(burst => {
      const age = elapsed - burst.at;
      if (age >= (burst.isCompact ? .4 : 1.1)) { this.scene.remove(burst.group); return false; }
      const radius = burst.isCompact ? .5+age*1.5 : this.isReducedMotion ? 2 : 0.7 + age * (burst.isReward ? 4.5 : 3.4);
      burst.group.children[0].scale.setScalar(radius * 2);
      burst.group.children.slice(1).forEach((mesh, i, all) => {
        const angle = i / all.length * Math.PI * 2;
        mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.1);
        mesh.scale.setScalar(Math.max(0.08, 0.65 * (1 - age / 1.1)));
        mesh.rotation.z = this.isReducedMotion ? 0 : age * 3;
      });
      return true;
    });
  }
}
