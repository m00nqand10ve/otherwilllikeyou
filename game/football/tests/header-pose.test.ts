/** Heading presentation stays deterministic and cannot alter simulation state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {headerPoseAngles} from '../src/header-pose';
test('heading gesture anticipates, strikes and settles',()=>{
  const windup=headerPoseAngles(.06),strike=headerPoseAngles(.235),end=headerPoseAngles(.8);
  assert.ok(windup.spine<0);assert.ok(strike.spine>0);
  assert.equal(end.arms,0);assert.ok(Math.abs(end.spine)<1e-8);
  assert.ok(Math.abs(end.head)<1e-8);
});
test('heading sample depends only on supplied simulation time',()=>{
  for(const t of [0,.06,.12,.24,.4,.7]){
    assert.deepEqual(headerPoseAngles(t),headerPoseAngles(t));
    for(const v of Object.values(headerPoseAngles(t)))assert.ok(Number.isFinite(v));
  }
});
