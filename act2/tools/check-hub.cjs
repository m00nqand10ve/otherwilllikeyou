/**
 * 第二幕走廊课间 hub 自检（school-preview.html）。
 * 覆盖：第一天朱里说完事先回教室 → 第二天按钮进走廊；
 *       走廊 A/D 连续自由行走（朝向 / 松键即停）；
 *       走近社长 / 由乃 / 点歌箱按 E 搭话（首次自我介绍、点歌条钩子）；
 *       走到黑板报前朱里赶来碰头 → boardIntro → 板报 prep 三选一写档 → 跳画板；
 *       全程 file:// 无控制台报错。
 * 跑：node act2/tools/check-hub.cjs
 */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require(path.resolve(__dirname, '../../game/dust-corridor/node_modules/playwright-core'));
const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'school-preview.html')).href + '?start=1';
const OUT = path.resolve(__dirname, 'out');

(async () => {
  const fs = require('fs');
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const failures = [];
  const fail = (m) => failures.push(m);
  const talkOn = () => page.waitForFunction(() => typeof talk !== 'undefined' && !!talk, null, { timeout: 9000 });
  const talkOff = () => page.waitForFunction(() => typeof talk === 'undefined' || !talk, null, { timeout: 4000 });
  const dismiss = async () => {
    for (let i = 0; i < 80; i++) {
      const has = await page.evaluate(() => typeof talk !== 'undefined' && !!talk);
      if (!has) break;
      await page.evaluate(() => { talk.advance(); if (talk) talk.advance(); });
      await page.waitForTimeout(15);
    }
    await talkOff();
  };
  const collectDismiss = async () => {
    const texts = [];
    for (let i = 0; i < 80; i++) {
      const has = await page.evaluate(() => typeof talk !== 'undefined' && !!talk);
      if (!has) break;
      await page.evaluate(() => { if (talk) talk.advance(); });
      await page.waitForTimeout(15);
      const t = await page.evaluate(() => talk ? talk.querySelector('p').textContent : null);
      if (t !== null) texts.push(t);
      await page.evaluate(() => { if (talk) talk.advance(); });
      await page.waitForTimeout(15);
    }
    await talkOff();
    return texts;
  };
  const fullLine = async () => {
    await page.evaluate(() => { if (talk) talk.advance(); });
    await page.waitForTimeout(25);
    return page.evaluate(() => talk ? talk.querySelector('p').textContent : '');
  };
  const interact = async () => {
    for (let k = 0; k < 3; k++) {
      await page.keyboard.press('KeyE');
      const on = await page.waitForFunction(() => typeof talk !== 'undefined' && !!talk, null, { timeout: 1200 }).then(() => true).catch(() => false);
      if (on) return true;
    }
    return false;
  };

  await page.goto(PAGE, { waitUntil: 'load' });
  await page.waitForTimeout(300);

  // ---- 第一天走廊：朱里说完事应先离开，按钮进入第二天
  await page.evaluate(() => go('hallway'));
  await talkOn();
  const hallTexts = await collectDismiss();
  if (!hallTexts.some(t => t.includes('那我先回教室啦'))) fail(`朱里没有说先回教室：${JSON.stringify(hallTexts)}`);
  if (!hallTexts.some(t => t.includes('先回自己班上了'))) fail(`缺少朱里先离开的旁白：${JSON.stringify(hallTexts)}`);
  await page.waitForFunction(() => !!document.querySelector('.hot'), null, { timeout: 4000 });
  const hallBtn = await page.evaluate(() => document.querySelector('.hot span').textContent);
  if (hallBtn !== '第二天 · 去走廊') fail(`第一天走廊按钮应为「第二天 · 去走廊」，实际 ${hallBtn}`);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => state === 'corridorHub', null, { timeout: 4000 });

  // ---- 第二天 hub 开场旁白
  await talkOn();
  await dismiss();
  await page.waitForFunction(() => hub && !talk, null, { timeout: 4000 });

  const start = await page.evaluate(() => ({ state, x: hub.x, arrived: hub.zhuliArrived, talk: !!talk }));
  if (start.state !== 'corridorHub') fail(`进入 hub 失败 state=${start.state}`);
  if (!(start.x > 40 && start.x < 52)) fail(`hub 起始位置异常 x=${start.x}`);
  if (start.arrived) fail('还没走朱里就到了');
  if (start.talk) fail('开场旁白没关干净，talk 仍在');

  const cast = await page.evaluate(() => [...document.querySelectorAll('#people .actor')].map(a => a.className));
  if (!cast.some(c => c.includes('president'))) fail('走廊里没有社长');
  if (!cast.some(c => c.includes('yuno'))) fail('走廊里没有由乃');
  if (cast.some(c => c.includes(' her'))) fail('朱里第一天就不该在走廊 hub 里');
  const props = await page.evaluate(() => [...document.querySelectorAll('.hub-prop')].map(p => p.textContent));
  if (!props.some(t => t.includes('点歌箱'))) fail('缺少点歌箱标记');
  if (!props.some(t => t.includes('宣传栏'))) fail('缺少宣传栏标记');

  // ---- 真实键盘行走：D 向右
  const x0 = await page.evaluate(() => hub.x);
  await page.keyboard.down('KeyD');
  const movedR = await page.waitForFunction((x) => hub.x > x + 3, x0, { timeout: 4000 }).then(() => true).catch(() => false);
  const x1 = await page.evaluate(() => ({ x: hub.x, face: hub.face, held: [...hub.held], talk: !!talk }));
  await page.keyboard.up('KeyD');
  if (!movedR) fail(`按 D 没有向右走（${JSON.stringify(x1)}）`);
  if (x1.face !== 'right') fail(`向右走时朝向应为 right，实际 ${x1.face}`);
  await page.waitForTimeout(120);
  const xStop = await page.evaluate(() => hub.x);
  await page.waitForTimeout(180);
  const xStop2 = await page.evaluate(() => hub.x);
  if (Math.abs(xStop2 - xStop) > 0.01) fail(`松开 D 后还在移动（${xStop} → ${xStop2}）`);

  // ---- A 向左
  await page.keyboard.down('KeyA');
  const movedL = await page.waitForFunction((x) => hub.x < x - 3, x1.x, { timeout: 4000 }).then(() => true).catch(() => false);
  const x2 = await page.evaluate(() => ({ x: hub.x, face: hub.face }));
  await page.keyboard.up('KeyA');
  if (!movedL) fail(`按 A 没有向左走（${x1.x} → ${x2.x}）`);
  if (x2.face !== 'left') fail(`向左走时朝向应为 left，实际 ${x2.face}`);

  await page.screenshot({ path: path.join(OUT, 'hub-walk.png') });

  // ---- 走近社长 → E（首次自我介绍）
  await page.evaluate(() => { hub.held.clear(); hub.x = 24; hub.me.style.left = '24%'; hubProximity(); });
  const presPrompt = await page.evaluate(() => status.textContent);
  if (!presPrompt.includes('社长')) fail(`社长区域提示不对：${presPrompt}`);
  if (!await interact()) fail('社长区域按 E 没有触发对白');
  const presLine = await fullLine();
  if (!presLine.includes('广播社的社长')) fail(`社长首次对白不对：${presLine}`);
  await dismiss();

  // ---- 走近由乃 → E（首次自我介绍）
  await page.evaluate(() => { hub.held.clear(); hub.x = 64; hub.me.style.left = '64%'; hubProximity(); });
  if (!await interact()) fail('由乃区域按 E 没有触发对白');
  const yunoLine = await fullLine();
  if (!yunoLine.includes('你就是和臣吧')) fail(`由乃首次自我介绍不对：${yunoLine}`);
  await dismiss();

  // ---- 走近点歌箱 → E（点歌条钩子）
  await page.evaluate(() => { hub.held.clear(); hub.x = 10; hub.me.style.left = '10%'; hubProximity(); });
  if (!await interact()) fail('点歌箱区域按 E 没有触发对白');
  const boxLine = await fullLine();
  if (!boxLine.includes('点歌箱')) fail(`点歌箱对白不对：${boxLine}`);
  await dismiss();

  // ---- 走到右边黑板报前 → 朱里赶来
  await page.evaluate(() => { hub.x = 70; hub.me.style.left = '70%'; });
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => hub && hub.zhuliArrived, null, { timeout: 6000 });
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => [...document.querySelectorAll('#people .actor')].some(a => a.className.includes(' her')), null, { timeout: 4000 });
  await page.waitForTimeout(1100);
  const boardPropGone = await page.evaluate(() => ![...document.querySelectorAll('.hub-prop')].some(p => p.textContent.includes('宣传栏')));
  if (!boardPropGone) fail('朱里到场后宣传栏标记应移除（避免压住人物）');
  await page.screenshot({ path: path.join(OUT, 'hub-zhuli.png') });
  await talkOn();
  await dismiss(); // 朱里碰头 → boardIntro（dismiss 会顺带读完 boardIntro 两句）→ boardPrep
  await page.waitForFunction(() => state === 'boardIntro' && !!document.querySelector('.panel.choice-panel'), null, { timeout: 4000 });
  const prep = await page.evaluate(() => [...document.querySelectorAll('.panel.choice-panel button')].map(b => b.textContent));
  if (prep.length !== 3) fail(`板报 prep 三选一没出现：${JSON.stringify(prep)}`);

  await page.evaluate(() => { document.querySelector('.panel.choice-panel button').click(); });
  await page.waitForTimeout(300);
  const prepStored = await page.evaluate(() => localStorage.getItem('our-story-act2-board-prep-v1'));
  if (!prepStored) fail('prep 没有写档');
  if (!/blackboard\.html/.test(page.url())) fail(`选 prep 后没有跳到画板（${page.url()}）`);

  if (errors.length) fail('控制台报错：' + errors.join(' | '));

  await browser.close();
  if (failures.length) { console.log('FAIL'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
  console.log('OK 自由行走 hub 全部通过');
})().catch(e => { console.error('ERR', e); process.exit(2); });