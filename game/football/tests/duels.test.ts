/** Campus duels exercise the pinned engine's real contact and action state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CampusMatch, SIM_DT, emptyInput } from '../src/match';
import { BALL } from '../vendor/open-clutch-xi/src/sim/config';
import { Anim } from '../vendor/open-clutch-xi/src/sim/player';

function live(options: {aiOnly?:boolean; training?:boolean; baseline?:boolean} = {}) {
  const c = new CampusMatch({seed:11,...options});
  const m = c.match, w = m.world;
  m.phase = 'playing'; m.phaseTime = 0; m.restart = null; m.lastRestart = null;
  w.restrictTouchTo = null; w.secondTouchBan = null; w.clearPossession();
  for (const p of w.players) p.place(p.team===0?-12:12,p.id%2?3:-3,p.team===0?0:Math.PI);
  w.ball.reset(0,0);
  return c;
}
function ticks(c:CampusMatch,n:number) { for(let i=0;i<n;i++) c.step(null); }
function reach() {
  const f = emptyInput(); f.move.x = 1; f.sprint = true;
  f.buttons.tackle.pressed = true; f.buttons.tackle.down = true;
  return f;
}

test('OutsidePass is a real ground pass: one kick/touch, sidespin and a rolling curve',()=>{
  const c = live(), m = c.match, w = m.world, p = m.human!;
  p.place(0,0,0); w.ball.reset(.35,0); w.controllerId = p.id;
  let kicks = 0, contacts = 0;
  let contact: {vy:number;spin:number;kind:string;y:number} | undefined;
  w.events.on('ballTouch',e=>{if(e.playerId===p.id) contacts++;});
  m.events.on('kick',e=>{
    if(e.playerId!==p.id)return;
    kicks++; contact={vy:w.ball.vel.y,spin:w.ball.spin.y,kind:e.kind,y:w.ball.pos.y};
  });
  const f = emptyInput(); f.move.x = 1;
  c.step(f,{style:'OutsidePass',held:.65});
  for(let i=0;i<60&&!contact;i++)c.step(null);
  assert.ok(contact);
  assert.equal(contact.kind,'pass'); assert.equal(contact.vy,0);
  assert.equal(contact.y,BALL.radius); assert.ok(Math.abs(contact.spin)>5);
  const startX=w.ball.pos.x,startZ=w.ball.pos.z, vx=w.ball.vel.x,vz=w.ball.vel.z;
  let maxHeight=w.ball.pos.y;
  for(let i=0;i<30;i++){ c.step(null);maxHeight=Math.max(maxHeight,w.ball.pos.y); }
  assert.equal(kicks,1); assert.equal(contacts,1);
  assert.ok(maxHeight<=BALL.radius+.01);
  const displacement=(w.ball.pos.z-startZ)-(w.ball.pos.x-startX)*vz/vx;
  assert.ok(Math.abs(displacement)>.005,'rolling sidespin must bend the path');
});

test('H commits a jump without possession and contacts through upstream header kick',()=>{
  const c=live(),m=c.match,w=m.world,p=m.human!;
  p.place(0,0,0); w.ball.reset(.3,0,2.2); w.ball.vel.y=0;
  const kinds:string[]=[]; let contacts=0;
  m.events.on('kick',e=>{if(e.playerId===p.id)kinds.push(e.kind);});
  w.events.on('ballTouch',e=>{if(e.playerId===p.id)contacts++;});
  assert.equal(w.controllerId,null);
  c.step(emptyInput(),undefined,true);
  assert.equal(p.anim,Anim.Header); assert.ok(p.y>0); assert.ok(c.headerPose(p.id));
  ticks(c,20);
  assert.deepEqual(kinds,['header']); assert.equal(contacts,1);
  assert.ok(c.recoveryRemaining(p.id)>0);
});

for(const height of [1.1,2.9])test(`H uses legal active header at ${height}m`,()=>{
  const c=live(),p=c.match.human!,w=c.match.world;
  p.place(0,0,0);w.ball.reset(.3,0,height);w.ball.vel.y=height===1.1?2:0;
  let headers=0;c.match.events.on('kick',e=>{if(e.playerId===p.id&&e.kind==='header')headers++;});
  c.step(emptyInput(),undefined,true);ticks(c,20);assert.equal(headers,1);
});

for(const team of [0,1])test(`team ${team} computer automatically heads nearby high balls`,()=>{
  const c=live({aiOnly:true}),w=c.match.world,p=w.players.find(p=>p.team===team)!;
  const dir=w.attackDir(p.team);p.place(-dir*.3,0,dir>0?0:Math.PI);
  w.ball.reset(0,0,2.2);let headers=0;
  c.match.events.on('kick',e=>{if(e.playerId===p.id&&e.kind==='header')headers++;});
  c.step(null);assert.ok(c.headerPose(p.id));ticks(c,20);assert.equal(headers,1);
});

for(const closerTeam of [0,1])test(`one contested aerial ball: closer team ${closerTeam} wins, not player order`,()=>{
  const c=live({aiOnly:true}),w=c.match.world;
  const a=w.players.find(p=>p.team===0)!,b=w.players.find(p=>p.team===1)!;
  a.place(closerTeam===0?-.35:-.65,0,0);
  b.place(closerTeam===1?.35:.65,0,Math.PI);
  w.ball.reset(0,0,2.3);
  const headers:number[]=[];let contacts=0;
  c.match.events.on('kick',e=>{if(e.kind==='header')headers.push(e.playerId);});
  w.events.on('ballTouch',()=>contacts++);
  c.step(null); assert.ok(c.headerPose(a.id));assert.ok(c.headerPose(b.id));
  ticks(c,35);
  assert.deepEqual(headers,[closerTeam===0?a.id:b.id]);assert.equal(contacts,1);
});

test('empty H jump lands, recovers and cannot restart while held or during recovery',()=>{
  const c=live(),p=c.match.human!;p.place(0,0,0);c.match.world.ball.reset(9,0);
  const f=emptyInput();f.move.x=1;
  c.step(f,undefined,true);const started=c.headerPose(p.id)!.elapsed;
  const remaining=c.recoveryRemaining(p.id),y=p.y;
  assert.equal(c.headerPose(p.id)!.elapsed,started);assert.equal(p.y,y);
  assert.equal(c.recoveryRemaining(p.id),remaining,'no step means pause');
  for(let i=0;i<100;i++)c.step(f,undefined,true);
  assert.equal(c.headerPose(p.id),undefined);assert.equal(c.recoveryRemaining(p.id),0);
  assert.equal(p.y,0);assert.equal(p.vy,0);assert.ok(p.speed>1);
});

for(const ownBall of [true,false])test(`E commits standing reach ${ownBall?'while carrying':'far from the ball'}, brakes and recovers`,()=>{
  const c=live(),w=c.match.world,p=c.match.human!;p.place(0,0,0);p.vel.x=6;
  w.ball.reset(ownBall?.35:9,0);if(ownBall)w.controllerId=p.id;
  const f=reach();c.step(f);
  assert.equal(p.anim,Anim.Tackle,'E remains a standing tackle even while sprinting');
  assert.equal(c.tacklePose(p.id)?.passive,false);assert.ok(p.speed<2);
  assert.ok(c.recoveryRemaining(p.id)>.5);
  const foot=c.tacklePose(p.id)!.foot;
  for(let i=0;i<40;i++){
    c.step(f);assert.equal(c.tacklePose(p.id)!.foot,foot);
    assert.equal(p.anim,Anim.Tackle);assert.ok(p.speed<2);
  }
  assert.ok(c.tacklePose(p.id)!.elapsed>.3);
  for(let i=0;i<50;i++)c.step(f);
  assert.equal(c.recoveryRemaining(p.id),0);assert.equal(c.tacklePose(p.id),undefined);
  assert.ok(p.speed>2,'movement resumes after recovery, held E does not restart');
});

test('E resolves loose ball with actual tackle engine and cannot trap in late recovery',()=>{
  const c=live(),w=c.match.world,p=c.match.human!;p.place(0,0,0);w.ball.reset(.7,0);
  let won=0;w.events.on('tackle',e=>{if(e.tacklerId===p.id&&e.won)won++;});
  c.step(reach());ticks(c,15);assert.equal(won,1);
  ticks(c,25);w.ball.reset(p.footX(.25),p.footZ(.25));w.clearPossession();
  ticks(c,8);assert.notEqual(w.controllerId,p.id);assert.equal(won,1);
});

test('E against an opposing carrier uses real upstream tackle resolution',()=>{
  const c=live(),w=c.match.world,p=c.match.human!;
  const other=w.players.find(o=>o.team!==p.team)!;
  p.place(0,0,0);other.place(.9,.24,Math.PI);w.ball.reset(.7,.24);w.controllerId=other.id;
  let attempts=0;w.events.on('tackle',e=>{if(e.tacklerId===p.id&&e.victimId===other.id)attempts++;});
  c.step(reach());ticks(c,30);assert.equal(attempts,1);
  assert.ok(c.recoveryRemaining(p.id)>0);
});

test('locked actions cannot be interrupted; repeated presses during recovery cannot restart',()=>{
  const c=live(),p=c.match.human!;p.place(0,0,0);p.setAnim(Anim.Kick,.4);
  c.step(reach(),undefined,true);assert.equal(p.anim,Anim.Kick);
  assert.equal(c.headerPose(p.id),undefined);assert.equal(c.tacklePose(p.id),undefined);
  ticks(c,60);p.noControl=0;p.place(0,0,0);
  c.step(reach());ticks(c,5);const elapsed=c.tacklePose(p.id)!.elapsed;
  c.step(reach());assert.ok(c.tacklePose(p.id)!.elapsed>elapsed);
  const pause=c.recoveryRemaining(p.id);assert.equal(c.recoveryRemaining(p.id),pause);
});

test('training recall clears jumping, pending contacts, recovery and ball height',()=>{
  const c=live({training:true}),p=c.match.human!,w=c.match.world;
  p.place(0,0,0);w.ball.reset(.3,0,2.5);
  c.step(emptyInput(),undefined,true);assert.ok(c.headerPose(p.id));
  c.resetTrainingBall();assert.equal(c.headerPose(p.id),undefined);
  assert.equal(c.recoveryRemaining(p.id),0);assert.equal(p.y,0);assert.equal(p.vy,0);
  assert.equal(p.pendingKick,null);assert.equal(p.activeKick,null);
  assert.equal(w.ball.pos.y,BALL.radius);assert.equal(w.ball.vel.y,0);
  c.step(reach());assert.ok(c.tacklePose(p.id));c.resetTrainingBall();
  assert.equal(c.tacklePose(p.id),undefined);assert.equal(c.recoveryRemaining(p.id),0);
});

test('baseline bypasses campus H, E commitment and special-pass injection',()=>{
  const c=live({baseline:true}),p=c.match.human!,w=c.match.world;
  p.place(0,0,0);w.ball.reset(.35,0);w.controllerId=p.id;
  c.step(reach(),{style:'OutsidePass',held:.65},true);
  assert.equal(c.baseline,true);assert.equal(c.headerPose(p.id),undefined);
  assert.equal(c.tacklePose(p.id),undefined);assert.equal(c.recoveryRemaining(p.id),0);
  assert.equal(p.activeKick,null);assert.notEqual(p.anim,Anim.Tackle);
});
