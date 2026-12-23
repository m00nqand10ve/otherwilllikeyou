(() => {
  'use strict';
  const base = '../assets/';
  const bg = document.getElementById('background'), actors = document.getElementById('actors');
  const title = document.getElementById('eventTitle'), date = document.getElementById('date');
  const dialog = document.getElementById('dialog'), speaker = document.getElementById('speaker'), line = document.getElementById('line');
  const panel = document.getElementById('interaction'), end = document.getElementById('ending');
  const saveKey = 'our-story-act6-v1';
  const initial = { event: 0, event01Completed:false, yunoAskedAboutB:false,
    timingCompleted:false, timingChoice:null, timingWindow:null, timingWaits:0, timingDeferred:false, inquiryArrival:null,
    inquiryCompleted:false, askedFriendA:null, askedFriendB:null,
    bAndAClose:null, bHasCrush:null, reportCompleted:false, reportAccuracy:null, aAndBDating:null,
    bulletinCompleted:false, bulletinPlacements:null, bulletinTilts:null,
    bulletinLostItem:null, bulletinYunoEcho:false,
    paperPlaneCompleted:false, paperPlaneBest:null, paperPlaneStyle:null,
    paperPlaneWinner:null, paperPlaneLanded:null,
    jurieLikedABeforeTransfer:null, aDidNotReciprocate:null, yunoMotive:null,
    memoryRevisitCompleted:false, memorySegmentsSeen:0, chapter04Completed:false, radioEpilogueCompleted:false,
    knowledgeEvents:[] };
  let state; try { state={...initial,...JSON.parse((globalThis.StorySave || localStorage).getItem(saveKey)||'{}')}; } catch { state={...initial}; }
  const persist = data => {
    Object.assign(state,data);
    try { (globalThis.StorySave || localStorage).setItem(saveKey,JSON.stringify(state)); }
    catch(error){
      // 无痕模式 / 配额满：退回内存状态继续这一局，不要因为存档写失败把事件打断。
      if(!persist.warned){persist.warned=true;console.warn(OurStory.t("s04.001"),error);}
    }
  };
  let pending=null, running=false, dropChoice=null;
  function image(path){bg.src=base+path;}
  function scene(name,when,path,cast={}) {
    title.textContent=name;date.textContent=when;image(path);actors.replaceChildren();
    for(const [key,c] of Object.entries(cast)){
      const el=document.createElement('img');el.className='actor'+(c.small?' small':'')+(c.flip?' flip':'');
      el.src=base+c.src;el.alt=key;el.style.left=c.x+'%';el.style.top=(c.y+3.5)+'%';el.dataset.actor=key;actors.append(el);
    }
  }
  function move(key,x,y){const el=actors.querySelector(`[data-actor="${key}"]`);if(el){el.style.left=x+'%';el.style.top=(y+3.5)+'%';}}
  const boy=(x=38,y=78,src='idle_right.png')=>({src:'characters/boy/v2/'+src,x,y});
  const girl=(x=62,y=78,src='idle_left.png')=>({src:'characters/girl/v2/'+src,x,y});
  const yuno=(x=62,y=78,src='idle_left.png')=>({src:'characters/friend/v2/'+src,x,y});
  const friendA=(x=63,y=78)=>({src:'characters/act6/friend_a_idle_down.png',x,y});
  const friendB=(x=63,y=78)=>({src:'characters/act6/friend_b_idle_down.png',x,y});
  const dialogueSettings=window.DialogueSettings.create({page:'act6/index.html'});
  function say(who,words){
    speaker.textContent=who;dialog.hidden=false;
    return new Promise(resolve=>{
      pending=resolve;
      dialogueSettings.show({speaker:who,text:words,element:line,baseSpeed:0,advance,isActive:()=>pending===resolve&&!dialog.hidden});
    });
  }
  function advance(){
    if(!pending||dialogueSettings.beforeAdvance())return;
    const resolve=pending;dialogueSettings.close();pending=null;dialog.hidden=true;resolve();
  }
  async function lines(items){
    if(window.BGM)BGM.duck(0.55,400);
    try{
      for(const [who,words,action] of items){if(action)action();await say(who,words);}
    }finally{
      if(window.BGM)BGM.unduck(700);
    }
  }
  function choose(question,items){
    dialogueSettings.close();dialog.hidden=true;panel.hidden=false;panel.replaceChildren();
    const h=document.createElement('h2');h.textContent=question;panel.append(h);
    const box=document.createElement('div');box.className='options';panel.append(box);
    return new Promise(resolve=>{
      let done=false;
      const finish=index=>{
        if(done)return;done=true;
        dropChoice=null;
        document.removeEventListener('keydown',onKey);
        panel.hidden=true;resolve(index);
      };
      const onKey=event=>{
        // 对白还没读完、或者已经选过了，就不再响应数字键，避免重复选择。
        if(done||panel.hidden||pending)return;
        const n=Number(event.key);
        if(n>=1&&n<=items.length){event.preventDefault();finish(n-1);}
      };
      items.forEach((item,i)=>{
        const b=document.createElement('button');b.className='option';b.type='button';
        const no=document.createElement('i');no.className='option-no';no.textContent=String(i+1);
        b.append(no,document.createTextNode(item));
        b.onclick=()=>finish(i);
        box.append(b);
      });
      document.addEventListener('keydown',onKey);
      dropChoice=()=>{document.removeEventListener('keydown',onKey);panel.hidden=true;};
    });
  }
  function pause(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
  async function curtain(ms=400){const v=document.getElementById('veil');v.style.opacity='1';await pause(ms);v.style.opacity='0';}
  const door='scenes/school_corridor_door_pixel.png', railing='scenes/school_corridor_railing_pixel.png';
  const stairs='../act4/after-broadcast/assets/stairwell.png', board='scenes/school_corridor_board_lowered_512.png';
  const field='scenes/school_exterior_pixel.png';

  // 校园自由探索按时间段维持底色；事件本身只在覆盖时段/情绪时才换曲。
  // 事件 09 的 memory 只覆盖那一场，回到校园仍是 dusk。
  function campusTrack(index){
    if(index<=2)return 'morning';
    if(index<=6)return 'afternoon';
    return 'dusk';
  }
  function eventTrack(index){
    if(index<=2)return 'morning';
    if(index<=6)return 'afternoon';
    if(index===7)return 'dusk';
    if(index===8)return 'memory';
    return 'dusk';
  }

  async function event01(){
    scene(OurStory.t("s04.002"),OurStory.t("s04.003"),door,{和臣:boy(42,82),朱里:girl(63,82)});
    const notebook=document.createElement('img');
    notebook.className='prop notebook-handoff';
    notebook.src=base+'minigame/prop_notebook.png';
    notebook.alt=OurStory.t("s04.004");
    notebook.hidden=true;
    actors.append(notebook);
    await lines([[OurStory.t("s04.005"),OurStory.t("s04.006")],[OurStory.t("s04.007"),OurStory.t("s04.008"),()=>{notebook.hidden=false;}]]);
    const answer=await choose(OurStory.t("s04.009"),[OurStory.t("s04.010"),OurStory.t("s04.011"),OurStory.t("s04.012")]);
    if(answer===0)await lines([[OurStory.t("s04.013"),OurStory.t("s04.014")],[OurStory.t("s04.015"),OurStory.t("s04.016")]]);
    else if(answer===1)await lines([[OurStory.t("s04.017"),OurStory.t("s04.018")]]);
    notebook.classList.add('handed-over');
    await lines([['朱里',OurStory.t("s04.388")],['旁白',OurStory.t("s04.019")]]);
    scene(OurStory.t("s04.020"),OurStory.t("s04.021"),door,{和臣:boy(42,82),由乃:yuno(72,82)});
    await lines([[OurStory.t("s04.022"),OurStory.t("s04.023")],[OurStory.t("s04.024"),OurStory.t("s04.025")],[OurStory.t("s04.026"),OurStory.t("s04.027")]]);
    persist({event01Completed:true});
  }
  async function event02(){
    scene(OurStory.t("s04.028"),OurStory.t("s04.029"),stairs,{和臣:boy(),由乃:yuno()});
    await lines([[OurStory.t("s04.030"),OurStory.t("s04.031")],[OurStory.t("s04.032"),OurStory.t("s04.033")],[OurStory.t("s04.034"),OurStory.t("s04.035")],['旁白',OurStory.t("s04.036")]]);
    image('cg/act6/cg04_01_yuno_request_512.png');actors.replaceChildren();
    await lines([[OurStory.t("s04.037"),OurStory.t("s04.038")]]);
    const flow=window.ACT6Flow;
    if(!flow) throw new Error(OurStory.t("s04.039"));
    // 先选时间点，再选行动。等几次、打铃、今天算了都不算失败，只换演出。
    const result=await playInline(OurStory.t("s04.040"),()=>flow.timing({window:state.timingWindow}));
    if(result.cancelled) return;
    const action=result.action;
    persist({
      timingCompleted:true, yunoAskedAboutB:true,
      timingChoice:action==='bell'?'wait':action,
      timingWindow:result.window, timingWaits:result.waits,
      timingDeferred:action==='giveUp'||action==='bell', inquiryArrival:null
    });
    if(action==='giveUp'){
      await lines([[OurStory.t("s04.041"),OurStory.t("s04.042")],[OurStory.t("s04.043"),OurStory.t("s04.044")],[OurStory.t("s04.045"),OurStory.t("s04.046")],[OurStory.t("s04.047"),OurStory.t("s04.048")]]);
      return;
    }
    if(action==='bell'){
      await lines([[OurStory.t("s04.049"),OurStory.t("s04.050")],[OurStory.t("s04.051"),OurStory.t("s04.052")],[OurStory.t("s04.053"),OurStory.t("s04.054")]]);
      return;
    }
    if(action==='friends'){
      await lines([[OurStory.t("s04.055"),OurStory.t("s04.056")],[OurStory.t("s04.057"),OurStory.t("s04.058")]]);
      return;
    }
    if(result.window==='late'){
      // 快上课了还现在过去：跑过去，铃声追上，M02 走短版本。
      await lines([[OurStory.t("s04.059"),OurStory.t("s04.060")],[OurStory.t("s04.061"),OurStory.t("s04.062")]]);
      return;
    }
    await lines([[OurStory.t("s04.063"),OurStory.t("s04.064")],[OurStory.t("s04.065"),OurStory.t("s04.066")],[OurStory.t("s04.067"),result.window==='early'?OurStory.t("s04.068"):OurStory.t("s04.069")]]);
    const walk=await playDaily('crowdrun',{window:result.window,handoff:true});
    if(walk?.position) persist({inquiryArrival:{...walk.position,tier:walk.tier}});
    else if(walk?.completed&&walk.timeLeft===0) persist({timingDeferred:true});
  }
  async function event03(arrival=state.inquiryArrival){
    const windowNow=state.timingWindow;
    const when=state.timingDeferred?OurStory.t("s04.070"):OurStory.t("s04.071");
    // 时间窗只换开场这一句；「今天算了」/打铃之后，下一次课间的第一句换成「想好了吗」。
    if(!arrival&&state.timingDeferred){
      scene(OurStory.t("s04.072"),OurStory.t("s04.073"),stairs,{和臣:boy(),由乃:yuno()});
      await lines([[OurStory.t("s04.074"),OurStory.t("s04.075")],[OurStory.t("s04.076"),OurStory.t("s04.077")],[OurStory.t("s04.078"),OurStory.t("s04.079")],[OurStory.t("s04.080"),OurStory.t("s04.081")]]);
    }else if(!arrival){
      scene(OurStory.t("s04.082"),when+OurStory.t("s04.083"),door,{和臣:boy()});
      const opening=state.timingChoice==='friends'
        ? OurStory.t("s04.084")
        : {
          early:OurStory.t("s04.085"),
          middle:OurStory.t("s04.086"),
          late:OurStory.t("s04.087")
        }[windowNow]||OurStory.t("s04.088");
      await lines([[OurStory.t("s04.089"),opening],[OurStory.t("s04.090"),OurStory.t("s04.091")]]);
    }
    // 在四班门口 / 走廊 / 二班门口自由走：问甲、问乙、走到二班先回去，都行。
    await playGame('inquiry',{
      when,
      window:windowNow,
      entry:state.timingDeferred?'deferred':(state.timingChoice==='friends'?'friends':'direct'),
      arrival,
      crowdTier:arrival?.tier||(state.timingDeferred?'late':null)
    },OurStory.t("s04.092"));
    persist({inquiryCompleted:true,inquiryArrival:null});

    const heardA=!!state.askedFriendA&&state.askedFriendA!=='none';
    const heardB=!!state.askedFriendB&&state.askedFriendB!=='none';
    if(heardA||heardB){
      const bits=[];
      if(state.bAndAClose==='reported')bits.push(OurStory.t("s04.093"));
      if(state.bHasCrush==='reported')bits.push(OurStory.t("s04.094"));
      await lines([
        [OurStory.t("s04.095"),OurStory.t("s04.096")],
        [OurStory.t("s04.097"),bits.length?'听说她'+bits.join('，还')+'。':OurStory.t("s04.098")],
        ['旁白',OurStory.t("s04.099")]
      ]);
      return;
    }
    await lines([[OurStory.t("s04.100"),OurStory.t("s04.101")]]);
  }
  async function event04(){
    // 传话搬去日常目录了。公告栏这一场做设计里的四材料四槽：
    // 本周目如果玩过传话、而且传丢了「物品」，朋友甲会把剪刀和水错带到板边——
    // 只当一句笑话，不进主线，也不改任何事实。
    scene('公告栏',OurStory.t("s04.102"),board,{和臣:boy(30,83),朱里:girl(52,83),由乃:yuno(73,83)});
    await lines([[OurStory.t("s04.103"),OurStory.t("s04.104")],[OurStory.t("s04.105"),OurStory.t("s04.106")],[OurStory.t("s04.107"),OurStory.t("s04.108")],['朱里',OurStory.t("s04.109")],['旁白',OurStory.t("s04.110")]]);
    const flow=window.ACT6Flow;
    if(!flow) throw new Error(OurStory.t("s04.111"));
    const result=await playInline(OurStory.t("s04.112"),()=>flow.bulletin({relayLost:relayLostItems()}));
    if(result.cancelled) return;
    persist({
      bulletinCompleted:true,
      bulletinPlacements:result.placements,
      bulletinTilts:result.tilts,
      bulletinLostItem:result.joke==='items'?'scissors-and-water':null
    });
    if(result.joke==='items'){
      await lines([[OurStory.t("s04.113"),OurStory.t("s04.114")],[OurStory.t("s04.115"),OurStory.t("s04.116")],[OurStory.t("s04.117"),OurStory.t("s04.118")]]);
    }
    await lines([[OurStory.t("s04.119"),OurStory.t("s04.120")],[OurStory.t("s04.121"),OurStory.t("s04.122")],[OurStory.t("s04.123"),OurStory.t("s04.124")]]);
    // 等朱里走开，由乃再提委托。
    if(!state.bulletinYunoEcho){
      await lines([[OurStory.t("s04.125"),OurStory.t("s04.126")],[OurStory.t("s04.127"),OurStory.t("s04.128"),()=>actors.querySelector(OurStory.t("s04.129"))?.remove()],['由乃',OurStory.t("s04.130")],['和臣',OurStory.t("s04.131")],['由乃',OurStory.t("s04.132")]]);
      persist({bulletinYunoEcho:true});
    }
  }
  async function event05(){
    scene(OurStory.t("s04.133"),OurStory.t("s04.134"),stairs,{和臣:boy(),由乃:yuno()});
    const opening=state.bulletinYunoEcho?OurStory.t("s04.135"):OurStory.t("s04.136");
    await lines([[OurStory.t("s04.137"),opening],[OurStory.t("s04.138"),OurStory.t("s04.139")],[OurStory.t("s04.140"),OurStory.t("s04.141")]]);
    const flow=window.ACT6Flow;
    if(!flow) throw new Error(OurStory.t("s04.142"));
    // 五张卡、三栏；分得准不准都不重来，只记一个结果给事件 08 用。
    // 这一段要让玩家自己区分「听来的」和「猜的」，音乐先压下去。
    if(window.BGM)BGM.duck(0.35,700);
    const result=await playInline(OurStory.t("s04.143"),()=>flow.cards({state:{...state}}));
    if(window.BGM)BGM.unduck(900);
    if(result.cancelled) return;
    persist({reportCompleted:true,reportAccuracy:result.accuracy});
    if(result.accuracy==='silent'){
      await lines([[OurStory.t("s04.144"),OurStory.t("s04.145")],[OurStory.t("s04.146"),OurStory.t("s04.147")],[OurStory.t("s04.148"),OurStory.t("s04.149")]]);
      return;
    }
    if(result.accuracy==='accurate'){
      const heard=[];
      if(state.bAndAClose==='reported')heard.push(OurStory.t("s04.150"));
      if(state.bHasCrush==='reported')heard.push(OurStory.t("s04.151"));
      await lines([[OurStory.t("s04.152"),heard.length?OurStory.t("s04.153")+heard.join(OurStory.t("s04.389"))+OurStory.t("s04.154"):OurStory.t("s04.155")],['由乃',OurStory.t("s04.156")],['旁白',OurStory.t("s04.157")]]);
      return;
    }
    if(result.guessesAsHeard){
      await lines([[OurStory.t("s04.158"),OurStory.t("s04.159")],[OurStory.t("s04.160"),OurStory.t("s04.161")],[OurStory.t("s04.162"),OurStory.t("s04.163")],[OurStory.t("s04.164"),OurStory.t("s04.165")],['旁白',OurStory.t("s04.166")]]);
      return;
    }
    await lines([[OurStory.t("s04.167"),OurStory.t("s04.168")],[OurStory.t("s04.169"),OurStory.t("s04.170")],[OurStory.t("s04.171"),OurStory.t("s04.172")]]);
  }
  async function event06(){
    scene(OurStory.t("s04.173"),OurStory.t("s04.174"),door,{和臣:boy(35,82),朋友甲:friendA(76,82)});
    await lines([[OurStory.t("s04.175"),OurStory.t("s04.176"),()=>move('朋友甲',58,82)],[OurStory.t("s04.177"),OurStory.t("s04.178")],[OurStory.t("s04.179"),OurStory.t("s04.180")],['朋友甲',OurStory.t("s04.181")],['和臣',OurStory.t("s04.182")],['朋友甲',OurStory.t("s04.183")]]);
    image('cg/act6/cg04_02_heard_ab_512.png');actors.replaceChildren();
    await lines([[OurStory.t("s04.184"),OurStory.t("s04.185")],[OurStory.t("s04.186"),OurStory.t("s04.187")]]);
    persist({aAndBDating:'reported'});
  }
  async function event07(){
    scene('纸飞机',OurStory.t("s04.188"),field,{和臣:boy(30,80),朱里:girl(53,80),由乃:yuno(75,80)});
    await lines([[OurStory.t("s04.189"),OurStory.t("s04.190")],[OurStory.t("s04.191"),OurStory.t("s04.192")],[OurStory.t("s04.193"),OurStory.t("s04.194")],['旁白',OurStory.t("s04.195")]]);
    // 折法、角度、力度、三个人的回合都在这一场里；落地只在楼前留一架飞机。
    const result=await playGame('paperplane',{when:OurStory.t("s04.196")},OurStory.t("s04.197"));
    persist({paperPlaneCompleted:true});
    if(!result||!result.completed){
      await lines([[OurStory.t("s04.198"),OurStory.t("s04.199")],[OurStory.t("s04.200"),OurStory.t("s04.201")]]);
    }
    scene(OurStory.t("s04.202"),OurStory.t("s04.203"),field,{和臣:boy(35,80),朱里:girl(53,80),由乃:yuno(72,80)});
    await lines([[OurStory.t("s04.204"),OurStory.t("s04.205")],[OurStory.t("s04.206"),OurStory.t("s04.207")],[OurStory.t("s04.208"),OurStory.t("s04.209")]]);
    await playDaily('photo',{when:OurStory.t("s04.210"),plane:result?.completed?state.paperPlaneLanded:null});
  }
  async function event08(){
    // 第 5 天 · 上午：自习课上传纸条（四班教室）。一周目的第三场日常只留这一场，
    // 课堂笔记和雨里的伞都回到通关后的「日常」目录。
    scene(OurStory.t("s04.211"),OurStory.t("s04.212"),'scenes/act6/classroom_passnote_512.png');
    await playDaily('passnote');
    scene(OurStory.t("s04.213"),OurStory.t("s04.214"),stairs,{和臣:boy(36,82),由乃:yuno(66,82,'sit_left.png')});
    await lines([[OurStory.t("s04.215"),OurStory.t("s04.216")]]);
    // 事件 05 分得怎么样，只改开场这一句语气；不升级任何事实。
    const tone={
      accurate:[['由乃',OurStory.t("s04.217")],['和臣',OurStory.t("s04.218")]],
      mixed:[['由乃',OurStory.t("s04.219")],['和臣',OurStory.t("s04.220")],['由乃',OurStory.t("s04.221")]],
      silent:[['由乃',OurStory.t("s04.222")],['由乃',OurStory.t("s04.223")],['和臣',OurStory.t("s04.224")]]
    }[state.reportAccuracy];
    if(tone) await lines(tone);
    await lines([[OurStory.t("s04.225"),OurStory.t("s04.226")],[OurStory.t("s04.227"),OurStory.t("s04.228")],[OurStory.t("s04.229"),OurStory.t("s04.230")]]);
    // 名字说出口之前把音乐撤掉：这一段是「知道过去」，不是心动或惊吓。
    // 环境声和她的声音留在前面，不用 tense，也不给一句确认音。
    if(window.BGM)BGM.stop({fade:1.4});
    await lines([[OurStory.t("s04.231"),OurStory.t("s04.232")],[OurStory.t("s04.233"),OurStory.t("s04.234")],[OurStory.t("s04.235"),OurStory.t("s04.236")],['和臣',OurStory.t("s04.237")],['由乃',OurStory.t("s04.238")],['和臣',OurStory.t("s04.239")],['旁白',OurStory.t("s04.240")]]);
    persist({jurieLikedABeforeTransfer:'reported',aDidNotReciprocate:'reported',yunoMotive:'partial'});
    // 这里不再接雨伞：回到校园时 showCampus 自己把日常底色接回来。
  }
  async function event09(){
    const flow=window.ACT6Flow;
    if(!flow) throw new Error(OurStory.t("s04.241"));
    // 三段各一个滑块：从「那时」滑到「后来」，第三段落在那条没人的走廊上。
    const result=await playInline(OurStory.t("s04.242"),()=>flow.memory({segmentsSeen:state.memorySegmentsSeen||0}));
    if(result.cancelled) return;
    const photo=pickedPhoto();
    if(photo){
      await lines([[OurStory.t("s04.243"),OurStory.t("s04.244")]]);
      const shown=await flow.showPhoto(photo);
      await lines([shown?[OurStory.t("s04.245"),OurStory.t("s04.246")]:[OurStory.t("s04.247"),OurStory.t("s04.248")]]);
    }else{
      await lines([[OurStory.t("s04.249"),OurStory.t("s04.250")]]);
    }
    persist({memoryRevisitCompleted:true,memorySegmentsSeen:3});
    // 回忆片段说完就回到当前时段，不把 memory 带进下一场。
    if(window.BGM)BGM.play('dusk',{fade:1.8});
  }
  async function event10(){
    scene(OurStory.t("s04.251"),OurStory.t("s04.252"),door,{和臣:boy(42,82),朱里:girl(62,82)});
    await lines([[OurStory.t("s04.253"),OurStory.t("s04.254")],[OurStory.t("s04.255"),OurStory.t("s04.256")]]);
    const pair=[[OurStory.t("s04.257"),'boy',62],['朱里','girl',78]];
    for(const [name,folder,x] of pair){
      actors.querySelector(`[data-actor="${name}"]`).src=base+`characters/${folder}/v2/walk_right.gif`;
      move(name,x,82);
    }
    await pause(800);
    for(const [name,folder] of pair){
      actors.querySelector(`[data-actor="${name}"]`).src=base+`characters/${folder}/v2/idle_right.png`;
    }
    await lines([[OurStory.t("s04.258"),OurStory.t("s04.259")],[OurStory.t("s04.260"),OurStory.t("s04.261")],[OurStory.t("s04.262"),OurStory.t("s04.263")],['和臣',OurStory.t("s04.264")],['朱里',OurStory.t("s04.265")],['和臣',OurStory.t("s04.266")]]);
  }
  async function event11(){
    if(state.radioEpilogueCompleted){
      location.href='../town/index.html?scene=song';
      return;
    }
    scene(OurStory.t("s04.267"),OurStory.t("s04.268"),board,{和臣:boy(42,82),朱里:girl(64,82)});
    const box=document.createElement('div');
    box.className='song-request-box';
    box.textContent=OurStory.t("s04.390");
    actors.append(box);
    await lines([[OurStory.t("s04.269"),OurStory.t("s04.270")],[OurStory.t("s04.271"),OurStory.t("s04.272")],[OurStory.t("s04.273"),OurStory.t("s04.274")],['和臣',OurStory.t("s04.275")],['朱里',OurStory.t("s04.276")]]);
    const slip=document.createElement('img');
    slip.className='prop notebook-handoff song-slip';
    slip.src=base+'minigame/act6/prop_folded_note.png';
    slip.alt='点歌纸';
    await lines([
      [OurStory.t("s04.277"),OurStory.t("s04.278"),()=>actors.append(slip)],
      [OurStory.t("s04.279"),OurStory.t("s04.280"),()=>slip.classList.add('handed-over')],
      ['旁白',OurStory.t("s04.391"),()=>{
        slip.style.left='74%';
        slip.style.opacity='0';
      }]
    ]);
    slip.remove();
    persist({radioEpilogueCompleted:true});
    location.href='../town/index.html?scene=song';
  }
  const events=[event01,event02,event03,event04,event05,event06,event07,event08,event09,event10,event11];

  // 日常小游戏接在这一章里：对白、站位、选择都还用上面这一套，
  // 游戏自己只管画布和面板，结束时交回 here。
  // 主线的事件 03 也走同一套，但它的面板来自 ACT6Mini.play('inquiry', opts)。
  const playGame = async (id, opts, label) => {
    if (!window.ACT6Mini) throw new Error(OurStory.t("s04.281")+id);
    const result=await window.ACT6Mini.play(id, opts);
    if (result?.completed) return result;
    if (result?.cancelled) {
      // 玩家自己退出了这一局：给一次重试，或者先跳过，接着走主线。
      const pick=await choose(OurStory.t("s04.282"), [OurStory.t("s04.283"),'先跳过']);
      if (pick===0) return playGame(id, opts, label);
      console.warn('跳过：'+(label||id));
      return result;
    }
    throw new Error((label||id)+OurStory.t("s04.284")+(result?.error?'（'+result.error+'）':''));
  };
  const playDaily = (id, opts) => playGame(id, opts, '小游戏 '+id);

  // 日常存档只读，用来把「人流到得早晚」带进事件 03；不写。
  const dailyStore = () => {
    try { return (window.ACT6Mini && window.ACT6Mini.store && window.ACT6Mini.store()) || {}; }
    catch (error) { console.error(error); return {}; }
  };

  // 传话搬回目录之后，本周目真的传丢过哪几块只从日常存档里读，本章不写它。
  const relayLostItems = () => {
    const lost = dailyStore().relayLost;
    return Array.isArray(lost) ? lost.slice() : [];
  };

  // 知识事件：同一条事实、同一个来源不重复追加。置信度只到 reported。
  const learn = (factId, source, confidence, when) => {
    const list = Array.isArray(state.knowledgeEvents) ? state.knowledgeEvents.slice() : [];
    if (list.some(e => e.factId === factId && e.source === source && e.confidence === confidence)) return;
    list.push({ factId, source, confidence, whenLearned: when });
    persist({ knowledgeEvents: list });
  };

  // 主线里的 DOM 小段（02 时机 / 05 分类 / 09 滑块）走同一套退出约定：
  // Esc 只取消这一场，剧情给「重试这一段 / 先跳过」；抛错交给 runEvent 的 #eventFailure。
  const playInline = async (label, make) => {
    const result = await make();
    if (result?.completed) return result;
    if (result?.cancelled) {
      const pick = await choose(OurStory.t("s04.285"), [OurStory.t("s04.286"),'先跳过']);
      if (pick === 0) return playInline(label, make);
      console.warn('跳过：'+label);
      return result;
    }
    throw new Error(label+OurStory.t("s04.287")+(result?.error?'（'+result.error+'）':''));
  };

  // 事件 07 拍的照片存在日常存档里，事件 09 只读来复现，不改它。
  const pickedPhoto = () => {
    try {
      const store = window.ACT6Mini && window.ACT6Mini.store ? window.ACT6Mini.store() : null;
      return store && store.photoPicked ? store.photoPicked : null;
    } catch (error) {
      console.error(error);
      return null;
    }
  };

  // 给 minigames.js 用的接口：一套对白，一个推进方式
  window.ACT6 = {
    scene, move, image, say, advance, lines, choose, pause, curtain, persist, learn,
    get state(){ return {...state}; }
  };

  const places=[
    {name:OurStory.t("s04.288"),bg:door,story:[0]},
    {name:'楼梯口',bg:stairs,story:[1,4,7]},
    {name:OurStory.t("s04.289"),bg:door,story:[2,9]},
    {name:OurStory.t("s04.290"),bg:door,story:[]},
    {name:'公告栏',bg:board,story:[3,10]},
    {name:OurStory.t("s04.291"),bg:railing,story:[5,8]},
    {name:'操场',bg:field,story:[6]},
    {name:OurStory.t("s04.292"),bg:'scenes/school_exterior_pixel.png',story:[]}
  ];
  const campusDaily={
    0:{id:'roster',action:OurStory.t("s04.293"),when:OurStory.t("s04.294"),note:OurStory.t("s04.295"),guide:OurStory.t("s04.296"),cast:[['朱里',girl(64,82)],['由乃',yuno(79,82)]]},
    2:{id:'classnotes',action:OurStory.t("s04.297"),when:OurStory.t("s04.298"),note:OurStory.t("s04.299"),guide:OurStory.t("s04.300"),cast:[]},
    4:{id:'relay',action:OurStory.t("s04.301"),when:OurStory.t("s04.302"),note:OurStory.t("s04.303"),guide:OurStory.t("s04.304"),cast:[['由乃',yuno(68,82)]]},
    6:{id:'shuttlecock',action:OurStory.t("s04.305"),when:OurStory.t("s04.306"),note:OurStory.t("s04.307"),guide:OurStory.t("s04.308"),cast:[['朱里',girl(64,82)],['由乃',yuno(79,82)]]},
    7:{id:'umbrella',action:OurStory.t("s04.309"),when:OurStory.t("s04.310"),note:OurStory.t("s04.311"),guide:OurStory.t("s04.312"),cast:[['朱里',girl(64,82)],['由乃',yuno(79,82)]]}
  };
  const dailySchedule=[4,0,2,6,7];
  let freeDaily=null;
  const dailyAt=()=>freeDaily&&!freeDaily.finished&&freeDaily.area===campusRoute.area?freeDaily.activity:null;
  const campusCast=()=>dailyAt()?.cast||(places[campusRoute.area].story.includes(state.event)?eventCast[state.event]||[]:[]);
  const campusActionNow=()=>dailyAt()?.action||campusAction[state.event];
  const campusRoute=new CampusRoute(places,state.event===0?2:0,52);
  const eventCast={
    0:[['朱里',girl(70,82)]],1:[['由乃',yuno(70,82)]],
    2:[['朋友甲',friendA(70,82)]],3:[['朱里',girl(67,82)],['由乃',yuno(81,82)]],
    4:[['由乃',yuno(70,82)]],5:[['朋友甲',friendA(70,82)]],
    6:[['朱里',girl(67,82)],['由乃',yuno(81,82)]],
    7:[['由乃',yuno(70,82)]],8:[],9:[['朱里',girl(70,82)]],10:[['朱里',girl(70,82)]]
  };
  const campusDate=[OurStory.t("s04.313"),OurStory.t("s04.314"),OurStory.t("s04.315"),OurStory.t("s04.316"),OurStory.t("s04.317"),OurStory.t("s04.318"),OurStory.t("s04.319"),OurStory.t("s04.320"),OurStory.t("s04.321"),OurStory.t("s04.322"),OurStory.t("s04.323")];
  const campusAction=['还本子','找由乃',OurStory.t("s04.324"),OurStory.t("s04.325"),OurStory.t("s04.326"),OurStory.t("s04.327"),OurStory.t("s04.328"),OurStory.t("s04.329"),OurStory.t("s04.330"),OurStory.t("s04.331"),OurStory.t("s04.332")];
  const campusNotes=[
    OurStory.t("s04.333"),
    OurStory.t("s04.334"),
    OurStory.t("s04.335"),
    OurStory.t("s04.336"),
    OurStory.t("s04.337"),
    OurStory.t("s04.338"),
    OurStory.t("s04.339"),
    OurStory.t("s04.340"),
    OurStory.t("s04.341"),
    OurStory.t("s04.342"),
    OurStory.t("s04.343")
  ];
  // 待机：等待事件的角色不再定格。朱里/由乃用 v2 正面待机帧换 src，
  // 只有单帧的朋友甲/乙用 CSS 轻微起伏；路过的学生本来就是行走 GIF。
  const campusIdle={
    '朱里':{dir:'girl',frames:[0,1],fps:3},
    '由乃':{dir:'friend',frames:[0,8],fps:7}
  };
  // 环境对白：只在自由走动、且站在当前事件区域里时冒一句，不推进剧情、不改存档。
  const campusChatter={
    0:[['朱里',OurStory.t("s04.344")],['朱里',OurStory.t("s04.345")]],
    1:[['由乃',OurStory.t("s04.346")]],
    2:[['朋友甲',OurStory.t("s04.347")],['朋友甲',OurStory.t("s04.348")]],
    3:[['朱里',OurStory.t("s04.349")],['由乃',OurStory.t("s04.350")]],
    4:[['由乃',OurStory.t("s04.351")],['由乃',OurStory.t("s04.352")]],
    5:[['朋友甲',OurStory.t("s04.353")],['朋友甲',OurStory.t("s04.354")]],
    6:[['由乃',OurStory.t("s04.355")],['朱里',OurStory.t("s04.356")]],
    7:[['由乃',OurStory.t("s04.357")],['由乃',OurStory.t("s04.358")]],
    8:[],
    9:[['朱里',OurStory.t("s04.359")],['朱里',OurStory.t("s04.360")]]
  };
  const narration=document.createElement('div');narration.id='campusNarration';narration.hidden=true;document.getElementById('stage').append(narration);
  const backToEnding=document.createElement('button');
  backToEnding.id='dailyBackToEnding';backToEnding.type='button';backToEnding.textContent=OurStory.t("s04.361");backToEnding.hidden=true;
  document.getElementById('stage').append(backToEnding);
  backToEnding.onclick=leaveDailyCampus;
  const hint=document.createElement('div');hint.id='campusHint';hint.hidden=true;document.getElementById('stage').append(hint);
  // 校园期 D.react 的气泡藏在 #mgRoot 里看不见，环境对白单独挂一个校园可见节点。
  const chatter=document.createElement('div');chatter.id='campusChatter';chatter.hidden=true;
  chatter.innerHTML='<b></b><span></span>';document.getElementById('stage').append(chatter);
  let chatterAt=0,chatterHide=0;
  // 事件中途抛异常时的兜底：简短提示 + 重试 / 回校园，存档和事件进度都不动。
  const failure=document.createElement('section');failure.id='eventFailure';failure.hidden=true;
  failure.innerHTML=OurStory.t("s04.362")+
    OurStory.t("s04.363")+
    OurStory.t("s04.364");
  document.getElementById('stage').append(failure);
  const eventRetry=failure.querySelector('#eventRetry'),eventBack=failure.querySelector('#eventBack');
  const held=new Set();
  let campusOpen=false,campusY=84,campusFacing='down',campusMotionUntil=0,lastCampusFrame=0;
  function nearby(){
    if(freeDaily) return !!dailyAt()&&campusY>=77&&Math.abs(campusRoute.x-57)<22;
    if(!places[campusRoute.area].story.includes(state.event))return false;
    // 没有等待角色的场（护栏回想）整片区域都是触发点：站在护栏前就该看到 E 提示，
    // 不像有 NPC 的场那样靠角色站位标记触发点。
    const cast=eventCast[state.event]||[];
    if(cast.length===0)return true;
    return campusY>=77&&(Math.abs(campusRoute.x-55)<19||
      cast.some(([,person])=>Math.abs(campusRoute.x-person.x)<16));
  }
  // 触屏：屏幕上的方向键 + 走到事件点才出现的互动按钮。和键盘共用 held / campusFrame，
  // 事件或对白进行时自动收起，也不压在底部对白框上。
  const pad=document.createElement('div');pad.id='campusPad';pad.hidden=true;
  pad.innerHTML=
    OurStory.t("s04.365")+
    OurStory.t("s04.366")+
    OurStory.t("s04.367")+
    OurStory.t("s04.368");
  document.getElementById('stage').append(pad);
  const interactBtn=document.createElement('button');
  interactBtn.id='campusInteract';interactBtn.type='button';interactBtn.hidden=true;
  document.getElementById('stage').append(interactBtn);
  const padHeld=new Set();
  const coarse=window.matchMedia?window.matchMedia('(pointer: coarse)'):null;
  function usingTouch(){return !!coarse&&(coarse.matches||window.innerWidth<820);}
  for(const btn of pad.querySelectorAll('[data-dir]')){
    const code={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[btn.dataset.dir];
    const press=e=>{e.preventDefault();padHeld.add(code);btn.classList.add('on');
      if(btn.setPointerCapture){try{btn.setPointerCapture(e.pointerId);}catch{}}};
    const release=()=>{padHeld.delete(code);btn.classList.remove('on');};
    btn.addEventListener('pointerdown',press);
    btn.addEventListener('pointerup',release);
    btn.addEventListener('pointercancel',release);
    btn.addEventListener('pointerleave',release);
    btn.addEventListener('lostpointercapture',release);
  }
  interactBtn.addEventListener('click',()=>{if(campusOpen&&!running&&nearby())startEvent();});
  window.addEventListener('resize',()=>updateTouch());
  if(coarse&&coarse.addEventListener)coarse.addEventListener('change',()=>updateTouch());
  function updateTouch(){
    const live=usingTouch()&&campusOpen&&!running&&dialog.hidden;
    pad.hidden=!live;
    if(!live)padHeld.clear();
    const can=live&&nearby();
    interactBtn.hidden=!can;
    if(can)interactBtn.textContent=OurStory.t("s04.369")+campusActionNow();
  }
  function campusActor(){
    const el=actors.querySelector(OurStory.t("s04.370"));if(!el)return;
    const moving=performance.now()<campusMotionUntil;
    const idle={down:0,left:2,right:3,up:4};
    const walk={down:5,left:9,right:13,up:17};
    const frame=moving?walk[campusFacing]+Math.floor(performance.now()/150)%4:idle[campusFacing];
    const src=base+'characters/boy/v2/frames/'+String(frame).padStart(2,'0')+'.png';
    if(el.getAttribute('src')!==src)el.src=src;
    move('和臣',campusRoute.x,campusY);
  }
  // 等待事件的角色按正面待机帧换 src；相位用站位错开，避免两人同步眨眼。
  function campusNpcs(now){
    const t=now/1000;
    for(const el of actors.querySelectorAll('[data-idle]')){
      const cfg=campusIdle[el.dataset.idle];if(!cfg)continue;
      const n=cfg.frames[1]-cfg.frames[0]+1;
      const phase=(parseFloat(el.style.left)||0)*0.13;
      const f=cfg.frames[0]+(Math.floor(t*cfg.fps+phase)%n);
      const src=base+'characters/'+cfg.dir+'/v2/frames/'+String(f).padStart(2,'0')+'.png';
      if(el.getAttribute('src')!==src)el.src=src;
    }
  }
  function updateHint(){
    hint.hidden=!campusOpen;
    backToEnding.hidden=!(freeDaily&&campusOpen&&!running);
    if(campusOpen)hint.textContent=nearby()?'E · '+campusActionNow()+OurStory.t("s04.371"):OurStory.t("s04.372");
    updateTouch();
  }
  function showCampus(){
    if(state.event>=events.length&&!freeDaily){
      if(title.textContent!==OurStory.t("s04.373")){
        scene(OurStory.t("s04.374"),OurStory.t("s04.375"),board,{和臣:boy(42,82),朱里:girl(64,82)});
      }
      campusOpen=false;hint.hidden=true;narration.hidden=true;chatter.hidden=true;end.hidden=false;
      backToEnding.hidden=true;
      window.ACT6Mini?.refreshEntry();
      if(window.BGM)BGM.play('ending',{fade:2.2});
      updateTouch();return;
    }
    dialogueSettings.close();campusOpen=true;dialog.hidden=true;panel.hidden=true;panel.classList.remove('campus');
    if(window.BGM)BGM.play(campusTrack(state.event),{fade:1.4});
    const p=places[campusRoute.area],next=state.event;
    const cast={和臣:boy(campusRoute.x,campusY,'idle_'+campusFacing+'.png')};
    const waiting=campusCast();
    for(const [name,data] of waiting)cast[name]=data;
    const time=freeDaily?freeDaily.activity.when:next===2&&state.timingDeferred?OurStory.t("s04.376"):campusDate[next];
    scene(p.name,time,p.bg,cast);
    narration.textContent=freeDaily
      ?(freeDaily.finished?OurStory.t("s04.377"):dailyAt()?.note||freeDaily.activity.guide)
      :campusNotes[next];narration.hidden=false;
    actors.querySelector(OurStory.t("s04.378"))?.classList.add('exploring');
    if(waiting.length){
      for(const [name] of waiting){
        const el=actors.querySelector('[data-actor="'+name+'"]');if(!el)continue;
        if(campusIdle[name])el.dataset.idle=name;else el.classList.add('idle-bob');
      }
    }
    chatter.hidden=true;chatterAt=performance.now()+2200;
    for(let i=0;i<2;i++){
      const npc=document.createElement('img');npc.className='actor small passerby '+(i?'left':'right');
      npc.src=base+'characters/npc_generated/'+(i?'girl_walk_left.gif':'boy_walk_right.gif');
      npc.alt=OurStory.t("s04.379");npc.style.left=(19+i*59)+'%';npc.style.top=(82+i*3)+'%';
      npc.style.animationDelay=(-i*3)+'s';actors.append(npc);
    }
    updateHint();
  }
  function showEventFailure(index,error){
    console.error(error);
    if(dropChoice){dropChoice();dropChoice=null;}
    dialogueSettings.close();dialog.hidden=true;pending=null;panel.hidden=true;
    // 主线这几场是 DOM 面板 / 画布玩法：中途出错时收掉，重试不会叠出第二层。
    for(const node of document.querySelectorAll('#mgCards,#mgTiming,.timing-dusk,#mgMemory,.memory-vignette,.memory-photo,#mgBulletin,.bulletin-ghost'))node.remove();
    eventRetry.onclick=()=>{if(!running)runEvent(index);};
    eventBack.onclick=()=>{failure.hidden=true;showCampus();};
    failure.hidden=false;
    updateTouch();
  }
  async function runEvent(index){
    failure.hidden=true;running=true;
    if(window.BGM)BGM.play(eventTrack(index),{fade:1.2});
    try{
      await events[index]();
      if(index===10) return;
      if(index===1&&state.inquiryArrival){
        index=2;
        persist({event:index});
        await event03(state.inquiryArrival);
      }
      persist({event:index+1});
      await curtain(250);
      showCampus();
    }
    catch(error){showEventFailure(index,error);}
    finally{running=false;}
  }
  async function startEvent(){
    if(!campusOpen||running||!nearby()||window.ACT6Mini?.busy||window.ACT6Mini?.hubOpen)return;
    campusOpen=false;hint.hidden=true;narration.hidden=true;chatter.hidden=true;backToEnding.hidden=true;
    padHeld.clear();updateTouch();
    if(freeDaily){
      const activity=dailyAt();
      running=true;
      try{
        const result=await window.ACT6Mini.play(activity.id,{calendarTime:activity.when});
        if(result?.completed)freeDaily.finished=true;
        if(!result?.completed&&!result?.cancelled)await lines([[OurStory.t("s04.380"),OurStory.t("s04.381")]]);
      }
      finally{running=false;showCampus();}
      return;
    }
    await runEvent(state.event);
  }
  function campusFrame(now){
    const dt=lastCampusFrame?Math.min(.05,(now-lastCampusFrame)/1000):0;lastCampusFrame=now;
    if(!chatter.hidden&&now>=chatterHide)chatter.hidden=true;
    if(campusOpen&&!running&&!window.ACT6Mini?.hubOpen&&!window.ACT6Mini?.busy){
      const dx=Number(held.has('KeyD')||held.has('ArrowRight')||padHeld.has('ArrowRight'))-Number(held.has('KeyA')||held.has('ArrowLeft')||padHeld.has('ArrowLeft'));
      const dy=Number(held.has('KeyS')||held.has('ArrowDown')||padHeld.has('ArrowDown'))-Number(held.has('KeyW')||held.has('ArrowUp')||padHeld.has('ArrowUp'));
      if(dx||dy){
        const speed=dx&&dy?Math.SQRT1_2:1;
        if(dx){
          const proposed=campusRoute.x+dx*dt*29*speed;
          const castHere=freeDaily?[]:campusCast();
          const blocked=campusY>78&&castHere.some(([,person])=>Math.abs(proposed-person.x)<11&&Math.abs(proposed-person.x)<Math.abs(campusRoute.x-person.x));
          if(!blocked){const step=campusRoute.move(dx,dt*29*speed);if(step.changed)showCampus();}
        }
        campusY=Math.max(70,Math.min(90,campusY+dy*dt*23*speed));
        campusFacing=dy?(dy<0?'up':'down'):(dx<0?'left':'right');campusMotionUntil=now+75;
        campusActor();updateHint();
      }else if(now>=campusMotionUntil)campusActor();
      campusNpcs(now);
      if(dialog.hidden&&panel.hidden&&places[campusRoute.area].story.includes(state.event)&&now>=chatterAt){
        const pool=campusChatter[state.event]||[];
        if(pool.length){
          const pick=pool[Math.floor(Math.random()*pool.length)];
          chatter.querySelector('b').textContent=pick[0];
          chatter.querySelector('span').textContent=pick[1];
          chatter.hidden=false;chatterHide=now+2400;
          chatterAt=now+7000+Math.random()*5000;
        }else chatterAt=now+4000;
      }
    }
    requestAnimationFrame(campusFrame);
  }
  requestAnimationFrame(campusFrame);
  dialog.addEventListener('click',advance);
  document.addEventListener('keydown',e=>{
    if(window.ACT6Mini?.hubOpen||(campusOpen&&window.ACT6Mini?.busy))return;
    if(e.code==='Escape'&&freeDaily&&campusOpen&&!running){
      e.preventDefault();leaveDailyCampus();return;
    }
    const onControl=e.target instanceof Element&&!!e.target.closest('button,a,input,select,textarea,[role="button"]');
    if(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){
      if(campusOpen){held.add(e.code);e.preventDefault();}return;
    }
    if(campusOpen&&(e.code==='KeyE'||(e.code==='Enter'&&!onControl))){e.preventDefault();if(!e.repeat)startEvent();return;}
    if(['Enter','Space','KeyE'].includes(e.code)){
      // 焦点在按钮/选项上时，回车和空格留给按钮自己触发，别被对白推进吃掉。
      if(onControl&&(e.code==='Enter'||e.code==='Space'))return;
      e.preventDefault();if(!dialog.hidden)advance();
    }
  });
  document.addEventListener('keyup',e=>held.delete(e.code));
  function clearCampusInput(){held.clear();padHeld.clear();campusMotionUntil=0;pad.querySelectorAll('[data-dir].on').forEach(b=>b.classList.remove('on'));}
  window.addEventListener('blur',clearCampusInput);
  window.addEventListener('game-settings-open',clearCampusInput);
  document.getElementById('endNext').onclick=()=>{location.href='../index.html';};
  function leaveDailyCampus(){
    if(!freeDaily||!campusOpen||running)return;
    freeDaily=null;held.clear();padHeld.clear();showCampus();
  }
  document.getElementById('endDaily').onclick=async()=>{
    end.hidden=true;
    const labels=dailySchedule.map(area=>{
      const activity=campusDaily[area];
      return activity.when+' · '+activity.action;
    });
    const choice=await choose(OurStory.t("s04.382"),labels.concat(OurStory.t("s04.383")));
    if(choice>=dailySchedule.length){end.hidden=false;return;}
    const area=dailySchedule[choice];
    freeDaily={area,activity:campusDaily[area],finished:false};
    campusRoute.area=area===2?1:2;
    campusRoute.x=52;
    campusY=84;
    showCampus();
  };
  window.__act6={get state(){return {...state};},get campus(){return {area:campusRoute.area,x:campusRoute.x,y:campusY,open:campusOpen,event:state.event,nearby:nearby(),target:places.findIndex(p=>p.story.includes(state.event))};},reset(){(globalThis.StorySave || localStorage).removeItem(saveKey);location.reload();},startAt(i){persist({event:i});location.reload();},daily(id){return playDaily(id);}};
  // ?daily=1 / ?daily=relay 直接进日常目录或单个小游戏，不跑剧情
  const fromDaily = new URLSearchParams(location.search).get('daily');
  if (!fromDaily) {
    if(state.event===0){
      if(window.BGM)BGM.play('morning',{fade:1.6});
      scene(OurStory.t("s04.384"),OurStory.t("s04.385"),door,{和臣:boy(campusRoute.x,campusY,'idle_left.png')});
      lines([[OurStory.t("s04.386"),OurStory.t("s04.387")]])
        .then(showCampus).catch(error=>{console.error(error);showCampus();});
    }else showCampus();
  }
})();
