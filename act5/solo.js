/* 单人日常：只有朱里 / 只有由乃
 *
 * 两段很短的小场景，插在周一、周三、周五之间：
 *   周二放学后 · 朱里一个人贴最后一张通知；
 *   周四午休　 · 由乃在楼梯口等人，脚边放着两瓶水。
 *
 * 没有小游戏，只有一段可以自己走过去的对话。走位用 explore 的双轴层，
 * 玩家可以从墙根绕到镜头前，站得越靠前只是越靠下，人不会跟着放大。
 */
(function (global) {
  "use strict";

  const D = global.DAILY;
  D.games = D.games || {};

  const SCENES = {
    afterSchool: {
      bg: "corridor", walk: [46, 468], y: [204, 258],
      name: OurStory.t("s03-solo.001")
    },
    noonStair: {
      bg: "stair", walk: [64, 456], y: [204, 258],
      name: OurStory.t("s03-solo.002")
    }
  };

  let choiceCleanup = null;

  /** 和 G02 的「怎么还」同一个样式。不选也会自己往下走。 */
  function choose(lead, options) {
    return new Promise(function (resolve) {
      const box = document.getElementById("soloChoice");
      const leadEl = document.getElementById("soloChoiceLead");
      const list = document.getElementById("soloChoiceBtns");
      if (!box || !leadEl || !list) { resolve(0); return; }

      leadEl.textContent = lead;
      list.innerHTML = "";

      let done = false;
      let timer = 0;

      function finish(i) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.removeEventListener("keydown", onKey);
        choiceCleanup = null;
        box.classList.remove("show");
        setTimeout(function () { box.hidden = true; }, 200);
        resolve(i);
      }

      function onKey(e) {
        const n = Number(e.key);
        if (n >= 1 && n <= options.length) finish(n - 1);
      }

      options.forEach(function (text, i) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = text;
        b.onclick = function () { D.audio.click(); finish(i); };
        list.appendChild(b);
      });

      box.hidden = false;
      requestAnimationFrame(function () { box.classList.add("show"); });
      window.addEventListener("keydown", onKey);
      timer = setTimeout(function () { finish(0); }, 9000);
      choiceCleanup = function () { finish(0); };
    });
  }

  function drawPrompt(ctx, x, y, t) {
    const py = y - 78 + Math.sin(t * 4) * 2;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "rgba(20,16,22,.78)";
    ctx.fillRect(x - 9, py - 8, 18, 16);
    ctx.strokeStyle = "rgba(255,226,180,.9)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 8.5, py - 7.5, 17, 15);
    ctx.fillStyle = "#ffe2b4";
    ctx.font = 'bold 11px "Microsoft YaHei",sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("E", x, py);
    ctx.restore();
  }

  function soloGame(cfg) {
    return function (host) {
      const crowd = D.createCrowd(cfg.crowd);
      const companion = cfg.companion;

      const ex = D.createExplore({
        scenes: SCENES,
        start: cfg.start,
        x: cfg.startX,
        y: cfg.startY,
        dir: 1,
        actors: [companion].concat(crowd.actors)
      });

      let state = "intro";     // intro | approach | talk | done
      let near = false;
      let hintOn = false;

      function setHint(on) {
        if (on === hintOn) return;
        hintOn = on;
        D.hint(on ? OurStory.t("s03-solo.003") : null, 0);
      }

      function poke() {
        if (state !== "approach" || D.dialogOpen() || !cfg.mumble) return;
        D.audio.blip();
        D.react("我", cfg.mumble, 1300);
        D.react(cfg.who, near ? cfg.mumbleBack : cfg.mumbleFar, 1500);
      }

      async function talk() {
        if (state !== "approach") return;
        state = "talk";
        near = false;
        setHint(false);
        D.reactHint(false);
        ex.enable(false);

        await D.lines(cfg.open);
        const reply = await choose(cfg.lead, cfg.options);
        await D.lines(cfg.branches[reply]);
        await D.lines(cfg.close);

        state = "done";
        D.persist({ [cfg.doneKey]: true, [cfg.replyKey]: cfg.replies[reply] });
        host.done({ id: cfg.id, completed: true, reply: cfg.replies[reply] });
      }

      async function start() {
        D.clearReact();
        D.onPoke(poke);
        host.setChapter(cfg.chapter);
        D.objective(cfg.objective, cfg.sub);
        D.hint(null);
        ex.enable(false);

        await D.fadeTo(0, 420);
        await D.sleep(220);

        await D.lines(cfg.intro);

        state = "approach";
        ex.enable(true);
        D.reactHint(OurStory.t("s03-solo.004"));
        D.hint(cfg.approachHint, 3600);
        hintOn = false;
      }

      function update(dt) {
        ex.update(dt);
        crowd.update(dt);

        // 她一直看着玩家：站在左边就往左转，站在右边就往右转。
        if (state === "approach") {
          const left = ex.actor.x < companion.x;
          companion.face = left ? "left" : "right";
          companion.dir = left ? -1 : 1;
        }

        if (state !== "approach" || D.dialogOpen()) { near = false; return; }
        near = ex.near(companion.x, companion.y, 54, 30);
        setHint(near);
      }

      function press(key) {
        if (state !== "approach" || D.dialogOpen()) return;
        const k = key.toLowerCase();
        if (k === "e" || key === "Enter") {
          if (!near) return;
          D.audio.click();
          talk();
        }
      }

      function draw(ctx) {
        ex.draw(ctx);
        if (near && state === "approach") drawPrompt(ctx, companion.x, companion.y, ex.t);
      }

      function dispose() {
        D.onPoke(null);
        D.reactHint(false);
        D.clearReact();
        D.hint(null);
        D.objective(null);
        if (choiceCleanup) { choiceCleanup(); choiceCleanup = null; }
        const box = document.getElementById("soloChoice");
        if (box) { box.classList.remove("show"); box.hidden = true; }
      }

      return {
        id: cfg.id,
        title: cfg.title,
        start: start,
        update: update,
        draw: draw,
        press: press,
        setFrozen: function (v) { ex.enable(!v && state === "approach"); },
        dispose: dispose,
        get state() { return state; },
        get x() { return ex.actor.x; },
        get y() { return ex.actor.y; },
        get target() { return { x: companion.x, y: companion.y }; },
        get near() { return near; },
        get scene() { return cfg.start; }
      };
    };
  }

  D.games.soloJurie = soloGame({
    id: "solo_jurie",
    title: OurStory.t("s03-solo.005"),
    chapter: OurStory.t("s03-solo.006"),
    start: "afterSchool",
    startX: 132,
    startY: 232,
    companion: {
      key: "girl", x: 334, y: 220, dir: -1, face: "left",
      moving: false, phase: 0.6, scale: 1
    },
    crowd: { count: 2, xMin: 46, xMax: 468, yMin: 202, yMax: 211, size: 0.78, alpha: 0.6, speed: 18, seed: 41 },
    objective: OurStory.t("s03-solo.007"),
    sub: OurStory.t("s03-solo.008"),
    approachHint: OurStory.t("s03-solo.009"),
    intro: [
      ["旁白", OurStory.t("s03-solo.010")],
      ["旁白", OurStory.t("s03-solo.011")],
      ["朱里", OurStory.t("s03-solo.012")],
      ["我", OurStory.t("s03-solo.013")],
      ["朱里", OurStory.t("s03-solo.014")],
      ["旁白", OurStory.t("s03-solo.015")]
    ],
    mumble: OurStory.t("s03-solo.016"),
    mumbleBack: OurStory.t("s03-solo.017"),
    mumbleFar: OurStory.t("s03-solo.018"),
    who: OurStory.t("s03-solo.019"),
    open: [
      ["我", OurStory.t("s03-solo.020")],
      ["朱里", OurStory.t("s03-solo.021")],
      ["旁白", OurStory.t("s03-solo.022")],
      ["我", OurStory.t("s03-solo.023")],
      ["旁白", OurStory.t("s03-solo.024")],
      ["旁白", OurStory.t("s03-solo.025")],
      ["旁白", OurStory.t("s03-solo.026")],
      ["旁白", OurStory.t("s03-solo.027")],
      ["我", OurStory.t("s03-solo.028")],
      ["朱里", OurStory.t("s03-solo.029")],
      ["旁白", OurStory.t("s03-solo.030")],
      ["朱里", OurStory.t("s03-solo.031")],
      ["我", OurStory.t("s03-solo.032")],
      ["朱里", OurStory.t("s03-solo.033")],
      ["我", OurStory.t("s03-solo.034")]
    ],
    lead: OurStory.t("s03-solo.035"),
    options: [OurStory.t("s03-solo.036"), OurStory.t("s03-solo.037")],
    branches: [
      [
        [OurStory.t("s03-solo.038"), OurStory.t("s03-solo.039")],
        ["旁白", OurStory.t("s03-solo.040")],
        ["朱里", OurStory.t("s03-solo.041")]
      ],
      [
        ["朱里", OurStory.t("s03-solo.042")],
        ["旁白", OurStory.t("s03-solo.043")],
        ["朱里", OurStory.t("s03-solo.044")]
      ]
    ],
    close: [
      ["旁白", OurStory.t("s03-solo.045")],
      ["朱里", OurStory.t("s03-solo.046")],
      ["旁白", OurStory.t("s03-solo.047")]
    ],
    doneKey: "soloJurieCompleted",
    replyKey: "soloJurieReply",
    replies: ["gentle", "direct"]
  });

  D.games.soloYuno = soloGame({
    id: "solo_yuno",
    title: OurStory.t("s03-solo.048"),
    chapter: OurStory.t("s03-solo.049"),
    start: "noonStair",
    startX: 154,
    startY: 234,
    companion: {
      key: "friend", x: 306, y: 218, dir: -1, face: "left",
      moving: false, phase: 1.1, scale: 1
    },
    crowd: { count: 2, xMin: 64, xMax: 456, yMin: 202, yMax: 211, size: 0.78, alpha: 0.6, speed: 16, seed: 52 },
    objective: OurStory.t("s03-solo.050"),
    sub: OurStory.t("s03-solo.051"),
    approachHint: OurStory.t("s03-solo.052"),
    intro: [
      ["旁白", OurStory.t("s03-solo.053")],
      ["旁白", OurStory.t("s03-solo.054")],
      ["由乃", OurStory.t("s03-solo.055")],
      ["我", OurStory.t("s03-solo.056")],
      ["由乃", OurStory.t("s03-solo.057")],
      ["旁白", OurStory.t("s03-solo.058")]
    ],
    mumble: OurStory.t("s03-solo.059"),
    mumbleBack: OurStory.t("s03-solo.060"),
    mumbleFar: OurStory.t("s03-solo.061"),
    who: OurStory.t("s03-solo.062"),
    open: [
      ["我", OurStory.t("s03-solo.063")],
      ["由乃", OurStory.t("s03-solo.064")],
      ["我", OurStory.t("s03-solo.065")],
      ["旁白", OurStory.t("s03-solo.066")],
      ["由乃", OurStory.t("s03-solo.067")],
      ["由乃", OurStory.t("s03-solo.068")],
      ["我", OurStory.t("s03-solo.069")],
      ["旁白", OurStory.t("s03-solo.070")],
      ["由乃", OurStory.t("s03-solo.071")],
      ["我", OurStory.t("s03-solo.072")],
      ["由乃", OurStory.t("s03-solo.073")]
    ],
    lead: OurStory.t("s03-solo.074"),
    options: [OurStory.t("s03-solo.075"), OurStory.t("s03-solo.076")],
    branches: [
      [
        [OurStory.t("s03-solo.077"), OurStory.t("s03-solo.078")],
        ["由乃", OurStory.t("s03-solo.079")],
        ["我", OurStory.t("s03-solo.080")],
        ["由乃", OurStory.t("s03-solo.081")]
      ],
      [
        ["我", OurStory.t("s03-solo.082")],
        ["由乃", OurStory.t("s03-solo.083")],
        ["我", OurStory.t("s03-solo.084")],
        ["由乃", OurStory.t("s03-solo.085")]
      ]
    ],
    close: [
      ["旁白", OurStory.t("s03-solo.086")],
      ["由乃", OurStory.t("s03-solo.087")],
      ["旁白", OurStory.t("s03-solo.088")],
      ["由乃", OurStory.t("s03-solo.089")],
      ["我", OurStory.t("s03-solo.090")],
      ["由乃", OurStory.t("s03-solo.091")],
      ["我", "……"],
      ["由乃", OurStory.t("s03-solo.092")]
    ],
    doneKey: "soloYunoCompleted",
    replyKey: "soloYunoReply",
    replies: ["whyMe", "secret"]
  });

})(window);
