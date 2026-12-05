/* Preview interactions anchored to the existing gate and room 101. */
window.createQingheDormActions = function (T, scene, frame, cast, playMotion, trail) {
  if (!frame) return null;
  const origin=new T.Vector3(...frame.origin);
  const u=new T.Vector3(...frame.right).sub(origin);
  const v=new T.Vector3(...frame.depth).sub(origin);
  const point=(x,z,y=.158)=>origin.clone().addScaledVector(u,x).addScaledVector(v,z).add(new T.Vector3(0,y,0));
  const yaw=direction=>Math.atan2(direction.x,direction.z);
  const local=position=>{
    const offset=position.clone().sub(origin);
    return [offset.dot(u),offset.dot(v),offset.y];
  };
  const roomSteps=[
    ["sitDown","窄桌坐下","desk"], ["eat","端碗吃面","desk"],
    ["climbUp","爬上铺梯","ladder"], ["climbDown","下铺梯","ladder"],
    ["lieDown","下铺躺下","bed"], ["phone","躺着看手机","bed"], ["lieUp","从下铺起身","bed"],
    ["write","窄桌写作业","desk"], ["cards","窄桌打牌","desk"],
  ];
  const finishes={
    sitDown:"sit", sitUp:"idle", eat:"sit", deskIdle:"deskIdle",
    write:"deskIdle", cards:"deskIdle", climbUp:"climbUp", climbDown:"idle",
    lieDown:"lie", phone:"lie", lieUp:"idle",
  };
  const black=0x26282c, paper=0xeee1c4;
  const props=new T.Group();
  scene.add(props);
  const mesh=(geometry,color,parent=props)=>{
    const result=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.86}));
    parent.add(result);
    return result;
  };
  const box=(x,y,z,color,parent)=>mesh(new T.BoxGeometry(x,y,z),color,parent);
  const packet=box(.095,.125,.029,0xb63e2c);
  const packetLabel=box(.068,.046,.030,paper,packet);
  packetLabel.position.y=-.008;
  const bowl=new T.Group();
  props.add(bowl);
  mesh(new T.CylinderGeometry(.082,.052,.063,16),paper,bowl).position.y=.034;
  mesh(new T.CylinderGeometry(.070,.070,.003,16),0xe0a04d,bowl).position.y=.066;
  const chopsticks=new T.Group();
  props.add(chopsticks);
  for (const x of [-.009,.009]) box(.004,.155,.004,0x9c6945,chopsticks).position.set(x,-.056,0);
  const phone=box(.062,.104,.012,black);
  box(.051,.087,.013,0x6f95ae,phone);
  const pencil=box(.006,.105,.006,0xab7037);
  const card=box(.055,.004,.081,paper);
  const tableBowl=point(12.17,7.50,.92);
  const stool=new T.Group();
  props.add(stool);
  box(.31,.035,.31,0x705641,stool).position.y=.3675;
  for (const x of [-.114,.114]) for (const z of [-.114,.114]) {
    box(.034,.35,.034,0x48392e,stool).position.set(x,.175,z);
  }

  const gateGap=(5.71+8.02)/2;
  const anchors={
    desk:{position:point(11.84,7.47),yaw:yaw(u),eye:point(12.51,6.68,1.45),look:point(11.83,7.49,.82)},
    ladder:{position:point(10.05,5.49),yaw:yaw(u.clone().negate()),eye:point(10.93,7.49,1.63),look:point(9.78,5.52,1.53)},
    bed:{position:point(9.91,4.55),yaw:yaw(u),eye:point(10.83,5.29,1.46),look:point(9.30,4.58,.86)},
    gate:{eye:point(-1.67,gateGap-1.58,1.49),look:point(.12,gateGap,1.13)},
    wash:{position:point(1.59,10.95),yaw:yaw(v),eye:point(3.02,10.27,1.50),look:point(1.52,11.20,1.12)},
  };
  stool.position.copy(point(11.61,7.47));
  let session=null, cursor=0;
  const button=document.getElementById("dorm-action");
  const status=document.getElementById("dorm-action-status");
  const hand=(actor,side)=>actor.model.getObjectByName("hand"+side);
  const handPosition=(actor,side)=>hand(actor,side).getWorldPosition(new T.Vector3());

  function context(actor) {
    const [x,z,y]=local(actor.group.position);
    if (x>-3.25 && x<1.3 && Math.abs(z-gateGap)<1.45 && y<.95) return "gate";
    if (y<.45 && x>.50 && x<2.40 && z>10.12 && z<11.60 && actor.kind==="dorm") return "wash";
    if (y<.45 && x>8.45 && x<13.1 && z>4.03 && z<9.70 && actor.kind==="dorm") return "room";
    return null;
  }

  function reset(restore) {
    if (session) {
      for (const {actor,position,rotation} of session.saved) {
        if (restore) {
          actor.group.position.copy(position);
          actor.group.rotation.y=rotation;
          playMotion(actor,"idle");
        } else {
          actor.mixer.stopAllAction();
          actor.motion="idle";
          actor.clips.idle.reset().play();
        }
        actor.wantsStand=false;
      }
      trail.length=0;
    }
    session=null;
    props.visible=false;
    button.hidden=true;
    status.hidden=true;
    cursor=0;
  }
  reset(false);

  function start(actor, zone) {
    session={actor,zone,mode:"idle",phase:"idle",queued:null,place:null,
      saved:cast.map(actor=>({actor,position:actor.group.position.clone(),rotation:actor.group.rotation.y}))};
    trail.length=0;
  }

  function play(key) {
    session.phase=key;
    playMotion(session.actor,key);
  }

  function advance() {
    const {mode,queued}=session;
    if (!queued) return;
    const [action,place]=queued;
    if (place!==session.place) {
      if (mode==="sit" || mode==="deskIdle") return play("sitUp");
      if (mode==="lie") return play("lieUp");
      if (mode==="climbUp") return play("climbDown");
    }
    if (action==="exit") return reset(true);
    if (session.place!==place) {
      const anchor=anchors[place];
      session.actor.group.position.copy(anchor.position);
      session.actor.group.rotation.y=anchor.yaw;
      session.place=place;
    }
    if (place==="desk" && mode==="idle" && action!=="sitDown") return play("sitDown");
    if (place==="bed" && action==="phone" && mode==="idle") return play("lieDown");
    if (place==="ladder" && action==="climbDown" && mode==="idle") return play("climbUp");
    session.queued=null;
    if (action==="sitDown" && (mode==="sit" || mode==="deskIdle")) {
      session.mode="sit";
      play("sit");
      return;
    }
    play(action);
  }

  function request(actor) {
    if (session && (session.actor!==actor || session.phase!==session.mode)) return;
    const zone=session?.zone||context(actor);
    if (!zone) return;
    if (!session) start(actor,zone);
    if (zone==="gate") {
      const [sender,receiver]=cast;
      session.place="gate";
      session.phase="exchange";
      session.receiver=receiver;
      sender.group.position.copy(point(-.225,gateGap+.105,.10));
      receiver.group.position.copy(point(.44,gateGap+.105));
      sender.group.rotation.y=yaw(u);
      receiver.group.rotation.y=yaw(u.clone().negate());
      playMotion(sender,"pass");
      playMotion(receiver,"receive");
      return;
    }
    if (zone==="wash") {
      session.queued=["wash","wash"];
      advance();
      return;
    }
    const [key,,place]=roomSteps[cursor];
    cursor=(cursor+1)%roomSteps.length;
    session.queued=[key,place];
    advance();
  }

  function exit() {
    if (!session || session.zone!=="room") return;
    session.queued=["exit",null];
    if (session.phase===session.mode) advance();
  }

  function finish(actor) {
    if (!session) return false;
    if (session.zone==="gate") {
      if (actor===session.receiver && actor.motion==="receive") reset(true);
      return true;
    }
    if (actor!==session.actor) return false;
    if (actor.motion==="wash") {
      reset(true);
      return true;
    }
    const next=finishes[actor.motion];
    if (!next) return false;
    session.phase=session.mode=next;
    if (actor.motion!==next) playMotion(actor,next);
    if (session.queued) advance();
    return true;
  }

  function attach(prop,actor,side,grip=.035) {
    const wrist=handPosition(actor,side);
    const elbow=actor.model.getObjectByName("forearm"+side).getWorldPosition(new T.Vector3());
    const direction=wrist.clone().sub(elbow).normalize();
    prop.position.copy(wrist).addScaledVector(direction,grip);
    prop.quaternion.copy(actor.group.quaternion);
  }

  function update(actor,enabled) {
    const zone=session?.zone||context(actor);
    button.hidden=!zone || !enabled;
    status.hidden=!session || !enabled;
    const label=(zone==="gate"?"铁门递面":zone==="wash"?"洗漱槽洗脸":roomSteps[cursor][1])+" · G";
    if (button.textContent!==label) button.textContent=label;
    button.disabled=Boolean(session && (session.actor!==actor || session.phase!==session.mode));
    const hint=session?.zone==="gate"?"门口递面":session?.zone==="wash"?"洗脸":session?"移动或按 C 退出":"";
    if (status.textContent!==hint) status.textContent=hint;
    props.visible=Boolean(session) && enabled;
    if (!props.visible) return;
    const {place,phase}=session;
    stool.visible=place==="desk";
    packet.visible=place==="gate";
    bowl.visible=chopsticks.visible=phase==="eat";
    phone.visible=phase==="phone";
    pencil.visible=phase==="write";
    card.visible=phase==="cards";
    if (packet.visible) {
      const [sender,receiver]=cast;
      const t=sender.clips.pass.time;
      const blend=T.MathUtils.smoothstep(t,.84,1.05);
      packet.position.copy(handPosition(sender,"R")).lerp(handPosition(receiver,"L"),blend);
      packet.position.y+=.048;
      packet.rotation.y=yaw(v);
    }
    if (phase==="eat") {
      const actor=session.actor, time=actor.clips.eat.time;
      const lift=T.MathUtils.smoothstep(time,.20,.50)*(1-T.MathUtils.smoothstep(time,2.84,3.25));
      attach(bowl,actor,"L",.043);
      bowl.position.y+=.009;
      bowl.position.lerp(tableBowl,1-lift);
      attach(chopsticks,actor,"R",.039);
      chopsticks.rotation.x=.92;
      chopsticks.visible=lift>.36;
    }
    if (phone.visible) {
      const actor=session.actor, time=actor.clips.phone.time;
      phone.visible=time>.25 && time<2.39;
      phone.position.copy(handPosition(actor,"L")).lerp(handPosition(actor,"R"),.5);
      phone.position.y+=.033;
      phone.rotation.set(-.65,actor.group.rotation.y,0,"YXZ");
    }
    if (pencil.visible) {
      attach(pencil,session.actor,"R");
      pencil.rotation.x=.62;
    }
    if (card.visible) attach(card,session.actor,"R");
  }

  return {
    request,exit,finish,reset,update,
    active:()=>Boolean(session),
    shot:()=>session && anchors[session.place],
  };
};
