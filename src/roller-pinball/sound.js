// 《滚滚弹珠城》本地 Web Audio 2A03 风格离线音效与 5 首轻快主题/BOSS 配乐

const _ = null;
const H = '=';

export const PINBALL_TRACKS = Object.freeze([
  {
    id: 'theme1',
    name: '磁力画板乐园',
    root: 261.63,
    stepMs: 138,
    leadWave: 'square',
    melody: [
      0, 4, 7, 12, 11, 7, 9, _, 7, 4, 5, 7, 4, _, _, _,
      2, 5, 9, 12, 11, 9, 7, _, 5, 4, 2, 4, 0, _, _, _,
    ],
    bass: [
      0, _, 7, _, 4, _, 7, _, -3, _, 4, _, 0, _, 7, _,
      -10, _, -3, _, -5, _, 2, _, -5, _, 2, _, 0, _, 7, _,
    ],
  },
  {
    id: 'theme2',
    name: '积木弹跳谷',
    root: 293.66,
    stepMs: 130,
    leadWave: 'square',
    melody: [
      0, 7, 4, 7, 12, _, 11, 9, 7, 9, 11, 7, 4, _, _, _,
      5, 9, 12, 14, 12, _, 9, 7, 5, 4, 2, 7, 0, _, _, _,
    ],
    bass: [
      0, 12, 0, 12, 4, 16, 4, 16, -5, 7, -5, 7, 0, 7, 0, _,
      -7, 5, -7, 5, -5, 7, -5, 7, -7, 5, -5, 7, 0, _, 12, _,
    ],
  },
  {
    id: 'theme3',
    name: '星光传送站',
    root: 329.63,
    stepMs: 126,
    leadWave: 'triangle',
    melody: [
      0, 3, 7, 12, 10, 7, 5, _, 3, 5, 7, 10, 12, _, _, _,
      15, 12, 10, 7, 8, 7, 5, _, 3, 2, 0, 3, 7, H, _, _,
    ],
    bass: [
      0, _, 7, _, -2, _, 5, _, -4, _, 3, _, 0, _, 7, _,
      3, _, 10, _, -4, _, 3, _, -2, _, 5, _, 0, _, 7, _,
    ],
  },
  {
    id: 'theme4',
    name: '彩虹弹珠塔',
    root: 349.23,
    stepMs: 122,
    leadWave: 'square',
    melody: [
      0, 4, 7, 9, 12, 14, 12, 9, 7, 9, 12, 7, 4, _, 7, _,
      5, 9, 12, 16, 14, 12, 11, 9, 7, 5, 4, 2, 0, H, _, _,
    ],
    bass: [
      0, _, 7, _, 9, _, 12, _, 4, _, 11, _, 0, _, 7, _,
      -7, _, 0, _, -5, _, 2, _, -5, _, 7, _, 0, _, 12, _,
    ],
  },
  {
    id: 'boss',
    name: '弹珠大魔王',
    root: 220.0,
    stepMs: 112,
    leadWave: 'sawtooth',
    melody: [
      0, 0, 3, 6, 7, _, 6, 3, 0, 3, 7, 10, 12, _, 10, 7,
      5, 5, 8, 11, 12, _, 11, 8, 7, 6, 5, 3, 0, H, _, _,
    ],
    bass: [
      0, 0, 7, 0, 0, 0, 6, 0, 0, 0, 7, 0, 3, 3, 10, 3,
      -7, -7, 0, -7, -5, -5, 2, -5, -5, -6, -7, -9, 0, _, _, _,
    ],
  },
]);

function noteFreq(root, semi) {
  return root * 2 ** (semi / 12);
}

export class PinballSound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.trackIndex = -1;
    this.step = 0;
    this.timer = null;
  }

  ensure() {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.stopMusic();
  }

  tone(freq, dur = 0.08, type = 'square', vol = 0.06, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playMusic(trackIndex) {
    if (!this.enabled) return;
    if (this.trackIndex === trackIndex && this.timer) return;
    this.stopMusic();
    const track = PINBALL_TRACKS[trackIndex] || PINBALL_TRACKS[0];
    this.trackIndex = trackIndex;
    this.step = 0;
    this.timer = window.setInterval(() => {
      if (!this.enabled) return;
      const ctx = this.ensure();
      if (!ctx || ctx.state !== 'running') return;
      const i = this.step % track.melody.length;
      const m = track.melody[i];
      const b = track.bass[i];
      if (typeof m === 'number') {
        this.tone(noteFreq(track.root * 2, m), (track.stepMs / 1000) * 0.85, track.leadWave, 0.032);
      }
      if (typeof b === 'number') {
        this.tone(noteFreq(track.root, b), (track.stepMs / 1000) * 0.9, 'triangle', 0.038);
      }
      this.step++;
    }, track.stepMs);
  }

  stopMusic() {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.trackIndex = -1;
  }

  playEvent(ev) {
    if (!this.enabled || !ev) return;
    switch (ev.type) {
      case 'launch':
        this.tone(330, 0.09, 'square', 0.06, 660);
        break;
      case 'paddle':
        this.tone(392, 0.06, 'triangle', 0.07, 523);
        break;
      case 'powerBounce':
        this.tone(523, 0.1, 'square', 0.075, 880);
        break;
      case 'wall':
        this.tone(240, 0.04, 'triangle', 0.045, 190);
        break;
      case 'brickHit':
        this.tone(440, 0.055, 'square', 0.055, 360);
        break;
      case 'brickBreak': {
        const semi = Math.min(14, (ev.combo || 1) - 1);
        this.tone(noteFreq(523.25, semi), 0.075, 'square', 0.065);
        break;
      }
      case 'explode':
        this.tone(180, 0.18, 'sawtooth', 0.085, 58);
        break;
      case 'clang':
        this.tone(920, 0.05, 'triangle', 0.05, 760);
        break;
      case 'bumper':
        this.tone(784, 0.09, 'sine', 0.08, 1175);
        break;
      case 'portal':
        this.tone(480, 0.14, 'sine', 0.07, 960);
        break;
      case 'powerup':
        this.tone(523, 0.07, 'square', 0.06, 784);
        window.setTimeout(() => this.tone(784, 0.09, 'square', 0.06, 1046), 65);
        break;
      case 'coopCombo':
        this.tone(587, 0.08, 'square', 0.07, 880);
        window.setTimeout(() => this.tone(880, 0.12, 'square', 0.07, 1318), 70);
        break;
      case 'shieldBounce':
        this.tone(310, 0.14, 'triangle', 0.08, 620);
        break;
      case 'cannon':
        this.tone(680, 0.05, 'square', 0.045, 980);
        break;
      case 'bossWarn':
        this.tone(320, 0.12, 'sawtooth', 0.06, 260);
        break;
      case 'bossHit':
        this.tone(260, 0.09, 'sawtooth', 0.08, 420);
        break;
      case 'bossDefeat':
      case 'stageClear':
        [523, 659, 784, 1046].forEach((f, idx) => {
          window.setTimeout(() => this.tone(f, 0.12, 'square', 0.065), idx * 80);
        });
        break;
      case 'loseLife':
        this.tone(340, 0.18, 'sawtooth', 0.07, 130);
        break;
      case 'join2p':
        this.tone(440, 0.08, 'triangle', 0.07, 880);
        break;
      case 'unlock':
        this.tone(659, 0.1, 'square', 0.06, 988);
        window.setTimeout(() => this.tone(988, 0.12, 'square', 0.06, 1318), 70);
        break;
      case 'unshield':
        this.tone(880, 0.12, 'sine', 0.06, 420);
        break;
      case 'spring':
        this.tone(300, 0.14, 'square', 0.07, 1200);
        break;
      case 'conveyor':
        this.tone(220, 0.05, 'triangle', 0.035, 260);
        break;
      case 'spinner':
        this.tone(520, 0.09, 'triangle', 0.06, 880);
        break;
      case 'regrow':
        this.tone(520, 0.08, 'sine', 0.05, 780);
        break;
      case 'flip':
        this.tone(700, 0.05, 'square', 0.04, 480);
        break;
      default:
        break;
    }
  }

  dispose() {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
