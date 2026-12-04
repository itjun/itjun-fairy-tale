import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPANDED_THEME_MONSTERS, MONSTERS } from '../shared/adventure-catalog.js';
import { stepAdventureEnemies } from '../src/game/adventure-enemies.js';
import { restoreProjectiles, saveProjectiles } from '../src/game/projectile-state.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 女儿画里的图形：圆、扁圆、方块、三角、爱心、云朵、梯形房子。
const SHAPE_KINDS = ['round', 'oval', 'box', 'tri', 'heart', 'cloud', 'house'];

test('几何小怪有本体图和同形弹丸图，并且进入某个世界的随机池', () => {
  const pooled = new Set(Object.values(EXPANDED_THEME_MONSTERS).flat());
  for (const kind of SHAPE_KINDS) {
    const spec = MONSTERS[kind];
    assert.ok(spec, `${kind} 不在小怪目录里`);
    assert.equal(spec.image, `monster-${kind}`);
    assert.equal(spec.shot, `shot-${kind}`);
    for (const name of [spec.image, spec.shot]) {
      assert.ok(existsSync(path.join(ROOT, 'public', 'assets', `${name}.webp`)), `缺少素材 ${name}.webp`);
    }
    assert.ok(pooled.has(kind), `${kind} 没有进任何世界的怪物池`);
  }
});

test('几何小怪主动攻击时发出自己的图形，弹丸存档恢复后图形不丢', () => {
  for (const kind of SHAPE_KINDS) {
    const spec = MONSTERS[kind];
    const enemy = { id: 1, x: 5, y: 0, width: 1, height: 1.5, hp: 40, maxHp: 40, kind, ...spec, phase: 0, elapsed: 0, baseY: 0, minX: 2, maxX: 8, direction: 1, speed: 1 };
    const shots = [];
    for (let frame = 1; frame <= 1200 && shots.length === 0; frame++) stepAdventureEnemies([enemy], [{ x: 0, y: 3 }], 1 / 120, frame / 120, shots);
    assert.ok(shots.length > 0, `${kind} 没有发出攻击`);
    assert.ok(shots.every(shot => shot.image === spec.shot), `${kind} 的弹丸不是自己的图形`);
    const restored = restoreProjectiles(JSON.parse(JSON.stringify(saveProjectiles([], shots)))).shots;
    assert.equal(restored[0].image, spec.shot, `${kind} 存档恢复后弹丸图形丢失`);
  }
});

test('老的泡泡怪没有 shot 字段，弹丸仍然没有图形覆盖（沿用泡泡）', () => {
  const enemy = { id: 2, x: 5, y: 0, width: 1, height: 1.5, hp: 40, maxHp: 40, kind: 'plane', ...MONSTERS.plane, phase: 0, elapsed: 0, baseY: 0, minX: 2, maxX: 8, direction: 1, speed: 1 };
  const shots = [];
  for (let frame = 1; frame <= 1200 && shots.length === 0; frame++) stepAdventureEnemies([enemy], [{ x: 0, y: 3 }], 1 / 120, frame / 120, shots);
  assert.ok(shots.length > 0);
  assert.equal(shots[0].image, undefined);
});
