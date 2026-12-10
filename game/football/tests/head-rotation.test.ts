/** Regression for repeated paused-clip overlays turning a head through a full circle. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {HeaderPoseOverlay,headerPoseAngles} from '../src/header-pose';
const require=createRequire(import.meta.url);
const THREE=require('../assets/vendor/three.min.js');
test('300 identical paused samples apply one small nod, never accumulated rotations',()=>{
  const bone=new THREE.Bone();bone.rotation.y=.18;const base=bone.quaternion.clone();
  const overlay=new HeaderPoseOverlay([{name:'head',bone}]);
  const angle=headerPoseAngles(.235);
  for(let frame=0;frame<300;frame++)overlay.apply(angle);
  assert.ok(bone.quaternion.angleTo(base)<.04);
  overlay.restore();assert.ok(bone.quaternion.angleTo(base)<1e-7);
});
test('overlay restores before a new animation sample and when returning to locomotion',()=>{
  const bone=new THREE.Bone(),overlay=new HeaderPoseOverlay([{name:'spine',bone}]);
  overlay.apply(headerPoseAngles(.235));overlay.restore();
  bone.rotation.z=.2;const newSample=bone.quaternion.clone();
  overlay.apply(headerPoseAngles(.06));overlay.restore();
  assert.ok(bone.quaternion.angleTo(newSample)<1e-7);
});
test('combined parent and head pitch stays under seven degrees at every phase',()=>{
  for(let i=0;i<=100;i++){
    const a=headerPoseAngles(i/100);
    assert.ok(Math.abs(a.spine+a.head)<7*Math.PI/180);
  }
});
