/** Pure TypeScript campus adapter; physics, AI and football decisions remain upstream. */
import { CHARACTER_ABILITIES, NEUTRAL_ABILITIES, installAbilityMovement, recoveryDuration, jumpVelocity, type Abilities } from './abilities';
import { clamp } from '../vendor/open-clutch-xi/src/core/math';
import { BALL, PLAYER, FORMATIONS, PITCHES } from '../vendor/open-clutch-xi/src/sim/config';
import type { Formation, PitchConfig } from '../vendor/open-clutch-xi/src/sim/config';
import { Match } from '../vendor/open-clutch-xi/src/sim/match';
import {RULES} from '../vendor/open-clutch-xi/src/sim/rules';
import { chargeToPower, passRequest, type InputFrame } from '../vendor/open-clutch-xi/src/sim/human';
import { Anim, type KickRequest, type Player } from '../vendor/open-clutch-xi/src/sim/player';

export { emptyInput, emptyButton, consumeEdges } from '../vendor/open-clutch-xi/src/sim/human';
export type { InputFrame, ButtonState, ActionName } from '../vendor/open-clutch-xi/src/sim/human';

/** Seconds per simulation step, independent of the UI's rendering frequency. */
export const SIM_DT = 1 / 120;

export type SpecialPass = 'LoftPass' | 'OutsidePass' | 'LongPass';
type Foot = 'L' | 'R';

/** Metres; secondary markings scale from upstream 3v3 along each pitch axis. */
export const CAMPUS_PITCH: Readonly<PitchConfig> = Object.freeze({
  length: 38.3,
  width: 10.76,
  goalWidth: 2.542,
  goalHeight: 1.288,
  goalDepth: 0.68,
  postRadius: 0.0385,
  centerCircleRadius: 2,
  penaltyAreaDepth: 9 * (38.3 / 50),
  penaltyAreaWidth: 18 * (10.76 / 32),
  goalAreaDepth: 3.2 * (38.3 / 50),
  goalAreaWidth: 9.5 * (10.76 / 32),
  penaltySpot: 7.5 * (38.3 / 50),
  cornerArcRadius: 0.8 * (10.76 / 32),
});

/** Campus duration is elapsed simulation seconds, including restarts and celebrations. */
export interface CampusMatchOptions {
  seed?: number;
  duration?: number;
  aiOnly?: boolean;
  /** Use original upstream 3v3 geometry and formations (including goalkeepers). */
  baseline?: boolean;
  /** Unlimited upstream practice mode: three outfield players attack one keeper. */
  training?: boolean;
  format?: '3v3'|'11v11';
}

/** One immutable, detached result, published once when either campus limit is reached. */
export interface CampusResult {
  score: [number, number];
  reason: 'completed';
}

/**
 * Fixed-step UI boundary. Subscribe to football events through `match.events`.
 * Campus completion belongs to this adapter: upstream phase/clock/events retain their
 * original meaning, and no private upstream methods or synthetic events are used.
 */
export class CampusMatch {
  readonly match: Match;
  readonly duration: number;
  readonly training: boolean;
  readonly baseline: boolean;
  readonly format:'3v3'|'11v11';
  private abilityProfiles:Readonly<Abilities>[]=[];
  private headerPoses = new Map<number, number>();
  private recoveries = new Map<number, { started: number; duration: number; anim: Anim }>();
  private tackleHeld = false;
  private headerHeld = false;
  private slideHeld = false;
  private aerialClaimed = false;
  private outsideFlight = false;
  private ticks = 0;
  private completed: CampusResult | null = null;
  private passStyles = new WeakMap<KickRequest, SpecialPass>();
  private passPoses = new Map<number,SpecialPass>();
  private tacklePoses = new Map<number,{foot:Foot; started:number; passive:boolean}>();

  constructor({ seed = 1234, duration = 180, aiOnly = false, baseline = false, training = false, format='3v3' }: CampusMatchOptions = {}) {
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError('duration must be a finite positive number of seconds');
    }
    this.duration = duration;
    this.training = training;
    this.baseline = baseline;
    this.format=training?'3v3':format;
    const options = {
      mode: training ? 'practice' as const : 'match' as const,
      format: this.format,
      difficulty: 'medium' as const,
      duration,
      seed,
      aiOnly: training ? false : aiOnly,
      replays: false,
    };
    if (baseline||this.format==='11v11') {
      this.match = new Match(options);
    } else {
      const pitch = PITCHES['3v3'];
      const formations = FORMATIONS['3v3'];
      const rules=RULES.arcade;
      // Match and its brains retain these references. Allocate fresh objects for every
      // instance, swap whole entries (never mutate original slots), and always restore.
      const formation: Formation = {
        name: 'campus-1-1-1',
        slots: [
          { role: 'DEF', fx: -0.45, fz: -0.15 },
          { role: 'MID', fx: -0.15, fz: 0.35 },
          { role: 'FWD', fx: 0.1, fz: -0.2 },
        ],
      };
      try {
        PITCHES['3v3'] = { ...CAMPUS_PITCH };
        FORMATIONS['3v3'] = [formation];
        // Campus matches opt into offside and cards; unlimited training remains exempt.
        RULES.arcade={...rules,offside:!training,cards:!training,advantage:false,restartDistance:3};
        this.match = new Match(options);
      } finally {
        PITCHES['3v3'] = pitch;
        FORMATIONS['3v3'] = formations;
        RULES.arcade=rules;
      }
    }
    if (training) {
      for (const player of this.match.world.players) {
        if (!player.isGK) player.place(player.pos.x, (player.index - 1) * 2.4, 0);
      }
      this.resetTrainingBall();
    }
    if (baseline) return;
    for(const player of this.match.world.players)installAbilityMovement(player,()=>this.playerAbilities(player.id));
    // markTouch runs after applyKick has installed velocity/spin, before its kick
    // event is forwarded to Match. Change the real contact, never apply a second kick.
    this.match.world.events.on('ballTouch', ({playerId}) => {
      const w = this.match.world, p = w.players[playerId], kick = p.activeKick;
      this.outsideFlight = false;
      if (kick && this.passStyles.get(kick) === 'OutsidePass' && kick.kind === 'pass') {
        w.ball.pos.y = BALL.radius;
        w.ball.vel.y = 0;
        w.ball.spin.set(w.ball.vel.z / BALL.radius, p.kickFoot * .91 * 18, -w.ball.vel.x / BALL.radius);
        w.ball.grounded = true;
        this.outsideFlight = true;
      }
      if (kick?.kind === 'header') {
        this.aerialClaimed = true;
        // processKick visits players sequentially. Cancel contenders synchronously,
        // before the next one can contact the very same ball in this world step.
        for (const other of w.players) {
          if (other.id === playerId) continue;
          if (other.activeKick?.kind === 'header') other.activeKick = null;
          if (other.pendingKick?.kind === 'header') other.pendingKick = null;
        }
      } else this.aerialClaimed = false;
    });
    this.match.world.events.on('control',({playerId})=>{
      const a=this.playerAbilities(playerId);
      if(a===NEUTRAL_ABILITIES)return;
      // First-touch settling stays in the simulation; better control leaves less residual ball speed.
      this.match.world.ball.vel.scale(clamp(1-(a.control-75)*.004,.9,1.08));
    });
    this.match.events.on('tackle', ({tacklerId,slide,won})=>{
      const player=this.match.world.players[tacklerId];
      // Opportunistic steals can happen without the engine entering a tackle animation.
      if (won && !slide && player && player.anim!==Anim.Tackle) {
        this.tacklePoses.set(tacklerId,{foot:this.ballSide(player),started:this.match.world.time,passive:true});
      }
    });
  }

  /** Bind gameplay profiles to player ids once the host finishes its roster selection. */
  setPlayerProfiles(roster:readonly string[]):void {
    if(this.baseline)return;
    if(roster.length!==this.match.world.players.length||roster.some(id=>!CHARACTER_ABILITIES[id]&&!/^placeholder-\d+$/.test(id)))throw new RangeError('Unknown or incomplete ability roster');
    this.abilityProfiles=roster.map(id=>CHARACTER_ABILITIES[id]??NEUTRAL_ABILITIES);
  }
  playerAbilities(id:number):Readonly<Abilities>{return this.abilityProfiles[id]??NEUTRAL_ABILITIES;}

  /** Training-only recall: cancel old kicks and return a playable ball without moving players. */
  resetTrainingBall(): void {
    if (!this.training) return;
    const m = this.match, w = m.world;
    for (const player of w.players) {
      player.pendingKick = null; player.activeKick = null; player.pendingKickTtl = 0;
      player.noControl = 0; player.y = 0; player.vy = 0;
      player.setAnim(Anim.Locomotion, 0);
    }
    this.passPoses.clear(); this.tacklePoses.clear();
    this.headerPoses.clear(); this.recoveries.clear();
    this.tackleHeld = false; this.headerHeld = false; this.slideHeld=false;
    this.aerialClaimed = false; this.outsideFlight = false;
    m.practiceReset();
    w.secondTouchBan = null; m.lastRestart = null; m.restart = null;
    w.ball.pos.x = clamp(w.ball.pos.x, -w.pitch.length/2+.3, w.pitch.length/2-.3);
    w.ball.pos.z = clamp(w.ball.pos.z, -w.pitch.width/2+.3, w.pitch.width/2-.3);
    w.controllerId = m.humanId; w.possessionTeam = 0;
  }

  private ballSide(player:Player):Foot {
    const ball=this.match.world.ball.pos;
    const side=(ball.x-player.pos.x)*Math.sin(player.facing)-(ball.z-player.pos.z)*Math.cos(player.facing);
    return Math.abs(side)>.08 ? side>0?'L':'R' : player.id%5===0?'L':'R';
  }

  private queueSpecialPass(style:SpecialPass, input:InputFrame, held:number):void {
    const {match}=this, {world,human}=match;
    if (match.phase!=='playing' || !human || world.controllerId!==human.id ||
        human.locked || human.activeKick || human.pendingKick) return;
    const power=chargeToPower(held,.22);
    const strength=Math.hypot(input.move.x,input.move.z);
    const x=strength>.2?input.move.x/strength:Math.cos(human.facing);
    const z=strength>.2?input.move.z/strength:Math.sin(human.facing);
    const request=passRequest(world,human,style==='OutsidePass'?'pass':'lob',power,x,z,strength<=.2);
    const ball=world.ball.pos;
    const distance=style==='LoftPass'?6+power*6:style==='OutsidePass'?8+power*9:16+power*13;
    const toX=request.target!.x-ball.x,toZ=request.target!.z-ball.z;
    const toLength=Math.hypot(toX,toZ);
    const reach=style==='LongPass'?distance:Math.min(distance,toLength);
    const aimX=toLength>.2 ? toX/toLength : x;
    const aimZ=toLength>.2 ? toZ/toLength : z;
    request.target={
      x:clamp(ball.x+aimX*reach,-world.pitch.length/2+.25,world.pitch.length/2-.25),
      z:clamp(ball.z+aimZ*reach,-world.pitch.width/2+.25,world.pitch.width/2-.25),
    };
    request.dir={x:request.target.x-ball.x,z:request.target.z-ball.z};
    if (Math.hypot(request.dir.x,request.dir.z)<.5) return;
    if (Math.hypot(request.dir.x-toX,request.dir.z-toZ)>2.5) request.receiver=undefined;
    if (style==='LongPass') request.kind='clear';
    this.passStyles.set(request,style);
    human.pendingKick=request;
    human.pendingKickTtl=.22;
  }

  /** Presentation data for an active special-pass pose and a visible standing reach. */
  passPose(id:number) {return this.passPoses.get(id);}
  tacklePose(id:number) {
    const pose=this.tacklePoses.get(id);
    if (!pose) return;
    return {foot:pose.foot,passive:pose.passive,elapsed:this.match.world.time-pose.started};
  }

  /** Seconds since an intentional jump began; driven only by simulation time. */
  headerPose(id:number): {elapsed:number} | undefined {
    const started = this.headerPoses.get(id);
    return started === undefined ? undefined : {elapsed:this.match.world.time-started};
  }

  /** Seconds of committed action/recovery left (paused when step is not called). */
  recoveryRemaining(id:number):number {
    const recovery = this.recoveries.get(id);
    return recovery ? Math.max(0,recovery.duration-(this.match.world.time-recovery.started)) : 0;
  }

  private canCommit(p:Player):boolean {
    const w = this.match.world;
    return !p.sentOff && p.y <= .01 && !p.locked && !p.activeKick && !p.pendingKick &&
      p.noControl <= 0 && this.recoveryRemaining(p.id) === 0 &&
      w.ball.heldBy === null && w.restrictTouchTo === null && w.secondTouchBan !== p.id;
  }

  private startReach(p:Player):void {
    const started = this.match.world.time;
    const duration=recoveryDuration(this.playerAbilities(p.id));
    p.setAnim(Anim.Tackle,duration);
    p.tackleHit = false;
    p.vel.scale(.25);
    p.noControl = duration;
    this.recoveries.set(p.id,{started,duration,anim:Anim.Tackle});
    this.tacklePoses.set(p.id,{foot:this.ballSide(p),started,passive:false});
  }

  /** Commit a real sliding tackle, retaining engine contact/foul windows and a longer recovery. */
  private startSlide(p:Player):void {
    const started=this.match.world.time,duration=1.05;
    const speed=Math.min(12,Math.max(5.5,p.speed*1.35+1.2));
    p.setAnim(Anim.Slide,duration);p.tackleHit=false;
    p.vel.set(Math.cos(p.facing)*speed,Math.sin(p.facing)*speed);p.noControl=duration;
    this.recoveries.set(p.id,{started,duration,anim:Anim.Slide});
    this.tacklePoses.set(p.id,{foot:this.ballSide(p),started,passive:false});
  }

  private startHeader(p:Player,input:InputFrame|null):void {
    const w = this.match.world, b = w.ball;
    const d = Math.hypot(b.pos.x-p.footX(.3),b.pos.z-p.footZ(.3));
    const near = !this.aerialClaimed && b.pos.y >= 1.1 && b.pos.y <= 2.9 && d < PLAYER.reach;
    const mag = input ? Math.hypot(input.move.x,input.move.z) : 0;
    const dir = mag > .2 && input ? {x:input.move.x/mag,z:input.move.z/mag} :
      input ? {x:Math.cos(p.facing),z:Math.sin(p.facing)} : {x:w.attackDir(p.team),z:0};
    p.setAnim(Anim.Header,.65);
    p.vy = jumpVelocity(this.playerAbilities(p.id)); // Player.move owns jump gravity and landing, not the renderer.
    p.vel.scale(.35);
    if (near) {
      p.activeKick = {kind:'header',power:.65,dir,height:.6,error:0};
      // Earlier/closer challengers reach contact first; ids are only a tie-break.
      p.kickContactAt = .08 + d*.06;
      p.kickDone = false;
    }
    this.headerPoses.set(p.id,w.time);
    this.recoveries.set(p.id,{started:w.time,duration:.65,anim:Anim.Header});
  }

  private maintainRecoveries():void {
    const w = this.match.world;
    for (const [id,recovery] of this.recoveries) {
      const remaining = this.recoveryRemaining(id), p = w.players[id];
      if (remaining <= 1e-9) {
        this.recoveries.delete(id); this.headerPoses.delete(id);
        continue;
      }
      // A successful upstream tackle can shorten its own lock. Campus commitment
      // still lasts through recovery; noControl prevents late automatic trapping.
      if (p.anim === recovery.anim) p.lockTime = Math.max(p.lockTime,recovery.duration);
      p.noControl = Math.max(p.noControl,remaining+SIM_DT);
    }
  }

  private prepareDuels(input:InputFrame|null,header:boolean,slide:boolean):void {
    const m = this.match, w = m.world, h = m.human;
    const reach = !!input?.buttons.tackle.pressed && !this.tackleHeld;
    const jump = header && !this.headerHeld;
    const sliding=slide&&!this.slideHeld;this.slideHeld=slide;
    this.tackleHeld = !!(input?.buttons.tackle.down || input?.buttons.tackle.pressed);
    this.headerHeld = header;
    this.maintainRecoveries();
    if (m.phase !== 'playing') return;
    if (w.ball.pos.y <= 1.1) this.aerialClaimed = false;
    if (h && this.canCommit(h)) {
      if (sliding) this.startSlide(h);
      else if (reach) this.startReach(h);
      else if (jump) this.startHeader(h,input);
    }
    for (const p of w.players) {
      if (this.aerialClaimed && w.ball.pos.y > 1.1) {
        // Suppress fresh upstream AI headers until this aerial ball ends.
        p.noControl = Math.max(p.noControl,2*SIM_DT);
        if (p.activeKick?.kind === 'header') p.activeKick = null;
        if (p.pendingKick?.kind === 'header') p.pendingKick = null;
      } else if (p.id !== m.humanId && !p.isGK && this.canCommit(p) &&
          w.ball.pos.y >= 1.1 && w.ball.pos.y <= 2.9 &&
          Math.hypot(w.ball.pos.x-p.footX(.3),w.ball.pos.z-p.footZ(.3)) < PLAYER.reach) {
        this.startHeader(p,null);
      }
    }
    if (this.outsideFlight && w.ball.grounded) {
      // Upstream applies Magnus only in flight. Extend the same sidespin force
      // to the rolling outside-foot pass; upstream retains drag and spin decay.
      const angle = -BALL.magnus*w.ball.spin.y*SIM_DT;
      const {x,z} = w.ball.vel;
      w.ball.vel.x = x*Math.cos(angle)-z*Math.sin(angle);
      w.ball.vel.z = x*Math.sin(angle)+z*Math.cos(angle);
    }
  }

  /** Whether further step calls are no-ops. */
  get finished(): boolean {
    return this.completed !== null;
  }

  /** Stable reference, or null until completion. Its score never aliases upstream score. */
  get result(): CampusResult | null {
    return this.completed;
  }

  /** Advance exactly one 120Hz tick. Caller uses consumeEdges after consuming an input. */
  step(input: InputFrame | null, special?:{style:SpecialPass;held:number}, header:boolean=false,slide:boolean=false): void {
    if (this.finished) return;
    if (!this.baseline) {
      this.prepareDuels(input,header,slide);
      if (input&&special) this.queueSpecialPass(special.style,input,special.held);
    }
    // Campus E was consumed above. Do not let a held/stale edge later restart
    // the upstream tackle (or turn it into a sprinting slide) after recovery.
    let engineInput = !this.baseline && this.match.phase === 'playing' && input?.buttons.tackle.pressed ?
      {...input,buttons:{...input.buttons,tackle:{...input.buttons.tackle,pressed:false}}} : input;
    if(!this.baseline&&input&&special&&['kickoff','restart'].includes(this.match.phase)){
      const action=special.style==='OutsidePass'?'pass':'lob';
      engineInput={...engineInput!,buttons:{...input.buttons,[action]:{down:false,pressed:true,released:true,held:special.held}}};
    }
    this.match.step(SIM_DT, engineInput);
    if (!this.baseline) this.maintainRecoveries();
    for (const player of this.match.world.players) {
      if (this.baseline) break;
      const kick=player.activeKick;
      if (kick) {
        const style=this.passStyles.get(kick) ??
          (kick.kind==='lob'?'LoftPass':kick.kind==='clear'?'LongPass':undefined);
        if (style) this.passPoses.set(player.id,style);
        else this.passPoses.delete(player.id);
      } else if (player.anim!==Anim.Kick && player.anim!==Anim.Pass) this.passPoses.delete(player.id);
      const pose=this.tacklePoses.get(player.id);
      if (player.anim===Anim.Tackle || player.anim===Anim.Slide) {
        if (!pose || pose.passive || this.match.world.time-pose.started>player.animTime+.020)
          this.tacklePoses.set(player.id,{foot:this.ballSide(player),started:this.match.world.time-player.animTime,passive:false});
      } else if (pose && (!pose.passive || this.match.world.time-pose.started>.36)) this.tacklePoses.delete(player.id);
    }
    this.ticks++;
    if (!this.training && (
      this.ticks * SIM_DT >= this.duration ||
      (this.format==='3v3'&&this.match.score.some((goals) => goals >= 3)) ||
      this.match.phase === 'fullTime'
    )) {
      const score: [number, number] = [this.match.score[0], this.match.score[1]];
      Object.freeze(score);
      this.completed = Object.freeze({ score, reason: 'completed' });
    }
  }

  /** Detached render data: x is length, y is height, z is width; times are seconds. */
  snapshot() {
    const m = this.match;
    const w = m.world;
    return {
      ball: { x: w.ball.pos.x, y: w.ball.pos.y, z: w.ball.pos.z },
      players: w.players.map((p) => ({
        id: p.id,
        team: p.team,
        x: p.pos.x,
        y: p.y,
        z: p.pos.z,
        facing: p.facing,
        anim: p.anim,
        animTime: p.animTime,
        lockTime: p.lockTime,
        gaitPhase: p.gaitPhase,
        speed: p.speed,
        kickFoot: p.kickFoot,
        touchFoot: p.touchFoot,
        touchAge: Math.max(0, w.time - p.touchTime),
      })),
      controller: w.controllerId,
      humanId: m.humanId,
      phase: m.phase,
      remaining: this.finished ? 0 : Math.max(0, this.duration - this.ticks * SIM_DT),
      score: [m.score[0], m.score[1]] as [number, number],
      restartStage: m.restartStage,
      restart: m.restart ? { ...m.restart } : null,
    };
  }
}

/** UI snapshot type, inferred from the adapter's detached data. */
export type CampusSnapshot = ReturnType<CampusMatch['snapshot']>;
