/**
 * 全流程入口的衔接检查。
 *
 * 检查容易断掉的入口和衔接：
 *   1. 根目录 index.html 是一个真正的开始页，能从第一幕一路播到最新；
 *   2. 「开始新故事」不碰主存档：默认保留存档，用临时的重玩记录从第一幕开始；
 *   3. 「继续上次」按本机进度指向校园日常 / 收尾 / 第四幕，收尾的「去还本子」能跳出 storyframe。
 *   4. 选章从该幕开头播放，跨页面沿用临时存档，回到主线时恢复原有进度。
 *
 * 各幕自己的玩法由 act5/tools/check.cjs、act5/narrative/tools/check.cjs 和
 * game/dust-corridor/tools/story-chain-check.mjs 检查；这里只验接缝。
 */
const { chromium } = require("../game/dust-corridor/node_modules/playwright-core");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = path.resolve(__dirname, "..");
const indexUrl = pathToFileURL(path.join(ROOT, "index.html")).href;
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const failures = [];
  const fail = (message) => failures.push(message);

  try {
    await page.goto(indexUrl);
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const title = await page.locator("h1").textContent();
    if (!title.includes("我们的故事")) fail(`开始页标题是 ${title}`);
    if (await page.locator("#resume").isVisible()) fail("没有进度时也显示了「继续上次」");
    if (!(await page.locator("#start").isVisible())) fail("开始页没有「开始新故事」");

    // 开始新故事：不碰主存档，用临时的重玩记录从第一幕开始
    await page.evaluate(() => {
      localStorage.setItem("our-story-act5-daily-v1", JSON.stringify({ errandCompleted: true }));
      localStorage.setItem("our-story-act3-broadcast-v1", JSON.stringify({ best: 3 }));
      // 第二、三幕新增的回响键也不能被顺手清掉
      localStorage.setItem("our-story-act2-board-eval-v1", JSON.stringify({ theme: "sports" }));
      localStorage.setItem("our-story-bridge-papers-v1", "1");
      localStorage.setItem("act3-difficulty-v1", "电台");
      localStorage.setItem("act3-result-v1", JSON.stringify({ relaysCaught: 1, relaysTotal: 5 }));
      localStorage.setItem("our-story-act6-v1", JSON.stringify({ event: 3 }));
      localStorage.setItem("our-story-act6-daily-v1", JSON.stringify({ relay: { done: true } }));
    });
    await page.reload();
    page.once("dialog", (dialog) => dialog.accept());
    await page.click("#start");
    await page.waitForURL(/prototype\.html/, { timeout: 10000 });
    const kept = await page.evaluate(() => ({
      daily: localStorage.getItem("our-story-act5-daily-v1"),
      act3: localStorage.getItem("our-story-act3-broadcast-v1"),
      boardEval: localStorage.getItem("our-story-act2-board-eval-v1"),
      papers: localStorage.getItem("our-story-bridge-papers-v1"),
      difficulty: localStorage.getItem("act3-difficulty-v1"),
      result: localStorage.getItem("act3-result-v1"),
      act6: localStorage.getItem("our-story-act6-v1"),
      act6Daily: localStorage.getItem("our-story-act6-daily-v1"),
      replayAct6: StorySave.getItem("our-story-act6-v1")
    }));
    if (kept.daily === null || kept.act3 === null) fail("开始新故事把主存档清掉了");
    if (kept.boardEval === null || kept.papers === null) fail("开始新故事把第二幕的回响存档清掉了");
    if (kept.difficulty === null || kept.result === null) fail("开始新故事把第三幕的难度/成绩清掉了");
    if (kept.act6 === null || kept.act6Daily === null) fail("开始新故事把第四幕的存档清掉了");
    if (kept.replayAct6 !== null) fail("重玩记录读到了主存档");

    // 只做了一点日常：继续上次应该回到校园日常
    await page.goto(indexUrl);
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("our-story-act5-daily-v1", JSON.stringify({ errandCompleted: true }));
    });
    await page.reload();
    if (await page.locator("#resume").evaluate((node) => node.hidden)) fail("有日常进度时没有「继续上次」");
    let resumeHref = await page.locator("#resume").getAttribute("href");
    if (resumeHref !== "act5/daily.html") fail(`日常进度指向 ${resumeHref}`);

    // 六个日常做完：继续上次应该进收尾
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem(
        "our-story-act5-daily-v1",
        JSON.stringify({
          errandCompleted: true, soloJurieCompleted: true, searchCompleted: true,
          soloYunoCompleted: true, wordGameCompleted: true, ballGameCompleted: true
        }));
    });
    await page.reload();
    resumeHref = await page.locator("#resume").getAttribute("href");
    if (resumeHref !== "act5/narrative/index.html?phase=after") fail(`六个日常之后指向 ${resumeHref}`);

    // 已经看过第三幕收尾：继续上次接「还本子的早上」，也就是第四幕开头
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("our-story-act5-narrative-v1", JSON.stringify({ disclosureHeard: true }));
    });
    await page.reload();
    resumeHref = await page.locator("#resume").getAttribute("href");
    if (resumeHref !== "act6/index.html") fail(`第三幕收尾之后指向 ${resumeHref}`);
    const resumeText = await page.locator("#resume").textContent();
    if (!resumeText.includes("还本子的早上")) fail(`第三幕收尾之后按钮是「${resumeText}」`);

    // 第四幕已经开过：继续上次直接回第四幕当前时间段
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("our-story-act6-v1", JSON.stringify({ event: 3 }));
    });
    await page.reload();
    resumeHref = await page.locator("#resume").getAttribute("href");
    if (resumeHref !== "act6/index.html") fail(`第四幕进行中指向 ${resumeHref}`);
    if (!(await page.locator("#resume").textContent()).includes("我所不知道的事")) {
      fail("第四幕进行中，按钮没有写第四幕的标题");
    }

    const chapters = page.getByRole("navigation", { name: "选择章节" });
    const targets = [
      ["第一幕", /prototype\.html$/],
      ["第二幕", /school-preview\.html$/],
      ["第三幕", /act5\/narrative\/index\.html$/],
      ["第四幕", /act6\/index\.html$/]
    ];
    if (await chapters.getByRole("link").count() !== targets.length) fail("选章入口数量不对");
    for (const [label, url] of targets) {
      await page.goto(indexUrl);
      await chapters.getByRole("link", { name: new RegExp(label) }).click();
      await page.waitForURL(url);
      if (await page.evaluate(() => StorySave.getItem("our-story-act6-v1")) !== null) {
        fail(`${label}选章入口读取了主存档`);
      }
      if (label === "第一幕") {
        await page.evaluate((src) => { document.getElementById("storyframe").src = src; }, "school-preview.html?start=1");
        const frame = page.frames().find((entry) => /school-preview\.html/.test(entry.url()));
        const school = frame || await page.waitForEvent("framenavigated", (entry) => /school-preview\.html/.test(entry.url()));
        await school.waitForFunction(() => !!window.StorySave);
        if (await school.evaluate(() => StorySave.getItem("our-story-act6-v1")) !== null) {
          fail("从第一幕进入学校时读取了主存档");
        }
      }
      if (label === "第三幕" && (await page.evaluate(() => window.__narrative.save.disclosureHeard))) {
        fail("第三幕选章跳过了收尾前的剧情");
      }
    }
    if (await page.evaluate(() => window.__act6.state.event) !== 0) fail("第四幕选章没有从开头进入");
    await page.evaluate(() => window.__act6.startAt(1));
    await page.waitForFunction(() => window.__act6?.state.event === 1);
    await page.goto(pathToFileURL(path.join(ROOT, "act5/daily.html")).href);
    const replayProgress = await page.evaluate(() => ({
      replay: JSON.parse(StorySave.getItem("our-story-act6-v1"))?.event,
      main: JSON.parse(localStorage.getItem("our-story-act6-v1"))?.event
    }));
    if (replayProgress.replay !== 1 || replayProgress.main !== 3) fail("跨页后选章和主存档没有保持独立");
    await page.goto(indexUrl);
    await page.click("#resume");
    await page.waitForFunction(() => !!window.__act6);
    if (await page.evaluate(() => window.__act6.state.event) !== 3) fail("退出选章后没有恢复第四幕原进度");

    // 接缝的静态检查
    const narrative = read("act5/narrative/story.js");
    if (!narrative.includes('"../../act6/index.html", OurStory.t("s03.091")')) {
      fail("第三幕收尾没有接到第四幕");
    }
    if (!narrative.includes("{ top: true }")) fail("收尾的第四幕入口没有指定跳出 storyframe");
    if (!fs.existsSync(path.join(ROOT, "act6/index.html"))) fail("第四幕入口 act6/index.html 不存在");
    if (!read("act4/after-broadcast/index.html").includes("../../town/index.html?scene=broadcast")
      || !read("town/town.js").includes("../act5/narrative/index.html")) {
      fail("第四幕没有接入第三幕剧情");
    }
    if (!read("act5/daily.html").includes("narrative/index.html?phase=after")) {
      fail("校园日常没有接入收尾");
    }
    // 新故事入口不得直接清档；清档只留在设置里。
    if (read("index.html").includes("GameSaveData.clear()")) fail("目录页的新故事入口仍然直接清档");
    if (read("desktop/launcher.html").includes("GameSaveData.clear()")) fail("桌面开始主页仍然直接清档");
    if (errors.length) fail(...errors);
  } finally {
    await browser.close();
  }

  if (failures.length) {
    console.error("FAILED:");
    for (const message of failures) console.error(" -", message);
    process.exitCode = 1;
    return;
  }
  console.log(JSON.stringify({ ok: true }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
