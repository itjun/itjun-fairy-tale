import {
  cell,
  cols,
  rows,
  tile,
  passage,
  stones,
  triggers,
  distance,
  roads,
  width,
  height,
  centers,
} from './town.js';

export function miniMap(canvas) {
  const c = canvas.getContext('2d');
  const ink = document.createElement('canvas');
  ink.width = cols;
  ink.height = rows;
  const ctx = ink.getContext('2d'),
    pixels = ctx.createImageData(cols, rows);
  let last = 0;
  function dot(p, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#fff8e7';
    c.lineWidth = 12;
    c.stroke();
  }
  return s => {
    const flags = passage(s),
      p = s.player;
    if (last !== flags) {
      last = flags;
      const buffer = new Uint32Array(pixels.data.buffer);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const code = tile(i * cell, j * cell);
          buffer[j * cols + i] = flags & (1 << code) ? 0xffcee6fc : code ? 0xff4858ae : 0xff624528;
        }
      ctx.putImageData(pixels, 0, 0);
    }
    const span = 2480;
    c.resetTransform();
    c.fillStyle = '#284562';
    c.fillRect(0, 0, 320, 320);
    c.translate(160, 160);
    c.scale(320 / span, 320 / span);
    c.translate(-p.x, -p.y);
    c.drawImage(ink, 0, 0, width, height);
    for (const row of stones) for (const a of row) if (distance(a, p) < 1400) dot(a, 28, '#6ad6f9');
    triggers.forEach((a, i) => {
      if (distance(a, p) > 1450) return;
      dot(a, 65, s.traps[i].phase === 'ready' ? '#ffbc12' : '#876f8f');
      c.fillStyle = '#50342a';
      c.font = 'bold 97px sans-serif';
      c.textAlign = 'center';
      c.fillText('★', a.x, a.y + 36);
    });
    for (const z of s.enemies) dot(z, z.kind === 'boss' ? 73 : 40, '#ec4745');
    c.save();
    c.translate(p.x, p.y);
    c.rotate(s.angle);
    c.lineJoin = 'round';
    c.lineWidth = 21;
    c.strokeStyle = '#fff';
    c.fillStyle = '#0661ef';
    c.beginPath();
    c.moveTo(0, -135);
    c.lineTo(88, 91);
    c.lineTo(0, 54);
    c.lineTo(-88, 91);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
    c.resetTransform();
    c.font = 'bold 27px sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 5;
    c.strokeStyle = '#18364f';
    c.fillStyle = 'white';
    c.strokeText('北', 160, 31);
    c.fillText('北', 160, 31);
  };
}
export const chartPaths = roads.map(({ points }) => points.map(p => p.x + ',' + p.y).join(' '));
export const chartPins = centers
  .slice(0, 9)
  .map(p => ({ left: (p.x / width) * 100 + '%', top: (p.y / height) * 100 + '%' }));
