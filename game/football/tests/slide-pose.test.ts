/** Validate slide boots in the actor's forward frame, with real exported skeleton transforms. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {SlideSkeletonPose,slideWeight} from '../src/slide-pose';
import {slidePresentation} from '../src/decisions';
const T=createRequire(import.meta.url)('../assets/vendor/three.min.js');
function rig(id:string){
  const text=readFileSync(new URL('../assets/'+id+'.asset.js',import.meta.url),'utf8');
  const bytes=Buffer.from(text.match(/"([A-Za-z0-9+/=]+)"/)![1],'base64');
  const data=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const joints=new Set<number>(data.skins.flatMap((s:any)=>s.joints));
  const nodes=data.nodes.map((source:any,i:number)=>{
    const node=joints.has(i)?new T.Bone():new T.Object3D();node.name=source.name||'';
    if(source.translation)node.position.fromArray(source.translation);
    if(source.rotation)node.quaternion.fromArray(source.rotation);
    if(source.scale)node.scale.fromArray(source.scale);
    if(source.matrix)new T.Matrix4().fromArray(source.matrix).decompose(node.position,node.quaternion,node.scale);
    return node;
  });
  data.nodes.forEach((n:any,i:number)=>{for(const child of n.children||[])nodes[i].add(nodes[child]);});
  const root=new T.Group();for(const i of data.scenes[data.scene||0].nodes)root.add(nodes[i]);
  root.updateMatrixWorld(true);return root;
}
const get=(root:any,name:string)=>{let found:any;root.traverse((bone:any)=>{if(bone.isBone&&bone.name.replace(/[._]/g,'')===name)found=bone;});assert.ok(found);return found;};
for(const id of ['kazutomi','akari','npc_athlete_a','npc_song_yao','npc_yuno','npc_casual_boy'])test(id+' slide extends a boot forward rather than rolling the entire body sideways',()=>{
  const root=rig(id);root.position.y=-.38;root.updateMatrixWorld(true);
  const pose=new SlideSkeletonPose(T,root);pose.apply(1,.38,1);
  const front=get(root,'footL').getWorldPosition(new T.Vector3()),back=get(root,'footR').getWorldPosition(new T.Vector3());
  assert.ok(front.z>.25,'striking boot must reach toward +Z');assert.ok(front.z>back.z+.12);
  assert.ok(front.y>-.05,'striking boot must not sink below the grass');
  assert.equal(root.rotation.z,0);
  const once=get(root,'thighL').quaternion.clone();
  for(let i=0;i<120;i++)pose.apply(1,.38,1);
  assert.ok(get(root,'thighL').quaternion.angleTo(once)<1e-6);
  pose.restore();
});
test('left/right foot and actor heading do not change the local forward direction',()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const side of [-1,1]){
    const root=rig('kazutomi');root.position.y=-.38;root.rotation.y=yaw;root.updateMatrixWorld(true);
    const pose=new SlideSkeletonPose(T,root);pose.apply(1,.38,side);
    const boot=get(root,side>0?'footL':'footR').getWorldPosition(new T.Vector3());
    const forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    assert.ok(boot.dot(forward)>.25);
  }
});
test('slide recovery removes the overlay and has no whole-body roll',()=>{
  const root=rig('kazutomi'),bone=get(root,'spine'),base=bone.quaternion.clone();
  const pose=new SlideSkeletonPose(T,root);pose.apply(1,.38,1);pose.restore();
  assert.ok(bone.quaternion.angleTo(base)<1e-7);
  assert.equal(slideWeight(0,1.05),0);assert.equal(slideWeight(1.05,1.05),0);
  assert.equal(slidePresentation(.2,1.05,1).roll,0);
});
