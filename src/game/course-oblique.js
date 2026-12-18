// 分段背景和台面贴图。前后深浅由真实 z 投影，不再按 x 把画面剪成斜坡。

export const SCENE_PIXELS = { width: 2478, height: 1380 };
export const FADE_SPAN = 8;

const PHASE = { forest: 0.6, cave: 1.7, mushroom: 2.4, snow: 0.3, sky: 3.4, castle: 1.2 };

const WORLD_LOOK = {
  forest: { lip: 0xd8f08c, ink: 0x243018 },
  cave: { lip: 0xe7d6ff, ink: 0x1a1428 },
  mushroom: { lip: 0xffe0b0, ink: 0x4a2030 },
  snow: { lip: 0xffffff, ink: 0x3d5870 },
  sky: { lip: 0xfff6d2, ink: 0x6a4030 },
  castle: { lip: 0xfff3b8, ink: 0x4a2858 },
};

export function obliqueK(worldId, x) {
  const phase = PHASE[worldId] ?? 0;
  return 0.21 + 0.03 * Math.sin(x * 0.008 + phase);
}

export function slabLook(worldId) {
  return WORLD_LOOK[worldId] || WORLD_LOOK.forest;
}

// 整幅图按屏幕比例 cover，四周留一圈余量给视差，不露出边。
export function coverFrame(screenAspect, imageAspect, parallax = 0) {
  const margin = 1.06;
  let repeatX = 1, repeatY = 1;
  if (screenAspect > imageAspect) repeatY = imageAspect / screenAspect;
  else repeatX = screenAspect / imageAspect;
  repeatX /= margin;
  repeatY /= margin;
  const slackX = Math.max(0, 1 - repeatX);
  const slackY = Math.max(0, 1 - repeatY);
  const shift = Math.max(-1, Math.min(1, parallax));
  return {
    repeatX, repeatY,
    offsetX: slackX * (0.5 + shift * 0.35),
    offsetY: slackY * 0.5,
  };
}

// 台面局部坐标：脚在 y = 0，前缘在脚前方，台面向后收。
export function topShape(worldId, platform) {
  const localWidth = platform.width * Math.hypot(1, platform.slope || 0);
  const half = localWidth / 2 + 0.16;
  const along = platform.x * 0.037 + (PHASE[worldId] ?? 0);
  const depth = 1.85 + 0.55 * Math.sin(along);
  const lean = 0.62 * Math.sin(along * 0.57);
  const front = -0.55;
  return {
    localWidth, depth, lean, front,
    top: [[-half, front], [half, front], [half + lean, depth], [-half + lean, depth]],
  };
}

function spanEntry(id, index, kind, mark, prev, next) {
  const left = prev == null ? 32 : mark.x - prev;
  const right = next == null ? 32 : next - mark.x;
  return {
    index, key: `${id}scene${index}`, kind, name: mark.name,
    x: mark.x, y: mark.y, platformId: mark.platformId,
    influenceX: mark.x, prev, next,
    halfSpan: Math.max(left, right, 26),
  };
}

// 1–8 主路地标，9 首领战，10–12 三条藏路。
export function scenePlan(world) {
  const id = world.course.id;
  const landmarks = world.course.landmarks.map(mark => {
    const platform = world.platforms[mark.platformId];
    return { name: mark.name, x: platform.x, y: platform.y, platformId: platform.id };
  });
  const secrets = world.platforms.filter(platform => platform.isSecret && !platform.inArena)
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const gate = world.platforms.find(platform => platform.isBossCheckpoint);
  const finish = world.finish;
  const chain = [...landmarks.map(mark => mark.x), gate.x];
  const scenes = landmarks.map((mark, i) => spanEntry(id, i + 1, 'main', mark, i === 0 ? null : chain[i - 1], chain[i + 1]));
  const arenaMid = (gate.x + finish.x) / 2;
  scenes.push({
    ...spanEntry(id, 9, 'boss', { name: '首领战', x: arenaMid, y: gate.y, platformId: gate.id }, landmarks[7].x, null),
    influenceX: gate.x,
    halfSpan: Math.max(arenaMid - landmarks[7].x, finish.x - arenaMid, 26),
  });
  secrets.forEach((platform, i) => {
    scenes.push({
      index: 10 + i, key: `${id}scene${10 + i}`, kind: 'secret',
      name: '藏路' + 'ABC'[i], x: platform.x, y: platform.y, platformId: platform.id,
      influenceX: platform.x, prev: null, next: null, halfSpan: 28,
    });
  });
  return scenes;
}

function fadeLength(here, next) {
  const room = (next ?? here + 24) - here;
  if (room >= 18) return FADE_SPAN;
  return Math.min(10, Math.max(6, room * 0.45));
}

// 底下那张始终不透明。进入下一段时，新图在 6～10 个世界单位里从 0 盖到 1。
// 站稳在藏路上才换那一张完整的藏路图。
export function shownScenes(scenes, x, y, isGrounded) {
  if (isGrounded) {
    const secret = scenes.find(scene => scene.kind === 'secret' && Math.abs(x - scene.x) < 12 && Math.abs(y - scene.y) < 2.6);
    if (secret) return { base: secret, over: null, fade: 0 };
  }
  const mains = scenes.filter(scene => scene.kind !== 'secret');
  const bounds = [...mains.slice(0, 7).map(scene => scene.influenceX), mains[8].influenceX];
  let index = 0;
  for (let i = 0; i < bounds.length; i++) {
    if (x < bounds[i]) break;
    const span = fadeLength(bounds[i], bounds[i + 1]);
    if (x < bounds[i] + span) {
      return { base: mains[i], over: mains[i + 1], fade: (x - bounds[i]) / span, span };
    }
    index = i + 1;
  }
  return { base: mains[index], over: null, fade: 0, span: 0 };
}
