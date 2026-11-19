/* 第二幕小游戏《调收音机》
 *
 * 近景收音机。机身以 112×112 为坐标框，旋钮 / 指针 / 灯按 radio_layout.json 摆放。
 * 频率归一到 0–1：初始 0.23，弱频道 0.29，清晰频道 0.72。
 *
 *   const result = await createRadioGame().play();   // { reason: "locked" | "left" }
 *
 * 声音只用 <audio> 元素的 volume 做交叉淡变：项目要能 file:// 双击打开，
 * 接 createMediaElementSource 会被当成跨域而静音。
 */
(function () {
  "use strict";

  const MUSIC = "../assets/audio/bgm/";
  const LAYOUT = {
    canvas: 112,
    knob: [81, 81],
    lamp: [64, 91],
    needleMin: [62, 58],
    needleMax: [93, 58]
  };
  const TUNING = {
    start: 0.23,
    weak: { center: 0.29, width: 0.055 },
    clear: { center: 0.72, width: 0.05 },
    lockTolerance: 0.025,
    keepTolerance: 0.035,
    looseTolerance: 0.045,
    lockHold: 1.6,
    patience: 20
  };

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  /* 音量只能落在 0–1，插值越界会让 audio.volume 抛错 */
  function approach(current, target, ease) {
    return clamp(current + (target - current) * ease, 0, 1);
  }

  function createRadioGame() {
    return { play: run };
  }

  function run() {
    return new Promise(resolve => {
      const kit = window.TownGameKit;
      if (!kit) {
        resolve({ reason: "left" });
        return;
      }

      const view = kit.shell({ label: OurStory.t("t-radio.001") });
      const veil = document.createElement("div");
      veil.className = "mg-veil";
      view.root.insertBefore(veil, view.layer);

      const state = {
        f: TUNING.start,
        locked: false,
        hold: 0,
        elapsed: 0,
        dragging: null,
        lastTick: -1,
        lastTickAt: 0,
        closed: false,
        lockedAt: 0
      };

      /* ---------- 机身 ---------- */
      const panel = document.createElement("div");
      panel.className = "mg-panel";
      const radio = document.createElement("div");
      radio.className = "mg-radio";
      radio.style.setProperty("--radio", "min(68vh, 48vw)");
      radio.style.pointerEvents = "auto";
      radio.style.touchAction = "none";
      panel.append(radio);
      view.hud.append(panel);

      const pct = value => value / LAYOUT.canvas * 100 + "%";

      const face = view.sprite("radio_face.png");
      face.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      radio.append(face);

      const knob = view.sprite("radio_knob.png");
      knob.style.cssText = "position:absolute;width:17.86%;height:17.86%;left:72.32%;top:72.32%;transform:translate(-50%,-50%) rotate(0deg)";
      radio.append(knob);

      const needle = view.sprite("radio_needle.png");
      needle.style.cssText = "position:absolute;width:4.46%;height:10.71%;transform:translate(-50%,-50%)";
      needle.style.top = pct(LAYOUT.needleMin[1]);
      radio.append(needle);

      const lamp = view.sprite("radio_lamp.png");
      lamp.style.cssText = "position:absolute;width:6.25%;height:6.25%;transform:translate(-50%,-50%)";
      lamp.style.left = pct(LAYOUT.lamp[0]);
      lamp.style.top = pct(LAYOUT.lamp[1]);
      lamp.style.filter = "brightness(.35)";
      lamp.style.transition = "filter .12s linear";
      radio.append(lamp);

      /* 刻度区：点一下就能跳频率 */
      const scaleHit = document.createElement("div");
      scaleHit.style.cssText = "position:absolute;left:" + pct(56) + ";top:" + pct(51) + ";width:" + pct(44) + ";height:" + pct(14) + ";cursor:pointer";
      radio.append(scaleHit);

      /* ---------- 声音 ---------- */
      const staticLoop = kit.audio("radio_static.wav");
      staticLoop.loop = true;
      staticLoop.volume = 0;

      const clearTrack = new Audio(MUSIC + "corridor_morning.ogg");
      clearTrack.loop = true;
      clearTrack.volume = 0;
      clearTrack.addEventListener("error", () => {
        clearTrack.src = MUSIC + "corridor_morning.mp3";
        clearTrack.play().catch(() => {});
      });

      const weakTrack = new Audio(MUSIC + "corridor_memory.ogg");
      weakTrack.loop = true;
      weakTrack.volume = 0;
      weakTrack.playbackRate = 1.06;
      weakTrack.addEventListener("error", () => {
        weakTrack.src = MUSIC + "corridor_memory.mp3";
        weakTrack.play().catch(() => {});
      });

      const tracks = [staticLoop, clearTrack, weakTrack];
      for (const track of tracks) track.play().catch(() => {});
      window.BGM?.duck?.(0.2, 400);
      view.onClose(() => {
        for (const track of tracks) {
          try {
            track.pause();
            track.removeAttribute("src");
            track.load();
          } catch { /* 关闭时的异常不影响退出。 */ }
        }
        window.BGM?.unduck?.(700);
      });

      /* ---------- 频率与清晰度 ---------- */
      function clarity(center, width) {
        return clamp(1 - Math.abs(state.f - center) / width, 0, 1);
      }

      function paint() {
        const angle = -135 + state.f * 270;
        knob.style.transform = "translate(-50%,-50%) rotate(" + angle + "deg)";
        const nx = LAYOUT.needleMin[0] + (LAYOUT.needleMax[0] - LAYOUT.needleMin[0]) * state.f;
        needle.style.left = pct(nx);
        const glow = state.locked ? 1 : Math.max(clarity(TUNING.clear.center, TUNING.clear.width),
          clarity(TUNING.weak.center, TUNING.weak.width));
        lamp.style.filter = "brightness(" + (0.3 + glow * 0.9) + ")";
        lamp.style.opacity = String(0.55 + glow * 0.45);
      }

      let raf = 0;
      let last = performance.now();
      function tick(now) {
        if (state.closed) return;
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
        last = now;
        state.elapsed += dt;

        const qClear = clarity(TUNING.clear.center, TUNING.clear.width);
        const qWeak = clarity(TUNING.weak.center, TUNING.weak.width);
        const best = Math.max(qClear, qWeak);

        /* 50 毫秒级别的平滑：按 dt 收敛，和帧率无关 */
        const ease = 1 - Math.exp(-dt / 0.05);
        const wantStatic = 0.5 * (1 - best) + 0.07 + 0.22 * qWeak;
        staticLoop.volume = approach(staticLoop.volume, wantStatic, ease);
        clearTrack.volume = approach(clearTrack.volume, 0.8 * qClear, ease);
        weakTrack.volume = approach(weakTrack.volume, 0.42 * qWeak, ease);

        /* 锁台计时 */
        const tolerance = state.locked ? TUNING.keepTolerance
          : state.elapsed > TUNING.patience ? TUNING.looseTolerance : TUNING.lockTolerance;
        const near = Math.abs(state.f - TUNING.clear.center) <= tolerance;
        if (state.locked && !near) {
          state.locked = false;
          state.hold = 0;
          view.hint(OurStory.t("t-radio.002"));
        }
        if (!state.locked && near) {
          state.hold += dt;
          if (state.hold >= TUNING.lockHold) lock();
        } else if (!state.locked) {
          state.hold = Math.max(0, state.hold - dt * 0.6);
        }

        if (state.locked && now - state.lockedAt > 4200) finish("locked");
        paint();
        raf = requestAnimationFrame(tick);
      }

      function lock() {
        state.locked = true;
        state.lockedAt = performance.now();
        state.hold = TUNING.lockHold;
        clearTrack.volume = 0.8;
        staticLoop.volume = 0.02;
        view.say(OurStory.t("t-radio.003"), 4200);
        view.hint(OurStory.t("t-radio.004"));
        kit.sfx("radio_tick.wav", 0.5);
      }

      /* ---------- 旋钮拖动 ---------- */
      function pointerAngle(event) {
        const rect = radio.getBoundingClientRect();
        const cx = rect.left + rect.width * LAYOUT.knob[0] / LAYOUT.canvas;
        const cy = rect.top + rect.height * LAYOUT.knob[1] / LAYOUT.canvas;
        return Math.atan2(event.clientX - cx, cy - event.clientY) * 180 / Math.PI;
      }

      function startDrag(event) {
        if (state.locked) return;
        event.preventDefault();
        kit.grab(radio, event.pointerId);
        const theta = pointerAngle(event);
        state.dragging = { id: event.pointerId, theta, start: state.f, total: 0 };
      }

      radio.addEventListener("pointerdown", event => {
        const point = event.currentTarget.getBoundingClientRect();
        const dx = event.clientX - (point.left + point.width * 0.72);
        const dy = event.clientY - (point.top + point.height * 0.72);
        if (Math.hypot(dx, dy) < point.width * 0.16) startDrag(event);
      });

      radio.addEventListener("pointermove", event => {
        if (!state.dragging || event.pointerId !== state.dragging.id || state.locked) return;
        const theta = pointerAngle(event);
        let delta = theta - state.dragging.theta;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        state.dragging.theta = theta;
        state.dragging.total += delta;
        setFrequency(state.dragging.start + state.dragging.total / 270);
      });

      function endDrag() {
        state.dragging = null;
      }
      radio.addEventListener("pointerup", endDrag);
      radio.addEventListener("pointercancel", endDrag);
      radio.addEventListener("lostpointercapture", endDrag);

      scaleHit.addEventListener("pointerdown", event => {
        event.preventDefault();
        event.stopPropagation();
        if (state.locked) return;
        const rect = scaleHit.getBoundingClientRect();
        const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        setFrequency(ratio);
      });

      /* ---------- 设频 ---------- */
      function setFrequency(value) {
        const next = clamp(value, 0, 1);
        if (Math.abs(next - state.f) < 1e-4) return;
        state.f = next;
        const slot = Math.round(state.f * 48);
        const now = performance.now();
        if (slot !== state.lastTick) {
          state.lastTick = slot;
          if (now - state.lastTickAt > 70) {
            state.lastTickAt = now;
            kit.sfx("radio_tick.wav", 0.28);
          }
        }
        if (!state.locked) coach();
      }

      let warnedWeak = false;
      let warnedBack = false;
      function coach() {
        const nearClear = Math.abs(state.f - TUNING.clear.center);
        if (!warnedWeak && nearClear > 0.06 && nearClear < 0.16) {
          warnedWeak = true;
          view.hint(OurStory.t("t-radio.005"));
        } else if (!warnedBack && nearClear > 0.02 && nearClear < 0.055) {
          warnedBack = true;
          view.hint(OurStory.t("t-radio.006"));
        }
      }

      view.onKey(event => {
        if (event.code === "Escape") {
          finish("left");
          return true;
        }
        if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
          if (state.locked) return true;
          setFrequency(state.f + (event.code === "ArrowRight" ? 0.006 : -0.006));
          return true;
        }
        if (event.code === "Enter" || event.code === "Space") {
          finish(state.locked ? "locked" : "left");
          return true;
        }
        return false;
      });

      view.button(OurStory.t("t-radio.007"), () => finish(state.locked ? "locked" : "left"), "mg-exit");
      view.hint(OurStory.t("t-radio.008"));

      /* 被浏览器拦下的自动播放，在第一次手势后补上 */
      view.root.addEventListener("pointerdown", () => {
        for (const track of tracks) {
          if (track.paused) track.play().catch(() => {});
        }
      }, { once: true });

      function finish(reason) {
        if (state.closed) return;
        state.closed = true;
        cancelAnimationFrame(raf);
        view.close();
        resolve({ reason });
      }

      paint();
      raf = requestAnimationFrame(tick);
    });
  }

  window.createRadioGame = createRadioGame;
})();
