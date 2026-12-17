import { CombatAudio } from '../game/combat-audio.js';
import { COURSE_ATTACKS } from '../game/characters.js';
import { step, command, nightSeconds } from './simulation.js';
import { district, stones, distance } from './town.js';
import { saveTown } from './save.js';
import { loadTown, townView } from './view.js';

const sounds = {
  jump: 'jump',
  ready: 'skill',
  crate: 'block',
  rock: 'block',
  bell: 'tower-chime',
  confetti: 'defeat',
  warning: 'boss-warning',
  heart: 'flower',
  pot: 'block',
  hurt: 'player-hurt',
};
const dt = 1 / 60;
export function hud(s) {
  const zone = district(s.player);
  let message = s.messageTime > 0 ? s.message : '';
  if (!message && !s.player.leap) {
    for (const line of stones) {
      if (line.some(a => distance(a, s.player) < 85)) {
        message = '朝下一块石头跳，一次跳一块！';
      }
    }
  }
  return {
    zone,
    seconds: Math.ceil(nightSeconds - s.elapsed - 1e-8),
    night: s.night,
    hp: s.hp,
    lives: s.lives,
    armor: s.armor,
    stars: s.stars,
    phase: s.phase,
    message,
  };
}

// 一帧内可能结算多次碰撞。遇到选本领、倒下或天亮，立即停止推进时间。
export function run(canvas, state, controls, isSound, update, setError) {
  const audio = isSound ? new CombatAudio() : null;
  const weapon = COURSE_ATTACKS[state.character].kind;
  const abort = new AbortController();
  const options = { signal: abort.signal };
  let view,
    frame,
    last,
    previous,
    stopListening,
    carry = 0,
    saved = state.elapsed,
    isDirty = true;
  function unlock() {
    if (audio?.context?.state !== 'running') audio?.unlock().catch(() => {});
  }
  function sync() {
    const next = hud(state);
    if (!previous || Object.keys(next).some(k => next[k] !== previous[k])) {
      update(next);
      previous = next;
    }
  }
  function save() {
    saved = state.elapsed;
    const isSaved = saveTown(state);
    if (!isSaved) {
      command(state, 'pause');
      controls.release();
      audio?.pause();
      sync();
    }
    setError(isSaved ? '' : 'save');
    return isSaved;
  }
  function transition() {
    controls.release();
    carry = 0;
    last = undefined;
    isDirty = true;
    if (state.phase !== 'playing') audio?.pause();
    if (state.phase === 'dawn') audio?.play('checkpoint');
    if (state.phase === 'fallen' || state.phase === 'over') audio?.play('life-lost');
    sync();
    save();
  }
  function act(action) {
    unlock();
    const before = state.phase;
    command(state, action);
    if (before === state.phase) return;
    transition();
    if (before === 'upgrade') audio?.play('skill');
    if (state.phase === 'playing') canvas.focus({ preventScroll: true });
  }
  function tick(now) {
    if (state.phase === 'playing') {
      carry += Math.min(0.15, (now - (last ?? now)) / 1000);
      last = now;
      const input = carry >= dt ? controls.read() : null;
      while (carry >= dt) {
        const old = state.volleys;
        step(state, input, dt);
        input.drag = 0;
        if (state.volleys > old) audio?.play(weapon + ':fire');
        if (audio)
          for (const e of state.effects) {
            if (e.start !== state.elapsed || !sounds[e.kind]) continue;
            audio.play(e.kind === 'confetti' ? weapon + ':defeat' : sounds[e.kind]);
          }
        carry -= dt;
        if (state.phase !== 'playing') {
          transition();
          break;
        }
      }
      if (state.elapsed - saved >= 3) save();
      sync();
      isDirty = true;
    }
    if (isDirty) {
      view.render(state);
      isDirty = false;
    }
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    if (state.phase === 'playing') {
      command(state, 'pause');
      transition();
    }
  }
  loadTown(state.character)
    .then(images => {
      if (abort.signal.aborted) return;
      view = townView(canvas, images, state.character);
      stopListening = controls.listen(state, act, unlock, canvas);
      if (document.hidden) pause();
      if (state.phase === 'playing') canvas.focus({ preventScroll: true });
      tick(performance.now());
      setError('');
    })
    .catch(error => {
      if (!abort.signal.aborted) {
        console.error(error);
        setError('load');
      }
    });
  window.addEventListener(
    'resize',
    () => {
      isDirty = true;
    },
    options,
  );
  window.addEventListener('blur', pause, options);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause();
    },
    options,
  );
  window.addEventListener('pagehide', save, options);
  window.addEventListener(
    'garden:prepare-close',
    event => {
      if (!save()) event.preventDefault();
    },
    options,
  );
  return {
    act,
    save,
    unlock,
    dispose() {
      abort.abort();
      stopListening?.();
      cancelAnimationFrame(frame);
      view?.dispose();
      audio?.close();
    },
  };
}
