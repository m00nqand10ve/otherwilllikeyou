/** Smooth the shared look-at/position anchor, so switching players cannot snap camera rotation. */
export class CameraAnchor {
  x=0;
  z=0;
  reset(x=0,z=0){this.x=x;this.z=z;}
  /** Integrate small substeps, limiting anchor travel to 6 metres/second even on a distant switch. */
  update(x:number,z:number,dt:number){
    let remaining=Math.min(.1,Math.max(0,dt));
    while(remaining>1e-9){
      const step=Math.min(remaining,1/240),dx=x-this.x,dz=z-this.z;
      const distance=Math.hypot(dx,dz);
      const move=Math.min(distance*(1-Math.exp(-step*2.8)),6*step);
      if(distance>1e-9){this.x+=dx/distance*move;this.z+=dz/distance*move;}
      remaining-=step;
    }
    return this;
  }
}
