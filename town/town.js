(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const assets = "../assets/";
  const query = new URLSearchParams(location.search);
  const scenes = {
    weekend: { date: OurStory.t("town.001"), start: "home", track: "morning" },
    broadcast: { date: OurStory.t("town.002"), start: "street", track: "dusk" },
    salt: { date: OurStory.t("town.003"), start: "street", track: "dusk", flag: "townSaltDone" },
    chalk: { date: OurStory.t("town.004"), start: "yard", track: "afternoon", flag: "townChalkDone" },
    song: { date: OurStory.t("town.005"), start: "street", track: "dusk" }
  };
  const mode = Object.hasOwn(scenes, query.get("scene")) ? query.get("scene") : "broadcast";
  const scene = scenes[mode];
  const dailyKey = "our-story-act5-daily-v1";
  const act4Key = "our-story-act6-v1";
  const pendingKey = "our-story-town-home-v1";
  const dailyReturn = "../act5/daily.html" + (query.get("auto") === "1" ? "?townAuto=1" : "");
  function read(key) {
    try { return JSON.parse(StorySave.getItem(key) || "{}") || {}; }
    catch { return {}; }
  }
  function merge(key, change) {
    StorySave.setItem(key, JSON.stringify({ ...read(key), ...change }));
  }

  const player = { x: mode === "salt" ? 80 : mode === "chalk" ? 23 : 5, y: 83, facing: mode === "salt" ? "left" : "right" };
  const held = new Set();
  const keys = { KeyW: "ArrowUp", KeyA: "ArrowLeft", KeyS: "ArrowDown", KeyD: "ArrowRight" };
  const idleFrames = { down: 0, left: 2, right: 3, up: 4 };
  const walkFrames = { down: 5, left: 9, right: 13, up: 17 };
  const frameCounts = { boy: 31, girl: 33 };
  const chalkTiles = [[45, 90], [53, 90], [49, 85], [46, 80], [52, 80], [49, 76]];
  const hops = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowUp"];
  let area = scene.start, boy, girl, neighborDoor, homeDoor, action, advance, jumping = -1;
  let saltBought = false, walkTogether = false, exchanged = false, leaving = false;
  let stoppedAtShop = false;
  let childPresent = true, last = 0, hopOrigin;
  let afterHops, runningAction = false;
  const companion = { x: player.x - 5, y: 84, facing: "right" };

  function addArt(path, x, y, className = "actor") {
    const image = document.createElement("img");
    image.alt = "";
    image.className = className;
    image.src = assets + path;
    position(image, x, y);
    $("actors").append(image);
    return image;
  }
  function position(element, x, y) {
    element.style.left = x + "%";
    element.style.top = y + "%";
    element.style.zIndex = Math.round(y);
  }
  function character(person, x, y, facing) {
    const element = document.createElement("div");
    element.className = "actor character";
    element.setAttribute("aria-hidden", "true");
    const sheet = weekend ? "town/weekend_" + person + "_motion.png"
      : "characters/" + person + "/v2/" + person + "_sheet_v2.png";
    element.style.backgroundImage = 'url("' + assets + sheet + '")';
    element.style.backgroundSize = (weekend ? 21 : frameCounts[person]) * 100 + "% 100%";
    position(element, x, y);
    pose(element, facing);
    $("actors").append(element);
    return element;
  }
  function pose(element, facing, stepTime) {
    const index = stepTime === undefined ? idleFrames[facing]
      : walkFrames[facing] + Math.floor(stepTime / 125) % 4;
    if (element.dataset.frame === String(index)) return;
    element.dataset.frame = index;
    element.style.backgroundPositionX = index / (parseFloat(element.style.backgroundSize) / 100 - 1) * 100 + "%";
  }
  function door(className, name) {
    const element = document.createElement("div");
    element.className = "door " + className;
    element.style.backgroundImage = 'url("' + assets + "scenes/" + name + '.png")';
    $("actors").append(element);
    return element;
  }
  function render() {
    const home = area === "home";
    const street = area === "street";
    $("scenery").style.backgroundImage = 'url("' + assets +
      (home ? "scenes/corridor.png" : street ? "town/street_384.png" :
        area === "river" ? "town/weekend_river.png" : "town/courtyard_384.png") + '")';
    $("scenery").classList.toggle("evening", weekend ? weekend.evening() : mode !== "chalk" && !home);
    $("actors").classList.toggle("bridge-deck", Boolean(weekend?.bridge()));
    $("actors").replaceChildren();
    girl = null;
    if (home) {
      homeDoor = door("home", "door301");
      neighborDoor = door("neighbor", "door302_sheet");
    }
    if (weekend) {
      const at = weekend.cast(area);
      if (at) girl = character("girl", ...at, area === "home" ? "left" : player.facing);
    } else if (home) {
      if (mode !== "salt" || walkTogether) {
        girl = character("girl", 72, 74, "right");
        if (exchanged) girl.hidden = true;
      }
    } else if (street) {
      if (mode === "salt") {
        addArt("town/shopkeeper_idle_right.png", 42, 74);
        girl = character("girl", walkTogether ? companion.x : 35, walkTogether ? companion.y : 81, "left");
        if (!saltBought) addArt("town/prop_bottle.png", 36.7, 72, "prop");
      } else if (mode !== "chalk") {
        girl = character("girl", player.x - 5, 83, player.facing);
      }
    } else if (mode === "chalk") {
      addArt("town/repairman_idle_left.png", 71, 76);
      if (childPresent) {
        addArt("town/child_idle_left.png", 59, 83);
        addArt("town/prop_chalk.png", 57, 86, "prop");
        girl = character("girl", 40, 84, "left");
      }
    } else if (mode !== "salt") girl = character("girl", player.x - 5, 83, player.facing);
    boy = character("boy", player.x, player.y, player.facing);
    updateHint();
  }
  function enter(next, x, y) {
    area = next;
    Object.assign(player, { x, y });
    Object.assign(companion, { x: Math.max(2, x - 5), y: y + 1 });
    render();
  }
  function say(lines, choices = null) {
    held.clear();
    $("interact").hidden = true;
    $("pad").hidden = true;
    $("dialog").hidden = false;
    return new Promise(resolve => {
      let index = 0;
      function close(value) {
        $("dialog").hidden = true;
        $("pad").hidden = false;
        advance = null;
        resolve(value);
      }
      function show() {
        const [speaker, line] = lines[index];
        $("speaker").textContent = speaker;
        $("line").textContent = line;
        $("actions").replaceChildren();
        const last = index === lines.length - 1;
        const buttons = last && choices ? choices : [["继续 · E", null]];
        advance = last && choices ? null : () => last ? close(null) : (index++, show());
        for (const [label, value] of buttons) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.onclick = last && choices ? () => close(value) : advance;
          $("actions").append(button);
        }
      }
      show();
    });
  }
  function finish() {
    leaving = true;
    if (scene.flag) {
      merge(dailyKey, { [scene.flag]: true, townPending: null, townAuto: false });
      location.href = dailyReturn;
    } else if (mode === "song") {
      const state = read(act4Key);
      if (state.event === 10 && state.radioEpilogueCompleted) {
        merge(act4Key, { event: 11, chapter04Completed: true, townHomeCompleted: true });
      }
      location.href = "../act6/index.html";
    } else {
      StorySave.removeItem(pendingKey);
      location.href = "../act5/narrative/index.html";
    }
  }

  async function buySalt() {
    const salt = addArt("town/prop_salt.png", 30, 79, "prop");
    walkTogether = await say([
      [OurStory.t("town.006"), OurStory.t("town.007")],
      ["旁白", OurStory.t("town.008")],
      ["朱里", OurStory.t("town.009")],
      ["朱里", OurStory.t("town.010")]
    ], [[OurStory.t("town.011"), true], [OurStory.t("town.012"), false]]);
    salt.remove();
    saltBought = true;
    Object.assign(companion, { x: 35, y: 81 });
    render();
  }
  async function stopAtShop() {
    const answer = await say([
      ["旁白", OurStory.t("town.013")],
      ["朱里", OurStory.t("town.014")],
      ["朱里", OurStory.t("town.015")]
    ], [[OurStory.t("town.016"), "yard"], [OurStory.t("town.017"), "game"]]);
    if (answer === "yard") {
      await say([
        ["和臣", OurStory.t("town.018")],
        ["朱里", OurStory.t("town.019")]
      ]);
    } else {
      await say([
        ["和臣", OurStory.t("town.020")],
        ["朱里", OurStory.t("town.021")]
      ]);
    }
    stoppedAtShop = true;
  }
  async function upstairs() {
    if (mode === "broadcast") {
      await say([
        ["朱里", OurStory.t("town.022")],
        ["旁白", OurStory.t("town.023")],
        ["和臣", OurStory.t("town.024")],
        ["朱里", OurStory.t("town.025")]
      ]);
    }
    enter("home", 88, 83);
    if (mode === "broadcast") {
      await say([
        ["朱里", OurStory.t("town.026")],
        ["和臣", OurStory.t("town.027")],
        ["旁白", OurStory.t("town.028")]
      ]);
    } else if (mode === "song") {
      await say([["旁白", OurStory.t("town.029")]]);
    }
  }
  async function at302() {
    const lines = mode === "song" ? [
      [OurStory.t("town.030"), OurStory.t("town.031")],
      [OurStory.t("town.032"), OurStory.t("town.033")],
      ["和臣", OurStory.t("town.034")],
      ["朱里", OurStory.t("town.035")]
    ] : mode === "salt" ? [
      ["朱里", OurStory.t("town.036")],
      ["和臣", OurStory.t("town.037")],
      ["朱里", OurStory.t("town.038")]
    ] : [
      ["旁白", OurStory.t("town.039")],
      ["朱里", OurStory.t("town.040")],
      ["和臣", OurStory.t("town.041")],
      ["朱里", OurStory.t("town.042")]
    ];
    await say(lines);
    exchanged = true;
    neighborDoor.classList.add("open");
    girl.hidden = true;
  }
  async function goHome() {
    homeDoor.classList.add("open");
    await say([["旁白", mode === "song" ? OurStory.t("town.071") : OurStory.t("town.043")]]);
    finish();
  }
  async function chalkGame() {
    const play = await say([
      ["小学生", OurStory.t("town.044")],
      [OurStory.t("town.045"), OurStory.t("town.046")],
      ["朱里", OurStory.t("town.047")]
    ], [["跳一轮", true], [OurStory.t("town.048"), false]]);
    if (play) startHops(chalkEnd);
    else await chalkEnd();
  }
  function startHops(callback) {
    afterHops = callback;
    jumping = 0;
    hopOrigin = { x: player.x, y: player.y };
  }
  async function chalkEnd() {
    jumping = -1;
    childPresent = false;
    render();
    await say([["楼上", OurStory.t("town.049")], ["旁白", OurStory.t("town.050")]]);
  }
  function drawHop() {
    $("actors").querySelector(".tile")?.remove();
    const tile = document.createElement("div");
    tile.className = "tile";
    position(tile, ...chalkTiles[jumping]);
    $("actors").prepend(tile);
  }
  function stepHop(code) {
    if (code === "Escape") {
      Object.assign(player, hopOrigin);
      jumping = -1;
      render();
      if (weekend) afterHops();
    } else if (code === hops[jumping]) {
      [player.x, player.y] = chalkTiles[jumping++];
      boy.animate([
        { transform: "translate(-50%, -100%)" },
        { transform: "translate(-50%, -125%)" },
        { transform: "translate(-50%, -100%)" }
      ], { duration: 190 });
      if (jumping === hops.length) {
        jumping = -1;
        $("actors").querySelector(".tile")?.remove();
        afterHops();
      }
    } else if (code.startsWith("Arrow")) {
      jumping = Math.max(0, jumping - 1);
      const [x, y] = jumping ? chalkTiles[jumping - 1] : [hopOrigin.x, hopOrigin.y];
      Object.assign(player, { x, y });
    }
  }

  function updateHint() {
    action = null;
    const x = player.x;
    let note, label;
    if (jumping >= 0) {
      const arrows = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑" };
      note = OurStory.t("town.051") + arrows[hops[jumping]] + OurStory.t("town.052");
      drawHop();
    } else if (weekend) {
      [note, label, action] = weekend.hint(area);
      if (!label) action = null;
    } else if (area === "home") {
      const needs302 = !exchanged && (mode !== "salt" || walkTogether);
      note = needs302 ? OurStory.t("town.053") : OurStory.t("town.054");
      if (needs302 && Math.abs(x - 69) < 9) [label, action] = [OurStory.t("town.055"), at302];
      if (!needs302 && Math.abs(x - 27) < 9) [label, action] = [OurStory.t("town.056"), goHome];
    } else if (area === "street") {
      note = mode === "salt" && !saltBought ? OurStory.t("town.057") : OurStory.t("town.058");
      if (mode === "broadcast" && !stoppedAtShop && Math.abs(x - 32) < 11) {
        note = OurStory.t("town.059");
        [label, action] = [OurStory.t("town.060"), stopAtShop];
      }
      if (mode === "salt" && !saltBought && Math.abs(x - 33) < 10) [label, action] = [OurStory.t("town.061"), buySalt];
      if ((mode !== "salt" || saltBought) && Math.abs(x - 82) < 9) [label, action] = [OurStory.t("town.072"), upstairs];
    } else if (mode === "chalk") {
      note = childPresent ? OurStory.t("town.062") : OurStory.t("town.063");
      if (childPresent && Math.abs(x - 49) < 14) [label, action] = [OurStory.t("town.064"), chalkGame];
      if (x < 18) [label, action] = [OurStory.t("town.073"), finish];
    } else {
      note = OurStory.t("town.065");
      if (x < 18 && (mode !== "salt" || saltBought)) [label, action] = [OurStory.t("town.074"), upstairs];
    }
    $("guide").textContent = note;
    $("interact").hidden = !action || !$("dialog").hidden;
    if (label) $("interact").textContent = "E · " + label;
  }

  async function interact() {
    if (leaving || runningAction || !action || !$("dialog").hidden) return;
    const run = action;
    action = null;
    runningAction = true;
    try { await run(); }
    finally { runningAction = false; }
  }
  function frame(now) {
    const dt = Math.min((now - (last || now)) / 1000, .05);
    last = now;
    if ($("dialog").hidden && !leaving && !runningAction) {
      let dx = 0, dy = 0, walking = false;
      if (jumping < 0) {
        dx = +held.has("ArrowRight") - +held.has("ArrowLeft");
        dy = +held.has("ArrowDown") - +held.has("ArrowUp");
        if (dx || dy) {
          const scale = Math.hypot(dx, dy);
          const x = player.x, y = player.y;
          player.x = Math.max(2, Math.min(98, player.x + dx * dt * 29 / scale));
          const bridge = weekend?.bridge();
          player.y = Math.max(bridge ? 34 : area === "home" ? 73 : 77,
            Math.min(bridge ? 38 : 94, player.y + dy * dt * 27 / scale));
          player.facing = dx ? dx < 0 ? "left" : "right" : dy < 0 ? "up" : "down";
          walking = x !== player.x || y !== player.y;
        }
        if (area === "street" && player.x >= 98 && dx > 0) {
          enter("yard", 3, player.y);
        } else if (area === "yard" && player.x <= 2 && dx < 0) {
          if (mode === "chalk") finish();
          else enter("street", 97, player.y);
        }
      }
      pose(boy, player.facing, walking ? now : undefined);
      position(boy, player.x, player.y);
      if (girl && area !== "home" && (mode === "broadcast" || mode === "song" || walkTogether || weekend?.movingTogether())) {
        const targetX = Math.max(1, Math.min(98, player.x + (player.facing === "left" ? 5 : -5)));
        const offsetX = targetX - companion.x;
        const offsetY = Math.min(95, player.y + 1) - companion.y;
        const moving = Math.hypot(offsetX, offsetY) > (walking ? .04 : .6);
        if (moving) {
          companion.facing = Math.abs(offsetX) > Math.abs(offsetY) ? offsetX < 0 ? "left" : "right"
            : offsetY < 0 ? "up" : "down";
        }
        companion.x += Math.sign(offsetX) * Math.min(Math.abs(offsetX), dt * 34);
        companion.y += offsetY * Math.min(1, dt * 12);
        pose(girl, companion.facing, moving ? now + 65 : undefined);
        position(girl, companion.x, companion.y);
      }
      updateHint();
    } else {
      pose(boy, player.facing);
      if (girl && area !== "home" && (mode === "broadcast" || mode === "song" || walkTogether || weekend?.movingTogether())) {
        pose(girl, companion.facing);
      }
    }
    requestAnimationFrame(frame);
  }

  $("date").textContent = scene.date;
  const weekend = mode === "weekend" ? createTownWeekend({
    read, merge, player, say, enter, addArt, render, startHops,
    setTrack: track => window.BGM?.play(track, { fade: 1.2 }),
    getDoors: () => ({ homeDoor, neighborDoor }),
    games: {
      pond: () => window.createPondGame ? window.createPondGame().play() : null,
      radio: () => window.createRadioGame ? window.createRadioGame().play() : null,
      chalk: options => window.createChalkGame ? window.createChalkGame(options).play() : null
    }
  }) : null;
  $("interact").onclick = interact;
  function input(code, repeat) {
    if (window.TownGameKit?.busy) return;
    if (!$("dialog").hidden) {
      if (!repeat && ["KeyE", "Space", "Enter"].includes(code)) advance?.();
    } else if (jumping >= 0) {
      if (!repeat) stepHop(code);
    } else if (code.startsWith("Arrow")) held.add(code);
    else if (!repeat && ["KeyE", "Enter"].includes(code)) interact();
  }
  document.addEventListener("keydown", event => {
    if (event.code === "Enter" && event.target instanceof HTMLButtonElement) return;
    const code = keys[event.code] || event.code;
    if (!code.startsWith("Arrow") && !["KeyE", "Enter", "Space", "Escape"].includes(code)) return;
    event.preventDefault();
    input(code, event.repeat);
  });
  document.addEventListener("keyup", event => held.delete(keys[event.code] || event.code));
  window.addEventListener("blur", () => held.clear());
  document.addEventListener("towngame:open", () => {
    held.clear();
    $("interact").hidden = true;
  });
  for (const button of $("pad").querySelectorAll("button")) {
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      input(button.dataset.key, false);
    };
    button.onlostpointercapture = () => held.delete(button.dataset.key);
  }
  if (mode === "broadcast") StorySave.setItem(pendingKey, "true");
  window.BGM?.play(scene.track, { fade: 1.2 });
  if (weekend) weekend.boot();
  else render();
  if (mode === "broadcast") say([
    ["旁白", OurStory.t("town.066")],
    ["朱里", OurStory.t("town.067")],
    ["和臣", OurStory.t("town.068")],
    ["朱里", OurStory.t("town.069")]
  ]);
  if (mode === "song") say([["旁白", OurStory.t("town.070")]]);
  if (boy) requestAnimationFrame(frame);
})();
