// 把 public/assets 里的彩笔素材拼成几张带名字的总览图，方便设计时挑素材。
// 运行：node docs/design/platform-map-redesign/build-asset-sheets.mjs
import { readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../../public/assets/', import.meta.url));
const out = fileURLToPath(new URL('./asset-sheets/', import.meta.url));
mkdirSync(out, { recursive: true });
const files = readdirSync(root).filter(name => /\.(webp|png)$/.test(name)).sort();
const CELL = 168, LABEL = 22, COLS = 10, PER = 60;
const sheets = [];
for (let start = 0; start < files.length; start += PER) {
  const part = files.slice(start, start + PER);
  const rows = Math.ceil(part.length / COLS);
  const composites = [];
  for (const [index, name] of part.entries()) {
    const col = index % COLS, row = Math.floor(index / COLS);
    const x = col * CELL, y = row * (CELL + LABEL);
    const thumb = await sharp(root + name).resize(CELL - 10, CELL - 10, { fit: 'contain', background: { r: 255, g: 253, b: 246, alpha: 1 } }).png().toBuffer();
    composites.push({ input: thumb, left: x + 5, top: y + 5 });
    const label = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + CELL + '" height="' + LABEL + '"><rect width="100%" height="100%" fill="#fffdf6"/><text x="4" y="15" font-family="PingFang SC, sans-serif" font-size="11" fill="#4a4638">' + name.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text></svg>');
    composites.push({ input: label, left: x, top: y + CELL });
  }
  const file = out + 'sheet-' + (sheets.length + 1) + '.webp';
  await sharp({ create: { width: COLS * CELL, height: rows * (CELL + LABEL), channels: 3, background: '#fffdf6' } }).composite(composites).webp({ quality: 88 }).toFile(file);
  sheets.push(file);
}
console.log(sheets.join('\n'));
