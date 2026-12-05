/* Two one-shot interactions in the four-classroom aisle. */
window.createQingheClassroomActions = function (T,scene,frame,controls,playMotion,trail) {
  const origin=new T.Vector3(...frame.origin);
  const right=new T.Vector3(...frame.right).sub(origin);
  const depth=new T.Vector3(...frame.depth).sub(origin);
  const floor=0;
  const point=(x,y,h=0)=>origin.clone().addScaledVector(right,x).addScaledVector(depth,y)
    .add(new T.Vector3(0,floor+h,0));
  const deskRotation=Math.atan2(-right.z,right.x);
  const button=document.getElementById("class-action");
  const group=new T.Group();
  scene.add(group);
  let active, available, collected=false;
  function box(size,color,parent) {
    const mesh=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color,roughness:.87}));
    parent.add(mesh);
    return mesh;
  }
  function wrapper(x,y,angle,color) {
    const pack=new T.Group();
    box([.091,.019,.144],color,pack);
    box([.073,.002,.063],0xf3dfa0,pack).position.set(0,.010,.007);
    for (const z of [-.068,.068]) box([.098,.022,.013],color,pack).position.z=z;
    pack.position.copy(point(x,y,.589));
    pack.rotation.y=deskRotation+angle;
    group.add(pack);
    return pack;
  }
  const openPack=wrapper(.394,39.57,.31,0xb74e32);
  wrapper(.356,39.90,-.35,0x5d7c72);
  wrapper(.403,42.98,-.25,0xc69442);
  wrapper(.391,45.61,.25,0xad6531);

  const cookie=new T.Mesh(new T.CylinderGeometry(.028,.028,.012,10),
    new T.MeshStandardMaterial({color:0xbd8a42,roughness:1}));
  group.add(cookie);
  cookie.visible=false;
  const eraser=new T.Group();
  box([.072,.026,.043],0xf1e0b6,eraser);
  box([.038,.028,.044],0x6b8c9e,eraser).position.x=-.009;
  group.add(eraser);

  const snackSpot=point(.96,39.30,.008);
  const pickupSpot=point(-.77,42.63,.008);
  const directions=[
    openPack.position.clone().sub(snackSpot).setY(0).normalize(),
    depth.clone().setY(0).normalize()
  ];
  const heading=direction=>Math.atan2(direction.x,direction.z);
  const floorRotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),heading(directions[1]));
  const restingEraser=pickupSpot.clone().add(new T.Vector3(-.13,.016,.385).applyQuaternion(floorRotation));
  eraser.position.copy(restingEraser);
  const actions=[
    {name:"snack",label:"偷吃零食",spot:snackSpot,direction:directions[0],reach:30/78,end:51/78},
    {name:"pickup",label:"捡起橡皮",spot:pickupSpot,direction:directions[1],reach:26/73,end:66/73}
  ];

  function attach(prop,actor,distance=.024) {
    const hand=actor.model.getObjectByName("handR");
    const forearm=actor.model.getObjectByName("forearmR");
    const wrist=hand.getWorldPosition(new T.Vector3());
    const grip=wrist.clone().sub(forearm.getWorldPosition(new T.Vector3())).normalize();
    prop.position.copy(wrist).addScaledVector(grip,distance);
    prop.quaternion.copy(actor.group.quaternion);
  }
  function reset() {
    if (active) playMotion(active.actor,"idle");
    active=available=null;
    collected=false;
    cookie.visible=false;
    eraser.visible=true;
    eraser.position.copy(restingEraser);
    eraser.rotation.set(0,deskRotation+.2,0);
    button.hidden=true;
  }
  reset();

  function update(actor,enabled) {
    if (active) {
      const {action,actor:player}=active;
      const clip=player.clips[action.name];
      const progress=clip.time/clip.getClip().duration;
      if (action.name==="snack") {
        cookie.visible=progress>=action.reach && progress<action.end;
        if (cookie.visible) attach(cookie,player,.058);
      } else if (progress>=action.reach) {
        if (progress<action.end) {
          attach(eraser,player,.124);
          const gripWeight=Math.min(1,(progress-action.reach)/.032);
          eraser.position.lerp(restingEraser,1-gripWeight);
        }
        else eraser.visible=false;
      }
    }
    const p=actor.group.position;
    available=enabled&&!active&&actor.motion==="idle"?actions.find(action=>
      actor.clips[action.name] && !(action.name==="pickup"&&collected) &&
      Math.abs(p.y-action.spot.y)<.23 && p.distanceTo(action.spot)<.59):null;
    button.hidden=!available;
    if (available && button.dataset.action!==available.name) {
      button.dataset.action=available.name;
      button.textContent=available.label+" · J";
    }
    if (!active && collected && p.distanceTo(pickupSpot)>7) {
      collected=false;
      eraser.visible=true;
      eraser.position.copy(restingEraser);
      eraser.rotation.set(0,deskRotation+.2,0);
    }
  }

  return {
    paths:[
      {kind:"inside",halfWidth:.32,points:[point(-1.12,38.96).toArray(),point(.94,38.96).toArray(),
                                           snackSpot.clone().add(new T.Vector3(0,-.008,0)).toArray()]}
    ],
    update,reset,
    active:()=>Boolean(active),
    request(actor) {
      if (!available || active) return false;
      const action=available;
      actor.group.position.copy(action.spot);
      actor.group.rotation.y=heading(action.direction);
      active={action,actor};
      available=null;
      button.hidden=true;
      controls.clear();
      trail.length=0;
      playMotion(actor,action.name);
      return true;
    },
    finish(actor) {
      if (active?.actor!==actor) return false;
      if (active.action.name==="pickup") {
        collected=true;
        eraser.visible=false;
      }
      cookie.visible=false;
      active=null;
      playMotion(actor,"idle");
      return true;
    },
    shot() {
      if (!active) return null;
      const {action}=active;
      const isSnack=action.name==="snack";
      const eye=isSnack?point(.38,41.52,1.43):point(.92,44.67,1.32);
      const look=action.spot.clone().addScaledVector(action.direction,.17);
      look.y+=isSnack?.83:.71;
      return {eye,look};
    }
  };
};
