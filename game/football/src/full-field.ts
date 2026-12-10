/** Simple training-ground presentation for 11v11; geometry matches the simulation pitch in metres. */
export function createFullField(T:any,pitch:any,point:(x:number,z:number,y?:number)=>any){
  const group=new T.Group(),chalk=new T.LineBasicMaterial({color:0xf1eddb});
  function line(x1:number,z1:number,x2:number,z2:number){group.add(new T.Line(new T.BufferGeometry().setFromPoints([point(x1,z1,.02),point(x2,z2,.02)]),chalk));}
  const L=pitch.length/2,W=pitch.width/2;
  const ground=new T.Mesh(new T.PlaneGeometry(pitch.length+40,pitch.width+30),new T.MeshLambertMaterial({color:0x527b45}));
  ground.rotation.x=-Math.PI/2;ground.rotation.z=207*Math.PI/180;ground.position.copy(point(0,0,-.015));group.add(ground);
  line(-L,-W,L,-W);line(-L,W,L,W);line(-L,-W,-L,W);line(L,-W,L,W);line(0,-W,0,W);
  for(let i=0;i<72;i++){const a=i*Math.PI/36,b=(i+1)*Math.PI/36;line(Math.cos(a)*9.15,Math.sin(a)*9.15,Math.cos(b)*9.15,Math.sin(b)*9.15);}
  const material=new T.MeshLambertMaterial({color:0xf4f1de});
  function bar(a:any,b:any){const delta=b.clone().sub(a);const mesh=new T.Mesh(new T.CylinderGeometry(pitch.postRadius,pitch.postRadius,delta.length(),8),material);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());group.add(mesh);}
  for(const side of [-1,1]){
    for(const [depth,width] of [[pitch.penaltyAreaDepth,pitch.penaltyAreaWidth],[pitch.goalAreaDepth,pitch.goalAreaWidth]]){
      const x=side*(L-depth),z=width/2;line(side*L,-z,x,-z);line(side*L,z,x,z);line(x,-z,x,z);
    }
    const g=pitch.goalWidth/2,h=pitch.goalHeight;
    for(const z of [-g,g]){bar(point(side*L,z,0),point(side*L,z,h));bar(point(side*L,z,h),point(side*(L+pitch.goalDepth),z,0));}
    bar(point(side*L,-g,h),point(side*L,g,h));bar(point(side*(L+pitch.goalDepth),-g,0),point(side*(L+pitch.goalDepth),g,0));
  }
  return group;
}
/** White mannequins are real simulation players, not decorative crowd objects. */
export function createWhitePlayer(T:any){
  const root=new T.Group(),material=new T.MeshLambertMaterial({color:0xeeeae0});root.userData.placeholder=true;
  const part=(geometry:any,x:number,y:number,z:number,name:string,parent=root)=>{const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.name=name;parent.add(mesh);};
  part(new T.SphereGeometry(.16,12,8),0,1.56,0,'head');
  part(new T.CylinderGeometry(.21,.18,.65,10),0,1.06,0,'body');
  for(const [side,sign] of [['L',-1],['R',1]] as const){
    const shoulder=new T.Group(),elbow=new T.Group();
    shoulder.name='arm-'+side;shoulder.position.set(sign*.28,1.31,0);root.add(shoulder);
    part(new T.BoxGeometry(.12,.28,.12),0,-.14,0,'',shoulder);
    elbow.name='elbow-'+side;elbow.position.y=-.28;shoulder.add(elbow);
    part(new T.BoxGeometry(.105,.26,.11),0,-.13,0,'',elbow);
    const hip=new T.Group(),knee=new T.Group();
    hip.name='leg-'+side;hip.position.set(sign*.12,.73,0);root.add(hip);
    part(new T.BoxGeometry(.13,.33,.16),0,-.165,0,'',hip);
    knee.name='knee-'+side;knee.position.y=-.33;hip.add(knee);
    part(new T.BoxGeometry(.12,.34,.15),0,-.17,0,'',knee);
  }
  return root;
}
