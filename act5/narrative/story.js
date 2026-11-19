(function () {
  "use strict";
  const W = 512, H = 288;
  const canvas = document.getElementById("scene"), ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const cg = document.getElementById("cg"), shade = document.getElementById("shade");
  const dialog = document.getElementById("dialog"), who = document.getElementById("who"), line = document.getElementById("line");
  const choice = document.getElementById("choice"), choiceQuestion = document.getElementById("choiceQuestion"), choiceItems = document.getElementById("choiceItems");
  const end = document.getElementById("end"), endTitle = document.getElementById("endTitle"), endBody = document.getElementById("endBody"), next = document.getElementById("next");
  const emotionTitle = document.getElementById("emotionTitle"), emotionLine = document.getElementById("emotionLine");
  const emotion = new StoryEmotion(document.getElementById("emotion"));
  const ASSET = {
    classroom: "../../assets/scenes/school_classroom_pixel.png",
    door: "../../assets/scenes/school_corridor_door_pixel.png",
    railing: "../../assets/scenes/school_corridor_railing_pixel.png",
    exit: "../../assets/cg/act5/story_g04_exit_512.png",
    corridorExit: "../../assets/cg/act5/story_g04_to_corridor_512.png",
    notebookOpen: "../../assets/minigame/prop_notebook_open.png",
    notebook: "../../assets/minigame/prop_notebook.png",
    boy: "../../assets/characters/boy/v2/boy_sheet_v2.png",
    girl: "../../assets/characters/girl/v2/girl_sheet_v2.png",
    friend: "../../assets/characters/friend/v2/friend_sheet_v2.png"
  };
  const im = {};
  const actors = { boy: null, girl: null, friend: null };
  const KEY = "our-story-act5-narrative-v1";
  const DAILY_KEY = "our-story-act5-daily-v1";
  const PHASE_AFTER = new URLSearchParams(location.search).get("phase") === "after";

  function baseTrack() { return PHASE_AFTER ? "dusk" : "afternoon"; }
  let saved = {};
  try { saved = JSON.parse((globalThis.StorySave || localStorage).getItem(KEY) || "{}") || {}; } catch { saved = {}; }
  let metYunoAtSchool = false;
  try {
    const school = JSON.parse((globalThis.StorySave || localStorage).getItem("our-story-act2-corridor-flow-v2"));
    metYunoAtSchool = school?.metYuno === true;
  } catch { /* Older saves start with the introduction. */ }
  let scene = "loading", background = "classroom", now = 0, last = 0;
  let lines = [], lineIndex = 0, lineDone = null, timer = 0;
  let chosen = null, choices = [];
  let prop = null;

  function persist(patch) {
    Object.assign(saved, patch);
    try { (globalThis.StorySave || localStorage).setItem(KEY, JSON.stringify(saved)); } catch { /* private browsing */ }
  }
  function load(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(OurStory.t("s03.001", { p1: src })));
      image.src = src;
    });
  }
  function actor(key, x, frame = 0, y = 244) { return { key, x, y, frame, motion: null, alpha: 1 }; }
  function setStage(id, bg, setup = {}) {
    scene = id; background = bg; cg.hidden = true; prop = null;
    Object.keys(actors).forEach((key) => { actors[key] = setup[key] || null; });
    end.hidden = true; choice.hidden = true;
    document.getElementById("chapter").textContent = OurStory.t("s03.002", { p1: id === "reveal" ? OurStory.t("s03.094") : OurStory.t("s03.095") });
  }
  function showCG(src, alt) { cg.src = src; cg.alt = alt; cg.hidden = false; }
  function showProp(key, x, y) { prop = { key, x, y, motion: null }; }
  function moveProp(x, y, seconds) {
    if (!prop) return Promise.resolve();
    return new Promise((resolve) => {
      prop.motion = { fromX: prop.x, fromY: prop.y, toX: x, toY: y, start: performance.now(), duration: seconds * 1000, resolve };
    });
  }
  function showLine() {
    clearInterval(timer);
    const item = lines[lineIndex];
    if (!item) {
      dialog.hidden = true;
      if (window.BGM) BGM.unduck(700);
      const done = lineDone; lineDone = null;
      if (done) done();
      return;
    }
    who.textContent = item[0]; line.textContent = "";
    const pose = item[2] || {};
    if (actors.boy) actors.boy.frame = pose.boy !== undefined ? pose.boy : (item[0] === "和臣" ? 24 : 0);
    if (actors.girl) actors.girl.frame = pose.girl !== undefined ? pose.girl : (item[0] === "朱里" ? 26 : 0);
    if (actors.friend) actors.friend.frame = pose.friend !== undefined ? pose.friend : (item[0] === "由乃" ? 29 : 0);
    let shown = 0;
    timer = setInterval(() => {
      line.textContent = item[1].slice(0, ++shown);
      if (shown >= item[1].length) clearInterval(timer);
    }, 27);
  }
  function say(items) {
    if (window.BGM) BGM.duck(0.55, 400);
    return new Promise((resolve) => {
      lines = items; lineIndex = 0; lineDone = resolve;
      dialog.hidden = false; showLine();
    });
  }
  function advance() {
    if (dialog.hidden) return false;
    const item = lines[lineIndex];
    if (item && line.textContent.length < item[1].length) {
      clearInterval(timer); line.textContent = item[1];
    } else { lineIndex++; showLine(); }
    return true;
  }
  function choose(question, options) {
    return new Promise((resolve) => {
      chosen = resolve; choices = options;
      choiceQuestion.textContent = question; choiceItems.innerHTML = "";
      options.forEach((option, index) => {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = option;
        button.addEventListener("click", () => pick(index));
        choiceItems.appendChild(button);
      });
      choice.hidden = false;
    });
  }
  function pick(index) {
    if (!chosen || !choices[index]) return;
    const done = chosen; chosen = null; choice.hidden = true;
    done(index);
  }
  async function regulate(kind, title, description) {
    scene = kind === "quiet" ? "quiet" : "emotion";
    emotionTitle.textContent = title;
    emotionLine.textContent = description;
    // 心绪互动是短促的主观段：encounter / familiar 用 tense，
    // 本子那一段是「知道了一件事」，不升紧张度，只把音乐压下去。
    if (window.BGM) {
      if (kind === "quiet") BGM.duck(0.35, 600);
      else BGM.play("tense", { fade: 0.8 });
    }
    await emotion.start(kind);
    persist(kind === "quiet" ? { disclosureRegulated: true } : { firstRegulated: true });
    if (window.BGM) {
      if (kind === "quiet") BGM.unduck(900);
      else BGM.play(baseTrack(), { fade: 1.2 });
    }
  }
  function finish(title, body, href, label, options) {
    scene = "end";
    const opt = options || {};
    endTitle.textContent = title; endBody.textContent = body;
    next.href = href; next.textContent = label;
    // 收尾是整条流程的最后一屏：回到根目录开始页时，要跳出第一幕里的
    // storyframe；否则开始页会被装进那个小框里。
    if (opt.top) next.setAttribute("target", "_top");
    else next.removeAttribute("target");
    end.hidden = false;
  }

  async function intro() {
    setStage("nextDay", "classroom", { boy: actor("boy", 205, 29, 251) });
    await say([["旁白", OurStory.t("s03.003")], [OurStory.t("s03.004"), OurStory.t("s03.005")]]);
    scene = "greeting";
    showCG("../../assets/scenes/cg_doorway_wave_v2.png", OurStory.t("s03.006"));
    await say([["朱里", OurStory.t("s03.007")], ["和臣", OurStory.t("s03.008")]]);
    await regulate("encounter", OurStory.t("s03.009"), OurStory.t("s03.010"));
    setStage("normalTalk", "classroom", { boy: actor("boy", 205, 0, 251), girl: actor("girl", 75, 0, 238) });
    await say([["朱里", OurStory.t("s03.011")], ["和臣", OurStory.t("s03.012")], ["朱里", OurStory.t("s03.013")], ["和臣", OurStory.t("s03.014")], ["旁白", OurStory.t("s03.015")]]);

    setStage("ordinaryDays", "door", { boy: actor("boy", 305, 2, 246) });
    await say([["旁白", OurStory.t("s03.016")], ["旁白", OurStory.t("s03.017")]]);
    setStage("meetingAgain", "door", { boy: actor("boy", 315, 2, 246), girl: actor("girl", 265, 3, 246) });
    await say([["旁白", OurStory.t("s03.018")], ["朱里", OurStory.t("s03.019")], ["和臣", OurStory.t("s03.020")]]);
    await say([["旁白", OurStory.t("s03.021")], ["旁白", OurStory.t("s03.022")]]);

    setStage("friendIntro", "door", { boy: actor("boy", 350, 2, 246), girl: actor("girl", 270, 3, 246), friend: actor("friend", 195, 3, 246) });
    await say([
      ["由乃", OurStory.t("s03.023")],
      ["朱里", OurStory.t("s03.024")],
      ["由乃", OurStory.t(metYunoAtSchool ? "s03.yuno.seen" : "s03.025")],
      ["和臣", OurStory.t(metYunoAtSchool ? "s03.yuno.reply" : "s03.026")],
      ["朱里", OurStory.t("s03.027")],
      ["由乃", OurStory.t("s03.028")],
      ["朱里", OurStory.t("s03.029")]
    ]);
    persist({ metYuno: true });
    const topic = await choose(OurStory.t("s03.030"), [OurStory.t("s03.031"), OurStory.t("s03.032"), OurStory.t("s03.033")]);
    persist({ firstTrioTopic: ["theirConversation", "broadcast", "listen"][topic] });
    if (topic === 0) await say([["和臣", OurStory.t("s03.034")], ["由乃", OurStory.t("s03.035")], ["朱里", OurStory.t("s03.036")]]);
    if (topic === 1) await say([["和臣", OurStory.t("s03.037")], ["由乃", OurStory.t("s03.038")], ["朱里", OurStory.t("s03.039")]]);
    if (topic === 2) await say([["旁白", OurStory.t("s03.040")], ["由乃", OurStory.t("s03.041")], ["和臣", OurStory.t("s03.042")]]);
    await say([["由乃", OurStory.t("s03.043")],
      ["朱里", OurStory.t("s03.044")],
      ["和臣", OurStory.t("s03.045")],
      ["旁白", OurStory.t("s03.046")]]);
    persist({ introCompleted: true });
    finish(OurStory.t("s03.047"), OurStory.t("s03.048"), "../daily.html", OurStory.t("s03.049"));
  }

  async function afterDaily() {
    // 开场接 G04 散场：球停、比分牌收起、三个人收东西。
    setStage("afterActivities", "railing", { boy: actor("boy", 170, 0, 244), friend: actor("friend", 265, 0, 244), girl: actor("girl", 350, 0, 244) });
    showCG(ASSET.exit, OurStory.t("s03.050"));
    await say([["旁白", OurStory.t("s03.051")], ["旁白", OurStory.t("s03.052")]]);
    cg.hidden = true;
    await say([["朱里", OurStory.t("s03.053")], ["由乃", OurStory.t("s03.054")], ["朱里", OurStory.t("s03.055")], ["和臣", OurStory.t("s03.056")]]);
    // 朱里先走。过门 CG 的构图就是她往教室门走，和臣与由乃留在走廊。
    showCG(ASSET.corridorExit, OurStory.t("s03.057"));
    await say([["旁白", OurStory.t("s03.058")]]);
    cg.hidden = true;

    setStage("reveal", "railing", { boy: actor("boy", 200, 0, 246), friend: actor("friend", 300, 3, 246) });
    showProp("notebookOpen", 286, 194);
    await say([
      ["旁白", OurStory.t("s03.059")],
      ["和臣", OurStory.t("s03.060")],
      ["由乃", OurStory.t("s03.061")],
      ["和臣", OurStory.t("s03.062")],
      ["由乃", OurStory.t("s03.063")]
    ]);
    await say([
      ["旁白", OurStory.t("s03.064")],
      ["由乃", OurStory.t("s03.065")],
      ["和臣", OurStory.t("s03.066")],
      ["由乃", OurStory.t("s03.067")],
      ["和臣", OurStory.t("s03.068")],
      ["由乃", OurStory.t("s03.069")]
    ]);
    await say([
      ["和臣", OurStory.t("s03.070")],
      ["旁白", OurStory.t("s03.071")],
      ["旁白", OurStory.t("s03.072")]
    ]);
    showProp("notebook", 286, 192);
    await say([
      ["和臣", OurStory.t("s03.073")],
      ["由乃", OurStory.t("s03.074")]
    ]);
    shade.style.opacity = ".24";
    await regulate("quiet", OurStory.t("s03.075"), OurStory.t("s03.076"));
    shade.style.opacity = "0";
    const reply = await choose(OurStory.t("s03.077"), [OurStory.t("s03.078"), OurStory.t("s03.096")]);
    persist({ disclosureHeard: true, likedPersonKnown: false, disclosureReply: reply === 0 ? "asked" : "silent" });
    if (reply === 0) {
      await say([["和臣", OurStory.t("s03.079")], ["由乃", OurStory.t("s03.080")], ["旁白", OurStory.t("s03.081"), { friend: 33 }]]);
    } else {
      await say([["旁白", OurStory.t("s03.082")], ["旁白", OurStory.t("s03.083"), { friend: 33 }]]);
    }
    const arrival = moveProp(222, 194, .7);
    await say([
      ["由乃", OurStory.t("s03.084"), { friend: 33 }],
      ["由乃", OurStory.t("s03.085")],
      ["和臣", OurStory.t("s03.086")],
      [OurStory.t("s03.087"), OurStory.t("s03.088")]
    ]);
    await arrival;
    finish(OurStory.t("s03.089"), OurStory.t("s03.090"), "../../act6/index.html", OurStory.t("s03.091"), { top: true });
  }

  function drawActor(person) {
    const image = im[person.key];
    if (!image) return;
    let frame = person.frame;
    if (person.motion) {
      const m = person.motion;
      const progress = Math.min(1, (performance.now() - m.start) / m.duration);
      person.x = m.from + (m.to - m.from) * progress;
      frame = m.frame + Math.floor(now * 10) % 4;
      if (progress >= 1) { person.motion = null; person.frame = m.to > m.from ? 3 : 2; m.resolve(); }
    }
    const scale = 1.4, w = 48 * scale, h = 72 * scale;
    ctx.drawImage(image, frame * 48, 0, 48, 72, Math.round(person.x - w / 2), Math.round(person.y - h), Math.round(w), Math.round(h));
  }
  function drawProp() {
    if (!prop) return;
    const image = im[prop.key];
    if (!image) return;
    if (prop.motion) {
      const m = prop.motion;
      const progress = Math.min(1, (performance.now() - m.start) / m.duration);
      prop.x = m.fromX + (m.toX - m.fromX) * progress;
      prop.y = m.fromY + (m.toY - m.fromY) * progress;
      if (progress >= 1) { prop.motion = null; m.resolve(); }
    }
    ctx.drawImage(image, Math.round(prop.x), Math.round(prop.y));
  }
  function frame(t) {
    const dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t; now += dt;
    emotion.update(dt);
    ctx.clearRect(0, 0, W, H);
    if (im[background]) ctx.drawImage(im[background], 0, 0, W, H);
    for (const person of Object.values(actors).filter(Boolean).sort((a, b) => a.y - b.y)) drawActor(person);
    drawProp();
    requestAnimationFrame(frame);
  }
  document.addEventListener("keydown", (event) => {
    if (["Space", "Enter", "KeyE", "Digit1", "Digit2", "Digit3", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.code)) event.preventDefault();
    if (emotion.active) {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"].includes(event.code)) emotion.nudge(event.code);
      if (!event.repeat && ["Space", "Enter", "KeyE"].includes(event.code)) emotion.fire();
      return;
    }
    if (!dialog.hidden && ["KeyE", "Enter", "Space"].includes(event.code)) { advance(); return; }
    if (!end.hidden && !event.repeat && ["KeyE", "Enter"].includes(event.code)
      && !event.target.closest?.("button")) { next.click(); return; }
    if (!choice.hidden && /^Digit[123]$/.test(event.code)) pick(Number(event.code.slice(-1)) - 1);
  });
  dialog.addEventListener("click", advance);
  document.getElementById("replay").addEventListener("click", () => { location.href = location.pathname + location.search; });
  Promise.all(Object.entries(ASSET).map(async ([key, src]) => { im[key] = await load(src); }))
    .then(() => {
      if (window.BGM) BGM.play(baseTrack(), { fade: 1.6 });
      return PHASE_AFTER ? afterDaily() : intro();
    })
    .catch((error) => { finish(OurStory.t("s03.092"), String(error), "../daily.html", OurStory.t("s03.093")); });
  requestAnimationFrame(frame);
  window.__narrative = {
    get scene() { return scene; },
    get lineIndex() { return lineIndex; },
    get emotion() { return { active: emotion.active, kind: emotion.kind, attempts: emotion.attempts, phase: emotion.phase, pull: emotion.pull, flight: emotion.flight && {good: emotion.flight.good} }; },
    get save() { return saved; },
    get actors() { return actors; },
    get prop() { return prop ? { key: prop.key, x: prop.x, y: prop.y } : null; }
  };
})();
