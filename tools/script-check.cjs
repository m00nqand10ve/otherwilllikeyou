/**
 * 统一剧本校验：结构、缺失 ID、模板参数、代码引用、覆盖与排除。
 * 用法：在项目根目录执行  node tools/script-check.cjs
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const data = require(path.join(ROOT, "script/our-story.script.js"));
const fails = [];
const warns = [];
const fail = (m) => fails.push(m);
const warn = (m) => warns.push(m);

if (!data || data.version !== 1) fail("剧本缺少 version: 1");
if (!data.lines || typeof data.lines !== "object") fail("缺少 lines");
if (!data.banks || typeof data.banks !== "object") fail("缺少 banks");

const lineIds = new Set(Object.keys(data.lines || {}));
const bankIds = new Set(Object.keys(data.banks || {}));
for (const [id, entry] of Object.entries(data.lines || {})) {
  if (!entry || typeof entry.text !== "string") fail(`lines.${id} 缺少 text`);
  const need = [...String(entry.text).matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]);
  entry._params = need;
}

const NARRATIVE = [
  "prototype.html","school-preview.html","index.html",
  "act2/lines.js","act2/scene2.js","act2/blackboard.html",
  "act2/broadcast-bridge/bridge.js","act2/broadcast-bridge/index.html",
  "act3/script.js","act3/broadcast.html","act3/scene3.js","act3/rhythm.js",
  "act4/after-broadcast/scene.js","act4/after-broadcast/index.html",
  "act5/narrative/story.js","act5/narrative/index.html","act5/narrative/emotion.js",
  "act5/shell.js","act5/solo.js","act5/errand.js","act5/ball.js",
  "act5/wordgame.js","act5/search.js","act5/daily.html","act5/explore.js","act5/trio.js","act5/core.js",
  "act6/story.js","act6/events.js","act6/minigames.js","act6/index.html",
  "act6/games/classnotes.js","act6/games/crowdrun.js","act6/games/inquiry.js",
  "act6/games/paperplane.js","act6/games/passnote.js","act6/games/photo.js",
  "act6/games/relay.js","act6/games/roster.js","act6/games/shuttlecock.js","act6/games/umbrella.js",
  "town/town.js","town/weekend.js","town/chalk-game.js","town/pond-game.js","town/radio-game.js","town/game-kit.js","town/index.html",
  "game/dust-corridor/src/story/StoryScript.js",
  "game/dust-corridor/src/story/PromptCoach.js",
  "game/dust-corridor/src/control/SisterAI.js",
  "game/dust-corridor/src/ui/Outro.js",
  "game/dust-corridor/index.html","game/dust-corridor/dist/index.html",
];

const usedLines = new Set();
const usedBanks = new Set();
const idRe = /OurStory\.(t|who|line)\(\s*["']([^"']+)["']/g;
const bankRe = /OurStory\.bank\(\s*["']([^"']+)["']/g;
const missingLoader = [];
for (const rel of NARRATIVE) {
  const fp = path.join(ROOT, rel);
  if (!fs.existsSync(fp)) { fail("缺失文件 " + rel); continue; }
  const src = fs.readFileSync(fp, "utf8");
  if (/\.html$/i.test(rel) && /<script/i.test(src)) {
    if (!src.includes("our-story.script.js") || !src.includes("script-loader.js")) {
      missingLoader.push(rel);
    }
  }
  let m;
  while ((m = idRe.exec(src))) {
    usedLines.add(m[2]);
    if (!lineIds.has(m[2])) fail(`${rel} 引用了不存在的台词 ID ${m[2]}`);
  }
  while ((m = bankRe.exec(src))) {
    usedBanks.add(m[1]);
    if (!bankIds.has(m[1])) fail(`${rel} 引用了不存在的台词库 ${m[1]}`);
  }
}
if (missingLoader.length) fail("入口未引入剧本文件: " + missingLoader.join(", "));

let unused = 0;
for (const id of lineIds) if (!usedLines.has(id)) { unused++; }
for (const id of bankIds) if (!usedBanks.has(id)) warn("未引用的 bank: " + id);

const dinner = [...lineIds].filter((id) => data.lines[id].text === "你妈叫你了，手机给我吧。");
if (!dinner.length) fail("未找到已确认修订句「你妈叫你了，手机给我吧。」");
const quiet = [...lineIds].filter((id) => data.lines[id].text.includes("小声点，我妈在隔壁"));
if (!quiet.length) fail("未找到应保持原文的「小声点，我妈在隔壁。」");

const playable = NARRATIVE.filter((r) => !r.includes("/dist/"));
let stale = [];
for (const rel of playable) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (src.includes("我妈叫你了，手机给我吧。")) stale.push(rel);
}
if (stale.length) fail("可播源码仍含旧句「我妈叫你了」: " + stale.join(", "));

if (dinner.length && data.lines[dinner[0]].speaker !== "朱里") {
  fail("s01-04 还手机句的 speaker 应为「朱里」，实际是「" + data.lines[dinner[0]].speaker + "」（id " + dinner[0] + "）");
}

// 运行时署名必须与剧本 speaker 字段一致，避免拆开的署名 ID 把人物写错却仍通过统计。
const SPEAKERS = new Set(["朱里","旁白","由乃","和臣","我","朋友甲","小满","社长","朋友乙","她","阿宁","同桌","楼上","老师","小学生","妈妈","和臣·心声","修车爷爷","店主阿姨","朱里："]);
const EXCLUDE_LIT = new Set(["stamp","steve","neo","starlord"]);
const speakerMap = new Map();
const addSpk = (id, who, rel) => {
  if (!id || !who || !data.lines[id]) return;
  const arr = speakerMap.get(id) || [];
  arr.push({ who, rel });
  speakerMap.set(id, arr);
};
const propRe = /(?:speaker|who)\s*:\s*OurStory\.t\(\s*["']([^"']+)["']\s*\)\s*,\s*((?:[A-Za-z0-9_]+\s*:\s*[^,]+,\s*)*)text\s*:\s*([^,}\n]+)/g;
const litRe = /\[\s*["']([^"']+)["']\s*,\s*OurStory\.t\(\s*["']([^"']+)["']/g;
const tupRe = /\[\s*OurStory\.t\(\s*["']([^"']+)["']\s*\)\s*,\s*OurStory\.t\(\s*["']([^"']+)["']/g;
for (const rel of NARRATIVE) {
  const fp = path.join(ROOT, rel);
  if (!fs.existsSync(fp) || /\/dist\//.test(rel.replace(/\\/g, "/"))) continue;
  const src = fs.readFileSync(fp, "utf8");
  let m;
  const reP = new RegExp(propRe.source, "g");
  while ((m = reP.exec(src))) {
    const name = (data.lines[m[1]] || {}).text;
    if (!name) continue;
    const expr = m[3];
    const tRe = /OurStory\.t\(\s*["']([^"']+)["']/g;
    let t;
    while ((t = tRe.exec(expr))) if (t[1] !== m[1]) addSpk(t[1], name, rel);
  }
  const reL = new RegExp(litRe.source, "g");
  while ((m = reL.exec(src))) {
    if (EXCLUDE_LIT.has(m[1]) || !SPEAKERS.has(m[1])) continue;
    addSpk(m[2], m[1], rel);
  }
  const reT = new RegExp(tupRe.source, "g");
  while ((m = reT.exec(src))) {
    const name = (data.lines[m[1]] || {}).text;
    if (!SPEAKERS.has(name)) continue;
    addSpk(m[2], name, rel);
  }
}
// StoryScript/PromptCoach 已改为 OurStory.who(同一句 ID)
const whoTextRe = /OurStory\.who\(\s*["']([^"']+)["']\s*\)[\s\S]{0,200}?OurStory\.t\(\s*["']([^"']+)["']\s*\)/g;
for (const rel of ["game/dust-corridor/src/story/StoryScript.js", "game/dust-corridor/src/story/PromptCoach.js"]) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  let m;
  const re = new RegExp(whoTextRe.source, "g");
  while ((m = re.exec(src))) {
    if (m[1] !== m[2]) fail(rel + " OurStory.who(\"" + m[1] + "\") 与 text ID " + m[2] + " 不一致");
  }
}
let speakerFails = 0;
for (const [id, recs] of speakerMap) {
  const uniq = [...new Set(recs.map((r) => r.who))];
  if (uniq.length > 1) {
    fail("台词 " + id + " 的运行时署名冲突: " + uniq.join(" / "));
    speakerFails++;
    continue;
  }
  const expected = uniq[0];
  const actual = data.lines[id].speaker || "";
  if (actual !== expected) {
    fail("台词 " + id + " 的 speaker 为「" + actual + "」，运行时/源码为「" + expected + "」");
    speakerFails++;
  }
}


console.log(JSON.stringify({
  ok: fails.length === 0,
  lines: lineIds.size,
  banks: bankIds.size,
  referencedLines: usedLines.size,
  referencedBanks: usedBanks.size,
  unusedLines: unused,
  dinnerIds: dinner,
  quietIds: quiet,
  failures: fails,
  warnings: warns,
}, null, 2));
if (fails.length) process.exit(1);