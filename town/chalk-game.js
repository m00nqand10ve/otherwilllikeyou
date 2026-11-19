/* 第二幕小游戏《改跳格子》
 *
 * 院子用 court_blank.png，六格画在 384×216 的逻辑画布上。
 * 只有最后一格可以重画：拖到合法位置松手提交，然后按顺序试跳。
 *
 *   const result = await createChalkGame({ layout, mode }).play();
 *   // mode: "edit"（默认，上午改格）| "repair"（傍晚补边）
 *   // result: { reason: "done" | "left" | "fixed", layout: [{x,y,w,h}…] }
 */
(function () {
  "use strict";

  const ASSETS = "../assets/";
  const REGION = { x1: 139, y1: 154, x2: 237, y2: 202 };
  const REACH = { min: 10, max: 32 };
  const START = [
    { x: 173, y: 194, w: 26, h: 10 },
    { x: 202, y: 194, w: 26, h: 10 },
    { x: 188, y: 183, w: 25, h: 10 },
    { x: 176, y: 172, w: 24, h: 9 },
    { x: 199, y: 172, w: 23, h: 9 },
    { x: 230, y: 163, w: 22, h: 8 }
  ];
  const CHALK = "#fdf6e3";
  const CHALK_FAINT = "rgba(253,246,227,.45)";
  const CHALK_BAD = "#e8896f";
  const SHEET = "town/weekend_";
  const CAST = {
    boy: { x: 128, y: 208 },
    girl: { x: 102, y: 207 },
    child: { x: 256, y: 208 },
    repairman: { x: 288, y: 180 }
  };
  const ARROWS = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓" };

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function tween(ms, step, done) {
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, (now - start) / ms);
      step(k);
      if (k < 1) raf = requestAnimationFrame(tick);
      else if (done) done();
    });
    return () => cancelAnimationFrame(raf);
  }

  function normalise(layout) {
    if (!Array.isArray(layout) || layout.length !== START.length) return null;
    const clean = layout.map(cell => ({
      x: Number(cell && cell.x),
      y: Number(cell && cell.y),
      w: Number(cell && cell.w),
      h: Number(cell && cell.h)
    }));
    for (const cell of clean) {
      if (!Number.isFinite(cell.x) || cell.x < 100 || cell.x > 300) return null;
      if (!Number.isFinite(cell.y) || cell.y < 120 || cell.y > 210) return null;
      if (!Number.isFinite(cell.w) || cell.w < 8 || cell.w > 40) return null;
      if (!Number.isFinite(cell.h) || cell.h < 4 || cell.h > 20) return null;
    }
    return clean;
  }

  function createChalkGame(options) {
    return { play: () => run(options || {}) };
  }

  function run(options) {
    return new Promise(resolve => {
      const kit = window.TownGameKit;
      if (!kit) {
        resolve({ reason: "left", layout: null });
        return;
      }

      const repair = options.mode === "repair";
      const cells = (normalise(options.layout) || START).map(cell => ({ ...cell }));
      const committed = { ...cells[5] };
      const original = { ...committed };
      const state = {
        phase: repair ? "repair" : "edit",
        draft: { ...cells[5] },
        dragging: null,
        stroke: [],
        invalid: false,
        warned: false,
        failures: 0,
        hopIndex: 0,
        hasJumped: false,
        closed: false
      };

      const view = kit.shell({ background: "court_blank.png", label: OurStory.t("t-chalk.001") });
      const layer = view.layer;
      layer.style.pointerEvents = "auto";
      layer.style.cursor = "pointer";

      /* 字幕挪到顶部，别压住地上的粉笔格 */
      view.caption.style.bottom = "auto";
      view.caption.style.top = "12%";

      const canvas = document.createElement("canvas");
      canvas.width = 384;
      canvas.height = 216;
      canvas.style.cssText = "position:absolute;left:0;top:0;width:384px;height:216px;image-rendering:pixelated";
      layer.append(canvas);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;

      /* ---------- 角色 ---------- */
      function actor(sheet, frame, at, animated) {
        const node = document.createElement("div");
        node.className = "mg-sheet";
        node.style.width = "33px";
        node.style.height = "50px";
        node.style.backgroundImage = 'url("' + ASSETS + sheet + '")';
        node.style.backgroundSize = animated ? "2100% 100%" : "100% 100%";
        node.style.backgroundPositionX = animated ? (frame / 20 * 100) + "%" : "0";
        node.style.transform = "translate(-50%,-100%)";
        node.style.left = at.x + "px";
        node.style.top = at.y + "px";
        layer.append(node);
        return node;
      }
      const boy = actor(SHEET + "boy_motion.png", 3, CAST.boy, true);
      const girl = actor(SHEET + "girl_motion.png", 2, CAST.girl, true);
      actor("town/child_idle_left.png", 0, CAST.child, false);
      actor("town/repairman_idle_left.png", 0, CAST.repairman, false);

      /* ---------- 画格子 ---------- */
      function chalkEdge(x1, y1, x2, y2, seed, color, dashed, skip) {
        const length = Math.hypot(x2 - x1, y2 - y1);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        if (dashed) {
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
          return;
        }
        const steps = Math.max(2, Math.round(length / 3));
        for (let i = 0; i < steps; i += 1) {
          if (skip && i / steps >= skip[0] && i / steps <= skip[1]) continue;
          const t0 = i / steps;
          const t1 = (i + 0.84) / steps;
          const wobble = Math.sin(seed + i * 2.3) * 0.5;
          ctx.beginPath();
          ctx.moveTo(x1 + (x2 - x1) * t0 + wobble, y1 + (y2 - y1) * t0);
          ctx.lineTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1 + wobble);
          ctx.stroke();
          /* 第二遍压得很淡，做出粉笔的毛边 */
          ctx.globalAlpha = 0.28;
          ctx.beginPath();
          ctx.moveTo(x1 + (x2 - x1) * t0 + wobble + 0.6, y1 + (y2 - y1) * t0 + 0.6);
          ctx.lineTo(x1 + (x2 - x1) * t1 + 0.6, y1 + (y2 - y1) * t1 + wobble + 0.6);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      function chalkCell(cell, color, seed, dashed, gap) {
        const left = cell.x - cell.w / 2;
        const top = cell.y - cell.h / 2;
        const right = left + cell.w;
        const bottom = top + cell.h;
        chalkEdge(left, top, right, top, seed, color, dashed);
        chalkEdge(right, top, right, bottom, seed + 1, color, dashed);
        chalkEdge(right, bottom, left, bottom, seed + 2, color, dashed, gap);
        chalkEdge(left, bottom, left, top, seed + 3, color, dashed);
      }

      function draw() {
        ctx.clearRect(0, 0, 384, 216);
        cells.forEach((cell, index) => {
          if (index === 5) return;
          chalkCell(cell, CHALK, index * 7, false);
        });

        if (state.phase === "edit") {
          if (state.dragging) {
            chalkCell(state.draft, state.invalid ? CHALK_BAD : CHALK, 90, true);
          } else {
            chalkCell(committed, CHALK, 90, false);
            chalkCell({ ...committed, w: committed.w + 5, h: committed.h + 5 }, CHALK_FAINT, 40, true);
          }
        } else if (state.phase === "repair") {
          chalkCell(cells[5], CHALK, 35, false, cells[5]._fixed ? null : [0.18, 0.82]);
        } else {
          chalkCell(cells[5], CHALK, 35, false);
        }

        if (state.phase === "hop" && state.failures >= 2 && state.hopIndex + 1 < cells.length) {
          chalkCell(cells[state.hopIndex + 1], CHALK_FAINT, 60, true);
        }

        if (state.stroke.length > 1) {
          ctx.strokeStyle = CHALK;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(state.stroke[0].x, state.stroke[0].y);
          for (const point of state.stroke.slice(1)) ctx.lineTo(point.x, point.y);
          ctx.stroke();
        }
      }

      /* ---------- 校验 ---------- */
      /* 相邻两格允许贴得近一点，其余格子留 2 像素缝 */
      function overlaps(a, b, gap) {
        return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
      }

      function valid(cell) {
        if (cell.x - cell.w / 2 < REGION.x1 || cell.x + cell.w / 2 > REGION.x2) return false;
        if (cell.y - cell.h / 2 < REGION.y1 || cell.y + cell.h / 2 > REGION.y2) return false;
        const reach = Math.hypot(cell.x - cells[4].x, cell.y - cells[4].y);
        if (reach < REACH.min || reach > REACH.max) return false;
        for (let i = 0; i < 5; i += 1) {
          if (overlaps(cell, cells[i], i === 4 ? -6 : 2)) return false;
        }
        return true;
      }

      function snap(point) {
        return {
          x: Math.round(clamp(point.x, REGION.x1 + committed.w / 2, REGION.x2 - committed.w / 2)),
          y: Math.round(clamp(point.y, REGION.y1 + committed.h / 2, REGION.y2 - committed.h / 2)),
          w: committed.w,
          h: committed.h
        };
      }

      /* ---------- 拖动 ---------- */
      function hitCell(point) {
        return Math.abs(point.x - committed.x) <= committed.w / 2 + 8
          && Math.abs(point.y - committed.y) <= committed.h / 2 + 8;
      }

      layer.addEventListener("pointerdown", event => {
        const point = view.toLogical(event);
        if (state.phase === "repair") {
          if (Math.hypot(point.x - gapStart().x, point.y - gapStart().y) > 16) return;
          kit.grab(layer, event.pointerId);
          state.dragging = { id: event.pointerId };
          state.stroke = [point];
          view.hint(OurStory.t("t-chalk.002"));
          return;
        }
        if (state.phase !== "edit" || !hitCell(point)) return;
        event.preventDefault();
        kit.grab(layer, event.pointerId);
        state.dragging = { id: event.pointerId, offset: { x: point.x - committed.x, y: point.y - committed.y } };
        state.draft = { ...committed };
        state.invalid = !valid(state.draft);
        draw();
      });

      layer.addEventListener("pointermove", event => {
        if (!state.dragging || event.pointerId !== state.dragging.id) return;
        const point = view.toLogical(event);
        if (state.phase === "repair") {
          state.stroke.push(point);
          draw();
          return;
        }
        if (state.phase !== "edit") return;
        state.draft = snap({ x: point.x - state.dragging.offset.x, y: point.y - state.dragging.offset.y });
        state.invalid = !valid(state.draft);
        draw();
      });

      layer.addEventListener("pointerup", event => {
        if (!state.dragging || event.pointerId !== state.dragging.id) return;
        const point = view.toLogical(event);
        state.dragging = null;
        if (state.phase === "repair") {
          finishRepair(point);
          return;
        }
        if (state.phase === "edit") commit();
      });

      layer.addEventListener("pointercancel", () => {
        if (state.phase === "repair") {
          state.dragging = null;
          state.stroke = [];
          draw();
          return;
        }
        cancelDraft();
      });

      function commit() {
        if (!valid(state.draft)) {
          state.invalid = true;
          if (!state.warned) {
            state.warned = true;
            view.say(OurStory.t("t-chalk.003"), 2600);
          }
          cancelDraft();
          return;
        }
        Object.assign(committed, state.draft);
        Object.assign(cells[5], state.draft);
        state.invalid = false;
        dust(cells[5]);
        kit.sfx("chalk_scratch.wav", 0.55);
        view.say(OurStory.t("t-chalk.004"), 1700);
        view.hint(OurStory.t("t-chalk.005"));
        draw();
      }

      function cancelDraft() {
        Object.assign(state.draft, committed);
        state.dragging = null;
        state.invalid = false;
        draw();
      }

      function dust(cell) {
        const puff = view.sprite("chalk_dust.png");
        puff.style.width = "24px";
        puff.style.height = "24px";
        puff.style.left = cell.x - 12 + "px";
        puff.style.top = cell.y + cell.h / 2 - 12 + "px";
        puff.style.opacity = "0";
        layer.append(puff);
        tween(420, k => {
          puff.style.transform = "scale(" + (0.6 + k * 0.9) + ")";
          puff.style.opacity = String(k < 0.25 ? k * 3 : (1 - k) * 0.9);
        }, () => puff.remove());
      }

      /* ---------- 傍晚补线 ---------- */
      function gapStart() {
        const cell = cells[5];
        return { x: cell.x - cell.w / 2 + cell.w * 0.18, y: cell.y + cell.h / 2 };
      }
      function gapEnd() {
        const cell = cells[5];
        return { x: cell.x - cell.w / 2 + cell.w * 0.82, y: cell.y + cell.h / 2 };
      }

      function finishRepair(point) {
        const start = state.stroke[0];
        const from = gapStart();
        const to = gapEnd();
        const began = start && Math.hypot(start.x - from.x, start.y - from.y) < 16;
        const ended = Math.hypot(point.x - to.x, point.y - to.y) < 18;
        state.stroke = [];
        if (began && ended) {
          cells[5]._fixed = true;
          draw();
          kit.sfx("chalk_scratch.wav", 0.5);
          dust(cells[5]);
          view.say(OurStory.t("t-chalk.006"), 1200);
          setTimeout(() => finish("fixed"), 1100);
          return;
        }
        draw();
        view.hint(OurStory.t("t-chalk.007"));
      }

      /* ---------- 试跳 ---------- */
      function direction(from, to) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "ArrowLeft" : "ArrowRight";
        return dy < 0 ? "ArrowUp" : "ArrowDown";
      }

      const prompt = document.createElement("div");
      prompt.style.cssText = "position:absolute;right:6%;top:20%;padding:.2em .75em;background:#201922f2;border:1px solid #ab876d;font-size:2.2em;line-height:1.15;display:none";
      view.hud.append(prompt);

      function paintPrompt() {
        if (state.phase !== "hop" || state.hopIndex + 1 >= cells.length) {
          prompt.style.display = "none";
          return;
        }
        prompt.textContent = ARROWS[direction(cells[state.hopIndex], cells[state.hopIndex + 1])];
        prompt.style.display = "";
      }

      function moveTo(index, node) {
        const cell = cells[index];
        const fromX = parseFloat(node.style.left);
        const fromY = parseFloat(node.style.top);
        const toX = cell.x;
        const toY = cell.y + cell.h / 2 + 1;
        return new Promise(done => {
          tween(node === girl ? 240 : 195, k => {
            node.style.left = fromX + (toX - fromX) * k + "px";
            node.style.top = fromY + (toY - fromY) * k - 9 * 4 * k * (1 - k) + "px";
          }, done);
        });
      }

      function paintButtons() {
        const editing = state.phase === "edit";
        const hopping = state.phase === "hop";
        buttons.hop.hidden = !editing;
        buttons.girl.hidden = !editing || repair;
        buttons.edit.hidden = !hopping;
        buttons.done.hidden = false;
      }

      function startHop(who) {
        state.phase = "hop";
        state.hopIndex = 0;
        state.failures = 0;
        boy.style.left = cells[0].x + "px";
        boy.style.top = cells[0].y + cells[0].h / 2 + 1 + "px";
        view.hint(who === "girl" ? OurStory.t("t-chalk.008") : OurStory.t("t-chalk.009"));
        paintButtons();
        draw();
        paintPrompt();
        if (who === "girl") autoHop();
      }

      function autoHop() {
        if (state.closed || state.phase !== "hop") return;
        if (state.hopIndex + 1 >= cells.length) {
          finishHop();
          return;
        }
        const next = state.hopIndex + 1;
        moveTo(next, girl).then(() => {
          state.hasJumped = true;
          state.hopIndex = next;
          draw();
          paintPrompt();
          setTimeout(autoHop, 260);
        });
      }

      function step(code) {
        if (state.hopIndex + 1 >= cells.length) return;
        const want = direction(cells[state.hopIndex], cells[state.hopIndex + 1]);
        if (code !== want) {
          state.failures += 1;
          kit.sfx("chalk_scratch.wav", 0.18);
          view.say(state.failures >= 2 ? OurStory.t("t-chalk.010") : OurStory.t("t-chalk.011"), 1400);
          draw();
          return;
        }
        const next = state.hopIndex + 1;
        moveTo(next, boy).then(() => {
          state.hasJumped = true;
          state.hopIndex = next;
          state.failures = 0;
          draw();
          paintPrompt();
          if (state.hopIndex + 1 >= cells.length) finishHop();
        });
      }

      function finishHop() {
        state.phase = "done";
        prompt.style.display = "none";
        paintButtons();
        view.say(OurStory.t("t-chalk.012"), 2200);
        view.hint(OurStory.t("t-chalk.013"));
        draw();
      }

      /* ---------- 按钮 ---------- */
      const buttons = {
        hop: view.button(OurStory.t("t-chalk.023"), () => startHop("boy")),
        girl: view.button(OurStory.t("t-chalk.014"), () => startHop("girl")),
        edit: view.button(OurStory.t("t-chalk.015"), () => {
          state.phase = "edit";
          prompt.style.display = "none";
          view.hint(OurStory.t("t-chalk.016"));
          paintButtons();
          draw();
        }),
        done: view.button(repair ? OurStory.t("t-chalk.024") : OurStory.t("t-chalk.017"), () => finish(repair ? "left" : "done"), "mg-exit")
      };
      buttons.hop.className = "mg-button mg-action";
      buttons.hop.style.left = "3%";
      buttons.hop.style.bottom = "11%";
      buttons.hop.style.transform = "none";
      buttons.girl.className = "mg-button mg-action";
      buttons.girl.style.left = "3%";
      buttons.girl.style.transform = "none";
      buttons.edit.className = "mg-button mg-action";
      buttons.edit.style.left = "3%";
      buttons.edit.style.transform = "none";

      if (repair) {
        view.hint(OurStory.t("t-chalk.018"));
        view.say(OurStory.t("t-chalk.019"), 3000);
      } else {
        view.hint(OurStory.t("t-chalk.020"));
        view.say(OurStory.t("t-chalk.021"), 2600);
      }
      paintButtons();

      /* ---------- 键位 ---------- */
      view.onKey(event => {
        if (event.code === "Escape") {
          if (state.phase === "hop") {
            state.phase = "edit";
            prompt.style.display = "none";
            view.hint(OurStory.t("t-chalk.022"));
            paintButtons();
            draw();
            return true;
          }
          if (state.phase === "edit" && state.dragging) {
            cancelDraft();
            return true;
          }
          finish("left");
          return true;
        }
        if (state.phase === "hop") {
          if (ARROWS[event.code]) {
            step(event.code);
            return true;
          }
          return false;
        }
        if (state.phase !== "edit") return false;
        const nudge = event.shiftKey ? 4 : 1;
        const moves = {
          ArrowLeft: [-nudge, 0],
          ArrowRight: [nudge, 0],
          ArrowUp: [0, -nudge],
          ArrowDown: [0, nudge]
        };
        if (moves[event.code]) {
          const [dx, dy] = moves[event.code];
          state.draft = snap({ x: state.draft.x + dx, y: state.draft.y + dy });
          state.invalid = !valid(state.draft);
          draw();
          return true;
        }
        if (event.code === "Enter") {
          commit();
          return true;
        }
        return false;
      });

      function finish(reason) {
        if (state.closed) return;
        state.closed = true;
        view.close();
        resolve({
          reason,
          changed: cells[5].x !== original.x || cells[5].y !== original.y,
          hasJumped: state.hasJumped,
          layout: cells.map(cell => ({ x: cell.x, y: cell.y, w: cell.w, h: cell.h }))
        });
      }

      if (!repair && options.startWithHop) startHop("boy");
      else {
        draw();
        paintPrompt();
      }
    });
  }

  window.createChalkGame = createChalkGame;
})();
