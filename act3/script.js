/* 第三幕 · 广播室 — 稿子
 *
 * 这里只写「谁、说什么、占几拍」，不写秒。时间由 chart.js 按 96 BPM 换算。
 * 改稿子不用碰任何判定或渲染代码，这是把内容单独抽出来的全部理由。
 *
 * 五种节奏块：
 *   T(文本, 拍[, 音高])  Tap    —— 一句话的起头、或者重音，按一下
 *   H(文本, 拍[, 音高])  Hold   —— 一句长话，按住不放，拍数就是按住多久
 *   R(拍)                Rest   —— 逗号、句号、换气。**不按键**，轨道上只有一个刻度
 *   Y(文本, 拍[, 音高])  Relay  —— 接力。她说完了，这一下是你的，接住才算过
 *   B(文本, 拍[, 音高])  Both   —— 双人长按：她先按住，你在 300ms 内跟上一起松手
 *
 * 音高不写（第三个参数省略）就由 chart.js 按词块在句中的位置推导：
 * 句首/上扬是 hi，收尾/落点是 lo。要覆盖就写 "hi" / "lo"。
 *
 * 拍数怎么给：一个三到五字的词块念出来大约 0.9 秒，也就是 1.5 拍；
 * 两三个字的短块给 1 拍，单字重音给 0.75 拍；换气给 1–2 拍 Rest。
 * 一条经验：词块超过六个字就该拆，不拆的话谱面上只剩一个长按，
 * 玩家整段都在等，手是闲的。
 *
 * 96 BPM，1 拍 = 0.625 秒，4 拍一小节。每节末尾标了累计拍数，
 * 改完对一眼就知道总长变了多少（当前 271.5 拍 ≈ 2 分 50 秒）。
 */
(function (global) {
  "use strict";

  const T = (text, beats, p) => ({ k: "tap", text, beats: beats == null ? 1 : beats, p });
  const H = (text, beats, p) => ({ k: "hold", text, beats: beats == null ? 2 : beats, p });
  const R = (beats) => ({ k: "rest", beats: beats == null ? 1 : beats });
  const Y = (text, beats, p) => ({ k: "relay", text, beats: beats == null ? 1 : beats, p });
  /** 双人长按块。收尾那句两个人一起按住、一起松手——同步了才算「收尾同步」。 */
  const B = (text, beats, p) => ({ k: "both", text, beats: beats == null ? 2.5 : beats, p });

  const her = (chunks) => ({ who: "her", chunks });
  const me = (chunks) => ({ who: "me", chunks });
  /** 和上一行同一拍起。收尾那句两个人是一起说的，谱面上就是两条轨道同一点落下。 */
  const same = (line) => Object.assign(line, { same: true });

  const SCRIPT = [
    // ------------------------------------------------ 一、试音（她先来，你只听）
    // 教学段：只有她的音符，粉轨自动命中。让玩家先看懂「音符落到线上 = 一个音节」
    // 这件事，再把手放上键盘。累计 22 拍
    her([
      T(OurStory.t("s02-05.101"), 1),
      T(OurStory.t("s02-05.001"), 1.5),
      R(1),
      T(OurStory.t("s02-05.102"), 0.75),
      T(OurStory.t("s02-05.103"), 0.75),
      T(OurStory.t("s02-05.002"), 1),
      R(1.5),
      T(OurStory.t("s02-05.104"), 1),
      T(OurStory.t("s02-05.003"), 2),
      R(1),
      T(OurStory.t("s02-05.105"), 1),
      T(OurStory.t("s02-05.004"), 1.5),
      R(1),
      T(OurStory.t("s02-05.005"), 2),
      H(OurStory.t("s02-05.006"), 4),
      R(2)
    ]),

    // ------------------------------------------------ 二、开场白（第一次接力）
    // 她把话筒递过来：`说句话。` 之后是一片空白，第一个 Relay 就在那里。
    // 漏接也没关系，她会替你接一句，你从下一句重新进。累计 52 拍
    her([T(OurStory.t("s02-05.007"), 2), R(1)]),
    me([Y(OurStory.t("s02-05.008"), 1.5), R(1)]),
    me([
      T(OurStory.t("s02-05.106"), 1),
      T(OurStory.t("s02-05.009"), 1.5),
      H(OurStory.t("s02-05.010"), 3),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.107"), 1),
      T(OurStory.t("s02-05.011"), 2),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.108"), 1),
      T(OurStory.t("s02-05.012"), 1.5),
      T(OurStory.t("s02-05.013"), 1.5),
      T(OurStory.t("s02-05.014"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.015"), 2),
      T(OurStory.t("s02-05.109"), 1),
      T(OurStory.t("s02-05.016"), 1.5),
      R(3)
    ]),

    // ------------------------------------------------ 三、校内通知（正文前半）
    // 从这里开始两条轨道真正交替。她句子短、你句子长——稿子是她写的，
    // 她知道哪几句该谁念。累计 95 拍
    her([
      T(OurStory.t("s02-05.017"), 1.5),
      T(OurStory.t("s02-05.018"), 2),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.110"), 1),
      T(OurStory.t("s02-05.019"), 1.5),
      T(OurStory.t("s02-05.111"), 1),
      H(OurStory.t("s02-05.020"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.112"), 1),
      T(OurStory.t("s02-05.021"), 1),
      R(0.5)
    ]),
    her([
      T(OurStory.t("s02-05.022"), 1.5),
      T(OurStory.t("s02-05.023"), 1.5),
      T("请", 0.75),
      H(OurStory.t("s02-05.024"), 2.5),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.025"), 1.5),
      T(OurStory.t("s02-05.026"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.027"), 1),
      T(OurStory.t("s02-05.113"), 1.5),
      H(OurStory.t("s02-05.028"), 2),
      T("在", 0.75),
      T(OurStory.t("s02-05.029"), 2),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.030"), 1.5),
      T(OurStory.t("s02-05.114"), 1),
      T(OurStory.t("s02-05.031"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.115"), 1),
      T(OurStory.t("s02-05.032"), 2),
      R(2)
    ]),

    // ------------------------------------------------ 四、校内通知（正文后半）
    // 月考那几句是两个人互相拆台，节奏块故意给得碎。累计 137 拍
    me([
      T(OurStory.t("s02-05.033"), 1.5),
      T(OurStory.t("s02-05.116"), 1),
      T(OurStory.t("s02-05.034"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.117"), 1),
      T(OurStory.t("s02-05.035"), 1.5),
      R(0.5)
    ]),
    me([
      T(OurStory.t("s02-05.118"), 1),
      T(OurStory.t("s02-05.036"), 1.5),
      R(0.5)
    ]),
    her([
      T(OurStory.t("s02-05.119"), 1),
      T(OurStory.t("s02-05.037"), 1.5),
      T(OurStory.t("s02-05.038"), 2),
      R(1)
    ]),
    me([
      T("……", 0.75),
      T(OurStory.t("s02-05.039"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.040"), 1.5),
      T(OurStory.t("s02-05.041"), 2),
      R(2)
    ]),
    me([
      T(OurStory.t("s02-05.042"), 2),
      T(OurStory.t("s02-05.120"), 1),
      T(OurStory.t("s02-05.121"), 1),
      T(OurStory.t("s02-05.043"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.122"), 1),
      T(OurStory.t("s02-05.044"), 1.5),
      R(0.5)
    ]),
    me([
      T(OurStory.t("s02-05.045"), 1.5),
      R(0.5)
    ]),
    her([
      T(OurStory.t("s02-05.123"), 1.5),
      T(OurStory.t("s02-05.046"), 1.5),
      R(2)
    ]),

    // ------------------------------------------------ 五、点歌（最长的一段）
    // 累计 182 拍
    me([
      T(OurStory.t("s02-05.047"), 1),
      T(OurStory.t("s02-05.048"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.049"), 1.5),
      T(OurStory.t("s02-05.050"), 2),
      T(OurStory.t("s02-05.124"), 1),
      T(OurStory.t("s02-05.051"), 1.5),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.125"), 1),
      T(OurStory.t("s02-05.052"), 1.5),
      T(OurStory.t("s02-05.053"), 1.5),
      H(OurStory.t("s02-05.054"), 3),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.055"), 1.5),
      T(OurStory.t("s02-05.056"), 1.5),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.126"), 1),
      T(OurStory.t("s02-05.057"), 1.5),
      T(OurStory.t("s02-05.058"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.127"), 1.5),
      H(OurStory.t("s02-05.059"), 2.5),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.060"), 1.5),
      T(OurStory.t("s02-05.061"), 1.5),
      T("也", 0.75),
      T(OurStory.t("s02-05.062"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.063"), 2),
      T(OurStory.t("s02-05.128"), 1),
      T(OurStory.t("s02-05.064"), 1.5),
      R(2)
    ]),

    // ------------------------------------------------ 六、事故（笑场那一下）
    // 稿子里混进一张不该播的点歌条。这一节写得散、长短不齐，
    // 因为两个人这时候已经不在念稿了，是在憋笑。累计 208 拍
    her([
      T(OurStory.t("s02-05.065"), 1),
      T(OurStory.t("s02-05.129"), 1),
      T(OurStory.t("s02-05.066"), 1.5),
      R(0.5)
    ]),
    me([
      Y(OurStory.t("s02-05.067"), 1),
      R(0.5)
    ]),
    her([
      T(OurStory.t("s02-05.068"), 1.5),
      T(OurStory.t("s02-05.069"), 1.5),
      T(OurStory.t("s02-05.070"), 1.5),
      R(1)
    ]),
    me([
      T("……", 0.75),
      T("跳", 0.75),
      T(OurStory.t("s02-05.071"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.130"), 1),
      H(OurStory.t("s02-05.072"), 2.5),
      R(1.5)
    ]),
    me([
      T(OurStory.t("s02-05.131"), 1),
      T(OurStory.t("s02-05.073"), 2),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.074"), 1),
      R(2)
    ]),

    // ------------------------------------------------ 七、接力（密集段）
    // 全曲最难：一句拆成两半，她一半你一半，中间的缝越来越短。
    // 这里的 Relay 不是「轮到你了」，是「她说到一半停住，等你」。
    // 三个 Y 都在她说完半句、气还没落的地方。累计 246 拍
    her([
      T(OurStory.t("s02-05.132"), 1),
      T(OurStory.t("s02-05.133"), 1)
    ]),
    me([Y(OurStory.t("s02-05.134"), 1)]),
    her([
      T(OurStory.t("s02-05.135"), 1),
      T(OurStory.t("s02-05.136"), 1.5)
    ]),
    me([T(OurStory.t("s02-05.075"), 1.5)]),
    her([T(OurStory.t("s02-05.137"), 1)]),
    me([T(OurStory.t("s02-05.138"), 1)]),
    her([T(OurStory.t("s02-05.076"), 1.5)]),
    me([T(OurStory.t("s02-05.077"), 1.5)]),
    her([T(OurStory.t("s02-05.139"), 1)]),
    me([Y(OurStory.t("s02-05.078"), 1.5)]),
    her([
      T(OurStory.t("s02-05.140"), 1),
      T(OurStory.t("s02-05.079"), 2),
      R(1)
    ]),
    her([T(OurStory.t("s02-05.080"), 1.5)]),
    me([Y(OurStory.t("s02-05.081"), 1.5), R(1)]),
    me([
      T("……", 1),
      T(OurStory.t("s02-05.141"), 1.5),
      T(OurStory.t("s02-05.142"), 1),
      H(OurStory.t("s02-05.082"), 2.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.083"), 2),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.143"), 1),
      T(OurStory.t("s02-05.084"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.085"), 1.5),
      R(1)
    ]),

    // ------------------------------------------------ 八、收尾（两个人合上）
    // 最后一句是同一拍落下的：她的粉轨自动命中，你的蓝轨要跟上。
    // 累计 264 拍 ≈ 2 分 45 秒
    me([
      T(OurStory.t("s02-05.086"), 1.5),
      T(OurStory.t("s02-05.087"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.144"), 1),
      T(OurStory.t("s02-05.088"), 1.5),
      R(1)
    ]),
    me([
      T(OurStory.t("s02-05.145"), 1),
      T(OurStory.t("s02-05.089"), 1.5),
      R(1)
    ]),
    her([
      T(OurStory.t("s02-05.146"), 1),
      T(OurStory.t("s02-05.090"), 1.5),
      R(1)
    ]),
    me([B(OurStory.t("s02-05.091"), 2.5)]),
    same(her([B(OurStory.t("s02-05.092"), 2.5)]))
  ];

  // 广播桥里选过「怎么排点歌条」：只换点歌开场和事故那句的词，拍数、行数与判定都不动。
  const prep = (() => { try { return (globalThis.StorySave || localStorage).getItem("our-story-act3-broadcast-prep-v1") || ""; } catch (e) { return ""; } })();
  const PREP_INTRO = { sort: OurStory.t("s02-05.093"), window: OurStory.t("s02-05.094"), pull: OurStory.t("s02-05.095") };
  const PREP_ACCIDENT = { sort: OurStory.t("s02-05.096"), window: OurStory.t("s02-05.097"), pull: OurStory.t("s02-05.098") };
  if (PREP_INTRO[prep]) {
    for (const line of SCRIPT) for (const c of line.chunks) {
      if (c.text === OurStory.t("s02-05.099")) c.text = PREP_INTRO[prep];
      else if (c.text === OurStory.t("s02-05.100")) c.text = PREP_ACCIDENT[prep];
    }
  }

  // 五段结构（结算按段出数、末段加速、突然段都在这里定边界）。
  // 行号区间是 [from, to)：试音 1 行 / 开场 6 行 / 来电 18 行 / 点歌 32 行 / 收尾 6 行。
  // chart.js 会校验这里必须正好盖满全部 63 行，改稿子行数时这里也要跟着改。
  const SEGMENTS = [
    { name: "试音", from: 0, to: 1 },
    { name: "开场", from: 1, to: 7 },
    { name: "来电", from: 7, to: 25 },
    { name: "点歌", from: 25, to: 57 },
    { name: "收尾", from: 57, to: 63 }
  ];

  global.ACT3 = global.ACT3 || {};
  global.ACT3.Script = SCRIPT;
  global.ACT3.Segments = SEGMENTS;
  global.ACT3.scriptHelpers = { T, H, R, Y, B, same };
})(window);
