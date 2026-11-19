/* 第三幕 · 校园日常 — 章节壳
 *
 * 负责：加载资源、目录、按顺序串起四个小游戏、统一的按键路由。
 * 小游戏自己不知道彼此存在，也不知道章节怎么结束——它只调 host.done()。
 */
(function (global) {
  "use strict";

  const D = global.DAILY;
  const W = D.W, H = D.H;

  const ASSETS = {
    corridor: "../assets/scenes/school_corridor_door_pixel.png",
    stair: "../act4/after-broadcast/assets/stairwell.png",
    railing: "../assets/scenes/school_corridor_railing_pixel.png",
    board: "../assets/scenes/school_corridor_board_lowered_512.png",
    ballSheet: "../assets/minigame/ball_sheet.png",
    dayField: "../assets/scenes/school_exterior_pixel.png",
    g01Handoff: "../assets/cg/act5/story_g01_handoff_512.png",
    g03Bench: "../assets/cg/act5/story_g03_bench_512.png",
    g04Exit: "../assets/cg/act5/story_g04_exit_512.png",
    iconMon: "../assets/minigame/icon_day_mon.png",
    iconTue: "../assets/minigame/icon_day_tue.png",
    iconWed: "../assets/minigame/icon_day_wed.png",
    iconThu: "../assets/minigame/icon_day_thu.png",
    iconFri: "../assets/minigame/icon_day_fri.png",
    iconNextMon: "../assets/minigame/icon_day_nextmon.png",
    boy: "../assets/characters/boy/v2/boy_sheet_act5.png",
    girl: "../assets/characters/girl/v2/girl_sheet_act5_carry.png",
    friend: "../assets/characters/friend/v2/friend_sheet_act5_carry.png",
    npcBoyDown: "../assets/characters/npc_generated/boy_walk_down_sheet.png",
    npcBoyUp: "../assets/characters/npc_generated/boy_walk_up_sheet.png",
    npcBoyLeft: "../assets/characters/npc_generated/boy_walk_left_sheet.png",
    npcBoyRight: "../assets/characters/npc_generated/boy_walk_right_sheet.png",
    npcGirlDown: "../assets/characters/npc_generated/girl_walk_down_sheet.png",
    npcGirlUp: "../assets/characters/npc_generated/girl_walk_up_sheet.png",
    npcGirlLeft: "../assets/characters/npc_generated/girl_walk_left_sheet.png",
    npcGirlRight: "../assets/characters/npc_generated/girl_walk_right_sheet.png"
  };

  // 日常按日期排开，中间插两段只有一个人的短场景。
  const EVENTS = [
    { id: "errand", day: "周一", name: OurStory.t("s03-d.001"), playable: true, key: "errandCompleted" },
    { id: "jurie", day: "周二", name: OurStory.t("s03-d.002"), playable: true, key: "soloJurieCompleted" },
    { id: "search", day: "周三", name: OurStory.t("s03-d.003"), playable: true, key: "searchCompleted" },
    { id: "yuno", day: "周四", name: OurStory.t("s03-d.004"), playable: true, key: "soloYunoCompleted" },
    { id: "word", day: "周五", name: OurStory.t("s03-d.005"), playable: true, key: "wordGameCompleted" },
    { id: "ball", day: "下周一", name: OurStory.t("s03-d.006"), playable: true, key: "ballGameCompleted" }
  ];

  // 每个日期的基础曲：早上到校、放学后、午休/课间。球类活动在玩法开始时
  // 单独换成 ball，散场再回 dusk。
  function cueFor(id) {
    if (!window.BGM) return;
    const track = id === "errand" ? "morning"
      : id === "jurie" ? "dusk"
        : "afternoon";
    BGM.play(track, { fade: 1.4 });
  }

  // 自动时间线的跨日卡。周一 / 周五 / 下周一复用 assets/cg/act5 里的过门 CG；
  // 周三没有对应 CG，先拿走廊图压暗占位。
  // 日期和时间由卡面负责；各游戏自己的日期开场只出现一次，外层不再重述。
  const DAYS = [
    {
      day: "周一", sub: OurStory.t("s03-d.007"), bg: ASSETS.g01Handoff, icon: ASSETS.iconMon, bell: true,
      lines: [[OurStory.t("s03-d.008"), OurStory.t("s03-d.009")]]
    },
    {
      day: "周二", sub: OurStory.t("s03-d.010"), bg: ASSETS.corridor, icon: ASSETS.iconTue,
      lines: []
    },
    {
      day: "周三", sub: OurStory.t("s03-d.011"), bg: ASSETS.corridor, icon: ASSETS.iconWed,
      lines: []
    },
    {
      day: "周四", sub: OurStory.t("s03-d.012"), bg: ASSETS.stair, icon: ASSETS.iconThu,
      lines: []
    },
    {
      day: "周五", sub: OurStory.t("s03-d.013"), bg: ASSETS.g03Bench, icon: ASSETS.iconFri,
      lines: []
    },
    {
      day: "下周一", sub: OurStory.t("s03-d.014"), bg: ASSETS.dayField, icon: ASSETS.iconNextMon,
      lines: []
    }
  ];

  // 默认进来就按时间线走；?hub=1 才显示单场目录（调试 / 清存档）。
  const params = new URLSearchParams(location.search);
  const MANUAL_HUB = params.get("auto") !== "1" && params.get("townAuto") !== "1";
  const DEBUG_HUB = params.get("hub") === "1";
  const campusAreas=[
    {name:OurStory.t("s03-d.015"),image:'corridor'},
    {name:'公告栏',image:'board'},
    {name:'楼梯口',image:'stair'},
    {name:OurStory.t("s03-d.016"),image:'railing'},
    {name:OurStory.t("s03-d.017"),image:'dayField'}
  ];
  // 接上一段三班门口的站位；进入日常后和臣仍在走廊里。
  const campusRoute=new CampusRoute(campusAreas,0,68);
  let campusY=246;
  let campusFacing='down', campusWalkUntil=0;
  let campusChatterAt=0;   // 下一句环境对白的时间戳（performance.now 毫秒）
  const eventArea={errand:1,jurie:1,search:0,yuno:2,word:3,ball:4};
  const campusTargets={errand:55,jurie:55,search:55,yuno:55,word:55,ball:55};
  const campusCast={
    errand:[['girl',330],['friend',402]],
    jurie:[['girl',350]],
    search:[['girl',335],['friend',405]],
    yuno:[['friend',355]],
    word:[['girl',340],['friend',405]],
    ball:[['girl',340],['friend',405]]
  };
  const campusNarration={
    errand:OurStory.t("s03-d.018"),
    jurie:OurStory.t("s03-d.019"),
    search:OurStory.t("s03-d.020"),
    yuno:OurStory.t("s03-d.021"),
    word:OurStory.t("s03-d.022"),
    ball:OurStory.t("s03-d.023")
  };
  const eventAfterglow={
    errand:[["旁白",OurStory.t("s03-d.024")],["朱里",OurStory.t("s03-d.025")]],
    jurie:[["旁白",OurStory.t("s03-d.026")]],
    search:[["旁白",OurStory.t("s03-d.027")]],
    yuno:[["旁白",OurStory.t("s03-d.028")]],
    word:[["旁白",OurStory.t("s03-d.029")],["由乃",OurStory.t("s03-d.030")]],
    ball:[["旁白",OurStory.t("s03-d.031")]]
  };
  let lingeringEvent=null;
  const heartLines={
    errand:OurStory.t("s03-d.032"),
    jurie:OurStory.t("s03-d.033"),
    search:OurStory.t("s03-d.034"),
    word:OurStory.t("s03-d.035"),
    ball:OurStory.t("s03-d.036")
  };
  let heartPause=0, heartTarget=null;
  const heartSeen=new Set();
  // 自由走动时等待角色的随口一句：只在玩家进了事件区域、还没触发时低频冒泡，
  // 让校园不至于静止。开场 / 离开区域即停，不参与任何玩法。
  const campusChatter={
    errand:[["朱里",OurStory.t("s03-d.037")],["由乃",OurStory.t("s03-d.038")],["朱里",OurStory.t("s03-d.039")],["由乃",OurStory.t("s03-d.040")]],
    jurie:[["朱里",OurStory.t("s03-d.041")],["朱里",OurStory.t("s03-d.042")],["朱里",OurStory.t("s03-d.043")]],
    search:[["朱里",OurStory.t("s03-d.044")],["由乃",OurStory.t("s03-d.045")],["朱里",OurStory.t("s03-d.046")],["由乃",OurStory.t("s03-d.047")]],
    yuno:[["由乃",OurStory.t("s03-d.048")],["由乃",OurStory.t("s03-d.049")],["由乃",OurStory.t("s03-d.050")]],
    word:[["由乃",OurStory.t("s03-d.051")],["朱里",OurStory.t("s03-d.052")],["由乃",OurStory.t("s03-d.053")],["朱里",OurStory.t("s03-d.054")]],
    ball:[["由乃",OurStory.t("s03-d.055")],["朱里",OurStory.t("s03-d.056")],["由乃",OurStory.t("s03-d.057")],["朱里",OurStory.t("s03-d.058")]]
  };
  const campusNarrationEl=document.getElementById('campusNarration');
  function nearCampusTarget(ev){return !!ev && eventArea[ev.id]===campusRoute.area && Math.abs(campusRoute.x-campusTargets[ev.id])<=18 && campusY>=214;}


  const GAME = {
    errand: function () { return D.games.errand; },
    jurie: function () { return D.games.soloJurie; },
    search: function () { return D.games.search; },
    yuno: function () { return D.games.soloYuno; },
    word: function () { return D.games.wordgame; },
    ball: function () { return D.games.ball; }
  };

  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const hubEl = document.getElementById("hub");
  const hubList = document.getElementById("hubList");
  const cardEl = document.getElementById("card");
  const cardTitle = document.getElementById("cardTitle");
  const cardBody = document.getElementById("cardBody");
  const chapterEl = document.getElementById("chapter");
  const storyCg = document.getElementById("storyCg");
  const dayCard = document.getElementById("dayCard");
  const dayBg = document.getElementById("dayBg");
  const dayIcon = document.getElementById("dayIcon");
  const dayName = document.getElementById("dayName");
  const daySub = document.getElementById("daySub");

  let current = null;
  let currentResolve = null;
  let last = 0;
  let raf = 0;
  let busy = false;
  const daysShown = [];

  // ---------------------------------------------------------------- host

  const host = {
    setBackground: function () { /* 背景由各小游戏自己画 */ },
    setChapter: function (text) { chapterEl.textContent = OurStory.t("s03-d.059") + text; },
    done: function (result) {
      const r = currentResolve;
      currentResolve = null;
      if (r) r(result);
    }
  };

  function runGame(factory) {
    return new Promise(function (resolve) {
      const game = factory(host);
      current = game;
      currentResolve = function (result) {
        // 小游戏自己的 HUD / 面板在这里统一收掉。
        // 以前只 resolve，谁都不调用 dispose()，G04 的比分牌就一直挂在目录上。
        if (typeof game.dispose === "function") game.dispose();
        resolve(result);
      };
      game.start();
    });
  }

  // ---------------------------------------------------------------- 目录

  function hasFinishedDailyEvents() {
    return !!D.store.chapterDailyDone || EVENTS.every(function (ev) { return !!D.store[ev.key]; });
  }

  function renderHub() {
    hubList.innerHTML = "";
    const nextEvent = EVENTS[nextUnfinishedIndex()];
    const startButton = document.getElementById("hubStart");
    startButton.textContent = nextEvent ? '到' + campusAreas[eventArea[nextEvent.id]].name + '按 E' : OurStory.t("s03-d.060");
    startButton.disabled = !nearCampusTarget(nextEvent);
    EVENTS.forEach(function (ev, index) {
      const done = ev.key && D.store[ev.key];
      const available = index <= nextUnfinishedIndex();
      const li = document.createElement("li");
      li.className = !available ? "locked" : done ? "done" : "playable";
      li.dataset.id = ev.id;

      const day = document.createElement("span");
      day.className = "day";
      day.textContent = ev.day;

      const name = document.createElement("span");
      name.className = "name";
      name.textContent = ev.name + ' · ' + campusAreas[eventArea[ev.id]].name;

      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = done ? "可重访" : available ? "前往" : "以后再去";

      li.append(day, name, tag);
      // 事件由场景内走到对应区域后触发，列表只显示地点和进度。
      hubList.appendChild(li);
    });
    document.getElementById("afterStoryHub").hidden = !hasFinishedDailyEvents();
  }

  function showHub() {
    renderHub();
    if (DEBUG_HUB) {
      hubEl.hidden = false;
      requestAnimationFrame(function () { hubEl.classList.add("show"); });
    } else {
      hubEl.hidden = true;
      hubEl.classList.remove("show");
    }
    const next = EVENTS[nextUnfinishedIndex()];
    chapterEl.textContent = next ? OurStory.t("s03-d.061")+next.day+' · '+campusAreas[campusRoute.area].name : OurStory.t("s03-d.062");
    campusNarrationEl.textContent=next?campusNarration[next.id]:'';
    campusNarrationEl.hidden=!next;
  }

  function hideHub() {
    hubEl.classList.remove("show");
    hubEl.hidden = true;
    campusNarrationEl.hidden = true;
  }

  function showCard(title, body, again) {
    cardTitle.textContent = title;
    cardBody.textContent = body;
    cardEl.hidden = false;
    document.getElementById("afterStoryCard").hidden = !hasFinishedDailyEvents();
    document.getElementById("cardBack").hidden = !MANUAL_HUB;
    requestAnimationFrame(function () { cardEl.classList.add("show"); });
    document.getElementById("cardAgain").onclick = function () {
      cardEl.classList.remove("show");
      cardEl.hidden = true;
      if (again) again();
    };
    document.getElementById("cardBack").onclick = function () {
      cardEl.classList.remove("show");
      cardEl.hidden = true;
      showHub();
    };
  }

  // ---------------------------------------------------------------- 串场

  function openTown(id, auto = false) {
    if (id !== "search" || DEBUG_HUB || D.store.townSaltDone) return false;
    const scene = "salt";
    D.persist({ townPending: scene, townAuto: auto });
    location.href = "../town/index.html?scene=" + scene + (auto ? "&auto=1" : "");
    return true;
  }

  async function playEvent(id) {
    if (busy || !GAME[id]) return;
    const before = nextUnfinishedIndex();
    busy = true;
    hideHub();
    cardEl.hidden = true;

    await D.fadeTo(1, 220);
    cueFor(id);
    if (id === "ball" && window.BGM) BGM.play("ball", { fade: 0.8 });
    await runGame(GAME[id]());
    current = null;
    if (id === "ball" && window.BGM) BGM.play("dusk", { fade: 1.4 });
    lingeringEvent=id;
    await D.fadeTo(1, 200);
    await D.fadeTo(0, 240);
    if(eventAfterglow[id]) await D.lines(eventAfterglow[id]);
    await D.fadeTo(1, 180);
    lingeringEvent=null;
    const after = nextUnfinishedIndex();
    if (after > before && openTown(id)) return;
    if (after >= EVENTS.length) {
      D.persist({ chapterDailyDone: true });
      location.href = 'narrative/index.html?phase=after';
      return;
    }
    if (after > before && after < EVENTS.length) await timeSkip(after);
    await D.fadeTo(0, 240);

    busy = false;
    showHub();
  }

  // ---------------------------------------------------------------- 自动时间线

  function nextUnfinishedIndex() {
    for (let i = 0; i < EVENTS.length; i++) {
      if (!D.store[EVENTS[i].key]) return i;
    }
    return EVENTS.length;
  }

  function resetDaily() {
    EVENTS.forEach(function (ev) { delete D.store[ev.key]; });
    delete D.store.chapterDailyDone;
    delete D.store.townSaltDone;
    delete D.store.townChalkDone;
    delete D.store.townPending;
    delete D.store.townAuto;
    daysShown.length = 0;
    D.persist();
    renderHub();
  }

  /** 黑场里压一张日期卡，再回到画面上说一句短旁白。 */
  async function timeSkip(i) {
    const day = DAYS[i];
    if (EVENTS[i]) cueFor(EVENTS[i].id);
    daysShown.push(day.day);
    dayBg.src = day.bg;
    dayIcon.src = day.icon;
    dayName.textContent = day.day;
    daySub.textContent = day.sub;
    dayCard.hidden = false;
    requestAnimationFrame(function () { dayCard.classList.add("show"); });
    if (day.bell) D.audio.bell();
    await D.sleep(1150);
    dayCard.classList.remove("show");
    await D.sleep(320);
    dayCard.hidden = true;

    chapterEl.textContent = OurStory.t("s03-d.063") + day.day;
    if (day.lines.length) {
      await D.fadeTo(0, 240);
      await D.lines(day.lines);
      await D.fadeTo(1, 180);
    }
  }

  function showChapterCard() {
    showCard(
      OurStory.t("s03-d.064"),
      OurStory.t("s03-d.065") +
      OurStory.t("s03-d.066") +
      OurStory.t("s03-d.067") +
      OurStory.t("s03-d.068"),
      function () { resetDaily(); playAll(0); }
    );
  }

  /** 按时间线往下走。from 省略时从第一个没做完的日期续播。 */
  async function playAll(from) {
    if (busy) return;
    busy = true;
    hideHub();
    cardEl.classList.remove("show");
    cardEl.hidden = true;
    storyCg.hidden = true;
    D.audio.unlock();

    const start = Math.max(0, Math.min(
      typeof from === "number" ? from : nextUnfinishedIndex(),
      EVENTS.length));
    let ballPlayed = false;

    for (let i = start; i < EVENTS.length; i++) {
      if (D.store[EVENTS[i].key]) continue;
      await D.fadeTo(1, 220);
      await timeSkip(i);
      if (EVENTS[i].id === "ball" && window.BGM) BGM.play("ball", { fade: 0.8 });
      await runGame(GAME[EVENTS[i].id]());
      current = null;
      if (D.store[EVENTS[i].key] && openTown(EVENTS[i].id, true)) return;
      // G03 收尾已经说了上课铃；这里补一声，再做周末跳切。
      if (EVENTS[i].id === "word") D.audio.bell();
      if (EVENTS[i].id === "ball") {
        ballPlayed = true;
        if (window.BGM) BGM.play("dusk", { fade: 1.4 });
      }
    }

    // 比分 HUD 已经随 dispose 收掉。散场先看一张收东西的过门 CG，再出结果卡。
    if (ballPlayed) {
      await D.fadeTo(1, 200);
      storyCg.src = ASSETS.g04Exit;
      storyCg.alt = OurStory.t("s03-d.069");
      storyCg.hidden = false;
      chapterEl.textContent = OurStory.t("s03-d.070");
      await D.fadeTo(0, 300);
      await D.lines([[OurStory.t("s03-d.071"), OurStory.t("s03-d.072")]]);
      await D.fadeTo(1, 220);
      storyCg.hidden = true;
      await D.fadeTo(0, 240);
    }

    busy = false;
    D.persist({ chapterDailyDone: true });
    // 结果卡是整章的收束，左上角别还挂着最后一场球赛的场景名
    chapterEl.textContent = OurStory.t("s03-d.073");
    showChapterCard();
  }

  // ---------------------------------------------------------------- 循环

  function drawIdle() {
    const next = nextUnfinishedIndex();
    const backdrop = D.img[campusRoute.areas[campusRoute.area].image];
    if (backdrop) ctx.drawImage(backdrop, 0, 0, W, H);
    else { ctx.fillStyle = "#241f28"; ctx.fillRect(0, 0, W, H); }
    // 目录背后仍然有学生经过，学校不会因主角停下而静止。
    const walk = D.img.npcBoyRight, other = D.img.npcGirlLeft;
    const seconds = performance.now() / 1000;
    const stride = Math.floor(seconds * 4) % 4;
    if (walk) ctx.drawImage(walk, stride * 48, 0, 48, 72, Math.floor((seconds * 25) % 610) - 55, 161, 58, 86);
    if (other) ctx.drawImage(other, stride * 48, 0, 48, 72, 555 - Math.floor((seconds * 22 + 175) % 610), 168, 55, 82);
    const waiting=lingeringEvent ? EVENTS.find(ev=>ev.id===lingeringEvent) : EVENTS[next];
    if(waiting && eventArea[waiting.id]===campusRoute.area){
      const tSec=performance.now()/1000;
      for(const [who,x] of campusCast[waiting.id]||[]){
        // 用 idle 帧呼吸/眨眼，不再冻在第 0 帧；phase 按站位错开，两人不同步。
        D.drawActor(ctx,{key:who,x:x,y:247,face:"down",moving:false,scale:68/48,phase:x*0.13},tSec);
      }
    }
    if (D.img.boy && MANUAL_HUB) {
      const idle={down:0,left:2,right:3,up:4};
      const walking={down:5,left:9,right:13,up:17};
      const moving=performance.now()<campusWalkUntil;
      const spriteFrame=moving ? walking[campusFacing]+Math.floor(performance.now()/105)%4 : idle[campusFacing];
      ctx.drawImage(D.img.boy, spriteFrame*48, 0, 48, 72, Math.round(campusRoute.x/100*W - 34), campusY-102, 68, 102);
      ctx.fillStyle = '#fff0d7'; ctx.font = '12px sans-serif';
      const here=campusRoute.areas[campusRoute.area].name;
      ctx.fillText(here+OurStory.t("s03-d.074"), 12, 275);
      if(nearCampusTarget(waiting))ctx.fillText('E · '+waiting.name, 232, 126);
    }
    // 探索画面直接显示原背景；只有调试目录开启时才压暗。
    if (DEBUG_HUB && !hubEl.hidden) {
      ctx.fillStyle = "rgba(24,18,26,.22)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function frame(ts) {
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;

    if (MANUAL_HUB && !current && !busy && !D.dialogOpen()) {
      const keys=D.keys;
      let dx=0,dy=0;
      if(keys.a||keys.arrowleft)dx--;
      if(keys.d||keys.arrowright)dx++;
      if(keys.w||keys.arrowup)dy--;
      if(keys.s||keys.arrowdown)dy++;
      if(dx||dy){
        const unit=dx&&dy?Math.SQRT1_2:1;
        if(dx){
          const next=EVENTS[nextUnfinishedIndex()];
          const proposed=campusRoute.x+dx*dt*29*unit;
          const castHere=next && eventArea[next.id]===campusRoute.area ? campusCast[next.id]||[] : [];
          const blocked=campusY>220 && castHere.some(([,px]) => {
            const target=px/W*100;
            return Math.abs(proposed-target)<9 && Math.abs(proposed-target)<Math.abs(campusRoute.x-target);
          });
          if(!blocked){const step=campusRoute.move(dx,dt*29*unit);if(step.changed){showHub();campusChatterAt=ts+2200;}}
        }
        campusY=Math.max(198,Math.min(258,campusY+dy*dt*105*unit));
        campusFacing=dy?(dy<0?'up':'down'):(dx<0?'left':'right');
        campusWalkUntil=ts+75;
      }
    }

    // 心动是靠近与停步时偶尔冒出的主观反应，不锁住操作，也不算恋爱数值。
    if (MANUAL_HUB && !current && !busy && !D.dialogOpen() && heartSeen.size<3) {
      const waiting=EVENTS[nextUnfinishedIndex()];
      const cast=waiting && eventArea[waiting.id]===campusRoute.area ? campusCast[waiting.id]||[] : [];
      const girl=cast.find(([who])=>who==='girl');
      const near=girl && Math.abs(campusRoute.x-girl[1]/W*100)<14 && campusY>214;
      const moving=performance.now()<campusWalkUntil;
      if(heartTarget!==waiting?.id){heartTarget=waiting?.id;heartPause=0;}
      heartPause=near&&!moving&&!heartSeen.has(waiting.id) ? heartPause+dt : 0;
      if(heartPause>1.7){
        heartPause=0;heartSeen.add(waiting.id);
        D.react(OurStory.t("s03-d.075"),heartLines[waiting.id],2700);
      }
    }

    // 环境对白：玩家在等待事件的区域里闲逛、还没触发时，角色偶尔冒一句；开场/离开即停。
    if (MANUAL_HUB && !current && !busy && !D.dialogOpen()) {
      const waiting = EVENTS[nextUnfinishedIndex()];
      if (waiting && eventArea[waiting.id]===campusRoute.area && ts >= campusChatterAt) {
        const pool = campusChatter[waiting.id];
        if (pool && pool.length) {
          const line = pool[Math.floor(Math.random()*pool.length)];
          D.react(line[0], line[1], 2400);
          campusChatterAt = ts + 7000 + Math.random()*5000;
        }
      }
    }

    if (current && current.update) current.update(dt);
    ctx.clearRect(0, 0, W, H);
    if (current && current.draw) current.draw(ctx);
    else drawIdle();

    raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- 输入

  D.onPress(function (key) {
    D.audio.unlock();
    if (D.dialogOpen()) { D.advance(); return; }
    if (MANUAL_HUB && !current && !busy) {
      if (["a","A","ArrowLeft","d","D","ArrowRight","w","W","ArrowUp","s","S","ArrowDown"].includes(key)) return;
      if (["e","E","Enter"].includes(key)) {
        const next = nextUnfinishedIndex();
        if (next < EVENTS.length && nearCampusTarget(EVENTS[next])) playEvent(EVENTS[next].id);
        return;
      }
    }
    // F 是四个小游戏共用的「主动发起」。收在章节壳里统一路由，
    // 各游戏只要在 start() 里 D.onPoke(handler) 就能接住，不用各自改 press()。
    if (key.toLowerCase() === "f") { D.poke(); return; }
    if (current && current.press) current.press(key);
  });

  document.getElementById("stage").addEventListener("pointerdown", function () {
    D.audio.unlock();
    if (D.dialogOpen()) D.advance();
  });

  D.on("dialog:start", function () { if (current && current.setFrozen) current.setFrozen(true); });
  D.on("dialog:end", function () { if (current && current.setFrozen) current.setFrozen(false); });

  document.getElementById("hubStart").onclick = function () {
    const next = nextUnfinishedIndex();
    if (next < EVENTS.length && nearCampusTarget(EVENTS[next])) playEvent(EVENTS[next].id);
    else showChapterCard();
  };
  document.getElementById("hubReset").onclick = function () {
    D.wipe();
    renderHub();
  };

  // ---------------------------------------------------------------- 启动

  (async function boot() {
    D.initDialog({
      root: document.getElementById("dialog"),
      who: document.getElementById("who"),
      line: document.getElementById("line")
    });
    const objEl = document.getElementById("obj");
    D.initObjective({
      root: objEl,
      title: objEl.querySelector("b"),
      sub: document.getElementById("objSub")
    });
    D.initHint(document.getElementById("hint"));
    D.initFade(document.getElementById("fade"));
    D.initReact({
      root: document.getElementById("react"),
      btn: document.getElementById("reactBtn")
    });

    try {
      await D.loadAll(ASSETS);
    } catch (e) {
      cardEl.hidden = false;
      cardEl.classList.add("show");
      cardTitle.textContent = "资源没加载上";
      cardBody.textContent = String(e && e.message ? e.message : e);
      return;
    }

    renderHub();
    raf = requestAnimationFrame(frame);

    const next = nextUnfinishedIndex();
    if (!DEBUG_HUB && ["salt", "chalk"].includes(D.store.townPending)) {
      location.href = "../town/index.html?scene=" + D.store.townPending + (D.store.townAuto ? "&auto=1" : "");
      return;
    }
    if (next >= EVENTS.length) {
      D.persist({ chapterDailyDone: true });
      if (!DEBUG_HUB) { location.href = 'narrative/index.html?phase=after'; return; }
      await D.fadeTo(0, 420);chapterEl.textContent = OurStory.t("s03-d.076");showChapterCard();
      return;
    }

    if (MANUAL_HUB) {
      await D.fadeTo(0, 420);
      showHub();
      if (next < EVENTS.length) cueFor(EVENTS[next].id);
      return;
    }

    // 从黑场直接起日期卡，别先露出一帧空走廊。
    playAll(next);
  })();

  // 自检和调试用
  global.__daily = {
    get current() { return current; },
    get busy() { return busy; },
    get daysShown() { return daysShown.slice(); },
    events: EVENTS,
    play: playEvent,
    playAll: playAll,
    hub: function () { showHub(); },
    store: function () { return D.store; }
  };

})(window);
