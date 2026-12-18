import { ADVENTURE_GENERATION_VERSION } from '../shared/adventure-catalog.js';
import { COURSE_LEVELS } from '../shared/courses/catalog.js';
import { buildCourseWorld } from '../shared/courses/build-course.js';
import { app } from 'electron';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function runSmoke({ win, requestClose }) {
  const wc = win.webContents, profile = app.getPath('userData');
  const evaluate = code => wc.executeJavaScript(code).catch(async error => {
    console.error(await wc.executeJavaScript("document.body.innerText.slice(-480)"));
    throw new Error('桌面检查失败 ' + code.slice(0, 120), { cause: error });
  });
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function capture() {
    win.show(); win.focus();
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    try { return await wc.capturePage(); } catch (error) {
      if (!String(error).includes('UnknownVizError')) throw error;
      // 窗口大小切换后的合成帧偶尔尚未就绪；等待下一帧后仅重试一次截图。
      wc.invalidate(); await wait(300); return wc.capturePage();
    }
  }
  async function until(code) {
    for (let i = 0; i < 150; i++) {
      if (await evaluate(code)) return;
      // 无边框窗口失焦会正确暂停；测试回到前台后，像玩家一样明确继续。
      if (!win.isFocused() && !win.isMinimized()) {
        app.focus({steal:true}); win.show(); win.focus(); wc.focus(); await wait(200);
        if (/gameStatus === "(playing|reward|completed)"/.test(code) && await evaluate('document.hasFocus() && document.querySelector(".platform-game")?.dataset.gameStatus === "paused"')) {
          await evaluate('document.querySelector("[data-gamepad-resume]")?.click()');
        }
      }
      await wait(100);
    }
    throw new Error(`Not ready: ${code}; window=${JSON.stringify({focused:win.isFocused(),visible:win.isVisible(),minimized:win.isMinimized()})}; UI=${await evaluate('JSON.stringify({status:document.querySelector(".platform-game")?.dataset.gameStatus,text:document.body.innerText.slice(-1200)})')}`);
  }

  async function checkKeyHints() {
    const bounds = await evaluate(`(() => {
      const keys = document.querySelector('.room-hud-keys');
      if (!keys.getClientRects().length) return null;
      const [, jump, attack] = Array.from(keys.children, k => k.getBoundingClientRect());
      return { left: jump.right, right: innerWidth - attack.left, height: innerHeight - keys.getBoundingClientRect().top };
    })()`);
    if (!bounds) return;
    assert.ok(bounds.height <= 54 && bounds.left <= 330 && bounds.right <= 240,
      '按键提示需要避开中间的落脚点 ' + JSON.stringify(bounds));
  }

  const isReopen = process.env.GARDEN_DESKTOP_PHASE === 'reopen';
  await until('!!document.querySelector(".home-play")');
  await until('document.fonts.check("18px GardenHand")');
  await until('Array.from(document.images).every(image => image.complete && image.naturalWidth > 0)');
  await wait(1000);
  assert.equal(win.isFullScreen(), !isReopen, '初次全屏，重启恢复窗口模式');
  assert.deepEqual(win.getBounds(),win.getContentBounds(),'无边框窗口内容应铺满客户区');
  assert.equal(await evaluate('document.querySelector(".desktop-window-bar")'),null);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".home-title")).getPropertyValue("-webkit-app-region")'),'drag');
  assert.equal(await evaluate('typeof window.require'), 'undefined');
  assert.equal(await evaluate('typeof window.gardenDesktop.quit'), 'function');
  if (!isReopen) await evaluate('window.gardenDesktop.setWindowMode("windowed")');
  assert.doesNotMatch(await evaluate('document.querySelector(".home-navigation").textContent'), /小游戏|我的花园/);
  for (const [label, selector] of [['画展', '.home-gallery'], ['跳台画册', '.home-album'], ['选项', '.home-options']]) {
    await evaluate("Array.from(document.querySelectorAll('.home-navigation button')).find(b=>b.textContent==='" + label + "').click()");
    await until('!!document.querySelector("' + selector + ' .home-back")');
    await evaluate('document.querySelector(".home-back").click()');
  }
  const from = new Date(); from.setDate(from.getDate() - 1);
  const untilDate = new Date(); untilDate.setDate(untilDate.getDate() + 1);
  const reportCode = `fetch('/api/scores?from=${from.toISOString()}&until=${untilDate.toISOString()}').then(r=>r.json())`;
  if (process.env.GARDEN_DESKTOP_PHASE === 'reopen') {
    assert.equal(await evaluate('localStorage.getItem("desktop-test-marker")'), 'retained');
    const report = await evaluate(reportCode);
    assert.ok(report.summary.total > 0);
    assert.ok(report.records.some(run => run.status === 'ended'));
    await writeFile(join(profile, 'result.json'), JSON.stringify({ isFullscreen: win.isFullScreen(), reopened: true, total: report.summary.total, sessions: report.summary.sessions, electron: process.versions.electron, node: process.versions.node }));
    await evaluate('document.querySelector(".home-play").click()');
    await until('document.querySelector(".platform-game")?.dataset.gameStatus === "ended"');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".adventure-menu-actions button"),b=>b.textContent.trim())'),['继续（没有剩余命数）','重来']);
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.lives'),0);
    assert.equal(await evaluate('document.querySelector(".death-menu .primary-button").disabled'),true);
    await evaluate('document.querySelector(".death-menu .text-button").click()');
    await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
    const fresh = await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1"))');
    // 重来时回到森林。
    assert.equal(fresh.state.levelId,COURSE_LEVELS[0].id);assert.equal(fresh.state.version,ADVENTURE_GENERATION_VERSION);assert.equal(fresh.state.rooms.roomId,0);assert.equal(fresh.state.survival.lives,5);assert.equal(fresh.state.survival.hp,110);assert.equal(fresh.state.survival.character,'mom');
    await writeFile(join(profile,'zero-life-reopen.png'),(await capture()).toPNG());
    const activeSave = () => evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1"))');
    async function pauseAndChoose(action) {
      await evaluate('document.querySelector("[aria-label=暂停探险]")?.click()');
      await until('!!document.querySelector(".pause-book")');
      await evaluate(`document.querySelector("[data-pause-action=${action}]").click()`);
    }
    async function switchTo(landmark) {
      await pauseAndChoose('worlds');
      await until('!!document.querySelector(".atlas-page")');
      await evaluate(`document.querySelector("[data-world=${landmark}]").click()`);
      await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
      return activeSave();
    }
    const cave = await switchTo('desert');
    assert.equal(cave.run.levelId, 'course-cave');
    assert.equal(cave.state.survival.character, 'mom');
    assert.equal((await switchTo('forest')).run.id, fresh.run.id, '返回森林接着原进度');
    await pauseAndChoose('garden');
    await until('!!document.querySelector("[data-resume]")');
    const before = await activeSave();
    async function pickNewCharacter(id = 'little') {
      await evaluate('Array.from(document.querySelectorAll(".home-navigation button")).find(b => b.textContent === "新的冒险").click()');
      await until('!!document.querySelector("[data-world=forest]")');
      await evaluate('document.querySelector("[data-world=forest]").click()');
      await until('!!document.querySelector(".family-grid")');
      await evaluate(`document.querySelector("[data-character=${id}]").focus()`);
      await until(`document.querySelector("[data-character=${id}]").getAttribute("aria-pressed") === "true"`);
    }
    await pickNewCharacter();
    await evaluate('document.querySelector(".family-page .departure-back").click()');
    await until('!!document.querySelector(".atlas-page")');
    await evaluate('document.querySelector(".atlas-page .departure-back").click()');
    await until('!!document.querySelector("[data-resume]")');
    assert.deepEqual(await activeSave(), before, '选角后返回不改存档');
    await pickNewCharacter();
    await evaluate('document.querySelector(".character-depart-action").click()');
    await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
    assert.notEqual((await activeSave()).run.id, fresh.run.id);
    const newCave = await switchTo('desert');
    assert.notEqual(newCave.run.id, cave.run.id);
    assert.equal(newCave.state.survival.character, 'little', '新冒险换世界不能恢复旧角色');
    // 选角前已预加载场景。每次出发都应使用刚选的角色、血量和武器。
    for (const [id, hp, weapon] of [['dad',120,'雪花'], ['sister',100,'飞来骨'], ['mom',110,'火球'], ['little',90,'小月亮']]) {
      await pauseAndChoose('garden');
      await until('!!document.querySelector("[data-resume]")');
      await pickNewCharacter(id);
      await evaluate('document.querySelector(".character-depart-action").click()');
      await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
      const live = (await activeSave()).state.survival;
      assert.deepEqual([live.character,live.hp,live.maxHp], [id,hp,hp]);
      assert.equal(await evaluate('document.querySelector(".room-hud-life progress").max'), hp);
      assert.ok((await evaluate('document.querySelector(".room-hud-keys").textContent')).includes(weapon));
      await checkKeyHints();
      wc.sendInputEvent({type:'keyDown',keyCode:'J'});
      try {
        await wait(215);
        await writeFile(join(profile, 'throw-'+id+'.png'), (await capture()).toPNG());
      } finally { wc.sendInputEvent({type:'keyUp',keyCode:'J'}); }
    }
    requestClose(); return;
  }
  await evaluate('localStorage.setItem("desktop-test-marker","retained")');
  await evaluate('document.querySelector(".home-play").click()');
  await until('!!document.querySelector(".atlas-page .atlas-mark")');
  assert.equal(await evaluate('document.querySelectorAll(".atlas-mark").length'), 6);
  await until('document.querySelector(".atlas-art")?.naturalWidth > 0');
  assert.equal(await evaluate('!!document.querySelector(".family-grid")'), false);
  assert.equal(await evaluate('!!document.querySelector(".adventure-menu .desktop-update-status")'), false);
  await wait(500);
  await writeFile(join(profile, 'levels.png'), (await capture()).toPNG());
  await wait(300); win.focus(); wc.focus(); await wait(300);
  await evaluate('document.querySelector(".atlas-page .departure-confirm").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "camp"');
  assert.equal(await evaluate('document.querySelectorAll(".family-portrait").length'),4);
  await until('document.activeElement.matches(".family-portrait[aria-pressed=true]")');
  await evaluate('document.querySelector("[data-character=mom]").focus()');
  await until('document.querySelector("[data-character=mom]").getAttribute("aria-pressed") === "true"');
  assert.equal(await evaluate('document.querySelector(".family-portrait[aria-pressed=true]").dataset.character'), 'mom');
  assert.match(await evaluate('document.querySelector(".departure-preview").textContent'), /火球.*高处/);
  assert.equal(await evaluate('document.querySelector(".family-page [data-gamepad-settings]")'), null);
  await writeFile(join(profile,'characters.png'),(await capture()).toPNG());
  await evaluate('document.querySelector(".character-depart-action").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
  assert.equal(await evaluate('document.querySelectorAll(".reward-panel").length'),0);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.lives'),5);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.hp'),110);
  // 顶部只留一条提醒，不再铺一排房间节点。
  await until('!!document.querySelector(".room-hud-path p")');
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.rooms.roomId'),0);
  await wait(600);
  await checkKeyHints();
  await writeFile(join(profile, 'room.png'), (await capture()).toPNG());
  const portrait = { width: 390, height: 740 };
  wc.enableDeviceEmulation({ screenPosition: 'desktop', screenSize: portrait, viewSize: portrait, scale: 1 });
  try {
    // 切换设备尺寸时窗口可能失焦，暂停菜单会隐藏触屏操作。
    await wait(250);
    if (await evaluate('document.querySelector(".platform-game")?.dataset.gameStatus === "paused"')) {
      win.focus(); wc.focus();
      await evaluate('document.querySelector("[data-gamepad-resume]").click()');
    }
    await until('document.querySelector(".room-touch .touch-jump")?.offsetHeight === 48');
    await writeFile(join(profile, 'room-portrait.png'), (await capture()).toPNG());
    const buttons = await evaluate('Array.from(document.querySelectorAll(".room-touch button"), b => b.getBoundingClientRect().toJSON())');
    assert.ok(buttons.length >= 5 && buttons.every(b => b.width > 0 && b.left >= 0 && b.right <= portrait.width && b.top >= portrait.height - 57), '窄屏按键应在落脚点下方 ' + JSON.stringify(buttons));
  } finally {
    wc.disableDeviceEmulation();
  }
  if (!await evaluate('!!document.querySelector(".pause-book")')) await evaluate('document.querySelector("[aria-label=暂停探险]").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "paused"');
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".pause-actions button"), button => button.textContent.trim())'), ['换世界', '重新开始', '回首页', '选项']);
  assert.equal(await evaluate('document.activeElement.dataset.pauseAction'), 'resume');
  // 模拟本机存档写满。离开关卡的两个入口都必须留在画册里，让孩子可以重试。
  await evaluate(`(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'garden-active-adventure-v1') throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    try {
      document.querySelector('[data-pause-action=worlds]').click();
      document.querySelector('[data-pause-action=garden]').click();
    } finally { Storage.prototype.setItem = setItem; }
  })()`);
  await until('!!document.querySelector(".pause-book [role=alert]")');
  await evaluate('document.querySelector("[data-pause-action=options]").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "options"');
  await writeFile(join(profile, 'game-options.png'), (await capture()).toPNG());
  await evaluate('document.querySelector(".home-options .home-back").click()');
  await until('document.activeElement.dataset.pauseAction === "options"');
  await evaluate('document.querySelector("[data-gamepad-resume]").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
  for (const keyCode of ['Q','K','L','J']) {
    wc.sendInputEvent({ type:'keyDown', keyCode });
    wc.sendInputEvent({ type:'keyUp', keyCode });
  }
  assert.equal(await evaluate('document.querySelector(".platform-game").dataset.gameStatus'), 'playing');
  // 沿左岸先往右上走，转向右到藤下。前摆再跳，落到对岸并吃到宝物。
  app.focus({steal:true}); win.show(); win.focus(); wc.focus();
  await until('document.hasFocus()');
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Right' });
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Up' });
  try {
    const x = 'JSON.parse(document.querySelector(".platform-game").dataset.playerPositions)[0].x';
    function jump() {
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
    }
    await until(x + ' >= 9');
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Up' });
    await until(x + ' >= 16');
    jump();
    // 前摆到对岸时立即松藤，截图和磁盘写入不能占用出手时间。
    await until(x + ' > 31');
    jump();
    await writeFile(join(profile, 'vine.png'), (await capture()).toPNG());
    await until(x + ' >= 34');
    await until('Number(document.querySelector(".score-total")?.textContent) > 0');
  } finally {
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Up' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Right' });
  }
  assert.ok(Number(await evaluate('document.querySelector(".score-total").textContent')) > 0, 'Real gameplay must collect a treasure: ' + await evaluate('JSON.stringify(document.querySelector(".platform-game").dataset)'));
  await writeFile(join(profile, 'playing.png'), (await capture()).toPNG());
  win.minimize();
  const minimized = await new Promise(resolve => {
    if (win.isMinimized()) return resolve(true);
    const timer = setTimeout(() => resolve(win.isMinimized()), 3000);
    win.once('minimize', () => { clearTimeout(timer); resolve(true); });
  });
  if (minimized) { assert.equal(win.isMinimized(), true); win.restore(); }
  else console.warn('这个系统环境没有可用的窗口服务器，最小化无效，跳过最小化检查');
  win.focus(); await wait(500);
  await evaluate('window.gardenDesktop.setWindowMode("maximized")'); assert.equal(win.isMaximized(),true); assert.equal(win.isFullScreen(),false);
  await evaluate('window.gardenDesktop.setWindowMode("windowed")'); assert.equal(win.isMaximized(),false);
  // 最小化会自动暂停，恢复窗口后也要由玩家主动继续。
  if (await evaluate('document.querySelector(".platform-game").dataset.gameStatus === "playing"')) {
    if (!await evaluate('!!document.querySelector(".pause-book")')) await evaluate('document.querySelector("[aria-label=暂停探险]").click()');
  }
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "paused"');
  await evaluate('document.querySelector("[data-pause-action=garden]").click()');
  await until('!!document.querySelector(".home-play")');
  const readRun = () => evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1"))');
  const completed = await readRun();
  assert.equal(completed.state.survival.character, 'mom', '离开地图时保存所选人物');
  const map = buildCourseWorld(completed.run.seed, COURSE_LEVELS[0]);
  // 这里验证通关后的人物与血量继承，载入已经打赢首领、刚到终点旗的局面。
  const { bossId } = map.bossArenas[0];
  Object.assign(completed.state.enemies[bossId - 1], { hp: 0, isDefeated: true, isDormant: false });
  completed.state.defeatedIds.push(bossId);
  Object.assign(completed.state.players[0], {
    safeId: map.finish.id, safeX: map.finish.x, painted: { ...map.finish.painted, bells: [] },
  });
  Object.assign(completed.state.survival, { hp: 68, attacks: 3 });
  completed.state.adventure.rainbowRemaining = 12;
  await evaluate("localStorage.setItem('garden-active-adventure-v1'," + JSON.stringify(JSON.stringify(completed)) + ")");
  await new Promise(resolve => { wc.once('did-finish-load',resolve); wc.reload(); });
  await until('!!document.querySelector(".home-play")');
  await evaluate('document.querySelector(".home-play").click()');
  await until('!!document.querySelector("[data-gamepad-resume]")');
  await evaluate('document.querySelector("[data-gamepad-resume]").click()');
  // 存档恢复到森林终点旗，仍须主动沿路走出。
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Right' });
  try {
    await until('document.querySelector(".platform-game")?.dataset.gameStatus === "completed"');
  } finally {
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Right' });
  }
  assert.equal((await readRun()).state.survival.character, 'mom', '恢复地图后保留人物');
  assert.equal((await readRun()).state.journey.pending, null);
  await evaluate('document.querySelector(".adventure-menu-actions .primary-button").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
  const { state: carried } = await readRun();
  assert.equal(carried.levelId, COURSE_LEVELS[1].id);
  assert.equal(carried.survival.character, 'mom');
  assert.equal(carried.survival.hp, 68);
  assert.equal(carried.survival.attacks, 0);
  assert.ok(carried.adventure.rainbowRemaining > 10 && carried.adventure.rainbowRemaining <= 12);
  if (!await evaluate('!!document.querySelector(".pause-book")')) await evaluate('document.querySelector("[aria-label=暂停探险]").click()');
  await evaluate('document.querySelector("[data-pause-action=garden]").click()');
  await until('!!document.querySelector(".home-play")');
  const fallen = await readRun();
  const flag = buildCourseWorld(fallen.run.seed, COURSE_LEVELS[1]).platforms.find(p => p.id && p.isCheckpoint);
  Object.assign(fallen.state.survival, { lives: 2, hp: 0, phase: 'fallen' });
  fallen.state.revival = { platformId: flag.id, offsetX: 0 };
  fallen.state.checkpointId = flag.id;
  await evaluate(`localStorage.setItem('garden-active-adventure-v1',${JSON.stringify(JSON.stringify(fallen))})`);
  await new Promise(resolve => { wc.once('did-finish-load',resolve); wc.reload(); }); await until('!!document.querySelector(".home-play")');
  await evaluate('document.querySelector(".home-play").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "fallen"');
  assert.equal(await evaluate('document.querySelector(".adventure-menu-actions .primary-button").textContent'),'继续');
  await writeFile(join(profile,'life-lost.png'),(await capture()).toPNG());
  await evaluate('document.querySelector(".adventure-menu-actions .primary-button").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"');
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.hp'),110);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.lives'),2);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.players[0].safeX'),flag.x);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.players[0].safeId'),flag.id);
  if (!await evaluate('!!document.querySelector(".pause-book")')) await evaluate('document.querySelector("[aria-label=暂停探险]").click()');
  await evaluate('document.querySelector("[data-pause-action=garden]").click()');
  await until('!!document.querySelector(".home-play")');
  const over = await readRun();
  Object.assign(over.state.survival, { lives: 0, hp: 0, phase: 'over' });
  await evaluate(`localStorage.setItem('garden-active-adventure-v1',${JSON.stringify(JSON.stringify(over))})`);
  await new Promise(resolve => { wc.once('did-finish-load',resolve); wc.reload(); }); await until('!!document.querySelector(".home-play")');
  await evaluate('document.querySelector(".home-play").click()');
  await until('document.querySelector(".platform-game")?.dataset.gameStatus === "ended"');
  await writeFile(join(profile,'zero-life.png'),(await capture()).toPNG());
  requestClose();
}
