/** Real slide contacts and restart play through the pinned engine, not synthetic referee calls. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {CampusMatch,emptyInput,SIM_DT} from '../src/match';
import {Anim} from '../vendor/open-clutch-xi/src/sim/player';
import {RULES} from '../vendor/open-clutch-xi/src/sim/rules';
import {decisionText,slidePresentation} from '../src/decisions';
function live(aiOnly=false){
  const c=new CampusMatch({seed:11,aiOnly}),m=c.match,w=m.world;
  m.phase='playing';m.phaseTime=0;m.restart=null;m.lastRestart=null;w.restrictTouchTo=null;w.secondTouchBan=null;w.clearPossession();
  for(const p of w.players)p.place(p.team===0?-10:10,p.id%2?3:-3,0);
  w.ball.reset(0,0);return c;
}
function stepUntil(c:CampusMatch,condition:()=>boolean,n=240){for(let i=0;i<n&&!condition();i++)c.step(null);assert.ok(condition());}
function arrangeFoul(c:CampusMatch,x=0,fast=false){
  const m=c.match,w=m.world,p=m.human!,victim=w.players.find(v=>v.team!==p.team)!;
  const previous=m.stats[p.team].fouls;
  m.phase='playing';m.phaseTime=0;m.restart=null;m.lastRestart=null;w.restrictTouchTo=null;w.secondTouchBan=null;w.clearPossession();
  p.place(x,0,0);victim.place(x+1.35,0,0);w.ball.reset(8,3);
  if(fast)p.vel.x=8;
  c.step(emptyInput(),undefined,false,true);
  stepUntil(c,()=>m.stats[p.team].fouls>previous,80);
  return {p,victim};
}
test('campus enables cards and offside and restores the upstream rules object',()=>{
  const original=RULES.arcade,c=new CampusMatch();
  assert.equal(c.match.rules.cards,true);assert.equal(c.match.rules.offside,true);
  assert.equal(RULES.arcade,original);assert.equal(original.cards,false);
  assert.equal(new CampusMatch({baseline:true}).match.rules.cards,false);
  assert.equal(new CampusMatch({training:true}).match.rules.cards,false);
});
test('C commits a slide with momentum and recovery; holding cannot restart it',()=>{
  const c=live(),p=c.match.human!;p.place(0,0,0);c.match.world.ball.reset(10,0);
  c.step(emptyInput(),undefined,false,true);
  assert.equal(p.anim,Anim.Slide);assert.ok(p.speed>4);assert.ok(c.recoveryRemaining(p.id)>1);
  for(let i=0;i<180;i++)c.step(emptyInput(),undefined,false,true);
  assert.equal(p.anim,Anim.Locomotion);assert.equal(c.recoveryRemaining(p.id),0);
});
test('slide to an exposed loose ball uses a real tackle and touch event',()=>{
  const c=live(),p=c.match.human!,w=c.match.world;p.place(0,0,0);w.ball.reset(.9,0);
  let contacts=0,won=0;w.events.on('ballTouch',e=>{if(e.playerId===p.id)contacts++;});w.events.on('tackle',e=>{if(e.tacklerId===p.id&&e.won)won++;});
  c.step(emptyInput(),undefined,false,true);for(let i=0;i<25;i++)c.step(null);
  assert.equal(won,1);assert.equal(contacts,1);assert.equal(c.match.stats[p.team].fouls,0);
});
test('rear slide taking the player instead of the ball gives a yellow and opposing free kick',()=>{
  const c=live(),{p}=arrangeFoul(c);assert.equal(c.match.cards.get(p.id)?.yellow,1);
  assert.equal(c.match.phase,'stoppage');stepUntil(c,()=>c.match.phase==='restart');
  assert.equal(c.match.restart?.type,'freeKick');assert.equal(c.match.restart?.team,1);
});
test('two actual reckless rear slides produce a red and remove the offender',()=>{
  const c=live(),{p}=arrangeFoul(c,0,true);
  assert.equal(c.match.cards.get(p.id)?.yellow,1);
  for(let i=0;i<150;i++)c.step(emptyInput());
  c.match.setHuman(p.id);arrangeFoul(c,0,true);
  assert.equal(c.match.cards.get(p.id)?.red,true);assert.equal(p.sentOff,true);assert.notEqual(c.match.humanId,p.id);
});
test('a foul in the defending penalty area gives a penalty',()=>{
  const c=live(),{p}=arrangeFoul(c,-16);stepUntil(c,()=>c.match.phase==='restart');
  assert.equal(c.match.restart?.type,'penalty');assert.equal(c.match.restart?.team,p.team===0?1:0);
});
for(const side of [-1,1])test(`defender last touch over ${side} end line awards corner and AI can take it`,()=>{
  const c=live(true),w=c.match.world,m=c.match,attacker=side===1?0:1;
  w.ball.reset(side*(w.pitch.length/2-.2),3,.11);w.ball.vel.x=side*12;
  w.lastTouchTeam=attacker===0?1:0;w.lastTouchId=w.players.find(p=>p.team===w.lastTouchTeam)!.id;
  stepUntil(c,()=>m.phase==='restart');assert.equal(m.restart?.type,'corner');assert.equal(m.restart?.team,attacker);
  stepUntil(c,()=>m.phase==='playing',1800);assert.ok(w.lastKick);
});
test('human can loft a corner using K-equivalent special input',()=>{
  const c=live(),m=c.match,w=m.world;
  w.ball.reset(w.pitch.length/2-.2,3,.11);w.ball.vel.x=12;w.lastTouchTeam=1;w.lastTouchId=3;
  stepUntil(c,()=>m.phase==='restart'&&m.phaseTime>.5);assert.equal(m.restart?.type,'corner');
  const f=emptyInput();c.step(f,{style:'LoftPass',held:.4});
  stepUntil(c,()=>m.phase==='playing');assert.equal(w.lastKick?.kind,'lob');
});
test('Chinese decisions distinguish corners, fouls and cards',()=>{
  const players=[{name:'P1',label:'由乃'}],teams=['Home','Away'];
  assert.equal(decisionText('Corner kick to Home',players,teams),'角球：白队');
  assert.equal(decisionText('Free kick to Away — foul by P1',players,teams),'由乃犯规，红队任意球');
  assert.equal(decisionText('Red card: P1, Home, is sent off',players,teams),'白队由乃：红牌罚下');
});
test('slide pose settles to upright instead of accumulating roll',()=>{
  assert.equal(slidePresentation(0,1.05,1).roll,0);assert.equal(slidePresentation(.2,1.05,1).roll,0);assert.ok(slidePresentation(.2,1.05,1).pitch<0);
  assert.equal(slidePresentation(1.05,1.05,1).roll,0);
});
