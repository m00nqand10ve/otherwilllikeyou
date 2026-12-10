/** Explicit, tunable football profiles; no ability is inferred from a model, appearance or team. */
import {MOVE} from '../vendor/open-clutch-xi/src/sim/config';
import {cadence} from '../vendor/open-clutch-xi/src/sim/gait';
import type {KickRequest,Player} from '../vendor/open-clutch-xi/src/sim/player';
export interface Abilities {speed:number;shot:number;passing:number;control:number;tackle:number;heading:number;}
export const NEUTRAL_ABILITIES:Readonly<Abilities>=Object.freeze({speed:75,shot:75,passing:75,control:75,tackle:75,heading:75});
/** 0–100 gameplay ratings. Initial tuning, not canonical story facts. */
export const CHARACTER_ABILITIES:Readonly<Record<string,Readonly<Abilities>>>=Object.freeze({
  kazutomi:Object.freeze({speed:75,shot:74,passing:76,control:78,tackle:73,heading:72}),
  akari:Object.freeze({speed:68,shot:64,passing:88,control:84,tackle:62,heading:63}),
  npc_athlete_a:Object.freeze({speed:88,shot:88,passing:66,control:72,tackle:70,heading:84}),
  npc_song_yao:Object.freeze({speed:70,shot:68,passing:92,control:90,tackle:66,heading:66}),
  npc_yuno:Object.freeze({speed:83,shot:74,passing:78,control:86,tackle:92,heading:76}),
  npc_casual_boy:Object.freeze({speed:74,shot:78,passing:70,control:68,tackle:78,heading:80}),
});
export const ABILITY_LABELS:Readonly<Record<keyof Abilities,string>>={speed:'速度',shot:'射门',passing:'传球',control:'控球',tackle:'抢断',heading:'争顶'};
export const ABILITY_STYLES:Readonly<Record<string,string>>={kazutomi:'均衡衔接',akari:'接应与精准短传',npc_athlete_a:'快速前插与射门',npc_song_yao:'控球与传球转移',npc_yuno:'灵活逼抢',npc_casual_boy:'对抗与争顶'};
export const speedFactor=(a:Readonly<Abilities>)=>1+(a.speed-75)*.008;
export const controlFactor=(a:Readonly<Abilities>)=>1+(a.control-75)*.009;
export const recoveryDuration=(a:Readonly<Abilities>)=>.55*(1-(a.tackle-75)*.006);
export const jumpVelocity=(a:Readonly<Abilities>)=>3.2*(1+(a.heading-75)*.006);

/** Modify a request once, before the upstream engine produces the real touch and RNG error. */
export function tuneKick(request:KickRequest,a:Readonly<Abilities>){
  if(request.kind==='shot'||request.kind==='clear'){
    request.power=Math.max(.05,Math.min(1,request.power*(1+(a.shot-75)*.008)));
    request.error=(request.error??.02)*Math.max(.5,1-(a.shot-75)*.016);
  }else if(request.kind==='header')request.error=(request.error??.02)*Math.max(.5,1-(a.heading-75)*.016);
  else if(['pass','through','lob'].includes(request.kind))request.error=(request.error??.02)*Math.max(.5,1-(a.passing-75)*.016);
}

/** Instance-local movement adaptation. Restore shared lab tuning synchronously, even on failure. */
export function installAbilityMovement(player:Player,get:()=>Readonly<Abilities>){
  const move=player.move.bind(player),tuned=new WeakSet<KickRequest>();
  player.move=(command,dt,hasBall)=>{
    const a=get();
    if(a===NEUTRAL_ABILITIES){move(command,dt,hasBall);return;}
    if(player.activeKick&&!tuned.has(player.activeKick)){tuneKick(player.activeKick,a);tuned.add(player.activeKick);}
    const s=speedFactor(a),agility=controlFactor(a),free=!player.locked;
    const accel=MOVE.accel,decel=MOVE.decel,slow=MOVE.turnRateSlow,fast=MOVE.turnRateFast;
    const run=player.runPhase,gait=player.gaitPhase;
    // Transform velocity to the upstream speed frame; timers/gravity still get the unchanged dt.
    if(free)player.vel.scale(1/s);
    MOVE.accel=accel*agility;MOVE.decel=decel*agility;
    MOVE.turnRateSlow=slow*agility;MOVE.turnRateFast=fast*agility;
    try{move(command,dt,hasBall);}finally{
      MOVE.accel=accel;MOVE.decel=decel;MOVE.turnRateSlow=slow;MOVE.turnRateFast=fast;
      if(free){
        const vx=player.vel.x,vz=player.vel.z;
        player.vel.scale(s);player.pos.x+=vx*dt*(s-1);player.pos.z+=vz*dt*(s-1);
        const speed=player.speed;
        player.runPhase=run+speed*dt;player.gaitPhase=gait+cadence(speed)*Math.PI*2*dt;
      }
    }
  };
}
