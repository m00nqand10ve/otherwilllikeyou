/* D01 · 一句话经过三个人
 *
 * 由乃在走廊叫住和臣，让他回四班时带一句话给朋友甲。走廊太吵，一句话
 * 只能一棒一棒往下传：每一棒保留三块信息里的两块，剩下那块会被噪音换成
 * 别的词，下一棒带着错的那句继续传。
 *
 * 不判失败，也不写任何关系字段——它只是把「话传三个人会变样」演一遍。
 */
(function (global) {
  "use strict";

  const D = global.DAILY;
  D.games = D.games || {};

  const BLOCKS = [
    { id: "time", label: OurStory.t("s04-relay.001"), text: OurStory.t("s04-relay.002"), wrong: OurStory.t("s04-relay.066") },
    { id: "place", label: OurStory.t("s04-relay.003"), text: OurStory.t("s04-relay.004"), wrong: OurStory.t("s04-relay.005") },
    { id: "items", label: OurStory.t("s04-relay.006"), text: OurStory.t("s04-relay.007"), wrong: OurStory.t("s04-relay.008") }
  ];

  const HOPS = [
    { lead: OurStory.t("s04-relay.009"), who: OurStory.t("s04-relay.010"), note: OurStory.t("s04-relay.011") },
    { lead: OurStory.t("s04-relay.012"), who: OurStory.t("s04-relay.013"), note: OurStory.t("s04-relay.014") },
    { lead: OurStory.t("s04-relay.015"), who: OurStory.t("s04-relay.016"), note: OurStory.t("s04-relay.017") }
  ];

  const ORIGIN = OurStory.t("s04-relay.018");

  D.games.relay = function (host) {
    const panel = document.getElementById("relay");
    const pick = document.getElementById("relayPick");
    const compare = document.getElementById("relayCompare");
    const leadEl = document.getElementById("relayLead");
    const blocksEl = document.getElementById("relayBlocks");
    const confirmEl = document.getElementById("relayConfirm");
    const originEl = document.getElementById("relayOrigin");
    const finalEl = document.getElementById("relayFinal");

    let state = "intro";      // intro | pick | done
    let hop = 0;
    let t = 0;
    let bgKey = "corridor";
    let cast = [];
    let kept = [];            // 这一棒留下的 id
    let blocks = [];          // 当前三块（含已经被换掉的）
    let resolvePick = null;
    let resolveCompare = null;
    let compareTimer = 0;
    let disposed = false;
    let wrongItemsArrived = false;

    // ------------------------------------------------------------ 画面

    function setScene(key, actors) {
      bgKey = key;
      cast = actors;
    }

    function draw(ctx) {
      const bg = D.img[bgKey];
      if (bg) ctx.drawImage(bg, 0, 0, D.W, D.H);
      else { ctx.fillStyle = "#241f28"; ctx.fillRect(0, 0, D.W, D.H); }
      // 按 y 排一下，别让后面的人盖住前面
      const list = cast.slice().sort(function (a, b) { return a.y - b.y; });
      for (const a of list) D.shadow(ctx, a.x, a.y + 1, D.FRAME_W * (a.scale || 1));
      for (const a of list) D.drawActor(ctx, a, t);
      if (wrongItemsArrived) {
        if (D.img.cup) ctx.drawImage(D.img.cup, 420, 208, 13, 18);
        ctx.fillStyle = "#2f2530";
        ctx.fillRect(397, 204, 25, 15);
        ctx.fillStyle = "#ffe7ca";
        ctx.font = '9px "Microsoft YaHei", sans-serif';
        ctx.fillText(OurStory.t("s04-relay.019"), 400, 215);
      }
    }

    // ------------------------------------------------------------ 信息块

    function sentence() {
      if (!blocks.length) return ORIGIN;
      const time = blocks[0].text;
      const place = blocks[1].text;
      const items = blocks[2].text.replace("、", "和");
      return time + "，" + place + "，带" + items + "。";
    }

    function renderPick() {
      blocksEl.replaceChildren();
      blocks.forEach(function (block) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "relay-block" + (kept.indexOf(block.id) >= 0 ? " keep" : "");
        btn.dataset.id = block.id;
        if (block.mutated) btn.classList.add("mutated");
        btn.append(D.ui.el("i", "relay-label", block.label), D.ui.el("b", "relay-text", block.text));
        btn.addEventListener("click", function () { toggle(block.id); });
        blocksEl.appendChild(btn);
      });
      confirmEl.disabled = kept.length !== 2;
    }

    function toggle(id) {
      if (state !== "pick") return;
      const at = kept.indexOf(id);
      if (at >= 0) kept.splice(at, 1);
      else if (kept.length < 2) kept.push(id);
      else {
        // 想留第三块，就把最早留下的那块让出来
        kept.shift();
        kept.push(id);
      }
      D.audio.click();
      renderPick();
    }

    function awaitPick() {
      return new Promise(function (resolve) { resolvePick = resolve; });
    }

    function submit() {
      if (state !== "pick" || kept.length !== 2 || !resolvePick) return;
      const resolve = resolvePick;
      resolvePick = null;
      D.audio.click();
      confirmEl.disabled = true;
      resolve();
    }

    // ------------------------------------------------------------ 三棒

    async function runHops() {
      let corrected = false;
      for (hop = 0; hop < HOPS.length; hop++) {
        kept = [];
        state = "pick";
        renderPick();
        leadEl.textContent = HOPS[hop].lead + " —— " + HOPS[hop].note;
        D.ui.show(panel);

        await awaitPick();
        if (disposed) return;

        // 没被留下的那一块被走廊的噪音换掉；换过的不会变回来。
        let changed = null;
        blocks.forEach(function (block) {
          if (kept.indexOf(block.id) >= 0 || block.mutated) return;
          block.text = block.wrong;
          block.mutated = true;
          changed = block.id;
        });
        renderPick();
        if (changed) {
          const el = blocksEl.querySelector('[data-id="' + changed + '"]');
          if (el) el.classList.add("lost");
          D.audio.wrong();
        }
        await D.sleep(760);
        if (disposed) return;

        state = "intro";
        D.ui.hide(panel);
        await D.sleep(200);
        if (disposed) return;

        await D.lines([[HOPS[hop].who, sentence() + "？"]]);
        if (disposed) return;
        const mistakes = blocks.filter(function (block) { return block.mutated; });
        if (!corrected && mistakes.length) {
          const pick = await host.choose(OurStory.t("s04-relay.020"), mistakes.map(function (block) {
            return OurStory.t("s04-relay.067") + BLOCKS.find(function (original) { return original.id === block.id; }).text;
          }).concat(OurStory.t("s04-relay.021")), mistakes.length);
          if (disposed) return;
          const block = mistakes[pick];
          if (block) {
            block.text = BLOCKS.find(function (original) { return original.id === block.id; }).text;
            block.mutated = false;
            corrected = true;
            await D.lines([[OurStory.t("s04-relay.022"), OurStory.t("s04-relay.023") + block.text + "」。"],
              [HOPS[hop].who, OurStory.t("s04-relay.024")]]);
            if (disposed) return;
          }
        }
      }

      // 三棒走完：原句和传到的那句并排放。
      originEl.textContent = ORIGIN;
      finalEl.textContent = sentence();
      pick.hidden = true;
      compare.hidden = false;
      requestAnimationFrame(function () { compare.classList.add("show"); });
      D.ui.show(panel);
      await waitCompare();
      compare.classList.remove("show");
      compare.hidden = true;
      pick.hidden = false;
      D.ui.hide(panel);
      await D.sleep(200);
    }

    /** 对照层：点一下、按一下键，或者四秒后自己走。 */
    function waitCompare() {
      return new Promise(function (resolve) {
        let done = false;
        function finish() {
          if (done) return;
          done = true;
          clearTimeout(compareTimer);
          panel.removeEventListener("pointerdown", finish);
          resolveCompare = null;
          resolve();
        }
        resolveCompare = finish;
        compareTimer = setTimeout(finish, 4200);
        panel.addEventListener("pointerdown", finish);
      });
    }

    // ------------------------------------------------------------ 流程

    async function run() {
      // 走廊：由乃把人叫住
      setScene("corridor", [
        { key: "boy", x: 300, y: 250, dir: -1, face: "left", phase: 0 },
        { key: "friend", x: 176, y: 250, dir: 1, face: "down", phase: 0.8 }
      ]);
      D.objective(OurStory.t("s04-relay.025"), OurStory.t("s04-relay.026"));

      await D.lines([
        [OurStory.t("s04-relay.027"), OurStory.t("s04-relay.028")],
        [OurStory.t("s04-relay.029"), OurStory.t("s04-relay.030")],
        [OurStory.t("s04-relay.031"), OurStory.t("s04-relay.032")],
        ["和臣", OurStory.t("s04-relay.033")],
        ["由乃", OurStory.t("s04-relay.034")],
        ["旁白", OurStory.t("s04-relay.035")]
      ]);
      if (disposed) return;

      blocks = BLOCKS.map(function (b) {
        return { id: b.id, label: b.label, text: b.text, wrong: b.wrong, mutated: false };
      });

      // 交给同桌那一棒，站位往中间挪（同桌是普通同学，不由由乃顶替）
      setScene("corridor", [
        { key: "boy", x: 232, y: 252, dir: 1, face: "right", phase: 0 },
        { key: "npcBoy", x: 344, y: 252, dir: -1, face: "left", phase: 0.4 }
      ]);
      await runHops();
      if (disposed) return;

      // 放学后：公告栏前，朋友甲带着错的材料来了
      const lost = blocks.filter(function (b) { return b.mutated; }).map(function (b) { return b.id; });
      setScene("board", [
        { key: "boy", x: 166, y: 252, dir: 1, face: "right", phase: 0 },
        { key: "girl", x: 250, y: 252, dir: 1, face: "right", phase: 0.5 },
        { key: "friend", x: 318, y: 252, dir: -1, face: "down", phase: 1.1 },
        { key: "friendA", x: 414, y: 252, dir: -1, face: "left", phase: 0.2 }
      ]);
      D.objective(OurStory.t("s04-relay.036"), OurStory.t("s04-relay.037"));
      await D.sleep(320);
      if (disposed) return;

      const itemsLost = lost.indexOf("items") >= 0;
      wrongItemsArrived = itemsLost;
      const lines = [[OurStory.t("s04-relay.038"), OurStory.t("s04-relay.039")]];
      if (lost.indexOf("time") >= 0) lines.push([OurStory.t("s04-relay.040"), OurStory.t("s04-relay.041")]);
      if (lost.indexOf("place") >= 0) lines.push([OurStory.t("s04-relay.042"), OurStory.t("s04-relay.043")]);
      if (itemsLost) {
        lines.push(
          [OurStory.t("s04-relay.044"), OurStory.t("s04-relay.045")],
          [OurStory.t("s04-relay.046"), OurStory.t("s04-relay.047")],
          ["朋友甲", OurStory.t("s04-relay.048")],
          ["朱里", OurStory.t("s04-relay.049")]
        );
      } else {
        lines.push(
          [OurStory.t("s04-relay.050"), OurStory.t("s04-relay.051")],
          [OurStory.t("s04-relay.052"), OurStory.t("s04-relay.053")],
          ["朱里", OurStory.t("s04-relay.054")]
        );
      }
      lines.push(
        [OurStory.t("s04-relay.055"), OurStory.t("s04-relay.056")],
        [OurStory.t("s04-relay.057"), OurStory.t("s04-relay.058")],
        ["旁白", OurStory.t("s04-relay.059")]
      );
      await D.lines(lines);
      if (disposed) return;

      if (lost.length) {
        await D.lines([[OurStory.t("s04-relay.060"), OurStory.t("s04-relay.061")], [OurStory.t("s04-relay.062"), OurStory.t("s04-relay.063")]]);
      }
      if (disposed) return;

      state = "done";
      D.persist({ relayCompleted: true, relayFinal: sentence(), relayLost: lost });
      host.done({ id: "relay", completed: true, lost: lost, final: sentence() });
    }

    // ------------------------------------------------------------ 壳

    function start() {
      D.clearReact();
      host.setChapter(OurStory.t("s04-relay.064"));
      D.hint(null);
      confirmEl.addEventListener("click", submit);
      run().catch(function (error) {
        console.error(error);
        state = "done";
        host.done({ id: "relay", completed: false, error: String(error) });
      });
    }

    function update(dt) {
      t += dt;
      for (const a of cast) {
        if (!a.moving) a.phase += dt * 0.6;
      }
    }

    function press(key) {
      if (resolveCompare) {
        // 对照层只接受明确的继续键，别让方向键/数字键误触。
        const k = key.toLowerCase();
        if (k === "enter" || k === " " || k === "e") resolveCompare();
        return;
      }
      if (state !== "pick" || panel.hidden) return;
      const k = key.toLowerCase();
      if (k === " " || k === "enter" || k === "e") { submit(); return; }
      const n = Number(key);
      if (n >= 1 && n <= 3) toggle(blocks[n - 1].id);
    }

    function dispose() {
      disposed = true;
      if (resolvePick) { const r = resolvePick; resolvePick = null; r(); }
      if (resolveCompare) { resolveCompare(); }
      clearTimeout(compareTimer);
      confirmEl.removeEventListener("click", submit);
      D.ui.hide(panel, 0);
      pick.hidden = false;
      compare.hidden = true;
      compare.classList.remove("show");
      D.objective(null);
      D.hint(null);
    }

    return {
      id: "relay",
      title: OurStory.t("s04-relay.065"),
      start: start,
      update: update,
      draw: draw,
      press: press,
      setFrozen: function () { /* 面板不跑时间，不用冻 */ },
      dispose: dispose,
      get state() { return state; },
      get blocks() { return blocks.map(function (b) { return { id: b.id, text: b.text, mutated: b.mutated }; }); },
      get final() { return sentence(); }
    };
  };

})(window);

