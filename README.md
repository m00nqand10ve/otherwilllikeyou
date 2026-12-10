> 其他人会喜欢你，可其他人不会像你了。
>
> 本游戏基于作者真实经历改编，希望我们都被好好对待。

# 我们的故事 · 像素叙事

**简体中文** · [English](README.en.md)

**▶ 在线游玩 · [otherwilllikeyou.vercel.app](https://otherwilllikeyou.vercel.app/)**

**▶ 桌面版 · [Releases](https://github.com/m00nqand10ve/otherwilllikeyou/releases/latest)**

一个非商业的同人向像素恋爱故事。第一幕是楼道与房间里的手机射击小游戏，之后画面交给学校线：
走廊、黑板报、广播室、晚间广播，放学后白色护栏旁的一张 CG，再到第三幕《藏不住的心事》
与六个校园日常；第三幕收尾停在走廊里由乃把本子递过来的那一刻，第四幕《我所不知道的事》
从第二天去还本子开始。中间还会几次回到放学后的镇子：一起走回家、买盐、在空地上画格子，
以及周末的几场小游戏和最后的点歌。

另有一个 3D 的青禾镇试玩：第一人称在镇上走动、和角色说话，走近凳椅才能坐下。
它和 2D 故事共用同一套离线文件，也可以从桌面版直接进入。

原有故事页面是纯静态页面：**没有构建步骤，不需要服务器**。用 Chrome 双击 `index.html`
就能从开始页一路玩到最新的收尾。

另有 [青禾校园足球独立小游戏](game/football/README.md)：保留角色和校园球场，支持三对三、自由训练及十一人制，不推进剧情或修改故事存档。入口为 `game/football/dist/index.html`，需通过 HTTP 打开；模块开发与构建命令见其 README。

## 怎么玩

1. 双击 `index.html`。开始页点「开始完整故事」，会清空本机进度并从第一幕开始；
   如果这台设备上有进度，也可以点「继续上次」接着玩。下面的「选择章节」可以直接从
   第一幕 / 第二幕 / 第三幕 / 第四幕开头重看，选章进度和主存档分开。
2. 第一幕结束、手记打完后按 `E`，学校线会装进同一个页面的全屏框里继续，外层不换页。
3. 学校线一路往下：走廊 → 黑板报 → 广播室 → 晚间广播 → 广播后的走廊与一起走回家的镇子
   → 靠栏杆的 CG → 第三幕《藏不住的心事》→ 六个校园日常 → 走廊收尾
   → 第四幕《我所不知道的事》→ 点歌尾声。
   收尾最后一屏的「去还本子」会跳出这个框，接进第四幕。
4. 第一幕里按 `R` 重看第一幕；开始页的「开始完整故事」会重新清档。

常用按键：

| 操作 | 键 |
| --- | --- |
| 移动 | `WASD` / 方向键 |
| 互动 / 推进对白 | `E` / `Enter`（对白里空格或点击也能继续） |
| 暂停（第一幕、学校预览） | `Esc` |
| 重开当前幕 | `R` |

黑板报和广播小游戏还有各自的工具栏与节奏玩法，页面内会有提示。小游戏里空格通常是按住/节拍动作键（蓄力射门、推箱子、试音），按画面提示操作。

这一版把几段小游戏做得更耐玩：黑板报开头可以先选本期主题（运动会 / 读书周 / 毕业季），
画的时候她会递粉笔、起笔让你接力、需要时踩上椅子补顶边；广播有「演播 / 电台」两档难度，
低音按 `F`、高音按 `J`，漏接了她会替你补位，收尾还有一句要两个人一起按住；
校园日常的四个小游戏会按「第几次玩」换参数、换题、换卡的位置，重玩不会是一模一样的第二次。
所有新增都只是玩法与台词，没有好感度数值，也不影响任何剧情走向。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 全流程开始页：开始完整故事（清本机进度）/ 继续上次，以及第一到第四幕的选章入口 |
| `prototype.html` | 第一幕：楼道、房间、手机里的射击片段、结尾手记；之后把学校线装进 `#storyframe` |
| `school-preview.html` | 学校线开场与走廊场景；从第一幕手记之后接进来 |
| `act2/` | 黑板报与去广播室的过场 |
| `act3/` | 晚间广播节奏小游戏 |
| `act4/after-broadcast/` | 广播后的走廊，结尾靠栏杆 CG，并接入第三幕剧情 |
| `act5/narrative/` | 第三幕剧情层《藏不住的心事》：前半 + 广播后的收尾，接第四幕 |
| `act5/` | 校园日常章节（独立入口 `daily.html`），六天日常与整章结果卡 |
| `act6/` | 第四幕《我所不知道的事》：十个主线事件 + 放学后的点歌尾声 + 八个日常小游戏；`?daily=1` 进日常目录 |
| `town/` | 放学后的镇子：一起走回家、买盐、粉笔画、周末小游戏与点歌场景 |
| `script/` | 全流程故事文本（`our-story.script.js`），由 `shared/script-loader.js` 读取 |
| `shared/` | 故事文本加载、存档封装与校园路线等共用脚本 |
| `assets/` | 角色、场景、CG、瓷砖等像素素材与 Aseprite 源文件 |
| `tools/` | 素材生成脚本；`full-story-check.cjs` 检查开始页与全流程接缝 |
| `game/dust-corridor/` | 第一幕手机里的射击游戏（基于 claude-of-duty 改造，MIT） |
| `game/qinghe-3d/` | 3D 青禾镇试玩：第一人称、对话、靠近凳椅坐下 |
| `desktop/` | 桌面版包装（.NET + WebView2）：把同一套静态页面装进系统 WebView2，不重写游戏 |

## 桌面版

[Releases](https://github.com/m00nqand10ve/otherwilllikeyou/releases/latest) 提供 Windows 桌面版安装包。
它用一个很小的 WebView2 外壳运行仓库里同一套静态页面，没有 Electron，也没有另写一份游戏：
安装后可从菜单栏进入 2D 故事或 3D 小镇，全程离线。

源码在 `desktop/`。外壳基于 .NET Framework 4.8 和系统自带的 Microsoft Edge WebView2
（Windows 10/11 一般已随 Edge 安装）。重新打包：

```powershell
cd desktop
powershell -ExecutionPolicy Bypass -File .\build.ps1
powershell -ExecutionPolicy Bypass -File .\make-installer.ps1
```

## 测试

需要 Node.js 和本机 Chrome（Playwright 使用 `channel: 'chrome'`）。第一次跑测试前先安装依赖：

```bash
# 在仓库根目录
cd game/dust-corridor
npm install
node tools/story-chain-check.mjs     # 第一幕 → 学校线 → 黑板报 → 广播 → 广播后 → 第三幕剧情
node tools/act2-link-check.mjs       # 第一幕手记 → 页面内第二幕
node tools/return-check.mjs          # 手机射击结束后的回家与手记
node tools/act2-ui-check.mjs         # 两幕共用的 E / Esc / R
node tools/ui-parity-probe.mjs       # 两幕界面并排截图
```

黑板报、广播、第三幕剧情、校园日常、第四幕与镇子各自还有自检（回到仓库根目录）：

```bash
node act2/tools/check.cjs
node act3/tools/check.cjs
node act5/narrative/tools/check.cjs    # 第三幕前半 + 收尾 + 接第四幕
node act5/tools/check.cjs
node act6/tools/check.cjs              # 第四幕：八个日常小游戏 + 接回剧情
node tools/town-check.cjs              # 镇子场景与周末小游戏
node tools/script-check.cjs            # 故事文本的键位完整性
node tools/full-story-check.cjs        # 开始页、继续上次、选章、各幕接缝
```

## 素材与上游

- 像素角色、场景和 CG 为本项目素材，按 MIT 发布。
- 第一幕手机里的射击游戏改造自 [claude-of-duty](https://github.com/Leonxlnx/claude-of-duty)（MIT）。
  它的 `LICENSE` 和版权声明保留在 `game/dust-corridor/LICENSE`。
- 运行时使用 Three.js；字体使用系统字体，不附带字体文件。

## 许可

本项目代码、文档与自制素材采用 MIT 许可证，见 [LICENSE](LICENSE)。
第三方组件与素材仍遵循各自原有的许可证与署名要求。

这是一个非商业的个人同人作品；故事中的人物与情节仅用于叙事，不构成对任何真实人物或商业作品的授权。
