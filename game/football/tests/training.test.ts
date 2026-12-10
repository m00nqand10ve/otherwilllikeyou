/** Exercise unlimited training and smooth camera switches without browser timing dependencies. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {CampusMatch,emptyInput,SIM_DT} from '../src/match';
import {CameraAnchor} from '../src/camera-anchor';

test('training uses three passing partners and one keeper, with playable initial ball',()=>{
  const c=new CampusMatch({training:true});
  assert.equal(c.match.options.mode,'practice');
  assert.equal(c.match.world.players.length,4);
  assert.equal(c.match.world.players.filter(p=>p.isGK).length,1);
  for(const p of c.match.world.players)assert.ok(Math.abs(p.pos.z)<c.match.pitch.width/2);
  assert.equal(c.match.world.controllerId,c.match.humanId);
  assert.equal(c.match.phase,'playing');
});
test('training exceeds time and three-goal limit without producing a result',()=>{
  const c=new CampusMatch({training:true,duration:.05});
  c.match.score[0]=4;
  for(let i=0;i<120;i++)c.step(emptyInput());
  assert.equal(c.finished,false);assert.equal(c.result,null);
  assert.notEqual(c.match.phase,'fullTime');
});
test('recall cancels pending kicks and clears dead-ball restrictions without teleporting the player',()=>{
  const c=new CampusMatch({training:true}),w=c.match.world,p=c.match.human!;
  p.place(3,1,0);p.pendingKick={kind:'shot',power:1,dir:{x:1,z:0}};
  w.restrictTouchTo=-1;w.ball.reset(21,9,2);
  c.resetTrainingBall();
  assert.equal(p.pos.x,3);assert.equal(p.pos.z,1);
  assert.equal(p.pendingKick,null);assert.equal(p.activeKick,null);
  assert.equal(w.restrictTouchTo,null);assert.equal(w.controllerId,p.id);
  assert.ok(Math.hypot(w.ball.pos.x-p.pos.x,w.ball.pos.z-p.pos.z)<1);
  assert.equal(w.ball.vel.length(),0);
});
test('training returns out-of-bounds ball automatically',()=>{
  const c=new CampusMatch({training:true}),w=c.match.world;
  w.clearPossession();w.ball.reset(0,9,.11);
  for(let i=0;i<150;i++)c.step(null);
  assert.ok(Math.abs(w.ball.pos.z)<w.pitch.width/2);
  assert.equal(c.match.phase,'playing');assert.equal(c.finished,false);
});
test('manual recall is inert in a normal match',()=>{
  const c=new CampusMatch(),before=c.snapshot();c.resetTrainingBall();
  assert.deepEqual(c.snapshot(),before);
});
test('switching across pitch moves the camera anchor gradually rather than jumping',()=>{
  const a=new CameraAnchor();a.reset(-8,0);a.update(8,1,1/60);
  assert.ok(Math.hypot(a.x+8,a.z)<=6/60+1e-9);
  assert.ok(a.x<0);
  for(let i=0;i<300;i++)a.update(8,1,1/60);
  assert.ok(Math.abs(a.x-8)<.15);
});
test('camera follow is consistent at 30 and 60 FPS and does not move while paused',()=>{
  const a=new CameraAnchor(),b=new CameraAnchor();
  for(let i=0;i<60;i++)a.update(8,1,1/30);
  for(let i=0;i<120;i++)b.update(8,1,1/60);
  assert.ok(Math.abs(a.x-b.x)<1e-8);assert.ok(Math.abs(a.z-b.z)<1e-8);
  const x=a.x;a.update(-8,0,0);assert.equal(a.x,x);
});
