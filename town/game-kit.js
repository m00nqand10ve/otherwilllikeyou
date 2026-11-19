/* 第二幕周六小游戏 · 公共壳层
 *
 * 三个小游戏（打水漂 / 调收音机 / 改跳格子）都写成独立静态脚本，
 * 由 town/index.html 直接加载，不依赖 fetch，双击 HTML 也能跑。
 *
 * 壳层负责：
 *   - 在 #stage 上盖一层 384×216 的逻辑画布，按舞台实际尺寸非等比缩放，
 *     和 #scenery 的 background-size:100% 100% 保持同一套坐标；
 *   - 指针坐标换算回逻辑像素；
 *   - 音频池、短音效、音量淡入淡出；
 *   - HUD 与底部字幕；
 *   - 打开时通知宿主暂停走动，关闭时把状态还回去。
 *
 *   const view = TownGameKit.shell({ background: "pond_pov.png" });
 *   view.layer   —— 逻辑图层，子元素直接用逻辑像素定位
 *   view.hud     —— 屏幕层，放按钮和提示
 *   view.close() —— 销毁
 */
(function () {
  "use strict";

  const BASE = "../assets/town/weekend-games/";
  const W = 384;
  const H = 216;
  const pool = new Map();
  let openCount = 0;

  function el(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function sprite(name, className) {
    const img = el("img", "mg-sprite" + (className ? " " + className : ""));
    img.alt = "";
    img.draggable = false;
    img.src = BASE + name;
    return img;
  }

  function makeAudio(name) {
    const audio = new Audio(BASE + name);
    audio.preload = "auto";
    return audio;
  }

  /* 同一个音效可能在同一帧被触发两次，用一个小池子避免打断。 */
  function sfx(name, volume) {
    const level = volume == null ? 0.7 : volume;
    let list = pool.get(name);
    if (!list) {
      list = [];
      pool.set(name, list);
    }
    let node = list.find(item => item.paused || item.ended);
    if (!node) {
      node = makeAudio(name);
      list.push(node);
      if (list.length > 6) list.shift();
    }
    node.volume = level;
    try {
      node.currentTime = 0;
      const started = node.play();
      if (started && started.catch) started.catch(() => {});
    } catch { /* 播放失败只影响声音，不影响判定。 */ }
    return node;
  }

  /* 线性淡变，返回取消函数。 */
  function fade(node, target, ms, done) {
    const from = node.volume;
    const duration = ms == null ? 300 : ms;
    const start = performance.now();
    let raf = 0;
    let cancelled = false;
    function step(now) {
      if (cancelled) return;
      const k = duration <= 0 ? 1 : Math.min(1, (now - start) / duration);
      node.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k < 1) raf = requestAnimationFrame(step);
      else if (done) done();
    }
    raf = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }

  /* 合成事件或已释放的指针会让 setPointerCapture 抛错，捕获失败时继续用普通事件。 */
  function grab(element, pointerId) {
    try {
      element.setPointerCapture(pointerId);
    } catch { /* 没有活动指针时忽略 */ }
  }

  function shell(options) {
    const config = options || {};
    const host = document.getElementById("stage");
    if (!host) throw new Error("小游戏需要 #stage");

    const root = el("div", "mg-root" + (config.className ? " " + config.className : ""));
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", config.label || "小游戏");
    root.tabIndex = -1;

    const bg = el("div", "mg-bg");
    if (config.background) bg.style.backgroundImage = 'url("' + BASE + config.background + '")';
    const layer = el("div", "mg-layer");
    const hud = el("div", "mg-hud");
    const caption = el("p", "mg-caption");
    caption.hidden = true;
    hud.append(caption);
    root.append(bg, layer, hud);
    host.append(root);
    openCount += 1;

    const teardown = [];
    const view = {
      root: root,
      layer: layer,
      hud: hud,
      caption: caption,
      W: W,
      H: H,
      closed: false,
      toLogical(event) {
        const rect = layer.getBoundingClientRect();
        return {
          x: (event.clientX - rect.left) / rect.width * W,
          y: (event.clientY - rect.top) / rect.height * H
        };
      },
      /* 逻辑像素 → 屏幕百分比，给需要和背景对齐的 HUD 用 */
      toPercent(x, y) {
        return { left: x / W * 100 + "%", top: y / H * 100 + "%" };
      },
      sprite: sprite,
      sfx: sfx,
      fade: fade,
      audio: makeAudio,
      onKey(handler) {
        function listener(event) {
          if (view.closed) return;
          if (handler(event) === true) event.preventDefault();
        }
        document.addEventListener("keydown", listener, true);
        view.onClose(() => document.removeEventListener("keydown", listener, true));
        return listener;
      },
      say(text, ms) {
        caption.textContent = text;
        caption.hidden = false;
        clearTimeout(caption._timer);
        caption._timer = setTimeout(() => { caption.hidden = true; }, ms == null ? 2200 : ms);
      },
      hint(text) {
        view._hint.textContent = text;
      },
      button(label, onClick, className) {
        const button = el("button", "mg-button" + (className ? " " + className : ""));
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", event => {
          event.stopPropagation();
          onClick();
        });
        hud.append(button);
        return button;
      },
      onClose(fn) {
        teardown.push(fn);
      },
      close() {
        if (view.closed) return;
        view.closed = true;
        while (teardown.length) {
          try { teardown.pop()(); } catch { /* 清理失败不阻塞退出。 */ }
        }
        window.removeEventListener("resize", measure);
        root.remove();
        openCount = Math.max(0, openCount - 1);
        document.dispatchEvent(new CustomEvent("towngame:close"));
      }
    };

    const hint = el("p", "mg-hint");
    hud.insertBefore(hint, caption);
    view._hint = hint;

    function measure() {
      const rect = host.getBoundingClientRect();
      layer.style.transform = "scale(" + (rect.width / W) + "," + (rect.height / H) + ")";
    }
    measure();
    window.addEventListener("resize", measure);
    view.onClose(() => window.removeEventListener("resize", measure));

    document.dispatchEvent(new CustomEvent("towngame:open"));
    root.focus({ preventScroll: true });
    return view;
  }

  window.TownGameKit = {
    base: BASE,
    width: W,
    height: H,
    get busy() { return openCount > 0; },
    shell: shell,
    grab: grab,
    sprite: sprite,
    sfx: sfx,
    fade: fade,
    audio: makeAudio
  };
})();
