/** 11v11 and offside use the real upstream contact/phase machine. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {CampusMatch,emptyInput} from '../src/match';
import {createWhitePlayer,createFullField} from '../src/full-field';
const T=createRequire(import.meta.url)('../assets/vendor/three.min.js');
test('11v11 has 22 players, two keepers and standard geometry/rules',()=>{
  const c=new CampusMatch({format:'11v11'}),w=c.match.world;
  assert.equal(w.players.length,22);assert.equal(w.players.filter(p=>p.isGK).length,2);
  assert.equal(w.pitch.length,105);assert.equal(w.pitch.width,68);
  assert.equal(c.match.rules.offside,true);assert.equal(c.match.rules.cards,true);
  c.match.score[0]=3;c.step(null);assert.equal(c.finished,false);
});
test('training stays small, unlimited and exempt from offside even if 11v11 requested',()=>{
  const c=new CampusMatch({format:'11v11',training:true});
  assert.equal(c.format,'3v3');assert.equal(c.match.world.players.length,4);assert.equal(c.match.rules.offside,false);
});
test('placeholder ability slots have neutral profiles and stay bound to player ids',()=>{
  const c=new CampusMatch({format:'11v11'}),roster=Array.from({length:22},(_,i)=>'placeholder-'+i);
  roster[2]='npc_yuno';c.setPlayerProfiles(roster);assert.equal(c.playerAbilities(2).tackle,92);assert.equal(c.playerAbilities(21).speed,75);
});
for(const format of ['3v3','11v11'] as const)test(`${format} receives a real pass in offside position and awards an indirect free kick`,()=>{
  const c=new CampusMatch({format}),m=c.match,w=m.world;
  m.phase='playing';m.phaseTime=0;m.restart=null;m.lastRestart=null;w.restrictTouchTo=null;w.secondTouchBan=null;w.clearPossession();
  const team=w.players.filter(p=>p.team===0&&!p.isGK),passer=team[0],runner=team[team.length-1];
  const line=format==='11v11'?20:5,run=format==='11v11'?35:10;
  for(const p of w.players){if(p.team===1)p.place(p.isGK?line+15:line,p.id%2?3:-3,Math.PI);else p.place(-5,p.id%2?3:-3,0);}
  passer.place(0,0,0);runner.place(run,0,0);m.setHuman(passer.id);w.ball.reset(.35,0);w.controllerId=passer.id;
  let calls=0;m.events.on('offside',()=>calls++);
  w.applyKick(passer,{kind:'pass',power:.6,dir:{x:1,z:0},target:{x:run,z:0},receiver:runner.id,error:0},false);
  assert.ok(m.offsideCandidates.has(runner.id));
  w.ball.reset(runner.footX(.3),runner.footZ(.3));w.clearPossession();runner.noControl=0;
  for(let i=0;i<10&&calls===0;i++)c.step(emptyInput());
  assert.equal(calls,1);assert.equal(m.phase,'stoppage');
  for(let i=0;i<100&&m.phase!=='restart';i++)c.step(null);
  const restart=c.snapshot().restart;
  assert.equal(restart?.type,'freeKick');assert.equal(restart?.indirect,true);assert.equal(restart?.team,1);
});
test('white fallback and standard field produce actual renderable meshes',()=>{
  const player=createWhitePlayer(T);assert.ok(player.getObjectByName('leg-L'));assert.equal(player.userData.placeholder,true);
  const c=new CampusMatch({format:'11v11'});const field=createFullField(T,c.match.pitch,(x,z,y=0)=>new T.Vector3(x,y,z));
  assert.ok(field.children.length>80);
});
