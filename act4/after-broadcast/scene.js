(() => {
  "use strict";
  const W = 512, H = 288;
  const canvas = document.getElementById("scene"), ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const cg = document.getElementById("cg"), memoryMontage = document.getElementById("memoryMontage"), fade = document.getElementById("fade");
  const memoryShards = [...memoryMontage.querySelectorAll(".memory-shard")], memoryPortrait = document.getElementById("memoryPortrait");
  const blushCut = document.getElementById("blushCut"), blushBoy = document.getElementById("blushBoy"), blushGirl = document.getElementById("blushGirl");
  const dialog = document.getElementById("dialog"), who = document.getElementById("who"), line = document.getElementById("line");
  const caption = document.getElementById("caption"), captionWho = document.getElementById("captionWho"), captionLine = document.getElementById("captionLine");
  const controls = document.getElementById("controls"), narration = document.getElementById("narration"), hint = document.getElementById("hint");
  const autoButton = document.getElementById("auto"), inspectButton = document.getElementById("inspect"), ending = document.getElementById("ending");
  const SRC = {
    door: "../../act2/broadcast-bridge/assets/broadcast_corridor.png",
    doorOpen: "../../act2/broadcast-bridge/assets/broadcast_corridor_open.png",
    railing: "assets/railing.png",
    railingNotice: "assets/railing_notice.png",
    stair: "assets/stairwell.png",
    snack: "assets/cg_snack_handoff_v2.png",
    final: "../../assets/scenes/cg_corridor_lean_back.png",
    doorwayMemory: "../../assets/scenes/cg_doorway_wave_v2.png",
    boardMemory: "../../assets/scenes/school_corridor_board_lowered_512.png",
    broadcastMemory: "../../act2/broadcast-bridge/assets/cg_turn_to_zhuli_single_desk.png",
    boy: "../../assets/characters/boy/v2/boy_sheet_v2.png",
    girl: "../../assets/characters/girl/v2/girl_sheet_v2.png"
  };
  // ---- 前两幕留下的回响 -------------------------------------------------
  // 第二幕的结算评价（主题 + 她当时说的那句）和第三幕的广播结果都存在
  // localStorage 里；这里是不同页面，不能 import 前两幕的台词表，只读存档。
  // 旧存档没有这些键时一律走原来的台词，不报错、不降级体验。
  function readSave(key) {
    try { const raw = (globalThis.StorySave || localStorage).getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  const ACT2_EVAL = readSave("our-story-act2-board-eval-v1");
  const ACT3_RESULT = readSave("act3-result-v1");

  // 三档：接力全接住 / 被她补位 ≥2 次 / 一般完成。只换台词，不换走向。
  const ACT3_VARIANT = (() => {
    const r = ACT3_RESULT;
    if (!r) return "normal";
    const total = Number(r.relaysTotal) || 0;
    const caught = Number(r.relaysCaught) || 0;
    if (total > 0 && caught >= total) return "sync";
    if ((Number(r.rescues) || 0) >= 2) return "rescued";
    return "normal";
  })();

  const BOARD_MEMORY_TEXT = (() => {
    const e = ACT2_EVAL;
    if (!e || !e.themeName) return OurStory.t("s02-06.001");
    const said = e.evals && e.evals[0] && e.evals[0].text
      ? "「" + String(e.evals[0].text).replace(/[。！？!?]$/, "") + "」"
      : OurStory.t("s02-06.002");
    return OurStory.t("s02-06.003") + e.themeName + OurStory.t("s02-06.004") + said + "。";
  })();

  /** 和臣接过话筒之后那几句，按广播的结果换一版。 */
  function firstWordLines() {
    if (ACT3_VARIANT === "sync") {
      return [
        ["和臣", OurStory.t("s02-06.005")],
        ["朱里", OurStory.t("s02-06.006")],
        ["和臣", OurStory.t("s02-06.007")],
        ["朱里", OurStory.t("s02-06.008")],
        ["和臣", OurStory.t("s02-06.009")],
        ["朱里", OurStory.t("s02-06.010")]
      ];
    }
    if (ACT3_VARIANT === "rescued") {
      return [
        ["和臣", OurStory.t("s02-06.011")],
        ["朱里", OurStory.t("s02-06.012")],
        ["和臣", OurStory.t("s02-06.013")],
        ["朱里", OurStory.t("s02-06.014")],
        ["和臣", OurStory.t("s02-06.015")],
        ["朱里", OurStory.t("s02-06.016")]
      ];
    }
    return [
      ["和臣", OurStory.t("s02-06.017")],
      ["朱里", OurStory.t("s02-06.018")],
      ["和臣", OurStory.t("s02-06.019")],
      ["朱里", OurStory.t("s02-06.020")],
      ["和臣", OurStory.t("s02-06.021")],
      ["朱里", OurStory.t("s02-06.022")]
    ];
  }

  const weekendSeen = readSave("our-story-act2-weekend-v1")?.phase === "done";
  const MEMORIES = [
    { text: OurStory.t("s02-06.023") },
    { src: SRC.doorwayMemory, text: OurStory.t("s02-06.024") },
    { src: SRC.boardMemory, text: BOARD_MEMORY_TEXT },
    { src: SRC.broadcastMemory, text: OurStory.t("s02-06.025") },
    { src: SRC.snack, text: OurStory.t("s02-06.026") },
    { text: weekendSeen
      ? OurStory.t("s02-06.027")
      : OurStory.t("s02-06.028") },
    { text: OurStory.t(weekendSeen ? "s02-06.memory.weekend-end" : "s02-06.029") }
  ];
  const image = {};
  const boy = { x: 380, y: 232 }, girl = { x: 415, y: 232 };
  const held = new Set();
  let scene = "loading", elapsed = 0, last = 0, autoWalk = false;
  let dialogLines = [], dialogIndex = 0, afterDialog = null;
  let dialogTimer = 0, captionTimer = 0;
  let captionQueue = [], captionTime = 0, captionIndex = 0;
  let smallTalk = false, afterTalk = false, snackDistance = 0, finalLines = false, windowSeen = false, railTalkSeen = false;
  let paperX = 142, paperCaught = false;
  const WALK_SPEED = 25;
  let sound = null, stepClock = 0, ballClock = 0;

  function load(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error(OurStory.t("s02-06.030", { p1: src })));
      im.src = src;
    });
  }
  function unlockSound() {
    if (sound) return;
    try { sound = new (window.AudioContext || window.webkitAudioContext)(); sound.resume(); } catch { sound = null; }
  }
  function tone(freq, duration, volume = .012) {
    if (!sound || sound.state !== "running") return;
    const osc = sound.createOscillator(), gain = sound.createGain();
    const now = sound.currentTime;
    osc.type = "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(gain).connect(sound.destination);
    osc.start(now); osc.stop(now + duration);
  }
  function say(items, done) {
    if (window.BGM) BGM.duck(0.55, 400);
    dialogLines = items; dialogIndex = 0; afterDialog = done;
    controls.hidden = true; dialog.hidden = false; showLine();
  }
  function showLine() {
    const item = dialogLines[dialogIndex];
    clearInterval(dialogTimer);
    if (!item) {
      dialog.hidden = true;
      if (window.BGM) BGM.unduck(700);
      const done = afterDialog; afterDialog = null; done?.();
      return;
    }
    if (scene === "memory") showMemoryMontage(dialogIndex);
    if (scene === "blush") {
      blushBoy.classList.toggle("is-speaking", item[0] === "和臣");
      blushGirl.classList.toggle("is-speaking", item[0] === "朱里");
    }
    who.textContent = item[0]; line.textContent = "";
    // Same rhythm as the first act: one character at a time, E first completes
    // the sentence and only then moves to the next one.
    let shown = 0;
    const text = item[1];
    dialogTimer = setInterval(() => {
      shown += 1;
      line.textContent = text.slice(0, shown);
      if (shown >= text.length) clearInterval(dialogTimer);
    }, 29);
  }
  function showMemoryMontage(index) {
    memoryMontage.hidden = false;
    memoryShards.forEach((shard, i) => shard.classList.toggle("is-shown", index > i));
    memoryPortrait.classList.toggle("is-shown", index >= 5);
  }
  function advance() {
    if (dialog.hidden) return;
    const item = dialogLines[dialogIndex];
    if (item && line.textContent.length < item[1].length) {
      clearInterval(dialogTimer);
      line.textContent = item[1];
      return;
    }
    dialogIndex++; showLine();
  }
  function captions(items) {
    captionQueue = items; captionIndex = 0; captionTime = 0;
    showCaption();
  }
  function showCaption() {
    const item = captionQueue[captionIndex];
    clearInterval(captionTimer);
    caption.hidden = !item;
    if (item) {
      captionWho.textContent = item[0]; captionLine.textContent = "";
      let shown = 0;
      const text = item[1];
      captionTimer = setInterval(() => {
        shown += 1;
        captionLine.textContent = text.slice(0, shown);
        if (shown >= text.length) clearInterval(captionTimer);
      }, 38);
    }
  }
  function advanceCaption() {
    if (caption.hidden) return;
    const item = captionQueue[captionIndex];
    if (item && captionLine.textContent.length < item[1].length) {
      clearInterval(captionTimer);
      captionLine.textContent = item[1];
      return;
    }
    captionIndex++; captionTime = 0; showCaption();
    if (captionIndex >= captionQueue.length) captionQueue = [];
  }
  function enter(next) {
    scene = next; elapsed = 0;
    clearInterval(dialogTimer); clearInterval(captionTimer);
    dialog.classList.remove("subtitle-style");
    memoryMontage.hidden = true;
    blushCut.hidden = true;
    memoryShards.forEach((shard) => shard.classList.remove("is-shown"));
    memoryPortrait.classList.remove("is-shown");
    dialog.hidden = true; ending.hidden = true; caption.hidden = true; captionQueue = [];
    controls.hidden = !["doorWalk", "railingWalk", "railPause", "paperWalk", "paperChase", "lullWalk", "snack", "afterSnack", "stairWalk", "stairPause"].includes(next);
    inspectButton.hidden = true;
    cg.hidden = true;
    if (next === "exit") { boy.x = 380; girl.x = 415; autoWalk = false; paperCaught = false; }
    if (next === "firstWords") {
      boy.x = 320; girl.x = 355;
      say(firstWordLines(), () => enter("doorWalk"));
    }
    if (["railingWalk", "paperWalk", "lullWalk", "afterSnack", "stairWalk"].includes(next)) {
      boy.x = 395; girl.x = 430;
    }
    if (next === "railPause") {
      autoWalk = false;
      girl.x = boy.x + 30;
    }
    if (next === "railTalk") {
      say([["朱里", OurStory.t("s02-06.031")], ["和臣", OurStory.t("s02-06.032")], ["朱里", OurStory.t("s02-06.033")], ["和臣", OurStory.t("s02-06.034")], ["朱里", OurStory.t("s02-06.035")], ["和臣", OurStory.t("s02-06.036")]], () => { railTalkSeen = true; enter("railingWalkResume"); });
    }
    if (next === "railingWalkResume") { scene = "railingWalk"; controls.hidden = false; }
    if (next === "paperWalk") { paperX = 142; paperCaught = false; }
    if (next === "paperAlert") {
      boy.x = 262; girl.x = 297;
      say([["朱里", OurStory.t("s02-06.037")], ["和臣", OurStory.t("s02-06.038")]], () => enter("paperChase"));
    }
    if (next === "paperFound") {
      paperCaught = true; autoWalk = false;
      say([["和臣", OurStory.t("s02-06.039")], ["朱里", OurStory.t("s02-06.040")], ["和臣", OurStory.t("s02-06.041")], ["朱里", OurStory.t("s02-06.042")], ["和臣", OurStory.t("s02-06.043")], ["朱里", OurStory.t("s02-06.044")]], () => enter("lullWalk"));
    }
    if (next === "paperPick") { autoWalk = false; }
    if (next === "snackTurn") { autoWalk = false; }
    if (next === "snack") {
      snackDistance = 0; autoWalk = false; cg.src = SRC.snack; cg.alt = OurStory.t("s02-06.045"); cg.hidden = false;
      say([["朱里", OurStory.t("s02-06.046")], ["和臣", OurStory.t("s02-06.047")], ["朱里", OurStory.t("s02-06.048")], ["和臣", OurStory.t("s02-06.049")], ["朱里", OurStory.t("s02-06.050")]], () => { controls.hidden = false; updateHint(); });
    }
    if (next === "stairWords") {
      boy.x = 225; girl.x = 260;
      say([["朱里", OurStory.t("s02-06.051")], ["和臣", OurStory.t("s02-06.052")], ["朱里", OurStory.t("s02-06.053")], ["和臣", OurStory.t("s02-06.054")], ["朱里", OurStory.t("s02-06.055")], ["和臣", OurStory.t("s02-06.056")], ["朱里", OurStory.t("s02-06.057")], ["和臣", OurStory.t("s02-06.058")]], () => enter("final"));
    }
    if (next === "final") {
      cg.src = SRC.final; cg.alt = OurStory.t("s02-06.059"); cg.hidden = false;
      finalLines = false;
    }
    if (next === "memory") {
      if (window.BGM) BGM.play("memory", { fade: 1.6 });
      cg.src = SRC.final; cg.alt = OurStory.t("s02-06.060"); cg.hidden = false;
      dialog.classList.add("subtitle-style");
      say(MEMORIES.map((beat) => ["和臣·心声", beat.text]), () => enter("blush"));
    }
    if (next === "blush") {
      if (window.BGM) BGM.play("dusk", { fade: 1.8 });
      cg.src = SRC.final; cg.hidden = false; blushCut.hidden = false;
      dialog.classList.add("subtitle-style");
      say([["朱里", OurStory.t("s02-06.093")], ["和臣", OurStory.t("s02-06.094")], ["朱里", OurStory.t("s02-06.061")], ["和臣", OurStory.t("s02-06.062")]], () => enter("hurryAway"));
    }
    if (next === "hurryAway") { boy.x = 305; girl.x = 365; autoWalk = false; }
    if (next === "girlAlone") {
      boy.x = -40; girl.x = 365;
      dialog.classList.add("subtitle-style");
      say([["朱里", OurStory.t("s02-06.095")]], () => enter("ending"));
    }
    if (next === "ending") {
      if (window.BGM) BGM.stop({ fade: 2.4 });
      boy.x = -40; girl.x = 365; ending.hidden = false;
    }
    updateHint();
  }
  function updateHint() {
    hint.textContent = scene === "doorWalk" ? OurStory.t("s02-06.063")
      : scene === "railingWalk" ? OurStory.t("s02-06.064")
      : scene === "railPause" ? OurStory.t("s02-06.065")
      : scene === "paperWalk" ? OurStory.t("s02-06.066")
      : scene === "paperChase" ? OurStory.t("s02-06.067")
      : scene === "lullWalk" ? OurStory.t("s02-06.068")
      : scene === "snack" ? OurStory.t("s02-06.069")
      : scene === "afterSnack" ? OurStory.t("s02-06.070")
      : scene === "stairWalk" ? OurStory.t("s02-06.071")
      : scene === "stairPause" ? OurStory.t("s02-06.072")
      : "";
    autoButton.textContent = autoWalk ? OurStory.t("s02-06.073") : scene === "snack" ? OurStory.t("s02-06.074") : OurStory.t("s02-06.075");
    autoButton.hidden = ["stairPause", "railPause"].includes(scene);
    const atWindow = scene === "doorWalk" && boy.x < 145 && boy.x > 79 && !windowSeen;
    const atPaper = scene === "paperChase" && boy.x <= 175;
    const atRail = scene === "stairPause";
    const atTalk = scene === "railPause";
    inspectButton.hidden = !(atWindow || atPaper || atRail || atTalk);
    inspectButton.textContent = atTalk ? OurStory.t("s02-06.076") : atPaper ? OurStory.t("s02-06.077") : atRail ? OurStory.t("s02-06.078") : OurStory.t("s02-06.079");
  }
  function moving() { return held.has("ArrowLeft") || held.has("KeyA") || autoWalk; }
  function walk(dt) {
    if (!moving() || !dialog.hidden || captionQueue.length) return;
    boy.x -= WALK_SPEED * dt;
    if (scene === "paperChase") boy.x = Math.max(132, boy.x);
    girl.x += (boy.x + 35 - girl.x) * Math.min(1, dt * 7);
    stepClock += dt;
    if (stepClock > .43) { tone(115, .055, .004); stepClock = 0; }
  }
  function update(dt) {
    elapsed += dt;
    fade.style.opacity = ["railingWalk", "paperWalk", "lullWalk", "afterSnack", "stairWalk", "hurryAway"].includes(scene) ? String(Math.max(0, 1 - elapsed / .55) * .65) : "0";
    if (captionQueue.length) {
      captionTime += dt;
      if (captionTime > 4.1) advanceCaption();
    }
    if (scene === "exit" && elapsed >= 2.2) enter("firstWords");
    if (["doorWalk", "railingWalk", "paperWalk", "paperChase", "lullWalk", "afterSnack", "stairWalk"].includes(scene)) {
      walk(dt); updateHint();
    }
    if (scene === "doorWalk" && boy.x <= 72) enter("railingWalk");
    if (scene === "railingWalk") {
      if (!smallTalk && boy.x <= 300) { smallTalk = true; captions([["朱里", OurStory.t("s02-06.080")], ["和臣", OurStory.t("s02-06.081")], ["朱里", OurStory.t("s02-06.082")], ["和臣", OurStory.t("s02-06.083")]]); }
      if (!railTalkSeen && boy.x <= 185) { enter("railPause"); return; }
      if (boy.x <= 75) enter("paperWalk");
    }
    if (scene === "paperWalk" && boy.x <= 262) enter("paperAlert");
    if (scene === "paperPick" && elapsed >= .8) enter("paperFound");
    if (scene === "lullWalk") {
      ballClock += dt;
      if (ballClock > 3.1) { tone(96, .12, .003); ballClock = 0; }
      if (boy.x <= 225 && elapsed >= 5) enter("snackTurn");
    }
    if (scene === "snackTurn") {
      if (elapsed < .7) boy.x -= 42 * dt;
      if (elapsed >= 1.35) enter("snack");
    }
    if (scene === "snack" && dialog.hidden && moving()) {
      snackDistance += WALK_SPEED * dt;
      if (snackDistance > 75) { enter("afterSnack"); captions([["和臣", OurStory.t("s02-06.084")], ["朱里", OurStory.t("s02-06.085")]]); }
    }
    if (scene === "afterSnack") {
      if (!afterTalk && boy.x <= 210 && captionQueue.length === 0) { afterTalk = true; captions([["和臣", OurStory.t("s02-06.086")], ["朱里", OurStory.t("s02-06.087")], ["和臣", OurStory.t("s02-06.088")]]); }
      if (boy.x <= 75) enter("stairWalk");
    }
    if (scene === "stairWalk" && boy.x <= 225) { autoWalk = false; enter("stairPause"); }
    if (scene === "final" && elapsed >= 2.2 && !finalLines) {
      finalLines = true;
      enter("memory");
    }
    if (scene === "hurryAway") {
      boy.x -= 112 * dt;
      if (boy.x <= 30) enter("girlAlone");
    }
  }
  function sprite(im, frame, x, feet, scale = 1.45) {
    const w = 48 * scale, h = 72 * scale;
    ctx.drawImage(im, frame * 48, 0, 48, 72, Math.round(x - w / 2), Math.round(feet - h), Math.round(w), Math.round(h));
  }
  function render() {
    ctx.clearRect(0, 0, W, H);
    const atDoor = ["exit", "firstWords", "doorWalk"].includes(scene);
    const atStair = ["stairWalk", "stairPause", "stairWords", "hurryAway", "girlAlone", "ending"].includes(scene);
    const atNotice = ["paperWalk", "paperAlert", "paperChase", "paperPick", "paperFound", "afterSnack"].includes(scene);
    const bg = atDoor ? (scene === "exit" && elapsed < 1.25 ? image.doorOpen : image.door)
      : atStair ? image.stair : atNotice ? image.railingNotice : image.railing;
    ctx.drawImage(bg, 0, 0, W, H);
    if (["snack", "final", "memory", "blush"].includes(scene)) return;
    const walking = scene === "hurryAway" || moving() && dialog.hidden && !captionQueue.length && ["doorWalk", "railingWalk", "paperWalk", "paperChase", "lullWalk", "afterSnack", "stairWalk"].includes(scene);
    let bx = boy.x, gx = girl.x;
    if (scene === "exit") { const k = Math.min(1, elapsed / 1.3); bx = 380 - 60 * k; gx = 415 - 60 * k; }
    const step = Math.floor(elapsed * (scene === "hurryAway" ? 12 : 7)) % 4;
    const speaker = !dialog.hidden ? dialogLines[dialogIndex]?.[0] : null;
    const boyFrame = scene === "snackTurn" ? (elapsed < .35 ? 9 + step : elapsed < .7 ? 0 : 3)
      : scene === "hurryAway" ? 9 + step
      : scene === "paperPick" ? 25
      : scene === "stairWords" ? 4
        : speaker === "和臣" ? 24
          : walking || scene === "exit" && elapsed < 1.3 ? 9 + step : 2;
    const girlFrame = scene === "snackTurn" ? 2
      : ["hurryAway", "girlAlone", "ending"].includes(scene) ? 2
      : ["stairPause", "stairWords", "railPause", "railTalk"].includes(scene) ? 4
      : speaker === "朱里" ? 26
        : walking || scene === "exit" && elapsed < 1.3 ? 9 + step : 2;
    if (!["girlAlone", "ending"].includes(scene)) sprite(image.boy, boyFrame, bx, 232);
    sprite(image.girl, girlFrame, gx, 232);
    if (!paperCaught && (["paperWalk", "paperAlert", "paperChase"].includes(scene) || scene === "paperPick" && elapsed < .38)) {
      const falling = scene === "paperWalk";
      const t = falling ? Math.min(1, elapsed / 4.7) : 1;
      const px = falling ? 405 + (paperX - 405) * t + Math.sin(elapsed * 9) * (1 - t) * 5 : paperX;
      const py = falling ? 167 + 46 * t + Math.sin(elapsed * 11) * (1 - t) * 8 : 213 + Math.sin(elapsed * 5) * 2;
      const tilt = falling ? Math.sin(elapsed * 7) * (1 - t) * .32 : 0;
      ctx.save(); ctx.translate(Math.round(px), Math.round(py)); ctx.rotate(tilt);
      ctx.fillStyle = "#665048"; ctx.fillRect(-1, 1, 17, 12);
      ctx.fillStyle = "#f8ead4"; ctx.fillRect(0, 0, 15, 10);
      ctx.fillStyle = "#c3a38e";
      ctx.fillRect(2, 3, 10, 1);
      ctx.fillRect(2, 6, 7, 1);
      ctx.restore();
    }
  }
  function loop(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (scene !== "loading") { update(dt); render(); }
    narration.hidden = controls.hidden || !dialog.hidden || !caption.hidden;
    requestAnimationFrame(loop);
  }
  document.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "KeyA", "KeyE", "Enter", "Space"].includes(e.code)) e.preventDefault();
    unlockSound(); held.add(e.code);
    if (e.repeat) return;
    if (!dialog.hidden && ["KeyE", "Enter", "Space"].includes(e.code)) { advance(); return; }
    if (!caption.hidden && ["KeyE", "Enter", "Space"].includes(e.code)) { advanceCaption(); return; }
    if (e.code === "KeyE" && !inspectButton.hidden) inspectButton.click();
  });
  document.addEventListener("keyup", (e) => held.delete(e.code));
  document.addEventListener("blur", () => held.clear());
  dialog.addEventListener("click", advance);
  caption.addEventListener("click", advanceCaption);
  autoButton.addEventListener("click", () => { unlockSound(); autoWalk = !autoWalk; updateHint(); });
  inspectButton.addEventListener("click", () => {
    if (scene === "railPause") { enter("railTalk"); return; }
    if (scene === "paperChase") { enter("paperPick"); return; }
    if (scene === "stairPause") { enter("stairWords"); return; }
    if (scene !== "doorWalk") return;
    windowSeen = true; autoWalk = false;
    say([["和臣", OurStory.t("s02-06.089")], ["朱里", OurStory.t("s02-06.090")], ["和臣", OurStory.t("s02-06.091")]], () => { controls.hidden = false; updateHint(); });
  });
  document.getElementById("replay").addEventListener("click", () => { smallTalk = false; afterTalk = false; windowSeen = false; railTalkSeen = false; captionQueue = []; enter("exit"); });
  Promise.all(Object.entries(SRC).map(async ([key, src]) => { image[key] = await load(src); }))
    .then(() => {
      if (window.BGM) BGM.play("dusk", { fade: 1.6 });
      enter("exit");
    })
    .catch((err) => { ending.hidden = false; ending.querySelector("h1").textContent = OurStory.t("s02-06.092"); ending.querySelector("p").textContent = err.message; });
  requestAnimationFrame(loop);
  window.__afterBroadcast = {
    get scene() { return scene; }, get dialogIndex() { return dialogIndex; },
    get boyX() { return boy.x; }, get girlX() { return girl.x; }, enter,
    // 自检与调试：前两幕的回响读到了什么
    get act3Variant() { return ACT3_VARIANT; },
    get boardMemoryText() { return MEMORIES[2].text; },
    get firstWordsLines() { return firstWordLines(); }
  };
})();
