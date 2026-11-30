import { GamepadGate, readXboxPad, nearestControl } from './gamepad-state.js';
import { createFrameClock } from '../frame-clock.js';

const listeners = new Set();
let state = { mode: 'keyboard', context: 'menu', connected: false, name: '', notice: '', vibration: true, deadzone: 0.22, hasBack: false, backLabel: '', shoulder: '' };
try {
  const saved = JSON.parse(localStorage.getItem('garden-gamepad-settings-v1'));
  if (saved) state = { ...state, vibration: saved.vibration !== false, deadzone: Math.max(0.1, Math.min(0.4, Number(saved.deadzone) || 0.22)) };
} catch { /* 设置不可读时使用默认值，游玩不依赖写入成功。 */ }
export const getGamepadState = () => state;
export function subscribeGamepad(listener) { listeners.add(listener); return () => listeners.delete(listener); }
function publish(patch) {
  if (Object.entries(patch).every(([key, value]) => state[key] === value)) return;
  state = { ...state, ...patch };
  document.documentElement.dataset.inputMode = state.mode;
  listeners.forEach(listener => listener());
}
export function setGamepadSettings(patch) {
  publish(patch);
  try { localStorage.setItem('garden-gamepad-settings-v1', JSON.stringify({ vibration: state.vibration, deadzone: state.deadzone })); } catch { publish({ notice: '手柄设置暂未保存，本次仍可使用。' }); }
}
let activePad = null, secondPad = null, secondConnected = false, gameplay = null;
export function registerGamepadPlayer(player) {
  gameplay = player;
  return () => { if (gameplay === player) { player.release(); gameplay = null; } };
}
export function readSecondXboxPad(deadzone = state.deadzone) {
  try {
    const pads = [...(navigator.getGamepads?.() || [])].filter(pad => pad?.connected && pad.mapping === 'standard');
    const pad = pads.find(item => item !== activePad) || null;
    secondPad = pad;
    return { connected: !!pad, input: readXboxPad(pad, deadzone), pad };
  } catch {
    return { connected: false, input: null, pad: null };
  }
}
export function vibrateGamepad(kind = 'hit', playerIndex = 0) {
  if (!state.vibration || state.mode !== 'gamepad' || document.hidden || !document.hasFocus()) return;
  const targetPad = playerIndex === 1 ? secondPad : activePad;
  const actuator = targetPad?.vibrationActuator;
  if (!actuator?.playEffect) return;
  const isHurt = kind === 'hurt';
  try { Promise.resolve(actuator.playEffect('dual-rumble', { duration: isHurt ? 160 : 45, strongMagnitude: isHurt ? 0.45 : 0.08, weakMagnitude: isHurt ? 0.3 : 0.18 })).catch(() => {}); } catch { /* 驱动未提供震动时不影响操作。 */ }
}
function isVisible(node) {
  return !node.closest('[inert], [hidden], [aria-hidden="true"]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
}
const selectable = 'button:not(:disabled), a[href], select:not(:disabled), input:not(:disabled):not([type="hidden"]):not([type="file"]), [data-gamepad-canvas]';
function scopeOfPage() {
  const dialogs = [...document.querySelectorAll('[role="dialog"], dialog[open]')].filter(isVisible);
  return dialogs.at(-1) || [...document.querySelectorAll('.app-shell, .home-page, .home-menu, .mini-game, .score-screen')].filter(isVisible).at(-1) || document.querySelector('#root');
}
function controls(scope) { return [...scope.querySelectorAll(selectable)].filter(isVisible); }
function focus(node) { node?.focus({ preventScroll: true }); node?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function editControl(node, direction) {
  if (!['left', 'right'].includes(direction)) return false;
  const step = direction === 'left' ? -1 : 1;
  if (node?.tagName === 'SELECT') {
    const options = [...node.options].filter(option => !option.disabled);
    const index = options.findIndex(option => option.value === node.value);
    node.value = options[Math.max(0, Math.min(options.length - 1, index + step))]?.value || '';
    node.dispatchEvent(new Event('change', { bubbles: true })); return true;
  }
  if (node?.tagName === 'INPUT' && ['range', 'date', 'number'].includes(node.type)) {
    try { step > 0 ? node.stepUp() : node.stepDown(); } catch { return false; }
    node.dispatchEvent(new Event('input', { bubbles: true })); node.dispatchEvent(new Event('change', { bubbles: true })); return true;
  }
  return false;
}
export function navigate(scope, direction) {
  const items = controls(scope), current = document.activeElement, index = items.indexOf(current);
  if (!items.length) return;
  if (editControl(current, direction)) return;
  if (index < 0) { focus(items[0]); return; }
  if (direction === 'previous' || direction === 'next') { focus(items[(index + (direction === 'next' ? 1 : -1) + items.length) % items.length]); return; }
  const center = node => { const rect = node.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; };
  const next = nearestControl(center(current), items.map(center), direction);
  if (next >= 0) focus(items[next]);
}
function backControl(scope) { return controls(scope).find(node => node.hasAttribute('data-gamepad-back')); }
// B 只关掉当前这一层。必须选的弹窗里没有返回按钮，按 B 不起作用。
function back(scope) { backControl(scope)?.click(); }
function tabsOf(scope) { return [...scope.querySelectorAll('[data-gamepad-tabs]')].find(isVisible); }
// LB、RB 用来翻页、换分类、换难度。页面没有标出来时，仍然逐项走。
function shoulder(scope, direction) {
  const group = tabsOf(scope);
  if (!group) return false;
  const tabs = [...group.querySelectorAll('button:not(:disabled)')].filter(isVisible);
  if (!tabs.length) return false;
  const current = tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true');
  const step = direction === 'next' ? 1 : -1;
  const target = current < 0 ? tabs.at(step > 0 ? -1 : 0) : tabs[(current + step + tabs.length) % tabs.length];
  target.click();
  if (current >= 0) focus(target);
  return true;
}
function describe(scope) {
  const control = backControl(scope), label = control?.getAttribute('data-gamepad-back');
  publish({ hasBack: !!control, backLabel: label && label !== 'true' ? label : '', shoulder: tabsOf(scope)?.getAttribute('data-gamepad-tabs') || '' });
}
function scroll(scope, delta) {
  let node = document.activeElement;
  while (node && scope.contains(node)) {
    if (node.scrollHeight > node.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) { node.scrollTop += delta; return; }
    node = node.parentElement;
  }
  window.scrollBy(0, delta);
}

export function startGamepad() {
  const gate = new GamepadGate(), abort = new AbortController();
  let frame, identity = '', context = null, contextKey = '', isFocused = document.hasFocus(), describedAt = 0;
  const clock = createFrameClock({ maxCatchUpMs: 40 });
  function release() { gameplay?.release(); document.activeElement?.dispatchEvent(new CustomEvent('garden:practice-input', { detail: null })); gate.reset(); }
  function keyboard() { publish({ mode: 'keyboard' }); }
  window.addEventListener('keydown', keyboard, { capture: true, signal: abort.signal });
  window.addEventListener('pointerdown', keyboard, { signal: abort.signal });
  window.addEventListener('blur', () => { isFocused = false; release(); gameplay?.pause(); activePad?.vibrationActuator?.reset?.()?.catch?.(() => {}); }, { signal: abort.signal });
  window.addEventListener('focus', () => { isFocused = true; release(); }, { signal: abort.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); gameplay?.pause(); } }, { signal: abort.signal });
  function tick(time) {
    frame = requestAnimationFrame(tick);
    const dt = clock.delta(time);
    let pads;
    try { pads = [...(navigator.getGamepads?.() || [])].filter(pad => pad?.connected); }
    catch { publish({ notice: '当前环境不能读取手柄，请使用桌面版或本机浏览器。' }); release(); return; }
    const compatible = pads.filter(pad => pad.mapping === 'standard');
    const previous = activePad;
    activePad = compatible.find(pad => `${pad.index}:${pad.id}` === identity) || compatible[0] || null;
    secondPad = compatible.find(pad => pad !== activePad) || null;
    if (gameplay?.isActive() && secondConnected && !secondPad) {
      release(); gameplay?.pause();
      publish({ notice: '2P 手柄已断开，游戏已暂停；重连后手动继续。' });
    }
    secondConnected = !!secondPad;
    const nextIdentity = activePad ? `${activePad.index}:${activePad.id}` : '';
    if (identity !== nextIdentity) {
      if (identity) { release(); gameplay?.pause(); }
      identity = nextIdentity; gate.reset();
      publish({ mode: activePad ? 'gamepad' : 'keyboard', connected: !!activePad, name: activePad?.id || '', notice: activePad ? '手柄已连接，松开按键后即可游玩。' : '手柄已断开，探险已暂停；连接后手动继续。' });
      previous?.vibrationActuator?.reset?.()?.catch?.(() => {});
    } else if (!activePad && pads.length) publish({ notice: '手柄尚未识别为 Xbox 标准布局，请切换到 XInput 模式或用 USB 重新连接。' });
    if (!isFocused || document.hidden || !activePad) return;
    const input = readXboxPad(activePad, state.deadzone), scope = scopeOfPage();
    if (!scope) return;
    const isPlaying = !!gameplay?.isActive();
    const isPractice = !isPlaying && document.activeElement?.hasAttribute('data-gamepad-practice');
    const isStamp = !isPlaying && document.activeElement?.hasAttribute('data-gamepad-stamps');
    const isBindings = scope.dataset.gamepadPage === 'weapon-bindings';
    const key = isPlaying ? 'playing' : isPractice ? 'practice' : isStamp ? 'stamps' : `${document.querySelector('.platform-game')?.dataset.gameStatus || ''}:${scope.dataset.gamepadPage || ''}:${scope.querySelector('h1,h2')?.textContent || ''}`;
    if (context !== scope || contextKey !== key) {
      release(); context = scope; contextKey = key;
      publish({ context: isPlaying ? 'playing' : isPractice ? 'practice' : isStamp ? 'stamps' : isBindings ? 'bindings' : 'menu' });
      describedAt = 0;
    }
    if (!isPlaying && !isBindings && time - describedAt > 250) { describedAt = time; describe(scope); }
    if (isBindings && !input.faceX) input.actions.delete('attack');
    const step = gate.step(input, time);
    if (!step.isReady) return;
    if (
      step.navigation ||
      step.pressed.size ||
      input.scroll ||
      (isPlaying && (Math.abs(input.direction) > 0 || Math.abs(input.vertical) > 0 || input.actions.size > 0)) ||
      (isBindings && Math.hypot(input.stick.x, input.stick.y) >= 0.52)
    )
      publish({ mode: 'gamepad', notice: '' });
    if (isPlaying) {
      // 游玩中 B 不暂停，孩子乱按也不会被打断。
      if (step.pressed.has('pause')) { release(); gameplay.pause(); return; }
      if (step.pressed.has('interact')) { gameplay.interact(); return; }
      const secondInput = secondPad ? readXboxPad(secondPad, state.deadzone) : null;
      gameplay.input(input, secondInput);
      return;
    }
    if (isBindings) {
      scope.dispatchEvent(new CustomEvent('garden:bindings-input', { detail: { stick: input.stick, pressed: step.pressed } }));
      return;
    }
    if ((isPractice || isStamp) && (step.pressed.has('previous') || step.pressed.has('next'))) {
      document.activeElement.dispatchEvent(new CustomEvent('garden:practice-input', { detail: null }));
      navigate(scope, step.pressed.has('next') ? 'next' : 'previous'); gate.reset(); return;
    }
    if (isStamp) {
      const node = document.activeElement;
      node.dispatchEvent(new CustomEvent('garden:canvas-input', { detail: { input, dt, isConfirm: step.pressed.has('confirm') } }));
      if (step.pressed.has('back')) { focus(scope.querySelector('.decorate-toggle')); gate.reset(); }
      return;
    }
    if (isPractice) {
      document.activeElement.dispatchEvent(new CustomEvent('garden:practice-input', { detail: input }));
      if (step.pressed.has('back') || step.pressed.has('pause')) {
        document.activeElement.dispatchEvent(new CustomEvent('garden:practice-input', { detail: null }));
        focus(scope.querySelector('.character-try-row button')); gate.reset();
      }
      return;
    }
    if (['previous', 'next'].includes(step.navigation) && shoulder(scope, step.navigation)) return;
    if (step.navigation) navigate(scope, step.navigation);
    if (input.scroll) scroll(scope, input.scroll * dt * 0.65);
    if (step.pressed.has('back')) { back(scope); return; }
    if (step.pressed.has('spell')) {
      const settings = scope.querySelector('[data-gamepad-settings]');
      if (settings) { settings.click(); return; }
    }
    if (step.pressed.has('pause')) { controls(scope).find(node => node.hasAttribute('data-gamepad-resume'))?.click(); return; }
    if (step.pressed.has('confirm')) {
      // 高亮项就是当前选项，一次 A 即可确认。跨页先松键由 gate 负责；
      // 奖励、补给和死亡弹窗不默认聚焦按钮，第一次 A 仍只定位。
      const target = document.activeElement;
      const items = controls(scope);
      if (!items.includes(target)) { focus(items[0]); return; }
      if (target.hasAttribute('data-gamepad-canvas')) target.dispatchEvent(new CustomEvent('garden:canvas-confirm'));
      else if (!['SELECT', 'INPUT'].includes(target.tagName)) target.click();
    }
  }
  frame = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(frame); abort.abort(); release(); activePad = null; secondPad = null; secondConnected = false; };
}
