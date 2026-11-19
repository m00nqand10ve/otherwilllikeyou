"use strict";

window.createTownWeekend = function ({ read, merge, player, say, enter, addArt, render, setTrack, startHops, getDoors, games }) {
  const key = "our-story-act2-weekend-v1";
  const saved = read(key);
  const valid = ["lunch", "return", "done"];
  let phase = valid.includes(saved.phase) ? saved.phase : "morning";
  let together = ["return", "done"].includes(phase);
  let shopSeen = Boolean(saved.shopSeen), yardSeen = false, routeSeen = false;
  let gridFixed = saved.gridFixed === true;
  let radioLocked = saved.radioLocked === true;
  let chalkLayout = Array.isArray(saved.chalkLayout) ? saved.chalkLayout : null;
  let onBridge = false, saidGoodnight = false;
  const times = { morning: OurStory.t("s02-t0.001"), lunch: OurStory.t("s02-t0.002"), afternoon: OurStory.t("s02-t0.003"), return: OurStory.t("s02-t0.004"), done: OurStory.t("s02-t0.005") };
  const arts = name => "town/weekend_" + name + ".png";
  const nearby = (target, distance = 9) => Math.abs(player.x - target) < distance;
  const cue = (note, label, action) => [note, label, action];
  const save = value => merge(key, { phase: value, shopSeen, radioLocked, chalkLayout, gridFixed });
  const backToSchool = () => { location.href = "../school-preview.html?from=weekend"; };
  async function openGame(name, options) {
    const factory = games && games[name];
    if (!factory) return null;
    try { return await factory(options); }
    catch (error) {
      console.warn(OurStory.t("s02-t0.006") + name, error);
      return null;
    }
  }

  function updatePhase(next) {
    phase = next;
    document.getElementById("date").textContent = OurStory.t("s02-t0.007") + times[next];
    setTrack(next === "return" ? "dusk" : next === "morning" ? "morning" : "afternoon");
  }
  async function open301() {
    getDoors().homeDoor.classList.add("open");
    await say([
      ["朱里", OurStory.t("s02-t0.117")],
      ["和臣", OurStory.t("s02-t0.008")],
      ["朱里", OurStory.t("s02-t0.009")]
    ]);
    together = true;
    enter("street", 81, 83);
  }
  async function shop() {
    const tune = await say([
      [OurStory.t("s02-t0.010"), OurStory.t("s02-t0.011")],
      ["朱里", OurStory.t("s02-t0.012")]
    ], [[OurStory.t("s02-t0.013"), true], [OurStory.t("s02-t0.014"), false]]);
    if (tune) {
      const result = await openGame("radio");
      radioLocked = Boolean(result && result.reason === "locked");
      await say([
        [OurStory.t("s02-t0.015"), radioLocked ? OurStory.t("s02-t0.016") : OurStory.t("s02-t0.017")],
        ["朱里", radioLocked ? OurStory.t("s02-t0.018") : OurStory.t("s02-t0.019")]
      ]);
    }
    const ice = addArt(arts("ice"), 37, 79, "prop");
    await say([
      ["朱里", OurStory.t("s02-t0.020")],
      ["和臣", OurStory.t("s02-t0.021")],
      [OurStory.t("s02-t0.022"), OurStory.t("s02-t0.023")],
      ["朱里", OurStory.t("s02-t0.024")]
    ]);
    const sit = await say([["和臣", OurStory.t("s02-t0.025")]],
      [[OurStory.t("s02-t0.026"), true], [OurStory.t("s02-t0.027"), false]]);
    await say([["朱里", sit ? OurStory.t("s02-t0.028") : OurStory.t("s02-t0.029")]]);
    ice.remove();
    shopSeen = true;
  }
  async function yard() {
    const startWithHop = await say([
      ["小满", OurStory.t("s02-t0.030")],
      ["朱里", OurStory.t("s02-t0.031")],
      [OurStory.t("s02-t0.032"), OurStory.t("s02-t0.033")],
      ["阿宁", OurStory.t("s02-t0.034")],
      [OurStory.t("s02-t0.035"), OurStory.t("s02-t0.036")],
      ["阿宁", OurStory.t("s02-t0.037")],
      ["朱里", OurStory.t("s02-t0.038")]
    ], [[OurStory.t("s02-t0.039"), true], [OurStory.t("s02-t0.040"), false]]);
    const result = await openGame("chalk", { layout: chalkLayout, mode: "edit", startWithHop });
    if (result && Array.isArray(result.layout)) chalkLayout = result.layout;
    await finishYard(result);
  }
  async function finishYard(result) {
    yardSeen = true;
    const response = result?.hasJumped ? "s02-t0.041" : result?.changed ? "s02-t0.042" : "s02-t0.yard.unchanged";
    await say([
      ["小满", OurStory.t(response)],
      ["小满", OurStory.t("s02-t0.043")],
      ["楼上", OurStory.t("s02-t0.044")],
      ["小满", OurStory.t("s02-t0.045")],
      ["朱里", OurStory.t("s02-t0.046")]
    ]);
  }
  async function lunch() {
    save("lunch");
    together = false;
    updatePhase("lunch");
    enter("home", 27, 83);
    await say([["旁白", OurStory.t("s02-t0.047")]]);
  }
  async function knock() {
    getDoors().neighborDoor.classList.add("open");
    await say([
      ["旁白", OurStory.t("s02-t0.118")],
      ["朱里", OurStory.t("s02-t0.048")],
      ["旁白", OurStory.t("s02-t0.049")],
      ["朱里", shopSeen ? OurStory.t("s02-t0.050") : OurStory.t("s02-t0.051")]
    ]);
    together = true;
    updatePhase("afternoon");
    enter("street", 80, 83);
  }
  async function junction() {
    const bridge = await say([
      ["旁白", OurStory.t("s02-t0.052")],
      ["阿宁", OurStory.t("s02-t0.053")],
      ["朱里", OurStory.t("s02-t0.054")]
    ], [[OurStory.t("s02-t0.055"), true], [OurStory.t("s02-t0.056"), false]]);
    onBridge = bridge;
    routeSeen = true;
    enter("river", bridge ? 28 : 12, bridge ? 36 : 89);
    await say([["旁白", bridge ? OurStory.t("s02-t0.057") : OurStory.t("s02-t0.058")]]);
  }
  async function leaveBridge() {
    onBridge = false;
    enter("river", 24, 83);
    await say([["朱里", OurStory.t("s02-t0.059")]]);
  }
  async function playRiver() {
    const play = await say([
      ["朱里", OurStory.t("s02-t0.060")]
    ], [[OurStory.t("s02-t0.061"), true], [OurStory.t("s02-t0.062"), false]]);
    if (play) {
      const result = await openGame("pond");
      const best = result && Number.isFinite(result.best) ? result.best : 0;
      const threw = result && result.throws ? result.throws : 0;
      if (!threw) await say([["朱里", OurStory.t("s02-t0.pond.no-throw")]]);
      else if (best >= 3) await say([["朱里", OurStory.t("s02-t0.063") + best + OurStory.t("s02-t0.064")]]);
      else if (best === 0) await say([["朱里", OurStory.t("s02-t0.065")]]);
      else await say([["朱里", OurStory.t("s02-t0.066") + best + OurStory.t("s02-t0.067")]]);
    }
    await say([
      ["朱里", OurStory.t("s02-t0.068")],
      ["和臣", OurStory.t("s02-t0.069")],
      ["朱里", OurStory.t("s02-t0.070")],
      ["旁白", OurStory.t("s02-t0.071")]
    ]);
    save("return");
    updatePhase("return");
    render();
  }
  async function repairGrid() {
    await say([["小满", OurStory.t("s02-t0.072")]]);
    const result = await openGame("chalk", { layout: chalkLayout, mode: "repair" });
    if (result && Array.isArray(result.layout)) chalkLayout = result.layout;
    if (result && result.reason === "fixed") {
      gridFixed = true;
      save("return");
      await say([
        ["小满", OurStory.t("s02-t0.073")],
        ["朱里", OurStory.t("s02-t0.074")],
        [OurStory.t("s02-t0.075"), OurStory.t("s02-t0.076")],
        ["和臣", OurStory.t("s02-t0.077")]
      ]);
    } else {
      await say([
        ["朱里", OurStory.t("s02-t0.078")],
        ["小满", OurStory.t("s02-t0.079")]
      ]);
    }
  }
  async function endDay() {
    enter("home", 88, 83);
    await say([
      ["朱里", OurStory.t("s02-t0.080")],
      ["旁白", radioLocked ? OurStory.t("s02-t0.081") : OurStory.t("s02-t0.082")]
    ]);
  }
  async function goodnight() {
    getDoors().neighborDoor.classList.add("open");
    await say([
      ["朱里", OurStory.t("s02-t0.119")],
      ["和臣", OurStory.t("s02-t0.083")]
    ]);
    saidGoodnight = true;
    render();
    getDoors().neighborDoor.classList.add("open");
  }
  async function finishDay() {
    getDoors().homeDoor.classList.add("open");
    await say([
      ["旁白", OurStory.t("s02-t0.120")]
    ]);
    save("done");
    backToSchool();
  }
  function hint(area) {
    if (area === "home") {
      if (phase === "morning") return cue(OurStory.t("s02-t0.084"), "开门", open301);
      if (phase === "lunch") return cue(OurStory.t("s02-t0.085"), nearby(68) ? OurStory.t("s02-t0.086") : "", knock);
      if (saidGoodnight) return cue(OurStory.t("s02-t0.087"), nearby(27) ? OurStory.t("s02-t0.088") : "", finishDay);
      return cue(OurStory.t("s02-t0.089"), nearby(68) ? OurStory.t("s02-t0.090") : "", goodnight);
    }
    if (area === "street") {
      if (phase === "morning" && !shopSeen && nearby(33, 11)) return cue(OurStory.t("s02-t0.091"), OurStory.t("s02-t0.092"), shop);
      if (phase === "morning" && yardSeen && nearby(82)) return cue(OurStory.t("s02-t0.093"), OurStory.t("s02-t0.094"), lunch);
      if (phase === "afternoon" && nearby(14, 10) && !routeSeen) return cue(OurStory.t("s02-t0.095"), OurStory.t("s02-t0.096"), junction);
      if (phase === "return" && nearby(82)) return cue(OurStory.t("s02-t0.097"), OurStory.t("s02-t0.098"), endDay);
      return cue(phase === "morning" ? OurStory.t("s02-t0.099") : phase === "afternoon" ? OurStory.t("s02-t0.100") : OurStory.t("s02-t0.101"));
    }
    if (area === "yard") {
      if (phase === "morning" && !yardSeen && nearby(50, 15)) return cue(OurStory.t("s02-t0.102"), OurStory.t("s02-t0.103"), yard);
      if (phase === "morning" && yardSeen && nearby(10)) return cue(OurStory.t("s02-t0.104"), OurStory.t("s02-t0.105"), lunch);
      if (phase === "return" && !gridFixed && nearby(50, 14)) return cue(OurStory.t("s02-t0.106"), OurStory.t("s02-t0.107"), repairGrid);
      if (phase === "return" && nearby(10)) return cue(OurStory.t("s02-t0.108"), OurStory.t("s02-t0.109"), endDay);
      return cue(OurStory.t("s02-t0.110"));
    }
    if (onBridge) return cue(OurStory.t("s02-t0.111"), nearby(30, 8) ? OurStory.t("s02-t0.112") : "", leaveBridge);
    if (phase === "afternoon") return cue(OurStory.t("s02-t0.113"), nearby(53, 15) ? OurStory.t("s02-t0.114") : "", playRiver);
    return cue(OurStory.t("s02-t0.115"), nearby(15, 12) ? OurStory.t("s02-t0.116") : "", () => enter("yard", 28, 83));
  }
  function cast(area) {
    if (area === "street" && phase === "morning") {
      addArt("town/shopkeeper_idle_right.png", 42, 74);
      addArt(arts("radio"), 40, 70, "prop");
    }
    if (area === "street" && phase === "afternoon" && !routeSeen) addArt(arts("ride"), 16, 79, "bike");
    if (area === "yard" && ["morning", "return"].includes(phase)) {
      addArt("town/repairman_idle_left.png", 71, 76);
      addArt("town/child_idle_left.png", 58, 83);
      addArt("town/prop_chalk.png", 57, 86, "prop");
      if (phase === "morning" && !yardSeen) addArt(arts("push"), 81, 76, "bike");
    }
    if (area === "river" && phase === "return") addArt(arts("ride"), 74, 36, "bike passing");
    if (area === "home" && phase === "morning") return [32, 83];
    if (area === "home" && phase === "return" && !saidGoodnight) return [72, 82];
    return together && area !== "home" ? [player.x - 5, player.y] : null;
  }
  function boot() {
    if (phase === "done") return backToSchool();
    updatePhase(phase);
    if (phase === "return") enter("river", 49, 89);
    else enter("home", 27, 83);
  }
  return { boot, hint, cast, bridge: () => onBridge, movingTogether: () => together, evening: () => phase === "return" };
};
