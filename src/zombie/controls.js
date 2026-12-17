import { registerGamepadPlayer } from '../input/gamepad.js';

const directions = [
  'KeyA',
  'KeyD',
  'KeyS',
  'KeyW',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyJ',
  'Space',
  'KeyR',
];
export function controls() {
  const held = new Set();
  const touch = {};
  let pad,
    drag = 0,
    isTurning = false,
    isMouseDown = false,
    isJumpQueued = false;
  function release() {
    held.clear();
    pad = null;
    touch.x = touch.y = 0;
    touch.attack = touch.jump = isTurning = isMouseDown = isJumpQueued = false;
    drag = 0;
  }
  function read() {
    const delta = drag,
      jump = isJumpQueued;
    drag = 0;
    isJumpQueued = false;
    const key = (a, b) => Number(held.has(a) || held.has(b));
    return {
      x: touch.x || key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') || pad?.direction || 0,
      y: touch.y || key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp') || -pad?.vertical || 0,
      jump: !!(jump || touch.jump || held.has('Space') || pad?.actions.has('confirm')),
      turn: (pad?.turn || 0) * 2.7,
      drag: delta,
      reset: held.has('KeyR') || pad?.resetView,
      attack: isMouseDown || touch.attack || held.has('KeyJ') || pad?.actions.has('attack'),
    };
  }
  function listen(state, act, unlock, canvas) {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const isActive = () => state.phase === 'playing';
    window.addEventListener(
      'keydown',
      event => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        if (['Escape', 'KeyP', 'KeyM'].includes(event.code) && (isActive() || state.phase === 'paused')) {
          event.preventDefault();
          if (!event.repeat) act(isActive() ? 'pause' : 'resume');
        } else if (isActive() && directions.includes(event.code)) {
          event.preventDefault();
          if (!event.repeat) {
            held.add(event.code);
            if (event.code === 'Space') isJumpQueued = true;
            unlock();
          }
        }
      },
      options,
    );
    window.addEventListener('keyup', e => held.delete(e.code), options);
    canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
    // 鼠标两个键可以同时按，转向时无需中断追打。
    canvas.addEventListener(
      'mousedown',
      e => {
        if (!isActive()) return;
        isMouseDown = !!(e.buttons & 1);
        isTurning = !!(e.buttons & 2);
        unlock();
      },
      options,
    );
    window.addEventListener(
      'mousemove',
      e => {
        if (isTurning && e.buttons & 2) drag += e.movementX * 0.007;
      },
      options,
    );
    window.addEventListener(
      'mouseup',
      e => {
        if (e.button === 0) isMouseDown = false;
        if (e.button === 2) isTurning = false;
      },
      options,
    );
    const unregister = registerGamepadPlayer({
      isActive,
      release,
      pause: () => {
        if (isActive()) act('pause');
      },
      input(value) {
        if (value.actions.has('confirm') && !pad?.actions.has('confirm')) isJumpQueued = true;
        if (value.actions.has('interact') && !pad?.actions.has('interact')) {
          act('pause');
          return;
        }
        pad = value;
        if (value.actions.has('attack')) unlock();
      },
    });
    return () => {
      abort.abort();
      unregister();
    };
  }
  return { touch, read, release, listen };
}
