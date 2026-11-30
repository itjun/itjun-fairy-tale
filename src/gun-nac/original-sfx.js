// 直接使用 FC 原版《Gun-Nac》音效：44 条原始采样（public/gun-nac/sfx/N.ogg，N 为原文件序号）。
// 原版没有给文件标注用途，这张表按声音长度与频谱特征（短促单音＝射击，噪声＝命中与爆炸，
// 下滑扫频＝炸弹，上滑＝拾取，多音短曲＝过关）推断；试听页 public/gun-nac/sfx/audition.html 可逐条对照并改表。
// gain：音量；gapMs：同一条声音两次触发的最短间隔，防止连发时糊成一团。

export const SFX_COUNT = 44;

export const SFX_MAP = {
  shot1: { n: 1, gain: 0.55, gapMs: 70 },
  shot2: { n: 2, gain: 0.55, gapMs: 70 },
  shot3: { n: 8, gain: 0.5, gapMs: 90 },
  shot4: { n: 3, gain: 0.5, gapMs: 90 },
  shot5: { n: 4, gain: 0.55, gapMs: 90 },
  hit1: { n: 6, gain: 0.4, gapMs: 70 },
  hit2: { n: 9, gain: 0.4, gapMs: 70 },
  hit3: { n: 10, gain: 0.4, gapMs: 70 },
  hit4: { n: 5, gain: 0.4, gapMs: 70 },
  hit5: { n: 13, gain: 0.4, gapMs: 70 },
  boom: { n: 11, gain: 0.7, gapMs: 55 },
  bossboom: { n: 43, gain: 0.85, gapMs: 400 },
  bombF: { n: 12, gain: 0.85, gapMs: 200 },
  bombB: { n: 28, gain: 0.85, gapMs: 200 },
  bombT: { n: 22, gain: 0.85, gapMs: 200 },
  bombW: { n: 42, gain: 0.85, gapMs: 200 },
  pulseF: { n: 14, gain: 0.5, gapMs: 300 },
  pulseB: { n: 20, gain: 0.5, gapMs: 300 },
  pulseT: { n: 21, gain: 0.5, gapMs: 300 },
  pulseW: { n: 23, gain: 0.5, gapMs: 300 },
  endF: { n: 18, gain: 0.6, gapMs: 200 },
  endB: { n: 18, gain: 0.6, gapMs: 200 },
  endT: { n: 18, gain: 0.6, gapMs: 200 },
  endW: { n: 18, gain: 0.6, gapMs: 200 },
  pickup: { n: 17, gain: 0.7, gapMs: 80 },
  life: { n: 35, gain: 0.8, gapMs: 300 },
  warning: { n: 36, gain: 0.8, gapMs: 600 },
  hurt: { n: 27, gain: 0.85, gapMs: 200 },
  victory: { n: 39, gain: 0.8, gapMs: 600 },
  clear: { n: 41, gain: 0.8, gapMs: 600 },
  over: { n: 38, gain: 0.8, gapMs: 600 },
};

export const SFX_URL = (n) => `./gun-nac/sfx/${n}.ogg`;
