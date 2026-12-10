// 每个世界一幅没画完的大画。底稿用女儿原画的横版图（public/slideshow），
// 空位避开人物主体，形状取自这个世界会出现的小怪，画片和空位一一对应。
export const PAINTINGS = Object.freeze({
  rainbow: Object.freeze({
    id: 'rainbow', title: '彩虹花园王国', source: './slideshow/06.webp',
    holes: Object.freeze([
      { id: 'r1', kind: 'heart', x: 16, y: 26 }, { id: 'r2', kind: 'round', x: 32, y: 18 },
      { id: 'r3', kind: 'puff', x: 62, y: 14 }, { id: 'r4', kind: 'balloon', x: 90, y: 26 },
      { id: 'r5', kind: 'plane', x: 90, y: 56 }, { id: 'r6', kind: 'mushroom', x: 90, y: 82 },
    ]),
  }),
  family: Object.freeze({
    id: 'family', title: '阳光下的小家', source: './slideshow/04.webp',
    holes: Object.freeze([
      { id: 'f1', kind: 'house', x: 14, y: 20 }, { id: 'f2', kind: 'bell', x: 20, y: 55 },
      { id: 'f3', kind: 'squirrel', x: 38, y: 16 }, { id: 'f4', kind: 'box', x: 80, y: 40 },
      { id: 'f5', kind: 'heart', x: 88, y: 62 }, { id: 'f6', kind: 'paint', x: 12, y: 38 },
    ]),
  }),
  sweet: Object.freeze({
    id: 'sweet', title: '超级冰淇淋', source: './slideshow/10.webp',
    holes: Object.freeze([
      { id: 's1', kind: 'heart', x: 12, y: 18 }, { id: 's2', kind: 'round', x: 20, y: 38 },
      { id: 's3', kind: 'candy', x: 14, y: 60 }, { id: 's4', kind: 'umbrella', x: 30, y: 22 },
      { id: 's5', kind: 'octopus', x: 48, y: 28 }, { id: 's6', kind: 'twins', x: 90, y: 30 },
    ]),
  }),
  beach: Object.freeze({
    id: 'beach', title: '我的花园王国', source: './slideshow/09.webp',
    holes: Object.freeze([
      { id: 'b1', kind: 'round', x: 14, y: 18 }, { id: 'b2', kind: 'crab', x: 18, y: 36 },
      { id: 'b3', kind: 'fish', x: 14, y: 58 }, { id: 'b4', kind: 'sandcastle', x: 60, y: 16 },
      { id: 'b5', kind: 'burrow', x: 86, y: 22 }, { id: 'b6', kind: 'jelly', x: 90, y: 60 },
    ]),
  }),
  meadow: Object.freeze({
    id: 'meadow', title: '绿色小城堡', source: './slideshow/02.webp',
    holes: Object.freeze([
      { id: 'm1', kind: 'tri', x: 14, y: 18 }, { id: 'm2', kind: 'cloud', x: 18, y: 38 },
      { id: 'm3', kind: 'firefly', x: 14, y: 62 }, { id: 'm4', kind: 'dandelion', x: 82, y: 20 },
      { id: 'm5', kind: 'leafshield', x: 88, y: 44 }, { id: 'm6', kind: 'twins', x: 90, y: 70 },
    ]),
  }),
  snow: Object.freeze({
    id: 'snow', title: '蓝色大城堡', source: './slideshow/08.webp',
    holes: Object.freeze([
      { id: 'w1', kind: 'box', x: 14, y: 18 }, { id: 'w2', kind: 'cloud', x: 18, y: 40 },
      { id: 'w3', kind: 'penguin', x: 14, y: 62 }, { id: 'w4', kind: 'snowflower', x: 88, y: 18 },
      { id: 'w5', kind: 'icicle', x: 90, y: 44 }, { id: 'w6', kind: 'balloon', x: 30, y: 20 },
    ]),
  }),
  forest: Object.freeze({
    id: 'forest', title: '爱心花园', source: './slideshow/01.webp',
    holes: Object.freeze([
      { id: 'o1', kind: 'oval', x: 14, y: 24 }, { id: 'o2', kind: 'house', x: 18, y: 46 },
      { id: 'o3', kind: 'moth', x: 14, y: 70 }, { id: 'o4', kind: 'leafshield', x: 86, y: 26 },
      { id: 'o5', kind: 'octopus', x: 90, y: 50 }, { id: 'o6', kind: 'flowerpot', x: 90, y: 72 },
    ]),
  }),
  cartoon: Object.freeze({
    id: 'cartoon', title: '高高的城堡', source: './slideshow/11.webp',
    holes: Object.freeze([
      { id: 'c1', kind: 'tri', x: 16, y: 22 }, { id: 'c2', kind: 'oval', x: 24, y: 42 },
      { id: 'c3', kind: 'toy', x: 16, y: 66 }, { id: 'c4', kind: 'candy', x: 82, y: 22 },
      { id: 'c5', kind: 'bell', x: 88, y: 44 }, { id: 'c6', kind: 'octopus', x: 90, y: 68 },
    ]),
  }),
  desert: Object.freeze({
    id: 'desert', title: '粉色城堡', source: './slideshow/05.webp',
    holes: Object.freeze([
      { id: 'd1', kind: 'box', x: 12, y: 22 }, { id: 'd2', kind: 'tri', x: 18, y: 42 },
      { id: 'd3', kind: 'wool', x: 14, y: 66 }, { id: 'd4', kind: 'crab', x: 28, y: 16 },
      { id: 'd5', kind: 'jelly', x: 88, y: 50 }, { id: 'd6', kind: 'sandcastle', x: 80, y: 16 },
    ]),
  }),
});

export function paintingFor(themeId) {
  return PAINTINGS[themeId] || null;
}
