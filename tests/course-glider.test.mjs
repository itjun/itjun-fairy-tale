import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/game/characters.js';
import { COURSE_PLAYER_SCALE, fireCourseAttack, THROW_RELEASE } from '../src/game/course-play.js';
import { bodyCenter, glideArm, release } from '../src/game/family-motion.js';
import { stepAdventureWave } from '../src/game/adventure-combat.js';

const bounds = { left:-18, right:18, top:12, bottom:-10 };

function checkGrip(wave,player,id,frame) {
  const scale = CHARACTERS[id].height * COURSE_PLAYER_SCALE / 627;
  const [x,y] = glideArm(id,frame).grip;
  assert.ok(Math.abs((wave.x-player.x)*player.facing/scale - x) < .001);
  assert.ok(Math.abs(bodyCenter(id)-(wave.y-player.y)/scale - y) < .001);
}

test('引臂期间开翼或收翼，四人左右出手的三发都跟随离手那一帧的姿势', () => {
  for (const id of Object.keys(CHARACTERS)) for (const facing of [-1,1]) for (const isGliding of [true,false]) {
    const player = { x:0, y:1, facing, gliding:!isGliding };
    const volley = fireCourseAttack(player,0,bounds,id,true);
    assert.equal(volley.length,3);
    for (const shot of volley) stepAdventureWave(shot,[],[],.1,.1,player);
    Object.assign(player,{x:2,y:3,gliding:isGliding});
    for (const shot of volley) {
      stepAdventureWave(shot,[],[],THROW_RELEASE-.1,THROW_RELEASE,player);
      assert.ok(!shot.isWindingUp);
      if (isGliding) {
        checkGrip(shot,player,id,release);
        assert.ok((shot.x-player.x)*facing > 1.8);
      } else {
        assert.equal(shot.x,player.x+facing*shot.gripX);
        assert.equal(shot.y,player.y+shot.gripY);
      }
    }
  }
});

test('滑翔途中转身，飞来骨回到姐姐空出的手', () => {
  const player = { x:0, y:0, facing:1, gliding:true };
  const [wave] = fireCourseAttack(player,0,bounds,'sister');
  for(let i=0;i<180 && wave.isActive;i++) {
    if(wave.isReturning)player.facing=-1;
    stepAdventureWave(wave,[],[],1/120,i/120,player);
  }
  assert.equal(player.facing,-1);
  assert.ok(!wave.isActive && player.caughtAt>0);
  checkGrip(wave,player,'sister',0);
});
