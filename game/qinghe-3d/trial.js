(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const T = window.THREE;
  const route = window.QingheRoute;
  const ceremony=window.QingheCeremony;
  if (route && ceremony) {
    route.schoolPaths.push(...ceremony.paths);
    route.areas.push(...ceremony.areas);
    route.views.push(...ceremony.views);
  }
  const townInfill=window.QingheTownInfill;
  if (route && townInfill) {
    route.walls.push(...townInfill.barriers);
    route.schoolPaths.push(...(townInfill.paths||[]));
    route.views.push(...townInfill.views);
  }
  const shopSigns=window.QingheShopSigns;
  if (route && shopSigns) route.views.push(...shopSigns.views);
  const controls = new Set();
  const cast = [];
  const trail = [];
  const names = ["和臣", "朱里"];
  const ids = ["kazutomi", "akari"];
  const keyMap = {KeyW: "ArrowUp", KeyA: "ArrowLeft", KeyS: "ArrowDown", KeyD: "ArrowRight"};
  const movementKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const clock = { time: 0, dialogue: -1, chatted: false, active: 0, overview: false, browsing: false, firstPerson: false };
  let renderer, scene, camera, cameraYaw, screenRight, screenUp, mapLayer, drag, dormActions, textbook, classroomActions, campusGates;
  let fpYaw = 0, fpPitch = 0, fpDrag = null;
  const seats = [];
  function segment(a, b, radius) {
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    return {a,b,dx,dz,radius,length2:dx*dx+dz*dz};
  }
  const road = route?.roads.flatMap(({halfWidth, points}) =>
    points.slice(1).map((b,i)=>segment(points[i],b,halfWidth)));
  const schoolPaths = (route?.schoolPaths || []).flatMap(({kind,halfWidth,points}) =>
    points.slice(1).map((b,i)=>({...segment(points[i],b,halfWidth),kind})));
  const homePaths = (route?.homePaths || []).flatMap(({kind,halfWidth,points}) =>
    points.slice(1).map((b,i)=>({...segment(points[i],b,halfWidth),kind})));
  const dormPaths = (route?.dormPaths || []).flatMap(({kind,floor,halfWidth,points}) =>
    points.slice(1).map((b,i)=>({...segment(points[i],b,halfWidth),kind,floor})));
  const walls = (route?.walls||[]).map(([a,b])=>segment(a,b,.46));
  const schoolCollision=route?.schoolCollision;
  const dormCollision=route?.dormCollision;
  const homeCollision=route?.homeCollision;
  const stairKinds=new Set(["stairs","dormstairs","labstairs"]);
  const stairRails=(schoolCollision?.rails||[]).map(([a,b])=>segment(a,b,.33));

  function hitsStairRail(x,z,height) {
    return stairRails.some(rail=>{
      const {a,b,dx,dz,radius}=rail;
      const t=segmentFraction(x,z,rail);
      const barHeight=a[1]+(b[1]-a[1])*t;
      return barHeight>height+.10 && barHeight<height+1.48
        && Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t)<radius;
    });
  }

  function segmentFraction(x,z,{a,dx,dz,length2}) {
    return Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/length2));
  }
  function hitsWall(x,z,height) {
    return campusGates?.blocks(x,z,height) || walls.some(wall=>{
      const {a,dx,dz,radius}=wall;
      const t=segmentFraction(x,z,wall);
      return Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t)<radius;
    });
  }
  function inWalkArea(x,z,area) {
    let inside=false;
    for (let i=0,j=area.length-1;i<area.length;j=i++) {
      const [ax,,az]=area[i], [bx,,bz]=area[j];
      if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
    }
    return inside;
  }
  function parkingHeight(x,z,height) {
    for (const quad of route.parkingSurfaces||[]) {
      if (!inWalkArea(x,z,quad)) continue;
      const [a,b,c,d]=quad;
      for (const [p,q] of [[b,c],[c,d]]) {
        const px=p[0]-a[0],pz=p[2]-a[2],qx=q[0]-a[0],qz=q[2]-a[2];
        const det=px*qz-pz*qx;
        if (!det) continue;
        const u=((x-a[0])*qz-(z-a[2])*qx)/det;
        const v=(px*(z-a[2])-pz*(x-a[0]))/det;
        if (u<-.0001 || v<-.0001 || u+v>1.0001) continue;
        const y=a[1]+u*(p[1]-a[1])+v*(q[1]-a[1]);
        if (Math.abs(y-height)<.25) return y;
      }
    }
  }
  function project(x, z, height, snap = false) {
    if (hitsWall(x,z,height) || ceremony?.solids.some(polygon=>
      height<polygon[0][1]-.18&&inWalkArea(x,z,polygon))) return;
    const homeArea=route.homeAreas?.find(polygon=>Math.abs(height-polygon[0][1])<.22&&inWalkArea(x,z,polygon));
    if (homeArea) {
      const [localX,,localZ]=positionInFrame(homeCollision,{x,y:height,z});
      if (route.homeObstacles.some(([left,right,back,front])=>
        localX>left&&localX<right&&localZ>back&&localZ<front)) return;
      return {x,z,y:homeArea[0][1],kind:"inside"};
    }
    const indoor=[...schoolPaths,...dormPaths,...homePaths].filter(path=>Math.min(path.a[1],path.b[1])<=height+.25
      && Math.max(path.a[1],path.b[1])>=height-.25);
    const area=route.areas?.find(polygon=>Math.abs(height-polygon[0][1])<.22&&inWalkArea(x,z,polygon));
    const landing=route.schoolLandingAreas?.find(polygon=>
      Math.abs(height-polygon[0][1])<.19&&inWalkArea(x,z,polygon));
    if (landing) {
      const y=landing[0][1]+.008;
      if (!hitsStairRail(x,z,y)) return {x,z,y,kind:"inside"};
    }
    let best;
    const candidates=[...indoor,...road];
    for (const entry of candidates) {
      const {a,b,dx,dz,radius,kind}=entry;
      const t=segmentFraction(x,z,entry);
      const mx = a[0] + dx*t, mz = a[2] + dz*t;
      const y=a[1]+(b[1]-a[1])*t+.008;
      if (Math.abs(y-height)>.25) continue;
      const distance = Math.hypot(x-mx,z-mz);
      if (!snap && distance>radius) continue;
      const edge = Math.max(0,distance-radius);
      const score=distance+Math.abs(y-height)*.60;
      if (!best || kind&&!best.kind || Boolean(kind)===Boolean(best.kind) && (edge<best.edge || (edge===best.edge && score<best.score))) {
        const blend = distance>radius ? radius/distance : 1;
        const px=mx+(x-mx)*blend, pz=mz+(z-mz)*blend;
        if ((snap&&hitsWall(px,pz,y)) || (kind&&hitsStairRail(px,pz,y))) continue;
        best = {x:px,z:pz,y,edge,score,kind,floor:entry.floor||0,
          uphillX:stairKinds.has(kind)?dx:0,uphillZ:stairKinds.has(kind)?dz:0};
      }
    }
    if (best?.kind && best.edge===0) return best;
    const parkingY=parkingHeight(x,z,height);
    if (parkingY!==undefined) return {x,z,y:parkingY};
    return area ? {x,z,y:area[0][1]} : best;
  }

  function worldTextureUVs(parser) {
    const {materials,meshes}=parser.json;
    return {
      name:"Qinghe world texture UVs",
      async beforeRoot() {
        for (const [index,material] of materials.entries()) {
          const texture=material.pbrMetallicRoughness?.baseColorTexture;
          if (!texture?.texCoord ||
              !(material.name?.startsWith("Flat 301 \u00b7 ") || material.name?.startsWith("television_02") ||
                material.name?.startsWith("Residence exterior ") ||
                material.name?.startsWith("Girls dormitory ") ||
                material.name?.startsWith("Town civic ") ||
                material.name?.startsWith("Campus ceremony ") ||
                material.name?.startsWith("Campus basketball "))) continue;
          // Blender's merged meshes can lose the active UV index. The trial's
          // glTF loader reads base color from channel zero, so restore it there.
          const primitives=meshes.flatMap(mesh=>mesh.primitives).filter(primitive=>primitive.material===index);
          for (const primitive of primitives) {
            const attributes=primitive.attributes;
            const declared=attributes[`TEXCOORD_${texture.texCoord}`];
            if (declared!==undefined) {
              attributes.TEXCOORD_0=declared;
              continue;
            }
            for (const [key,id] of Object.entries(attributes)) {
              if (!key.startsWith("TEXCOORD_")) continue;
              const data=await parser.getDependency("accessor",id);
              let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
              for (let i=0;i<data.count;i++) {
                const x=data.getX(i), y=data.getY(i);
                minX=Math.min(minX,x); maxX=Math.max(maxX,x);
                minY=Math.min(minY,y); maxY=Math.max(maxY,y);
              }
              if (maxX-minX>.001 && maxY-minY>.001) {
                attributes.TEXCOORD_0=id;
                break;
              }
            }
          }
          delete texture.texCoord;
        }
      }
    };
  }

  function loadAsset(name) {
    return new Promise((resolve,reject) => {
      let content = window.QingheAssets?.[name];
      if (Array.isArray(content)) content=content.join("");
      if (!content) { reject(new Error(name+" 资源缺失")); return; }
      const binary = atob(content);
      const bytes = new Uint8Array(binary.length);
      for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
      const loader=new T.GLTFLoader();
      if (name==="world" || name==="ceremony") loader.register(worldTextureUVs);
      loader.parse(bytes.buffer,"",resolve,reject);
    });
  }

  function addCharacter(asset) {
    const group = new T.Group();
    group.add(asset.scene);
    scene.add(group);
    const mixer = new T.AnimationMixer(asset.scene);
    const idle = asset.animations.find(clip => clip.name==="Idle");
    const walk = asset.animations.find(clip => clip.name==="Walk");
    if (!idle || !walk) throw new Error("人物模型缺少试玩动作");
    const clips = { idle:mixer.clipAction(idle), walk:mixer.clipAction(walk) };
    for (const [key,label] of [["up","StairsUp"],["down","StairsDown"]]) {
      const clip=asset.animations.find(item=>item.name===label);
      clips[key]=clip?mixer.clipAction(clip):clips.walk;
    }
    const actions={
      sitDown:"SitDown", sit:"SitIdle", sitUp:"SitUp", wave:"Wave",
      pass:"PassItem", receive:"ReceiveItem", climbUp:"ClimbUp", climbDown:"ClimbDown",
      lieDown:"LieDown", lie:"LieIdle", lieUp:"LieUp", eat:"EatNoodles",
      phone:"UsePhone", deskIdle:"DeskIdle", write:"Write", cards:"PlayCards",
      wash:"Wash", sneak:"SneakWalk", snack:"SneakSnack", pickup:"PickUpFloor",
    };
    for (const [key,label] of Object.entries(actions)) {
      const clip=asset.animations.find(item=>item.name===label);
      if (!clip) continue;
      const action=clips[key]=mixer.clipAction(clip);
      if (!["sit","lie","deskIdle","sneak"].includes(key)) {
        action.setLoop(T.LoopOnce,1);
        action.clampWhenFinished=true;
      }
    }
    clips.idle.play();
    const mark = new T.Mesh(new T.CircleGeometry(.29,24),
      new T.MeshBasicMaterial({color:0x241c18,transparent:true,opacity:.19,depthWrite:false}));
    mark.rotation.x=-Math.PI/2;
    mark.position.y=.012;
    group.add(mark);
    const actor={group,model:asset.scene,mixer,clips,motion:"idle",kind:null,stairMotion:null,wantsStand:false,sneaking:false};
    mixer.addEventListener("finished",({action})=>{
      if (action!==clips[actor.motion]) return;
      if (classroomActions?.finish(actor) || dormActions?.finish(actor)) return;
      if (actor.motion==="sitDown") {
        playMotion(actor,actor.wantsStand?"sitUp":"sit");
        actor.wantsStand=false;
      } else if (actor.motion==="sitUp" || actor.motion==="wave") playMotion(actor,"idle");
    });
    cast.push(actor);
  }

  function seated(actor) {
    return actor.motion==="sitDown" || actor.motion==="sit" || actor.motion==="sitUp";
  }

  function sitDown(actor) {
    if (!seated(actor) && !stairKinds.has(actor.kind) && actor.clips.sitDown && actor.clips.sit && actor.clips.sitUp) {
      playMotion(actor,"sitDown");
    }
  }

  function standUp(actor) {
    if (actor.motion==="sitDown") actor.wantsStand=true;
    if (actor.motion==="sit") playMotion(actor,"sitUp");
  }

  function framePoint(frame,x,z,height) {
    const [ox,oy,oz]=frame.origin;
    const ux=frame.right[0]-ox, uy=frame.right[1]-oy, uz=frame.right[2]-oz;
    const vx=frame.depth[0]-ox, vy=frame.depth[1]-oy, vz=frame.depth[2]-oz;
    return new T.Vector3(ox+ux*x+vx*z,oy+uy*x+vy*z+height,oz+uz*x+vz*z);
  }
  function registerSeat(frame,x,z,height,faces,label) {
    const p=framePoint(frame,x,z,height);
    const ux=frame.right[0]-frame.origin[0], uz=frame.right[2]-frame.origin[2];
    const vx=frame.depth[0]-frame.origin[0], vz=frame.depth[2]-frame.origin[2];
    seats.push({x:p.x,y:p.y,z:p.z,yaw:Math.atan2(faces[0]*ux+faces[1]*vx,faces[0]*uz+faces[1]*vz),label});
  }
  function buildSeats() {
    if (!dormCollision || !schoolCollision) return;
    registerSeat(dormCollision,11.61,7.47,.158,[1,0],"宿舍窄桌凳");
    for (const x of [.83,2.30,3.77]) for (const z of [39.72,41.24,42.76,44.28,45.80]) {
      registerSeat(schoolCollision,x,z,0,[-1,0],"教室椅子");
    }
    registerSeat(schoolCollision,37.62,42.77,0,[0,1],"广播室椅子");
    registerSeat(schoolCollision,39.69,42.77,0,[0,1],"广播室椅子");
  }
  function nearSeat(actor) {
    const p=actor.group.position;
    let best=null,bestDistance=1e9;
    for (const seat of seats) {
      const distance=Math.hypot(p.x-seat.x,p.z-seat.z);
      if (distance<.92 && Math.abs(p.y-seat.y)<.62 && distance<bestDistance) {
        best=seat;
        bestDistance=distance;
      }
    }
    return best;
  }
  function sitOn(actor,seat) {
    actor.group.position.set(seat.x,seat.y,seat.z);
    actor.group.rotation.y=seat.yaw;
    sitDown(actor);
  }

  function enterFirstPerson() {
    if (clock.firstPerson || clock.overview || clock.browsing || clock.dialogue>=0
        || dormActions?.active() || classroomActions?.active() || !cast.length) return;
    clock.firstPerson=true;
    fpYaw=cameraYaw;
    fpPitch=0;
    controls.clear();
    $("fp-note").hidden=false;
    const view=$("view");
    if (view.requestPointerLock) {
      try { view.requestPointerLock(); } catch (error) { /* drag-look still works */ }
    }
  }
  function exitFirstPerson() {
    if (!clock.firstPerson) return;
    clock.firstPerson=false;
    fpDrag=null;
    cameraYaw=fpYaw;
    $("fp-note").hidden=true;
    if (document.pointerLockElement) document.exitPointerLock();
    for (const actor of cast) actor.model.visible=true;
  }
  function firstPersonLook(dx,dy) {
    fpYaw-=dx*.0025;
    fpPitch=T.MathUtils.clamp(fpPitch-dy*.0025,-1.15,1.15);
  }

  function setMotion(actor,moving) {
    if (dormActions?.active() || classroomActions?.active() || seated(actor) || (actor.motion==="wave" && !moving)) return;
    const walk=actor.sneaking && actor.kind==="dorm" && actor.clips.sneak?"sneak":"walk";
    playMotion(actor,moving?(actor.stairMotion||walk):"idle");
  }

  function playMotion(actor,name) {
    if (actor.motion===name || !actor.clips[name]) return;
    if (actor.clips[actor.motion]!==actor.clips[name]) {
      actor.clips[actor.motion].fadeOut(.15);
      actor.clips[name].reset().fadeIn(.15).play();
    }
    actor.motion=name;
  }
  function setPosition(actor,p) {
    actor.group.position.set(p.x,p.y,p.z);
    actor.kind=p.kind;
    actor.floor=p.floor||0;
  }
  function turn(actor,x,z,dt) {
    const yaw=Math.atan2(x,z);
    const delta=Math.atan2(Math.sin(yaw-actor.group.rotation.y),Math.cos(yaw-actor.group.rotation.y));
    actor.group.rotation.y+=delta*Math.min(1,dt*15);
  }
  function displace(actor,dx,dz) {
    const p=actor.group.position;
    const step=project(p.x+dx,p.z+dz,p.y)
      || (dx&&project(p.x+dx,p.z,p.y))
      || (dz&&project(p.x,p.z+dz,p.y));
    if (!step) return false;
    actor.stairMotion=stairKinds.has(step.kind)
      ? ((step.x-p.x)*step.uphillX+(step.z-p.z)*step.uphillZ>=0?"up":"down") : null;
    setPosition(actor,step);
    return true;
  }
  function spawnAt(index) {
    if (!cast.length) return;
    exitFirstPerson();
    classroomActions?.reset();
    dormActions?.reset(false);
    if (clock.browsing) setBrowsing(false);
    const {position:[x,y,z],aim:[tx,,tz]}=route.places[index];
    cameraYaw=Math.atan2(tx-x,tz-z)+(index===0?Math.PI*.64:0);
    for (const [i,actor] of cast.entries()) {
      const side=i?1:-1;
      setPosition(actor,project(x+Math.cos(cameraYaw)*side*.45,z-Math.sin(cameraYaw)*side*.45,y,true)
        || project(x,z,y,true));
      actor.group.rotation.y=cameraYaw+Math.PI;
      actor.wantsStand=false;
      actor.sneaking=false;
      playMotion(actor,"idle");
    }
    controls.clear();
    trail.length=0;
    clock.dialogue=-1;
    $("dialog").hidden=true;
    setOverview(false);
    cameraFollow(1);
  }
  function updateViewDistance() {
    const {overview,browsing}=clock;
    scene.fog.near=overview?3600:browsing?142:43;
    scene.fog.far=overview?5000:browsing?420:164;
    camera.near=overview?36:.10;
    camera.far=overview?5500:browsing?600:220;
    camera.updateProjectionMatrix();
  }
  function setOverview(active) {
    if (active) exitFirstPerson();
    if (active && clock.browsing) setBrowsing(false);
    clock.overview=active;
    controls.clear();
    $("overview").setAttribute("aria-pressed",String(active));
    $("overview").textContent=active?"返回跟随 · M":"全镇总览 · M";
    updateViewDistance();
    if (!active) cameraFollow(1);
    renderTalkPrompt();
  }
  function setBrowsing(on) {
    if (cast.length!==2 || clock.browsing===on) return;
    if (on) exitFirstPerson();
    if (on && clock.overview) setOverview(false);
    clock.browsing=on;
    if (on) for (const actor of cast) actor.model.visible=true;
    updateViewDistance();
    controls.clear();
    drag=null;
    if (clock.dialogue>=0) $("dialog").hidden=on;
    $("stage").dataset.mode=on?"browse":"walk";
    $("browse").setAttribute("aria-pressed",String(on));
    $("browse").textContent=on?"返回角色 · B":"自由浏览 · B";
    $("viewpoints").hidden=!on;
    $("browse-help").hidden=!on;
    $("walk-help").hidden=on;
    $("places").hidden=on;
    $("reference").hidden=true;
    $("sit").hidden=true;
    $("reference-toggle").setAttribute("aria-pressed","false");
    $("reference-toggle").textContent="显示 2D 底图";
    if (on) {
      camera.rotation.reorder("YXZ");
    } else {
      $("viewpoint").value="";
      $("reference-toggle").disabled=true;
      camera.fov=48;
      camera.updateProjectionMatrix();
      cameraFollow(1);
    }
    renderTalkPrompt();
  }

  function applyView(value) {
    const view=value===""?null:route.views?.[Number(value)];
    $("reference-toggle").disabled=!view?.image;
    $("reference").hidden=true;
    $("reference-toggle").setAttribute("aria-pressed","false");
    $("reference-toggle").textContent="显示 2D 底图";
    if (!view || !clock.browsing) return;
    updateViewDistance();
    const elevation = view.eye[1] - view.target[1];
    if (elevation > 150) {
      // Keep the district legible from its high comparison cameras.
      const distance = Math.hypot(...view.eye.map((value, axis) => value - view.target[axis]));
      scene.fog.near = distance * 1.32;
      scene.fog.far = distance * 1.85;
    }
    controls.clear();
    camera.position.fromArray(view.eye);
    camera.lookAt(...view.target);
    camera.rotation.reorder("YXZ");
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(view.fov*.5))/camera.aspect));
    camera.updateProjectionMatrix();
    if (view.image) $("reference-img").src="../../"+view.image;
    else $("reference-img").removeAttribute("src");
    $("reference-img").alt=view.name+"的 2D 场景底图";
    $("reference-caption").textContent=view.note || view.name+" · 2D 底图";
  }

  function fly(dt) {
    const distance=(controls.has("ShiftLeft")||controls.has("ShiftRight")?16:4.6)*dt;
    const forward=+controls.has("ArrowUp")-+controls.has("ArrowDown");
    const right=+controls.has("ArrowRight")-+controls.has("ArrowLeft");
    const rise=+controls.has("KeyR")-+controls.has("KeyF");
    if (forward || right || rise) {
      const movement=new T.Vector3(right,0,-forward).applyQuaternion(camera.quaternion);
      movement.y+=rise;
      camera.position.addScaledVector(movement.normalize(),distance);
      confineCamera();
    }
  }

  function confineCamera() {
    const [nw,se]=route.bounds;
    camera.position.x=T.MathUtils.clamp(camera.position.x,nw[0]-60,se[0]+60);
    camera.position.z=T.MathUtils.clamp(camera.position.z,nw[2]-60,se[2]+60);
    camera.position.y=T.MathUtils.clamp(camera.position.y,-6,160);
  }

  function select(index) {
    clock.active=index;
    trail.length=0;
    for (const [i,id] of ids.entries()) $(id).setAttribute("aria-pressed",String(index===i));
    renderTalkPrompt();
  }

  function positionInFrame({origin,right,depth},p) {
    const x=p.x-origin[0], z=p.z-origin[2];
    const along=axis=>{
      const dx=axis[0]-origin[0], dz=axis[2]-origin[2];
      return (x*dx+z*dz)/Math.hypot(dx,dz);
    };
    return [along(right),p.y-origin[1],along(depth)];
  }
  function frameFraction(frame,from,to) {
    if (!frame) return 1;
    const a=positionInFrame(frame,from), b=positionInFrame(frame,to), delta=b.map((v,i)=>v-a[i]);
    const {cameraBoxes}=frame;
    let fraction=1;
    for (const [lo,hi] of cameraBoxes) {
      let enter=0, leave=fraction;
      for (let i=0;i<3;i++) {
        const min=lo[i]-.07, max=hi[i]+.07;
        if (Math.abs(delta[i])<.00001) {
          if (a[i]<min||a[i]>max) { leave=-1; break; }
          continue;
        }
        const t0=(min-a[i])/delta[i], t1=(max-a[i])/delta[i];
        enter=Math.max(enter,Math.min(t0,t1));
        leave=Math.min(leave,Math.max(t0,t1));
        if (leave<enter) break;
      }
      if (enter>0&&leave>=enter) fraction=Math.min(fraction,enter);
    }
    return fraction;
  }

  function schoolCameraFraction(from,to) {
    return Math.min(frameFraction(schoolCollision,from,to),frameFraction(dormCollision,from,to),
      frameFraction(homeCollision,from,to),frameFraction(route.clinicCollision,from,to));
  }

  function cameraFollow(factor) {
    if (clock.browsing) return;
    for (const actor of cast) actor.model.visible=true;
    if (clock.overview) {
      const [nw,se]=route.bounds;
      const x=(nw[0]+se[0])*.5,z=(nw[2]+se[2])*.5;
      const height=Math.max(se[2]-nw[2],(se[0]-nw[0])/camera.aspect)*1.04;
      camera.position.set(x,height,z+height*.30);
      camera.lookAt(x,0,z);
      return;
    }
    if (clock.firstPerson) {
      const actor=cast[clock.active];
      for (const other of cast) other.model.visible=other!==actor;
      const eye=actor.group.position.clone();
      eye.y+=seated(actor)?1.17:1.56;
      const direction=new T.Vector3(
        Math.sin(fpYaw)*Math.cos(fpPitch),
        Math.sin(fpPitch),
        Math.cos(fpYaw)*Math.cos(fpPitch));
      camera.position.copy(eye);
      camera.lookAt(eye.clone().add(direction));
      camera.updateMatrixWorld();
      cameraYaw=fpYaw;
      screenUp=new T.Vector3(Math.sin(fpYaw),0,Math.cos(fpYaw));
      screenRight=new T.Vector3(-Math.cos(fpYaw),0,Math.sin(fpYaw));
      return;
    }
    const shot=classroomActions?.shot() || dormActions?.shot();
    if (shot) {
      camera.position.copy(shot.eye);
      camera.lookAt(shot.look);
      camera.updateMatrixWorld();
      return;
    }
    const actor=cast[clock.active], focus=actor.group.position;
    const forward=new T.Vector3(Math.sin(cameraYaw),0,Math.cos(cameraYaw));
    const behind=actor.kind?1.87:7.35;
    const eye=focus.clone().addScaledVector(forward,-behind);
    eye.y+=actor.kind?2.27:4.55;
    const target=focus.clone().addScaledVector(forward,actor.kind ? .55 : 1.35);
    target.y+=actor.kind ? .94 : 1;
    if (actor.kind) {
      const anchor=focus.clone().add(new T.Vector3(0,1.48,0));
      const room=schoolCameraFraction(anchor,eye);
      if (room<.46) {
        eye.copy(anchor);
        target.copy(anchor).addScaledVector(forward,1.1);
        target.y-=.19;
        actor.model.visible=false;
      } else if (room<1) {
        eye.lerpVectors(anchor,eye,Math.max(0,room-.07));
      }
      camera.position.copy(eye);
    } else {
      camera.position.lerp(eye,factor);
    }
    camera.lookAt(target);
    camera.updateMatrixWorld();
    screenUp=new T.Vector3(Math.sin(cameraYaw),0,Math.cos(cameraYaw));
    screenRight=new T.Vector3(-Math.cos(cameraYaw),0,Math.sin(cameraYaw));
  }

  function map() {
    const canvas=$("map"), ctx=canvas.getContext("2d");
    const [nw,se]=route.bounds;
    const scale=Math.min(116/(se[0]-nw[0]),126/(se[2]-nw[2]));
    const x0=(canvas.width-(se[0]-nw[0])*scale)/2;
    const y0=(canvas.height-(se[2]-nw[2])*scale)/2;
    const xy=p=>[x0+(p[0]-nw[0])*scale,y0+(p[2]-nw[2])*scale];
    function dot(context,p,size,color) {
      context.beginPath();
      context.arc(...xy(p),size,0,Math.PI*2);
      context.fillStyle=color;
      context.fill();
    }
    if (!mapLayer) {
      mapLayer=document.createElement("canvas");
      mapLayer.width=canvas.width;
      mapLayer.height=canvas.height;
      const backing=mapLayer.getContext("2d");
      backing.lineJoin="round";
      backing.lineCap="round";
      for (const {points,halfWidth} of route.roads) {
        backing.beginPath();
        for(const [i,p] of points.entries()) i ? backing.lineTo(...xy(p)) : backing.moveTo(...xy(p));
        backing.strokeStyle=halfWidth>3?"#b6b69e":"#747f6b";
        backing.lineWidth=halfWidth>3?1.7:1;
        backing.stroke();
      }
      for (const place of route.places) dot(backing,place.position,2.6,"#dcb27a");
    }
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(mapLayer,0,0);
    for (const [i,{group:{position:p}}] of cast.entries()) dot(ctx,[p.x,p.y,p.z],i===clock.active?3.4:2.6,i?"#e6a58c":"#b4ddd8");
  }

  function labelArea() {
    const actor=cast[clock.active], player=actor.group.position;
    const districts=route.places.map(place=>({name:place.name,d:Math.hypot(player.x-place.position[0],player.z-place.position[2])}));
    const near=districts.reduce((a,b)=>a.d<b.d?a:b);
    const floors={1:"一",2:"二",3:"三"};
    const schoolFloor=Math.max(1,Math.round((player.y-schoolCollision.origin[1])/3.55)+1);
    const inside=actor.kind==="dormstairs"?"男生宿舍 · 楼梯":
      actor.kind==="dorm"?"男生宿舍 · "+(floors[actor.floor]||"一")+"层":
      actor.kind==="labstairs"?"实验楼 · 楼梯":
      actor.kind==="lab"?"实验楼 · "+(floors[actor.floor]||"一")+"层":
      actor.kind==="stairs"?"教学楼 · 楼梯":
      actor.kind?"教学楼 · "+schoolFloor+" 楼":null;
    const text=clock.browsing?"青禾 · 自由浏览":clock.overview?"青禾 · 全镇总览":inside||
      (near.d<42?"青禾 · "+near.name:"青禾 · 镇上");
    if ($("district").textContent!==text) $("district").textContent=text;
    const objective=stairKinds.has(actor.kind)?"顺着台阶走，到转角后沿下一段楼梯继续。":
      actor.kind==="dorm"?"寝室里是上下铺和一张共用的窄桌。门厅的值班室有人守着。":
      actor.kind==="lab"?(actor.floor>1?"楼上是物理教室和标本室，铁架台上架着滑轮。":
        "楼下是化学教室，实验台上有水槽和酒精灯，隔壁是放药品的准备室。"):
      actor.kind==="inside"&&schoolFloor===2?"这一层是教师办公室，男女厕分别从走廊进入。":
      actor.kind?"走廊通向教室，沿楼梯可以换楼层。":"从教学楼出发。沿街可以走到桥头和碎石岸。";
    if ($("objective").textContent!==objective) $("objective").textContent=objective;
  }

  const closeEnough=()=>{
    const {x,z}=cast[clock.active].group.position;
    return Math.hypot(x-route.lookout[0],z-route.lookout[2])<2;
  };
  function renderTalkPrompt() {
    if (cast.length===2) textbook?.update(cast[clock.active],!clock.overview && !clock.browsing && clock.dialogue<0 && !dormActions?.active() && !classroomActions?.active());
    $("talk").hidden=cast.length!==2 || clock.overview || clock.browsing || clock.dialogue>=0 || !closeEnough();
  }
  function renderSeatPrompt() {
    const actor=cast[clock.active], button=$("sit");
    const seat=actor && !clock.overview && !clock.browsing && clock.dialogue<0
      && !dormActions?.active() && !classroomActions?.active() ? nearSeat(actor) : null;
    button.hidden=!seat;
    if (seat) button.textContent=(seated(actor)?"起身 · C":"坐下 · C");
  }
  const lines=[["朱里","原来桥边还有条小路。我以前每次走到桥头，就直接回去了。"],
               ["和臣","刚才在桥上还听见车声。下来这两步，就只听见水了。"],
               ["朱里","那先坐一会儿吧。回去的时候，我认得路了。"]];
  function interact() {
    if (!cast.length || classroomActions?.active()) return;
    if (clock.dialogue<0 && textbook?.open()) return;
    if (clock.dialogue<0 && !closeEnough()) return;
    controls.clear();
    if (++clock.dialogue===lines.length) {
      clock.dialogue=-1;
      clock.chatted=true;
      $("dialog").hidden=true;
      $("objective").textContent="在水边坐了一会儿。可以沿来路走回桥头。";
    } else {
      const [name,text]=lines[clock.dialogue];
      if (clock.dialogue===lines.length-1) cast.forEach(sitDown);
      $("speaker").textContent=name;
      $("line").textContent=text;
      $("dialog").hidden=false;
    }
    renderTalkPrompt();
  }

  function frame(time) {
    const dt=Math.min(.08,(time-(clock.time||time))/1000);
    clock.time=time;
    campusGates?.update(dt,cast,clock.active,!clock.browsing && !clock.overview && clock.dialogue<0);
    if (clock.browsing) {
      classroomActions?.update(cast[clock.active],false);
      dormActions?.update(cast[clock.active],false);
      fly(dt);
      map();
      labelArea();
      renderer.render(scene,camera);
      requestAnimationFrame(frame);
      return;
    }
    const lead=cast[clock.active], follower=cast[1-clock.active];
    if (!clock.overview && clock.dialogue<0) {
      cameraYaw+=(+controls.has("KeyX")-+controls.has("KeyZ"))*dt*1.65;
    }
    const quick=controls.has("ShiftLeft")||controls.has("ShiftRight");
    const speed=lead.kind?(stairKinds.has(lead.kind)?1.48:lead.sneaking ? .66 : 2.16):(quick?5.55:3.35);
    const px=+controls.has("ArrowRight")-+controls.has("ArrowLeft");
    const py=+controls.has("ArrowUp")-+controls.has("ArrowDown");
    const moving=!clock.overview && clock.dialogue<0 && !classroomActions?.active() && (px||py);
    if (moving) {
      if (dormActions?.active()) dormActions.exit();
      else standUp(lead);
    }
    if (moving && !dormActions?.active() && !seated(lead)) {
      const move=screenRight.clone().multiplyScalar(px).addScaledVector(screenUp,py).normalize();
      const ok=displace(lead,move.x*dt*speed,move.z*dt*speed);
      if (ok) {
        turn(lead,move.x,move.z,dt);
        standUp(follower);
      }
      setMotion(lead,ok);
    } else setMotion(lead,false);
    const leadPosition=lead.group.position;
    if (!trail.length || trail[trail.length-1].distanceTo(leadPosition)>.20) {
      trail.push(leadPosition.clone());
    }
    const f=follower.group.position;
    while(trail.length>1 && trail[0].distanceTo(f)<.27) trail.shift();
    const target=trail[0];
    const offset=target.clone().sub(f).setY(0);
    const gap=offset.length();
    let following=false;
    if (!clock.overview && clock.dialogue<0 && !dormActions?.active() && !classroomActions?.active() && !seated(follower) && leadPosition.distanceTo(f)>1.43 && gap>.025) {
      offset.normalize();
      const followSpeed=stairKinds.has(follower.kind)?1.56:follower.kind?2.28:speed+.45;
      const step=Math.min(dt*followSpeed,gap);
      following=displace(follower,offset.x*step,offset.z*step);
      if (following) turn(follower,offset.x,offset.z,dt);
    }
    setMotion(follower,following);
    for (const actor of cast) actor.mixer.update(dt*(quick&&!actor.kind&&actor.motion==="walk"?1.55:1));
    classroomActions?.update(lead,!clock.overview && clock.dialogue<0 && !dormActions?.active() && $("talk").hidden);
    dormActions?.update(lead,!clock.overview && clock.dialogue<0 && !classroomActions?.active());
    cameraFollow(Math.min(1,dt*5.8));
    renderTalkPrompt();
    renderSeatPrompt();
    map();
    labelArea();
    renderer.render(scene,camera);
    requestAnimationFrame(frame);
  }

  function resize() {
    const width=innerWidth,height=innerHeight;
    renderer.setSize(Math.max(1,Math.round(width*.78)),Math.max(1,Math.round(height*.78)),false);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
  }

  async function boot() {
    if (!T || !route) throw new Error("试玩资源未能读取");
    renderer=new T.WebGLRenderer({canvas:$("view"),antialias:true});
    renderer.outputEncoding=T.sRGBEncoding;
    scene=new T.Scene();
    scene.background=new T.Color(0xc4d6cf);
    scene.fog=new T.Fog(0xc4d6cf,39,112);
    camera=new T.PerspectiveCamera(48,1,.10,4000);
    updateViewDistance();
    const sun=new T.DirectionalLight(0xffe2bd,.67);
    sun.position.set(-21,31,14);
    scene.add(sun,new T.HemisphereLight(0xf0f4e4,0x868675,.67));
    const scenery = ["world", ...(ceremony ? ["ceremony"] : []), ...(townInfill ? ["townInfill"] : []),
                     ...(shopSigns ? ["shopSigns"] : [])];
    const [environments,people]=await Promise.all([
      Promise.all(scenery.map(loadAsset)),
      Promise.all(ids.map(loadAsset)),
    ]);
    scene.add(...environments.map(model=>model.scene));
    campusGates=window.createCampusGates(T,scene,route.campusGates||[]);
    people.forEach(addCharacter);
    dormActions=window.createQingheDormActions(T,scene,dormCollision,cast,playMotion,trail);
    textbook=window.createQingheTextbook(T,scene,schoolCollision,controls);
    route.places.push(textbook.place);
    classroomActions=window.createQingheClassroomActions(T,scene,schoolCollision,controls,playMotion,trail);
    for (const {kind,halfWidth,points} of classroomActions.paths) {
      for (let i=1;i<points.length;i++) schoolPaths.push({...segment(points[i-1],points[i],halfWidth),kind});
    }
    resize();
    buildSeats();
    spawnAt(0);
    $("overview").disabled=false;
    $("browse").disabled=false;
    for (const [i,view] of (route.views||[]).entries()) {
      const option=document.createElement("option");
      option.value=String(i);
      option.textContent=view.name;
      $("viewpoint").append(option);
    }
    for (const [i,place] of route.places.entries()) {
      const button=document.createElement("button");
      button.type="button";
      button.textContent=place.name;
      button.onclick=()=>spawnAt(i);
      $("places").append(button);
    }
    window.addEventListener("resize",resize);
    window.addEventListener("blur",()=>controls.clear());
    $("load").hidden=true;
    $("stage").dataset.ready="true";
    requestAnimationFrame(frame);
  }

  document.addEventListener("keydown", event => {
    if (cast.length!==2) return;
    if (textbook?.handleKey(event)) return;
    if (classroomActions?.active()) {
      event.preventDefault();
      return;
    }
    if (event.code==="KeyJ" && !event.repeat && !clock.browsing && !clock.overview && clock.dialogue<0 && !dormActions?.active()) {
      if (clock.firstPerson) exitFirstPerson();
      if (classroomActions?.request(cast[clock.active])) event.preventDefault();
      return;
    }
    if (event.code==="KeyF" && !event.repeat && !clock.browsing && !clock.overview) {
      event.preventDefault();
      if (clock.firstPerson) exitFirstPerson();
      else enterFirstPerson();
      return;
    }
    const code=keyMap[event.code]||event.code;
    if (movementKeys.includes(code) || ["ShiftLeft","ShiftRight","KeyZ","KeyX","KeyR","KeyF"].includes(code)) {
      event.preventDefault();
      if (!clock.overview && clock.dialogue<0) controls.add(code);
    } else if ((code==="KeyB" || code==="Escape" && clock.browsing) && !event.repeat) {
      event.preventDefault();
      dormActions?.reset(true);
      setBrowsing(!clock.browsing);
    } else if (code==="KeyH" && !event.repeat) {
      const actor=cast[clock.active];
      if (!clock.overview && !clock.browsing && clock.dialogue<0 && !dormActions?.active()
          && actor.kind==="dorm" && actor.clips.sneak) {
        event.preventDefault();
        actor.sneaking=!actor.sneaking;
      }
    } else if (code==="KeyG" && !event.repeat) {
      event.preventDefault();
      if (clock.firstPerson) exitFirstPerson();
      requestDormAction();
    } else if ((code==="KeyC" || code==="KeyV") && !event.repeat) {
      if (clock.overview || clock.browsing || clock.dialogue>=0) return;
      event.preventDefault();
      if (dormActions?.active()) {
        if (code==="KeyC") dormActions.exit();
        return;
      }
      const actor=cast[clock.active];
      if (code==="KeyC" && actor.motion==="sit") standUp(actor);
      if (actor.motion==="idle" && !movementKeys.some(key=>controls.has(key))) {
        if (code==="KeyC") {
          const seat=nearSeat(actor);
          if (seat) sitOn(actor,seat);
        } else if (!stairKinds.has(actor.kind) && actor.clips.wave) playMotion(actor,"wave");
      }
    } else if (code==="KeyM" && !event.repeat) {
      dormActions?.reset(true);
      setOverview(!clock.overview);
    } else if (code==="Escape" && clock.firstPerson) {
      event.preventDefault();
      exitFirstPerson();
    } else if (code==="KeyE" || code==="Escape" && clock.dialogue>=0) {
      if (!event.repeat) {
        event.preventDefault();
        interact();
      }
    } else if (!event.repeat && clock.dialogue<0 && !dormActions?.active() && (code==="KeyQ" || (code==="Tab" && !event.shiftKey && event.target===document.body))) {
      event.preventDefault();
      select(1-clock.active);
    }
  });
  document.addEventListener("keyup", event=>controls.delete(keyMap[event.code]||event.code));
  for(const button of document.querySelectorAll("[data-key]")) {
    button.addEventListener("pointerdown", event=>{
      button.setPointerCapture(event.pointerId);
      if(clock.dialogue<0) controls.add(button.dataset.key);
    });
    button.addEventListener("lostpointercapture",()=>controls.delete(button.dataset.key));
  }
  ids.forEach((id,i)=>$(id).onclick=()=>{if(cast.length===2 && clock.dialogue<0 && !dormActions?.active() && !classroomActions?.active()) select(i);});
  $("view").addEventListener("pointerdown",event=>{
    if (clock.firstPerson) {
      if (event.button!==0) return;
      if ($("view").requestPointerLock) {
        try { $("view").requestPointerLock(); } catch (error) { /* drag-look fallback */ }
      }
      fpDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
      $("view").setPointerCapture(event.pointerId);
      return;
    }
    if (!clock.browsing || event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    $("view").setPointerCapture(event.pointerId);
  });
  $("view").addEventListener("pointermove",event=>{
    if (clock.firstPerson) {
      if (document.pointerLockElement===$("view")) return;
      if (fpDrag?.id===event.pointerId) {
        firstPersonLook(event.clientX-fpDrag.x,event.clientY-fpDrag.y);
        fpDrag.x=event.clientX;
        fpDrag.y=event.clientY;
      }
      return;
    }
    if (drag?.id!==event.pointerId || !clock.browsing) return;
    camera.rotation.y-=(event.clientX-drag.x)*.004;
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(event.clientY-drag.y)*.004,-1.545,1.545);
    drag.x=event.clientX;
    drag.y=event.clientY;
  });
  document.addEventListener("mousemove",event=>{
    if (clock.firstPerson && document.pointerLockElement===$("view")) {
      firstPersonLook(event.movementX||0,event.movementY||0);
    }
  });
  document.addEventListener("pointerlockchange",()=>{
    if (clock.firstPerson && !document.pointerLockElement) exitFirstPerson();
  });
  $("view").addEventListener("lostpointercapture",()=>{drag=null;fpDrag=null;});
  $("view").addEventListener("wheel",event=>{
    if (!clock.browsing) return;
    event.preventDefault();
    camera.translateZ(T.MathUtils.clamp(event.deltaY*.009,-3.2,3.2));
    confineCamera();
  },{passive:false});
  function requestDormAction() {
    if (cast.length!==2 || clock.overview || clock.browsing || clock.dialogue>=0
        || movementKeys.some(key=>controls.has(key))) return;
    const actor=cast[clock.active];
    if (!dormActions?.active() && actor.motion!=="idle") return;
    dormActions?.request(actor);
    dormActions?.update(actor,true);
  }
  $("dorm-action").onclick=requestDormAction;
  $("browse").onclick=()=>{
    if (classroomActions?.active()) return;
    dormActions?.reset(true);
    setBrowsing(!clock.browsing);
  };
  $("viewpoint").onchange=event=>applyView(event.target.value);
  $("reference-toggle").onclick=()=>{
    const shown=$("reference").hidden;
    $("reference").hidden=!shown;
    $("reference-toggle").setAttribute("aria-pressed",String(shown));
    $("reference-toggle").textContent=shown?"收起 2D 底图":"显示 2D 底图";
  };
  $("overview").onclick=()=>{
    if (classroomActions?.active()) return;
    dormActions?.reset(true);
    setOverview(!clock.overview);
  };
  $("class-action").onclick=()=>classroomActions?.request(cast[clock.active]);
  $("talk").onclick=interact;
  $("next").onclick=interact;
  $("reset").onclick=()=>{
    clock.dialogue=-1;
    clock.chatted=false;
    $("dialog").hidden=true;
    $("objective").textContent="从教学楼出发。沿街可以走到桥头和碎石岸。";
    spawnAt(0);
  };
  // 青禾镇初级中学食堂（assets/world3d/qinghe_canteen_interior.py 生成）：
  // 两个落点、相机盒，以及门口洗手池按 T 放水的小互动。重复运行只替换这一段。
  (function addCanteenNav(){
    if (!route) return;
    const canteenPlaces=[{"name":"食堂","position":[-270.2757,-2.7191,-97.8659],"aim":[-275.6107,-1.5191,-96.0859]},{"name":"食堂 · 打饭窗口","position":[-275.8392,-2.7191,-97.1546],"aim":[-276.2783,-1.4991,-96.9309]}];
    const canteenBoxes=[[[0.9682,0.15,14.6961],[1.285,3.07,19.4922]],[[0.9682,2.45,19.4921],[1.285,3.07,22.1322]],[[0.9682,0.15,22.1321],[1.285,3.07,24.8162]],[[0.9682,3.07,14.6961],[1.285,5.39,16.6322]],[[0.9682,3.07,16.6321],[1.285,3.2,18.2162]],[[0.9682,4.3,16.6321],[1.285,5.39,18.2162]],[[0.9682,3.07,18.2161],[1.285,5.39,22.6162]],[[0.9682,3.07,22.6161],[1.285,3.2,24.2002]],[[0.9682,4.3,22.6161],[1.285,5.39,24.2002]],[[0.9682,3.07,24.2001],[1.285,5.39,24.8162]],[[0.9682,0.15,14.6961],[2.4642,5.39,15.0131]],[[2.4642,0.15,14.6963],[3.9162,3.2,15.0133]],[[2.4642,4.3,14.6963],[3.9162,5.39,15.0133]],[[3.9162,0.15,14.6965],[5.0162,5.39,15.0134]],[[5.0162,0.15,14.6966],[6.4682,3.2,15.0136]],[[5.0162,4.3,14.6966],[6.4682,5.39,15.0136]],[[6.4682,0.15,14.6968],[11.2202,5.39,15.0142]],[[0.9682,0.15,24.4993],[11.2202,5.39,24.8174]],[[10.9034,0.15,14.6974],[11.2202,5.39,24.8174]],[[0.9576,0.0,14.6961],[1.285,0.87,19.4922]],[[0.9577,0.0,22.1321],[1.285,0.87,24.8162]],[[0.9682,0.0,14.6856],[11.2202,0.87,15.0142]],[[0.9682,0.0,24.4993],[11.2202,0.87,24.828]],[[10.9034,0.0,14.6974],[11.2308,0.87,24.8174]],[[0.9682,5.67,14.6961],[11.2202,6.6491,15.0142]],[[0.9418,6.6491,14.6697],[11.2466,6.7891,15.0406]],[[0.9682,5.67,24.4993],[11.2202,6.6491,24.8174]],[[0.9418,6.6491,24.4729],[11.2466,6.7891,24.8438]],[[0.9682,5.67,14.6961],[1.285,6.6491,24.8162]],[[0.9418,6.6491,14.6697],[1.3114,6.7891,24.8426]],[[10.9034,5.67,14.6974],[11.2202,6.6491,24.8174]],[[10.877,6.6491,14.6709],[11.2466,6.7891,24.8438]],[[1.285,0.15,15.013],[1.3008,1.57,19.4922]],[[1.285,0.15,22.1322],[1.3009,1.57,24.4994]],[[1.285,0.15,15.013],[6.9874,1.57,15.0295]],[[1.285,0.15,24.4835],[6.9874,1.57,24.5001]],[[6.9715,0.15,15.0137],[6.9874,1.57,15.5769]],[[6.9715,0.15,15.5769],[6.9874,1.17,16.9409]],[[6.9715,0.15,16.9409],[6.9874,1.57,17.2049]],[[6.9715,0.15,17.2049],[6.9874,1.17,18.5689]],[[6.9715,0.15,18.5689],[6.9874,1.57,18.8329]],[[6.9715,0.15,18.8329],[6.9874,1.17,20.1969]],[[6.9716,0.15,20.1969],[6.9874,1.57,20.4609]],[[6.9716,0.15,20.4609],[6.9874,1.17,21.8249]],[[6.9716,0.15,21.8249],[6.9874,1.57,22.0889]],[[6.9716,0.15,22.8809],[6.9874,1.57,23.1449]],[[6.9716,0.15,23.1449],[6.9874,1.15,24.2889]],[[6.9716,0.15,24.2889],[6.9874,1.57,24.5001]],[[7.1827,0.15,15.0137],[7.1986,1.77,22.0889]],[[7.1828,0.15,22.8809],[7.1986,1.77,23.1449]],[[7.1828,0.15,23.1449],[7.1986,1.15,24.2889]],[[7.1828,0.15,24.2889],[7.1986,1.77,24.5001]],[[7.1986,0.15,15.0137],[10.9034,1.77,15.03]],[[7.1986,0.15,24.4843],[10.9034,1.77,24.5006]],[[10.8875,0.15,15.0142],[10.9034,1.77,24.5006]],[[0.933,0.15,19.4393],[1.0562,2.47,19.5097]],[[0.933,0.15,19.5229],[1.0562,2.47,19.5934]],[[1.0562,0.15,19.4394],[1.3202,2.47,19.5098]],[[1.0562,0.15,19.5229],[1.3202,2.47,19.5934]],[[0.933,2.39,19.4393],[1.3202,2.49,22.185]],[[4.8402,1.57,24.4452],[5.5618,2.17,24.4911]],[[4.7874,1.51,24.4664],[5.6146,2.23,24.4911]],[[1.2955,1.67,15.7962],[1.3395,2.31,17.6442]],[[1.2894,1.62,15.7522],[1.3184,2.36,17.6882]],[[6.9328,2.37,19.6249],[6.9698,2.93,21.8249]],[[6.9187,2.31,15.6209],[6.9698,3.09,19.3169]],[[6.9522,2.26,15.5769],[6.9698,3.14,19.3609]],[[6.961,0.15,22.0625],[7.225,2.25,22.1065]],[[6.961,0.15,22.8633],[7.225,2.25,22.9073]],[[7.4098,1.85,19.3609],[7.445,2.31,20.4169]],[[7.4098,1.85,17.3369],[7.445,2.25,18.2169]],[[-0.5454,2.51,19.1224],[1.021,2.69,22.5017]],[[-0.6158,2.43,19.0871],[-0.475,2.71,22.5368]],[[0.9048,2.77,19.5801],[0.9858,3.47,22.0441]],[[0.4754,-0.01,19.3513],[1.0034,0.15,22.2729]],[[0.9136,1.43,15.7521],[0.977,2.25,17.3361]],[[0.9347,1.37,15.6993],[0.9814,2.31,17.3889]]];
    route.places=route.places||[];
    for (const place of canteenPlaces) {
      if (!route.places.some(item=>item.name===place.name)) route.places.push(place);
    }
    const frame=route.dormCollision;
    if (frame) {
      frame.cameraBoxes=frame.cameraBoxes||[];
      const seen=new Set(frame.cameraBoxes.map(box=>JSON.stringify(box)));
      for (const box of canteenBoxes) {
        const key=JSON.stringify(box);
        if (seen.has(key)) continue;
        frame.cameraBoxes.push(box);
        seen.add(key);
      }
    }

    // 门口洗手池：站到池子前面按 T 放水，再按一次关掉；点提示也行。
    // scene 要等 boot() 里建好，所以水的网格延迟到第一次 tick 再建。
    const WASH_SPOT=[-268.3715,-2.7191,-95.8732];
    const WASH_TAPS=[[-269.0079,-1.6791,-96.2403],[-268.8082,-1.6791,-95.8482],[-268.6084,-1.6791,-95.4562],[-268.4087,-1.6791,-95.0642]];
    const washState={on:false};
    const splashes=[];
    let water=null;
    function buildWater(){
      if (water || !scene) return;
      water=new T.Group();
      water.name="canteen wash water";
      const jetMaterial=new T.MeshBasicMaterial({color:0xa8dcea,transparent:true,opacity:.62,depthWrite:false});
      const splashMaterial=new T.MeshBasicMaterial({color:0xdff2f4,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide});
      for (const tap of WASH_TAPS) {
        const jet=new T.Mesh(new T.CylinderGeometry(.010,.015,.37,6,1,true),jetMaterial);
        jet.position.set(tap[0],tap[1]-.185,tap[2]);
        jet.renderOrder=4;
        const splash=new T.Mesh(new T.RingGeometry(.018,.072,12),splashMaterial);
        splash.rotation.x=-Math.PI/2;
        splash.position.set(tap[0],tap[1]-.372,tap[2]);
        splash.renderOrder=4;
        water.add(jet,splash);
        splashes.push(splash);
      }
      water.visible=washState.on;
      scene.add(water);
    }
    const hint=document.createElement("button");
    hint.type="button";
    hint.id="wash-hint";
    hint.hidden=true;
    hint.style.cssText="position:fixed;left:50%;bottom:104px;transform:translateX(-50%);padding:9px 16px;border:1px solid #d9c9a8;border-radius:10px;background:rgba(26,22,19,.82);color:#f6ecd9;font-size:15px;letter-spacing:.04em;cursor:pointer;z-index:20;";
    hint.textContent="按 T 放水";
    document.body.appendChild(hint);
    function nearWash(){
      const actor=cast[clock.active];
      if (!actor) return false;
      const p=actor.group.position;
      return Math.hypot(p.x-WASH_SPOT[0],p.z-WASH_SPOT[2])<1.5;
    }
    function toggleWash(){
      washState.on=!washState.on;
      if (water) water.visible=washState.on;
      hint.textContent=washState.on?"按 T 关水":"按 T 放水";
    }
    hint.onclick=()=>{ if (nearWash()) toggleWash(); };
    document.addEventListener("keydown",event=>{
      if (event.code!=="KeyT" || event.repeat) return;
      if (clock.overview || clock.browsing || clock.dialogue>=0) return;
      if (!nearWash()) return;
      event.preventDefault();
      toggleWash();
    });
    function washTick(){
      requestAnimationFrame(washTick);
      buildWater();
      if (!water) return;
      const close=nearWash() && !clock.overview && !clock.browsing && clock.dialogue<0;
      hint.hidden=!close;
      if (!washState.on) return;
      const now=performance.now()*.006;
      splashes.forEach((ring,index)=>{ ring.scale.setScalar(.9+.16*Math.sin(now+index*1.7)); });
    }
    washTick();
  })();

  boot().catch(error=>{
    $("load").textContent="载入失败。请用支持 WebGL 的浏览器重新打开试玩。";
    console.error(error);
  });
})();








