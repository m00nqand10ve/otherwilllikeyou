/* D05 · 传纸条
 *
 * 自习课，四班教室。同桌从后排递来一张纸条，要传到前排朋友甲手里。
 * 老师在讲台前批作业，偶尔抬头、偶尔转身写黑板：低头和转身时安全，
 * 抬头扫视时传出去就会被看见。
 *
 * 被抓不是失败：纸条没收，从上一个检查点重来；第三次被发现，老师只说一句
 * 「下课再说」，纸条照样传过去，不会卡在这里。
 */
(function (global) {
  "use strict";

  const D = global.DAILY;
  D.games = D.games || {};

  const COLS = [
    [87, 171, 257, 342, 427],
    [73, 166, 257, 347, 441],
    [56, 156, 258, 359, 458]
  ];
  const DESK_TOP = [149, 190, 240];
  const DROP = { x: 304, y: 268 };
  const FALL_TIME = 0.48;
  const PICK_TIME = 0.86;

  // 和臣 → 同桌 → 前一排 → 再前一排 → 朋友甲，一共四格。
  const PATH = [
    { c: 2, r: 2, who: "me" },
    { c: 3, r: 2, who: "mate" },
    { c: 3, r: 1, who: "mid" },
    { c: 3, r: 0, who: "front" },
    { c: 2, r: 0, who: "friend" }
  ];
  const CHECKPOINTS = [0, 2, 4];

  const TEACHER = {
    down: { name: OurStory.t("s04-passnote.001"), safe: true, min: 2.0, max: 3.4 },
    scan: { name: OurStory.t("s04-passnote.002"), safe: false, min: 0.8, max: 1.4 },
    turn: { name: OurStory.t("s04-passnote.003"), safe: true, min: 1.2, max: 2.0 }
  };

  const NOTES = [
    { id: "note_01", text: OurStory.t("s04-passnote.004") },
    { id: "note_02", text: OurStory.t("s04-passnote.005") },
    { id: "note_03", text: OurStory.t("s04-passnote.006") }
  ];

  function seat(index) {
    const p = PATH[index];
    return { x: COLS[p.r][p.c], top: DESK_TOP[p.r], who: p.who };
  }

  D.games.passnote = function (host) {
    const hud = document.getElementById("passHud");
    const teacherLabel = document.getElementById("passTeacher");
    const countLabel = document.getElementById("passCount");
    const canvas = document.getElementById("mg");

    let state = "intro";      // intro | pass | fall | floor | pickup | caught | done
    let hop = 0;              // 0..4，纸条现在在第几个座位
    let checkpoint = 0;
    let teacher = "down";
    let teacherT = 0;
    let caughtCount = 0;
    let waitedForBell = false;
    let note = NOTES[Math.floor(Math.random() * NOTES.length)];
    let slide = { from: 0, t: 1 };  // 纸条从上一格滑过来的动画
    let flash = 0;
    let frozen = false;
    let t = 0;
    let disposed = false;
    let bgKey = "passClassroom";
    let recovered = false;
    let dropTime = 0;
    let pickTime = 0;
    const pickButton = D.ui.el("button", "pass-wait", OurStory.t("s04-passnote.067"));
    pickButton.type = "button";
    pickButton.hidden = true;
    pickButton.onclick = tryPickup;
    let seated = [];
    let cast = [];

    // ------------------------------------------------------------ 座位

    function buildSeats() {
      seated = PATH.map(function (p, i) {
        const s = seat(i);
        if (p.who === "me") return { key: "boy", x: s.x, y: s.top + 44, top: s.top, face: "up", dir: "up", phase: 0, size: 0.85, clip: true, moving: false };
        if (p.who === "friend") return { key: "friendAUp", x: s.x, y: s.top + 44, top: s.top, face: "up", dir: "up", phase: 0.4, size: 0.85, clip: true, moving: false };
        return { key: i === 1 ? "npcBoy" : "npcGirl", x: s.x, y: s.top + 44, top: s.top, face: "up", dir: "up", phase: i * 0.9, size: 0.85, clip: true, moving: false };
      });
      // 后排两侧各坐一个人，教室不至于空着
      seated.push(
        { key: "npcGirl", x: COLS[1][0], y: DESK_TOP[1] + 44, top: DESK_TOP[1], face: "up", dir: "up", phase: 1.7, size: 0.82, clip: true, moving: false },
        { key: "npcBoy", x: COLS[2][4], y: DESK_TOP[2] + 44, top: DESK_TOP[2], face: "up", dir: "up", phase: 2.4, size: 0.82, clip: true, moving: false }
      );
    }

    function notePos() {
      const a = seat(Math.max(0, hop - (slide.t < 1 ? 1 : 0)));
      const b = seat(hop);
      const k = slide.t >= 1 ? 1 : slide.t;
      return {
        x: D.lerp(a.x, b.x, k),
        y: D.lerp(a.top, b.top, k) + 2
      };
    }

    // ------------------------------------------------------------ 老师

    function setTeacher(next) {
      teacher = next;
      const cfg = TEACHER[next];
      teacherT = cfg.min + Math.random() * (cfg.max - cfg.min);
      if (teacherLabel) teacherLabel.textContent = cfg.name;
      if (hud) hud.classList.toggle("danger", !cfg.safe);
    }

    function nextTeacher() {
      // 低头之后不是抬头就是转身；抬头/转身之后一定低头。
      if (teacher === "down") setTeacher(Math.random() < 0.55 ? "scan" : "turn");
      else setTeacher("down");
    }

    // ------------------------------------------------------------ 传

    function doPass() {
      if (state !== "pass" || frozen || D.dialogOpen()) return;
      if (hop >= PATH.length - 1) return;
      if (slide.t < 1) return;          // 上一格还在滑，等 0.25 秒动画走完

      if (!TEACHER[teacher].safe) {
        caught();
        return;
      }

      if (hop === 0 && !recovered) {
        state = "fall";
        dropTime = 0;
        countLabel.textContent = OurStory.t("s04-passnote.007");
        D.hint(null);
        D.audio.step();
        return;
      }

      hop++;
      slide = { from: hop - 1, t: 0 };
      D.audio.blip();
      if (CHECKPOINTS.indexOf(hop) >= 0) checkpoint = hop;
      if (countLabel) countLabel.textContent = OurStory.t("s04-passnote.068") + hop + " 格";
      if (hop >= PATH.length - 1) {
        state = "done";
        receive();
      }
    }

    function tryPickup() {
      if (state !== "floor" || frozen || D.dialogOpen()) return;
      if (!TEACHER[teacher].safe) {
        D.hint(OurStory.t("s04-passnote.008"), 1100);
        return;
      }
      state = "pickup";
      pickTime = 0;
      pickButton.hidden = true;
      countLabel.textContent = OurStory.t("s04-passnote.009");
      D.hint(null);
    }

    async function caught() {
      state = "caught";
      caughtCount++;
      flash = 0.5;
      D.audio.wrong();
      setTeacher("scan");
      if (countLabel) countLabel.textContent = OurStory.t("s04-passnote.010");

      if (caughtCount >= 3) {
        await D.lines([
          [OurStory.t("s04-passnote.011"), OurStory.t("s04-passnote.012")],
          [OurStory.t("s04-passnote.013"), OurStory.t("s04-passnote.014")],
          ["老师", OurStory.t("s04-passnote.015")],
          ["旁白", OurStory.t("s04-passnote.016")]
        ]);
        if (disposed) return;
        hop = PATH.length - 1;
        slide = { from: PATH.length - 2, t: 0 };
        if (countLabel) countLabel.textContent = OurStory.t("s04-passnote.017");
        state = "done";
        receive();
        return;
      }

      await D.lines([
        [OurStory.t("s04-passnote.018"), OurStory.t("s04-passnote.019")],
        [OurStory.t("s04-passnote.020"), OurStory.t("s04-passnote.021") + (checkpoint > 0 ? OurStory.t("s04-passnote.022") : OurStory.t("s04-passnote.023"))]
      ]);
      if (disposed) return;

      hop = checkpoint;
      slide = { from: checkpoint, t: 1 };
      state = "pass";
      setTeacher("down");
      if (countLabel) countLabel.textContent = OurStory.t("s04-passnote.069") + hop + " 格";
    }

    async function receive() {
      await D.sleep(300);
      if (disposed) return;
      await D.lines([
        [OurStory.t("s04-passnote.024"), waitedForBell ? OurStory.t("s04-passnote.025") : OurStory.t("s04-passnote.026")],
        ["旁白", "「" + note.text + "」"],
        ["旁白", OurStory.t("s04-passnote.027")]
      ]);
      if (disposed) return;

      // 下课：三班门口，把这件事讲给朱里和由乃听
      bgKey = "corridor";
      seated = [];
      setScene();
      if (hud) hud.hidden = true;

      const caughtLine = waitedForBell ? OurStory.t("s04-passnote.028")
        : caughtCount === 0
        ? OurStory.t("s04-passnote.029")
        : caughtCount >= 3
          ? OurStory.t("s04-passnote.030")
          : OurStory.t("s04-passnote.031");
      await D.lines([
        [OurStory.t("s04-passnote.032"), OurStory.t("s04-passnote.033")],
        [OurStory.t("s04-passnote.034"), caughtCount ? OurStory.t("s04-passnote.035") : OurStory.t("s04-passnote.036")],
        ["和臣", caughtLine],
        ["由乃", OurStory.t("s04-passnote.037")],
        ["朱里", OurStory.t("s04-passnote.038")],
        ["和臣", OurStory.t("s04-passnote.039")],
        ["朱里", OurStory.t("s04-passnote.040")],
        ["旁白", OurStory.t("s04-passnote.041")],
        ["由乃", OurStory.t("s04-passnote.042")],
        ["和臣", OurStory.t("s04-passnote.043")]
      ]);
      if (disposed) return;

      state = "done";
      const delivery = waitedForBell ? "afterBell" : "inClass";
      D.persist({ passNoteCompleted: true, passNoteCaught: caughtCount, passNoteContent: note.id, passNoteDelivery: delivery, passNoteRecovered: recovered });
      host.done({ id: "passnote", completed: true, caught: caughtCount, content: note.id, delivery: delivery, recovered });
    }

    function setScene() {
      // 下课后的走廊：朱里和由乃在门口
      cast = [
        { key: "boy", x: 196, y: 254, dir: 1, face: "right", phase: 0 },
        { key: "girl", x: 286, y: 254, dir: -1, face: "left", phase: 0.5 },
        { key: "friend", x: 352, y: 254, dir: -1, face: "down", phase: 1.0 }
      ];
    }

    // ------------------------------------------------------------ 画面

    function drawSeated(ctx, a) {
      // 只露出桌子以上那一点：把画布裁到桌面线，人就坐在桌子后面
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, D.W, a.top + 6);
      ctx.clip();
      D.shadow(ctx, a.x, a.y + 1, D.FRAME_W * a.size);
      D.drawActor(ctx, a, t);
      ctx.restore();
    }

    function drawTeacher(ctx) {
      // 老师：（12 帧表）1 低头批作业 / 2 抬头扫视 / 3 背身写黑板。
      // 低头那一帧胸前的作业本是画在帧里的，这里不再补画。
      const pose = teacher === "turn" ? "poseTurn" : teacher === "scan" ? "poseScan" : "poseDown";
      const x = 324;
      const footY = 141;
      D.shadow(ctx, x, footY + 1, D.FRAME_W * 0.95);
      D.drawActor(ctx, {
        key: "teacher", x: x, y: footY, dir: "down", face: "down",
        moving: false, pose: pose, phase: 0, scale: 0.95
      }, t);
    }

    function draw(ctx) {
      const bg = D.img[bgKey];
      if (bg) ctx.drawImage(bg, 0, 0, D.W, D.H);
      else { ctx.fillStyle = "#241f28"; ctx.fillRect(0, 0, D.W, D.H); }

      if (bgKey === "passClassroom") {
        // 扫视时整个画面轻轻暗一点，给玩家一个反应的空
        if (!TEACHER[teacher].safe) {
          ctx.fillStyle = "rgba(24,18,30,.16)";
          ctx.fillRect(0, 0, D.W, D.H);
        }
        for (const a of seated) if (state !== "pickup" || a.key !== "boy") drawSeated(ctx, a);
        drawTeacher(ctx);

        if (state === "pickup" && D.img.passPickup) {
          const frame = Math.min(2, Math.floor(pickTime / PICK_TIME * 3));
          ctx.drawImage(D.img.passPickup, frame * 48, 0, 48, 72, DROP.x - 35, DROP.y - 68, 48, 72);
        }
        if (["pass", "fall", "floor", "pickup", "caught", "done"].includes(state) && D.img.passPaper) {
          let p = notePos();
          if (state === "fall") {
            const d = Math.min(1, dropTime / FALL_TIME);
            p = { x: D.lerp(p.x, DROP.x, d), y: D.lerp(p.y, DROP.y, d * d) };
          } else if (state === "floor" || state === "pickup") p = DROP;
          if (state !== "pickup" || pickTime < PICK_TIME * 2 / 3) {
            ctx.drawImage(D.img.passPaper, Math.round(p.x - 6), Math.round(p.y - 4), 12, 8);
          }
        }

        // 在当前桌面标出纸条的位置。
        if (state === "pass") {
          const s = seat(hop);
          ctx.save();
          ctx.strokeStyle = "rgba(255,212,151,.5)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(s.x, s.top + 2, 13, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (flash > 0) {
          ctx.fillStyle = "rgba(255,232,200," + (flash * 0.55).toFixed(3) + ")";
          ctx.fillRect(0, 0, D.W, D.H);
        }
      } else {
        const list = cast.slice().sort(function (a, b) { return a.y - b.y; });
        for (const a of list) D.shadow(ctx, a.x, a.y + 1, D.FRAME_W);
        for (const a of list) D.drawActor(ctx, a, t);
      }
    }

    // ------------------------------------------------------------ 流程

    async function run() {
      D.objective(OurStory.t("s04-passnote.044"), OurStory.t("s04-passnote.045"));
      D.hint(OurStory.t("s04-passnote.046"), 3600);
      buildSeats();
      setTeacher("down");
      if (hud) hud.hidden = false;
      if (countLabel) countLabel.textContent = OurStory.t("s04-passnote.047");

      await D.lines([
        [OurStory.t("s04-passnote.048"), OurStory.t("s04-passnote.049")],
        [OurStory.t("s04-passnote.050"), OurStory.t("s04-passnote.051")],
        ["同桌", OurStory.t("s04-passnote.052")],
        ["和臣", OurStory.t("s04-passnote.053")],
        ["同桌", OurStory.t("s04-passnote.054")],
        ["旁白", OurStory.t("s04-passnote.055")]
      ]);
      if (disposed) return;

      state = "pass";
      D.hint(OurStory.t("s04-passnote.056"), 4200);
    }

    // ------------------------------------------------------------ 壳

    function start() {
      D.clearReact();
      host.setChapter(OurStory.t("s04-passnote.057"));
      D.hint(null);
      bgKey = "passClassroom";
      cast = [];
      canvas.addEventListener("pointerdown", onCanvasDown);
      const waitButton = D.ui.el("button", "pass-wait", OurStory.t("s04-passnote.058"));
      waitButton.type = "button";
      waitButton.id = "passWait";
      waitButton.onclick = waitForBell;
      hud.appendChild(waitButton);
      hud.appendChild(pickButton);
      run().catch(function (error) {
        console.error(error);
        state = "done";
        host.done({ id: "passnote", completed: false, error: String(error) });
      });
    }

    function onCanvasDown() {
      if (state === "floor") tryPickup();
      else if (state === "pass" && !D.dialogOpen()) doPass();
    }

    function update(dt) {
      t += dt;
      if (flash > 0) flash = Math.max(0, flash - dt);
      if (slide.t < 1) slide.t = Math.min(1, slide.t + dt / 0.25);

      if (!frozen && !D.dialogOpen() && ["pass", "fall", "floor"].includes(state)) {
        teacherT -= dt;
        if (teacherT <= 0) nextTeacher();
      }
      if (!frozen && !D.dialogOpen() && state === "fall") {
        dropTime += dt;
        if (dropTime >= FALL_TIME) {
          state = "floor";
          pickButton.hidden = false;
          countLabel.textContent = OurStory.t("s04-passnote.059");
          D.hint(OurStory.t("s04-passnote.060"), 0);
        }
      }
      if (!frozen && !D.dialogOpen() && state === "pickup") {
        pickTime += dt;
        if (pickTime >= PICK_TIME) {
          recovered = true;
          state = "pass";
          countLabel.textContent = OurStory.t("s04-passnote.061") + hop + " 格";
          D.hint(OurStory.t("s04-passnote.062"), 3600);
          D.audio.blip();
        }
      }
      for (const a of seated) a.phase += dt * 0.4;
    }

    function press(key) {
      const k = key.toLowerCase();
      if (k === " " || k === "enter" || k === "e") {
        if (state === "floor") tryPickup();
        else doPass();
      }
      else if (k === "f") waitForBell();
    }

    async function waitForBell() {
      if (!["pass", "floor"].includes(state) || frozen || D.dialogOpen()) return;
      const onFloor = state === "floor";
      state = "done";
      pickButton.hidden = true;
      waitedForBell = true;
      D.hint(null);
      await D.lines([[OurStory.t("s04-passnote.063"), onFloor ? OurStory.t("s04-passnote.064") : OurStory.t("s04-passnote.065")]]);
      if (onFloor) recovered = true;
      if (!disposed) await receive();
    }

    function dispose() {
      disposed = true;
      hud.querySelector("#passWait")?.remove();
      pickButton.remove();
      canvas.removeEventListener("pointerdown", onCanvasDown);
      if (hud) { hud.hidden = true; hud.classList.remove("danger"); }
      D.objective(null);
      D.hint(null);
      D.clearReact();
    }

    return {
      id: "passnote",
      title: OurStory.t("s04-passnote.066"),
      start: start,
      update: update,
      draw: draw,
      press: press,
      setFrozen: function (v) { frozen = !!v; },
      dispose: dispose,
      get state() { return state; },
      get hop() { return hop; },
      get teacher() { return teacher; },
      get caught() { return caughtCount; },
      /** 自检用：现在用的是哪一帧姿势。 */
      get pose() {
        return teacher === "turn" ? "poseTurn" : teacher === "scan" ? "poseScan" : "poseDown";
      },
      force: function (which) { setTeacher(which); },
      step: function () { doPass(); }
    };
  };

})(window);


