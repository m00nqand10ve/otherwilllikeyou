/** Profiles must change actual fixed-step play, not just the character selection text. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {CampusMatch,emptyInput} from '../src/match';
import {CHARACTER_ABILITIES,NEUTRAL_ABILITIES,recoveryDuration,jumpVelocity,tuneKick} from '../src/abilities';
import {MOVE} from '../vendor/open-clutch-xi/src/sim/config';
import {emptyCommand,type KickRequest} from '../vendor/open-clutch-xi/src/sim/player';
function live(id:string){
  const c=new CampusMatch({seed:41});c.setPlayerProfiles(c.match.world.players.map(()=>id));
  const m=c.match,w=m.world;m.phase='playing';m.restart=null;m.lastRestart=null;w.restrictTouchTo=null;w.secondTouchBan=null;w.clearPossession();
  for(const p of w.players)p.place(-13,(p.id%2?1:-1)*3,0);
  m.human!.place(0,0,0);w.ball.reset(-15,0);return c;
}
test('all six explicit profiles are bounded and have different tradeoffs',()=>{
  assert.equal(Object.keys(CHARACTER_ABILITIES).length,6);
  assert.equal(new Set(Object.values(CHARACTER_ABILITIES).map(a=>JSON.stringify(a))).size,6);
  for(const a of Object.values(CHARACTER_ABILITIES))for(const value of Object.values(a))assert.ok(value>=0&&value<=100);
  assert.ok(CHARACTER_ABILITIES.npc_athlete_a.speed>CHARACTER_ABILITIES.akari.speed);
  assert.ok(CHARACTER_ABILITIES.akari.passing>CHARACTER_ABILITIES.npc_athlete_a.passing);
});
test('A actually runs faster than Akari; shared tuning is restored after each step',()=>{
  const a=live('npc_athlete_a'),b=live('akari');const original={...MOVE};
  // Isolate locomotion from teammates' passes/tackles, which can legitimately stop a runner.
  const command=emptyCommand();command.move.set(1,0);command.sprint=true;
  for(let i=0;i<120;i++){
    a.match.human!.move(command,1/120,false);assert.deepEqual(MOVE,original);
    b.match.human!.move(command,1/120,false);assert.deepEqual(MOVE,original);
  }
  assert.ok(a.match.human!.pos.x>b.match.human!.pos.x+.5);
  assert.ok(a.match.human!.speed>b.match.human!.speed);
});
test('stronger passing reduces kick scatter and stronger shooting increases charged power',()=>{
  const p:KickRequest={kind:'pass',power:.6,dir:{x:1,z:0},error:.04},q=structuredClone(p);
  tuneKick(p,CHARACTER_ABILITIES.npc_song_yao);tuneKick(q,CHARACTER_ABILITIES.npc_athlete_a);assert.ok(p.error!<q.error!);
  const s:KickRequest={kind:'shot',power:.6,dir:{x:1,z:0},error:.04},t=structuredClone(s);
  tuneKick(s,CHARACTER_ABILITIES.npc_athlete_a);tuneKick(t,CHARACTER_ABILITIES.akari);assert.ok(s.power>t.power);assert.ok(s.error!<t.error!);
});
test('Yuno has shorter reach recovery and A has a stronger actual jump',()=>{
  const y=live('npc_yuno'),a=live('akari'),f=emptyInput();f.buttons.tackle.pressed=true;
  y.step(f);a.step(f);assert.ok(y.recoveryRemaining(y.match.humanId!)<a.recoveryRemaining(a.match.humanId!));
  const jumper=live('npc_athlete_a'),other=live('akari');jumper.step(emptyInput(),undefined,true);other.step(emptyInput(),undefined,true);
  assert.ok(jumper.match.human!.vy>other.match.human!.vy);assert.ok(jumper.match.human!.y>other.match.human!.y);
  assert.equal(recoveryDuration(NEUTRAL_ABILITIES),.55);assert.equal(jumpVelocity(NEUTRAL_ABILITIES),3.2);
});
test('abilities stay bound to ids across control switches and resets',()=>{
  const c=new CampusMatch({training:true}),ids=['kazutomi','akari','npc_athlete_a','npc_song_yao'];c.setPlayerProfiles(ids);
  c.match.setHuman(1);assert.equal(c.playerAbilities(1),CHARACTER_ABILITIES.akari);
  c.resetTrainingBall();assert.equal(c.playerAbilities(1),CHARACTER_ABILITIES.akari);
  assert.throws(()=>c.setPlayerProfiles(['not-a-character']),RangeError);
});
test('same character roster and input still produce deterministic positions',()=>{
  const a=live('npc_yuno'),b=live('npc_yuno'),f=emptyInput();f.move.x=.7;f.move.z=.3;
  for(let i=0;i<180;i++){a.step(f);b.step(f);}assert.deepEqual(a.snapshot(),b.snapshot());
});
