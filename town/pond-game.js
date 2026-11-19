/* 第二幕小游戏《打水漂》
 *
 * 第一人称视角。384×216 逻辑坐标，水面近岸 y=192、远端 y=83。
 * 玩法：挑石 → 按住右下角的手往后拉 → 松手投出 → 石头擦水。
 *
 *   const game = createPondGame();
 *   const result = await game.play();   // { reason, throws, best }
 *
 * reason: "left"（坐一会儿 / Esc）。
 */
(function () {
  "use strict";

  const WATER = { nearY: 192, farY: 83, cx: 192, nearHalf: 150, farHalf: 118 };
  const HAND = { anchorX: 358, anchorY: 206, cellW: 80, cellH: 64, anchorInCell: [79, 63] };
  const STONES = [
    { id: "flat", name: "扁石", file: "stone_flat.png", factor: 1, note: OurStory.t("t-pond.001") },
    { id: "round", name: "圆石", file: "stone_round.png", factor: 0.55, note: OurStory.t("t-pond.002") },
    { id: "angular", name: "棱石", file: "stone_angular.png", factor: 0.75, note: OurStory.t("t-pond.003") }
  ];
  const FRAME = { ready: 0, draw: 1, release: 2 };
  const STONE_ANCHOR = [[25, 13], [27, 26], [17, 23]];
  const DRAG_MIN = 12;
  const POWER_MIN = 18;
  const POWER_MAX = 115;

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

  function depthToY(t) {
    return WATER.nearY - clamp(t, 0, 1) * (WATER.nearY - WATER.farY);
  }

  function halfWidthAt(t) {
    return WATER.nearHalf - (WATER.nearHalf - WATER.farHalf) * clamp(t, 0, 1);
  }

  function depthToX(t, xn) {
    return WATER.cx + clamp(xn, -1, 1) * halfWidthAt(t);
  }

  function createPondGame() {
    return {
      play: run
    };
  }

  function run() {
    return new Promise(resolve => {
      const kit = window.TownGameKit;
      if (!kit) {
        resolve({ reason: "left", throws: 0, best: 0 });
        return;
      }

      const view = kit.shell({ background: "pond_pov.png", label: OurStory.t("t-pond.004") });
      const layer = view.layer;
      const state = { phase: "pick", stone: 0, throws: 0, best: 0, closed: false, drag: null, zeroStreak: 0 };

      /* ---------- 手 ---------- */
      const hands = document.createElement("div");
      hands.className = "mg-sheet";
      hands.style.width = HAND.cellW + "px";
      hands.style.height = HAND.cellH + "px";
      hands.style.backgroundImage = 'url("' + kit.base + "pond_boy_hands.png" + '")';
      hands.style.backgroundSize = "300% 100%";
      layer.append(hands);

      const handHit = document.createElement("div");
      handHit.className = "mg-sheet";
      handHit.style.width = HAND.cellW + 16 + "px";
      handHit.style.height = HAND.cellH + 16 + "px";
      handHit.style.pointerEvents = "auto";
      handHit.style.cursor = "grab";
      handHit.style.background = "transparent";
      layer.append(handHit);

      const inHand = view.sprite("stone_flat.png");
      inHand.style.width = "24px";
      inHand.style.height = "24px";
      layer.append(inHand);

      const aim = document.createElement("div");
      aim.style.position = "absolute";
      aim.style.height = "0";
      aim.style.borderTop = "1px dashed #ffdf9a";
      aim.style.opacity = "0";
      aim.style.transformOrigin = "0 50%";
      layer.append(aim);

      const marker = document.createElement("div");
      marker.style.cssText = "position:absolute;width:26px;height:9px;margin:-4.5px 0 0 -13px;"
        + "border:1px dashed #ffdf9a;border-radius:50%;opacity:0";
      layer.append(marker);

      function handCell() {
        return {
          left: HAND.anchorX - HAND.anchorInCell[0],
          top: HAND.anchorY - HAND.anchorInCell[1]
        };
      }
      function setHand(left, top, frame) {
        hands.style.left = left + "px";
        hands.style.top = top + "px";
        hands.style.backgroundPositionX = (frame / 2) * 100 + "%";
        handHit.style.left = left - 8 + "px";
        handHit.style.top = top - 8 + "px";
        const anchor = STONE_ANCHOR[frame];
        inHand.style.left = left + anchor[0] - 12 + "px";
        inHand.style.top = top + anchor[1] - 12 + "px";
        hands._left = left;
        hands._top = top;
      }
      const rest = handCell();
      setHand(rest.left, rest.top, FRAME.ready);

      /* ---------- 挑石 ---------- */
      const picker = document.createElement("div");
      picker.style.position = "absolute";
      picker.style.left = "0";
      picker.style.top = "0";
      picker.style.width = "100%";
      picker.style.height = "100%";
      picker.style.pointerEvents = "none";
      layer.append(picker);

      const picks = STONES.map((stone, index) => {
        const x = 42 + index * 36;
        const y = 200;
        const image = view.sprite(stone.file, "mg-pick-stone");
        image.style.width = "30px";
        image.style.height = "30px";
        image.style.left = x - 15 + "px";
        image.style.top = y - 15 + "px";
        const ring = document.createElement("div");
        ring.style.position = "absolute";
        ring.style.left = x - 19 + "px";
        ring.style.top = y - 13 + "px";
        ring.style.width = "38px";
        ring.style.height = "26px";
        ring.style.border = "1px dashed #ffdf9a";
        ring.style.borderRadius = "50%";
        ring.style.pointerEvents = "auto";
        ring.style.cursor = "pointer";
        ring.style.opacity = "0";
        ring.title = stone.name;
        picker.append(image, ring);
        ring.addEventListener("pointerdown", event => {
          event.preventDefault();
          event.stopPropagation();
          choose(index);
        });
        return { image, ring, x, y };
      });

      function paintPicks() {
        picks.forEach((pick, index) => {
          const active = index === state.stone;
          const showing = state.phase === "pick" || state.phase === "aim";
          pick.ring.style.opacity = active && showing ? "1" : "0";
          pick.image.style.filter = !active && state.phase === "pick" ? "brightness(.72)" : "none";
        });
      }

      /* ---------- HUD ---------- */
      const meter = document.createElement("div");
      meter.className = "mg-meter";
      meter.style.right = "4%";
      meter.style.top = "16%";
      meter.innerHTML = OurStory.t("t-pond.005");
      view.hud.append(meter);
      const powerBar = meter.querySelector("b");
      const degree = meter.querySelector(".deg");

      view.button(OurStory.t("t-pond.006"), () => finish("left"), "mg-exit");

      /* ---------- 选石 ---------- */
      function choose(index) {
        if (state.phase !== "pick" && state.phase !== "aim") return;
        state.stone = index;
        inHand.src = kit.base + STONES[index].file;
        setHand(rest.left, rest.top, FRAME.ready);
        paintPicks();
        state.phase = "aim";
        view.say(STONES[index].name + "。" + STONES[index].note, 1500);
        view.hint(OurStory.t("t-pond.007"));
      }
      paintPicks();
      view.hint(OurStory.t("t-pond.008"));

      /* ---------- 拖拽 ---------- */
      handHit.addEventListener("pointerdown", event => {
        if (state.phase !== "aim") return;
        event.preventDefault();
        kit.grab(handHit, event.pointerId);
        const start = view.toLogical(event);
        state.drag = { start, last: start, id: event.pointerId };
        state.phase = "drag";
        handHit.style.cursor = "grabbing";
      });
      handHit.addEventListener("pointermove", event => {
        if (!state.drag || event.pointerId !== state.drag.id) return;
        const point = view.toLogical(event);
        state.drag.last = point;
        paintDrag();
      });
      handHit.addEventListener("pointerup", event => {
        if (!state.drag || event.pointerId !== state.drag.id) return;
        release();
      });
      handHit.addEventListener("pointercancel", () => cancelDrag());
      handHit.addEventListener("lostpointercapture", () => {
        if (state.drag) cancelDrag();
      });

      function dragVector() {
        if (!state.drag) return { dx: 0, dy: 0, length: 0, power: 0, angle: 0 };
        const dx = state.drag.last.x - state.drag.start.x;
        const dy = state.drag.last.y - state.drag.start.y;
        const length = Math.hypot(dx, dy);
        const power = 0.24 + 0.76 * clamp((length - POWER_MIN) / (POWER_MAX - POWER_MIN), 0, 1);
        const angle = clamp(Math.atan2(Math.abs(dy), Math.max(Math.abs(dx), 1)) * 180 / Math.PI, 3, 31);
        return { dx, dy, length, power, angle };
      }

      function paintDrag() {
        const d = dragVector();
        const left = clamp(rest.left + d.dx * 0.55, -12, 384 - HAND.cellW + 12);
        const top = clamp(rest.top + d.dy * 0.55, 40, 216 - HAND.cellH + 12);
        const frame = d.length > DRAG_MIN ? FRAME.draw : FRAME.ready;
        setHand(left, top, frame);
        const anchor = STONE_ANCHOR[frame];
        const palm = { x: left + anchor[0], y: top + anchor[1] };

        /* 瞄准线指向实际的第一个落点，和判定用同一套预计算 */
        const landing = plan(d.power, 1, d.dx)[0];
        const target = { x: depthToX(landing.t, landing.xn), y: depthToY(landing.t) };
        const dx = target.x - palm.x;
        const dy = target.y - palm.y;
        const distance = Math.hypot(dx, dy);
        const short = d.length < 26;
        aim.style.left = palm.x + "px";
        aim.style.top = palm.y + "px";
        aim.style.width = (short ? 20 : Math.min(distance * 0.5, 104)) + "px";
        aim.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
        aim.style.opacity = d.length < DRAG_MIN ? "0" : ".7";
        marker.style.left = target.x + "px";
        marker.style.top = target.y + "px";
        marker.style.opacity = short ? "0" : ".55";
        powerBar.style.width = clamp((d.power - 0.24) / 0.76, 0, 1) * 100 + "%";
        degree.textContent = Math.round(d.angle) + "°";
      }

      function cancelDrag() {
        state.drag = null;
        aim.style.opacity = "0";
        marker.style.opacity = "0";
        powerBar.style.width = "0";
        degree.textContent = "—";
        setHand(rest.left, rest.top, FRAME.ready);
        handHit.style.cursor = "grab";
        if (state.phase === "drag") state.phase = "aim";
      }

      function release() {
        const d = dragVector();
        state.drag = null;
        aim.style.opacity = "0";
        marker.style.opacity = "0";
        powerBar.style.width = "0";
        degree.textContent = "—";
        handHit.style.cursor = "grab";
        if (d.length < DRAG_MIN) {
          cancelDrag();
          return;
        }
        const stone = STONES[state.stone];
        const outcome = judge(stone, d);
        state.phase = "throw";
        setHand(hands._left, hands._top, FRAME.release);
        inHand.style.display = "none";
        const anchor = STONE_ANCHOR[FRAME.release];
        const from = { x: hands._left + anchor[0], y: hands._top + anchor[1] };
        state.throws += 1;
        fly(stone, outcome, from).then(() => {
          inHand.style.display = "";
          state.best = Math.max(state.best, outcome.skips);
          report(outcome);
        });
      }

      /* ---------- 判定 ---------- */
      function judge(stone, d) {
        const powerK = d.power < 0.48 ? clamp((d.power - 0.24) / 0.24, 0, 1)
          : d.power > 0.82 ? clamp(1 - (d.power - 0.82) / 0.18 * 0.55, 0.45, 1) : 1;
        const angleK = d.angle < 9 ? clamp((d.angle - 3) / 6, 0, 1)
          : d.angle > 16 ? clamp(1 - (d.angle - 16) / 15 * 0.8, 0.2, 1) : 1;
        const stability = stone.factor * powerK * angleK;
        const weak = d.power < 0.3;
        const steep = d.angle > 27;
        let skips = stability < 0.28 ? 0 : Math.min(5, 1 + Math.floor((stability - 0.28) / 0.17 + 1e-6));
        if (weak || steep) skips = 0;
        const points = plan(d.power, skips, d.dx);
        if (!points.length) skips = 0;
        return { skips, points, stability, weak, steep, power: d.power, angle: d.angle };
      }

      /* 预计算落点：t 是水面纵深 0（近岸）→ 1（对岸）。 */
      function plan(power, skips, dx) {
        const xn = clamp((dx + 34) / 160, -1, 1);
        let t = 0.12 + 0.42 * power;
        let step = 0.11 + 0.05 * power;
        const points = [{ t, xn }];
        for (let i = 1; i <= skips; i += 1) {
          t += step;
          step *= 0.72;
          if (t > 0.97) break;
          points.push({ t, xn: clamp(xn + (i % 2 ? -0.06 : 0.05) * (1 - t), -1, 1) });
        }
        return points;
      }

      /* ---------- 飞行 ---------- */
      function fly(stone, outcome, from) {
        return new Promise(done => {
          const points = outcome.points;
          const stoneEl = view.sprite(stone.file);
          stoneEl.style.width = "24px";
          stoneEl.style.height = "24px";
          layer.append(stoneEl);

          const first = points[0];
          const landing = { x: depthToX(first.t, first.xn), y: depthToY(first.t) };
          const skips = outcome.skips;
          const arc = (skips ? 0.5 : 0.3) + outcome.power * 0.9;
          hop(stoneEl, from, landing, 0.34 + 0.36 * outcome.power, arc, () => {
            splash(landing.x, landing.y, first.t);
            if (!skips) {
              stoneEl.remove();
              view.sfx("water_sink.wav", 0.6);
              done();
              return;
            }
            view.sfx("water_skip.wav", 0.5);
            let index = 1;
            next();
            function next() {
              if (index >= points.length) {
                stoneEl.remove();
                done();
                return;
              }
              const prev = points[index - 1];
              const point = points[index];
              const start = { x: depthToX(prev.t, prev.xn), y: depthToY(prev.t) };
              const end = { x: depthToX(point.t, point.xn), y: depthToY(point.t) };
              hop(stoneEl, start, end, 0.28 + 0.26 * (1 - point.t), 0.3 + 0.55 * (1 - point.t), () => {
                splash(end.x, end.y, point.t);
                view.sfx("water_skip.wav", Math.max(0.22, 0.42 - index * 0.05));
                index += 1;
                next();
              });
            }
          });
        });
      }

      function hop(element, from, to, duration, height, done) {
        const depthOf = y => clamp((WATER.nearY - y) / (WATER.nearY - WATER.farY), 0, 1);
        tween(duration * 1000, k => {
          const x = from.x + (to.x - from.x) * k;
          const y = from.y + (to.y - from.y) * k - height * 4 * k * (1 - k);
          const scale = 1.05 - 0.45 * depthOf(y);
          element.style.left = x - 12 + "px";
          element.style.top = y - 12 + "px";
          element.style.transform = "scale(" + clamp(scale, 0.55, 1.1) + ") rotate(" + (k * 220) + "deg)";
        }, done);
      }

      /* 水花 → 涟漪 → 淡出，每个落点只放一组。 */
      function splash(x, y, depth) {
        const scale = 0.62 + 0.48 * (1 - depth);
        const burst = view.sprite("water_splash.png");
        burst.style.width = "32px";
        burst.style.height = "24px";
        layer.append(burst);
        tween(260, k => {
          burst.style.left = x - 16 + "px";
          burst.style.top = y - 12 - k * 4 + "px";
          burst.style.transform = "scale(" + scale * (0.85 + k * 0.3) + ")";
          burst.style.opacity = String(1 - k * 0.8);
        }, () => burst.remove());

        const ripple = view.sprite("water_ripple.png");
        ripple.style.width = "32px";
        ripple.style.height = "24px";
        ripple.style.opacity = "0";
        layer.append(ripple);
        tween(620, k => {
          ripple.style.left = x - 16 + "px";
          ripple.style.top = y - 12 + "px";
          ripple.style.transform = "scale(" + scale * (0.6 + k * 1.1) + ")";
          ripple.style.opacity = String(k < .3 ? k / .3 : (1 - k) * 0.85);
        }, () => ripple.remove());
      }

      /* ---------- 结果对白 ---------- */
      function report(outcome) {
        const lines = outcome.skips === 0
          ? (outcome.weak ? OurStory.t("t-pond.009") : outcome.steep ? OurStory.t("t-pond.010") : OurStory.t("t-pond.011"))
          : outcome.skips >= 4 ? OurStory.t("t-pond.012") + outcome.skips + OurStory.t("t-pond.013")
            : OurStory.t("t-pond.014") + outcome.skips + OurStory.t("t-pond.015");
        view.say(lines, 2100);
        state.zeroStreak = outcome.skips === 0 ? state.zeroStreak + 1 : 0;
        if (state.zeroStreak >= 2) view.hint(OurStory.t("t-pond.016"));
        setTimeout(() => {
          if (state.closed) return;
          if (state.throws === 1) girlTurn(true);
          else girlTurn(false);
        }, 900);
      }

      /* ---------- 朱里回合 ---------- */
      function girlTurn(demo) {
        state.phase = "girl";
        hands.style.display = "none";
        inHand.style.display = "none";
        handHit.style.display = "none";
        view.hint(OurStory.t("t-pond.017"));

        const girlHands = document.createElement("div");
        girlHands.className = "mg-sheet";
        girlHands.style.width = HAND.cellW + "px";
        girlHands.style.height = HAND.cellH + "px";
        girlHands.style.backgroundImage = 'url("' + kit.base + "pond_girl_hands.png" + '")';
        girlHands.style.backgroundSize = "300% 100%";
        girlHands.style.left = rest.left + 96 + "px";
        girlHands.style.top = rest.top + 6 + "px";
        layer.append(girlHands);

        const enter = { from: rest.left + 96, to: rest.left - 10 };
        tween(320, k => {
          girlHands.style.left = enter.from + (enter.to - enter.from) * k + "px";
          girlHands.style.top = rest.top + 6 - 6 * k + "px";
        }, () => {
          girlHands.style.backgroundPositionX = "50%";
          setTimeout(() => {
            if (state.closed) return;
            girlHands.style.backgroundPositionX = "100%";
            const stone = STONES[0];
            const power = demo ? 0.66 : 0.55 + Math.random() * 0.25;
            const angle = demo ? 12 : 8 + Math.random() * 9;
            const outcome = judge(stone, { power, angle, dx: -60, dy: 0, length: 70 });
            if (demo) {
              outcome.skips = 2;
              outcome.points = plan(power, 2, -60);
            }
            const from = { x: enter.to + STONE_ANCHOR[2][0], y: rest.top + STONE_ANCHOR[2][1] };
            fly(stone, outcome, from).then(() => {
              girlHands.remove();
              hands.style.display = "";
              inHand.style.display = "";
              handHit.style.display = "";
              setHand(rest.left, rest.top, FRAME.ready);
              state.phase = "aim";
              paintPicks();
              view.hint(OurStory.t("t-pond.018"));
              if (demo) {
                view.say(outcome.skips === 2 ? OurStory.t("t-pond.019") : OurStory.t("t-pond.020"), 2400);
              } else if (outcome.skips === 0) {
                view.say(OurStory.t("t-pond.021"), 1800);
              } else {
                view.say(OurStory.t("t-pond.022") + outcome.skips + OurStory.t("t-pond.023"), 1600);
              }
            });
          }, 260);
        });
      }

      /* ---------- 键位与退出 ---------- */
      view.onKey(event => {
        if (event.code === "Escape") {
          if (state.phase === "drag") {
            cancelDrag();
            return true;
          }
          finish("left");
          return true;
        }
        if (state.phase === "pick") {
          if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
            const step = event.code === "ArrowLeft" ? -1 : 1;
            state.stone = (state.stone + step + STONES.length) % STONES.length;
            paintPicks();
            view.say(STONES[state.stone].name + "。" + STONES[state.stone].note, 1200);
            return true;
          }
          if (event.code === "Enter" || event.code === "Space") {
            choose(state.stone);
            return true;
          }
        }
        if (state.phase === "aim" && (event.code === "ArrowLeft" || event.code === "ArrowRight")) {
          return true;
        }
        return false;
      });

      function onBlur() {
        if (state.drag) cancelDrag();
      }
      window.addEventListener("blur", onBlur);
      view.onClose(() => window.removeEventListener("blur", onBlur));

      function finish(reason) {
        if (state.closed) return;
        state.closed = true;
        view.close();
        resolve({ reason, throws: state.throws, best: state.best });
      }

      view.root.addEventListener("pointerdown", () => {
        if (state.phase === "pick") view.hint(OurStory.t("t-pond.024"));
      });
    });
  }

  window.createPondGame = createPondGame;
})();
