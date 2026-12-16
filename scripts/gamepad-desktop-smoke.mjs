// 由 test-gamepad-desktop.mjs 启动，始终使用独立用户目录。
import { app, BrowserWindow } from 'electron';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { COURSE_WORLDS } from '../shared/courses/catalog.js';
if (!process.env.GARDEN_DESKTOP_PROFILE) throw new Error('手柄测试必须指定隔离目录');
await import('../desktop/main.mjs');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let win;
async function until(check, label) {
  for (let i = 0; i < 150; i++) { if (await check()) return; await wait(100); }
  throw new Error(`等待超时：${label}`);
}
async function run() {
try {
  await app.whenReady();
  await until(() => { win = BrowserWindow.getAllWindows()[0]; return win && !win.webContents.isLoading(); }, '主窗口');
  win.webContents.setBackgroundThrottling(false);
  // 模拟手柄的按下和松开要跨好几帧。只在隔离测试页保持焦点，避免切换应用把一次按键拆开。
  const controller = win.webContents.debugger;
  controller.attach();
  const emulateFocus = enabled => controller.sendCommand('Emulation.setFocusEmulationEnabled', { enabled });
  await emulateFocus(true);
  const evaluate = code => win.webContents.executeJavaScript(code);
  const status = name => () => evaluate(`document.querySelector(".platform-game")?.dataset.gameStatus === "${name}"`);
  async function focusWindow() {
    await until(() => evaluate('document.hasFocus() && !document.hidden'), '测试窗口获得焦点');
  }
  await focusWindow();
  await until(() => evaluate('!!document.querySelector(".home-play")'), '首页');
  const actualPads = await evaluate('[...navigator.getGamepads()].filter(Boolean).map(p=>({name:p.id,mapping:p.mapping}))');
  async function setupPad() {
    await evaluate(`
      window.testPad = { id: 'Xbox Wireless Controller (simulated)', index: 0, connected: true, mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({length:17},()=>({pressed:false,value:0})) };
      window.testPads = [testPad];
      window.padSamples = []; window.padFocusEvents = []; window.padFrames = 0;
      for (const name of ['focus','blur','visibilitychange']) window.addEventListener(name,()=>padFocusEvents.push({name,at:performance.now(),focus:document.hasFocus(),hidden:document.hidden}));
      Object.defineProperty(navigator, 'getGamepads', {configurable:true,value:()=>{padFrames++;padSamples.push({at:performance.now(),keys:testPad.buttons.flatMap((b,i)=>b.pressed?[i]:[]),focus:document.hasFocus(),hidden:document.hidden});if(padSamples.length>60)padSamples.shift();return testPads;}});
      window.testWait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
      window.waitPadFrames = async ()=>{
        const start=padFrames,deadline=performance.now()+3000;
        while(padFrames<start+3){if(performance.now()>deadline)throw Error('手柄没有被轮询');await testWait(10);}
        if(!document.hasFocus()){
          while (!document.hasFocus() && performance.now()<deadline) await testWait(20);
          if(!document.hasFocus())throw Error('测试窗口失去焦点');
          const resume=padFrames;
          while (padFrames < resume+3) {
            if (performance.now()>deadline) throw Error('手柄恢复轮询超时');
            await testWait(10);
          }
        }
      };
      window.tap = async index=>{
        await waitPadFrames();
        testPad.buttons[index]={pressed:true,value:1};
        try{await waitPadFrames();}finally{testPad.buttons[index]={pressed:false,value:0};}
        await waitPadFrames();
      };
      const isShown = node=>!node.closest('[inert],[hidden],[aria-hidden="true"]')&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
      const center = node=>{const rect=node.getBoundingClientRect();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};};
      const selectable='button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled):not([type=hidden]):not([type=file]),[data-gamepad-canvas]';
      // 根据布局找一条方向键路线，只发送真实手柄按键，不直接 focus/click。
      // 每步重算，因为滚动、选中样式和动态按钮会改变位置。
      window.reach = async (selector, label)=>{
        for(let i=0;i<60;i++){
          const scope=[...document.querySelectorAll('[role=dialog],dialog[open]')].filter(isShown).at(-1)||[...document.querySelectorAll('.app-shell,.home-page,.home-menu,.mini-game,.score-screen')].filter(isShown).at(-1);
          const items=[...scope.querySelectorAll(selectable)].filter(isShown),target=items.find(node=>node.matches(selector) && (!label || node.textContent === label));
          if(!target)throw Error('页面上没有可用的 '+(label || selector));
          const active=document.activeElement;
          if(active===target)return;
          if(active.hasAttribute('data-gamepad-canvas')){await tap(1);continue;}
          if(!items.includes(active)){await tap(13);continue;}
          const queue=[{node:active,path:[]}],seen=new Set([active]);let path;
          for(let n=0;n<queue.length&&!path;n++){
            const {node,path:steps}=queue[n],from=center(node);
            for(const [key,horizontal,sign] of [[12,false,-1],[13,false,1],[14,true,-1],[15,true,1]]){
              if(horizontal&&node.matches('input,select'))continue;
              let next,score=Infinity;
              for(const candidate of items){
                const point=center(candidate),dx=point.x-from.x,dy=point.y-from.y,forward=(horizontal?dx:dy)*sign,sideways=Math.abs(horizontal?dy:dx);
                const value=forward+sideways*2.5;
                if(forward>2&&value<score){next=candidate;score=value;}
              }
              if(!next||seen.has(next))continue;
              const route=[...steps,key];if(next===target){path=route;break;}
              seen.add(next);if(!next.hasAttribute('data-gamepad-canvas'))queue.push({node:next,path:route});
            }
          }
          if(!path)throw Error('方向键无法到达 '+selector+'，当前 '+active.textContent.trim().slice(0,20));
          await tap(path[0]);
        }
        throw Error('方向键走不到 '+selector);
      };
      window.choose = async selector=>{
        await reach(selector);
        if(!document.activeElement.matches('input,select,[data-gamepad-canvas]'))await tap(0);
      };
      window.chooseHome = async label=>{
        await reach('.home-navigation button', label);
        await tap(0);
      };
      void 0;
    `);
    await evaluate('waitPadFrames()');
  }
  await setupPad();
  await evaluate('choose(".home-play")');
  await until(() => evaluate('!!document.querySelector(".atlas-sheet")'), '选地图');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Left' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Left' });
  await until(() => evaluate('document.documentElement.dataset.inputMode === "keyboard"'), '选地图切到键盘');
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".atlas-page button kbd")).filter(key => key.checkVisibility()).map(key => key.textContent)'), ['B', 'A'], '用键盘也能看见返回和确认的手柄键');
  const themes = await evaluate('Array.from(document.querySelectorAll("[data-world]"), button => button.dataset.world)');
  assert.equal(themes.length, COURSE_WORLDS.length, '地图上的地标数量和实际清单一致');
  for (const theme of themes) {
    await evaluate(`reach("[data-world=${theme}]")`);
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-pressed")'), 'true', theme);
    assert.ok(await evaluate('document.activeElement.querySelector(".atlas-marker svg")?.checkVisibility()'), '方向图标跟随当前地标');
  }
  await evaluate('choose("[data-world=snow]")');
  await until(() => evaluate('!!document.querySelector(".family-grid")'), '北方雪山进入跳台选角');
  await evaluate('tap(1)');
  await until(() => evaluate('document.activeElement?.dataset.world === "snow"'), '从选角返回地图并保持雪山焦点');
  await evaluate('choose("[data-world=rainbow]")');
  await until(() => evaluate('!!document.querySelector(".family-grid")'), '选角');
  const weapons = { dad: '雪花', mom: '火球', sister: '飞来骨', little: '小月亮' };
  await until(() => evaluate('Array.from(document.querySelectorAll(".portrait-weapon img")).filter(img => img.checkVisibility() && img.naturalWidth).length === 4'), '四把武器图标同时可见');
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".portrait-weapon strong"), item => item.textContent)'), Object.values(weapons));
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".portrait-weapon small"), item => item.textContent)'), [27, 18, 30, 24].map(damage => `基础伤害 ${damage} 点`));
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".portrait-rate"), item => item.textContent)'), ['0.45','0.30','0.55','0.40'].map(seconds => `每 ${seconds} 秒一发`));
  const positions = await evaluate('Array.from(document.querySelectorAll(".family-portrait"), item => [item.offsetLeft, item.offsetTop])');
  assert.equal(new Set(positions.map(([x]) => x)).size, 2, '四人分成两列');
  assert.equal(new Set(positions.map(([, y]) => y)).size, 2, '四人分成两行');
  for (const [id, name] of Object.entries(weapons)) {
    await evaluate(`reach("[data-character=${id}]")`);
    assert.equal(await evaluate('document.querySelector(".family-grid [aria-pressed=true]").dataset.character'), id);
    assert.equal(await evaluate('document.querySelector(".family-grid [aria-pressed=true] .portrait-weapon strong").textContent'), name);
  }
  await evaluate('tap(3)');
  assert.equal(await evaluate('!!document.querySelector(".starter-picker,.loadout-options")'), false);
  assert.match(await evaluate('document.querySelector(".departure-preview").textContent'), /小月亮.*5 条命/);
  await evaluate('choose("[data-character=sister]")');
  await until(() => evaluate('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"'), '开始探险');
  await focusWindow(); // 手柄输入要求窗口有焦点，失焦时按键一律不响应
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-active-adventure-v1")).state.survival.character'), 'sister');
  if (process.env.GARDEN_GAMEPAD_CASE === 'navigation') {
    console.log('六个世界、四人选角和直接出发通过');
    app.exit(0); return;
  }
  const before = await evaluate('JSON.parse(document.querySelector(".platform-game").dataset.playerPositions)[0]');
  await evaluate('testPad.axes[0]=0.6;testPad.buttons[0]={pressed:true,value:1};testPad.buttons[7]={pressed:true,value:1}');
  await wait(400);
  const after = await evaluate('JSON.parse(document.querySelector(".platform-game").dataset.playerPositions)[0]');
  assert.ok(after.x > before.x, '左摇杆实际移动角色'); assert.ok(after.y > before.y, 'A 实际跳跃');
  await evaluate('testPad.axes[0]=0;testPad.buttons[0]={pressed:false,value:0};testPad.buttons[7]={pressed:false,value:0}');
  await wait(100);
  assert.equal(await evaluate('document.documentElement.dataset.inputMode'), 'gamepad');
  const padKeys = await evaluate('Array.from(document.querySelectorAll(".room-hud .pad-key"), key => key.textContent)');
  assert.ok(padKeys.includes('X') && !padKeys.includes('Y') && !padKeys.includes('View'));
  for (const key of [1,3,4,5,8]) {
    await evaluate('tap(' + key + ')');
    assert.equal(await status('playing')(), true);
    assert.match(await evaluate('document.querySelector(".room-hud-keys").innerText'), /飞来骨/);
  }
  await evaluate('tap(9)');
  await until(status('paused'), 'Menu 暂停');
  assert.equal(await evaluate('document.activeElement.matches("[data-gamepad-resume]")'), true, '暂停时光标已在继续上');
  await evaluate('tap(0)');
  await until(status('playing'), '已高亮的继续按钮按一次 A 就继续');
  await evaluate('tap(9)');
  await until(status('paused'), '再次暂停');
  await evaluate('choose("[data-pause-action=options]")');
  await until(status('options'), '暂停里打开选项');
  await evaluate('tap(5)');
  await until(() => evaluate('!!document.querySelector(".platform-game .gamepad-settings")'), 'RB 换到手柄分类');
  await evaluate('tap(1)');
  await until(() => evaluate('document.activeElement.dataset.pauseAction === "options"'), 'B 返回暂停并选中选项');
  await evaluate('tap(1)');
  await until(status('playing'), 'B 继续');
  await evaluate('testPad.axes[0]=1'); await wait(100);
  await evaluate('testPads=[]');
  await until(() => evaluate('document.querySelector(".platform-game")?.dataset.gameStatus === "paused"'), '断连暂停');
  const stopped = await evaluate('document.querySelector(".platform-game").dataset.playerPositions');
  await evaluate('testPads=[testPad];testPad.buttons[0]={pressed:true,value:1}'); await wait(350);
  assert.equal(await evaluate('document.querySelector(".platform-game").dataset.gameStatus'), 'paused', '按住键重连不能自动继续');
  assert.equal(await evaluate('document.querySelector(".platform-game").dataset.playerPositions'), stopped, '暂停后不残留移动');
  await evaluate('testPad.axes[0]=0;testPad.buttons[0]={pressed:false,value:0}');await wait(150);
  await evaluate('tap(9)');
  await until(() => evaluate('document.querySelector(".platform-game")?.dataset.gameStatus === "playing"'), '重连后手动继续');
  // 此处必须真的失焦，验证游戏收到浏览器的失焦事件后暂停。
  const eventStart = await evaluate('padFocusEvents.length');
  await emulateFocus(false);
  if (win.isFocused()) win.blur();
  // macOS 可能在下一帧前就把焦点交还给游戏，检查事件发生时记录的状态。
  await until(() => evaluate(`padFocusEvents.slice(${eventStart}).some(event => event.name === 'blur' && !event.focus)`), '窗口已失焦');
  await until(() => evaluate('document.querySelector(".platform-game")?.dataset.gameStatus === "paused"'), '失焦暂停');
  await emulateFocus(true);
  await focusWindow();
  await evaluate('waitPadFrames()');
  assert.ok(await status('paused')(), '重新获得焦点后仍应等待手动继续');
  await evaluate('choose("[data-pause-action=garden]")');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '回到主菜单');
  await evaluate('chooseHome("选项")');
  await until(() => evaluate('!!document.querySelector(".home-options")'), '选项页');
  await evaluate('tap(5)');
  await until(() => evaluate('!!document.querySelector(".gamepad-settings")'), 'RB 换到手柄设置');
  await evaluate('choose(".gamepad-settings button[aria-pressed]")');
  assert.equal(await evaluate('document.querySelector(".gamepad-settings button[aria-pressed]").getAttribute("aria-pressed")'), 'false');
  await evaluate('choose("input[aria-label=摇杆死区]")');
  await evaluate('tap(15)');
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("garden-gamepad-settings-v1")).deadzone'), 0.24, '摇杆调整持久化设置');
  await evaluate('tap(1)');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '返回首页');
  // 存档分类：备份和恢复都在应用里点，不弹系统文件窗口。
  await evaluate('chooseHome("选项")');
  await until(() => evaluate('!!document.querySelector(".home-options")'), '再进选项页');
  // 选项页记着上次停在哪一类，所以一类一类翻到存档为止。
  for (let i = 0; i < 5 && !await evaluate('!!document.querySelector(".garden-backup")'); i++) await evaluate('tap(5)');
  await until(() => evaluate('!!document.querySelector(".garden-backup")'), 'RB 换到存档分类');
  await evaluate('choose(".garden-backup .quiet-button")');
  await until(() => evaluate('document.querySelectorAll(".garden-backup .quiet-button").length === 2'), '手柄备份一份');
  await evaluate('choose(".garden-backup .quiet-button:nth-of-type(2)")');
  await until(() => evaluate('document.querySelector(".garden-backup-note").textContent.startsWith("恢复好了")'), '手柄恢复备份');
  await focusWindow();
  await evaluate('tap(1)');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '从存档返回首页');
  await evaluate('chooseHome("成绩本")');
  await until(() => evaluate('!!document.querySelector(".score-summary")'), '成绩本加载');
  await evaluate('choose(".score-presets button:last-child")');
  await until(() => evaluate('!!document.querySelector(".score-summary")'), '全部成绩');
  await evaluate('choose(".score-date-range select")'); await evaluate('tap(15)');
  assert.equal(await evaluate('document.querySelector(".score-date-range select").selectedIndex'), 1, '手柄切换关卡筛选');
  await evaluate('tap(14)');
  await until(() => evaluate('!!document.querySelector(".score-stepper")'), '成绩曲线');
  await evaluate('tap(5)');
  assert.equal(await evaluate('document.querySelector(".score-stepper [role=status]").textContent.includes("第 1 /")'), true, 'RB 查看成绩曲线点');
  await evaluate('choose("select[aria-label=曲线查看方式]")'); await evaluate('tap(15)');
  assert.equal(await evaluate('document.querySelector("select[aria-label=曲线查看方式]").value'), 'daily', '手柄切换每日平均');
  await evaluate('tap(1)');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '成绩本返回首页');
  await evaluate('chooseHome("画展")');
  await until(() => evaluate('!!document.querySelector(".home-gallery")'), '画展');
  const galleryPage = await evaluate('parseInt(document.querySelector(".gallery-controls span").textContent)');
  await evaluate('tap(5)');
  assert.equal(await evaluate('parseInt(document.querySelector(".gallery-controls span").textContent)'), galleryPage % 11 + 1, 'RB 翻原画');
  await evaluate('tap(4)');
  assert.equal(await evaluate('parseInt(document.querySelector(".gallery-controls span").textContent)'), galleryPage, 'LB 回到上一幅');
  await evaluate('tap(1)');
  await evaluate('chooseHome("选项")');
  await evaluate('choose(".home-options-categories button:nth-child(3)")');
  for (const [mode, check] of [
    ['windowed', () => !win.isFullScreen() && !win.isMaximized()],
    ['maximized', () => !win.isFullScreen() && win.isMaximized()],
    ['fullscreen', () => win.isFullScreen()],
    ['windowed', () => !win.isFullScreen() && !win.isMaximized()],
  ]) {
    const changesFullscreen = win.isFullScreen() !== (mode === 'fullscreen');
    const button = `.window-mode-row button[value=${mode}]`;
    await evaluate(`choose(${JSON.stringify(button)})`);
    await until(() => check() && evaluate(`document.querySelector(${JSON.stringify(button)})?.getAttribute("aria-pressed") === "true"`), `手柄选择显示模式 ${mode}`);
    // macOS 切换桌面空间时，窗口模式会先于焦点稳定下来。
    if (changesFullscreen && process.platform === 'darwin') await wait(700);
    await focusWindow();
  }
  await evaluate('tap(1)');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '窗口设置返回首页');
  await evaluate('chooseHome("跳台画册")');
  await until(() => evaluate('!!document.querySelector(".home-album")'), '画册');
  const albumPage = 'document.querySelector(".album-pages [aria-pressed=true]").getAttribute("aria-label")';
  assert.equal(await evaluate(albumPage), '第 1 页 爱心花园');
  // 第一次打开要解码十几张原画，等画面稳住再按，免得短按落在卡住的那一帧里。
  await until(() => evaluate('Array.from(document.querySelectorAll(".home-album img")).every(image => image.complete && image.naturalWidth > 0)'), '画册图片');
  await wait(300);
  await evaluate('tap(5)');
  assert.equal(await evaluate(albumPage), '第 2 页 绿色小城堡', 'RB 翻到下一页');
  await evaluate('tap(4)');
  assert.equal(await evaluate(albumPage), '第 1 页 爱心花园', 'LB 翻回来');
  await evaluate('tap(1)');
  await until(() => evaluate('!!document.querySelector(".home-play")'), '画册 B 返回');
  await evaluate("window.addEventListener('garden:prepare-close', event => event.preventDefault(), { once: true })");
  await evaluate('chooseHome("关闭当前进程")');
  await until(() => evaluate('!!document.querySelector(".close-failed-page")'), '首页退出遇到保存失败时保留游戏');
  await evaluate('tap(0)');
  await until(() => evaluate('!document.querySelector(".close-failed-page")'), '留在游戏');
  console.log(JSON.stringify({ result: 'passed', actualPads, tests: ['六世界选图和四人选角', '单键攻击和跳跃', '旧快捷键不再打开菜单', '暂停和重连', '选项、备份、画册、画展和成绩', '首页退出与保存失败保护'], before, after }));
  app.exit(0);
} catch (error) {
  console.error(error);
  if (win && !win.isDestroyed()) {
    console.error('手柄失败现场', await win.webContents.executeJavaScript('JSON.stringify({focus:document.hasFocus(),hidden:document.hidden,active:document.activeElement?.outerHTML.slice(0,300),page:document.body.innerText.slice(0,700),events:window.padFocusEvents,samples:window.padSamples?.slice(-15)})'));
    await writeFile(join(process.env.GARDEN_DESKTOP_PROFILE,'failure.png'),(await win.webContents.capturePage()).toPNG());
  }
  app.exit(1);
}

}
run();
