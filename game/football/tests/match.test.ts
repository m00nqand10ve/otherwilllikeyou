/** Adapter scenarios run the actual pinned simulation, without browser or upstream scripts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CampusMatch, CAMPUS_PITCH, SIM_DT, emptyInput, consumeEdges } from '../src/match';
import type { InputFrame, SpecialPass } from '../src/match';
import { Match } from '../vendor/open-clutch-xi/src/sim/match';
import type { MatchEvents } from '../vendor/open-clutch-xi/src/sim/match';
import { BALL, FORMATIONS, PITCHES } from '../vendor/open-clutch-xi/src/sim/config';
import type { TeamId } from '../vendor/open-clutch-xi/src/sim/config';
import { Anim } from '../vendor/open-clutch-xi/src/sim/player';

function runUntil(c: CampusMatch, seconds: number, stop: () => boolean): void {
  for (let i = 0; i < Math.ceil(seconds / SIM_DT) && !stop(); i++) c.step(null);
  assert.ok(stop(), `condition not reached within ${seconds}s (phase=${c.match.phase})`);
}

/** A real moving ball in open play; only the initial conditions are arranged. */
function liveBall(c: CampusMatch, x: number, y: number, z: number, vx: number, vy: number, vz: number, lastTeam: TeamId): void {
  const m = c.match;
  const w = m.world;
  m.phase = 'playing';
  m.phaseTime = 0;
  m.restart = null;
  m.lastRestart = null;
  w.restrictTouchTo = null;
  w.secondTouchBan = null;
  w.clearPossession();
  w.ball.reset(x, z, y);
  w.ball.vel.set(vx, vy, vz);
  w.lastTouchTeam = lastTeam;
  w.lastTouchId = w.players.find((p) => p.team === lastTeam && !p.isGK)!.id;
  for (const p of w.players) p.place(0, (p.id % 2 ? 1 : -1) * (w.pitch.width / 2 - 1), 0);
}

function shootGoal(c: CampusMatch, team: TeamId): void {
  const dir = c.match.world.attackDir(team);
  liveBall(c, dir * (c.match.pitch.length / 2 - 0.5), 0.35, 0, dir * 15, 0, 0, team);
  const previous = c.match.score[team];
  runUntil(c, 1, () => c.match.score[team] === previous + 1);
}

test('special passes strike once with the engine and produce distinct trajectories', () => {
  const traces=new Map<SpecialPass,{lift:number;spin:number;speed:number}>();
  for(const style of ['LoftPass','OutsidePass','LongPass'] as const){
    const c=new CampusMatch({seed:9});
    const m=c.match,w=m.world,p=m.human!;
    liveBall(c,.35, BALL.radius,0,0,0,0,p.team);
    for(const other of w.players)other.place(other.team===p.team?11:-10,other.id%2?2:-2,0);
    p.place(0,0,0);
    w.controllerId=p.id;
    const trace: {lift:number;spin:number;speed:number}[]=[];
    m.events.on('kick',e=>{
      if(e.playerId===p.id)trace.push({lift:w.ball.vel.y,spin:w.ball.spin.y,speed:Math.abs(w.ball.vel.x)});
    });
    const input=emptyInput();input.move.x=1;
    c.step(input,{style,held:.65});
    assert.equal(c.passPose(p.id),style);
    runUntil(c,.6,()=>trace.length>0);
    assert.equal(c.passPose(p.id),style);
    for(let i=0;i<22;i++)c.step(null);
    assert.equal(trace.length,1);
    traces.set(style,trace[0]);
  }
  assert.ok(traces.get('LoftPass')!.lift>1);
  assert.ok(Math.abs(traces.get('OutsidePass')!.spin)>5);
  assert.ok(traces.get('LongPass')!.speed>traces.get('LoftPass')!.speed);
});

test('a standing challenge exposes a stable reach foot for the renderer', () => {
  const c=new CampusMatch({seed:11});
  const m=c.match,w=m.world,p=m.human!;
  liveBall(c,.70,BALL.radius,.24,0,0,0,p.team===0?1:0);
  const defender=w.players.find(other=>other.team!==p.team)!;
  p.place(0,0,0);
  defender.place(.9,.24,Math.PI);
  w.controllerId=defender.id;
  const frame=emptyInput();
  frame.defendScheme='direct';
  frame.buttons.tackle.pressed=true;
  c.step(frame);
  assert.equal(p.anim,Anim.Tackle);
  assert.equal(c.tacklePose(p.id)?.passive,false);
  const foot=c.tacklePose(p.id)?.foot;
  assert.ok(foot==='R'||foot==='L');
  c.step(null);
  assert.equal(c.tacklePose(p.id)?.foot,foot);
});

/** Copy payloads now: later simulation mutations must not rewrite the recorded history. */
function recordEvents(m: Match): unknown[] {
  const events: unknown[] = [];
  function watch<K extends keyof MatchEvents>(name: K): void {
    m.events.on(name, (payload) => events.push([name, structuredClone(payload)]));
  }
  watch('kick'); watch('touch'); watch('control'); watch('bounce'); watch('post');
  watch('net'); watch('deflect'); watch('tackle'); watch('foul'); watch('save');
  watch('skill'); watch('goal'); watch('whistle'); watch('phase'); watch('banner');
  watch('cut'); watch('humanKick'); watch('switched'); watch('fullTime');
  watch('nearMiss'); watch('penalty'); watch('card'); watch('offside');
  watch('advantage'); watch('decision');
  return events;
}

/** Reproducible human input, including press/release edges and a kickoff pass. */
function scriptedInput(tick: number): InputFrame {
  const f = emptyInput();
  f.move.x = Math.cos(tick / 100);
  f.move.z = Math.sin(tick / 100);
  f.sprint = tick % 240 < 120;
  f.passOnPress = true;
  f.shotOnPress = true;
  f.buttons.pass.pressed = tick % 120 === 60;
  f.buttons.shoot.pressed = tick % 240 === 120;
  f.buttons.switch.pressed = tick % 360 === 180;
  return f;
}

function state(m: Match) {
  return {
    phase: m.phase, clock: m.clock, score: [...m.score],
    lastTouch: [m.world.lastTouchId, m.world.lastTouchTeam],
    ball: { ...m.world.ball.pos },
    players: m.world.players.map((p) => ({ id: p.id, pos: { ...p.pos }, facing: p.facing, anim: p.anim })),
  };
}

test('input helpers allocate independently and consume only edges', () => {
  const a = emptyInput();
  const b = emptyInput();
  a.buttons.shoot = { down: true, pressed: true, released: true, held: 0.4 };
  a.move.x = 1;
  consumeEdges(a);
  assert.deepEqual(a.buttons.shoot, { down: true, pressed: false, released: false, held: 0.4 });
  assert.equal(a.move.x, 1);
  assert.equal(b.move.x, 0);
  assert.equal(b.buttons.shoot.down, false);
});

test('campus geometry, three outfield players per side, and global restoration', () => {
  const originalPitch = PITCHES['3v3'];
  const originalFormations = FORMATIONS['3v3'];
  const originalData = structuredClone(originalFormations);
  const baselineBefore = new CampusMatch({ baseline: true });
  const campus = new CampusMatch();
  const otherCampus = new CampusMatch();
  const baselineAfter = new CampusMatch({ baseline: true });
  assert.deepEqual(campus.match.pitch, CAMPUS_PITCH);
  assert.equal(CAMPUS_PITCH.length, 38.3);
  assert.equal(CAMPUS_PITCH.width, 10.76);
  assert.equal(CAMPUS_PITCH.goalWidth, 2.542);
  assert.equal(CAMPUS_PITCH.goalHeight, 1.288);
  assert.equal(CAMPUS_PITCH.goalDepth, 0.68);
  assert.equal(CAMPUS_PITCH.postRadius, 0.0385);
  assert.equal(CAMPUS_PITCH.centerCircleRadius, 2);
  assert.ok(CAMPUS_PITCH.penaltyAreaWidth < CAMPUS_PITCH.width);
  assert.ok(CAMPUS_PITCH.goalAreaWidth < CAMPUS_PITCH.penaltyAreaWidth);
  for (const team of [0, 1] as const) {
    const players = campus.match.world.teamPlayers(team);
    assert.deepEqual(players.map((p) => p.role), ['DEF', 'MID', 'FWD']);
    assert.ok(players.every((p) => !p.isGK));
    assert.equal(baselineBefore.match.world.teamPlayers(team).filter((p) => p.isGK).length, 1);
    assert.equal(baselineAfter.match.world.teamPlayers(team).filter((p) => p.isGK).length, 1);
  }
  assert.strictEqual(PITCHES['3v3'], originalPitch);
  assert.strictEqual(FORMATIONS['3v3'], originalFormations);
  assert.deepEqual(originalFormations, originalData);
  assert.notStrictEqual(campus.match.brains[0].formation, originalFormations[1]);
  assert.notStrictEqual(campus.match.brains[0].formation, otherCampus.match.brains[0].formation);
  assert.notStrictEqual(campus.match.pitch, otherCampus.match.pitch);
  assert.deepEqual(baselineBefore.match.pitch, baselineAfter.match.pitch);
  assert.deepEqual(baselineBefore.match.brains[0].formation, originalFormations[1]);
});

test('same seed and human input reproduce score, event history, and last touch', () => {
  const a = new CampusMatch({ seed: 71 });
  const b = new CampusMatch({ seed: 71 });
  const ae = recordEvents(a.match);
  const be = recordEvents(b.match);
  for (let i = 0; i < 120 * 25; i++) {
    a.step(scriptedInput(i));
    b.step(scriptedInput(i));
  }
  assert.deepEqual(state(a.match), state(b.match));
  assert.deepEqual(ae, be);
  assert.ok(ae.length > 0);
  assert.notEqual(a.match.world.lastTouchId, null);
  assert.deepEqual(a.result, b.result);
});

for (const fps of [30, 60]) {
  test(`${fps}fps rendering batches preserve 120Hz original 3v3 baseline`, () => {
    const campus = new CampusMatch({ seed: 24, baseline: true, aiOnly: true });
    const upstream = new Match({ mode: 'match', format: '3v3', difficulty: 'medium', duration: 180, seed: 24, aiOnly: true, replays: false });
    const actualEvents = recordEvents(campus.match);
    const expectedEvents = recordEvents(upstream);
    const ticksPerFrame = 120 / fps;
    for (let frame = 0; frame < fps * 8; frame++) {
      for (let substep = 0; substep < ticksPerFrame; substep++) campus.step(null);
    }
    for (let tick = 0; tick < 120 * 8; tick++) upstream.step(SIM_DT, null);
    assert.equal(campus.finished, false);
    assert.deepEqual(state(campus.match), state(upstream));
    assert.deepEqual(actualEvents, expectedEvents);
    assert.equal(campus.snapshot().remaining, 172);
  });
}

for (const team of [0, 1] as const) {
  test(`team ${team} scores through its attacking goal and conceding side kicks off`, () => {
    const c = new CampusMatch({ seed: 8, aiOnly: true });
    const goals: unknown[] = [];
    c.match.events.on('goal', (event) => goals.push(structuredClone(event)));
    shootGoal(c, team);
    assert.deepEqual(c.match.score, team === 0 ? [1, 0] : [0, 1]);
    assert.equal(goals.length, 1);
    assert.equal(c.match.phase, 'goal');
    runUntil(c, 4, () => c.match.phase === 'kickoff');
    assert.equal(c.match.restart?.type, 'kickoff');
    assert.equal(c.match.restart?.team, 1 - team);
  });
}

test('a ball crossing above the crossbar does not score', () => {
  const c = new CampusMatch();
  liveBall(c, c.match.pitch.length / 2 - 0.5, CAMPUS_PITCH.goalHeight + 0.8, 0, 15, 1, 0, 0);
  runUntil(c, 1, () => c.match.phase === 'stoppage');
  assert.deepEqual(c.match.score, [0, 0]);
  runUntil(c, 2, () => c.match.phase === 'restart');
  assert.equal(c.match.restart?.type, 'goalKick');
  assert.equal(c.match.restart?.team, 1);
});

test('touchline exit gives the other team a staged throw-in with a held ball', () => {
  const c = new CampusMatch();
  liveBall(c, 5, BALL.radius, CAMPUS_PITCH.width / 2 - 0.5, 0, 0, 8, 1);
  runUntil(c, 1, () => c.match.phase === 'stoppage');
  assert.equal(c.match.restartStage, 'outOfPlay');
  runUntil(c, 2, () => c.match.phase === 'restart');
  assert.equal(c.match.restart?.type, 'throwIn');
  assert.equal(c.match.restart?.team, 0);
  assert.equal(c.match.restartStage, 'positioning');
  assert.equal(c.match.world.ball.heldBy, c.match.restart?.takerId);
  assert.equal(c.match.world.restrictTouchTo, c.match.restart?.takerId);
  runUntil(c, 2, () => c.match.restartStage === 'ready');
});

for (const end of [-1, 1] as const) {
  for (const corner of [true, false]) {
    test(`${end > 0 ? '+x' : '-x'} end: ${corner ? 'defender touch gives corner' : 'attacker touch gives outfield goal kick'}`, () => {
      const c = new CampusMatch();
      const attacker: TeamId = end === 1 ? 0 : 1;
      const defender: TeamId = attacker === 0 ? 1 : 0;
      liveBall(c, end * (CAMPUS_PITCH.length / 2 - 0.5), BALL.radius, CAMPUS_PITCH.goalWidth, end * 10, 0, 0, corner ? defender : attacker);
      runUntil(c, 2, () => c.match.phase === 'restart');
      assert.equal(c.match.restart?.type, corner ? 'corner' : 'goalKick');
      assert.equal(c.match.restart?.team, corner ? attacker : defender);
      const taker = c.match.world.players[c.match.restart!.takerId];
      assert.equal(taker.isGK, false);
      assert.equal(taker.team, corner ? attacker : defender);
      assert.equal(c.match.world.restrictTouchTo, taker.id);
      assert.deepEqual(c.match.score, [0, 0]);
      if (corner) assert.equal(c.match.stats[attacker].corners, 1);
      // Exercise the actual no-GK restart, not just its initial assignment.
      runUntil(c, 12, () => c.match.phase === 'playing');
      assert.equal(c.match.world.restrictTouchTo, null);
    });
  }
}

test('180 seconds completes exactly at tick 21600, even while upstream clock is paused', () => {
  const c = new CampusMatch();
  // Upstream explicitly pauses in replay. This isolates the adapter timer from goals
  // and the upstream phase-dependent match clock; it is not an AI match claim.
  c.match.phase = 'replay';
  for (let i = 0; i < 21600 - 1; i++) c.step(null);
  assert.equal(c.finished, false);
  assert.equal(c.result, null);
  assert.ok(Math.abs(c.snapshot().remaining - SIM_DT) < 1e-10);
  c.step(null);
  assert.equal(c.finished, true);
  assert.deepEqual(c.result, { score: [0, 0], reason: 'completed' });
  assert.equal(c.snapshot().remaining, 0);
  assert.equal(c.match.clock, 0);
  const result = c.result;
  const snapshot = c.snapshot();
  for (let i = 0; i < 200; i++) c.step(emptyInput());
  assert.strictEqual(c.result, result);
  assert.deepEqual(c.snapshot(), snapshot);
});

test('custom duration counts fixed steps during normal kickoff', () => {
  const c = new CampusMatch({ duration: 1 });
  for (let i = 0; i < 119; i++) c.step(emptyInput());
  assert.equal(c.finished, false);
  c.step(emptyInput());
  assert.equal(c.finished, true);
  assert.deepEqual(c.result, { score: [0, 0], reason: 'completed' });
});

for (const team of [0, 1] as const) {
  test(`first to three: team ${team} completes once, freezing subsequent steps`, () => {
    const c = new CampusMatch({ seed: 9 });
    let goals = 0;
    c.match.events.on('goal', () => goals++);
    for (let i = 1; i <= 3; i++) {
      shootGoal(c, team);
      assert.equal(c.match.score[team], i);
      assert.equal(c.finished, i === 3);
      if (i < 3) assert.equal(c.result, null);
    }
    const expected = team === 0 ? [3, 0] : [0, 3];
    assert.deepEqual(c.result, { score: expected, reason: 'completed' });
    assert.equal(goals, 3);
    const result = c.result;
    const before = c.snapshot();
    for (let i = 0; i < 300; i++) c.step(null);
    assert.strictEqual(c.result, result);
    assert.deepEqual(c.snapshot(), before);
    assert.equal(goals, 3);
    assert.notStrictEqual(c.result!.score, c.match.score);
    assert.ok(Object.isFrozen(c.result));
    assert.ok(Object.isFrozen(c.result!.score));
  });
}

test('snapshot contains detached UI data and real upstream animation values', () => {
  const c = new CampusMatch();
  c.step(emptyInput());
  const s = c.snapshot();
  const m = c.match;
  const p = m.world.players[0];
  assert.deepEqual(s.ball, { x: m.world.ball.pos.x, y: m.world.ball.pos.y, z: m.world.ball.pos.z });
  assert.deepEqual(s.players[0], {
    id: p.id, team: p.team, x: p.pos.x, y: p.y, z: p.pos.z,
    facing: p.facing, anim: p.anim, animTime: p.animTime, lockTime: p.lockTime,
    gaitPhase: p.gaitPhase, speed: p.speed, kickFoot: p.kickFoot,
    touchFoot: p.touchFoot, touchAge: Math.max(0, m.world.time - p.touchTime),
  });
  assert.equal(s.controller, m.world.controllerId);
  assert.equal(s.humanId, m.humanId);
  assert.equal(s.phase, m.phase);
  assert.equal(s.restartStage, m.restartStage);
  assert.equal(s.restart?.type, 'kickoff');
  s.ball.x = 999;
  s.players[0].x = 999;
  s.score[0] = 999;
  s.restart!.takerId = 999;
  assert.notEqual(m.world.ball.pos.x, 999);
  assert.notEqual(p.pos.x, 999);
  assert.equal(m.score[0], 0);
  assert.notEqual(m.restart!.takerId, 999);
});

test('invalid durations fail before changing upstream configuration', () => {
  const pitch = PITCHES['3v3'];
  const formations = FORMATIONS['3v3'];
  for (const duration of [0, -1, NaN, Infinity]) {
    assert.throws(() => new CampusMatch({ duration }), RangeError);
    assert.strictEqual(PITCHES['3v3'], pitch);
    assert.strictEqual(FORMATIONS['3v3'], formations);
  }
});
