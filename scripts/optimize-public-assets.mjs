#!/usr/bin/env node
/**
 * 把 public/assets 里的 PNG 压成高质量 WebP（保留分辨率与透明），
 * 同步改运行时引用，并移走不应进安装包的 _backup 目录。
 *
 * 用法：node scripts/optimize-public-assets.mjs
 * 画质：quality 92 / alphaQuality 100，对齐现有图集脚本。
 */
import { mkdirSync, readdirSync, renameSync, rmSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'public', 'assets');
const archive = join(root, 'archive');
const QUALITY = { quality: 92, alphaQuality: 100, effort: 4 };

const TEXT_ROOTS = ['src', 'shared', 'tests', 'desktop', 'scripts', 'index.html'];
const TEXT_EXTS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.css', '.html', '.yml', '.md', '.json']);

function walkFiles(dir, accept, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.archify' || name.startsWith('_backup')) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walkFiles(path, accept, out);
    else if (accept(path, name)) out.push(path);
  }
  return out;
}

function moveBackups() {
  mkdirSync(archive, { recursive: true });
  const moved = [];
  for (const name of readdirSync(assets)) {
    if (!name.startsWith('_backup')) continue;
    const from = join(assets, name);
    const to = join(archive, name);
    if (existsSync(to)) rmSync(to, { recursive: true, force: true });
    renameSync(from, to);
    moved.push(name);
  }
  return moved;
}

async function convertPngs() {
  const pngs = walkFiles(assets, (path) => extname(path) === '.png');
  const converted = [];
  let before = 0;
  let after = 0;
  for (const png of pngs) {
    const webp = png.slice(0, -4) + '.webp';
    const input = statSync(png).size;
    before += input;
    await sharp(png).webp(QUALITY).toFile(webp);
    const output = statSync(webp).size;
    after += output;
    rmSync(png);
    converted.push({
      name: relative(assets, png).replace(/\\/g, '/'),
      before: input,
      after: output,
    });
  }
  return { converted, before, after };
}

function rewriteReferences(names) {
  const files = [];
  for (const entry of TEXT_ROOTS) {
    const path = join(root, entry);
    if (!existsSync(path)) continue;
    const st = statSync(path);
    if (st.isFile()) files.push(path);
    else walkFiles(path, (p) => TEXT_EXTS.has(extname(p)), files);
  }

  // 先改具体文件名，再改 assets 目录下的动态后缀，避免误伤截图写入的 .png。
  const exact = names
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((name) => ({ from: name, to: name.slice(0, -4) + '.webp' }));

  let touched = 0;
  for (const file of files) {
    let text = readFileSync(file, 'utf8');
    const original = text;
    for (const { from, to } of exact) {
      if (text.includes(from)) text = text.split(from).join(to);
    }
    // 动态拼接：`./assets/${x}.png` → `.webp`（具体文件名已由 exact 覆盖）。
    text = text.replace(/(assets\/\$\{[^}]+\})\.png/g, '$1.webp');
    if (text !== original) {
      writeFileSync(file, text);
      touched += 1;
    }
  }
  return touched;
}

const moved = moveBackups();
const { converted, before, after } = await convertPngs();
const touched = rewriteReferences(converted.map((item) => item.name));

const summary = {
  movedBackups: moved,
  converted: converted.length,
  beforeMB: +(before / 1e6).toFixed(2),
  afterMB: +(after / 1e6).toFixed(2),
  savedMB: +((before - after) / 1e6).toFixed(2),
  ratio: before ? +(after / before).toFixed(3) : 1,
  rewrittenFiles: touched,
  topSavings: converted
    .map((item) => ({ name: item.name, savedKB: Math.round((item.before - item.after) / 1024) }))
    .sort((a, b) => b.savedKB - a.savedKB)
    .slice(0, 12),
};

console.log(JSON.stringify(summary, null, 2));
