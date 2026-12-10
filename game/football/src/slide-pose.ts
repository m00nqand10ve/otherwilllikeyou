/** Pose-only slide: upper body leans back while one boot reaches forward. The sim owns travel/contact. */
export function slideWeight(time:number,lock:number){return Math.max(0,Math.min(1,time/.12,(lock-time)/.25));}
/** Restore overlays before mixer sampling, then solve legs in the actor's forward/ground frame. */
export class SlideSkeletonPose {
  private bones=new Map<string,any>();
  private saved:{bone:any;base:any}[]=[];
  private applied=false;
  constructor(private T:any,private root:any){
    root.traverse((bone:any)=>{
      if(!bone.isBone)return;
      const name=bone.name.replace(/[._]/g,'');
      if(['spine','head','upperarmL','upperarmR','thighL','shinL','footL','thighR','shinR','footR'].includes(name)){
        this.bones.set(name,bone);this.saved.push({bone,base:bone.quaternion.clone()});
      }
    });
  }
  restore(){if(!this.applied)return;for(const entry of this.saved)entry.bone.quaternion.copy(entry.base);this.applied=false;}
  private worldRotation(bone:any,q:any){
    const parent=bone.parent.getWorldQuaternion(new this.T.Quaternion()).invert();
    bone.quaternion.copy(parent.multiply(q));this.root.updateMatrixWorld(true);
  }
  private aim(bone:any,child:any,target:any){
    const origin=bone.getWorldPosition(new this.T.Vector3()),current=child.getWorldPosition(new this.T.Vector3()).sub(origin);
    const desired=target.clone().sub(origin);if(current.lengthSq()<1e-8||desired.lengthSq()<1e-8)return;
    const delta=new this.T.Quaternion().setFromUnitVectors(current.normalize(),desired.normalize());
    this.worldRotation(bone,delta.multiply(bone.getWorldQuaternion(new this.T.Quaternion())));
  }
  private leg(side:string,target:any){
    const thigh=this.bones.get('thigh'+side),shin=this.bones.get('shin'+side),foot=this.bones.get('foot'+side);
    if(!thigh||!shin||!foot)return;
    const hip=thigh.getWorldPosition(new this.T.Vector3()),knee=shin.getWorldPosition(new this.T.Vector3()),ankle=foot.getWorldPosition(new this.T.Vector3());
    const flatFoot=foot.getWorldQuaternion(new this.T.Quaternion());
    const upper=hip.distanceTo(knee),lower=knee.distanceTo(ankle);
    const direction=target.clone().sub(hip);const d=Math.max(.02,Math.min(direction.length(),(upper+lower)*.99));direction.normalize();
    const along=(upper*upper-lower*lower+d*d)/(2*d);
    const height=Math.sqrt(Math.max(0,upper*upper-along*along));
    const bend=new this.T.Vector3(0,1,0).addScaledVector(direction,-direction.y);
    if(bend.lengthSq()<1e-8)bend.set(1,0,0);bend.normalize();
    const desiredKnee=hip.clone().addScaledVector(direction,along).addScaledVector(bend,height);
    const desiredAnkle=hip.clone().addScaledVector(direction,d);
    this.aim(thigh,shin,desiredKnee);this.aim(shin,foot,desiredAnkle);this.worldRotation(foot,flatFoot);
  }
  apply(weight:number,lower:number,foot:number){
    this.restore();if(weight<=0)return;
    for(const entry of this.saved)entry.base.copy(entry.bone.quaternion);this.applied=true;
    const spine=this.bones.get('spine');if(spine)spine.rotateX(-.55*weight);
    for(const side of ['L','R'])this.bones.get('upperarm'+side)?.rotateX(.3*weight);
    this.root.updateMatrixWorld(true);
    const striking=foot>0?'L':'R';
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1;
      const target=this.root.localToWorld(new this.T.Vector3(sign*.14,lower+.08,(side===striking?.68:.20)*weight));
      this.leg(side,target);
    }
  }
}
