/** Presentation-only heading gesture, sampled from simulation seconds, never a ball contact. */
export function headerPoseAngles(elapsed:number){
  const anticipation=Math.sin(Math.PI*Math.min(1,Math.max(0,elapsed)/.12));
  const strike=elapsed<.12?0:Math.sin(Math.PI*Math.min(1,(elapsed-.12)/.23));
  const settle=Math.max(0,1-Math.max(0,elapsed-.25)/.4);
  // A small nod: the parent spine rotation also contributes to the head's world angle.
  return {spine:-.04*anticipation+.08*strike,head:-.025*anticipation+.035*strike,arms:.12*settle};
}

type PoseBone = {quaternion:{clone():any;copy(value:any):unknown};rotateX(angle:number):unknown};
/** Paused Three actions may skip unchanged samples. Always undo last frame's overlay first. */
export class HeaderPoseOverlay {
  private entries: {name:string;bone:PoseBone;base:any;applied:boolean}[];
  constructor(bones:ReadonlyArray<{name:string;bone:PoseBone}>){
    this.entries=bones.map(({name,bone})=>({name,bone,base:bone.quaternion.clone(),applied:false}));
  }
  restore(){
    for(const entry of this.entries)if(entry.applied){entry.bone.quaternion.copy(entry.base);entry.applied=false;}
  }
  apply(angles:ReturnType<typeof headerPoseAngles>){
    // Safe even when called repeatedly without a mixer sample in between.
    this.restore();
    for(const entry of this.entries){
      entry.base.copy(entry.bone.quaternion);
      const angle=entry.name==='head'?angles.head:entry.name==='spine'?angles.spine:-angles.arms;
      entry.bone.rotateX(angle);entry.applied=true;
    }
  }
}
