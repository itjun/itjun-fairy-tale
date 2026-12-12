import test from 'node:test';
import assert from 'node:assert/strict';
import { newAdventure, newJourney, chooseReward, rewardItem, weaponRank, isValidAdventure, activeWeapons, migrateAdventure } from '../src/game/adventure.js';
import { fireLoadout } from '../src/game/adventure-combat.js';
import { writeAdventure, readAdventure } from '../src/game/save.js';
import { roomFixture } from './helpers/adventure-fixtures.mjs';
import { switchWeapon, ownedWeapons } from '../src/game/attack-bindings.js';
import { grantActiveSkill } from '../src/game/magic.js';

function award(adventure,journey,id,weapon) {
  journey.pending={id,family:'flight',title:'小关通关',player:0,choices:[{type:'weapon',id:weapon}]};
  assert.ok(chooseReward(adventure,journey,0));assert.equal(chooseReward(adventure,journey,0),false);
}
test('奖励叠的是发射数量，三把开局就能用，第一次领就从 1 发变 2 发',()=>{
  const a=newAdventure(42),j=newJourney();
  assert.equal(weaponRank(a,'boomerang'),1,'没领过也按 1 发算');
  assert.equal(weaponRank(a,'lightblade'),1);
  award(a,j,'one','moonblade');award(a,j,'two','moonblade');award(a,j,'three','boomerang');award(a,j,'four','boomerang');
  assert.deepEqual(activeWeapons(a),['moonblade','boomerang']);assert.equal(weaponRank(a,'moonblade'),3);assert.equal(weaponRank(a,'boomerang'),3);
  const bounds={left:-25,right:25}, p={x:0,y:0,facing:1};
  assert.deepEqual(a.attackBindings,['moonblade',null,null]);
  const shots=fireLoadout({...p},0,bounds,a);
  assert.equal(shots.length,3);assert.ok(shots.every(s=>s.kind==='moonblade'&&s.damage===67));
  assert.equal(new Set(shots.map(s=>s.hitIds)).size,3);
  assert.equal(switchWeapon(a),'boomerang');
  const second=fireLoadout({...p},0,bounds,a,0,[],'boomerang');
  assert.equal(second.length,3);assert.ok(second.every(s=>s.kind==='boomerang'));
  assert.ok(isValidAdventure(a,1));
  const old={...a};delete old.weaponRanks;assert.ok(isValidAdventure(old,1));assert.equal(fireLoadout({...p},0,bounds,old).length,1);
  const text=rewardItem({type:'weapon',id:'moonblade'},a);assert.match(text.name,/多一发/);assert.match(text.hint,/3 → 4/);assert.match(text.hint,/67 → 77/);
});
test('武器叠加数量有边界，到 99 后不能再领同一把',()=>{
  const a=newAdventure(42);
  for(const ranks of [{moonblade:0},{moonblade:1.5},{moonblade:100},{boomerang:2},[]])assert.equal(isValidAdventure({...a,weaponRanks:ranks},1),false);
  a.weaponRanks.moonblade=99;
  const j=newJourney();j.pending={id:'limit',family:'flight',title:'通关',player:0,choices:[{type:'weapon',id:'moonblade'}]};
  assert.equal(chooseReward(a,j,0),false);assert.equal(a.weaponRanks.moonblade,99);
});
test('叠加后的数量、伤害与多武器在存档恢复及下一关构筑中保留',()=>{
  const f=roomFixture('boss-moon'),data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  award(f.state.adventure,f.state.journey,'stack','moonblade');award(f.state.adventure,f.state.journey,'new','lightblade');
  writeAdventure(f.run,f.state,storage);const restored=readAdventure(storage);assert.ok(restored);
  const next=structuredClone(restored.state.adventure);
  assert.deepEqual(activeWeapons(next),['moonblade','lightblade']);assert.equal(weaponRank(next,'moonblade'),2);
  assert.deepEqual(next.attackBindings,['moonblade',null,null]);
  const waves=fireLoadout({x:0,y:0,facing:1},0,{left:-25,right:25},next);
  assert.equal(waves.length,2);assert.equal(waves[0].damage,58);
  assert.equal(switchWeapon(next),'boomerang');
  assert.equal(switchWeapon(next),'lightblade');
  assert.equal(fireLoadout({x:0,y:0,facing:1},0,{left:-25,right:25},next)[0].kind,'lightblade');
});
test('旧档特效武器迁成主动技能，武器库只留基础三把',()=>{
  const a=newAdventure(7);
  a.weapons=['moonblade','bubble','stars','flame'];
  a.loadouts[0].weapons=[...a.weapons];
  a.weaponRanks={moonblade:2,bubble:3,stars:1,flame:1};
  a.qualities={'weapon:bubble':'legendary'};
  const next=migrateAdventure(a);
  assert.deepEqual(ownedWeapons(next),['moonblade']);
  assert.ok(next.magic.equipped.includes('bubble'));
  assert.ok(next.magic.equipped.includes('stars'));
  assert.ok(next.magic.equipped.includes('flame'));
  assert.equal(next.magic.ranks.bubble,3);
  assert.equal(next.qualities['spell:bubble'],'legendary');
  assert.equal(next.qualities['weapon:bubble'],undefined);
  grantActiveSkill(next,'blade');
  assert.ok(next.magic.equipped.includes('blade'));
});
