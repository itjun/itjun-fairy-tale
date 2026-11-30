// 本地 Web Audio NES 2A03 芯片音色合成：《冒险岛》FC 经典风格 10 首独立 64 步乐曲与全套打击/互动音效。
// 零外部音频依赖，离线即时合成（双脉冲方波 + 三角波低音 + 噪声打击）。

const _ = null;
const H = '=';

export const ISLAND_TRACKS = Object.freeze([
  // 0: 标题热带海岛进行曲
  {
    id: 'title',
    name: '01 标题：热带海岛出发曲',
    root: 261.63, // C4
    steps: [9, 9],
    leadWave: 'square',
    leadVol: 0.055,
    bassWave: 'triangle',
    melody: [
      0, 4, 7, 12, 11, 9, 7, _, 5, 9, 12, 9, 7, H, _, _,
      4, 7, 11, 14, 12, 11, 9, _, 7, 11, 14, 11, 12, H, _, _,
      12, _, 14, 16, 17, 16, 14, 12, 11, _, 12, 14, 12, 9, 7, _,
      5, 7, 9, 11, 12, 14, 12, 11, 12, H, _, _, _, _, _, _,
    ],
    bass: [
      0, _, 7, _, 0, _, 7, _, 5, _, 12, _, 0, _, 7, _,
      4, _, 11, _, -3, _, 4, _, -5, _, 2, _, 0, _, 7, _,
      0, _, 7, _, 5, _, 12, _, -5, _, 2, _, -3, _, 4, _,
      -7, _, 0, _, -5, _, 2, _, 0, _, 7, _, 12, _, _, _,
    ],
    drums: 'K . h . S . h . K . h . S h K h',
  },
  // 1: 经典海岛主线奔跑曲（明快切分热带节奏）
  {
    id: 'island',
    name: '02 主关卡：热带海岛奔跑',
    root: 293.66, // D4
    steps: [7, 7],
    leadWave: 'square',
    leadVol: 0.056,
    detune: 5,
    bassWave: 'triangle',
    melody: [
      0, _, 4, 7, _, 9, 7, 4, 12, _, 11, 9, 7, _, 4, _,
      5, _, 9, 12, _, 14, 12, 9, 11, _, 9, 7, 4, _, _, _,
      0, 4, 7, 12, _, 14, 12, 9, 11, 12, 14, 16, 14, _, 11, _,
      12, _, 11, 9, 7, 9, 11, 7, 12, H, _, _, 7, _, _, _,
    ],
    bass: [
      0, 12, 0, 7, 0, 12, 7, _, 0, 12, 4, 11, 0, 7, 4, _,
      -7, 5, -7, 0, -7, 5, 0, _, -5, 7, -5, 2, 0, 7, 12, _,
      0, 12, 4, 16, 5, 17, 5, 12, -5, 7, -5, 2, -5, 7, 2, _,
      -3, 9, -5, 7, -7, 5, -5, 7, 0, 7, 0, 12, 0, _, _, _,
    ],
    drums: 'K h S h K K S h K h S h K S h S',
  },
  // 2: 钟乳洞窟探险曲（低音跳进 + 神秘小调）
  {
    id: 'cave',
    name: '03 洞窟与城堡：秘境探险',
    root: 220.0, // A3
    steps: [8, 8],
    leadWave: 'square',
    leadVol: 0.054,
    bassWave: 'triangle',
    melody: [
      0, _, 3, _, 7, 6, 3, _, 0, _, 3, 7, 10, _, 7, _,
      5, _, 8, _, 12, 11, 8, _, 7, _, 6, 3, 0, _, _, _,
      12, _, 10, 8, 7, _, 10, _, 8, _, 7, 5, 3, _, 7, _,
      6, _, 7, 10, 12, _, 11, 7, 12, H, _, _, _, _, _, _,
    ],
    bass: [
      0, 0, 7, _, 0, 0, 6, _, 0, 0, 7, _, 3, 3, 10, _,
      -7, -7, 0, _, -4, -4, 3, _, -5, -5, 2, _, 0, 0, 7, _,
      0, _, 10, _, -5, _, 7, _, -4, _, 8, _, -9, _, 3, _,
      -6, _, 6, _, -5, _, 7, _, 0, _, 7, _, 0, _, _, _,
    ],
    drums: 'K . S h K . S . K h S h K . S S',
  },
  // 3: 极光冰原与云海曲（清脆高音跃动）
  {
    id: 'ice',
    name: '04 极光冰原：晶莹跳跃',
    root: 329.63, // E4
    steps: [8, 8],
    leadWave: 'square',
    leadVol: 0.052,
    bassWave: 'triangle',
    melody: [
      12, _, 9, 12, 16, _, 14, 12, 11, _, 7, 11, 14, _, 12, _,
      9, _, 5, 9, 12, _, 11, 9, 7, _, 4, 7, 11, _, _, _,
      12, 14, 16, 19, 16, _, 14, _, 12, 14, 16, 12, 11, _, 9, _,
      7, 9, 11, 14, 16, _, 14, 11, 12, H, _, _, _, _, _, _,
    ],
    bass: [
      0, _, 12, _, 4, _, 16, _, -5, _, 7, _, 2, _, 11, _,
      -3, _, 9, _, -7, _, 5, _, -8, _, 4, _, -5, _, 7, _,
      0, _, 12, _, 5, _, 17, _, 0, _, 12, _, -3, _, 9, _,
      -5, _, 7, _, -5, _, 11, _, 0, _, 12, _, 0, _, _, _,
    ],
    drums: 'K . h . S . h h K . h . S . h .',
  },
  // 4: 魔王战曲（高速紧凑十六分鼓点）
  {
    id: 'boss',
    name: '05 魔王战：变脸大魔王',
    root: 196.0, // G3
    steps: [6, 6],
    leadWave: 'sawtooth',
    leadVol: 0.058,
    bassWave: 'square',
    melody: [
      0, 3, 6, 7, 6, 3, 0, 3, 1, 4, 7, 8, 7, 4, 1, 4,
      12, _, 11, 10, 9, _, 7, 6, 7, 10, 12, 15, 14, 12, 10, 7,
      0, 7, 6, 7, 3, 7, 6, 7, 1, 8, 7, 8, 4, 8, 7, 8,
      12, 15, 14, 12, 10, 7, 6, 3, 7, H, _, _, 0, _, _, _,
    ],
    bass: [
      0, 0, 12, 0, 0, 0, 12, 0, 1, 1, 13, 1, 1, 1, 13, 1,
      0, 0, 11, 0, -2, -2, 10, -2, -5, -5, 7, -5, -5, 7, 2, -5,
      0, 12, 0, 12, 3, 15, 3, 15, 1, 13, 1, 13, 4, 16, 4, 16,
      0, 12, -2, 10, -5, 7, -6, 6, 0, 7, 0, 7, 0, _, _, _,
    ],
    drums: 'K K S h K K S S K K S h K S S S',
  },
  // 5: 甜心妖精无敌冲刺曲（高速欢腾变奏）
  {
    id: 'invincible',
    name: '06 无敌冲刺：甜心妖精',
    root: 349.23, // F4
    steps: [5, 5],
    leadWave: 'square',
    leadVol: 0.056,
    bassWave: 'triangle',
    melody: [
      0, 4, 7, 12, 16, 12, 7, 4, 2, 5, 9, 14, 17, 14, 9, 5,
      4, 7, 11, 16, 19, 16, 11, 7, 5, 9, 12, 17, 19, 17, 14, 11,
      12, 16, 19, 24, 19, 16, 12, 16, 14, 17, 21, 17, 14, 11, 7, 11,
      12, 14, 16, 17, 19, 21, 23, 24, 24, _, 19, _, 24, _, _, _,
    ],
    bass: [
      0, 12, 0, 12, 4, 16, 4, 16, 2, 14, 2, 14, 5, 17, 5, 17,
      4, 16, 4, 16, 7, 19, 7, 19, 5, 17, 5, 17, 7, 19, 7, 19,
      0, 12, 4, 16, 7, 19, 4, 16, 2, 14, 5, 17, 7, 19, 2, 14,
      0, 12, 5, 17, 7, 19, 11, 23, 0, 12, 7, 19, 0, _, _, _,
    ],
    drums: 'K h S h K h S h K K S h K S h S',
  },
  // 6: 过关号角 Stage Clear
  {
    id: 'clear',
    name: '07 过关号角：彩笔欢呼',
    root: 261.63,
    steps: [7, 7],
    loop: false,
    leadWave: 'square',
    leadVol: 0.06,
    bassWave: 'triangle',
    melody: [
      0, 4, 7, 12, _, 7, 12, _, 16, H, 14, 12, 14, _, 16, _,
      19, H, H, _, 16, 14, 12, 16, 19, _, 24, H, H, H, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    bass: [
      0, _, 4, _, 7, _, 0, _, 4, _, 7, _, 2, _, 7, _,
      0, _, 7, _, 5, _, 7, _, 0, _, 12, H, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    drums: 'K . S . K . S . K K S K S . K .',
  },
  // 7: 失误短音 Miss
  {
    id: 'miss',
    name: '08 失误：哎呀摔跤了',
    root: 246.94,
    steps: [6, 6],
    loop: false,
    leadWave: 'square',
    leadVol: 0.056,
    bassWave: 'triangle',
    melody: [
      12, 11, 10, 9, 8, 7, 6, 5, 4, 2, 0, H, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    bass: [
      0, _, -1, _, -2, _, -3, _, -5, _, -12, H, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    drums: 'K . . . S . . . K . S . . . . .',
  },
  // 8: 游戏结束 Game Over
  {
    id: 'gameOver',
    name: '09 休息一下：Game Over',
    root: 220.0,
    steps: [11, 11],
    loop: false,
    leadWave: 'square',
    leadVol: 0.052,
    bassWave: 'triangle',
    melody: [
      12, _, 11, _, 9, _, 7, _, 8, H, 7, _, 5, _, 4, H,
      3, _, 2, _, 0, H, H, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    bass: [
      0, _, -1, _, -3, _, -5, _, -4, _, -5, _, -7, _, -8, _,
      -9, _, -10, _, -12, H, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
    ],
    drums: 'K . . . . . S . K . . . . . . .',
  },
  // 9: 通关结局曲 Ending
  {
    id: 'ending',
    name: '10 结局：海滩彩虹派对',
    root: 261.63,
    steps: [10, 10],
    leadWave: 'square',
    leadVol: 0.054,
    bassWave: 'triangle',
    melody: [
      0, 4, 7, 12, 16, H, 14, 12, 9, H, 12, 9, 7, H, _, _,
      5, 9, 12, 17, 16, H, 14, 12, 14, H, 11, 7, 12, H, _, _,
      16, H, 14, 12, 14, H, 12, 9, 11, H, 12, 14, 16, H, _, _,
      17, 16, 14, 12, 11, 12, 14, 11, 12, H, 16, H, 24, H, _, _,
    ],
    bass: [
      0, _, 7, _, 4, _, 11, _, -3, _, 4, _, -5, _, 2, _,
      -7, _, 0, _, 0, _, 7, _, -5, _, 2, _, 0, _, 7, _,
      4, _, 11, _, -3, _, 4, _, -5, _, 2, _, 0, _, 7, _,
      -7, _, 0, _, -5, _, 2, _, 0, _, 7, _, 12, _, _, _,
    ],
    drums: 'K . h . S . h . K . h . S . h .',
  },
]);

const TRACK_BY_ID = Object.fromEntries(ISLAND_TRACKS.map((t) => [t.id, t]));

export class IslandSound {
  constructor(enabled = true) {
    this.enabled = enabled;
    this.ctx = null;
    this.noiseBuf = null;
    this.track = null;
    this.step = 0;
    this.tickCount = 0;
    this.paused = false;
  }

  wake() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      this.ctx = new AC();
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (!this.enabled && this.ctx?.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (this.enabled && !this.paused && this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ctx) return;
    if (this.paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!this.paused && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTrack(id) {
    const next = TRACK_BY_ID[id] || null;
    if (this.track?.id === next?.id) return;
    this.track = next;
    this.step = 0;
    this.tickCount = 0;
  }

  tone(freq, dur, wave = 'square', vol = 0.05, slideTo = null, delay = 0) {
    if (!this.enabled || this.paused || !this.ctx || !freq) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  noise(dur, vol = 0.04, highpass = 800, delay = 0) {
    if (!this.enabled || this.paused || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.01);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  // 每逻辑帧（60Hz）调用一次，推进 2A03 步进音序器
  stepFrame() {
    if (!this.enabled || this.paused || !this.ctx || !this.track) return;
    if (this.ctx.state !== 'running') return;
    const tr = this.track;
    const stepLen = tr.steps[this.step & 1] || 8;
    if (this.tickCount === 0) {
      const idx = this.step;
      const dur = (stepLen / 60) * 0.92;
      const m = tr.melody[idx];
      if (typeof m === 'number') {
        const freq = tr.root * Math.pow(2, m / 12);
        this.tone(freq, dur, tr.leadWave || 'square', tr.leadVol || 0.05);
      }
      const b = tr.bass[idx];
      if (typeof b === 'number') {
        const freq = (tr.root * 0.5) * Math.pow(2, b / 12);
        this.tone(freq, dur * 1.1, tr.bassWave || 'triangle', 0.065);
      }
      const drumChars = tr.drums.split(/\s+/);
      const d = drumChars[idx % drumChars.length];
      if (d === 'K') this.tone(135, 0.06, 'triangle', 0.075, 48);
      else if (d === 'S') this.noise(0.06, 0.036, 1200);
      else if (d === 'h') this.noise(0.024, 0.018, 4200);
    }
    this.tickCount++;
    if (this.tickCount >= stepLen) {
      this.tickCount = 0;
      this.step++;
      if (this.step >= tr.melody.length) {
        if (tr.loop === false) {
          this.track = null;
        } else {
          this.step = 0;
        }
      }
    }
  }

  // FC 风格全套互动音效
  effect(type, payload = {}) {
    if (!this.enabled || this.paused) return;
    this.wake();
    switch (type) {
      case 'jump':
        this.tone(payload.skate ? 330 : 250, 0.12, 'square', 0.055, payload.skate ? 740 : 580);
        break;
      case 'spring':
        this.tone(220, 0.19, 'square', 0.06, 980);
        break;
      case 'throw':
        if (payload.kind === 'fireball') {
          this.tone(620, 0.1, 'sawtooth', 0.05, 240);
        } else {
          this.tone(520, 0.08, 'square', 0.048, 290);
        }
        break;
      case 'fruit':
        this.tone(660, 0.055, 'square', 0.052);
        this.tone(990, 0.075, 'square', 0.052, null, 0.048);
        break;
      case 'eggReveal':
        this.tone(440, 0.06, 'triangle', 0.06, 660);
        break;
      case 'eggCrack':
        this.noise(0.055, 0.045, 2200);
        this.tone(520, 0.07, 'square', 0.05, 860, 0.02);
        break;
      case 'powerup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.075, 'square', 0.052, null, i * 0.055));
        break;
      case 'oneUp':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.08, 'square', 0.055, null, i * 0.055));
        break;
      case 'trip':
        this.tone(210, 0.12, 'triangle', 0.08, 95);
        this.noise(0.08, 0.045, 500);
        break;
      case 'skateBreak':
        this.noise(0.11, 0.055, 1000);
        this.tone(420, 0.14, 'sawtooth', 0.05, 150);
        break;
      case 'eggplant':
        this.tone(320, 0.1, 'sawtooth', 0.05, 190);
        this.tone(240, 0.14, 'sawtooth', 0.05, 130, 0.09);
        break;
      case 'rockBreak':
        this.noise(0.08, 0.05, 900);
        this.tone(240, 0.07, 'square', 0.045, 110);
        break;
      case 'clink':
        this.tone(920, 0.045, 'square', 0.04, 1180);
        break;
      case 'enemyKill':
        // 清脆打爆音效：短促爆裂噪音 + 低频冲击 + 亮音弹跳
        this.noise(0.12, 0.068, 950);
        this.tone(185, 0.12, 'triangle', 0.08, 52);
        this.tone(540, 0.09, 'square', 0.055, 190);
        break;
      case 'bossAppear':
        [220, 261, 220, 196].forEach((f, i) => this.tone(f, 0.12, 'sawtooth', 0.058, null, i * 0.1));
        break;
      case 'bossShoot':
        this.tone(360, 0.11, 'sawtooth', 0.05, 140);
        break;
      case 'bossHit':
        this.tone(680, 0.08, 'square', 0.06, 300);
        this.noise(0.06, 0.045, 1600);
        break;
      case 'bossDefeat':
        [330, 440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.11, 'square', 0.058, null, i * 0.06));
        this.noise(0.24, 0.06, 600);
        break;
      case 'lowVitality':
        this.tone(880, 0.06, 'square', 0.045);
        this.tone(660, 0.06, 'square', 0.045, null, 0.08);
        break;
      case 'checkpoint':
        this.tone(587, 0.06, 'square', 0.045);
        this.tone(880, 0.09, 'square', 0.045, null, 0.06);
        break;
      case 'section':
        // 走进下一段地貌：上行琶音
        [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.07, 'square', 0.045, null, i * 0.07));
        break;
      case 'hazardWarn':
        // 落石摇晃、喷火口冒烟、滚石出洞前的提醒：短促双音
        this.tone(payload.kind === 'flame' ? 300 : 520, 0.05, 'square', 0.04, null);
        this.tone(payload.kind === 'flame' ? 260 : 440, 0.05, 'square', 0.04, null, 0.07);
        break;
      case 'hazardLand':
        this.noise(0.1, 0.05, 420);
        this.tone(130, 0.1, 'triangle', 0.06, 70);
        break;
      case 'splash':
        this.noise(0.09, 0.04, 2400);
        this.tone(700, 0.06, 'triangle', 0.035, 380);
        break;
      case 'flame':
        this.noise(0.22, 0.05, 700);
        this.tone(160, 0.2, 'sawtooth', 0.04, 90);
        break;
      case 'warp':
        [523, 659, 784, 1047].forEach((f, i) =>
          this.tone(payload.back ? f * 0.75 : f, 0.08, 'square', 0.045, null, (payload.back ? 3 - i : i) * 0.05),
        );
        break;
      case 'bossWarn':
        this.tone(196, 0.16, 'square', 0.05, 392);
        break;
      case 'bossLand':
        this.noise(0.14, 0.06, 300);
        this.tone(90, 0.14, 'triangle', 0.08, 50);
        break;
      case 'stageClear':
        this.playTrack('clear');
        break;
      case 'miss':
        this.playTrack('miss');
        break;
      case 'gameOver':
        this.playTrack('gameOver');
        break;
      case 'ending':
        this.playTrack('ending');
        break;
      default:
        break;
    }
  }

  close() {
    this.track = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
