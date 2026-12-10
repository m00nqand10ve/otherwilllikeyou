/** Campus presentation reads the upstream simulation; animations never move or kick the ball. */
import './style.css';
import {SlideSkeletonPose} from './slide-pose';
import {createFullField,createWhitePlayer} from './full-field';
import {decisionText,RESTART_LABELS,slidePresentation} from './decisions';
import { CameraAnchor } from './camera-anchor';
import { headerPoseAngles, HeaderPoseOverlay } from './header-pose';
import {CHARACTER_ABILITIES,ABILITY_LABELS,ABILITY_STYLES,type Abilities} from './abilities';
const cameraAnchor=new CameraAnchor();
import { CampusMatch, SIM_DT } from './match';
import type { SpecialPass } from './match';
import { emptyInput, consumeEdges, type ActionName } from '../vendor/open-clutch-xi/src/sim/human';
import { Frame, PF, P_STRIDE } from '../vendor/open-clutch-xi/src/game/frames';
import { Anim } from '../vendor/open-clutch-xi/src/sim/player';
import { KICK_TIMING } from '../vendor/open-clutch-xi/src/sim/config';
const globals = window as any;
const $ = (id: string) => document.getElementById(id)!;
const menu = $('menu'), start = $('start') as HTMLButtonElement;
const selected = $('character') as HTMLSelectElement;
const modeSelect = $('mode') as HTMLSelectElement;
if (new URLSearchParams(location.search).get('training')==='1') modeSelect.value='training';
modeSelect.onchange=()=>{
  $('description').textContent=modeSelect.value==='training'?'不限时，三名同学练传接和射门，对面一名守门同学。R 随时回球。':'红跑道里，先到三球。三分钟到了就收球。';
  if(modeSelect.value==='eleven')$('description').textContent='标准大球场，十一对十一，五分钟比赛。启用越位和犯规判罚；未有角色模型的位置使用白模。';
  start.textContent=modeSelect.value==='training'?'开始训练':'开始比赛';
};
const ids = Array.from(selected.options,option=>option.value);
const names = Object.fromEntries(Array.from(selected.options,option=>[option.value,option.label]));
const query = new URLSearchParams(location.search);
if(query.get('format')==='11v11'&&query.get('training')!=='1')modeSelect.value='eleven';
const runId = query.get('runId') || crypto.randomUUID();
const embedded = parent !== window;
if (query.has('character') && ids.includes(query.get('character')!)) selected.value=query.get('character')!;
function showAbilities(){
  const a=CHARACTER_ABILITIES[selected.value];
  $('abilities').textContent=ABILITY_STYLES[selected.value]+'（试玩能力值 / 100）\n'+
    (Object.keys(ABILITY_LABELS) as Array<keyof Abilities>).map(key=>ABILITY_LABELS[key]+' '+a[key]).join('　');
}
selected.onchange=showAbilities;showAbilities();
function hostAction(action:string){parent.postMessage({source:'football',runId,mode:'practice',action,character:selected.value},location.origin);}
let sent = false;
function report(reason: 'completed'|'exit'|'loadFailed', score: readonly number[] = [0,0]) {
  if (sent) return;
  sent = true;
  if (embedded) parent.postMessage({source:'football',runId,mode:'practice',reason,score:[...score]},location.origin);
}
function loadScript(src: string) {
  return new Promise<void>((resolve,reject) => {
    const script=document.createElement('script'); script.src=src;
    script.onload=()=>resolve(); script.onerror=()=>{script.remove();reject(new Error('资源未能载入：'+src.split('/').pop()));};
    document.head.append(script);
  });
}
const dev = (import.meta as any).env.DEV;
const campusRoot = dev ? '/' : '../assets/';
const threeRoot = campusRoot+'vendor/';
let T:any, renderer:any, scene:any, camera:any, ball:any, controlledRing:any;
let campusWorld:any,campusLines:any,fullField:any;
let motionTiming:Record<string,{contacts:{seconds:number}[]}>={};
let models: Array<{root:any;mixer:any;clips:any;action:any;name:string;overlay:HeaderPoseOverlay;slidePose:SlideSkeletonPose}> = [];
let roster:string[]=[];
let game:CampusMatch|null=null, previous:Frame, current:Frame;
let running=false, ready=false, lastTime=0, accumulator=0, raf=0;
let input=emptyInput(); input.defendScheme='direct'; input.passOnPress=true;
const keys=new Set<string>();
const bindings:Record<string,ActionName>={KeyJ:'shoot',Space:'pass',KeyE:'tackle',KeyQ:'switch',KeyL:'through'};
const specialBindings:Record<string,SpecialPass>={KeyK:'LoftPass',KeyI:'OutsidePass',KeyU:'LongPass'};
const specialLabels:Record<SpecialPass,string>={LoftPass:'挑传',OutsidePass:'外脚背传球',LongPass:'大脚长传'};
const heldPasses=new Map<string,number>();
let nextPass:{style:SpecialPass;held:number}|undefined;
let headerPressed=false,slidePressed=false;
let noticeText='',noticeUntil=0;
function showNotice(text:string,seconds=4){noticeText=text;noticeUntil=(game?.match.world.time??0)+seconds;$('announcement').textContent=text;}
let audio:AudioContext|null=null, ambient:any=null;
function sound(frequency:number,duration=.06,gain=.045) {
  if (!audio || audio.state!=='running') return;
  const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;
  o.type='triangle';o.frequency.setValueAtTime(frequency,now);o.frequency.exponentialRampToValueAtTime(frequency*.5,now+duration);
  g.gain.setValueAtTime(gain,now);g.gain.exponentialRampToValueAtTime(.001,now+duration);
  o.connect(g).connect(audio.destination);o.start();o.stop(now+duration);
}
function activateAudio() {
  audio ||= new AudioContext();
  if (!ambient) {
    const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
    const values=buffer.getChannelData(0);
    for(let i=0;i<values.length;i++) values[i]=(Math.random()*2-1)*.07;
    const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
    source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=550;gain.gain.value=.12;
    source.connect(filter).connect(gain).connect(audio.destination);source.start();ambient=source;
  }
  void audio.resume();
}
function clearInput() {keys.clear();heldPasses.clear();nextPass=undefined;headerPressed=false;slidePressed=false;input=emptyInput();input.defendScheme='direct';input.passOnPress=true;accumulator=0;}
function pause() {
  if(!running||!game||game.finished)return;
  running=false;clearInput();void audio?.suspend();
  $('title').textContent='先歇一下。';$('description').textContent='比分和位置会留在这里。';
  $('mode-selection').hidden=true;
  $('selection').hidden=true;start.hidden=true;$('resume').hidden=false;menu.hidden=false;$('resume').focus();
}
function finish() {
  if(!game)return;
  running=false;clearInput();void audio?.suspend();
  report('completed',game.match.score);
  $('title').textContent=game.match.score[0]===game.match.score[1]?'平局，收球了。':game.match.score[0]>game.match.score[1]?'这场我们赢了。':'下次再踢。';
  $('description').textContent=`白队 ${game.match.score[0]} : ${game.match.score[1]} 红队`;
  $('mode-selection').hidden=false;
  $('selection').hidden=false;start.hidden=false;start.textContent='再踢一场';$('resume').hidden=true;menu.hidden=false;start.focus();
}
window.addEventListener('keydown',event=>{
  if(event.code==='Escape'){event.preventDefault();if(running)pause();return;}
  if(!running||(event.target as HTMLElement)?.closest?.('button,select,a'))return;
  if(event.code==='KeyC'){event.preventDefault();if(!event.repeat)slidePressed=true;return;}
  if(event.code==='KeyH'){event.preventDefault();if(!event.repeat)headerPressed=true;return;}
  if(event.code==='KeyR'&&game?.training){event.preventDefault();if(!event.repeat)recallBall();return;}
  if(specialBindings[event.code]){
    event.preventDefault();
    if(!event.repeat)heldPasses.set(event.code,0);
    return;
  }
  if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight',...Object.keys(bindings)].includes(event.code))return;
  event.preventDefault();keys.add(event.code);
  const name=bindings[event.code];if(name&&!event.repeat){const b=input.buttons[name];b.down=true;b.pressed=true;b.held=0;}
});
window.addEventListener('keyup',event=>{
  const held=heldPasses.get(event.code);
  if(held!==undefined){
    event.preventDefault();
    heldPasses.delete(event.code);
    if(running)nextPass={style:specialBindings[event.code],held};
    return;
  }
  keys.delete(event.code);const name=bindings[event.code];
  if(running&&name){event.preventDefault();const b=input.buttons[name];b.down=false;b.released=true;}
});
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
function recallBall(){
  if(!game?.training||!running)return;
  clearInput();game.resetTrainingBall();current.capture(game.match);previous.copyFrom(current);
  $('announcement').textContent='球已回到脚边，继续练。';$('pitch').focus();
}
$('recall').onclick=recallBall;
$('pause').onclick=pause;
$('resume').onclick=()=>{if(!game||game.finished)return;clearInput();running=true;menu.hidden=true;activateAudio();$('pitch').focus();};
$('leave').onclick=()=>{report('exit',game?.match.score);if(embedded)hostAction('close');running=false;void audio?.close();if(!embedded)location.href=dev?'./':'../../../index.html';};
function parse(encoded:string):Promise<any>{
  return new Promise((resolve,reject)=>{
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    new T.GLTFLoader().parse(bytes.buffer,'',resolve,reject);
  });
}
// Local court frame of the standalone school scene, expressed in Y-up metres.
const center={x:-240.1316,y:-2.8411,z:-114.2621};
const angle=207*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
function courtToWorld(x:number,z:number,y=0){return new T.Vector3(center.x+c*x-s*z,center.y+y,center.z-s*x-c*z);}
function line(x1:number,z1:number,x2:number,z2:number) {
  const geometry=new T.BufferGeometry().setFromPoints([courtToWorld(x1,z1,.018),courtToWorld(x2,z2,.018)]);
  campusLines.add(new T.Line(geometry,new T.LineBasicMaterial({color:0xe2dec2})));
}
async function prepare(){
  try{
    await loadScript(threeRoot+'three.min.js');await loadScript(threeRoot+'GLTFLoader.js');T=globals.THREE;
    renderer=new T.WebGLRenderer({canvas:$('pitch'),antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputEncoding=T.sRGBEncoding;
    scene=new T.Scene();scene.background=new T.Color(0x9ba798);scene.fog=new T.Fog(0x9ba798,65,125);
    camera=new T.PerspectiveCamera(43,1,.1,180);
    scene.add(new T.HemisphereLight(0xfff3d4,0x71816d,1.15));const sun=new T.DirectionalLight(0xffdda3,.9);sun.position.set(-230,35,-140);scene.add(sun);
    await loadScript(campusRoot+'football-world.asset.js');
    const world=await parse(globals.FootballAssets.footballWorld);
    // Clip only environment materials; ball, players and goals inside the touchline remain visible.
    renderer.localClippingEnabled=true;
    const foregroundPlane=new T.Plane(new T.Vector3(-s,0,-c),6.8+s*center.x+c*center.z);
    world.scene.traverse((node:any)=>{
      if(!node.isMesh)return;
      for(const material of (Array.isArray(node.material)?node.material:[node.material])){
        material.clippingPlanes=[foregroundPlane];material.needsUpdate=true;
      }
    });
    campusWorld=world.scene;scene.add(campusWorld);
    campusLines=new T.Group();scene.add(campusLines);
    for(const id of ids)await loadScript(campusRoot+id+'.asset.js');
    await loadScript(campusRoot+'football-motions.asset.js');await loadScript(campusRoot+'football-motions.js');
    const library=globals.createFootballMotions(T);
    motionTiming=library.timing;
    const loaded=await Promise.all(ids.map(id=>library.loadFor(id)));
    models=loaded.map(({scene:root,clips}:any,i:number)=>{
      root.visible=false;scene.add(root);const mixer=new T.AnimationMixer(root);
      const bones:Array<{name:string;bone:any}>=[];
      root.traverse((bone:any)=>{const name=bone.name.replace(/[._]/g,'');if(bone.isBone&&['spine','head','upperarmL','upperarmR'].includes(name))bones.push({name,bone});});
      return {root,mixer,clips,action:null,name:ids[i],overlay:new HeaderPoseOverlay(bones),slidePose:new SlideSkeletonPose(T,root)};
    });
    const ballGeometry=new T.IcosahedronGeometry(.11,1);const count=ballGeometry.getAttribute('position').count/3;
    for(let i=0;i<count;i++)ballGeometry.addGroup(i*3,3,i%7===0?1:0);
    ball=new T.Mesh(ballGeometry,[new T.MeshLambertMaterial({color:0xf0ebd6}),new T.MeshLambertMaterial({color:0x303a34})]);scene.add(ball);
    controlledRing=new T.Mesh(new T.RingGeometry(.42,.48,32),new T.MeshBasicMaterial({color:0xffe7a1,side:T.DoubleSide}));controlledRing.rotation.x=-Math.PI/2;scene.add(controlledRing);
    line(0,-5.38,0,5.38);
    for(let i=0;i<48;i++){const a=i*Math.PI/24,b=(i+1)*Math.PI/24;line(Math.cos(a)*2,Math.sin(a)*2,Math.cos(b)*2,Math.sin(b)*2);}
    resize();window.addEventListener('resize',resize);ready=true;start.disabled=false;$('load').textContent='球场和六名球员已就位。';
    modeSelect.dispatchEvent(new Event('change'));
    camera.position.copy(courtToWorld(0,-23,13));camera.lookAt(courtToWorld(0,0));ball.position.copy(courtToWorld(0,0,.11));
    raf=requestAnimationFrame(tick);
  }catch(error){$('load').textContent='载入失败。'+(error as Error).message;start.disabled=false;start.textContent='重试加载';report('loadFailed');}
}
function resize(){if(!renderer)return;renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
start.onclick=()=>{if(embedded&&(!ready||game?.finished)){hostAction('restart');return;}if(!ready){location.reload();return;}begin();};
function begin(){
  clearInput();noticeText='';noticeUntil=0;cameraAnchor.reset();
  const eleven=modeSelect.value==='eleven';
  game=new CampusMatch({seed:20261209,training:modeSelect.value==='training',format:eleven?'11v11':'3v3',duration:eleven?300:180});roster=[...ids];
  campusWorld.visible=!eleven;campusLines.visible=!eleven;
  if(eleven&&!fullField){fullField=createFullField(T,game.match.pitch,courtToWorld);scene.add(fullField);}
  if(fullField)fullField.visible=eleven;
  while(roster.length<game.match.world.players.length){
    const id='placeholder-'+(roster.length-ids.length);roster.push(id);names[id]='白模队员 '+(roster.length-ids.length);
    if(!models.some(m=>m.name===id)){
      const root=createWhitePlayer(T);root.visible=false;scene.add(root);
      models.push({root,mixer:null,clips:null,action:null,name:id,overlay:new HeaderPoseOverlay([]),slidePose:new SlideSkeletonPose(T,root)});
    }
  }
  $('mode-label').textContent=game.training?'自由训练':eleven?'十一人制比赛':'放学后练习赛';
  $('recall').hidden=!game.training;
  $('announcement').textContent=game.training?'自由训练 · R 回球，K / I / U 练不同传球':'白队向右进攻。Space 开球，也可等同学开球。';
  // Initial human is slot 0 in the no-keeper campus formation; put the selected character there.
  const human=game.match.humanId??0;const picked=roster.indexOf(selected.value);[roster[human],roster[picked]]=[roster[picked],roster[human]];
  const activeRoster=roster.slice(0,game.match.world.players.length);
  game.setPlayerProfiles(activeRoster);
  models.forEach(model=>{model.slidePose.restore();model.overlay.restore();model.root.visible=activeRoster.includes(model.name);model.mixer?.stopAllAction();model.action=null;});
  for(const p of game.match.world.players){
    const model=models.find(m=>m.name===roster[p.id])!;
    let ring=model.root.getObjectByName('team-marker');
    if(!ring){ring=new T.Mesh(new T.RingGeometry(.33,.37,24),new T.MeshBasicMaterial({side:T.DoubleSide}));ring.name='team-marker';ring.rotation.x=-Math.PI/2;ring.position.y=.015;model.root.add(ring);}
    ring.material.color.setHex(p.team===0?0xeae8ce:0xb55345);
  }
  previous=new Frame(game.match.world.players.length);current=new Frame(game.match.world.players.length);current.capture(game.match);previous.copyFrom(current);
  const events=game.match.events;
  events.on('ballTouch',()=>sound(125,.045,.04));events.on('post',()=>sound(740,.18,.07));events.on('goal',()=>{sound(520,.6,.07);showNotice('进球！回中圈，再来。');});
  events.on('decision',({text})=>showNotice(decisionText(text,game!.match.world.players.map(p=>({name:p.name,label:names[roster[p.id]]})),game!.match.options.teamNames)));
  events.on('card',()=>sound(880,.2,.05));
  events.on('whistle',()=>sound(1200,.18,.05));
  $('announcement').textContent=game.training?'自由训练 · R 回球，K / I / U 练不同传球':'白队向右进攻。Space 开球，也可等同学开球。';
  running=true;menu.hidden=true;$('hud').hidden=false;$('resume').hidden=true;activateAudio();$('pitch').focus();
}
function updateInput(){
  input.move.x=+(keys.has('KeyD')||keys.has('ArrowRight'))-+(keys.has('KeyA')||keys.has('ArrowLeft'));
  input.move.z=+(keys.has('KeyW')||keys.has('ArrowUp'))-+(keys.has('KeyS')||keys.has('ArrowDown'));
  input.sprint=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&!input.buttons.tackle.pressed;
  for(const button of Object.values(input.buttons))if(button.down)button.held+=SIM_DT;
  for(const [key,held] of heldPasses)heldPasses.set(key,held+SIM_DT);
  // Campus has dedicated defending buttons: J/Space must not silently turn into tackles.
  if(game?.match.world.controller?.team===1){input.buttons.shoot.pressed=false;input.buttons.shoot.released=false;input.buttons.pass.pressed=false;input.buttons.pass.released=false;}
}
function animateModel(model:any,p:any,frameData:Float32Array,o:number,gaitPhase:number){
  model.slidePose.restore();
  if(model.root.userData.placeholder){
    const speed=frameData[o+PF.Speed],running=Math.min(1,speed/3);
    const stride=Math.sin(gaitPhase);
    for(const [side,sign] of [['L',1],['R',-1]] as const){
      const swing=stride*sign;
      model.root.getObjectByName('leg-'+side).rotation.x=swing*Math.min(.5,speed*.12);
      model.root.getObjectByName('arm-'+side).rotation.x=.05-swing*Math.min(.6,speed*.13);
      model.root.getObjectByName('elbow-'+side).rotation.x=-.22-running*(.76+swing*.14);
      model.root.getObjectByName('knee-'+side).rotation.x=0;
    }
    model.root.getObjectByName('body').rotation.x=0;
    if(p.anim===Anim.Slide){
      const slide=slidePresentation(p.animTime,p.lockTime,p.kickFoot);
      const pose=game!.tacklePose(p.id),front=pose?.foot??(p.kickFoot>0?'L':'R');
      model.root.getObjectByName('body').rotation.x=slide.pitch;
      for(const side of ['L','R']){
        model.root.getObjectByName('leg-'+side).rotation.x=-1.3*slide.weight;
        model.root.getObjectByName('knee-'+side).rotation.x=(side===front?.06:1.7)*slide.weight;
        model.root.getObjectByName('arm-'+side).rotation.x=.4*slide.weight;
        model.root.getObjectByName('elbow-'+side).rotation.x=-.45*slide.weight;
      }
    }
    return;
  }
  model.overlay.restore();
  const side=frameData[o+PF.KickFoot]>0?'L':'R';let clip='FootballReady',time=0;
  const anim=frameData[o+PF.Anim];const animTime=frameData[o+PF.AnimTime];
  const pose=game!.tacklePose(p.id);
  const heading=game!.headerPose(p.id);
  const sync=(time:number,contact:number,total:number,name:string)=>{
    const visual=motionTiming[name].contacts[0].seconds,duration=model.clips[name].duration;
    return time<contact?time/contact*visual:visual+(time-contact)/Math.max(.01,total-contact)*(duration-visual);
  };
  if(heading||anim===Anim.Header){
    // No imported heading clip yet: pose our own skeleton over Ready, with height owned by the sim.
    clip='FootballReady';time=0;
  }else if(anim===Anim.Kick||anim===Anim.Pass){
    const shot=anim===Anim.Kick;
    clip='Football'+(game!.passPose(p.id)??(shot?'Shot':'Pass'))+side;
    const contact=p.kickContactAt||(shot?KICK_TIMING.shotContact:KICK_TIMING.passContact);
    time=sync(animTime,contact,p.lockTime,clip);
  }else if(anim===Anim.Slide){
    clip='FootballReady';time=0;
  }else if(anim===Anim.Tackle){
    clip='FootballTackle'+(pose?.foot??side);
    time=sync(animTime,.12,p.lockTime,clip);
  }else if(pose?.passive){
    clip='FootballTackle'+pose.foot;
    const contact=motionTiming[clip].contacts[0].seconds;
    time=contact+(model.clips[clip].duration-contact)*Math.min(1,pose.elapsed/.36);
  }
  else{
    const speed=frameData[o+PF.Speed];clip=speed>.2?(p.id===game!.match.world.controllerId?'FootballDribble':speed>4.6?'FootballSprint':'FootballJog'):'FootballReady';
    // Sample the sim gait rather than accumulating render time: refresh rate cannot change footfall phase.
    time=((gaitPhase/(Math.PI*2)+.25)%1+1)%1*model.clips[clip].duration;
  }
  if(model.action?.getClip()!==model.clips[clip]){model.mixer.stopAllAction();model.action=model.mixer.clipAction(model.clips[clip]);model.action.play();model.action.paused=true;}
  model.action.time=Math.min(model.clips[clip].duration,Math.max(0,time));model.mixer.update(0);
  if(heading||anim===Anim.Header){
    model.overlay.apply(headerPoseAngles(heading?.elapsed??animTime));
  }
  if(anim===Anim.Slide){
    const slide=slidePresentation(animTime,p.lockTime,p.kickFoot);
    model.slidePose.apply(slide.weight,slide.lower,pose?.foot==='L'?1:pose?.foot==='R'?-1:p.kickFoot);
  }
}
function renderMatch(alpha:number,dt:number){
  if(!game)return;
  const m=game.match,w=m.world;
  const mix=(a:number,b:number)=>a+(b-a)*alpha;
  const b=current.ball,pb=previous.ball;const snap=Math.hypot(b[0]-pb[0],b[2]-pb[2])>2;
  ball.position.copy(courtToWorld(snap?b[0]:mix(pb[0],b[0]),snap?b[2]:mix(pb[2],b[2]),snap?b[1]:mix(pb[1],b[1])));
  ball.quaternion.set(b[3],b[4],b[5],b[6]);
  for(const p of w.players){
    const o=p.id*P_STRIDE,P=current.players,A=previous.players;const model=models.find(v=>v.name===roster[p.id])!;
    const teleport=Math.hypot(P[o]-A[o],P[o+2]-A[o+2])>2;
    model.root.position.copy(courtToWorld(teleport?P[o]:mix(A[o],P[o]),teleport?P[o+2]:mix(A[o+2],P[o+2]),P[o+1]));
    model.root.visible=!p.sentOff;
    const facing=P[o+PF.Facing];const dx=c*Math.cos(facing)-s*Math.sin(facing),dz=-s*Math.cos(facing)-c*Math.sin(facing);
    const gaitPhase=teleport?P[o+PF.Gait]:mix(A[o+PF.Gait],P[o+PF.Gait]);
    model.root.rotation.set(0,Math.atan2(dx,dz),0);
    if(p.anim===Anim.Slide||p.anim===Anim.Fallen){
      const pose=slidePresentation(p.animTime,p.lockTime,p.kickFoot,p.anim===Anim.Fallen);
      model.root.position.y-=pose.lower;model.root.rotation.z=pose.roll;
    }
    animateModel(model,p,P,o,gaitPhase);
  }
  const human=m.human;
  controlledRing.visible=!!human;
  if(human){
    controlledRing.position.copy(courtToWorld(human.pos.x,human.pos.z,.027));
    const recovery=game.recoveryRemaining(human.id);
    $('player-label').textContent=names[roster[human.id]]+' · '+(recovery>0?'恢复中 '+recovery.toFixed(1)+' 秒':w.controllerId===human.id?'带球':'跑位');
    const anchorX=(human.pos.x+w.ball.pos.x)*.5,anchorZ=(human.pos.z+w.ball.pos.z)*.5;
    const limit=m.pitch.length/2-10;
    const anchor=cameraAnchor.update(Math.max(-limit,Math.min(limit,anchorX)),anchorZ*(game.format==='11v11'?.65:.25),dt);
    const target=courtToWorld(anchor.x,anchor.z);
    // Position and look-at share one smoothed anchor; orientation stays fixed on a Q/auto-switch.
    camera.position.copy(target).add(courtToWorld(0,game.format==='11v11'?-38:-23,game.format==='11v11'?24:13).sub(courtToWorld(0,0)));
    camera.lookAt(target);
  }
  $('score').textContent=game.training?'射入 '+m.score[0]+' 球':m.score[0]+' : '+m.score[1];
  const remaining=Math.max(0,Math.ceil(game.snapshot().remaining));$('clock').textContent=game.training?'不限时':Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  const key=heldPasses.keys().next().value;
  $('charge').hidden=!input.buttons.shoot.down&&!key;
  $('charge').textContent=key?'松开 '+key.slice(-1)+' '+specialLabels[specialBindings[key]]:'正在蓄力，松开 J 射门';
  if(m.phase==='restart'||m.phase==='kickoff'){
    const prefix=noticeUntil>w.time?noticeText+'。':'';
    $('announcement').textContent=prefix+(m.restart?.team===0?'白队':'红队')+(RESTART_LABELS[m.restart?.type||'kickoff']||'重开球')+' · Space 短传，K 挑传，J 射门；也可等同学开球';
  }else $('announcement').textContent=noticeUntil>w.time?noticeText:'';
}
function tick(now:number){
  const dt=Math.min(.1,lastTime?(now-lastTime)/1000:0);lastTime=now;
  if(running&&game){
    accumulator+=dt;
    while(accumulator+1e-10>=SIM_DT&&!game.finished){previous.copyFrom(current);updateInput();game.step(input,nextPass,headerPressed,slidePressed);nextPass=undefined;headerPressed=false;slidePressed=false;consumeEdges(input);current.capture(game.match);accumulator-=SIM_DT;}
    renderMatch(Math.max(0,Math.min(1,accumulator/SIM_DT)),dt);
    if(game.finished)finish();
  }
  renderer.render(scene,camera);raf=requestAnimationFrame(tick);
}
window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize);void audio?.close();renderer?.dispose();});
void prepare();
