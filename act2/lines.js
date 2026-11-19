/* 第二幕 · 黑板报 — 她的台词
 *
 * 全部是占位稿，可以按真实记忆逐条替换。按事件取，不重复同一句。
 *
 * 两种台词分工不同：
 *   LINES  跟着事件走——她补完边框、填完色、玩家擦掉东西，一句对应一件事。
 *   CHAT   画板期间一直滚的字幕。**大部分是日常闲聊**（游戏、追的节目、食堂、
 *          作业、周末），只有少数几句和这块板有关——两个人一块干活的时候，
 *          本来也不会一直聊手上的活。
 */
(function (global) {
  "use strict";

  const LINES = OurStory.bank("s02-03.lines.LINES");

  /* 画板期间的字幕对话。
   *
   * 一段是一轮来回（2–4 句），轮着放：她一句、你一句，才像两个人在干活，
   * 而不是一个人在旁边念台词。放完一段接下一段，一直有话说——
   * 但每段都是短句，不挡手，玩家不看也能画。
   *
   * 内容以**日常**为主：抽卡、开黑、追的节目、食堂、八百米、周末、短视频、
   * 便利店。和这块板有关的只有最后五段（粉笔灰、评奖、以前三届、梦到板、
   * 以后谁记得）——干活的时候聊的本来就是这些零碎事，不是一直在讨论笔触。
   */
  const CHAT = OurStory.bank("s02-03.lines.CHAT");

  /* ---------------------------------------------------------------- 主题（§1.1）
   *
   * 主题是一份数据，不是一个 if：底稿构图（ghost）、图案推荐组（patterns）、
   * 主色调（colorIndex）、她的闲聊话题包（chat）、完成台词（done）。
   * `board.js` 按 ghost 画主图底稿、按 patterns 排图案面板与她的添图案偏好、
   * 按 colorIndex 给一支起始粉笔；`scene2.js` 负责让玩家选、把主题写进存档。
   *
   * 旧存档没有 theme 字段时一律走 reading（读书周）——这一版之前的板子
   * 默认就是现在这套「人像 + 三色」的稿，兜底等于保持旧玩家看到的画面不变。
   */
  const THEMES = OurStory.bank("s02-03.lines.THEMES");
  const THEME_ORDER = OurStory.bank("s02-03.lines.THEME_ORDER");
  const THEME_FALLBACK = OurStory.bank("s02-03.lines.THEME_FALLBACK");

  function themeOf(id) {
    return THEMES[id] || THEMES[THEME_FALLBACK];
  }

  /* ---------------------------------------------------------------- 结算评价（§1.5）
   *
   * 完成时她评价的是**这幅画本身**，不是「你们真棒」：每条模板都带一个
   * `when(stats)`，只有板上真的长成那样才会被选中，台词里带实测指标。
   * `board.stats()` 给出 colorCount / fillRatio / patternCount / balance 四项，
   * 外加 left/right 原始像素数（调试与自检用）。
   *
   * 四组（配色 / 填充 / 对称 / 装饰）必定各命中一条，所以候选永远 ≥ 4 条，
   * 从中挑 3 条说。挑法用种子伪随机，同一块板同一主题结果可复现（§0.5）。
   */
  // 剧本里只留 id：评价句带实测数字，模板和判定都跟着 stats 走，留在这里。
  // 按 id 把两样接回剧本给的顺序——顺序和 id 仍以剧本为准，同一块板的
  // 评价句因此和改造前完全一致（§1.5 / §0.5）。
  const EVAL_RULES = {
    "color-many": {
      when: (s) => s.colorCount >= 3,
      text: (s) => `用了${s.colorCount}种粉笔色，比我一个人画的时候热闹。`
    },
    "color-two": {
      when: (s) => s.colorCount === 2,
      text: () => "两支粉笔就够用了，颜色反而干净。"
    },
    "color-one": {
      when: (s) => s.colorCount <= 1,
      text: () => "只用了一种颜色，倒像课前打的那张稿。"
    },
    "fill-high": {
      when: (s) => s.fillRatio >= 0.16,
      text: (s) => `中间那块填得很满（${Math.round(s.fillRatio * 100)}%），站远看很扎实。`
    },
    "fill-low": {
      when: (s) => s.fillRatio < 0.16,
      text: (s) => `中间留白不少（${Math.round(s.fillRatio * 100)}%），反而透气。`
    },
    "balance-even": {
      when: (s) => s.balance <= 0.2,
      text: () => "左右差不多重，看着很稳。"
    },
    "balance-right-heavy": {
      when: (s) => s.balance > 0.2 && s.left < s.right,
      text: () => "右边比左边密，重心偏了一点，倒也不难看。"
    },
    "balance-left-heavy": {
      when: (s) => s.balance > 0.2 && s.left >= s.right,
      text: () => "左边压得重，右边留白，像故意留的。"
    },
    "pattern-many": {
      when: (s) => s.patternCount >= 4,
      text: (s) => `装饰摆了${s.patternCount}个，边角都热闹起来了。`
    },
    "pattern-few": {
      when: (s) => s.patternCount < 4,
      text: (s) => (s.patternCount ? `只放了${s.patternCount}个图案，眼睛能歇一歇。` : "一个图案都没放，干净得像张草稿。")
    }
  };
  const DONE_EVAL = OurStory.bank("s02-03.lines.DONE_EVAL").map((entry) => ({
    id: entry.id,
    when: (EVAL_RULES[entry.id] || {}).when || (() => false),
    text: (EVAL_RULES[entry.id] || {}).text || (() => "")
  }));

  // 自己写的伪随机（和 act5/ball.js 的 makeRnd 同式）：挑评价句要可复现
  function makeRnd(seed) {
    let s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  /** 把 stats + 主题搓成一个稳定的种子：同一块板挑出来的评价句每次一样。 */
  function evalSeed(stats, themeId) {
    const nums = [stats.colorCount, Math.round(stats.fillRatio * 1000),
      stats.patternCount, Math.round(stats.balance * 1000), stats.left, stats.right];
    let h = 2166136261;
    const str = themeId + "|" + nums.join(",");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /**
   * 从达标模板里挑 2–3 句。
   * 返回 [{ id, text }]，`text` 就是实际说出口的整句——场景把这一份同时
   * 写进存档（evals），第四幕不 import 本文件也能直接念出来。
   */
  function pickEvals(stats, themeId, max) {
    const list = DONE_EVAL.filter((t) => {
      try { return !!t.when(stats); } catch (e) { return false; }
    });
    const n = Math.min(max || 3, Math.max(2, Math.min(list.length, 3)), list.length);
    const rnd = makeRnd(evalSeed(stats, themeId));
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list.slice(0, n).map((t) => ({ id: t.id, text: t.text(stats) }));
  }

  /** 递粉笔二选一：把 {a}/{b} 换成颜色名。 */
  function chalkOffer(nameA, nameB) {
    const pool = LINES.chalk.offer;
    const t = pool[Math.floor(Math.random() * pool.length)];
    return t.replace("{a}", nameA).replace("{b}", nameB);
  }

  /** 玩家选了某支之后她说的话（她说的是自己手里那支）。 */
  function chalkPicked(chosenName) {
    const pool = LINES.chalk.picked[chosenName] || LINES.chalk.picked[OurStory.t("s02-03.lines.001")];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const lastPicked = {};
  function pick(key, avoid) {
    const pool = LINES[key] || [];
    if (!pool.length) return "";
    const usable = pool.filter((t) => t !== lastPicked[key] && t !== avoid);
    const list = usable.length ? usable : pool;
    const line = list[Math.floor(Math.random() * list.length)];
    lastPicked[key] = line;
    return line;
  }

  /* 抽一段对话：洗一副牌，抽完再洗。
   *
   * 原来是纯随机，二十几段里连抽中同一段两次是常事——刚聊完演唱会又聊演唱会，
   * 立刻露馅。洗牌袋保证一轮之内不重复，一轮走完才重新开始。
   *
   * 选了主题之后，这一轮里会混进该主题的三段话题（运动会 / 读书周 / 毕业季），
   * 主题换了就重洗——不然换主题后还在聊上一个主题，露馅。 */
  let bag = [];
  let lastChatKey = "";
  let activeTheme = THEME_FALLBACK;

  function setTheme(id) {
    const t = themeOf(id);
    if (t.id === activeTheme) return t;
    activeTheme = t.id;
    bag = [];
    lastChatKey = "";
    return t;
  }
  function currentTheme() { return themeOf(activeTheme); }

  function themeChat() {
    return (THEMES[activeTheme] && THEMES[activeTheme].chat) || [];
  }

  function exchange() {
    const pool = CHAT.concat(themeChat());
    if (!pool.length) return [];
    if (!bag.length) {
      bag = pool.map((_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
      }
      // 新一轮的第一段别接着上一轮的尾巴
      if (bag.length > 1 && keyOf(pool[bag[0]]) === lastChatKey) {
        const t = bag[0]; bag[0] = bag[1]; bag[1] = t;
      }
    }
    const i = bag.shift();
    lastChatKey = keyOf(pool[i]);
    return pool[i].map((q) => [q[0], q[1]]);
  }
  function keyOf(ex) { return ex.map((q) => q[1]).join("|"); }

  /** 换话题时的统计：有多少段完全不提这块板。自检和文档用。 */
  function chatStats() {
    const boardWords = /画|板|粉笔|稿|图案|涂/;
    const all = CHAT.concat(themeChat());
    const about = all.filter((ex) => ex.some((q) => boardWords.test(q[1]))).length;
    return {
      total: all.length, aboutBoard: about, daily: all.length - about,
      main: CHAT.length, theme: themeChat().length, themeId: activeTheme
    };
  }

  global.ACT2 = global.ACT2 || {};
  global.ACT2.Lines = {
    LINES, CHAT, THEMES, THEME_ORDER, THEME_FALLBACK, DONE_EVAL,
    pick, exchange, chatStats, themeOf, setTheme, currentTheme,
    pickEvals, chalkOffer, chalkPicked
  };
})(window);
