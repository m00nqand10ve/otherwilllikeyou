const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { chromium } = require("../game/dust-corridor/node_modules/playwright-core");
const url = file => pathToFileURL(path.resolve(__dirname, "..", file)).href;

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => {
      if (request.failure()?.errorText === "net::ERR_FILE_NOT_FOUND") errors.push(request.url());
    });
    const press = key => page.keyboard.press(key);
    const click = name => page.getByRole("button", { name }).click();
    const town = mode => page.goto(url("town/index.html") + "?scene=" + mode);
    const store = (key, value) => page.evaluate(([key, value]) => {
      localStorage.setItem(key, JSON.stringify(value));
    }, [key, value]);
    const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    async function walk(direction, x) {
      await page.keyboard.down(direction);
      try {
        await page.waitForFunction(({ direction, x }) => {
          const position = parseFloat(document.querySelector("#actors .actor:last-child").style.left);
          return direction === "ArrowRight" ? position >= x : position <= x;
        }, { direction, x });
      } finally {
        await page.keyboard.up(direction);
      }
    }
    async function dialogue(count) {
      for (let index = 0; index < count; index++) await click("继续 · E");
    }
    async function checkWalkFrames(sheet) {
      await page.keyboard.down("ArrowRight");
      try {
        await page.waitForFunction(expected => {
          const actors = [...document.querySelectorAll("#actors .character")];
          return actors.length === 2 && actors.every(actor =>
            actor.style.backgroundImage.includes(expected)
              && actor.getBoundingClientRect().width > 0
              && Number(actor.dataset.frame) >= 13 && Number(actor.dataset.frame) <= 16);
        }, sheet);
        const frames = await page.locator("#actors .character").evaluateAll(actors =>
          actors.map(actor => actor.dataset.frame));
        await page.waitForFunction(previous => {
          const actors = [...document.querySelectorAll("#actors .character")];
          return actors.every((actor, index) =>
            Number(actor.dataset.frame) >= 13 && Number(actor.dataset.frame) <= 16
              && actor.dataset.frame !== previous[index]);
        }, frames);
      } finally {
        await page.keyboard.up("ArrowRight");
      }
    }
    async function home(stairLines, doorLines) {
      await walk("ArrowRight", 81);
      await click(/上楼/);
      await dialogue(stairLines);
      await walk("ArrowLeft", 70);
      await click(/302/);
      await dialogue(doorLines);
      await walk("ArrowLeft", 27);
      await click(/301/);
      await dialogue(1);
    }

    const pending = "our-story-town-home-v1";
    const daily = "our-story-act5-daily-v1";
    const fourth = "our-story-act6-v1";
    await page.goto(url("act4/after-broadcast/index.html"));
    assert.match(await page.getByText("一起走回家").getAttribute("href"), /town.*broadcast/);
    await town("broadcast");
    await dialogue(4);
    await checkWalkFrames("_sheet_v2.png");
    await walk("ArrowRight", 32);
    await click(/小卖部门口/);
    await dialogue(2);
    await click("楼下那片空地");
    await dialogue(2);
    await home(7, 4);
    await page.waitForURL(/act5\/narrative/);
    assert.equal(await read(pending), null);

    await store(daily, { searchCompleted: true, townPending: "salt" });
    await page.goto(url("act5/daily.html"));
    await page.waitForURL(/scene=salt/);
    await walk("ArrowLeft", 33);
    await click(/买盐/);
    await dialogue(3);
    await click("一起上楼");
    await walk("ArrowRight", 81);
    await click(/上楼/);
    await walk("ArrowLeft", 70);
    await click(/302/);
    await dialogue(3);
    await walk("ArrowLeft", 27);
    await click(/301/);
    await dialogue(1);
    await page.waitForURL(/act5\/daily/);
    assert.equal((await read(daily)).townSaltDone, true);
    assert.equal((await read(daily)).townPending, null);

    await town("chalk");
    await walk("ArrowRight", 49);
    await click(/粉笔格/);
    await dialogue(2);
    await click("跳一轮");
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowUp"]) await press(key);
    await dialogue(2);
    await walk("ArrowLeft", 13);
    await click(/回家/);
    await page.waitForURL(/act5\/daily/);
    assert.equal((await read(daily)).townChalkDone, true);

    await store(fourth, { event: 10, radioEpilogueCompleted: true });
    await page.goto(url("index.html"));
    await page.getByRole("link", { name: /点歌后回家/ }).click();
    await page.waitForURL(/scene=song/);
    await dialogue(1);
    await home(1, 4);
    await page.waitForURL(/act6\/index/);
    assert.equal((await read(fourth)).event, 11);
    assert.equal((await read(fourth)).chapter04Completed, true);

    const weekend = "our-story-act2-weekend-v1";
    const school = "our-story-act2-corridor-flow-v2";
    await store(school, { state: "hallway" });
    await page.goto(url("school-preview.html"));
    await page.locator(".dialog").waitFor();
    const saturday = page.getByText("周六 · 回到楼道", { exact: true });
    for (let index = 0; index < 18 && !(await saturday.isVisible()); index++) await press("KeyE");
    await saturday.waitFor();
    await press("KeyE");
    await page.waitForURL(/scene=weekend/);
    await click(/开门/);
    await dialogue(3);
    await checkWalkFrames("_motion.png");
    await walk("ArrowLeft", 33);
    await click(/小卖部看看/);
    await dialogue(1);
    await click("转一下旋钮");
    await page.locator(".mg-root").waitFor();
    await press("Escape");
    await dialogue(6);
    await click("坐台阶上吃完");
    await dialogue(1);
    await page.keyboard.down("ArrowRight");
    try { await page.getByRole("button", { name: /过去看看/ }).waitFor(); }
    finally { await page.keyboard.up("ArrowRight"); }
    await click(/过去看看/);
    await dialogue(6);
    await click("把最后一格往回挪");
    await page.locator(".mg-root").waitFor();
    await press("Escape");
    await page.getByText("先留着吧，我下次再试试这格。", { exact: true }).waitFor();
    await dialogue(5);
    await walk("ArrowLeft", 12);
    await click(/上楼吃饭/);
    await dialogue(1);
    assert.equal((await read(weekend)).phase, "lunch");
    await page.reload();
    await walk("ArrowRight", 68);
    await click(/敲 302/);
    await dialogue(4);
    await walk("ArrowLeft", 14);
    await click(/镇口看看/);
    await dialogue(2);
    await click("先走上桥");
    await dialogue(1);
    await click(/沿石阶/);
    await dialogue(1);
    await walk("ArrowRight", 53);
    await click(/到水边坐坐/);
    await click("试试打水漂");
    await page.locator(".mg-root").waitFor();
    await press("Escape");
    await page.getByText("那先坐一会儿吧。这块石头我搁这儿。", { exact: true }).waitFor();
    await dialogue(5);
    assert.equal((await read(weekend)).phase, "return");
    await walk("ArrowLeft", 15);
    await click(/抄近路/);
    await walk("ArrowLeft", 12);
    await click(/一起上楼/);
    await dialogue(2);
    await walk("ArrowLeft", 68);
    await click(/到门口道别/);
    await dialogue(2);
    await walk("ArrowLeft", 27);
    await click(/打开 301/);
    await dialogue(1);
    await page.waitForURL(/school-preview\.html/);
    await page.waitForFunction(() => typeof state !== "undefined" && state === "corridorHub");
    assert.equal((await read(weekend)).phase, "done");
    assert.deepEqual(errors, []);
    console.log("Town routes passed");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
