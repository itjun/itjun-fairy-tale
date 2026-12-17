import { registerGamepadPlayer } from '../input/gamepad.js';

const directions = ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyJ'];
export function controls() {
  const held = new Set();
  const touch = {};
  let pad;
  function release() {
    held.clear();
    pad = null;
    touch.x = touch.y = 0;
    touch.attack = false;
  }
  function read() {
    const key = (a, b) => Number(held.has(a) || held.has(b));
    return {
      x: touch.x || key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') || pad?.direction || 0,
      y: touch.y || key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp') || -pad?.vertical || 0,
      attack: touch.attack || held.has('KeyJ') || pad?.actions.has('attack'),
    };
  }
  function listen(state, act, unlock) {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const isActive = () => state.phase === 'playing';
    window.addEventListener(
      'keydown',
      event => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        if (['Escape', 'KeyP'].includes(event.code) && (isActive() || state.phase === 'paused')) {
          event.preventDefault();
          if (!event.repeat) act(isActive() ? 'pause' : 'resume');
        } else if (isActive() && directions.includes(event.code)) {
          event.preventDefault();
          if (!event.repeat) {
            held.add(event.code);
            unlock();
          }
        }
      },
      options,
    );
    window.addEventListener('keyup', e => held.delete(e.code), options);
    const unregister = registerGamepadPlayer({
      isActive,
      release,
      pause: () => {
        if (isActive()) act('pause');
      },
      input(value) {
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
