#!/usr/bin/env node
/**
 * 生成《冒险岛》FC 彩笔重制版高清图集、五大主题背景、地形砖块、标题/结局插画及分镜总览。
 * 主角直接嵌入女儿原画素材：public/assets/sister-*.png（红裙姐姐）与 little-*.png（紫裙妹妹）。
 * 图集单格 1024×1024：characters(5×4)、enemies(5×4)、items(5×4) 为 5120×4096；bosses(4×4) 为 4096×4096；
 * 地形 tiles 为 9 地貌 × 9 格（3456×3456）；装饰 decor(5×4)、机关 hazards(5×5)；
 * 9 套背景各拆成 far / mid / near 三层（2560×1920，mid 与 near 透明），标题/结局为 2560×1920。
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
    <ellipse cx="122" cy="240" rx="34" ry="10" fill="#6cc452" stroke="${INK}" stroke-width="7"/>
    <rect x="108" y="28" width="20" height="212" rx="9" fill="#d48c44" stroke="${INK}" stroke-width="9"/>
    <path d="M126 42 L226 66 L196 86 L226 106 L126 122 Z" fill="#ffe15c" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
    <path d="M128 50 L210 68 L188 86 L210 102 L128 114" fill="none" stroke="#ff6b7a" stroke-width="7" stroke-linecap="round"/>
    <path d="M162 66 L167 78 L180 78 L170 86 L174 98 L162 90 L150 98 L154 86 L144 78 L157 78 Z" fill="#ff7354" stroke="${INK}" stroke-width="4"/>
    <circle cx="118" cy="26" r="14" fill="#ffd63d" stroke="${INK}" stroke-width="7"/>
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

// 9 套地貌地砖（8 地貌 + 云端奖励关），每套 9 格：草皮顶/左收边/右收边、土层/左收边/右收边、薄平台左/中/右
const TILE_THEMES = [
  { style: 'grass', top: '#47c25a', topDark: '#2f8c3e', soil: '#c7834a', soilLine: '#8f5528', pebble: '#9a5f2f', trim: '#b6f78f', accent: '#ff7aa8', plank: '#e0b070', plankDark: '#a8763c' }, // 1 椰林海滩
  { style: 'cave', top: '#7a82c2', topDark: '#4f568a', soil: '#4a5180', soilLine: '#2d3252', pebble: '#353b5e', trim: '#c2caff', accent: '#7ef0ff', plank: '#8a90bc', plankDark: '#565c8c' }, // 2 钟乳洞窟
  { style: 'grass', top: '#5cd07a', topDark: '#369450', soil: '#d0975c', soilLine: '#996838', pebble: '#a6723e', trim: '#d2f9bd', accent: '#ffffff', plank: '#9ccf7a', plankDark: '#6f9a54' }, // 3 碧海云崖
  { style: 'sunset', top: '#e8a650', topDark: '#a66b26', soil: '#a85c3c', soilLine: '#733a22', pebble: '#804128', trim: '#ffe6a3', accent: '#4fc6c0', plank: '#c97a52', plankDark: '#87462c' }, // 4 夕阳图腾
  { style: 'moss', top: '#4fc493', topDark: '#2e8762', soil: '#9b7a58', soilLine: '#6e5338', pebble: '#7f6446', trim: '#bdf7dc', accent: '#9ae6ff', plank: '#a77d4f', plankDark: '#6e4e2c' }, // 5 翡翠飞瀑
  { style: 'night', top: '#3f978d', topDark: '#23615c', soil: '#4a5274', soilLine: '#2c314d', pebble: '#363c59', trim: '#9ff0e1', accent: '#fff27a', plank: '#7a5a48', plankDark: '#4a3328' }, // 6 星夜密林
  { style: 'ice', top: '#f4fbff', topDark: '#9cc6e8', soil: '#7fa9d4', soilLine: '#5078a6', pebble: '#a9cdf0', trim: '#ffffff', accent: '#c9f2ff', plank: '#bfe9ff', plankDark: '#78b3dc' }, // 7 极光冰原
  { style: 'lava', top: '#5a2a33', topDark: '#33121a', soil: '#4e2630', soilLine: '#2e1219', pebble: '#3a1a22', trim: '#ffb35a', accent: '#ff6a2a', plank: '#3c2a36', plankDark: '#1f1219' }, // 8 火山要塞
  { style: 'cloud', top: '#ffffff', topDark: '#c9dcf5', soil: '#f4e4fb', soilLine: '#d6c1ea', pebble: '#ffd6ec', trim: '#ffffff', accent: '#ffe066', plank: '#ffffff', plankDark: '#bcd2f0' }, // 9 云端奖励关
];

const CAP_DEFS = `
  <clipPath id="capTL"><path d="M14 130 L14 28 Q14 0 42 0 L130 0 L130 130 Z"/></clipPath>
  <clipPath id="capTR"><path d="M114 130 L114 28 Q114 0 86 0 L-2 0 L-2 130 Z"/></clipPath>
  <clipPath id="capFL"><rect x="14" y="-2" width="116" height="132"/></clipPath>
  <clipPath id="capFR"><rect x="-2" y="-2" width="116" height="132"/></clipPath>
  <clipPath id="tileCell"><rect x="0" y="0" width="128" height="128"/></clipPath>
`;

function tileFill(t) {
  if (t.style === 'ice') {
    return `
      <rect x="-2" y="-2" width="132" height="132" fill="${t.soil}"/>
      <path d="M-2 62 L130 62 M40 -2 L40 62 M96 62 L96 130" stroke="${t.soilLine}" stroke-width="4" opacity="0.5"/>
      <path d="M10 18 L30 6 M54 84 L80 70 M104 22 L120 12" stroke="#ffffff" stroke-width="7" opacity="0.7"/>
      <circle cx="74" cy="34" r="6" fill="${t.pebble}" opacity="0.8"/><circle cx="24" cy="100" r="8" fill="${t.pebble}" opacity="0.7"/>`;
  }
  if (t.style === 'lava') {
    return `
      <rect x="-2" y="-2" width="132" height="132" fill="${t.soil}"/>
      <path d="M-2 40 Q30 52 56 38 T130 46" fill="none" stroke="${t.accent}" stroke-width="5" opacity="0.75"/>
      <path d="M-2 98 Q40 86 70 100 T130 92" fill="none" stroke="${t.trim}" stroke-width="4" opacity="0.55"/>
      <path d="M38 52 L48 86 M96 44 L88 92" stroke="${t.accent}" stroke-width="3.5" opacity="0.6"/>
      <circle cx="22" cy="72" r="9" fill="${t.pebble}"/><circle cx="104" cy="18" r="7" fill="${t.pebble}"/>`;
  }
  if (t.style === 'cloud') {
    return `
      <rect x="-2" y="-2" width="132" height="132" fill="${t.soil}"/>
      <circle cx="30" cy="40" r="22" fill="#ffffff" opacity="0.55"/><circle cx="96" cy="96" r="26" fill="#ffffff" opacity="0.5"/>
      <circle cx="84" cy="30" r="9" fill="${t.pebble}" opacity="0.7"/><circle cx="32" cy="104" r="7" fill="#d9ecff" opacity="0.8"/>`;
  }
  return `
    <rect x="-2" y="-2" width="132" height="132" fill="${t.soil}"/>
    <path d="M-2 64 L130 64 M-2 126 L130 126 M48 -2 L48 64 M98 64 L98 126" stroke="${t.soilLine}" stroke-width="3.5" opacity="0.4"/>
    <path d="M14 38 L58 38 M70 88 L112 88" stroke="${t.pebble}" stroke-width="8" opacity="0.6"/>
    <circle cx="36" cy="96" r="10" fill="${t.pebble}" opacity="0.65"/><circle cx="98" cy="34" r="8" fill="${t.pebble}" opacity="0.6"/>
    ${t.style === 'cave' ? `<path d="M80 100 L88 80 L96 100 Z" fill="${t.accent}" opacity="0.75"/>` : ''}`;
}

function tileSurface(t) {
  const band = `<path d="M-2 36 Q22 48 44 36 T88 36 T130 36 L130 -2 L-2 -2 Z" fill="${t.top}"/>
    <path d="M-2 36 Q22 48 44 36 T88 36 T130 36" fill="none" stroke="${t.topDark}" stroke-width="6"/>
    <path d="M-2 3 L130 3" stroke="${INK}" stroke-width="5"/>`;
  switch (t.style) {
    case 'grass':
    case 'moss':
      return `${band}
        <path d="M8 14 L120 14" stroke="${t.trim}" stroke-width="6" opacity="0.9"/>
        <path d="M18 30 L14 18 M30 30 L32 16 M62 30 L58 17 M90 30 L94 16 M112 30 L110 19" stroke="${t.topDark}" stroke-width="5"/>
        ${t.style === 'moss' ? `<path d="M24 36 Q26 54 22 62 M86 38 Q90 58 86 70" fill="none" stroke="${t.top}" stroke-width="7"/>` : `<circle cx="76" cy="18" r="5" fill="${t.accent}"/>`}`;
    case 'cave':
      return `${band}
        <path d="M8 14 L120 14" stroke="${t.trim}" stroke-width="5" opacity="0.7"/>
        <path d="M34 32 L40 18 L46 32 Z M92 32 L96 22 L100 32 Z" fill="${t.accent}" stroke="${INK}" stroke-width="2.5"/>`;
    case 'sunset':
      return `${band}
        <path d="M6 20 L22 12 L38 20 L54 12 L70 20 L86 12 L102 20 L118 12" fill="none" stroke="${t.trim}" stroke-width="5"/>
        <circle cx="30" cy="28" r="3.5" fill="${t.accent}"/><circle cx="94" cy="28" r="3.5" fill="${t.accent}"/>`;
    case 'night':
      return `${band}
        <path d="M8 14 L120 14" stroke="${t.trim}" stroke-width="5" opacity="0.6"/>
        <path d="M22 30 L18 18 M58 30 L62 17 M100 30 L96 18" stroke="${t.topDark}" stroke-width="5"/>
        <circle cx="42" cy="22" r="3.5" fill="${t.accent}"/><circle cx="86" cy="26" r="3" fill="${t.accent}"/>`;
    case 'ice':
      return `
        <path d="M-2 34 Q16 50 30 38 Q46 54 62 38 Q80 52 96 38 Q112 50 130 36 L130 -2 L-2 -2 Z" fill="${t.top}"/>
        <path d="M-2 34 Q16 50 30 38 Q46 54 62 38 Q80 52 96 38 Q112 50 130 36" fill="none" stroke="${t.topDark}" stroke-width="5"/>
        <path d="M-2 3 L130 3" stroke="${INK}" stroke-width="5"/>
        <path d="M30 40 L34 58 L38 42 M96 40 L100 62 L104 42" fill="#e4f6ff" stroke="${t.topDark}" stroke-width="3"/>
        <path d="M14 16 L44 16 M76 18 L112 18" stroke="${t.accent}" stroke-width="5" opacity="0.9"/>`;
    case 'lava':
      return `
        <path d="M-2 30 Q30 40 64 30 T130 30 L130 -2 L-2 -2 Z" fill="${t.top}"/>
        <path d="M-2 30 Q30 40 64 30 T130 30" fill="none" stroke="${t.accent}" stroke-width="6"/>
        <path d="M-2 3 L130 3" stroke="${INK}" stroke-width="5"/>
        <path d="M20 12 L36 20 L52 10 M80 16 L96 8 L112 18" fill="none" stroke="${t.trim}" stroke-width="4"/>`;
    case 'cloud':
      return `
        <path d="M-2 40 Q14 24 32 38 Q48 22 66 38 Q82 22 100 38 Q116 24 130 40 L130 -2 L-2 -2 Z" fill="${t.top}"/>
        <path d="M-2 4 Q14 -10 32 4 Q48 -12 66 4 Q82 -10 100 4 Q116 -10 130 4" fill="#ffffff" stroke="${t.topDark}" stroke-width="5"/>
        <path d="M-2 40 Q14 24 32 38 Q48 22 66 38 Q82 22 100 38 Q116 24 130 40" fill="none" stroke="${t.topDark}" stroke-width="4"/>
        <circle cx="48" cy="18" r="4" fill="${t.accent}"/>`;
    default:
      return band;
  }
}

function tileThin(t, part) {
  const x0 = part === 'L' ? 12 : -2;
  const x1 = part === 'R' ? 116 : 130;
  const roundL = part === 'L';
  const roundR = part === 'R';
  const outline = `M${x0 + (roundL ? 14 : 0)} 6 L${x1 - (roundR ? 14 : 0)} 6 ${roundR ? `Q${x1} 6 ${x1} 22 L${x1} 40 Q${x1} 56 ${x1 - 14} 56` : `M${x1} 56`} L${x0 + (roundL ? 14 : 0)} 56 ${roundL ? `Q${x0} 56 ${x0} 40 L${x0} 22 Q${x0} 6 ${x0 + 14} 6` : ''}`;
  const body = `<path d="M${x0 + (roundL ? 14 : 0)} 6 L${x1 - (roundR ? 14 : 0)} 6 ${roundR ? `Q${x1} 6 ${x1} 22 L${x1} 40 Q${x1} 56 ${x1 - 14} 56` : `L${x1} 6 L${x1} 56`} L${x0 + (roundL ? 14 : 0)} 56 ${roundL ? `Q${x0} 56 ${x0} 40 L${x0} 22 Q${x0} 6 ${x0 + 14} 6` : `L${x0} 56 L${x0} 6`} Z" fill="${t.plank}"/>`;
  const ink = `<path d="${outline}" fill="none" stroke="${INK}" stroke-width="5"/>`;
  let deco = '';
  switch (t.style) {
    case 'grass':
      deco = t.top === '#47c25a'
        ? `<path d="M${x0 + 4} 30 L${x1 - 4} 30" stroke="${t.plankDark}" stroke-width="4" opacity="0.7"/><path d="M40 8 L40 54 M92 8 L92 54" stroke="${t.plankDark}" stroke-width="5"/>`
        : `<path d="M${x0} 6 L${x1} 6 L${x1} 22 Q64 30 ${x0} 22 Z" fill="${t.top}"/><path d="M${x0 + 6} 14 L${x1 - 6} 14" stroke="${t.trim}" stroke-width="4"/>`;
      break;
    case 'cave':
      deco = `<path d="M${x0 + 6} 20 L${x1 - 6} 20" stroke="#c2caff" stroke-width="4" opacity="0.6"/><path d="M60 56 L66 70 L72 56 Z" fill="${t.plankDark}" stroke="${INK}" stroke-width="3"/>`;
      break;
    case 'sunset':
      deco = `<path d="M${x0 + 4} 32 L${x0 + 20} 18 L${x0 + 36} 32 L${x0 + 52} 18 L${x0 + 68} 32 L${x0 + 84} 18 L${x0 + 100} 32" fill="none" stroke="${t.trim}" stroke-width="5"/>`;
      break;
    case 'moss':
      deco = `<path d="M${x0} 6 L${x1} 6 L${x1} 18 Q64 24 ${x0} 18 Z" fill="${t.top}"/><path d="M36 20 Q38 40 34 50 M96 20 Q100 36 96 46" fill="none" stroke="${t.top}" stroke-width="6"/><path d="M50 30 L50 54 M84 30 L84 54" stroke="${t.plankDark}" stroke-width="4"/>`;
      break;
    case 'night':
      deco = `<path d="M${x0 + 6} 30 Q64 20 ${x1 - 6} 30" fill="none" stroke="${t.plankDark}" stroke-width="5"/><path d="M40 56 Q34 72 52 70 Q50 58 40 56 Z M92 56 Q98 72 80 70 Q82 58 92 56 Z" fill="#3f978d" stroke="${INK}" stroke-width="3"/>`;
      break;
    case 'ice':
      deco = `<path d="M${x0 + 10} 18 L${x0 + 40} 18" stroke="#ffffff" stroke-width="6"/><path d="M44 56 L50 74 L56 56 Z M96 56 L100 68 L104 56 Z" fill="#e4f6ff" stroke="${t.plankDark}" stroke-width="3"/>`;
      break;
    case 'lava':
      deco = `<path d="M${x0 + 4} 34 Q64 24 ${x1 - 4} 34" fill="none" stroke="${t.accent}" stroke-width="5"/><path d="M${x0 + 8} 14 L${x1 - 8} 14" stroke="${t.trim}" stroke-width="3" opacity="0.6"/>`;
      break;
    case 'cloud':
      deco = `<circle cx="${(x0 + x1) / 2}" cy="20" r="12" fill="#ffffff"/><circle cx="${x0 + 30}" cy="40" r="8" fill="#eef6ff"/>`;
      break;
    default:
      break;
  }
  return `${body}${deco}${ink}`;
}

function buildTilesSvg() {
  const cells = [];
  TILE_THEMES.forEach((t, row) => {
    const parts = [
      { body: tileFill(t) + tileSurface(t), clip: null, edge: '' },
      { body: tileFill(t) + tileSurface(t), clip: 'capTL', edge: `<path d="M14 130 L14 28 Q14 0 42 0" fill="none" stroke="${INK}" stroke-width="6"/>` },
      { body: tileFill(t) + tileSurface(t), clip: 'capTR', edge: `<path d="M114 130 L114 28 Q114 0 86 0" fill="none" stroke="${INK}" stroke-width="6"/>` },
      { body: tileFill(t), clip: null, edge: '' },
      { body: tileFill(t), clip: 'capFL', edge: `<path d="M14 -2 L14 130" stroke="${INK}" stroke-width="6"/>` },
      { body: tileFill(t), clip: 'capFR', edge: `<path d="M114 -2 L114 130" stroke="${INK}" stroke-width="6"/>` },
      { body: tileThin(t, 'L'), clip: null, edge: '' },
      { body: tileThin(t, 'M'), clip: null, edge: '' },
      { body: tileThin(t, 'R'), clip: null, edge: '' },
    ];
    parts.forEach((part, col) => {
      cells.push(`
        <g transform="translate(${col * 128} ${row * 128})" clip-path="url(#tileCell)">
          <g filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">
            <g ${part.clip ? `clip-path="url(#${part.clip})"` : ''}>${part.body}</g>
            ${part.edge}
          </g>
        </g>`);
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="1152"><defs>${CRAYON_FILTER}${CAP_DEFS}</defs>${cells.join('')}</svg>`;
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

// 近景彩笔灌木丛（带小花），位于安全内区不跨接缝
function bgBush(x, baseY, w, fill, stroke, flower) {
  const h = w * 0.55;
  return `
    <g filter="url(#crayon)">
      <path d="M${x - w / 2} ${baseY} Q${x - w / 2} ${baseY - h} ${x - w / 6} ${baseY - h * 0.9} Q${x} ${baseY - h * 1.35} ${x + w / 5} ${baseY - h * 0.95} Q${x + w / 2} ${baseY - h} ${x + w / 2} ${baseY} Z"
        fill="${fill}" stroke="${stroke}" stroke-width="6"/>
      ${flower ? `<circle cx="${x - w / 5}" cy="${baseY - h * 0.6}" r="${w * 0.05}" fill="${flower}"/><circle cx="${x + w / 6}" cy="${baseY - h * 0.85}" r="${w * 0.045}" fill="${flower}"/><circle cx="${x + w / 3}" cy="${baseY - h * 0.4}" r="${w * 0.04}" fill="#fff6a8"/>` : ''}
    </g>`;
}

function bgRock(x, baseY, w, fill, stroke) {
  const h = w * 0.6;
  return `<path filter="url(#crayon)" d="M${x - w / 2} ${baseY} Q${x - w / 2.4} ${baseY - h} ${x} ${baseY - h} Q${x + w / 2.2} ${baseY - h * 0.9} ${x + w / 2} ${baseY} Z" fill="${fill}" stroke="${stroke}" stroke-width="6"/>`;
}

function bgPine(x, baseY, h, fill, stroke, snow) {
  const w = h * 0.55;
  return `
    <g filter="url(#crayon)">
      <rect x="${x - h * 0.04}" y="${baseY - h * 0.2}" width="${h * 0.08}" height="${h * 0.2}" fill="#8a6a54"/>
      <path d="M${x} ${baseY - h} L${x + w * 0.32} ${baseY - h * 0.66} L${x + w * 0.2} ${baseY - h * 0.66} L${x + w * 0.42} ${baseY - h * 0.38} L${x + w * 0.28} ${baseY - h * 0.38} L${x + w * 0.5} ${baseY - h * 0.16} L${x - w * 0.5} ${baseY - h * 0.16} L${x - w * 0.28} ${baseY - h * 0.38} L${x - w * 0.42} ${baseY - h * 0.38} L${x - w * 0.2} ${baseY - h * 0.66} L${x - w * 0.32} ${baseY - h * 0.66} Z"
        fill="${fill}" stroke="${stroke}" stroke-width="5"/>
      ${snow ? `<path d="M${x - w * 0.16} ${baseY - h * 0.8} L${x} ${baseY - h} L${x + w * 0.16} ${baseY - h * 0.8} Q${x} ${baseY - h * 0.74} ${x - w * 0.16} ${baseY - h * 0.8} Z" fill="#ffffff"/>` : ''}
    </g>`;
}

function abyss(water, wave) {
  return `
    <rect x="-20" y="656" width="1064" height="132" fill="${water}"/>
    ${periodicWaveLine(684, 7, 4, wave, 5, 0.55)}
    ${periodicWaveLine(724, 5, 6, wave, 4, 0.35)}`;
}

// 9 套地貌各拆成远景（不透明天空与远山）、中景、近景三层透明图，供 view.js 以 0.1 / 0.3 / 0.6 的速率视差滚动
function buildBackgroundLayers(themeIndex) {
  let sky = [];
  let far = '';
  let mid = '';
  let near = '';

  if (themeIndex === 0) {
    sky = [['0%', '#5cc0f5'], ['62%', '#c6efff'], ['100%', '#e8fbff']];
    far = `
      <circle cx="808" cy="128" r="96" fill="#fff7c2" opacity="0.4"/>
      <circle cx="808" cy="128" r="60" fill="#ffe770" stroke="#fff7c8" stroke-width="7"/>
      ${bgCloud(96, 70, 1.05, '#fffef8', '#9ecbe0')}${bgCloud(440, 50, 0.85, '#fffef8', '#9ecbe0')}${bgCloud(640, 190, 0.6, '#fffef8', '#9ecbe0')}
      <rect x="-20" y="440" width="1064" height="260" fill="#82d0ed"/>
      ${periodicWaveLine(470, 4, 7, '#e8fbff', 4, 0.7)}${periodicWaveLine(500, 5, 5, '#ffffff', 4, 0.45)}
      ${periodicBandPath(440, [[1, -26, 0.3], [2, 14, 1.8]], '#b6dec9', '#88baa2', 4, 452)}
      <g filter="url(#crayon)" opacity="0.9">
        <path d="M560 452 L584 404 L606 452 Z" fill="#fffdf6" stroke="#8ab6cc" stroke-width="4"/>
        <path d="M548 456 L618 456 L606 470 L560 470 Z" fill="#d99a6c" stroke="#a66c44" stroke-width="4"/>
        <path d="M262 232 Q274 220 286 232 Q298 220 310 232" fill="none" stroke="#6d9eb8" stroke-width="4"/>
      </g>`;
    mid = `
      ${bgPalm(200, 572, 186, -24, '#a68568', '#6cb984', 0.95)}${bgPalm(560, 580, 170, 26, '#a68568', '#6cb984', 0.88)}${bgPalm(860, 576, 160, -18, '#a68568', '#6cb984', 0.82)}
      ${periodicBandPath(548, [[1, 20, 1.4], [2, -14, 0.6], [3, 6, 2.2]], '#e9d79c', '#c8b273', 5)}
      ${periodicWaveLine(590, 4, 9, '#fff3c8', 5, 0.6)}`;
    near = `
      ${periodicBandPath(612, [[2, 11, 2.1], [3, -6, 0.4]], '#6fbe7f', '#4e955f', 5)}
      ${bgBush(150, 640, 150, '#58b06c', '#3c8250', '#ff7aa8')}${bgBush(470, 642, 120, '#62ba74', '#3c8250', '#ffb84d')}${bgBush(780, 640, 170, '#58b06c', '#3c8250', '#ff7aa8')}
      ${bgRock(330, 648, 70, '#d8c09a', '#a68c66')}${bgRock(640, 650, 54, '#d8c09a', '#a68c66')}
      ${abyss('#3da3de', '#ffffff')}`;
  } else if (themeIndex === 1) {
    sky = [['0%', '#161b3d'], ['55%', '#2a3366'], ['100%', '#3a4480']];
    far = `
      ${periodicCeilingPath(150, [[2, 30, 0.4], [5, 20, 1.5], [9, 10, 0.2]], '#232a55', '#1a2046', 4)}
      <g filter="url(#crayon)" opacity="0.5">
        <path d="M120 520 L150 330 L180 520 Z M680 520 L716 300 L752 520 Z M420 520 L440 400 L460 520 Z" fill="#4f5aa0" stroke="#353e78" stroke-width="5"/>
        <circle cx="300" cy="300" r="5" fill="#9cf0ff"/><circle cx="580" cy="250" r="4" fill="#c7f7ff"/><circle cx="860" cy="320" r="5" fill="#9cf0ff"/>
      </g>
      ${periodicBandPath(500, [[1, -22, 0.9], [3, 18, 2.1]], '#343c72', '#262d5c', 5)}`;
    mid = `
      <g filter="url(#crayon)">
        <path d="M170 600 L204 388 L238 600 Z" fill="#6fd6f2" stroke="#4696b8" stroke-width="5" opacity="0.8"/>
        <path d="M214 600 L236 456 L262 600 Z" fill="#9aeaff" stroke="#53a4c7" stroke-width="4" opacity="0.85"/>
        <path d="M520 590 L548 430 L576 590 Z" fill="#c59bff" stroke="#8a62c7" stroke-width="5" opacity="0.8"/>
        <path d="M790 600 L832 372 L874 600 Z" fill="#6fd6f2" stroke="#4696b8" stroke-width="5" opacity="0.8"/>
        <circle cx="204" cy="460" r="40" fill="#9cf0ff" opacity="0.15"/><circle cx="832" cy="460" r="46" fill="#9cf0ff" opacity="0.15"/>
      </g>
      ${periodicBandPath(580, [[2, 16, 0.3], [4, -10, 1.2]], '#2c3361', '#1e2347', 5)}`;
    near = `
      ${periodicCeilingPath(64, [[3, 26, 0.9], [7, 18, 0.3], [11, 9, 1.7]], '#141938', '#0c1028', 6)}
      <g filter="url(#crayon)">
        <path d="M140 80 L156 170 L172 80 Z M420 70 L432 140 L444 70 Z M700 80 L722 196 L744 80 Z" fill="#141938" stroke="#0c1028" stroke-width="5"/>
        <circle cx="300" cy="630" r="16" fill="#ff9ad6" stroke="#b05a92" stroke-width="4"/><rect x="296" y="630" width="8" height="20" fill="#d6c7ff"/>
        <circle cx="610" cy="626" r="20" fill="#7ef0ff" stroke="#3aa4c2" stroke-width="4"/><rect x="605" y="626" width="10" height="24" fill="#d6c7ff"/>
      </g>
      ${periodicBandPath(630, [[2, 8, 1.1], [5, -5, 0.4]], '#232a55', '#141938', 5)}
      ${abyss('#2d6394', '#9be8ff')}`;
  } else if (themeIndex === 2) {
    sky = [['0%', '#44b4f2'], ['58%', '#a2e2ff'], ['100%', '#dff7ff']];
    far = `
      <circle cx="220" cy="120" r="84" fill="#ffffff" opacity="0.36"/>
      <circle cx="220" cy="120" r="52" fill="#fff094" stroke="#ffffff" stroke-width="6"/>
      ${bgCloud(380, 70, 1.12, '#ffffff', '#9dcbe3')}${bgCloud(730, 116, 0.96, '#ffffff', '#9dcbe3')}
      ${periodicBandPath(400, [[2, 18, 0.5], [4, 12, 1.9], [6, 7, 0.1]], '#f2fbff', '#b9dff2', 4)}
      <rect x="-20" y="478" width="1064" height="240" fill="#5db9eb"/>
      ${periodicWaveLine(508, 5, 6, '#d9f4ff', 4, 0.6)}${periodicWaveLine(548, 6, 5, '#ffffff', 4, 0.5)}`;
    mid = `
      <g filter="url(#crayon)">
        <path d="M120 600 L150 420 Q190 380 230 420 L262 600 Z" fill="#a9c9a0" stroke="#6f9a6a" stroke-width="5"/>
        <path d="M150 420 Q190 400 230 420 L226 440 Q190 424 154 440 Z" fill="#7fc98a"/>
        <path d="M640 600 L676 380 Q730 340 784 380 L812 600 Z" fill="#a9c9a0" stroke="#6f9a6a" stroke-width="5"/>
        <path d="M676 380 Q730 360 784 380 L780 402 Q730 384 680 402 Z" fill="#7fc98a"/>
        <path d="M430 300 Q442 288 454 300 Q466 288 478 300" fill="none" stroke="#6d9eb8" stroke-width="4"/>
      </g>
      ${periodicBandPath(596, [[1, 14, 1.2], [3, -10, 0.5]], '#8fd1ae', '#64a684', 5)}`;
    near = `
      ${bgCloud(80, 560, 1.3, '#ffffff', '#b0d6ea')}${bgCloud(560, 580, 1.1, '#ffffff', '#b0d6ea')}
      ${periodicBandPath(626, [[2, 9, 0.6], [4, -6, 1.8]], '#ffffff', '#b9dff2', 5)}
      ${abyss('#2e8fd6', '#ffffff')}`;
  } else if (themeIndex === 3) {
    sky = [['0%', '#d6626b'], ['48%', '#f7a468'], ['100%', '#ffe29e']];
    far = `
      <circle cx="512" cy="372" r="126" fill="#ffe9a6" opacity="0.36"/>
      <circle cx="512" cy="372" r="86" fill="#ffd86e" stroke="#fff0b8" stroke-width="7"/>
      ${bgCloud(120, 96, 1.0, '#ffe6c7', '#d9987e')}${bgCloud(700, 124, 0.9, '#ffe6c7', '#d9987e')}
      ${periodicBandPath(466, [[1, -20, 0.5], [2, 16, 2.3]], '#d68e78', '#b06958', 4)}`;
    mid = `
      ${bgPalm(170, 580, 178, 24, '#8f554a', '#a36052', 0.9)}${bgPalm(840, 584, 166, -24, '#8f554a', '#a36052', 0.85)}
      <g filter="url(#crayon)">
        <rect x="364" y="420" width="46" height="170" rx="10" fill="#b0705f" stroke="#7d473e" stroke-width="5"/>
        <circle cx="379" cy="454" r="6" fill="#ffd999"/><circle cx="395" cy="454" r="6" fill="#ffd999"/>
        <path d="M374 480 L400 480 M372 520 L402 520 M372 556 L402 556" stroke="#7d473e" stroke-width="4"/>
        <path d="M352 420 L422 420 L410 404 L364 404 Z" fill="#e8a650" stroke="#7d473e" stroke-width="4"/>
        <rect x="620" y="444" width="40" height="146" rx="10" fill="#b0705f" stroke="#7d473e" stroke-width="5"/>
        <circle cx="633" cy="472" r="5" fill="#ffd999"/><circle cx="647" cy="472" r="5" fill="#ffd999"/>
      </g>
      ${periodicBandPath(566, [[1, 18, 2.1], [2, -14, 0.8]], '#b86c5c', '#8c4b40', 5)}`;
    near = `
      ${periodicBandPath(624, [[2, 10, 0.4], [3, -7, 1.6]], '#8c4b40', '#5e2e26', 5)}
      <g filter="url(#crayon)">
        <path d="M240 650 L240 590 M232 596 Q240 572 248 596" stroke="#5e2e26" stroke-width="7" fill="#ffb84d"/>
        <path d="M720 650 L720 584 M712 590 Q720 566 728 590" stroke="#5e2e26" stroke-width="7" fill="#ffb84d"/>
      </g>
      ${bgBush(470, 644, 130, '#a36052', '#6e3a30', '#ffd86e')}
      ${abyss('#4e6ea8', '#ffd89e')}`;
  } else if (themeIndex === 4) {
    sky = [['0%', '#5ccdbf'], ['58%', '#bff4e8'], ['100%', '#e8fff7']];
    far = `
      ${bgCloud(150, 72, 0.95, '#ffffff', '#94cfd1')}${bgCloud(640, 92, 0.9, '#ffffff', '#94cfd1')}
      ${periodicBandPath(400, [[1, -30, 0.1], [2, 22, 1.4]], '#9ad1be', '#6fa897', 5)}
      <g filter="url(#crayon)" opacity="0.7">
        <path d="M500 380 L530 380 L536 520 L494 520 Z" fill="#c8f6ff" stroke="#8ad6eb" stroke-width="3"/>
      </g>`;
    mid = `
      <g filter="url(#crayon)">
        <path d="M250 380 L320 380 L336 630 L236 630 Z" fill="#b8f4ff" stroke="#7cd4eb" stroke-width="4" opacity="0.92"/>
        <path d="M266 392 L262 612 M290 392 L292 616 M310 392 L318 612" stroke="#ffffff" stroke-width="5" opacity="0.85"/>
        <ellipse cx="286" cy="622" rx="64" ry="20" fill="#e6fcff" opacity="0.9"/>
        <path d="M720 410 L774 410 L786 630 L708 630 Z" fill="#b8f4ff" stroke="#7cd4eb" stroke-width="4" opacity="0.92"/>
        <path d="M736 422 L732 612 M758 422 L764 612" stroke="#ffffff" stroke-width="5" opacity="0.85"/>
        <ellipse cx="746" cy="622" rx="54" ry="18" fill="#e6fcff" opacity="0.9"/>
        <path d="M228 380 Q286 350 344 380 L344 396 L228 396 Z M700 410 Q746 384 794 410 L794 424 L700 424 Z" fill="#7cc2a5" stroke="#52967b" stroke-width="4"/>
      </g>
      ${bgPalm(500, 580, 156, 16, '#8f7558', '#5fa886', 0.84)}
      ${periodicBandPath(560, [[2, 18, 0.7], [3, -12, 2.0]], '#7cc2a5', '#52967b', 5)}`;
    near = `
      ${periodicBandPath(622, [[2, 9, 1.3], [5, -5, 0.2]], '#5aa888', '#3c7d63', 5)}
      <g filter="url(#crayon)">
        <path d="M120 650 Q116 600 108 576 M132 650 Q134 596 146 572 M126 650 Q126 590 126 560" fill="none" stroke="#3c7d63" stroke-width="7"/>
        <ellipse cx="126" cy="560" rx="6" ry="14" fill="#a06a40"/>
        <path d="M860 650 Q856 604 846 584 M872 650 Q876 600 888 580" fill="none" stroke="#3c7d63" stroke-width="7"/>
      </g>
      ${bgRock(520, 650, 80, '#8ea898', '#5c7a68')}${bgBush(690, 646, 110, '#5fae8a', '#3c7d63', '#9ae6ff')}
      ${abyss('#329ec2', '#ffffff')}`;
  } else if (themeIndex === 5) {
    sky = [['0%', '#141f42'], ['55%', '#283a6e'], ['100%', '#3e568c']];
    far = `
      <g filter="url(#crayon)">
        <circle cx="776" cy="134" r="60" fill="#fff2a6" opacity="0.22"/>
        <path d="M792 88 A44 44 0 1 0 812 168 A34 34 0 1 1 792 88 Z" fill="#fff099" stroke="#ffe166" stroke-width="4"/>
        <circle cx="148" cy="96" r="5" fill="#fff7c2"/><circle cx="268" cy="158" r="4" fill="#d9f2ff"/><circle cx="388" cy="88" r="5.5" fill="#fff7c2"/>
        <circle cx="512" cy="142" r="4" fill="#d9f2ff"/><circle cx="624" cy="94" r="5" fill="#fff7c2"/><circle cx="892" cy="216" r="4.5" fill="#d9f2ff"/>
        <circle cx="212" cy="252" r="3.5" fill="#fff399"/><circle cx="654" cy="256" r="3.5" fill="#fff399"/><circle cx="60" cy="190" r="4" fill="#fff7c2"/>
      </g>
      ${periodicBandPath(470, [[1, -22, 0.7], [2, 14, 2.2]], '#2f4a70', '#223a5a', 4)}`;
    mid = `
      ${bgPine(140, 590, 200, '#2b5a5c', '#183a3c', false)}${bgPine(380, 596, 170, '#2f6264', '#183a3c', false)}${bgPine(700, 592, 220, '#2b5a5c', '#183a3c', false)}${bgPine(900, 598, 160, '#2f6264', '#183a3c', false)}
      ${periodicBandPath(566, [[1, 16, 1.8], [3, -10, 0.4]], '#2d4d63', '#1f384a', 5)}`;
    near = `
      ${periodicBandPath(620, [[2, 10, 0.9], [4, -6, 2.0]], '#1f3d48', '#132a33', 5)}
      <g filter="url(#crayon)">
        <path d="M220 640 Q210 580 230 540 Q260 520 270 560" fill="none" stroke="#3a5a48" stroke-width="10"/>
        <circle cx="270" cy="560" r="12" fill="#ff9ad6" stroke="#b05a92" stroke-width="3"/>
        <path d="M640 640 Q650 590 630 556" fill="none" stroke="#3a5a48" stroke-width="9"/>
        <circle cx="630" cy="552" r="11" fill="#9ff0e1" stroke="#4aa596" stroke-width="3"/>
      </g>
      ${bgBush(440, 646, 140, '#2a5a52', '#163a34', '#fff27a')}${bgBush(860, 646, 120, '#2a5a52', '#163a34', '#ff9ad6')}
      ${abyss('#244d7a', '#b5dcff')}`;
  } else if (themeIndex === 6) {
    sky = [['0%', '#6474c4'], ['48%', '#a6b5ec'], ['100%', '#e8f0ff']];
    far = `
      ${periodicWaveLine(150, 26, 2, '#9bf5d8', 34, 0.3)}${periodicWaveLine(192, 20, 2, '#d4b8ff', 26, 0.26)}
      <circle cx="800" cy="136" r="68" fill="#ffffff" opacity="0.32"/>
      <circle cx="800" cy="136" r="44" fill="#fff9d6" stroke="#ffffff" stroke-width="6"/>
      ${periodicBandPath(430, [[2, -50, 0.4], [4, 22, 1.8], [6, -12, 0.8]], '#dceeff', '#a5c4e6', 5)}`;
    mid = `
      ${bgPine(180, 584, 170, '#4f8fa8', '#2e6680', true)}${bgPine(420, 590, 140, '#5a9ab2', '#2e6680', true)}${bgPine(760, 586, 180, '#4f8fa8', '#2e6680', true)}
      ${periodicBandPath(556, [[1, 18, 1.0], [3, -14, 2.2]], '#c4e2f8', '#87b2d9', 5)}`;
    near = `
      ${periodicBandPath(620, [[2, 10, 0.5], [3, -7, 1.9]], '#f4fbff', '#a5c4e6', 5)}
      <g filter="url(#crayon)">
        <circle cx="300" cy="628" r="20" fill="#ffffff" stroke="#9cc6e8" stroke-width="4"/>
        <circle cx="300" cy="596" r="14" fill="#ffffff" stroke="#9cc6e8" stroke-width="4"/>
        <path d="M300 598 L312 600" stroke="#ff9838" stroke-width="5"/>
        <circle cx="296" cy="592" r="2.5" fill="${INK}"/>
        <path d="M290 584 L310 584 L306 572 L294 572 Z" fill="#ff6b8b" stroke="${INK}" stroke-width="3"/>
        <path d="M700 650 L716 600 L732 650 Z M740 650 L752 616 L764 650 Z" fill="#c9f2ff" stroke="#78b3dc" stroke-width="4"/>
      </g>
      ${abyss('#538ac9', '#ffffff')}`;
  } else if (themeIndex === 7) {
    sky = [['0%', '#38162a'], ['54%', '#83313c'], ['100%', '#cf6246']];
    far = `
      <circle cx="246" cy="176" r="80" fill="#ffb866" opacity="0.28"/>
      <circle cx="246" cy="176" r="48" fill="#ff9e4a" stroke="#ffd28a" stroke-width="5"/>
      <g filter="url(#crayon)" opacity="0.9">
        <path d="M402 520 L488 260 L548 260 L634 520 Z" fill="#5e2835" stroke="#3d1720" stroke-width="5"/>
        <path d="M490 260 Q518 228 546 260" fill="none" stroke="#ff9442" stroke-width="11"/>
        <path d="M498 224 Q484 186 512 160 Q544 146 564 172" fill="none" stroke="#b87c78" stroke-width="20" opacity="0.4"/>
        <path d="M500 270 L486 330 L506 380" fill="none" stroke="#ff7a3a" stroke-width="7" opacity="0.8"/>
      </g>
      ${periodicBandPath(506, [[1, -22, 0.3], [3, 16, 1.5]], '#6e2e3b', '#4a1c26', 5)}`;
    mid = `
      <g filter="url(#crayon)">
        <path d="M746 580 L746 400 L768 400 L768 420 L788 420 L788 400 L810 400 L810 420 L830 420 L830 400 L852 400 L852 580 Z" fill="#4a1e2b" stroke="#2e1019" stroke-width="5"/>
        <rect x="786" y="452" width="26" height="36" rx="12" fill="#ff9642" opacity="0.8"/>
        <path d="M150 590 L180 470 L210 590 Z M250 590 L270 510 L290 590 Z" fill="#3e1a24" stroke="#2a0f17" stroke-width="5"/>
      </g>
      ${periodicBandPath(584, [[2, 14, 1.1], [4, -9, 2.3]], '#52212d', '#33121a', 5)}`;
    near = `
      ${periodicBandPath(626, [[2, 9, 0.2], [5, -5, 1.4]], '#3a1820', '#220c12', 5)}
      <g filter="url(#crayon)">
        <path d="M330 646 L346 600 L362 646 Z" fill="#2a0f17" stroke="#ff6a2a" stroke-width="4"/>
        <path d="M600 646 L612 612 L624 646 Z" fill="#2a0f17" stroke="#ff6a2a" stroke-width="4"/>
        <circle cx="470" cy="636" r="12" fill="#ff6a2a" opacity="0.5"/>
      </g>
      ${abyss('#e36436', '#ffe078')}`;
  } else {
    // 9: 云端奖励关（彩虹天空，下方是更深的云海）
    sky = [['0%', '#8fd2ff'], ['55%', '#ffd6ec'], ['100%', '#fff4d6']];
    far = `
      <g filter="url(#crayon)" opacity="0.85">
        <path d="M120 520 A392 330 0 0 1 904 520" fill="none" stroke="#ff8fab" stroke-width="22"/>
        <path d="M146 520 A366 304 0 0 1 878 520" fill="none" stroke="#ffd84d" stroke-width="22"/>
        <path d="M172 520 A340 278 0 0 1 852 520" fill="none" stroke="#7ee08f" stroke-width="22"/>
        <path d="M198 520 A314 252 0 0 1 826 520" fill="none" stroke="#7cc8ff" stroke-width="22"/>
      </g>
      <circle cx="140" cy="110" r="52" fill="#fff6b0" stroke="#ffffff" stroke-width="6"/>
      ${periodicBandPath(470, [[2, 16, 0.4], [5, 10, 1.6]], '#ffffff', '#d8e6fb', 4)}`;
    mid = `
      ${bgCloud(80, 300, 1.3, '#ffffff', '#c9dcf5')}${bgCloud(600, 260, 1.1, '#ffffff', '#c9dcf5')}
      <g fill="#fff27a" opacity="0.85"><circle cx="320" cy="220" r="5"/><circle cx="470" cy="160" r="4"/><circle cx="820" cy="200" r="5"/></g>
      ${periodicBandPath(560, [[3, 14, 0.9], [6, 8, 2.1]], '#fbf3ff', '#d6c1ea', 5)}`;
    near = `
      ${periodicBandPath(616, [[2, 12, 1.4], [5, 7, 0.3]], '#ffffff', '#c9dcf5', 5)}
      <rect x="-20" y="656" width="1064" height="132" fill="#d8ecff"/>
      ${periodicBandPath(690, [[3, 10, 0.2], [7, 6, 1.1]], '#ffffff', '#c9dcf5', 4)}`;
  }

  const wrap = (body, withSky) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        ${sky.map(([off, col]) => `<stop offset="${off}" stop-color="${col}"/>`).join('')}
      </linearGradient>
      ${CRAYON_FILTER}
    </defs>
    ${withSky ? '<rect width="1024" height="768" fill="url(#sky)"/>' : ''}
    ${body}
  </svg>`;
  return { far: wrap(far, true), mid: wrap(mid, false), near: wrap(near, false) };
}

// 地貌装饰图集（5×4）：底边贴地，view.js 按装饰底部对齐地面绘制
function buildDecorCells() {
  const palm = W(`
    <path d="M118 250 Q108 170 140 92" fill="none" stroke="#a8743e" stroke-width="22"/>
    <path d="M114 220 L128 214 M112 186 L128 180 M118 152 L134 148 M126 120 L142 118" stroke="#7d5228" stroke-width="6"/>
    <path d="M140 92 Q90 70 52 112 M140 92 Q110 44 64 50 M140 92 Q150 36 200 44 M140 92 Q196 74 222 118 M140 92 Q176 110 184 150" fill="none" stroke="#3eb858" stroke-width="20"/>
    <path d="M140 92 Q90 70 52 112 M140 92 Q150 36 200 44 M140 92 Q196 74 222 118" fill="none" stroke="${INK}" stroke-width="4" opacity="0.6"/>
    <circle cx="128" cy="104" r="12" fill="#8a5a2c" stroke="${INK}" stroke-width="5"/><circle cx="152" cy="106" r="12" fill="#8a5a2c" stroke="${INK}" stroke-width="5"/>`);
  const flowerBush = W(`
    <path d="M30 250 Q24 160 90 160 Q110 110 160 130 Q226 130 226 250 Z" fill="#4fbf62" stroke="${INK}" stroke-width="9"/>
    <circle cx="80" cy="190" r="16" fill="#ff7aa8" stroke="${INK}" stroke-width="5"/><circle cx="80" cy="190" r="6" fill="#fff27a"/>
    <circle cx="150" cy="160" r="16" fill="#ffb84d" stroke="${INK}" stroke-width="5"/><circle cx="150" cy="160" r="6" fill="#fff27a"/>
    <circle cx="186" cy="212" r="14" fill="#c08bff" stroke="${INK}" stroke-width="5"/><circle cx="186" cy="212" r="5" fill="#fff27a"/>`);
  const shell = W(`
    <path d="M60 248 Q50 150 128 130 Q206 150 196 248 Z" fill="#ffc7d6" stroke="${INK}" stroke-width="9"/>
    <path d="M128 136 L128 246 M94 146 L82 246 M162 146 L174 246" stroke="#e88aa6" stroke-width="7"/>
    <ellipse cx="128" cy="248" rx="80" ry="10" fill="#e8d6a8"/>`);
  const crystal = W(`
    <path d="M90 250 L104 110 L128 70 L150 112 L160 250 Z" fill="#7ef0ff" stroke="${INK}" stroke-width="9"/>
    <path d="M40 250 L54 160 L76 136 L94 170 L96 250 Z" fill="#c59bff" stroke="${INK}" stroke-width="8"/>
    <path d="M160 250 L170 172 L196 150 L212 186 L208 250 Z" fill="#9aeaff" stroke="${INK}" stroke-width="8"/>
    <path d="M118 100 L114 200" stroke="#ffffff" stroke-width="8" opacity="0.8"/>`);
  const mushroom = W(`
    <path d="M108 250 L112 170 L146 170 L150 250 Z" fill="#fff4e0" stroke="${INK}" stroke-width="8"/>
    <path d="M40 176 Q50 84 128 80 Q206 84 216 176 Z" fill="#ff6b6b" stroke="${INK}" stroke-width="9"/>
    <circle cx="94" cy="128" r="14" fill="#ffffff"/><circle cx="150" cy="110" r="12" fill="#ffffff"/><circle cx="178" cy="150" r="10" fill="#ffffff"/>`);
  const stalagmite = W(`
    <path d="M70 250 L110 70 L132 120 L150 60 L190 250 Z" fill="#6a72aa" stroke="${INK}" stroke-width="9"/>
    <path d="M112 100 L104 230 M150 96 L158 230" stroke="#9aa2d8" stroke-width="7" opacity="0.8"/>`);
  const totem = W(`
    <rect x="84" y="40" width="88" height="210" rx="14" fill="#c97a52" stroke="${INK}" stroke-width="9"/>
    <path d="M60 46 L196 46 L180 20 L76 20 Z" fill="#e8a650" stroke="${INK}" stroke-width="8"/>
    <circle cx="108" cy="90" r="11" fill="#fff6c8" stroke="${INK}" stroke-width="5"/><circle cx="148" cy="90" r="11" fill="#fff6c8" stroke="${INK}" stroke-width="5"/>
    <path d="M104 124 Q128 142 152 124" fill="none" stroke="${INK}" stroke-width="7"/>
    <path d="M90 168 L166 168 M90 210 L166 210" stroke="${INK}" stroke-width="6"/>
    <path d="M100 188 L114 176 L128 188 L142 176 L156 188" fill="none" stroke="#4fc6c0" stroke-width="6"/>`);
  const tikiTorch = W(`
    <path d="M118 250 L122 120 L134 120 L138 250 Z" fill="#a8743e" stroke="${INK}" stroke-width="7"/>
    <path d="M100 122 L156 122 L148 96 L108 96 Z" fill="#7d5228" stroke="${INK}" stroke-width="7"/>
    <path d="M128 28 Q160 60 150 92 Q128 104 106 92 Q96 60 128 28 Z" fill="#ff8a3a" stroke="${INK}" stroke-width="7"/>
    <path d="M128 56 Q142 74 136 88 Q128 94 120 88 Q116 74 128 56 Z" fill="#ffe066"/>`);
  const reeds = W(`
    <path d="M90 250 Q84 160 70 100 M120 250 Q122 150 128 70 M150 250 Q156 170 176 110 M108 250 Q100 190 96 150" fill="none" stroke="#3c9a6a" stroke-width="10"/>
    <ellipse cx="128" cy="78" rx="10" ry="26" fill="#a0683a" stroke="${INK}" stroke-width="6"/>
    <ellipse cx="72" cy="104" rx="9" ry="22" fill="#a0683a" stroke="${INK}" stroke-width="6"/>`);
  const mossRock = W(`
    <path d="M40 250 Q36 150 110 140 Q190 120 216 250 Z" fill="#8ea898" stroke="${INK}" stroke-width="9"/>
    <path d="M60 170 Q110 128 200 172 Q170 160 130 162 Q90 162 60 170 Z" fill="#5fbf86"/>
    <path d="M76 168 Q78 190 72 204 M160 166 Q164 186 160 198" fill="none" stroke="#5fbf86" stroke-width="7"/>`);
  const nightTree = W(`
    <path d="M118 250 Q112 190 126 140" fill="none" stroke="#5a4038" stroke-width="22"/>
    <circle cx="128" cy="100" r="74" fill="#2f6b66" stroke="${INK}" stroke-width="9"/>
    <circle cx="90" cy="80" r="8" fill="#fff27a"/><circle cx="160" cy="120" r="7" fill="#fff27a"/><circle cx="140" cy="60" r="6" fill="#9ff0e1"/>`);
  const glowFlower = W(`
    <path d="M128 250 Q120 190 132 130" fill="none" stroke="#3a7a5a" stroke-width="10"/>
    <path d="M128 200 Q96 186 84 160 Q114 166 128 196" fill="#3f978d" stroke="${INK}" stroke-width="5"/>
    <circle cx="132" cy="116" r="40" fill="#ff9ad6" opacity="0.35"/>
    <path d="M132 86 Q150 100 160 116 Q148 136 132 146 Q116 136 104 116 Q114 100 132 86 Z" fill="#ff9ad6" stroke="${INK}" stroke-width="7"/>
    <circle cx="132" cy="116" r="10" fill="#fff6a8"/>`);
  const snowPine = W(`
    <rect x="118" y="214" width="20" height="36" fill="#8a6a54" stroke="${INK}" stroke-width="6"/>
    <path d="M128 20 L176 90 L156 90 L196 150 L170 150 L214 214 L42 214 L86 150 L60 150 L100 90 L80 90 Z" fill="#4f8fa8" stroke="${INK}" stroke-width="9"/>
    <path d="M104 74 L128 30 L152 74 Q128 66 104 74 Z M74 140 L100 108 Q128 122 156 108 L182 140 Q128 128 74 140 Z" fill="#ffffff"/>`);
  const snowman = W(`
    <circle cx="128" cy="196" r="52" fill="#ffffff" stroke="${INK}" stroke-width="9"/>
    <circle cx="128" cy="110" r="38" fill="#ffffff" stroke="${INK}" stroke-width="9"/>
    <circle cx="116" cy="102" r="5" fill="${INK}"/><circle cx="142" cy="102" r="5" fill="${INK}"/>
    <path d="M128 114 L156 120 L128 124 Z" fill="#ff9838" stroke="${INK}" stroke-width="4"/>
    <path d="M90 140 Q128 154 166 140" fill="none" stroke="#ff6b8b" stroke-width="14"/>
    <path d="M96 76 L160 76 L150 46 L106 46 Z" fill="#5a7ad8" stroke="${INK}" stroke-width="7"/>`);
  const lavaRock = W(`
    <path d="M40 250 L60 150 L110 120 L170 130 L214 250 Z" fill="#4e2630" stroke="${INK}" stroke-width="9"/>
    <path d="M80 170 L110 200 L100 240 M150 150 L166 196 L190 220" fill="none" stroke="#ff6a2a" stroke-width="8"/>
    <path d="M80 170 L110 200 L100 240 M150 150 L166 196 L190 220" fill="none" stroke="#ffd06b" stroke-width="3"/>`);
  const skullPost = W(`
    <rect x="118" y="120" width="20" height="130" fill="#6a4a3a" stroke="${INK}" stroke-width="7"/>
    <path d="M84 104 Q84 50 128 50 Q172 50 172 104 Q172 128 156 132 L156 150 L100 150 L100 132 Q84 128 84 104 Z" fill="#f4ecd8" stroke="${INK}" stroke-width="8"/>
    <circle cx="110" cy="100" r="12" fill="${INK}"/><circle cx="146" cy="100" r="12" fill="${INK}"/>
    <path d="M114 150 L114 136 M128 150 L128 136 M142 150 L142 136" stroke="${INK}" stroke-width="5"/>`);
  const sparkle = W(`
    <path d="M128 40 L146 110 L216 128 L146 146 L128 216 L110 146 L40 128 L110 110 Z" fill="#fff6a8" stroke="#ffd84d" stroke-width="7"/>
    <circle cx="128" cy="128" r="18" fill="#ffffff"/>`);
  const tuft = W(`
    <path d="M30 256 Q60 150 72 100 Q90 170 100 256 Z M80 256 Q110 120 130 60 Q150 140 168 256 Z M150 256 Q180 150 198 110 Q206 190 226 256 Z" fill="#3a9a52" stroke="#21633a" stroke-width="8"/>`);
  const gate = W(`
    <path d="M30 250 L30 140 A98 98 0 0 1 226 140 L226 250" fill="none" stroke="#ff8fab" stroke-width="18"/>
    <path d="M50 250 L50 140 A78 78 0 0 1 206 140 L206 250" fill="none" stroke="#ffd84d" stroke-width="18"/>
    <path d="M70 250 L70 140 A58 58 0 0 1 186 140 L186 250" fill="none" stroke="#7ee08f" stroke-width="18"/>
    <path d="M88 250 L88 140 A40 40 0 0 1 168 140 L168 250" fill="none" stroke="#7cc8ff" stroke-width="16"/>
    <circle cx="128" cy="40" r="14" fill="#fff6a8" stroke="${INK}" stroke-width="5"/>`);
  const fgRock = W(`
    <path d="M20 256 Q30 150 120 140 Q220 130 240 256 Z" fill="#6c5a50" stroke="${INK}" stroke-width="10"/>
    <path d="M60 190 Q120 160 200 196" fill="none" stroke="#9a8578" stroke-width="10"/>`);
  return [palm, flowerBush, shell, crystal, mushroom, stalagmite, totem, tikiTorch, reeds, mossRock, nightTree, glowFlower, snowPine, snowman, lavaRock, skullPost, sparkle, tuft, gate, fgRock];
}

// 机关图集（5×5）：木筏、塌台、落石、水滴、冰柱、椰子、喷火口、火柱、落雷、冰锥、晶石、泡泡、瀑布、荷叶、浮木、熔岩台……
function buildHazardCells() {
  const raft = W(`
    <rect x="12" y="96" width="232" height="44" rx="14" fill="#c98f52" stroke="${INK}" stroke-width="9"/>
    <path d="M58 98 L58 138 M104 98 L104 138 M150 98 L150 138 M196 98 L196 138" stroke="#8a5a2c" stroke-width="7"/>
    <path d="M30 118 L226 118" stroke="#f4cf90" stroke-width="6" opacity="0.8"/>
    <path d="M40 92 Q48 82 56 92 M200 92 Q208 82 216 92" fill="none" stroke="#7d5228" stroke-width="8"/>
    <path d="M22 150 Q56 138 90 150 T160 150 T234 150" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity="0.82"/>`);
  const crumble = W(`
    <path d="M10 70 L246 70 L238 150 L18 150 Z" fill="#b8865a" stroke="${INK}" stroke-width="9"/>
    <path d="M10 70 L246 70 L244 92 L12 92 Z" fill="#d9a870"/>
    <path d="M84 72 L96 112 L86 148 M170 72 L160 116 L174 148" fill="none" stroke="#7d5228" stroke-width="6"/>`);
  const crumbleCracked = W(`
    <path d="M10 70 L246 70 L238 150 L18 150 Z" fill="#a8764c" stroke="${INK}" stroke-width="9"/>
    <path d="M60 72 L84 104 L66 148 M128 72 L118 108 L140 148 M196 72 L178 112 L198 148 M84 104 L118 108 L178 112" fill="none" stroke="${INK}" stroke-width="6"/>
    <circle cx="40" cy="170" r="8" fill="#a8764c" stroke="${INK}" stroke-width="4"/><circle cx="210" cy="178" r="6" fill="#a8764c" stroke="${INK}" stroke-width="4"/>`);
  const fallRock = W(`
    <path d="M60 80 Q70 30 130 32 Q200 30 206 96 Q214 170 140 196 Q60 200 46 140 Q40 104 60 80 Z" fill="#8a8fb0" stroke="${INK}" stroke-width="10"/>
    <path d="M90 80 Q120 60 160 76" fill="none" stroke="#c2c6e0" stroke-width="10"/>
    <path d="M110 120 L140 150 L170 130" fill="none" stroke="#5a5f80" stroke-width="7"/>`);
  const drip = W(`
    <path d="M128 40 Q170 120 170 160 Q170 206 128 206 Q86 206 86 160 Q86 120 128 40 Z" fill="#7ee0ff" stroke="${INK}" stroke-width="9"/>
    <path d="M110 140 Q108 170 124 184" fill="none" stroke="#ffffff" stroke-width="9"/>`);
  const icicle = W(`
    <path d="M70 30 L186 30 L150 80 L128 230 L106 80 Z" fill="#d6f4ff" stroke="${INK}" stroke-width="9"/>
    <path d="M112 44 L124 190" stroke="#ffffff" stroke-width="9"/>
    <path d="M70 30 L186 30" stroke="#9cc6e8" stroke-width="12"/>`);
  const coconut = W(`
    <circle cx="128" cy="132" r="76" fill="#8a5a2c" stroke="${INK}" stroke-width="10"/>
    <path d="M80 100 Q110 70 150 78" fill="none" stroke="#c49060" stroke-width="10"/>
    <circle cx="110" cy="150" r="9" fill="${INK}"/><circle cx="146" cy="150" r="9" fill="${INK}"/><circle cx="128" cy="178" r="9" fill="${INK}"/>
    <path d="M128 56 Q150 24 186 34" fill="none" stroke="#3eb858" stroke-width="12"/>`);
  const vent = W(`
    <path d="M40 250 L64 170 L192 170 L216 250 Z" fill="#3a1820" stroke="${INK}" stroke-width="9"/>
    <ellipse cx="128" cy="172" rx="66" ry="16" fill="#ff6a2a" stroke="${INK}" stroke-width="7"/>
    <ellipse cx="128" cy="172" rx="40" ry="8" fill="#ffe066"/>`);
  const flameColumn = W(`
    <path d="M128 6 Q190 60 176 130 Q200 180 168 250 L88 250 Q56 180 80 130 Q66 60 128 6 Z" fill="#ff7a2a" stroke="${INK}" stroke-width="9"/>
    <path d="M128 60 Q164 100 152 150 Q166 190 146 250 L110 250 Q90 190 104 150 Q92 100 128 60 Z" fill="#ffd34d"/>
    <path d="M128 130 Q144 160 136 200 L120 200 Q112 160 128 130 Z" fill="#fff8d0"/>`);
  const bolt = W(`
    <path d="M150 4 L84 120 L130 120 L96 252 L190 100 L140 100 L180 4 Z" fill="#fff27a" stroke="${INK}" stroke-width="10"/>
    <path d="M150 20 L112 104" stroke="#ffffff" stroke-width="8"/>`);
  const iceCone = W(`
    <path d="M20 200 L210 130 L236 200 Z" fill="#c9f2ff" stroke="${INK}" stroke-width="10"/>
    <path d="M60 186 L200 144" stroke="#ffffff" stroke-width="10"/>
    <path d="M150 200 L170 160 M100 200 L116 172" stroke="#78b3dc" stroke-width="6"/>`);
  const crystalShard = W(`
    <path d="M128 10 L176 90 L150 246 L106 246 L80 90 Z" fill="#c59bff" stroke="${INK}" stroke-width="10"/>
    <path d="M118 40 L108 200" stroke="#ffffff" stroke-width="10"/>
    <path d="M128 10 L128 246" stroke="#8a62c7" stroke-width="5" opacity="0.7"/>`);
  const bubble = W(`
    <circle cx="128" cy="128" r="94" fill="#9ae6ff" fill-opacity="0.55" stroke="#4aa6d8" stroke-width="10"/>
    <path d="M80 94 Q96 66 128 62" fill="none" stroke="#ffffff" stroke-width="14"/>
    <circle cx="170" cy="160" r="12" fill="#ffffff" opacity="0.8"/>`);
  const gushColumn = W(`
    <rect x="66" y="0" width="124" height="256" fill="#b8f4ff" stroke="#5ab8d8" stroke-width="8"/>
    <path d="M90 0 L86 256 M128 0 L132 256 M166 0 L162 256" stroke="#ffffff" stroke-width="10" opacity="0.85"/>`);
  const lily = W(`
    <path d="M20 140 Q20 90 128 86 Q236 90 236 140 Q236 186 128 188 Q20 186 20 140 Z M128 138 L200 104" fill="#5fc47a" stroke="${INK}" stroke-width="9"/>
    <path d="M128 138 L200 104 L224 128 Z" fill="#7ad8f0"/>
    <path d="M60 140 Q100 120 128 138" fill="none" stroke="#3a8a52" stroke-width="7"/>
    <circle cx="90" cy="116" r="14" fill="#ff9ad6" stroke="${INK}" stroke-width="5"/>`);
  const log = W(`
    <rect x="10" y="88" width="236" height="64" rx="30" fill="#9a6a3e" stroke="${INK}" stroke-width="9"/>
    <ellipse cx="226" cy="120" rx="18" ry="30" fill="#e0b070" stroke="${INK}" stroke-width="7"/>
    <path d="M40 106 L190 106 M60 134 L170 134" stroke="#6e4a28" stroke-width="7"/>
    <path d="M70 88 Q74 70 90 72" fill="none" stroke="#5fbf86" stroke-width="8"/>`);
  const lavaLift = W(`
    <path d="M10 76 L246 76 L230 150 L26 150 Z" fill="#3c2a36" stroke="${INK}" stroke-width="9"/>
    <path d="M10 76 L246 76 L244 96 L12 96 Z" fill="#5a4050"/>
    <path d="M40 150 Q60 196 86 150 M170 150 Q192 200 216 150" fill="#ff6a2a" stroke="${INK}" stroke-width="6"/>
    <path d="M60 120 L200 120" stroke="#ff9a3a" stroke-width="6"/>`);
  const warnMarker = W(`
    <ellipse cx="128" cy="200" rx="104" ry="34" fill="#ff5a5a" fill-opacity="0.35" stroke="#ff3a3a" stroke-width="10"/>
    <path d="M128 40 L128 140" stroke="#ff3a3a" stroke-width="22"/>
    <circle cx="128" cy="172" r="12" fill="#ff3a3a"/>`);
  const warpRainbow = W(`
    <path d="M26 200 A102 102 0 0 1 230 200" fill="none" stroke="#ff8fab" stroke-width="22"/>
    <path d="M50 200 A78 78 0 0 1 206 200" fill="none" stroke="#ffd84d" stroke-width="22"/>
    <path d="M74 200 A54 54 0 0 1 182 200" fill="none" stroke="#7ee08f" stroke-width="22"/>
    <path d="M98 200 A30 30 0 0 1 158 200" fill="none" stroke="#7cc8ff" stroke-width="20"/>
    <circle cx="40" cy="206" r="22" fill="#ffffff" stroke="#c9dcf5" stroke-width="6"/><circle cx="216" cy="206" r="22" fill="#ffffff" stroke="#c9dcf5" stroke-width="6"/>`);
  const iceCrumble = W(`
    <path d="M10 74 L246 74 L236 150 L20 150 Z" fill="#bfe9ff" stroke="${INK}" stroke-width="9"/>
    <path d="M60 76 L84 108 L70 148 M150 76 L136 112 L160 148 M84 108 L136 112" fill="none" stroke="#5078a6" stroke-width="6"/>
    <path d="M30 92 L90 92" stroke="#ffffff" stroke-width="8"/>`);
  const snowball = W(`
    <circle cx="128" cy="132" r="96" fill="#ffffff" stroke="${INK}" stroke-width="10"/>
    <path d="M70 90 Q100 60 150 70" fill="none" stroke="#c9e6ff" stroke-width="12"/>
    <path d="M90 170 Q128 196 176 160" fill="none" stroke="#9cc6e8" stroke-width="8"/>`);
  const boulderChute = W(`
    <path d="M10 256 L20 90 Q128 20 236 90 L246 256 Z" fill="#7a5a48" stroke="${INK}" stroke-width="10"/>
    <path d="M60 256 L66 140 Q128 96 190 140 L196 256 Z" fill="#2a1a14"/>`);
  const smoke = W(`
    <circle cx="100" cy="150" r="56" fill="#c8c0c8" opacity="0.85"/><circle cx="160" cy="120" r="48" fill="#d8d0d8" opacity="0.85"/><circle cx="128" cy="80" r="40" fill="#e8e0e8" opacity="0.8"/>`);
  const splash = W(`
    <path d="M40 220 Q60 140 80 210 M110 220 Q128 100 146 220 M176 210 Q196 140 216 220" fill="none" stroke="#7ee0ff" stroke-width="16"/>
    <circle cx="70" cy="120" r="12" fill="#bff0ff"/><circle cx="186" cy="110" r="10" fill="#bff0ff"/><circle cx="128" cy="70" r="12" fill="#bff0ff"/>`);
  const lavaPillar = W(`
    <rect x="70" y="0" width="116" height="256" rx="30" fill="#ff5a2a" stroke="${INK}" stroke-width="9"/>
    <rect x="96" y="0" width="64" height="256" rx="24" fill="#ffd34d"/>
    <path d="M128 20 L128 236" stroke="#fff8d0" stroke-width="12"/>`);
  return [raft, crumble, crumbleCracked, fallRock, drip, icicle, coconut, vent, flameColumn, bolt, iceCone, crystalShard, bubble, gushColumn, lily, log, lavaLift, warnMarker, warpRainbow, iceCrumble, snowball, boulderChute, smoke, splash, lavaPillar];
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
  want('tiles') && renderWebp(buildTilesSvg(), join(OUT, 'tiles.webp'), 3, 92),
  want('decor') && renderAtlas(buildDecorCells(), 5, 4, '', join(OUT, 'decor.webp')),
  want('hazards') && renderAtlas(buildHazardCells(), 5, 5, '', join(OUT, 'hazards.webp')),
  want('title') && renderWebp(buildTitleSvg(), join(OUT, 'title.webp'), 2.5, 92),
  want('ending') && renderWebp(buildEndingSvg(), join(OUT, 'ending.webp'), 2.5, 92),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => {
    if (!want('bgs')) return [];
    const layers = buildBackgroundLayers(i);
    return ['far', 'mid', 'near'].map((name) => renderWebp(layers[name], join(OUT, `bg-${i + 1}-${name}.webp`), 2.5, 92));
  }),
]);

const boardTiles = await Promise.all([
  sharp(join(OUT, 'title.webp')).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'characters.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'enemies.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'items.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'bosses.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
  sharp(join(OUT, 'hazards.webp')).flatten({ background: '#122244' }).resize(480, 360, { fit: 'contain', background: '#122244' }).toBuffer(),
]);

await sharp({
  create: { width: 1480, height: 760, channels: 4, background: '#0e1b38' },
})
  .composite(boardTiles.map((input, i) => ({ input, left: 16 + (i % 3) * 488, top: 16 + Math.floor(i / 3) * 372 })))
  .webp({ quality: 88 })
  .toFile(join(DOC_OUT, 'storyboard.webp'));

console.log('Generated Adventure Island crayon assets in', OUT, 'and', DOC_OUT);
