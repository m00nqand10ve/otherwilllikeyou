window.createCampusGates = function (T, scene, specs) {
  const button = document.getElementById("campus-gate");
  const note = document.getElementById("campus-gate-note");
  const gateMetal = new T.MeshStandardMaterial({color:0x485752,roughness:.86});
  const gates = specs.map(spec=>{
    const a=new T.Vector3(...spec.a), b=new T.Vector3(...spec.b);
    const center=a.clone().lerp(b,.5), axis=b.clone().sub(a).normalize();
    const width=a.distanceTo(b)/2;
    const leaves=[a,b].map((p,i)=>{
      const pivot=new T.Group();
      pivot.position.copy(p);
      pivot.rotation.y=Math.atan2(-axis.z,axis.x)+(i?Math.PI:0);
      scene.add(pivot);
      const part=(x,y,w,h,d)=>{
        const object=new T.Mesh(new T.BoxGeometry(w,h,d),gateMetal);
        object.position.set(x,y,0);
        pivot.add(object);
      };
      for (const y of [.21,.98,2.04]) part(width/2,y,width,.062,.075);
      const count=Math.ceil(width/.17);
      for(let j=0;j<=count;j++) part(width*j/count,1.12,.044,1.89,.068);
      return {pivot,yaw:pivot.rotation.y,side:i?1:-1};
    });
    return {...spec,a,b,center,axis,width,leaves,open:0,until:0};
  });
  const distance=(x,z,gate)=>{
    const u=Math.min(gate.width,Math.max(-gate.width,(x-gate.center.x)*gate.axis.x+(z-gate.center.z)*gate.axis.z));
    return Math.hypot(x-gate.center.x-gate.axis.x*u,z-gate.center.z-gate.axis.z*u);
  };
  let nearby;
  let noteUntil=0;
  button.onclick=()=>{
    if (!nearby) return;
    const now=performance.now();
    if (nearby.key==="front") {
      nearby.until=now+10500;
      note.textContent="门卫已登记，请从正门通行。";
    } else {
      note.textContent="上课时段，这道门由值班老师管理。现在请从正门登记通行。";
    }
    noteUntil=now+3600;
  };
  return {
    blocks(x,z,h) {
      return gates.some(g=>g.open<.80 && (!Number.isFinite(h) || Math.abs(h-g.center.y)<1.6) && distance(x,z,g)<.41);
    },
    update(dt,actors,active,enabled) {
      const now=performance.now();
      const player=actors[active].group.position;
      nearby=enabled?gates.find(g=>Math.abs(player.y-g.center.y)<1.5 && distance(player.x,player.z,g)<1.9):null;
      button.hidden=!nearby;
      if (nearby) button.textContent=nearby.key==="front"?"向门卫登记通行":nearby.label+" · 值班管理";
      note.hidden=!enabled || now>=noteUntil;
      for (const gate of gates) {
        const occupied=actors.some(({group:{position:p}})=>Math.abs(p.y-gate.center.y)<1.5 && distance(p.x,p.z,gate)<.80);
        const open=now<gate.until || gate.open>=.80&&occupied;
        gate.open=T.MathUtils.clamp(gate.open+(open?1:-1)*dt*2.8,0,1);
        for (const item of gate.leaves) item.pivot.rotation.y=item.yaw+item.side*gate.open*Math.PI*.49;
      }
    }
  };
};
