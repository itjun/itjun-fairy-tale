#!/usr/bin/env node
/**
 * 生成《冒险岛》FC 彩笔重制版高清图集、五大主题背景、地形砖块、标题/结局插画及分镜总览。
 * 主角直接嵌入女儿原画素材：public/assets/sister-*.png（红裙姐姐）与 little-*.png（紫裙妹妹）。
 * 图集单格 1024×1024：characters(5×4)、enemies(5×4)、items(5×4) 为 5120×4096；bosses(4×4) 为 4096×4096；
 * 地形 tiles(5×2) 为 2560×1024；背景与标题/结局均为 2560×1920。
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const OUT = 'public/adventure-island';
const DOC_OUT = 'docs/design/adventure-island';
const ADVENTURE_ART = 'public/assets';
mkdirSync(OUT, { recursive: true });
mkdirSync(DOC_OUT, { recursive: true });

const INK = '#1c2438';

const CRAYON_FILTER = `
  <filter id="crayon" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.14" numOctaves="3" seed="11" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.0" xChannelSelector="R" yChannelSelector="G" result="wobble"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.82 0.28" numOctaves="2" seed="5" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0.30 0 0 0 0.72  0.30 0 0 0 0.72  0.30 0 0 0 0.72  0 0 0 0 1" result="waxy"/>
    <feBlend in="wobble" in2="waxy" mode="multiply" result="shaded"/>
    <feComposite in="shaded" in2="wobble" operator="in"/>
  </filter>
  <filter id="paper" x="0%" y="0%" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="4" seed="13" result="n"/>
    <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.08 0" in="n" result="grain"/>
    <feComposite in="grain" in2="SourceGraphic" operator="atop"/>
  </filter>
`;

const W = (body, x = 0, y = 0) =>
  `<g transform="translate(${x} ${y})" filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;

// 读取女儿原画（姐姐、妹妹）的站立与攻击素材，928px 嵌入 SVG <defs>
let SISTER_DEFS = '';
async function loadHeroArt(key, prefix) {
  const load = async (file, kind) => {
    const buf = await sharp(join(ADVENTURE_ART, file))
      .resize(928, 928, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const id = `hero-${key}-${kind}`;
    SISTER_DEFS += `<image id="${id}" x="0" y="0" width="224" height="224" href="data:image/png;base64,${buf.toString('base64')}"/>`;
    return id;
  };
  return {
    idle: await load(`${prefix}-player.png`, 'idle'),
    attack: await load(`${prefix}-attack.png`, 'attack'),
  };
}

const HERO_ART = {
  sister: await loadHeroArt('sister', 'sister'),
  little: await loadHeroArt('little', 'little'),
};

function skateboardGraphic(y = 216, tint = '#ff9838') {
  return W(`
    <path d="M36 ${y} Q56 ${y - 18} 92 ${y - 12} L172 ${y - 12} Q208 ${y - 18} 224 ${y - 2} Q212 ${y + 12} 180 ${y + 10} L76 ${y + 10} Q46 ${y + 14} 36 ${y} Z"
      fill="${tint}" stroke="${INK}" stroke-width="8"/>
    <path d="M68 ${y - 2} L190 ${y - 2}" stroke="#fff4c4" stroke-width="6"/>
    <circle cx="84" cy="${y + 18}" r="14" fill="#ffe14d" stroke="${INK}" stroke-width="7"/>
    <circle cx="84" cy="${y + 18}" r="5" fill="${INK}"/>
    <circle cx="176" cy="${y + 18}" r="14" fill="#ffe14d" stroke="${INK}" stroke-width="7"/>
    <circle cx="176" cy="${y + 18}" r="5" fill="${INK}"/>
  `);
}

const HERO_CLIP = {
  // 精准贴合女儿原画裙摆底边（1254px 原图缩放至 224px 并偏移 16px）
  sister: { hemY: 199, lHip: 109, rHip: 141, footY: 236 },
  little: { hemY: 204, lHip: 115, rHip: 136, footY: 235 },
};

const HERO_CLIP_DEFS = `
  <clipPath id="clip-hero-sister"><rect x="0" y="0" width="256" height="${HERO_CLIP.sister.hemY}"/></clipPath>
  <clipPath id="clip-hero-little"><rect x="0" y="0" width="256" height="${HERO_CLIP.little.hemY}"/></clipPath>
`;

// 绘制自然走路/跳跃双腿（匹配女儿原画粗黑彩笔腿脚质感，告别整图僵硬摇晃）
function drawLegs(cfg, lKnee, lFoot, rKnee, rFoot) {
  const legStroke = '#232428';
  const shoe = (fx, fy, ang = 0) =>
    `<ellipse cx="${fx}" cy="${fy}" rx="11" ry="6.5" transform="rotate(${ang} ${fx} ${fy})" fill="${legStroke}" stroke="#121318" stroke-width="2.5"/>`;
  return W(`
    <path d="M${cfg.lHip} ${cfg.hemY - 4} L${lKnee[0]} ${lKnee[1]} L${lFoot[0]} ${lFoot[1]}" fill="none" stroke="${legStroke}" stroke-width="10.5"/>
    ${shoe(lFoot[0] + 4, lFoot[1] + 1, lFoot[2] || 0)}
    <path d="M${cfg.rHip} ${cfg.hemY - 4} L${rKnee[0]} ${rKnee[1]} L${rFoot[0]} ${rFoot[1]}" fill="none" stroke="${legStroke}" stroke-width="10.5"/>
    ${shoe(rFoot[0] + 5, rFoot[1] + 1, rFoot[2] || 0)}
  `);
}

function heroPose(heroKey, pose) {
  const art = HERO_ART[heroKey];
  const cfg = HERO_CLIP[heroKey];
  const img = (id) => `<use href="#${id}" x="16" y="16"/>`;
  const upper = (id) => `<g clip-path="url(#clip-hero-${heroKey})">${img(id)}</g>`;
  const at = (t, inner) => `<g transform="${t}">${inner}</g>`;
  const skateColor = heroKey === 'sister' ? '#ff9138' : '#78c2ff';
  const yMid = Math.round((cfg.hemY + cfg.footY) * 0.52);
  const cx = Math.round((cfg.lHip + cfg.rHip) * 0.5);
  switch (pose) {
    case 'run1':
      // 迈步帧 A：前脚向前跨出踩地，后脚在后自然蹬离地面
      return (
        drawLegs(
          cfg,
          [cx - 14, yMid + 1],
          [cx - 28, cfg.footY - 5, 22],
          [cx + 16, yMid + 1],
          [cx + 26, cfg.footY, -6],
        ) +
        at(`translate(128 ${cfg.hemY}) rotate(1.5) translate(-128 -${cfg.hemY})`, upper(art.idle))
      );
    case 'run2':
      // 过渡帧：支撑腿直立踩地、另一条腿微屈膝自然迈过，上身轻抬 2.5px
      return (
        drawLegs(
          cfg,
          [cx - 4, yMid + 1],
          [cx - 4, cfg.footY, 0],
          [cx + 12, yMid - 3],
          [cx + 5, cfg.footY - 9, 10],
        ) +
        at('translate(0 -2.5)', upper(art.idle))
      );
    case 'run3':
      // 迈步帧 B：另一条腿向前跨步落地，后腿向后小幅收步（避免双腿交叉打结）
      return (
        drawLegs(
          cfg,
          [cx - 12, yMid + 2],
          [cx - 20, cfg.footY - 2, 12],
          [cx + 18, yMid - 1],
          [cx + 30, cfg.footY - 3, -10],
        ) +
        at(`translate(128 ${cfg.hemY}) rotate(1.5) translate(-128 -${cfg.hemY})`, upper(art.idle))
      );
    case 'jump':
      // 自然起跳：前腿微屈膝上抬、后腿舒展向下，上身保持端正
      return (
        drawLegs(
          cfg,
          [cfg.lHip - 8, yMid + 2],
          [cfg.lHip - 18, cfg.footY - 4, 18],
          [cfg.rHip + 16, yMid - 5],
          [cfg.rHip + 12, cfg.footY - 11, -14],
        ) +
        at(`translate(128 ${cfg.hemY}) translate(0 -4) rotate(2.5) translate(-128 -${cfg.hemY})`, upper(art.idle))
      );
    case 'throw':
      return img(art.attack);
    case 'skate1':
      return (
        skateboardGraphic(214, skateColor) +
        at('translate(128 214) rotate(2) scale(0.86) translate(-128 -232)', img(art.idle)) +
        W(`<path d="M12 184 L48 184 M6 202 L40 202" stroke="#ffffff" stroke-width="7" opacity="0.85"/>`)
      );
    case 'skate2':
      return (
        skateboardGraphic(208, skateColor) +
        at('translate(128 206) rotate(-2) scale(0.86) translate(-128 -232)', img(art.attack)) +
        W(`<path d="M18 176 L54 176 M10 198 L44 198" stroke="#fff29a" stroke-width="7"/>`)
      );
    case 'trip':
      return (
        at('translate(128 230) rotate(20) scale(1.02 0.94) translate(-128 -230)', img(art.idle)) +
        W(`
          <path d="M174 52 L182 32 L190 52 L210 56 L192 66 L196 86 L182 72 L168 86 L172 66 L154 56 Z" fill="#ffe14d" stroke="${INK}" stroke-width="6"/>
          <path d="M62 84 Q88 64 118 76" fill="none" stroke="#ff7a6b" stroke-width="7"/>
        `)
      );
    case 'hurt':
      return (
        at('translate(128 164) rotate(-22) scale(0.95) translate(-128 -164)', img(art.idle)) +
        W(`
          <path d="M44 48 L56 70 L80 62 L64 82 L78 102 L54 94 L40 112 L38 88 L16 80 L38 70 Z" fill="#ffdf4d" stroke="${INK}" stroke-width="6"/>
          <path d="M198 44 L208 62 L228 58 L214 74 L224 92 L204 86 L192 100 L190 80 L172 74 L190 66 Z" fill="#ff849b" stroke="${INK}" stroke-width="6"/>
        `)
      );
    default:
      return img(art.idle);
  }
}

function buildCharacterCells() {
  const poses = ['idle', 'run1', 'run2', 'run3', 'jump', 'throw', 'skate1', 'skate2', 'trip', 'hurt'];
  return [...poses.map((p) => heroPose('sister', p)), ...poses.map((p) => heroPose('little', p))];
}

function eye(cx, cy, r = 10, pupilDx = -2) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${INK}" stroke-width="5"/><circle cx="${cx + pupilDx}" cy="${cy}" r="${Math.max(3, r * 0.45)}" fill="${INK}"/>`;
}

function buildEnemyCells() {
  const snail = (step) =>
    W(`
      <path d="M36 210 Q128 228 220 206 Q216 176 184 176 L76 178 Q42 180 36 210 Z" fill="#ffd77a" stroke="${INK}" stroke-width="9"/>
      <circle cx="144" cy="144" r="64" fill="#ff7d96" stroke="${INK}" stroke-width="9"/>
      <path d="M144 144 m-34 0 a34 34 0 1 1 64 14 a22 22 0 1 1 -36 -20" fill="none" stroke="#fff1c4" stroke-width="10"/>
      <path d="M68 182 Q52 ${step ? 132 : 142} 42 ${step ? 114 : 124} M92 178 Q84 ${step ? 130 : 140} 82 ${step ? 112 : 122}" fill="none" stroke="${INK}" stroke-width="8"/>
      <circle cx="42" cy="${step ? 110 : 120}" r="11" fill="#ffffff" stroke="${INK}" stroke-width="6"/>
      <circle cx="82" cy="${step ? 108 : 118}" r="11" fill="#ffffff" stroke="${INK}" stroke-width="6"/>
      <circle cx="40" cy="${step ? 110 : 120}" r="4.5" fill="${INK}"/>
      <circle cx="80" cy="${step ? 108 : 118}" r="4.5" fill="${INK}"/>
    `);

  const snake = (step) =>
    W(`
      <path d="M66 ${step ? 98 : 108} Q74 52 114 54 Q150 56 146 96 Q142 132 162 152 Q188 176 218 198 Q170 220 116 214 Q58 208 66 170 Q72 140 94 128"
        fill="#5ad26d" stroke="${INK}" stroke-width="9"/>
      <ellipse cx="136" cy="186" rx="54" ry="26" fill="#9bf28e" stroke="${INK}" stroke-width="7"/>
      <path d="M66 ${step ? 92 : 102} L30 ${step ? 84 : 106} L18 ${step ? 72 : 96} M30 ${step ? 84 : 106} L18 ${step ? 96 : 118}" fill="none" stroke="#ff4f64" stroke-width="7"/>
      ${eye(94, step ? 82 : 90, 12, -3)}
      <path d="M126 118 Q138 110 144 126 M140 156 Q156 148 164 166" fill="none" stroke="#2c8e43" stroke-width="8"/>
    `);

  const frog = (jump) =>
    W(`
      <ellipse cx="128" cy="${jump ? 132 : 168}" rx="${jump ? 68 : 78}" ry="${jump ? 54 : 52}" fill="#62d96b" stroke="${INK}" stroke-width="9"/>
      <ellipse cx="128" cy="${jump ? 148 : 186}" rx="46" ry="28" fill="#fff3a8" stroke="${INK}" stroke-width="6"/>
      <path d="M68 ${jump ? 172 : 204} Q40 ${jump ? 226 : 216} 34 ${jump ? 236 : 216} M188 ${jump ? 172 : 204} Q216 ${jump ? 226 : 216} 222 ${jump ? 236 : 216}" fill="none" stroke="#45b853" stroke-width="18"/>
      <path d="M68 ${jump ? 172 : 204} Q40 ${jump ? 226 : 216} 34 ${jump ? 236 : 216} M188 ${jump ? 172 : 204} Q216 ${jump ? 226 : 216} 222 ${jump ? 236 : 216}" fill="none" stroke="${INK}" stroke-width="7"/>
      <circle cx="92" cy="${jump ? 84 : 118}" r="24" fill="#62d96b" stroke="${INK}" stroke-width="8"/>
      <circle cx="164" cy="${jump ? 84 : 118}" r="24" fill="#62d96b" stroke="${INK}" stroke-width="8"/>
      ${eye(92, jump ? 84 : 118, 13, -3)}
      ${eye(164, jump ? 84 : 118, 13, -3)}
      <path d="M90 ${jump ? 136 : 168} Q128 ${jump ? 156 : 186} 166 ${jump ? 136 : 168}" fill="none" stroke="${INK}" stroke-width="7"/>
    `);

  const spider = (step) =>
    W(`
      <path d="M128 6 L128 84" stroke="#ffffff" stroke-width="7" stroke-dasharray="10 8"/>
      <path d="M74 134 Q36 ${step ? 98 : 118} 20 ${step ? 134 : 156} M76 154 Q34 ${step ? 152 : 168} 24 ${step ? 190 : 204} M182 134 Q220 ${step ? 98 : 118} 236 ${step ? 134 : 156} M180 154 Q222 ${step ? 152 : 168} 232 ${step ? 190 : 204}" fill="none" stroke="${INK}" stroke-width="11"/>
      <circle cx="128" cy="144" r="56" fill="#7c5ce0" stroke="${INK}" stroke-width="9"/>
      <path d="M98 118 Q128 100 158 118" fill="none" stroke="#ffdf52" stroke-width="8"/>
      ${eye(104, 148, 14, -2)}
      ${eye(152, 148, 14, -2)}
      <path d="M108 180 L118 192 L128 180 L138 192 L148 180" fill="none" stroke="#ffffff" stroke-width="7"/>
    `);

  const crow = (flap) =>
    W(`
      <path d="M110 120 Q56 ${flap ? 36 : 154} 22 ${flap ? 74 : 178} Q68 ${flap ? 124 : 146} 118 148 Z" fill="#3a4c7a" stroke="${INK}" stroke-width="9"/>
      <path d="M148 120 Q202 ${flap ? 36 : 154} 234 ${flap ? 74 : 178} Q190 ${flap ? 124 : 146} 140 148 Z" fill="#3a4c7a" stroke="${INK}" stroke-width="9"/>
      <ellipse cx="126" cy="144" rx="52" ry="42" fill="#4f6499" stroke="${INK}" stroke-width="9"/>
      <path d="M78 138 L34 152 L82 164 Z" fill="#ffb838" stroke="${INK}" stroke-width="8"/>
      ${eye(102, 134, 13, -3)}
      <path d="M118 182 L114 214 M142 182 L146 214" stroke="#ffb838" stroke-width="8"/>
    `);

  const bat = (flap) =>
    W(`
      <path d="M128 134 Q68 ${flap ? 56 : 150} 18 ${flap ? 96 : 168} Q52 154 78 166 Q102 156 128 164 Q154 156 178 166 Q204 154 238 ${flap ? 96 : 168} Q188 ${flap ? 56 : 150} 128 134 Z"
        fill="#a358d9" stroke="${INK}" stroke-width="9"/>
      <circle cx="128" cy="138" r="38" fill="#813cc2" stroke="${INK}" stroke-width="9"/>
      <path d="M102 108 L94 74 L120 102 M154 108 L162 74 L136 102" fill="#813cc2" stroke="${INK}" stroke-width="8"/>
      ${eye(112, 136, 11, -2)}
      ${eye(144, 136, 11, -2)}
      <path d="M116 158 L122 170 L128 158 L134 170 L140 158" fill="#ffffff" stroke="${INK}" stroke-width="5"/>
    `);

  const fish = (step) =>
    W(`
      <path d="M174 134 L232 ${step ? 86 : 98} L224 134 L232 ${step ? 182 : 170} Z" fill="#ff7354" stroke="${INK}" stroke-width="9"/>
      <ellipse cx="116" cy="134" rx="74" ry="52" fill="#ff9447" stroke="${INK}" stroke-width="9"/>
      <path d="M84 88 Q124 44 160 92 Z" fill="#ff5e5e" stroke="${INK}" stroke-width="8"/>
      <path d="M128 106 Q142 134 128 162 M152 112 Q164 134 152 156" fill="none" stroke="#fff0b8" stroke-width="7"/>
      ${eye(78, 122, 14, -3)}
      <path d="M44 146 Q62 158 76 148" fill="none" stroke="${INK}" stroke-width="7"/>
    `);

  const octopus = (step) =>
    W(`
      <path d="M68 164 Q42 ${step ? 204 : 218} 56 226 M102 174 Q94 ${step ? 214 : 226} 106 230 M154 174 Q162 ${step ? 214 : 226} 150 230 M188 164 Q214 ${step ? 204 : 218} 200 226"
        fill="none" stroke="#ff5c7c" stroke-width="20"/>
      <path d="M68 164 Q42 ${step ? 204 : 218} 56 226 M102 174 Q94 ${step ? 214 : 226} 106 230 M154 174 Q162 ${step ? 214 : 226} 150 230 M188 164 Q214 ${step ? 204 : 218} 200 226"
        fill="none" stroke="${INK}" stroke-width="7"/>
      <circle cx="128" cy="116" r="66" fill="#ff6b8b" stroke="${INK}" stroke-width="9"/>
      ${eye(102, 122, 14, -2)}
      ${eye(154, 122, 14, -2)}
      <circle cx="128" cy="150" r="10" fill="#ffd97d" stroke="${INK}" stroke-width="6"/>
    `);

  const fire = (step) =>
    W(`
      <!-- 底部红热炭床与交叉焦黑木柴 -->
      <ellipse cx="128" cy="212" rx="82" ry="18" fill="#5e1b12" opacity="0.65"/>
      <rect x="44" y="182" width="168" height="26" rx="10" transform="rotate(-14 128 195)" fill="#5c3520" stroke="${INK}" stroke-width="8"/>
      <rect x="44" y="182" width="168" height="26" rx="10" transform="rotate(14 128 195)" fill="#754328" stroke="${INK}" stroke-width="8"/>
      <circle cx="88" cy="204" r="10" fill="#ff5424" stroke="${INK}" stroke-width="5"/>
      <circle cx="128" cy="210" r="11" fill="#ff7a29" stroke="${INK}" stroke-width="5"/>
      <circle cx="166" cy="204" r="10" fill="#ff5424" stroke="${INK}" stroke-width="5"/>
      <!-- 外层深红尖锐火舌 -->
      <path d="M56 186 Q44 134 78 104 Q68 68 104 82 Q114 26 ${step ? 136 : 122} ${step ? 16 : 24} Q156 54 156 84 Q188 64 186 106 Q216 132 198 186 Z"
        fill="#e62b1e" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <!-- 中层亮橙火舌 -->
      <path d="M74 186 Q68 142 96 116 Q96 86 116 96 Q126 ${step ? 48 : 58} ${step ? 142 : 128} ${step ? 44 : 52} Q154 78 152 104 Q178 96 172 132 Q192 152 180 186 Z"
        fill="#ff7b1c" stroke="#991a0d" stroke-width="5" stroke-linejoin="round"/>
      <!-- 内芯炽热明黄 -->
      <path d="M96 186 Q96 150 116 132 Q126 ${step ? 98 : 108} ${step ? 138 : 126} ${step ? 94 : 104} Q152 126 150 144 Q166 158 158 186 Z"
        fill="#fff266"/>
      <!-- 向上飞溅的炽热火星 -->
      <circle cx="${step ? 70 : 82}" cy="${step ? 52 : 66}" r="7" fill="#ff5e1a" stroke="${INK}" stroke-width="4"/>
      <circle cx="${step ? 186 : 172}" cy="${step ? 46 : 60}" r="6" fill="#ffd93b" stroke="${INK}" stroke-width="4"/>
      <circle cx="${step ? 112 : 152}" cy="${step ? 26 : 36}" r="5" fill="#fff07a"/>
    `);

  const boulder = () =>
    W(`
      <path d="M52 126 Q56 58 128 46 Q204 54 210 132 Q206 206 128 214 Q52 208 52 126 Z" fill="#9ea6b8" stroke="${INK}" stroke-width="10"/>
      <path d="M84 96 L112 122 L92 152 M162 84 L148 118 L178 144" fill="none" stroke="#626a7e" stroke-width="9"/>
      <circle cx="96" cy="84" r="12" fill="#d0d6e4"/>
      <circle cx="166" cy="176" r="10" fill="#70788c"/>
    `);

  const skull = () =>
    W(`
      <circle cx="128" cy="116" r="68" fill="#fff7e8" stroke="${INK}" stroke-width="9"/>
      <rect x="86" y="164" width="84" height="44" rx="14" fill="#fff7e8" stroke="${INK}" stroke-width="9"/>
      <path d="M108 168 L108 206 M128 168 L128 206 M148 168 L148 206" stroke="${INK}" stroke-width="7"/>
      <circle cx="102" cy="116" r="18" fill="${INK}"/>
      <circle cx="154" cy="116" r="18" fill="${INK}"/>
      <circle cx="102" cy="116" r="6" fill="#ff5454"/>
      <circle cx="154" cy="116" r="6" fill="#ff5454"/>
      <path d="M120 144 L128 130 L136 144 Z" fill="${INK}"/>
    `);

  return [
    snail(0), snail(1),
    snake(0), snake(1),
    frog(0), frog(1),
    spider(0), spider(1),
    crow(0), crow(1),
    bat(0), bat(1),
    fish(0), fish(1),
    octopus(0), octopus(1),
    fire(0), fire(1),
    boulder(), skull(),
  ];
}

function buildItemCells() {
  const banana = W(`
    <path d="M58 188 Q106 184 152 134 Q186 92 190 48 Q216 96 196 156 Q168 220 82 214 Q52 210 58 188 Z" fill="#ffe148" stroke="${INK}" stroke-width="9"/>
    <path d="M184 48 L200 34" stroke="#7d5228" stroke-width="11"/>
    <path d="M98 184 Q146 156 178 104" fill="none" stroke="#fff7b8" stroke-width="7"/>
  `);

  const apple = W(`
    <path d="M128 74 C92 52 46 84 54 142 C60 194 98 220 128 208 C158 220 196 194 202 142 C210 84 164 52 128 74 Z" fill="#ff4d5e" stroke="${INK}" stroke-width="9"/>
    <path d="M128 72 Q132 42 150 32" fill="none" stroke="#7d4a26" stroke-width="10"/>
    <path d="M134 56 Q166 36 184 62 Q158 76 134 56 Z" fill="#5fd669" stroke="${INK}" stroke-width="7"/>
    <path d="M84 106 Q76 128 84 150" fill="none" stroke="#ffc4cc" stroke-width="10"/>
  `);

  const pineapple = W(`
    <path d="M128 96 L94 38 L118 68 L128 26 L138 68 L162 38 Z" fill="#4ccf5e" stroke="${INK}" stroke-width="8"/>
    <ellipse cx="128" cy="156" rx="58" ry="68" fill="#ffb830" stroke="${INK}" stroke-width="9"/>
    <path d="M84 128 L172 184 M82 162 L152 208 M172 128 L84 184 M174 162 L104 208" stroke="#c86e18" stroke-width="7"/>
  `);

  const watermelon = W(`
    <path d="M34 114 A98 98 0 0 0 222 114 Z" fill="#46be5c" stroke="${INK}" stroke-width="9"/>
    <path d="M52 114 A80 80 0 0 0 204 114 Z" fill="#ff5a72" stroke="${INK}" stroke-width="7"/>
    <circle cx="96" cy="144" r="6" fill="${INK}"/><circle cx="128" cy="162" r="6" fill="${INK}"/><circle cx="160" cy="144" r="6" fill="${INK}"/><circle cx="128" cy="134" r="6" fill="${INK}"/>
  `);

  const melon = W(`
    <circle cx="128" cy="142" r="70" fill="#ff84a6" stroke="${INK}" stroke-width="9"/>
    <path d="M98 76 L128 42 L158 76 L142 86 L128 74 L114 86 Z" fill="#4ccf5e" stroke="${INK}" stroke-width="8"/>
    <circle cx="98" cy="126" r="6" fill="#fff6b8"/><circle cx="136" cy="118" r="6" fill="#fff6b8"/><circle cx="162" cy="146" r="6" fill="#fff6b8"/><circle cx="116" cy="166" r="6" fill="#fff6b8"/><circle cx="148" cy="178" r="6" fill="#fff6b8"/>
  `);

  const milk = W(`
    <path d="M92 48 L164 48 L160 88 L184 122 L184 216 L72 216 L72 122 L96 88 Z" fill="#ffffff" stroke="${INK}" stroke-width="9"/>
    <rect x="84" y="34" width="88" height="22" rx="8" fill="#ff6b7c" stroke="${INK}" stroke-width="8"/>
    <rect x="76" y="138" width="104" height="44" fill="#6cc8ff" stroke="${INK}" stroke-width="7"/>
    <path d="M108 158 L120 148 L132 160 L146 148" fill="none" stroke="#ffffff" stroke-width="7"/>
  `);

  const egg = (bg, spot, cracked = false) =>
    W(`
      <path d="M128 36 C74 36 52 114 58 168 C64 212 94 226 128 226 C162 226 192 212 198 168 C204 114 182 36 128 36 Z" fill="${bg}" stroke="${INK}" stroke-width="10"/>
      <circle cx="96" cy="112" r="18" fill="${spot}" stroke="${INK}" stroke-width="5"/>
      <circle cx="158" cy="144" r="22" fill="${spot}" stroke="${INK}" stroke-width="5"/>
      <circle cx="106" cy="178" r="15" fill="${spot}" stroke="${INK}" stroke-width="5"/>
      ${cracked ? `<path d="M62 128 L96 112 L118 142 L146 114 L168 138 L196 122" fill="none" stroke="${INK}" stroke-width="9"/>` : ''}
    `);

  // 彩笔圆月弯刀（替代旧石斧造型，旋转飞出醒目酷炫）
  const axe = W(`
    <!-- 外弯刀辉光 -->
    <path d="M58 46 C144 26 220 96 196 184 C180 218 142 232 104 224 C156 198 168 144 142 96 C124 68 92 54 58 46 Z"
      fill="#ffe45e" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <!-- 银亮内刀锋 -->
    <path d="M84 54 C146 46 200 104 184 176 C172 200 148 214 124 212 C164 186 174 136 148 92 C132 68 108 58 84 54 Z"
      fill="#fffaf0"/>
    <!-- 金色刀柄与宝石装饰 -->
    <path d="M62 46 Q92 66 108 86" fill="none" stroke="#ff9632" stroke-width="9"/>
    <circle cx="154" cy="112" r="8" fill="#62d6ff" stroke="${INK}" stroke-width="4"/>
    <path d="M198 76 L204 60 L210 76 L226 82 L210 88 L204 104 L198 88 L182 82 Z" fill="#ffffff" stroke="#ffad33" stroke-width="3"/>
  `);

  const fireball = W(`
    <circle cx="128" cy="128" r="74" fill="#ff542e" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="128" r="46" fill="#ffbe33" stroke="${INK}" stroke-width="7"/>
    <circle cx="128" cy="128" r="22" fill="#fff7b8"/>
    <path d="M128 22 L144 58 M234 128 L198 144 M128 234 L112 198 M22 128 L58 112" stroke="#ff542e" stroke-width="12"/>
  `);

  const skateItem = skateboardGraphic(142, '#ff8e38');

  const fairy = W(`
    <ellipse cx="86" cy="116" rx="46" ry="26" transform="rotate(-24 86 116)" fill="#c8f4ff" stroke="${INK}" stroke-width="7"/>
    <ellipse cx="170" cy="116" rx="46" ry="26" transform="rotate(24 170 116)" fill="#c8f4ff" stroke="${INK}" stroke-width="7"/>
    <path d="M98 196 L128 122 L158 196 Z" fill="#ff8ad6" stroke="${INK}" stroke-width="8"/>
    <circle cx="128" cy="96" r="34" fill="#ffe6d2" stroke="${INK}" stroke-width="8"/>
    <path d="M100 84 Q128 52 156 84" fill="#ffe156" stroke="${INK}" stroke-width="7"/>
    <circle cx="116" cy="98" r="5" fill="${INK}"/><circle cx="140" cy="98" r="5" fill="${INK}"/>
  `);

  const bee = W(`
    <ellipse cx="102" cy="78" rx="34" ry="24" transform="rotate(-20 102 78)" fill="#ddf6ff" stroke="${INK}" stroke-width="7"/>
    <ellipse cx="154" cy="78" rx="34" ry="24" transform="rotate(20 154 78)" fill="#ddf6ff" stroke="${INK}" stroke-width="7"/>
    <ellipse cx="128" cy="144" rx="68" ry="52" fill="#ffd93d" stroke="${INK}" stroke-width="9"/>
    <path d="M114 96 L114 192 M146 96 L146 192" stroke="${INK}" stroke-width="14"/>
    ${eye(88, 134, 12, -2)}
    <path d="M192 144 L222 144" stroke="${INK}" stroke-width="10"/>
  `);

  const pepper = W(`
    <path d="M74 196 Q140 202 184 140 Q204 102 182 70 Q152 62 138 92 Q114 144 64 168 Q46 184 74 196 Z" fill="#ff3e4d" stroke="${INK}" stroke-width="9"/>
    <path d="M174 70 Q186 44 206 42" fill="none" stroke="#46be5c" stroke-width="11"/>
    <path d="M114 160 Q146 138 164 104" fill="none" stroke="#ffc2c8" stroke-width="8"/>
  `);

  const oneUp = W(`
    <circle cx="128" cy="128" r="76" fill="#ffdf52" stroke="${INK}" stroke-width="10"/>
    <circle cx="128" cy="128" r="56" fill="#fff7cc" stroke="#ff9438" stroke-width="6"/>
    <text x="128" y="148" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="68" fill="#e6455a" stroke="${INK}" stroke-width="4">1UP</text>
  `);

  const eggplant = W(`
    <path d="M128 62 C92 70 72 126 78 174 C84 212 114 224 144 216 C182 206 188 158 176 112 C168 82 152 58 128 62 Z" fill="#8145c8" stroke="${INK}" stroke-width="9"/>
    <path d="M104 72 L128 42 L152 72 L138 82 L128 70 L118 82 Z" fill="#4cc45a" stroke="${INK}" stroke-width="8"/>
    ${eye(110, 140, 10, 0)}${eye(146, 140, 10, 0)}
    <path d="M108 172 Q128 158 148 172" fill="none" stroke="#fff3a8" stroke-width="7"/>
  `);

  const rock = W(`
    <path d="M36 212 L52 132 Q84 96 132 100 Q188 104 210 144 L220 212 Z" fill="#9ea4b4" stroke="${INK}" stroke-width="10"/>
    <path d="M84 142 L114 170 L144 146 L176 176" fill="none" stroke="#5f667a" stroke-width="8"/>
    <path d="M72 130 Q104 116 144 122" fill="none" stroke="#dce2f0" stroke-width="8"/>
  `);

  const spring = W(`
    <rect x="44" y="196" width="168" height="26" rx="10" fill="#7c5634" stroke="${INK}" stroke-width="9"/>
    <path d="M76 194 L180 166 L76 138 L180 110" fill="none" stroke="#ffd84d" stroke-width="14"/>
    <path d="M76 194 L180 166 L76 138 L180 110" fill="none" stroke="${INK}" stroke-width="5"/>
    <rect x="40" y="82" width="176" height="32" rx="14" fill="#ff5f74" stroke="${INK}" stroke-width="9"/>
  `);

  const goal = W(`
    <rect x="116" y="42" width="24" height="196" rx="8" fill="#d48c44" stroke="${INK}" stroke-width="9"/>
    <rect x="44" y="42" width="168" height="86" rx="20" fill="#fff5cc" stroke="${INK}" stroke-width="9"/>
    <circle cx="90" cy="85" r="20" fill="#ff738a" stroke="${INK}" stroke-width="6"/>
    <circle cx="166" cy="85" r="20" fill="#64d478" stroke="${INK}" stroke-width="6"/>
    <path d="M128 62 L134 78 L150 78 L138 88 L142 104 L128 94 L114 104 L118 88 L106 78 L122 78 Z" fill="#ffd63d" stroke="${INK}" stroke-width="5"/>
  `);

  return [
    banana, apple, pineapple, watermelon, melon,
    milk, egg('#fffdf2', '#64c86c'), egg('#fffdf2', '#64c86c', true), egg('#f2dcff', '#9c52e0'), axe,
    fireball, skateItem, fairy, bee, pepper,
    oneUp, eggplant, rock, spring, goal,
  ];
}

function buildBossCells() {
  const body = (pose) => {
    const fill = pose === 'hurt' ? '#fff4d4' : '#3d9c58';
    const cape = pose === 'cast' ? '#ff6438' : '#d64558';
    return W(`
      <path d="M46 112 Q24 176 52 232 L204 232 Q232 176 210 112 Z" fill="${cape}" stroke="${INK}" stroke-width="10"/>
      <rect x="66" y="76" width="124" height="142" rx="34" fill="${fill}" stroke="${INK}" stroke-width="10"/>
      <path d="M74 148 L182 148" stroke="#ffd84d" stroke-width="14"/>
      <circle cx="128" cy="148" r="16" fill="#ff6b4a" stroke="${INK}" stroke-width="6"/>
      <path d="M68 112 Q24 ${pose === 'cast' ? 76 : 138} 34 ${pose === 'cast' ? 66 : 164}" fill="none" stroke="${fill}" stroke-width="26"/>
      <path d="M68 112 Q24 ${pose === 'cast' ? 76 : 138} 34 ${pose === 'cast' ? 66 : 164}" fill="none" stroke="${INK}" stroke-width="8"/>
      <path d="M188 112 Q226 138 220 164" fill="none" stroke="${fill}" stroke-width="26"/>
      <path d="M188 112 Q226 138 220 164" fill="none" stroke="${INK}" stroke-width="8"/>
      ${pose === 'cast' ? '<circle cx="34" cy="66" r="24" fill="#ffe14d" stroke="#ff5232" stroke-width="8"/>' : ''}
    `);
  };

  const bossFire = W(`
    <circle cx="128" cy="128" r="66" fill="#ff482e" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="128" r="38" fill="#ffe04a"/>
    <path d="M174 88 L230 68 L206 126 L236 164 L176 168" fill="#ff7638" stroke="${INK}" stroke-width="8"/>
  `);

  // 8 大关变脸大魔王的 8 个彩笔面具头
  const maskHead = (primary, accent, hornStyle) =>
    W(`
      ${
        hornStyle === 0
          ? `<path d="M58 92 L36 32 L92 66 M198 92 L220 32 L164 66" fill="${accent}" stroke="${INK}" stroke-width="9"/>`
          : hornStyle === 1
            ? `<path d="M56 84 L88 28 L128 62 L168 28 L200 84 Z" fill="${accent}" stroke="${INK}" stroke-width="9"/>`
            : hornStyle === 2
              ? `<circle cx="62" cy="64" r="28" fill="${accent}" stroke="${INK}" stroke-width="8"/><circle cx="194" cy="64" r="28" fill="${accent}" stroke="${INK}" stroke-width="8"/>`
              : `<path d="M40 104 Q56 26 128 32 Q200 26 216 104 Z" fill="${accent}" stroke="${INK}" stroke-width="9"/>`
      }
      <rect x="46" y="64" width="164" height="156" rx="46" fill="${primary}" stroke="${INK}" stroke-width="10"/>
      <path d="M72 110 L114 126 M184 110 L142 126" stroke="${INK}" stroke-width="10"/>
      ${eye(94, 134, 18, -3)}
      ${eye(162, 134, 18, -3)}
      <path d="M84 182 Q128 164 172 182 Q156 206 128 202 Q100 206 84 182 Z" fill="#fff5cc" stroke="${INK}" stroke-width="8"/>
      <path d="M106 176 L106 200 M128 174 L128 202 M150 176 L150 200" stroke="${INK}" stroke-width="6"/>
    `);

  const heads = [
    maskHead('#ff8d38', '#ffe14d', 0), // Area 1 丛林酋长
    maskHead('#ff6e8a', '#6cd8ff', 2), // Area 2 珊瑚海螺王
    maskHead('#8c68e8', '#6ef0c8', 1), // Area 3 晶石洞窟王
    maskHead('#66b8ff', '#eef9ff', 1), // Area 4 极地冰冠王
    maskHead('#ff5442', '#ffd23f', 3), // Area 5 火山焰面王
    maskHead('#52c985', '#ffdf52', 0), // Area 6 雷云羽冠王
    maskHead('#e8e4f0', '#9656d8', 2), // Area 7 暗影骨面王
    maskHead('#e63946', '#ffcf38', 1), // Area 8 终极炎龙魔王
  ];

  const cloud = W(`
    <path d="M36 164 Q22 122 66 112 Q84 68 134 74 Q182 68 198 112 Q234 120 220 166 Q208 194 128 192 Q48 194 36 164 Z"
      fill="#fffef8" stroke="${INK}" stroke-width="10"/>
    <path d="M68 162 Q128 176 188 162" fill="none" stroke="#c8e6ff" stroke-width="9"/>
  `);

  const pot = W(`
    <path d="M68 106 L188 106 L172 214 L84 214 Z" fill="#e67844" stroke="${INK}" stroke-width="9"/>
    <rect x="52" y="84" width="152" height="28" rx="10" fill="#ff9a5c" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="56" r="24" fill="#ff739e" stroke="${INK}" stroke-width="8"/>
    <circle cx="128" cy="56" r="10" fill="#ffe14d"/>
  `);

  const friend = W(`
    <path d="M84 206 L128 114 L172 206 Z" fill="#ff98c8" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="86" r="38" fill="#ffe6d2" stroke="${INK}" stroke-width="9"/>
    <path d="M90 78 Q128 32 166 78" fill="#ffd94d" stroke="${INK}" stroke-width="8"/>
    <circle cx="114" cy="88" r="5" fill="${INK}"/><circle cx="142" cy="88" r="5" fill="${INK}"/>
    <path d="M116 102 Q128 112 140 102" fill="none" stroke="#e65a78" stroke-width="6"/>
  `);

  const spark = W(`
    <path d="M128 24 L152 94 L224 96 L166 138 L188 210 L128 166 L68 210 L90 138 L32 96 L104 94 Z"
      fill="#ffe854" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="126" r="26" fill="#ffffff"/>
  `);

  return [body('idle'), body('cast'), body('hurt'), bossFire, ...heads, cloud, pot, friend, spark];
}

function buildTilesSvg() {
  // 8 套主题地砖（与 8 套 FC 经典关卡背景逐一呼应）
  const themes = [
    { top: '#43b854', topDark: '#2f8c3e', soil: '#b8763e', soilLine: '#8f5528', pebble: '#9a5f2f', trim: '#aef58e' }, // 1 椰林丛林
    { top: '#737bb5', topDark: '#4f568a', soil: '#464d75', soilLine: '#2d3252', pebble: '#353b5e', trim: '#bac2f5' }, // 2 钟乳洞窟
    { top: '#58c474', topDark: '#369450', soil: '#c48d56', soilLine: '#996838', pebble: '#a6723e', trim: '#c9f7b5' }, // 3 碧海云崖
    { top: '#d99848', topDark: '#a66b26', soil: '#9e5638', soilLine: '#733a22', pebble: '#804128', trim: '#ffe099' }, // 4 夕阳图腾
    { top: '#4eb88a', topDark: '#2e8762', soil: '#ab7848', soilLine: '#80562e', pebble: '#8f6136', trim: '#b4f5d2' }, // 5 碧湖飞瀑
    { top: '#3c8c84', topDark: '#23615c', soil: '#464d6e', soilLine: '#2c314d', pebble: '#363c59', trim: '#96e6d8' }, // 6 星夜海岛
    { top: '#c4ecff', topDark: '#7db4de', soil: '#769fca', soilLine: '#5076a3', pebble: '#5b82b0', trim: '#ffffff' }, // 7 极光冰原
    { top: '#e8683a', topDark: '#a6381e', soil: '#5e303a', soilLine: '#381920', pebble: '#47212a', trim: '#ffd06b' }, // 8 火山要塞
  ];
  const cells = [];
  themes.forEach((t, i) => {
    const x = i * 128;
    // 上排：清晰醒目的落脚草皮 + 柔和暖土砖，降低内部格线噪点以突出前景角色与怪物
    cells.push(`
      <g transform="translate(${x} 0)" filter="url(#crayon)">
        <rect x="0" y="0" width="128" height="128" fill="${t.soil}"/>
        <path d="M0 126 L128 126 M0 66 L128 66" stroke="${t.soilLine}" stroke-width="3" opacity="0.45"/>
        <path d="M64 38 L64 66 M18 66 L18 126 M106 66 L106 126" stroke="${t.soilLine}" stroke-width="3" opacity="0.35"/>
        <path d="M0 36 Q22 48 44 36 T88 36 T128 36 L128 0 L0 0 Z" fill="${t.top}"/>
        <path d="M0 36 Q22 48 44 36 T88 36 T128 36" fill="none" stroke="${t.topDark}" stroke-width="6"/>
        <path d="M0 4 L128 4" stroke="${INK}" stroke-width="5"/>
        <path d="M8 14 L120 14" stroke="${t.trim}" stroke-width="6" stroke-linecap="round" opacity="0.9"/>
        <circle cx="34" cy="84" r="9" fill="${t.pebble}" opacity="0.7"/><circle cx="88" cy="100" r="11" fill="${t.pebble}" opacity="0.65"/><circle cx="96" cy="56" r="6" fill="${t.pebble}" opacity="0.6"/>
      </g>
    `);
    // 下排：纯土石填充块（柔和接缝，避免强网格干扰前景）
    cells.push(`
      <g transform="translate(${x} 128)" filter="url(#crayon)">
        <rect x="0" y="0" width="128" height="128" fill="${t.soil}"/>
        <path d="M0 64 L128 64 M0 126 L128 126 M48 0 L48 64 M98 64 L98 126" stroke="${t.soilLine}" stroke-width="3" opacity="0.35"/>
        <path d="M18 40 L62 40 M72 86 L110 86" stroke="${t.pebble}" stroke-width="7" stroke-linecap="round" opacity="0.6"/>
        <circle cx="38" cy="94" r="10" fill="${t.pebble}" opacity="0.6"/><circle cx="96" cy="36" r="8" fill="${t.pebble}" opacity="0.55"/>
      </g>
    `);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="256"><defs>${CRAYON_FILTER}</defs>${cells.join('')}</svg>`;
}

// 生成数学严格周期的水平山丘/云浪路径（采样超出左右边界 2 步，彻底消除 0/1024 描边端帽色差，卷轴循环零割裂！）
function periodicBandPath(baseY, harmonics, fill, stroke, strokeW = 5, bottomY = 790) {
  const W_BG = 1024;
  const steps = 64;
  const pts = [];
  for (let i = -2; i <= steps + 2; i++) {
    const x = (i / steps) * W_BG;
    const t = (x / W_BG) * Math.PI * 2;
    let y = baseY;
    for (const [k, amp, phase] of harmonics) {
      y += Math.sin(k * t + phase) * amp;
    }
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  const strokePath = `M${pts[0]} L${pts.slice(1).join(' L')}`;
  const fillPath = `${strokePath} L${(W_BG + 40).toFixed(1)} ${bottomY} L-40 ${bottomY} Z`;
  return `<path d="${fillPath}" fill="${fill}"/><path d="${strokePath}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>`;
}

function periodicCeilingPath(baseY, harmonics, fill, stroke, strokeW = 5) {
  const W_BG = 1024;
  const steps = 64;
  const pts = [];
  for (let i = -2; i <= steps + 2; i++) {
    const x = (i / steps) * W_BG;
    const t = (x / W_BG) * Math.PI * 2;
    let y = baseY;
    for (const [k, amp, phase] of harmonics) {
      y += Math.sin(k * t + phase) * amp;
    }
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  const strokePath = `M${pts[0]} L${pts.slice(1).join(' L')}`;
  const fillPath = `M-40 -10 L${(W_BG + 40).toFixed(1)} -10 L${pts.slice().reverse().join(' L')} Z`;
  return `<path d="${fillPath}" fill="${fill}"/><path d="${strokePath}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>`;
}

function periodicWaveLine(baseY, amp, freq, color, strokeW = 5, opacity = 0.5) {
  const W_BG = 1024;
  const steps = 64;
  const pts = [];
  for (let i = -2; i <= steps + 2; i++) {
    const x = (i / steps) * W_BG;
    const y = baseY + Math.sin((x / W_BG) * Math.PI * 2 * freq) * amp;
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `<path d="M${pts[0]} L${pts.slice(1).join(' L')}" fill="none" stroke="${color}" stroke-width="${strokeW}" opacity="${opacity}"/>`;
}

// 远景柔和彩笔椰子树（忠实还原 FC《冒险岛 1》标志性海岛丛林氛围，位于安全内区不跨接缝）
function bgPalm(x, baseY, h, bend, trunkColor, leafColor, scale = 1) {
  const topX = x + bend * scale;
  const topY = baseY - h * scale;
  const midX = x + bend * 0.45 * scale;
  const midY = baseY - h * 0.52 * scale;
  const s = scale;
  return `
    <g filter="url(#crayon)" opacity="0.92">
      <path d="M${x} ${baseY} Q${midX} ${midY} ${topX} ${topY}" fill="none" stroke="${trunkColor}" stroke-width="${16 * s}" stroke-linecap="round"/>
      <path d="M${topX} ${topY} Q${topX - 52 * s} ${topY - 14 * s} ${topX - 78 * s} ${topY + 26 * s}" fill="none" stroke="${leafColor}" stroke-width="${16 * s}" stroke-linecap="round"/>
      <path d="M${topX} ${topY} Q${topX - 36 * s} ${topY - 46 * s} ${topX - 66 * s} ${topY - 18 * s}" fill="none" stroke="${leafColor}" stroke-width="${15 * s}" stroke-linecap="round"/>
      <path d="M${topX} ${topY} Q${topX + 8 * s} ${topY - 58 * s} ${topX + 46 * s} ${topY - 30 * s}" fill="none" stroke="${leafColor}" stroke-width="${15 * s}" stroke-linecap="round"/>
      <path d="M${topX} ${topY} Q${topX + 54 * s} ${topY - 16 * s} ${topX + 82 * s} ${topY + 22 * s}" fill="none" stroke="${leafColor}" stroke-width="${16 * s}" stroke-linecap="round"/>
      <path d="M${topX} ${topY} Q${topX + 36 * s} ${topY + 12 * s} ${topX + 54 * s} ${topY + 48 * s}" fill="none" stroke="${leafColor}" stroke-width="${13 * s}" stroke-linecap="round"/>
      <circle cx="${topX - 8 * s}" cy="${topY + 12 * s}" r="${7 * s}" fill="${trunkColor}"/>
      <circle cx="${topX + 9 * s}" cy="${topY + 13 * s}" r="${7 * s}" fill="${trunkColor}"/>
    </g>
  `;
}

function bgCloud(x, y, scale, fill, stroke) {
  return `
    <g transform="translate(${x} ${y}) scale(${scale})" filter="url(#crayon)" opacity="0.88">
      <path d="M18 44 Q38 12 78 20 Q114 2 148 30 Q176 42 158 64 L16 64 Q-4 58 18 44 Z"
        fill="${fill}" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>
    </g>
  `;
}

// 8 套完全独立、对照 FC 初代《冒险岛 1》重绘的无缝循环高清彩笔背景
function buildBackgroundSvg(themeIndex) {
  let skyStops = [];
  let layers = '';
  let abyssWater = '#43a6de';
  let abyssWave = '#ffffff';

  if (themeIndex === 0) {
    // 1: 热带椰林海岛（FC 1-1 经典晴朗椰风丛林）
    skyStops = [['0%', '#62c4f5'], ['62%', '#cbf1ff'], ['100%', '#e8fbff']];
    abyssWater = '#3da3de';
    layers = `
      <circle cx="808" cy="128" r="88" fill="#fff7c2" opacity="0.38"/>
      <circle cx="808" cy="128" r="58" fill="#ffe770" stroke="#fff7c8" stroke-width="7"/>
      ${bgCloud(112, 76, 1.0, '#fffef8', '#9ecbe0')}
      ${bgCloud(456, 56, 0.85, '#fffef8', '#9ecbe0')}
      <!-- 远海水平线与远方海岛山影（完全周期，零接缝） -->
      <rect x="0" y="458" width="1024" height="220" fill="#82d0ed" opacity="0.65"/>
      ${periodicBandPath(444, [[1, -24, 0.3], [2, 16, 1.8]], '#b6dec9', '#88baa2', 4)}
      ${bgPalm(230, 568, 178, -22, '#a68568', '#78bd8c', 0.92)}
      ${bgPalm(635, 578, 166, 26, '#a68568', '#78bd8c', 0.86)}
      ${bgPalm(868, 574, 152, -18, '#a68568', '#78bd8c', 0.8)}
      ${periodicBandPath(544, [[1, 20, 1.4], [2, -14, 0.6], [3, 6, 2.2]], '#96cfa6', '#6ca880', 5)}
      ${periodicBandPath(612, [[2, 11, 2.1], [3, -6, 0.4]], '#7fbe8d', '#589668', 4)}
    `;
  } else if (themeIndex === 1) {
    // 2: 幽暗钟乳洞窟（FC 1-2 经典地下洞穴）
    skyStops = [['0%', '#1d234a'], ['55%', '#323c70'], ['100%', '#424c85']];
    abyssWater = '#2d6394';
    abyssWave = '#9be8ff';
    layers = `
      <!-- 洞顶悬挂钟乳石（严格周期） -->
      ${periodicCeilingPath(112, [[2, 26, 0.4], [5, 22, 1.5], [8, 14, 0.2]], '#252b57', '#181d3d', 5)}
      <!-- 洞内深远石柱与发光水晶 -->
      <g filter="url(#crayon)" opacity="0.62">
        <path d="M170 590 L204 388 L238 590 Z" fill="#6fd6f2" stroke="#4696b8" stroke-width="5"/>
        <path d="M214 590 L236 456 L262 590 Z" fill="#9aeaff" stroke="#53a4c7" stroke-width="4"/>
        <path d="M518 576 L546 420 L574 576 Z" fill="#89d6ff" stroke="#4f8fb5" stroke-width="5"/>
        <path d="M776 592 L818 368 L860 592 Z" fill="#6fd6f2" stroke="#4696b8" stroke-width="5"/>
        <circle cx="364" cy="276" r="6" fill="#9cf0ff" opacity="0.7"/>
        <circle cx="662" cy="242" r="5" fill="#c7f7ff" opacity="0.65"/>
        <circle cx="884" cy="296" r="5" fill="#9cf0ff" opacity="0.65"/>
      </g>
      ${periodicBandPath(508, [[1, -22, 0.9], [3, 18, 2.1]], '#3a4278', '#29305e', 5)}
      ${periodicBandPath(586, [[2, 16, 0.3], [4, -10, 1.2]], '#2c3361', '#1e2347', 5)}
    `;
  } else if (themeIndex === 2) {
    // 3: 碧海云端悬崖（FC 1-3 高空海风悬崖与云海）
    skyStops = [['0%', '#4ab8f2'], ['58%', '#a6e4ff'], ['100%', '#e0f7ff']];
    abyssWater = '#2e8fd6';
    layers = `
      <circle cx="220" cy="120" r="80" fill="#ffffff" opacity="0.34"/>
      <circle cx="220" cy="120" r="50" fill="#fff094" stroke="#ffffff" stroke-width="6"/>
      ${bgCloud(360, 74, 1.12, '#ffffff', '#9dcbe3')}
      ${bgCloud(720, 118, 0.96, '#ffffff', '#9dcbe3')}
      <!-- 远景绵延云海层 -->
      ${periodicBandPath(398, [[2, 18, 0.5], [4, 12, 1.9], [6, 7, 0.1]], '#f2fbff', '#b9dff2', 4)}
      <!-- 辽阔海平面与海中礁石/小帆船 -->
      <rect x="0" y="476" width="1024" height="220" fill="#5db9eb"/>
      ${periodicWaveLine(508, 5, 6, '#d9f4ff', 4, 0.6)}
      ${periodicWaveLine(548, 6, 5, '#ffffff', 4, 0.5)}
      <g filter="url(#crayon)" opacity="0.88">
        <!-- 海中远方礁石与白帆 -->
        <path d="M168 492 Q204 416 254 440 Q282 464 294 492 Z" fill="#9bc2b8" stroke="#719991" stroke-width="4"/>
        <path d="M684 492 Q728 408 774 442 Q806 466 814 492 Z" fill="#9bc2b8" stroke="#719991" stroke-width="4"/>
        <path d="M478 468 L504 414 L526 468 Z" fill="#fffdf6" stroke="#8ab6cc" stroke-width="4"/>
        <path d="M466 472 L538 472 L526 486 L478 486 Z" fill="#d99a6c" stroke="#a66c44" stroke-width="4"/>
        <!-- 几只远景海鸥 -->
        <path d="M322 252 Q334 240 346 252 Q358 240 370 252" fill="none" stroke="#6d9eb8" stroke-width="4"/>
        <path d="M614 222 Q624 212 634 222 Q644 212 654 222" fill="none" stroke="#6d9eb8" stroke-width="4"/>
      </g>
      ${periodicBandPath(592, [[1, 14, 1.2], [3, -10, 0.5]], '#8fd1ae', '#64a684', 4)}
    `;
  } else if (themeIndex === 3) {
    // 4: 夕阳图腾丛林（FC 1-4 经典黄昏魔王关）
    skyStops = [['0%', '#d96b6b'], ['48%', '#f7a468'], ['100%', '#ffe29e']];
    abyssWater = '#4e6ea8';
    abyssWave = '#ffd89e';
    layers = `
      <!-- 低垂海平面的大夕阳 -->
      <circle cx="512" cy="368" r="118" fill="#ffe9a6" opacity="0.34"/>
      <circle cx="512" cy="368" r="82" fill="#ffd86e" stroke="#fff0b8" stroke-width="7"/>
      ${bgCloud(126, 98, 1.0, '#ffe6c7', '#d9987e')}
      ${bgCloud(692, 126, 0.9, '#ffe6c7', '#d9987e')}
      ${periodicBandPath(462, [[1, -20, 0.5], [2, 16, 2.3]], '#d68e78', '#b06958', 4)}
      <!-- 夕阳剪影椰树与海岛图腾柱 -->
      ${bgPalm(184, 578, 174, 24, '#8f554a', '#a36052', 0.9)}
      ${bgPalm(826, 580, 162, -24, '#8f554a', '#a36052', 0.85)}
      <g filter="url(#crayon)" opacity="0.78">
        <!-- 古老石雕图腾柱 -->
        <rect x="364" y="424" width="42" height="156" rx="10" fill="#a8685c" stroke="#7d473e" stroke-width="5"/>
        <circle cx="378" cy="456" r="5" fill="#ffd999"/><circle cx="392" cy="456" r="5" fill="#ffd999"/>
        <path d="M374 478 L396 478 M372 514 L398 514" stroke="#7d473e" stroke-width="4"/>
        <rect x="640" y="446" width="38" height="134" rx="10" fill="#a8685c" stroke="#7d473e" stroke-width="5"/>
        <circle cx="652" cy="474" r="4.5" fill="#ffd999"/><circle cx="666" cy="474" r="4.5" fill="#ffd999"/>
      </g>
      ${periodicBandPath(556, [[1, 18, 2.1], [2, -14, 0.8]], '#b86c5c', '#8c4b40', 5)}
    `;
  } else if (themeIndex === 4) {
    // 5: 翡翠飞瀑山谷（FC 海湾与热带瀑布）
    skyStops = [['0%', '#62d1c4'], ['58%', '#c2f5e9'], ['100%', '#e8fff7']];
    abyssWater = '#329ec2';
    layers = `
      ${bgCloud(150, 72, 0.95, '#ffffff', '#94cfd1')}
      ${bgCloud(632, 92, 0.9, '#ffffff', '#94cfd1')}
      ${periodicBandPath(412, [[1, -28, 0.1], [2, 22, 1.4]], '#9ad1be', '#6fa897', 5)}
      <!-- 两股倾泻而下的彩笔飞瀑与雾气 -->
      <g filter="url(#crayon)" opacity="0.82">
        <path d="M270 404 L322 404 L334 624 L258 624 Z" fill="#b8f4ff" stroke="#7cd4eb" stroke-width="4"/>
        <path d="M286 416 L282 612 M306 416 L312 612" stroke="#ffffff" stroke-width="5" opacity="0.8"/>
        <ellipse cx="296" cy="618" rx="52" ry="18" fill="#e6fcff" opacity="0.85"/>
        <path d="M726 426 L770 426 L780 624 L716 624 Z" fill="#b8f4ff" stroke="#7cd4eb" stroke-width="4"/>
        <path d="M742 438 L738 612 M758 438 L764 612" stroke="#ffffff" stroke-width="5" opacity="0.8"/>
        <ellipse cx="748" cy="618" rx="46" ry="16" fill="#e6fcff" opacity="0.85"/>
      </g>
      ${bgPalm(494, 574, 152, 16, '#8f7558', '#5fa886', 0.82)}
      ${periodicBandPath(544, [[2, 18, 0.7], [3, -12, 2.0]], '#7cc2a5', '#52967b', 5)}
    `;
  } else if (themeIndex === 5) {
    // 6: 星夜月光密林（FC 经典夜林关！）
    skyStops = [['0%', '#18244a'], ['55%', '#2b3e73'], ['100%', '#425b91']];
    abyssWater = '#244d7a';
    abyssWave = '#b5dcff';
    layers = `
      <!-- 弯弯月牙与温柔彩笔星海 -->
      <g filter="url(#crayon)">
        <circle cx="776" cy="134" r="56" fill="#fff2a6" opacity="0.22"/>
        <path d="M792 88 A44 44 0 1 0 812 168 A34 34 0 1 1 792 88 Z" fill="#fff099" stroke="#ffe166" stroke-width="4"/>
        <circle cx="148" cy="96" r="5" fill="#fff7c2"/><circle cx="268" cy="158" r="4" fill="#d9f2ff"/>
        <circle cx="388" cy="88" r="5.5" fill="#fff7c2"/><circle cx="512" cy="142" r="4" fill="#d9f2ff"/>
        <circle cx="624" cy="94" r="5" fill="#fff7c2"/><circle cx="892" cy="186" r="4.5" fill="#d9f2ff"/>
        <circle cx="212" cy="242" r="3.5" fill="#fff399" opacity="0.8"/>
        <circle cx="654" cy="256" r="3.5" fill="#fff399" opacity="0.8"/>
      </g>
      ${periodicBandPath(466, [[1, -22, 0.7], [2, 14, 2.2]], '#3a577d', '#283f5e', 4)}
      ${bgPalm(234, 574, 168, -20, '#304966', '#3d6e70', 0.9)}
      ${bgPalm(674, 582, 158, 22, '#304966', '#3d6e70', 0.84)}
      ${periodicBandPath(556, [[1, 16, 1.8], [3, -10, 0.4]], '#2d4d63', '#1f384a', 5)}
      <!-- 夜林萤火光点 -->
      <circle cx="348" cy="512" r="5" fill="#fff28a" opacity="0.72"/>
      <circle cx="540" cy="492" r="4.5" fill="#fff28a" opacity="0.68"/>
      <circle cx="834" cy="524" r="5" fill="#fff28a" opacity="0.7"/>
    `;
  } else if (themeIndex === 6) {
    // 7: 极光雪峰冰原（FC 经典冰川关）
    skyStops = [['0%', '#6c79c7'], ['48%', '#a8b7ed'], ['100%', '#e8f0ff']];
    abyssWater = '#538ac9';
    layers = `
      <!-- 柔美极光飘带（严格周期） -->
      ${periodicWaveLine(158, 26, 2, '#9bf5d8', 32, 0.28)}
      ${periodicWaveLine(196, 20, 2, '#d4b8ff', 24, 0.24)}
      <circle cx="798" cy="136" r="66" fill="#ffffff" opacity="0.32"/>
      <circle cx="798" cy="136" r="44" fill="#fff9d6" stroke="#ffffff" stroke-width="6"/>
      <!-- 远景雪山峰峦（严格周期） -->
      ${periodicBandPath(432, [[2, -46, 0.4], [4, 22, 1.8], [6, -12, 0.8]], '#dceeff', '#a5c4e6', 5)}
      <!-- 中景冰原缓坡 -->
      ${periodicBandPath(544, [[1, 18, 1.0], [3, -14, 2.2]], '#b8daf5', '#87b2d9', 5)}
      <!-- 柔和飘雪 -->
      <g fill="#ffffff" opacity="0.72">
        <circle cx="154" cy="256" r="5"/><circle cx="312" cy="192" r="4"/><circle cx="468" cy="284" r="5.5"/>
        <circle cx="614" cy="222" r="4.5"/><circle cx="876" cy="274" r="5"/><circle cx="242" cy="364" r="4"/>
      </g>
    `;
  } else {
    // 8: 炽焰火山要塞（FC 经典火山魔王城）
    skyStops = [['0%', '#3d192b'], ['54%', '#87333d'], ['100%', '#cf6246']];
    abyssWater = '#e36436';
    abyssWave = '#ffe078';
    layers = `
      <circle cx="246" cy="176" r="76" fill="#ffb866" opacity="0.28"/>
      <circle cx="246" cy="176" r="48" fill="#ff9e4a" stroke="#ffd28a" stroke-width="5"/>
      <!-- 远景冒烟火山与剪影石城塔楼 -->
      <g filter="url(#crayon)" opacity="0.88">
        <path d="M402 520 L488 264 L548 264 L634 520 Z" fill="#5e2835" stroke="#3d1720" stroke-width="5"/>
        <path d="M490 264 Q518 232 546 264" fill="none" stroke="#ff9442" stroke-width="11"/>
        <path d="M498 228 Q484 190 512 164 Q544 150 564 176" fill="none" stroke="#b87c78" stroke-width="18" opacity="0.4" stroke-linecap="round"/>
        <!-- 远方魔王城剪影 -->
        <path d="M746 530 L746 392 L768 392 L768 412 L788 412 L788 392 L810 392 L810 412 L830 412 L830 392 L852 392 L852 530 Z"
          fill="#4a1e2b" stroke="#2e1019" stroke-width="5"/>
        <rect x="786" y="446" width="26" height="36" rx="12" fill="#ff9642" opacity="0.72"/>
      </g>
      ${periodicBandPath(502, [[1, -22, 0.3], [3, 16, 1.5]], '#6e2e3b', '#4a1c26', 5)}
      ${periodicBandPath(580, [[2, 14, 1.1], [4, -9, 2.3]], '#52212d', '#33121a', 5)}
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        ${skyStops.map(([off, col]) => `<stop offset="${off}" stop-color="${col}"/>`).join('')}
      </linearGradient>
      ${CRAYON_FILTER}
    </defs>
    <rect width="1024" height="768" fill="url(#sky)"/>
    ${layers}
    <!-- 深渊水域放在 y=656（对应逻辑地面 y=205 以下），只在断崖缺口露出来，绝不穿帮压在草皮背后 -->
    <rect x="0" y="656" width="1024" height="112" fill="${abyssWater}"/>
    ${periodicWaveLine(684, 7, 4, abyssWave, 5, 0.5)}
    ${periodicWaveLine(724, 5, 6, abyssWave, 4, 0.32)}
  </svg>`;
}

function buildTitleSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768">
    <defs>
      <linearGradient id="tSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#4ec5ff"/><stop offset="58%" stop-color="#b4f0ff"/><stop offset="100%" stop-color="#ffe7a8"/>
      </linearGradient>
      ${CRAYON_FILTER}${SISTER_DEFS}${HERO_CLIP_DEFS}
    </defs>
    <rect width="1024" height="768" fill="url(#tSky)"/>
    <g filter="url(#crayon)">
      <circle cx="834" cy="148" r="88" fill="#ffe04a" stroke="#ff9c38" stroke-width="10"/>
      <path d="M0 536 Q240 454 512 522 T1024 512 L1024 768 L0 768 Z" fill="#3da4e8" stroke="${INK}" stroke-width="8"/>
      <path d="M84 568 Q272 440 530 468 Q790 480 946 572 L946 768 L84 768 Z" fill="#63d46a" stroke="${INK}" stroke-width="10"/>
      <path d="M168 504 Q142 360 184 268" fill="none" stroke="#9e6232" stroke-width="24"/>
      <path d="M184 268 Q112 246 84 300 M184 268 Q154 202 222 198 M184 268 Q248 242 268 302" fill="none" stroke="#3eb858" stroke-width="22"/>
      <path d="M848 518 Q876 376 838 282" fill="none" stroke="#9e6232" stroke-width="24"/>
      <path d="M838 282 Q774 252 752 308 M838 282 Q824 212 886 216 M838 282 Q906 264 926 318" fill="none" stroke="#3eb858" stroke-width="22"/>
      <g transform="translate(260 398) scale(1.05)">${heroPose('sister', 'skate1')}</g>
      <g transform="translate(520 412) scale(1.02)">${heroPose('little', 'jump')}</g>
    </g>
  </svg>`;
}

function buildEndingSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768">
    <defs>
      <linearGradient id="eSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffba7a"/><stop offset="52%" stop-color="#fff0bc"/><stop offset="100%" stop-color="#9ee898"/>
      </linearGradient>
      ${CRAYON_FILTER}${SISTER_DEFS}${HERO_CLIP_DEFS}
    </defs>
    <rect width="1024" height="768" fill="url(#eSky)"/>
    <g filter="url(#crayon)">
      <path d="M110 470 A402 360 0 0 1 914 470" fill="none" stroke="#ff6b8b" stroke-width="24"/>
      <path d="M138 470 A374 332 0 0 1 886 470" fill="none" stroke="#ffd84d" stroke-width="24"/>
      <path d="M166 470 A346 304 0 0 1 858 470" fill="none" stroke="#62d67c" stroke-width="24"/>
      <path d="M194 470 A318 276 0 0 1 830 470" fill="none" stroke="#68c8ff" stroke-width="24"/>
      <path d="M0 546 Q512 470 1024 546 L1024 768 L0 768 Z" fill="#ffe29c" stroke="${INK}" stroke-width="10"/>
      <g transform="translate(210 400) scale(0.95)">${heroPose('sister', 'jump')}</g>
      <g transform="translate(410 414) scale(0.92)">${heroPose('little', 'idle')}</g>
      <g transform="translate(610 418) scale(0.96)">
        <path d="M84 206 L128 114 L172 206 Z" fill="#ff98c8" stroke="${INK}" stroke-width="9"/>
        <circle cx="128" cy="86" r="38" fill="#ffe6d2" stroke="${INK}" stroke-width="9"/>
        <path d="M90 78 Q128 32 166 78" fill="#ffd94d" stroke="${INK}" stroke-width="8"/>
        <circle cx="114" cy="88" r="5" fill="${INK}"/><circle cx="142" cy="88" r="5" fill="${INK}"/>
      </g>
    </g>
  </svg>`;
}

const upscale = (svg, k) =>
  svg.replace(/<svg ([^>]*?)width="(\d+)" height="(\d+)">/, (_, pre, w, h) => `<svg ${pre}width="${Math.round(w * k)}" height="${Math.round(h * k)}" viewBox="0 0 ${w} ${h}">`);

async function renderWebp(svg, outPath, k = 2.5, quality = 92) {
  await sharp(Buffer.from(upscale(svg, k)), { limitInputPixels: false })
    .webp({ quality, alphaQuality: 100, effort: 4 })
    .toFile(outPath);
}

const CELL = 256;
const CELL_PX = 1024;
async function renderAtlas(cells, cols, rows, defs, outPath) {
  const tiles = await Promise.all(
    cells.map(async (body) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${CELL}"><defs>${CRAYON_FILTER}${defs}</defs>${body}</svg>`;
      return sharp(Buffer.from(upscale(svg, CELL_PX / CELL)), { limitInputPixels: false }).png().toBuffer();
    }),
  );
  await sharp({
    create: { width: cols * CELL_PX, height: rows * CELL_PX, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * CELL_PX, top: Math.floor(i / cols) * CELL_PX })))
    .webp({ quality: 92, alphaQuality: 100, effort: 4 })
    .toFile(outPath);
}

const ONLY = process.env.ISLAND_ART_ONLY ? new Set(process.env.ISLAND_ART_ONLY.split(',')) : null;
const want = (name) => !ONLY || ONLY.has(name);

await Promise.all([
  want('characters') && renderAtlas(buildCharacterCells(), 5, 4, SISTER_DEFS + HERO_CLIP_DEFS, join(OUT, 'characters.webp')),
  want('enemies') && renderAtlas(buildEnemyCells(), 5, 4, '', join(OUT, 'enemies.webp')),
  want('items') && renderAtlas(buildItemCells(), 5, 4, '', join(OUT, 'items.webp')),
  want('bosses') && renderAtlas(buildBossCells(), 4, 4, '', join(OUT, 'bosses.webp')),
  want('tiles') && renderWebp(buildTilesSvg(), join(OUT, 'tiles.webp'), 4, 92),
  want('title') && renderWebp(buildTitleSvg(), join(OUT, 'title.webp'), 2.5, 92),
  want('ending') && renderWebp(buildEndingSvg(), join(OUT, 'ending.webp'), 2.5, 92),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => want('bgs') && renderWebp(buildBackgroundSvg(i), join(OUT, `bg-${i + 1}.webp`), 2.5, 92)),
]);

const boardTiles = await Promise.all([
  sharp(join(OUT, 'title.webp')).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'characters.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'enemies.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'items.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'bosses.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'ending.webp')).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
]);

await sharp({
  create: { width: 1480, height: 760, channels: 4, background: '#0e1b38' },
})
  .composite(boardTiles.map((input, i) => ({ input, left: 16 + (i % 3) * 488, top: 16 + Math.floor(i / 3) * 372 })))
  .webp({ quality: 88 })
  .toFile(join(DOC_OUT, 'storyboard.webp'));

console.log('Generated Adventure Island crayon assets in', OUT, 'and', DOC_OUT);
